<?php
declare(strict_types=1);
if (PHP_SAPI !== "cli") {
    exit();
}
require __DIR__ . "/../app/core.php";
$error = false;
$checks = [
    "PHP 8.3 以上" => version_compare(PHP_VERSION, "8.3.0", ">="),
    "PDO SQLite" => extension_loaded("pdo_sqlite"),
    "セッション" => extension_loaded("session"),
];
if ($checks["PDO SQLite"]) {
    $mem = new PDO("sqlite::memory:");
    $ver = (string) $mem->query("SELECT sqlite_version()")->fetchColumn();
    $checks["SQLite 3.38 以上（検出 " . $ver . "）"] = version_compare($ver, "3.38.0", ">=");
    $checks["SQLite JSON 関数"] = (int) $mem->query("SELECT json_valid('{}')")->fetchColumn() === 1;
}
$checks["データ保存先への書き込み（CLI 実行者）"] = is_writable(
    is_dir(dataDir()) ? dataDir() : dirname(dataDir()),
);
foreach ($checks as $name => $ok) {
    echo ($ok ? "[OK] " : "[NG] ") . $name . "\n";
    if (!$ok) {
        $error = true;
    }
}
if (is_file(dbPath()) && !$error) {
    $db = dbOpen();
    $ok =
        $db->query("PRAGMA quick_check")->fetchColumn() === "ok" &&
        $db->query("PRAGMA foreign_key_check")->fetch() === false;
    echo ($ok ? "[OK] " : "[NG] ") . "DB 簡易整合性検査\n";
    if (!$ok) {
        $error = true;
    }
}
if (($argv[1] ?? "") === "--local") {
    $probe = @stream_socket_server("tcp://127.0.0.1:8765");
    if (!$probe) {
        fwrite(STDERR, "8765番ポートは使用中です。先に起動した画面を確認してください。\n");
        $error = true;
    } else {
        fclose($probe);
    }
}
exit($error ? 1 : 0);
