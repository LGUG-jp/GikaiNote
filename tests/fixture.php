<?php
// テスト専用。空の一時DBだけを作成し、公開先での実行を禁止する。
declare(strict_types=1);
if (PHP_SAPI !== "cli" || !getenv("GIKAI_DATA") || !getenv("TEST_SECRET")) {
    exit(1);
}
require __DIR__ . "/../app/core.php";
require __DIR__ . "/../app/cases.php";
umask(0077);
if (!str_starts_with(basename(dataDir()), "gikai-load-") || file_exists(dbPath()) || !is_dir(dataDir())) {
    exit(1);
}
$db = dbOpen(true);
atomic(function () use ($db) {
    global $u;
    $db->exec(file_get_contents(__DIR__ . "/../app/schema.sql"));
    $db->exec("INSERT INTO departments VALUES(1,'生涯学習課'),(2,'財政課');
 INSERT INTO members(id,name,party) VALUES(1,'佐藤 明子',1);
 INSERT INTO terms(id,name,due) VALUES(1,'12月定例会','2027-01-20');
 INSERT INTO meetings VALUES(1,1,'一般質問','2026-12-15')");
    $hash = password_hash(getenv("TEST_SECRET"), PASSWORD_DEFAULT);
    for ($i = 1; $i <= 20; $i++) {
        sql("INSERT INTO users(login,name,role,dept,hash,must_change) VALUES(?,?,?,?,?,0)", [
            "user" . $i,
            "試験職員" . $i,
            LEAD,
            1,
            $hash,
        ]);
    }
    $u = one("SELECT * FROM users WHERE id=1");
    $e =
        statement([
            "meet" => 1,
            "m" => 1,
            "q" => "図書館の開館時間を延長できませんか",
            "kind" => "質問",
            "a" => "利用状況と経費を調査します。",
        ]) + emptyFollowup();
    $e["promises"] = [
        [
            "type" => "調査",
            "detail" => "利用実績",
            "due" => plus(10),
            "fulfilled" => false,
            "proof" => "",
            "doneOn" => "",
        ],
    ];
    $task = [
        "did" => 2,
        "dept" => "財政課",
        "job" => "経費を試算してください",
        "due" => plus(2),
        "uid" => 0,
        "person" => "",
        "state" => "未引受",
        "reply" => "",
    ];
    $c = [
        "version" => 0,
        "did" => 1,
        "dept" => "生涯学習課",
        "uid" => 1,
        "owner" => "試験職員1",
        "status" => "対応中",
        "events" => [$e],
        "tasks" => [],
        "summary" => "利用者数と経費を調査しています。",
        "icon" => "book",
        "next" => "関係者と打ち合わせる",
        "created" => today(),
        "last" => today(),
        "dest" => 0,
        "nd" => plus(3),
    ];
    foreach (["limit", "memo", "decision", "problem", "reason", "result", "hold", "resume", "closed"] as $k) {
        $c[$k] = "";
    }
    $next = plus(10);
    $past = plus(-1);
    for ($i = 1; $i <= 10000; $i++) {
        sql("INSERT INTO cases DEFAULT VALUES");
        $c["id"] = lastId();
        $c["title"] = ($i % 10 === 0 ? "図書館の開館時間延長" : "公共施設の利用実態") . $i;
        $c["events"][0]["promises"][0]["due"] = $i % 5 === 0 ? $past : $next;
        $c["tasks"] = $i % 3 === 0 ? [$task] : [];
        $c["version"] = 0;
        saveCase($c, "案件を登録", "試験データ");
    }
});
