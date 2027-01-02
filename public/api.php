<?php
declare(strict_types=1);
require __DIR__ . "/../app/core.php";
require __DIR__ . "/../app/access.php";
require __DIR__ . "/../app/cases.php";


ini_set("display_errors", "0");
header("Content-Type: application/json; charset=utf-8");
header("Cache-Control: no-store, private");
header("X-Content-Type-Options: nosniff");
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
$op = "invalid";
$target = "";
$u = null;
function send(array $result, int $status = 200): never
{
    http_response_code($status);
    if (session_status() === PHP_SESSION_ACTIVE) {
        $result["csrf"] = $_SESSION["csrf"] ?? "";
    }
    echo enc($result);
    exit();
}
try {
    $tls = secureTransport();
    must(
        $_SERVER["REQUEST_METHOD"] === "POST" &&
            ($_SERVER["HTTP_X_GIKAI"] ?? "") === "1" &&
            str_starts_with($_SERVER["CONTENT_TYPE"] ?? "", "application/json"),
        "リクエスト形式を確認してください。",
        400,
    );
    $raw = file_get_contents("php://input", false, null, 0, 524289);
    valid(strlen($raw) <= 524288, "一度の入力が大きすぎます。");
    $p = dec($raw);
    valid(is_array($p));
    $op = pick($p, "op", [
        "session",
        "boot",
        "master","remove","save","memo","log","finish","reopen","deleteYes","restore","flag","undo",
    ]);
    $target = isset($p["id"]) ? idOf($p) : "";
    $db = dbOpen();
    startSession($tls);
    if ($op === "session") {
        send([]);
    }
    must(hash_equals($_SESSION["csrf"], $_SERVER["HTTP_X_CSRF"] ?? ""), "接続を更新しました。もう一度操作してください。",419);
    $read = $op === "boot";
    $result = atomic(function () use ($op, $p, $read) {
        if ($read) {
            return catalog() + ["data"=>readCases()];
        }
        must(idOf($p,"catalog") === val("SELECT version FROM catalog"), "設定が更新されました。最新の台帳を確認してください。",409);
        $token = txt($p, "token", true, 64);
        valid(preg_match('/^[a-f0-9]{32}$/D', $token) === 1);
        $done = one("SELECT * FROM handled WHERE token=?", [$token]);
        if ($done) {
            fail("この操作は保存済みです。再読込して結果を確認してください。", 409);
        }
        $r = in_array($op, ["master","remove"], true) ? configure($op, $p) : mutate($op, $p);
        sql("INSERT INTO handled VALUES(?,?,?,?)", [$token, $op, $r["id"] ?? null, stamp()]);
        audit($op, $r["id"] ?? "");
        return $r;
    }, !$read);
    send($result);
} catch (Throwable $e) {
    if (isset($db) && $op !== "session") {
        try {
            audit($op, $target, false);
        } catch (Throwable) {
        }
    }
    if ($e instanceof Problem) {
        send(["error" => $e->getMessage()], $e->getCode());
    }
    if ($e instanceof JsonException || $e instanceof TypeError) {
        send(["error" => "入力項目の形式を確認してください。"], 400);
    }
    if ($e instanceof PDOException && ($e->errorInfo[1] ?? 0) === 19) {
        send(["error" => "同じ登録があるか、参照先が無効です。"], 422);
    }
    error_log(
        "GikaiNote " .
            get_class($e) .
            " " .
            basename($e->getFile()) .
            " line " .
            $e->getLine() .
            " code " .
            $e->getCode(),
    );
    send(["error" => "処理を完了できませんでした。再読込して内容を確認してください。"], 500);
}
