<?php
declare(strict_types=1);
function secureTransport(): bool
{
    $tls = in_array(strtolower($_SERVER["HTTPS"] ?? ""), ["on", "1"], true);
    $local =
        PHP_SAPI === "cli-server" &&
        in_array($_SERVER["REMOTE_ADDR"] ?? "", ["127.0.0.1", "::1"], true) &&
        preg_match('/^(127\.0\.0\.1|localhost|\[::1\])(:[0-9]+)?$/Di', $_SERVER["HTTP_HOST"] ?? "");
    must($tls || $local, "庁内の HTTPS で開いてください。");
    return $tls;
}
function startSession(bool $secure): void
{
    $dir = dataDir() . "/sessions";
    if (!is_dir($dir) && !@mkdir($dir, 0700) && !is_dir($dir)) {
        fail("セッションの保存先を確認してください。", 503);
    }
    session_save_path($dir);
    session_name("GIKAI" . substr(hash("sha256", __DIR__), 0, 12));
    ini_set("session.use_strict_mode", "1");
    ini_set("session.use_only_cookies", "1");
    ini_set("session.gc_maxlifetime", (string) IDLE_LIMIT);
    session_set_cookie_params([
        "path" => rtrim(str_replace("\\", "/", dirname($_SERVER["SCRIPT_NAME"])), "/") . "/",
        "secure" => $secure,
        "httponly" => true,
        "samesite" => "Strict",
    ]);
    if (!session_start()) {
        fail("セッションを開始できません。", 503);
    }
    $_SESSION["csrf"] ??= bin2hex(random_bytes(24));
}
