<?php
// 日次タスクで実行。出力先を明示し、稼働中のDBと整合したコピーを作成する。
declare(strict_types=1);
if (PHP_SAPI !== "cli") {
    exit();
}
require __DIR__ . "/../app/core.php";
umask(0077);
if (count($argv) !== 2 || !is_dir($argv[1])) {
    fwrite(STDERR, "使い方   php bin/backup.php 既存の保管先フォルダー\n");
    exit(1);
}
function below(string $dir, string $base): bool
{
    return str_starts_with(strtolower($dir . DIRECTORY_SEPARATOR), strtolower($base . DIRECTORY_SEPARATOR));
}
$dir = realpath($argv[1]);
if (below($dir, realpath(dirname(__DIR__) . "/public")) || below($dir, realpath(dataDir()) ?: dataDir())) {
    fwrite(STDERR, "公開先・稼働データとは別の保管先を指定してください。\n");
    exit(1);
}
$db = dbOpen();
$file = $dir . "/gikai-" . date("Ymd-His") . "-" . bin2hex(random_bytes(3)) . ".sqlite3";
$tmp = $file . ".tmp";
try {
    sql("VACUUM INTO ?", [$tmp]);
    $b = new PDO("sqlite:" . $tmp);
    if (
        $b->query("PRAGMA integrity_check")->fetchColumn() !== "ok" ||
        $b->query("PRAGMA foreign_key_check")->fetch()
    ) {
        throw new RuntimeException("不整合");
    }
    $b = null;
    if (!rename($tmp, $file)) {
        throw new RuntimeException("保存エラー");
    }
    echo "保存完了　" . $file . "\n";
} catch (Throwable $e) {
    fwrite(STDERR, "退避に失敗しました。保存場所・書き込み権限・空き容量を確認してください。\n");
    exit(1);
}
