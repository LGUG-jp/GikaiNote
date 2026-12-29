<?php
declare(strict_types=1);
function normal(string $s): string
{
    static $map;
    $map ??= array_combine(
        preg_split(
            "//u",
            "０１２３４５６７８９ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ",
            -1,
            PREG_SPLIT_NO_EMPTY,
        ),
        str_split("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"),
    );
    return strtolower(strtr(preg_replace("/\s+/u", "", $s), $map));
}
function openCase(array $c): bool
{
    return in_array($c["status"], OPEN_STATES, true);
}
function pending(array $t): bool
{
    return in_array($t["state"], ["未引受", "引受済"], true);
}
function outstanding(array $c): bool
{
    foreach ($c["tasks"] as $t) {
        if (!in_array($t["state"], ["取消", "確認済"], true)) {
            return true;
        }
    }
    return false;
}
function canSee(array $c): bool
{
    global $u;
    if ($c["status"] === "取消") {
        return false;
    }
    if (isPlanner()) {
        return in_array($c["did"], dec($u["scope"]), true);
    }
    if (!worker()) {
        return false;
    }
    if (ownerOf($c) || ($c["dest"] === $u["dept"] && isManager())) {
        return true;
    }
    foreach ($c["tasks"] as $t) {
        if ($t["did"] === $u["dept"] && $t["state"] !== "取消") {
            return true;
        }
    }
    return false;
}
function loadCase(int $id, ?int $version = null): array
{
    $body = val("SELECT body FROM cases WHERE id=?", [$id]);
    $c = $body ? dec($body) : null;
    must($c && canSee($c), "この案件は表示できません。", 404);
    if ($version !== null && $version !== $c["version"]) {
        $diff = "";
        if (ownerOf($c)) {
            $fields = [];
            foreach (rows("SELECT changed FROM history WHERE cid=? AND version>?", [$id, $version]) as $r) {
                $fields = array_merge($fields, dec($r["changed"]));
            }
            $diff = "変更項目　" . implode("、", array_unique($fields));
        }
        fail(
            "別の更新がありました（第{$version}版 → 第{$c["version"]}版）。" .
                $diff .
                "。入力を控え、最新の記録を確認してください。",
            409,
        );
    }
    return $c;
}
function dictionary(): array
{
    return [
        "title" => "件名",
        "did" => "主担当課",
        "uid" => "担当者",
        "status" => "状態",
        "events" => "発言・答弁",
        "tasks" => "依頼・回答",
        "next" => "次の対応",
        "nd" => "確認日",
        "limit" => "最終期限",
        "decision" => "決定",
        "problem" => "残課題",
        "reason" => "判断理由",
        "summary" => "現状",
        "memo" => "課内メモ",
        "checked" => "点検",
        "dest" => "所管替え",
        "result" => "結果",
        "closed" => "終結日",
        "hold" => "保留理由",
        "resume" => "再開条件",
        "merge" => "統合先",
    ];
}
function resetChecks(array $c): void
{
    foreach (array_unique(array_column($c["events"], "meet")) as $m) {
        $term = val("SELECT term FROM meetings WHERE id=?", [$m]);
        sql(
            "INSERT INTO checks(term,dept) VALUES(?,?)
             ON CONFLICT(term,dept) DO UPDATE SET value='未確認',at=NULL,by=NULL,version=version+1",
            [$term, $c["did"]],
        );
    }
}
function saveCase(
    array &$c,
    string $title,
    string $text,
    bool $progress = true,
    bool $review = false,
    string $performed = "",
): array {
    global $u;
    $id = $c["id"];
    $old = dec(val("SELECT body FROM cases WHERE id=?", [$id]) ?: "{}");
    $c["version"]++;
    $c["stamp"] = stamp();
    if (!$review) {
        $c["checked"] = "";
        $c["checkBy"] = "";
    }
    if ($progress) {
        $c["last"] = max($c["last"], $performed ?: today());
    }
    $changes = [];
    foreach (dictionary() as $key => $name) {
        if (($old[$key] ?? null) !== ($c[$key] ?? null)) {
            $changes[] = $name;
        }
    }
    foreach (["requests", "deadlines", "links"] as $table) {
        sql("DELETE FROM $table WHERE cid=?", [$id]);
    }
    $public = normal(
        sprintf("G-%03d", $id) .
            $c["title"] .
            " " .
            $c["dept"] .
            $c["summary"] .
            $c["decision"] .
            $c["problem"] .
            $c["next"] .
            $c["result"],
    );
    $private = $c["memo"] . $c["reason"] . $c["owner"] . $c["hold"] . $c["resume"];
    $dues = array_filter([$c["limit"]]);
    $waiting = $arrived = false;
    $draft = $c["status"] === "仮登録";
    foreach ($c["events"] as $i => $e) {
        if (!$e["m"]) {
            $draft = true;
        }
        if ($e["explain"] === "要説明") {
            $dues[] = $e["exDate"];
        }
        foreach ($e["promises"] as $pr) {
            if (!$pr["fulfilled"] && $pr["due"]) {
                $dues[] = $pr["due"];
            }
        }
        $words = normal($e["member"] . $e["partyName"] . $e["q"] . $e["a"] . $e["speaker"]);
        sql("INSERT INTO links VALUES(?,?,?,?,?,?,?,?)", [
            $id,
            $e["sid"],
            $i,
            $e["meet"],
            $e["m"],
            $e["party"],
            (int) $e["verified"],
            $words,
        ]);
        $private .=
            $e["source"] .
            $e["draftText"] .
            $e["minutes"] .
            $e["exNote"] .
            $e["why"] .
            implode("", array_column($e["promises"], "proof"));
    }
    foreach ($c["tasks"] as $i => $t) {
        if (pending($t)) {
            $waiting = true;
            $dues[] = $t["due"];
        }
        if (in_array($t["state"], ["回答済", "差戻し"], true)) {
            $arrived = true;
        }
        sql("INSERT INTO requests VALUES(?,?,?,?,?,?,?)", [
            $id,
            $i,
            $t["did"],
            $t["uid"] ?: null,
            $t["state"],
            $t["due"],
            normal($t["dept"] . $t["job"] . $t["reply"]),
        ]);
    }
    foreach (array_unique($dues) as $due) {
        sql("INSERT INTO deadlines VALUES(?,?)", [$id, $due]);
    }
    $near = openCase($c) ? min([...$dues, $c["nd"]]) : $c["closed"];
    $snapshot = enc($c);
    sql(
        "UPDATE cases SET version=?,dept=?,owner=?,dest=?,status=?,nd=?,last=?,checked=?,stamp=?,near=?,late_at=?,waiting=?,arrived=?,draft=?,public_text=?,private_text=?,body=? WHERE id=?",
        [
            $c["version"],
            $c["did"],
            $c["uid"] ?: null,
            $c["dest"] ?: null,
            $c["status"],
            $c["nd"],
            $c["last"],
            $c["checked"],
            $c["stamp"],
            $near,
            $dues ? min($dues) : null,
            (int) $waiting,
            (int) $arrived,
            (int) $draft,
            $public,
            normal($private),
            $snapshot,
            $id,
        ],
    );
    sql(
        "INSERT INTO history(cid,version,at,performed,uid,department,author,title,description,changed,snapshot) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
        [
            $id,
            $c["version"],
            $c["stamp"],
            $performed ?: today(),
            $u["id"],
            $u["dept"] ? dept($u["dept"]) : "",
            $u["name"],
            $title,
            $text,
            enc($changes),
            $snapshot,
        ],
    );
    return ["id" => $id, "version" => $c["version"]];
}
function project(array $c): array
{
    global $u;
    must(canSee($c));
    if (ownerOf($c)) {
        return $c;
    }
    // 共有範囲は許可リストで構成。担当課用の本文、原資料、履歴は送信しない。
    $r = array_intersect_key(
        $c,
        array_flip([
            "id",
            "version",
            "did",
            "dept",
            "title",
            "icon",
            "status",
            "summary",
            "decision",
            "problem",
            "next",
            "nd",
            "limit",
            "last",
            "closed",
            "result",
        ]),
    );
    $r["events"] = [];
    foreach ($c["events"] as $e) {
        $v = array_intersect_key(
            $e,
            array_flip([
                "sid",
                "meet",
                "m",
                "member",
                "party",
                "partyName",
                "kind",
                "q",
                "a",
                "speaker",
                "explain",
                "exDate",
                "verified",
            ]),
        );
        $v["promises"] = array_map(
            fn($p) => array_intersect_key($p, array_flip(["type", "due", "fulfilled"])),
            $e["promises"],
        );
        $r["events"][] = $v;
    }
    $r["tasks"] = [];
    foreach ($c["tasks"] as $i => $t) {
        if (isPlanner()) {
            $r["tasks"][] = ["i" => $i, "dept" => $t["dept"], "due" => $t["due"], "state" => $t["state"]];
        } elseif ($t["did"] === $u["dept"] && $t["state"] !== "取消") {
            $r["tasks"][] = $t + ["i" => $i];
        }
    }
    if (isPlanner()) {
        $r["checked"] = $c["checked"];
        $r["unassigned"] = !$c["uid"];
    }
    if (isManager() && $c["dest"] === $u["dept"]) {
        $r["dest"] = $c["dest"];
        $r["transferReason"] = $c["transferReason"];
    }
    return $r;
}
function statement(array $p, ?array $old = null, bool $draft = false): array
{
    $meet = idOf($p, "meet");
    $m = idOf($p, "m");
    $member = one("SELECT name,party FROM members WHERE id=?", [$m]);
    valid(
        $member !== null && (bool) one("SELECT id FROM meetings WHERE id=?", [$meet]),
        "会議と議員を選んでください。",
    );
    $party = $m ? num($p["party"] ?? $member["party"]) : 0;
    $partyName = val("SELECT name FROM parties WHERE id=?", [$party]);
    valid(is_string($partyName));
    $base = [
        "meet" => $meet,
        "m" => $m,
        "member" => ($old["m"] ?? null) === $m ? $old["member"] : $member["name"],
        "party" => $party,
        "partyName" => $partyName,
        "kind" => $draft ? "質問" : pick($p, "kind", ["質問", "要望", "指摘"]),
        "q" => $draft ? "" : note($p, "q"),
        "a" => $draft ? "" : note($p, "a", false),
        "speaker" => $draft ? "" : txt($p, "speaker", false),
    ];
    $changed = $old && array_intersect_key($old, $base) != $base;
    if ($changed && $old["q"]) {
        valid(txt($p, "whyEdit", false) !== "", "発言・答弁の訂正理由を入力してください。");
    }
    if (!$old || $changed) {
        sql("INSERT INTO statements(original) VALUES(?)", [enc($base)]);
        $base["sid"] = lastId();
    } else {
        $base["sid"] = $old["sid"];
    }
    return $base;
}
function emptyFollowup(): array
{
    return [
        "explain" => "未確認",
        "exDate" => "",
        "exNote" => "",
        "recipient" => "",
        "why" => "",
        "verified" => false,
        "source" => "",
        "draftText" => "",
        "minutes" => "",
        "promises" => [],
    ];
}
// 約束の表記・根拠の訂正は履歴に残し、停滞判定には使わない。
function promiseProgress(array $promises): array
{
    return array_map(
        static fn(array $p) => [$p["type"], $p["due"], $p["fulfilled"], $p["doneOn"]],
        $promises,
    );
}
function recordSpeech(array $p, array &$c): array
{
    $i = num($p["index"] ?? count($c["events"]));
    valid($i <= count($c["events"]));
    $old = $c["events"][$i] ?? null;
    $e = statement($p, $old) + emptyFollowup();
    $e["explain"] = pick($p, "explain", ["未確認", "要説明", "説明済", "不要"]);
    if ($e["explain"] === "不要") {
        $e["why"] = txt($p, "why");
    }
    if ($e["explain"] === "要説明") {
        $e["exDate"] = dt($p, "exDate");
    }
    if ($e["explain"] === "説明済") {
        $e["exDate"] = dt($p, "exDate", true, -1);
        $e["exNote"] = note($p, "exNote");
        $e["recipient"] = txt($p, "recipient");
    }
    $e["verified"] = !empty($p["verified"]);
    $e["source"] = txt($p, "source", false);
    $e["minutes"] = note($p, "minutes", false);
    $e["draftText"] = note($p, "draftText", false);
    $promises = $p["promises"] ?? [];
    valid(
        is_array($promises) && count($promises) <= 30 && (!$promises || $e["a"] !== ""),
        "約束を記録する場合は、実際の答弁も入力してください。",
    );
    foreach ($promises as $pr) {
        valid(is_array($pr));
        $done = !empty($pr["fulfilled"]);
        $e["promises"][] = [
            "type" => pick($pr, "type", ["検討", "調査", "実施", "報告", "その他"]),
            "due" => dt($pr, "due", false),
            "detail" => txt($pr, "detail", false),
            "fulfilled" => $done,
            "proof" => $done ? note($pr, "proof") : "",
            "doneOn" => $done ? dt($pr, "doneOn", true, -1) : "",
        ];
    }
    foreach ($old["promises"] ?? [] as $j => $prior) {
        $new = $e["promises"][$j] ?? null;
        if (
            !$new ||
            $prior["type"] !== $new["type"] ||
            $prior["due"] !== $new["due"] ||
            ($prior["fulfilled"] && !$new["fulfilled"])
        ) {
            valid(txt($p, "whyEdit", false) !== "", "約束の削除・変更理由を入力してください。");
        }
    }
    if (!$old || $old["meet"] !== $e["meet"]) {
        resetChecks($c);
    }
    $c["events"][$i] = $e;
    if (!$old || $old["meet"] !== $e["meet"]) {
        resetChecks($c);
    }
    $real = !$old || !$old["q"] || $old["explain"] !== $e["explain"]
        || promiseProgress($old["promises"]) !== promiseProgress($e["promises"]);
    return saveCase(
        $c,
        $old ? "発言・説明を更新" : "発言を追加",
        $e["member"] .
            "　" .
            $e["kind"] .
            " ／ " .
            $e["explain"] .
            "　" .
            $e["exNote"] .
            "　" .
            txt($p, "whyEdit", false),
        $real,
    );
}
function createCase(array $p): array
{
    global $u;
    must(worker());
    $uid = idOf($p + ["uid" => $u["id"]], "uid");
    if (isset($p["sourceId"])) {
        $source = loadCase(idOf($p, "sourceId"), idOf($p, "sourceVersion"));
        must(ownerOf($source));
        $e = $source["events"][idOf($p, "index")] ?? null;
        valid($e !== null && $e["q"] !== "");
        $event =
            dec(val("SELECT original FROM statements WHERE id=?", [$e["sid"]])) + ["sid" => $e["sid"]] +
            emptyFollowup();
    } else {
        $event = statement($p, null, true) + emptyFollowup();
    }
    $title = txt($p, "title");
    $icon = match (true) {
        (bool) preg_match("/図書|読書|本棚/u", $title) => "book",
        (bool) preg_match("/学校|教育|児童/u", $title) => "school",
        (bool) preg_match("/公園|緑地|森林/u", $title) => "tree",
        (bool) preg_match("/バス|交通/u", $title) => "bus",
        (bool) preg_match("/道路|歩道|通学路/u", $title) => "road",
        (bool) preg_match("/福祉|介護|医療/u", $title) => "heart",
        default => "file",
    };
    sql("INSERT INTO cases DEFAULT VALUES");
    $c = [
        "id" => lastId(),
        "version" => 0,
        "title" => $title,
        "icon" => $icon,
        "did" => $u["dept"],
        "dept" => dept($u["dept"]),
        "uid" => $uid,
        "owner" => person($uid, $u["dept"]),
        "status" => "仮登録",
        "created" => today(),
        "last" => today(),
        "dest" => 0,
        "transferReason" => "",
        "events" => [$event],
        "tasks" => [],
        "nd" => dt($p + ["nd" => plus(3)], "nd", true, 1),
        "next" => txt($p + ["next" => "答弁と担当を確認"], "next"),
    ];
    foreach (
        ["summary", "memo", "reason", "decision", "problem", "hold", "resume", "limit", "closed", "result"]
        as $k
    ) {
        $c[$k] = "";
    }
    resetChecks($c);
    return saveCase(
        $c,
        "仮登録",
        $title . "　" . $event["member"] . (isset($source) ? " ／ 発言元 G-" . $source["id"] : ""),
    );
}
