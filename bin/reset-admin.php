<?php
declare(strict_types=1);
if (PHP_SAPI !== "cli") {
    exit();
}
require __DIR__ . "/../app/core.php";
if (($argv[1] ?? "") !== "--reset-admin") {
    fwrite(
        STDERR,
        "管理者の初回パスワードを再発行しセッションを失効します。実行時には --reset-admin を指定してください。\n",
    );
    exit(1);
}
$db = dbOpen();
$pw = atomic(function () {
    $id = val("SELECT id FROM users WHERE login='admin' AND role='管理者' AND active=1");
    if (!$id) {
        fail("初期管理者が無効です。他の管理者から操作してください。");
    }
    $pw = newPassword();
    sql("UPDATE users SET hash=?,version=version+1,must_change=1 WHERE id=?", [
        password_hash($pw, PASSWORD_DEFAULT),
        $id,
    ]);
    sql("DELETE FROM attempts WHERE subject=?", [hash("sha256", "idadmin")]);
    audit("cli-reset", $id);
    return $pw;
});
echo "admin の初回パスワード   " . $pw . "\n";
