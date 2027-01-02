<?php
declare(strict_types=1);
date_default_timezone_set("Asia/Tokyo");
const IDLE_LIMIT = 1800;
function dataDir(): string
{
    $dir = getenv("GIKAI_DATA") ?: dirname(__DIR__) . "/data";
    $root = realpath(dirname(__DIR__) . "/public");
    $resolved = realpath($dir);
    if (
        $root &&
        $resolved &&
        str_starts_with(strtolower($resolved . DIRECTORY_SEPARATOR), strtolower($root . DIRECTORY_SEPARATOR))
    ) {
        fail("データ保存先を公開フォルダーの外にしてください。", 503);
    }
    return $dir;
}
function dbPath(): string
{
    return dataDir() . "/gikai.sqlite3";
}
function dbOpen(bool $create = false): PDO
{
    if (!$create && !is_file(dbPath())) {
        fail("初期設定が済んでいません。サーバーで bin/setup.php を実行してください。", 503);
    }
    $db = new PDO("sqlite:" . dbPath(), null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $db->exec(
        "PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL; PRAGMA temp_store=MEMORY",
    );
    if (!$create && (int)$db->query("PRAGMA user_version")->fetchColumn() !== 3) {
        fail("旧版のデータです。別の空フォルダーで新規設定してください。", 503);
    }
    return $db;
}
function sql(string $query, array $args = []): PDOStatement
{
    global $db;
    $s = $db->prepare($query);
    foreach ($args as $k => $v) {
        $s->bindValue(
            is_int($k) ? $k + 1 : $k,
            $v,
            $v === null ? PDO::PARAM_NULL : (is_int($v) ? PDO::PARAM_INT : PDO::PARAM_STR),
        );
    }
    $s->execute();
    return $s;
}
function one(string $s, array $p = []): ?array
{
    return sql($s, $p)->fetch() ?: null;
}
function rows(string $s, array $p = []): array
{
    return sql($s, $p)->fetchAll();
}
function val(string $s, array $p = []): mixed
{
    return sql($s, $p)->fetchColumn();
}
function lastId(): int
{
    global $db;
    return (int) $db->lastInsertId();
}
function atomic(callable $f, bool $write = true): mixed
{
    global $db;
    $db->exec($write ? "BEGIN IMMEDIATE" : "BEGIN");
    try {
        $r = $f();
        $db->exec("COMMIT");
        return $r;
    } catch (Throwable $e) {
        $db->exec("ROLLBACK");
        throw $e;
    }
}
function enc(mixed $v): string
{
    return json_encode($v, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}
function dec(string $v): mixed
{
    return json_decode($v, true, 64, JSON_THROW_ON_ERROR);
}
function stamp(): string
{
    return date("Y-m-d H:i:s");
}
function today(): string
{
    return date("Y-m-d");
}
class Problem extends RuntimeException {}
function fail(string $msg, int $code = 422): never
{
    throw new Problem($msg, $code);
}
function must(bool $ok, string $message = "操作する権限がありません。", int $code = 403): void
{
    if (!$ok) {
        fail($message, $code);
    }
}
function valid(bool $ok, string $message = "入力を確認してください。"): void
{
    if (!$ok) {
        fail($message);
    }
}
function txt(array $p, string $key, bool $required = true, int $max = 160): string
{
    $v = $p[$key] ?? "";
    valid(is_string($v) && !str_contains($v, "\0"));
    $v = preg_replace('/^\s+|\s+$/u', "", $v);
    valid(
        (!$required || $v !== "") && preg_match("/^.{0," . $max . '}$/usD', $v) === 1,
        "必須項目または文字数を確認してください。",
    );
    return $v;
}
function note(array $p, string $k, bool $r = true): string
{
    return txt($p, $k, $r, 10000);
}
function num(mixed $x): int
{
    valid(
        (is_int($x) || is_string($x)) && preg_match('/^[0-9]{1,10}$/D', (string) $x) === 1,
        "対象の番号が不正です。",
    );
    return (int) $x;
}
function idOf(array $p, string $k = "id"): int
{
    return num($p[$k] ?? null);
}
function pick(array $p, string $name, array $options): string
{
    $v = txt($p, $name);
    valid(in_array($v, $options, true), "選択項目を確認してください。");
    return $v;
}
function dt(array $p, string $k, bool $required = true, int $direction = 0): string
{
    $v = txt($p, $k, $required);
    if ($v === "") {
        return "";
    }
    valid(
        preg_match('/^20\d\d-\d\d-\d\d$/D', $v) === 1 && date("Y-m-d", strtotime($v) ?: 0) === $v,
        "日付を確認してください。",
    );
    if ($direction > 0) {
        valid($v >= today(), "確認日・期限は今日以降を指定してください。");
    }
    if ($direction < 0) {
        valid($v <= today(), "実施日は今日以前を指定してください。");
    }
    return $v;
}
function ver(array $p, int $actual): void
{
    must(idOf($p, "version") === $actual, "ほかの職員が変更しました。再読込してからやり直してください。", 409);
}
function audit(string $action, string|int $target = "", bool $ok = true): void
{
    sql("INSERT INTO audit(at,action,target,ok) VALUES(?,?,?,?)", [
        stamp(),
        $action,
        (string) $target,
        (int) $ok,
    ]);
}

function verifyDatabase(PDO $db, bool $full = false): bool
{
    $reference = new PDO("sqlite::memory:");
    $reference->exec(file_get_contents(__DIR__ . "/schema.sql"));
    $query = "SELECT type,name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name";
    return (int)$db->query("PRAGMA user_version")->fetchColumn() === 3
        && $db->query($query)->fetchAll(PDO::FETCH_NUM) === $reference->query($query)->fetchAll(PDO::FETCH_NUM)
        && $db->query("SELECT version FROM catalog WHERE id=1")->fetchColumn() !== false
        && !$db->query("PRAGMA foreign_key_check")->fetch()
        && $db->query($full ? "PRAGMA integrity_check" : "PRAGMA quick_check")->fetchColumn() === "ok";
}
