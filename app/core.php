<?php
declare(strict_types=1);
date_default_timezone_set("Asia/Tokyo");
const ADMIN = "管理者",
    LEAD = "管理職",
    STAFF = "担当者",
    PLAN = "取りまとめ";
const PER_PAGE = 40;
const OPEN_STATES = ["仮登録", "対応中", "保留"];
const IDLE_LIMIT = 1800;
const SESSION_LIMIT = 28800;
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
    return $db;
}
function verifyDatabase(PDO $db, bool $full = false): bool
{
    $schema = [
        "catalog" => [["id", "version"], ["id"], [], []],
        "departments" => [["id", "name"], ["id"], [["name"]], []],
        "users" => [
            ["id", "login", "name", "role", "dept", "scope", "active", "hash", "must_change", "version"],
            ["id"],
            [["login"]],
            [[["dept"], "departments", ["id"]]],
        ],
        "parties" => [["id", "name"], ["id"], [["name"]], []],
        "members" => [["id", "name", "party", "version"], ["id"], [], [[["party"], "parties", ["id"]]]],
        "terms" => [["id", "name", "due", "version"], ["id"], [["name"]], []],
        "checks" => [
            ["term", "dept", "value", "at", "by", "version"],
            ["term", "dept"],
            [["term", "dept"]],
            [[["term"], "terms", ["id"]], [["dept"], "departments", ["id"]]],
        ],
        "meetings" => [
            ["id", "term", "name", "held"],
            ["id"],
            [["term", "name", "held"]],
            [[["term"], "terms", ["id"]]],
        ],
        "settings" => [["id", "cutoff", "version"], ["id"], [], []],
        "cases" => [
            [
                "id",
                "version",
                "dept",
                "owner",
                "dest",
                "status",
                "nd",
                "last",
                "checked",
                "stamp",
                "near",
                "late_at",
                "waiting",
                "arrived",
                "draft",
                "public_text",
                "private_text",
                "body",
            ],
            ["id"],
            [],
            [
                [["dept"], "departments", ["id"]],
                [["owner"], "users", ["id"]],
                [["dest"], "departments", ["id"]],
            ],
        ],
        "statements" => [["id", "original"], ["id"], [], []],
        "links" => [
            ["cid", "sid", "seq", "meet", "member", "party", "verified", "words"],
            ["cid", "sid"],
            [["cid", "sid"]],
            [
                [["cid"], "cases", ["id"]],
                [["sid"], "statements", ["id"]],
                [["meet"], "meetings", ["id"]],
                [["member"], "members", ["id"]],
                [["party"], "parties", ["id"]],
            ],
        ],
        "requests" => [
            ["cid", "seq", "dept", "person", "state", "due", "words"],
            ["cid", "seq"],
            [["cid", "seq"]],
            [
                [["cid"], "cases", ["id"]],
                [["dept"], "departments", ["id"]],
                [["person"], "users", ["id"]],
            ],
        ],
        "deadlines" => [["cid", "due"], [], [], [[["cid"], "cases", ["id"]]]],
        "history" => [
            [
                "id",
                "cid",
                "version",
                "at",
                "performed",
                "uid",
                "department",
                "author",
                "title",
                "description",
                "changed",
                "snapshot",
            ],
            ["id"],
            [["cid", "version"]],
            [[["cid"], "cases", ["id"]], [["uid"], "users", ["id"]]],
        ],
        "bookmarks" => [
            ["uid", "cid"],
            ["uid", "cid"],
            [["uid", "cid"]],
            [[["uid"], "users", ["id"]], [["cid"], "cases", ["id"]]],
        ],
        "handled" => [["uid", "token", "action", "cid", "at"], ["uid", "token"], [["uid", "token"]], []],
        "audit" => [["id", "at", "uid", "action", "target", "ok"], ["id"], [], []],
        "attempts" => [["subject", "at"], [], [], []],
    ];
    try {
        if (
            $db->query($full ? "PRAGMA integrity_check" : "PRAGMA quick_check")->fetchColumn() !== "ok" ||
            $db->query("PRAGMA foreign_key_check")->fetch() !== false ||
            (int) $db->query("PRAGMA user_version")->fetchColumn() !== 1
        ) {
            return false;
        }
        $tables = $db
            ->query("SELECT name FROM sqlite_master WHERE type='table'")
            ->fetchAll(PDO::FETCH_COLUMN);
        $tablePks = [];
        foreach ($schema as $table => [$requiredCols, $requiredPk, $requiredUniques]) {
            if (!in_array($table, $tables, true)) {
                return false;
            }
            $info = $db->query('PRAGMA table_info("' . $table . '")')->fetchAll(PDO::FETCH_ASSOC);
            $cols = array_column($info, "name");
            if (array_diff($requiredCols, $cols)) {
                return false;
            }
            $pks = [];
            foreach ($info as $c) {
                if ((int) $c["pk"] > 0) {
                    $pks[(int) $c["pk"]] = $c["name"];
                }
            }
            ksort($pks);
            $pkCols = array_values($pks);
            if ($pkCols !== $requiredPk) {
                return false;
            }
            $tablePks[$table] = $pkCols;
            if ($requiredUniques) {
                $uniques = [];
                foreach ($db->query('PRAGMA index_list("' . $table . '")')->fetchAll(PDO::FETCH_ASSOC) as $idx) {
                    if ((int) $idx["unique"] === 1 && (int) $idx["partial"] === 0) {
                        $idxCols = $db
                            ->query('PRAGMA index_info("' . $idx["name"] . '")')
                            ->fetchAll(PDO::FETCH_ASSOC);
                        usort($idxCols, fn($a, $b) => (int) $a["seqno"] <=> (int) $b["seqno"]);
                        $uniques[] = array_column($idxCols, "name");
                    }
                }
                foreach ($requiredUniques as $uq) {
                    if (!in_array($uq, $uniques, true)) {
                        return false;
                    }
                }
            }
        }
        foreach ($schema as $table => [, , , $requiredFks]) {
            $grouped = [];
            foreach (
                $db->query('PRAGMA foreign_key_list("' . $table . '")')->fetchAll(PDO::FETCH_ASSOC)
                as $fk
            ) {
                $grouped[(int) $fk["id"]][] = $fk;
            }
            $actualFks = [];
            foreach ($grouped as $rows) {
                usort($rows, fn($a, $b) => (int) $a["seq"] <=> (int) $b["seq"]);
                $targetTable = $rows[0]["table"];
                $fromCols = [];
                $toCols = [];
                foreach ($rows as $seq => $r) {
                    $fromCols[] = $r["from"];
                    $toCols[] = $r["to"] ?? ($tablePks[$targetTable][$seq] ?? null);
                }
                $actualFks[] = [$fromCols, $targetTable, $toCols];
            }
            if (count($actualFks) !== count($requiredFks)) {
                return false;
            }
            foreach ($requiredFks as $reqFk) {
                if (!in_array($reqFk, $actualFks, true)) {
                    return false;
                }
            }
        }
        return (int) $db->query("SELECT count(*) FROM catalog WHERE id=1")->fetchColumn() === 1 &&
            (int) $db->query("SELECT count(*) FROM settings WHERE id=1")->fetchColumn() === 1 &&
            (int) $db->query("SELECT count(*) FROM parties WHERE id IN (0,1)")->fetchColumn() === 2 &&
            (int) $db->query("SELECT count(*) FROM members WHERE id=0")->fetchColumn() === 1 &&
            (int) $db->query("SELECT count(*) FROM users WHERE role='管理者' AND active=1")->fetchColumn() >= 1;
    } catch (Throwable) {
        return false;
    }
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
function plus(int $n): string
{
    return date("Y-m-d", strtotime("$n days"));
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
    return txt($p, $k, $r, 1600);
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
function dept(int $id): string
{
    $d = val("SELECT name FROM departments WHERE id=?", [$id]);
    valid((bool) $d, "対象課を選択してください。");
    return $d;
}
function isManager(): bool
{
    global $u;
    return $u["role"] === LEAD;
}
function isPlanner(): bool
{
    global $u;
    return $u["role"] === PLAN;
}
function worker(): bool
{
    global $u;
    return in_array($u["role"], [STAFF, LEAD], true);
}
function ownerOf(array $c): bool
{
    global $u;
    return worker() && $u["dept"] === $c["did"];
}
function person(int $uid, int $did): string
{
    $user = one("SELECT * FROM users WHERE id=? AND active=1 AND dept=?", [$uid, $did]);
    valid(
        $user !== null && in_array($user["role"], [LEAD, STAFF], true),
        "有効な自課の担当者を選択してください。",
    );
    return $user["name"];
}
function audit(string $action, string|int $target = "", bool $ok = true, ?int $actor = null): void
{
    global $u;
    sql("INSERT INTO audit(at,uid,action,target,ok) VALUES(?,?,?,?,?)", [
        stamp(),
        $actor ?? ($u["id"] ?? null),
        $action,
        (string) $target,
        (int) $ok,
    ]);
}
function newPassword(): string
{
    return bin2hex(random_bytes(10));
}
function adminAccount(): string
{
    $pw = newPassword();
    sql("INSERT INTO users(login,name,role,hash) VALUES('admin','システム管理者',?,?)", [
        ADMIN,
        password_hash($pw, PASSWORD_DEFAULT),
    ]);
    return $pw;
}
