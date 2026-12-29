<?php
declare(strict_types=1);
if (PHP_SAPI !== "cli") {
    exit();
}
require __DIR__ . "/../app/core.php";
umask(0077);
if (count($argv) !== 2 || !is_file($argv[1])) {
    fwrite(STDERR, "使い方   php bin/restore.php 退避ファイルのパス\n");
    exit(1);
}
if (!is_dir(dataDir()) && !mkdir(dataDir(), 0700, true)) {
    exit(1);
}
if (array_diff(scandir(dataDir()), [".", ".."])) {
    fwrite(STDERR, "復元先には空の専用フォルダーを指定してください。\n");
    exit(1);
}
$db = new PDO("sqlite:" . $argv[1]);
if (
    $db->query("PRAGMA integrity_check")->fetchColumn() !== "ok" ||
    $db->query("PRAGMA foreign_key_check")->fetch() ||
    (int) $db->query("PRAGMA user_version")->fetchColumn() !== 1 ||
    (int) $db
        ->query(
            "SELECT count(*) FROM sqlite_master WHERE type='table' AND name IN ('cases','users','history','audit','checks','links','requests','settings')",
        )
        ->fetchColumn() !== 8
) {
    fwrite(STDERR, "復元元の形式・整合性を確認してください。\n");
    exit(1);
}
$db = null;
$tmp = dbPath() . ".tmp";
if (
    !copy($argv[1], $tmp) ||
    hash_file("sha256", $argv[1]) !== hash_file("sha256", $tmp) ||
    !rename($tmp, dbPath())
) {
    exit(1);
}
echo "復元しました。ログイン・閲覧権限・履歴を確認してください。\n";
