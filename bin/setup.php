<?php
declare(strict_types=1);
if (PHP_SAPI !== "cli") {
    exit();
}
require __DIR__ . "/../app/core.php";
umask(0077);
if (!extension_loaded("pdo_sqlite")) {
    fwrite(STDERR, "PHP の pdo_sqlite を有効にしてください。\n");
    exit(1);
}
if (!is_dir(dataDir()) && !mkdir(dataDir(), 0700, true)) {
    exit(1);
}
if (file_exists(dbPath())) {
    fwrite(STDERR, "作成済みのデータベースは上書きしません。\n");
    exit(1);
}
if (!($h = fopen(dbPath(), "x"))) {
    exit(1);
}
fclose($h);
$db = dbOpen(true);
atomic(function () use ($db) {
    $db->exec(file_get_contents(__DIR__ . "/../app/schema.sql"));
});
echo "共有台帳を作成しました。\n";
