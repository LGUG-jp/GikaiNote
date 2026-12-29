<?php
declare(strict_types=1);
require __DIR__ . "/../app/core.php";
require __DIR__ . "/../app/access.php";
require __DIR__ . "/../app/cases.php";
require __DIR__ . "/../app/workflow.php";
require __DIR__ . "/../app/query.php";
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
        "login",
        "logout",
        "password",
        "boot",
        "view",
        "detail",
        "history",
        "changes",
        "print",
        "suggest",
        "admin",
        "department",
        "party",
        "member",
        "term",
        "meeting",
        "user",
        "cutoff",
        "create",
        "handoff",
        "termCheck",
        "star",
        "review",
        "update",
        "speech",
        "request",
        "task",
        "offer",
        "decline",
        "accept",
        "rename",
        "cancel",
        "finish",
        "reopen",
    ]);
    $target = isset($p["id"]) ? idOf($p) : "";
    $db = dbOpen();
    startSession($tls);
    if ($op === "session") {
        $now = time();
        $active =
            isset($_SESSION["uid"]) &&
            $now - $_SESSION["last"] < IDLE_LIMIT &&
            $now - $_SESSION["since"] < SESSION_LIMIT &&
            (bool) one("SELECT 1 FROM users WHERE id=? AND version=? AND active=1", [
                $_SESSION["uid"],
                $_SESSION["auth"],
            ]);
        if (isset($_SESSION["uid"]) && !$active) {
            audit("timeout", "", true, $_SESSION["uid"]);
            endLogin();
        }
        $remaining = $active
            ? max(1, min(IDLE_LIMIT - ($now - $_SESSION["last"]), SESSION_LIMIT - ($now - $_SESSION["since"])))
            : 0;
        send(["signedIn" => $active, "remaining" => $remaining]);
    }
    must(
        hash_equals($_SESSION["csrf"], $_SERVER["HTTP_X_CSRF"] ?? ""),
        "ログイン状態が変更されました。再読込してください。",
        419,
    );
    if ($op === "login") {
        send(login($p));
    }
    if ($op === "logout") {
        audit("logout", "", true, $_SESSION["uid"] ?? null);
        endLogin();
        send([]);
    }
    $read = in_array($op, ["boot", "view", "detail", "history", "changes", "admin", "suggest"], true);
    $result = atomic(function () use ($op, $p, $read) {
        global $u;
        authenticate();
        if ($read) {
            return readOperation($op, $p);
        }
        if ($op === "password") {
            $r = changePassword($p);
            audit("password", $u["id"]);
            return $r;
        }
        must(!$u["must_change"]);
        if ($op === "print") {
            return printData($p);
        }
        $token = txt($p, "token", true, 64);
        valid(preg_match('/^[a-f0-9]{32}$/D', $token) === 1);
        $done = one("SELECT * FROM handled WHERE uid=? AND token=?", [$u["id"], $token]);
        if ($done) {
            fail("この操作は保存済みです。再読込して結果を確認してください。", 409);
        }
        $admin = in_array($op, ["department", "party", "member", "term", "meeting", "user", "cutoff"], true);
        if (!$admin) {
            must($u["role"] !== ADMIN);
        }
        $r = $admin ? configure($op, $p) : mutate($op, $p);
        if ($admin) {
            sql("UPDATE catalog SET version=version+1");
        }
        sql("INSERT INTO handled VALUES(?,?,?,?,?)", [$u["id"], $token, $op, $r["id"] ?? null, stamp()]);
        audit($op, $r["id"] ?? "");
        return $r;
    }, !$read);
    if ($read) {
        if ($op === "view") {
            $target =
                implode(",", array_unique(array_column($result["items"], "id"))) .
                (!empty($result["selected"]) ? "," . $result["selected"]["id"] : "");
        }
        if ($op === "suggest") {
            $target = implode(",", array_column($result["results"], "id"));
        }
        audit($op, $target);
    }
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
