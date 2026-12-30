<?php
declare(strict_types=1);
if (PHP_SAPI !== "cli") {
    exit();
}
require __DIR__ . "/../app/core.php";
if ($argc > 2 || ($argc === 2 && $argv[1] !== "--apply")) {
    fwrite(STDERR, "使い方   php bin/reconcile-checks.php [--apply]\n");
    exit(1);
}
$apply = $argc === 2;
$db = dbOpen();
$count = atomic(function () use ($apply) {
    $missing = "SELECT DISTINCT m.term, c.dept FROM cases c
        JOIN links l ON l.cid=c.id JOIN meetings m ON m.id=l.meet
        LEFT JOIN checks k ON k.term=m.term AND k.dept=c.dept
        WHERE c.dept>0 AND c.status!='取消' AND k.term IS NULL";
    $count = (int) val("SELECT COUNT(*) FROM ($missing)");
    if ($apply && $count) {
        sql("INSERT INTO checks(term,dept) $missing");
        sql("UPDATE catalog SET version=version+1");
        audit("reconcile-checks", $count);
    }
    return $count;
}, $apply);
echo ($apply ? "追加した確認行" : "不足している確認行") . "　" . $count . "件\n";
