<?php
declare(strict_types=1);
if (PHP_SAPI !== "cli") exit(1);
require __DIR__ . "/../app/core.php";
require __DIR__ . "/../app/cases.php";
umask(0077);

// 旧DBを直接更新しない。共有承認済みの退避コピーから新規台帳を組み立てる。
if ($argc !== 3 || $argv[1] !== "--approved" || !is_file($argv[2]) || !getenv("GIKAI_DATA")) {
    fwrite(STDERR, "共有範囲を確認し、空の移行先を GIKAI_DATA に指定して php bin/migrate.php --approved 旧版の退避ファイル を実行してください。\n");
    exit(1);
}
if (!is_dir(dataDir()) || array_diff(scandir(dataDir()), [".",".."])) {
    fwrite(STDERR, "移行先には空の専用フォルダーが必要です。\n");
    exit(1);
}
$old = new PDO("sqlite:" . realpath($argv[2]), null, null, [
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::SQLITE_ATTR_OPEN_FLAGS => PDO::SQLITE_OPEN_READONLY,
]);
if ((int)$old->query("PRAGMA user_version")->fetchColumn() !== 1 ||
    $old->query("PRAGMA integrity_check")->fetchColumn() !== "ok" ||
    $old->query("PRAGMA foreign_key_check")->fetch()) {
    fwrite(STDERR, "旧版の退避ファイルを確認してください。\n");
    exit(1);
}
$tmp = tempnam(dataDir(), "migration-");
try {
    $db = new PDO("sqlite:" . $tmp);
    $db->exec("PRAGMA foreign_keys=ON");
    atomic(function () use ($db, $old) {
        $db->exec(file_get_contents(__DIR__ . "/../app/schema.sql"));
        foreach (["departments","parties","members","terms","meetings","settings","checks"] as $table) {
            foreach ($old->query("SELECT * FROM $table") as $row) {
                if ($table === "checks") $row["by"] = null;
                $params = implode(",", array_fill(0,count($row),"?"));
                sql("INSERT OR REPLACE INTO $table VALUES($params)", array_values($row));
            }
        }
        // 案件IDを先に確保し、過去の操作日時を移行記録より前に並べる。
        foreach ($old->query("SELECT id FROM cases") as $row) {
            sql("INSERT INTO cases(id) VALUES(?)", [$row["id"]]);
        }
        foreach ($old->query("SELECT cid,version,at,performed FROM history ORDER BY id") as $h) {
            sql("INSERT INTO history(cid,version,at,performed,title,department,author,description,changed,snapshot)
                VALUES(?,?,?,?,'旧版で更新','','','詳細は旧版の退避先で確認してください。','[]','{}')",array_values($h));
        }
        foreach ($old->query("SELECT body FROM cases ORDER BY id") as $row) {
            $c = dec($row["body"]);
            // データ項目が増えても、未確認の値は共有しない。
            $c = array_intersect_key($c, array_flip([
                "id","version","title","icon","did","dept","owner","status","created","last",
                "dest","events","tasks","nd","next","summary","decision","problem","limit",
                "closed","result","checked","merged","merge",
            ]));
            foreach (["memo","reason","hold","resume","transferReason"] as $field) $c[$field] = "";
            foreach ($c["tasks"] as &$task) {
                $task = array_intersect_key($task, array_flip(["did","dept","due","state","sender"]));
                foreach (["person","job","reply","reason"] as $field) $task[$field] = "";
            }
            unset($task);
            foreach ($c["events"] as &$event) {
                $event = array_intersect_key($event, array_flip([
                    "meet","m","member","party","partyName","kind","q","a","speaker","sid",
                    "explain","exDate","verified","promises",
                ]));
                foreach (["source","draftText","minutes","exNote","recipient","why"] as $field) $event[$field] = "";
                foreach ($event["promises"] as &$promise) {
                    $promise = array_intersect_key($promise, array_flip(["type","due","fulfilled","doneOn"]));
                    $promise["proof"] = $promise["detail"] = "";
                }
                unset($promise);
                $base = array_intersect_key($event,array_flip(["meet","m","member","party","partyName","kind","q","a","speaker"]));
                sql("INSERT OR IGNORE INTO statements VALUES(?,?)", [$event["sid"],enc($base)]);
            }
            unset($event);
            // 履歴本文や古い検索索引をコピーせず、現行の共有情報から再生成する。
            saveCase($c,"旧版から移行","旧版の限定欄は未移行です。必要な項目を確認してください。",false,true);
        }
    });
    if (!verifyDatabase($db,true)) throw new RuntimeException("検査に失敗しました。");
    $count = val("SELECT count(*) FROM cases");
    $db = null;
    if (file_exists(dbPath()) || !rename($tmp,dbPath())) throw new RuntimeException("移行先を確認してください。");
    echo "移行した案件 {$count} 件。公開前に内容と件数を照合してください。\n";
} finally {
    if (is_file($tmp)) unlink($tmp);
}
