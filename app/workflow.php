<?php
declare(strict_types=1);
function progress(array $p, array &$c): array
{
    $type = pick($p, "type", ["進捗あり", "変化なし", "課内メモのみ"]);
    if (array_key_exists("memo", $p)) {
        $c["memo"] = note($p, "memo", false);
    }
    if ($type === "課内メモのみ") {
        return saveCase($c, "課内メモを更新", "課内限定の内容を更新しました。", false);
    }
    $when = dt($p + ["performed" => today()], "performed", true, -1);
    $real = $type === "進捗あり";
    if ($when < $c["last"] && empty($p["updateCurrent"])) {
        $text = $real ? note($p, "note") : txt($p, "why");
        return saveCase($c, $real ? "過去の経緯を追記" : "過去の確認を追記", $text, false, false, $when);
    }
    $from = $c["status"];
    $state = pick($p, "status", OPEN_STATES);
    valid($from === "仮登録" ? $state !== "保留" : $state !== "仮登録", "仮登録からは対応中に変更できます。");
    if ($state !== "仮登録") {
        valid($c["events"][0]["q"] !== "", "「発言・答弁」に発言内容を登録してください。");
    }
    $c["hold"] = $state === "保留" ? txt($p, "hold") : "";
    $c["resume"] = $state === "保留" ? txt($p, "resume") : "";
    $c["status"] = $state;
    $before = $c["nd"];
    $c["next"] = txt($p, "next");
    $c["nd"] = dt($p, "nd", true, 1);
    foreach (["decision", "reason", "problem"] as $k) {
        if (isset($p[$k])) {
            $c[$k] = note($p, $k, false);
        }
    }
    if (isset($p["limit"])) {
        $c["limit"] = dt($p, "limit", false);
    }
    if ($real) {
        $c["summary"] = note($p, "note");
    }
    $text =
        ($real ? $c["summary"] : txt($p, "why")) .
        ($from !== $state ? "　$from → $state" : "") .
        "\n次の対応　" .
        $c["next"] .
        "\n次回確認　" .
        $before .
        " → " .
        $c["nd"];
    return saveCase($c, $real ? "進捗を記録" : "状況を確認（変化なし）", $text, $real, false, $when);
}
function requireReceiver(int $did): void
{
    valid(hasReceiver($did), "依頼先に有効な担当者・管理職がいません。管理者に利用者の登録を依頼してください。");
}
function requestWork(array $p, array &$c): array
{
    global $u;
    $did = idOf($p, "dept");
    valid($did !== $c["did"] && $c["dest"] !== $did, "依頼先を確認してください。");
    $department = dept($did);
    requireReceiver($did);
    $t = [
        "did" => $did,
        "dept" => $department,
        "job" => note($p, "job"),
        "due" => dt($p, "due", true, 1),
        "state" => "未引受",
        "reply" => "",
        "uid" => 0,
        "person" => "",
        "sender" => $c["did"],
        "confirmedBy" => "",
        "reason" => "",
    ];
    $c["tasks"][] = $t;
    return saveCase($c, $t["dept"] . "に依頼", $t["job"] . "　期限 " . $t["due"]);
}
function taskStep(array $p, array &$c): array
{
    global $u;
    $i = idOf($p, "index");
    valid(isset($c["tasks"][$i]));
    $t = &$c["tasks"][$i];
    $a = pick($p, "step", ["take", "reply", "return", "check", "again", "due", "cancel"]);
    $receive = in_array($a, ["take", "reply", "return"], true);
    must($receive ? worker() && $t["did"] === $u["dept"] : ownerOf($c));
    $states = [
        "take" => ["未引受"],
        "reply" => ["引受済"],
        "return" => ["未引受", "引受済"],
        "check" => ["回答済"],
        "again" => ["回答済", "差戻し"],
        "due" => ["未引受", "引受済"],
        "cancel" => ["未引受", "引受済", "回答済", "差戻し"],
    ];
    valid(in_array($t["state"], $states[$a], true), "この状態では処理できません。");
    $before = $t["state"];
    $msg = note($p, "msg", !in_array($a, ["check", "take"], true));
    if ($receive) {
        must(!$t["uid"] || $t["uid"] === $u["id"] || isManager(), "担当者または管理職が処理できます。");
        $t["uid"] = $u["id"];
        $t["person"] = $u["name"];
    }
    if ($a === "reply" || $a === "return") {
        $t["reply"] = $msg;
    }
    if ($a === "check") {
        $t["confirmedBy"] = $u["name"];
        $t["confirmedUid"] = $u["id"];
        $msg = $t["reply"];
    }
    if (in_array($a, ["again", "due", "cancel", "return"], true)) {
        $t["reason"] = $msg;
    }
    if ($a === "again") {
        requireReceiver($t["did"]);
        $t["job"] = note($p, "job");
        $t["uid"] = 0;
        $t["person"] = "";
        $t["reply"] = "";
    }
    if ($a === "due" || $a === "again") {
        $d = dt($p, "due", true, 1);
        $msg .= "　期限 " . $t["due"] . " → " . $d;
        $t["due"] = $d;
    }
    $t["state"] = [
        "take" => "引受済",
        "reply" => "回答済",
        "return" => "差戻し",
        "check" => "確認済",
        "again" => "未引受",
        "cancel" => "取消",
        "due" => $before,
    ][$a];
    return saveCase(
        $c,
        $t["dept"] . "　" . ($a === "due" ? "期限変更" : $before . " → " . $t["state"]),
        $t["job"] . "\n" . $msg,
        in_array($a, ["reply", "check", "again"], true),
    );
}
function closureIssues(array $c): array
{
    $issues = [];
    if ($c["status"] !== "対応中") {
        $issues[] = "状態を対応中にしてください";
    }
    if ($c["dest"]) {
        $issues[] = "所管替えを完了してください";
    }
    if (outstanding($c)) {
        $issues[] = "未完了の依頼があります";
    }
    foreach ($c["events"] as $i => $e) {
        $label = "発言" . ($i + 1) . "　";
        if (!$e["m"] || !$e["q"]) {
            $issues[] = $label . "議員・内容の確認が必要です";
        }
        foreach ($e["promises"] as $pr) {
            if (!$pr["fulfilled"] || !$pr["proof"] || !$pr["doneOn"]) {
                $issues[] = $label . $pr["type"] . "の履行記録が必要です";
            }
        }
        if (
            !(
                ($e["explain"] === "不要" && $e["why"]) ||
                ($e["explain"] === "説明済" && $e["recipient"] && $e["exDate"] && $e["exNote"])
            )
        ) {
            $issues[] = $label . "議員への説明が未完了です";
        }
    }
    return $issues;
}
function handoff(array $p): array
{
    global $u;
    must(isManager());
    $rows = $p["rows"] ?? null;
    valid(is_array($rows) && count($rows) > 0 && count($rows) <= 100);
    $uid = idOf($p, "uid");
    $name = $uid ? person($uid, $u["dept"]) : "";
    $why = txt($p, "why");
    $batch = [];
    $labels = [];
    foreach ($rows as $r) {
        $id = idOf($r);
        $batch[$id] ??= loadCase($id, idOf($r, "version"));
        $c = &$batch[$id];
        ver($r, $c["version"]);
        valid(openCase($c));
        if (isset($r["index"])) {
            $i = idOf($r, "index");
            $t = $c["tasks"][$i] ?? null;
            must($t && $t["did"] === $u["dept"] && pending($t));
            $old = "依頼「" . $t["job"] . "」 " . ($t["person"] ?: "未定");
            $c["tasks"][$i]["person"] = $name;
            $c["tasks"][$i]["uid"] = $uid;
            if (!$uid) {
                $c["tasks"][$i]["state"] = "未引受";
            }
        } else {
            must(ownerOf($c));
            $old = $c["owner"] ?: "未定";
            $c["owner"] = $name;
            $c["uid"] = $uid;
        }
        $labels[$id][] = $old . " → " . ($name ?: "未定");
        unset($c);
    }
    foreach ($batch as $id => $c) {
        saveCase($c, "担当者を変更", implode("\n", $labels[$id]) . "　" . $why, false);
        audit("assign", $id);
    }
    return [];
}
function transferDept(string $op, array $p, array &$c): array
{
    global $u;
    must(isManager());
    if ($op === "offer") {
        must(ownerOf($c));
        $dest = idOf($p, "dest");
        valid(!$c["dest"] && $dest !== $c["did"]);
        valid(!outstanding($c), "進行中の他課依頼を確認または取消してから所管替えしてください。");
        valid(
            hasLead($dest),
            "引受先の管理職が登録されていません。",
        );
        $c["dest"] = $dest;
        $c["transferReason"] = txt($p, "why");
        return saveCase($c, "所管替えを依頼", dept($dest) . "　" . $c["transferReason"], false);
    }
    must($c["dest"] && ($u["dept"] === $c["dest"] || ($op === "decline" && ownerOf($c))));
    $c["dest"] = 0;
    $c["transferReason"] = "";
    if ($op === "decline") {
        return saveCase($c, "所管替えを取り下げ・辞退", txt($p, "why"), false);
    }
    valid(!outstanding($c));
    $old = $c["dept"];
    resetChecks($c);
    $c["did"] = $u["dept"];
    $c["dept"] = dept($c["did"]);
    $c["uid"] = $u["id"];
    $c["owner"] = $u["name"];
    // 旧課の限定情報は過去版だけに残し、異動先の画面・検索には持ち出さない。
    $c["memo"] = "";
    foreach ($c["events"] as &$e) {
        $e["source"] = "";
        $e["draftText"] = "";
    }
    unset($e);
    resetChecks($c);
    return saveCase($c, "所管替えを引受", $old . " → " . $c["dept"], false);
}
function mutate(string $op, array $p): array
{
    global $u;
    if ($op === "create") {
        return createCase($p);
    }
    if ($op === "handoff") {
        return handoff($p);
    }
    if ($op === "termCheck") {
        must(isManager());
        $id = idOf($p, "term");
        $did = $u["dept"];
        $r = one("SELECT * FROM checks WHERE term=? AND dept=?", [$id, $did]);
        valid($r !== null, "対象課ではありません。");
        ver($p, $r["version"]);
        $any = (bool) one(
            "SELECT 1 FROM cases c JOIN links l ON l.cid=c.id JOIN meetings m ON m.id=l.meet WHERE c.dept=? AND c.status!='取消' AND m.term=?",
            [$did, $id],
        );
        $s = pick($p, "value", ["未確認", $any ? "登録済" : "対象なし"]);
        sql("UPDATE checks SET value=?,at=?,by=?,version=version+1 WHERE term=? AND dept=?", [
            $s,
            $s === "未確認" ? null : stamp(),
            $u["name"],
            $id,
            $did,
        ]);
        return ["id" => $id];
    }
    $c = loadCase(idOf($p), idOf($p, "version"));
    $id = $c["id"];
    if ($op === "star") {
        if (!empty($p["on"])) {
            sql("INSERT OR IGNORE INTO bookmarks VALUES(?,?)", [$u["id"], $id]);
        } else {
            sql("DELETE FROM bookmarks WHERE uid=? AND cid=?", [$u["id"], $id]);
        }
        return compact("id");
    }
    if ($op === "reopen") {
        must(isManager() && ownerOf($c));
        valid($c["status"] === "終結");
        $c["status"] = "対応中";
        $c["result"] = $c["closed"] = $c["limit"] = "";
        $c["next"] = txt($p, "next");
        $c["nd"] = dt($p, "nd", true, 1);
        $c["problem"] = note($p, "why");
        if (!one("SELECT id FROM users WHERE active=1 AND id=? AND dept=?", [$c["uid"], $c["did"]])) {
            $c["uid"] = $u["id"];
            $c["owner"] = $u["name"];
        }
        resetChecks($c);
        return saveCase($c, "案件を再開", $c["problem"] . "　" . $c["next"]);
    }
    valid(openCase($c), "未終結の案件で操作してください。");
    if ($op === "task") {
        return taskStep($p, $c);
    }
    if (in_array($op, ["offer", "decline", "accept"], true)) {
        return transferDept($op, $p, $c);
    }
    must(ownerOf($c));
    if ($op === "update") {
        return progress($p, $c);
    }
    if ($op === "speech") {
        return recordSpeech($p, $c);
    }
    if ($op === "request") {
        valid(!$c["dest"], "所管替えが完了してから依頼してください。");
        return requestWork($p, $c);
    }
    if ($op === "review") {
        $c["checked"] = today();
        $c["checkBy"] = $u["name"];
        return saveCase($c, "質問取り前の点検", "内容を確認しました。", false, true);
    }
    must(isManager());
    if ($op === "rename") {
        $was = $c["title"] . " ／ " . $c["owner"];
        $c["title"] = txt($p, "title");
        $c["uid"] = idOf($p, "uid");
        $c["owner"] = $c["uid"] ? person($c["uid"], $c["did"]) : "";
        return saveCase(
            $c,
            "基本情報を変更",
            $was . " → " . $c["title"] . " ／ " . $c["owner"] . "　" . txt($p, "why"),
            false,
        );
    }
    if ($op === "finish") {
        $issues = closureIssues($c);
        valid(!$issues, implode("。", $issues));
        $c["closed"] = dt($p, "closed", true, -1);
        valid($c["closed"] >= $c["created"], "登録日以降を指定してください。");
        $c["decision"] = note($p, "decision");
        $c["reason"] = note($p, "reason");
        $c["result"] = pick($p, "result", ["検討終了", "実施済", "見送り", "報告済"]);
        $c["status"] = "終結";
        $c["nd"] = $c["next"] = $c["problem"] = "";
        return saveCase($c, "案件を終結", $c["result"] . "　" . $c["decision"] . "　" . $c["reason"]);
    }
    if ($op === "cancel") {
        valid(!$c["dest"] && !outstanding($c), "依頼や所管替えを先に処理してください。");
        $target = num($p["target"] ?? "" ?: 0);
        $why = note($p, "reason");
        if ($target) {
            $to = loadCase($target, idOf($p, "targetVersion"));
            must(ownerOf($to));
            valid($id !== $target && openCase($to));
            valid(
                !array_intersect(array_column($c["events"], "sid"), array_column($to["events"], "sid")),
                "同じ発言を含むため自動統合できません。必要な記録を確認してから、個別に取り消してください。",
            );
            $to["events"] = array_merge($to["events"], $c["events"]);
            $to["merged"] = array_values(array_unique([...$to["merged"] ?? [], $id, ...$c["merged"] ?? []]));
            resetChecks($to);
            saveCase($to, "重複案件を統合", "G-" . $id . " " . $c["title"] . "　" . $why, false);
        }
        $c["status"] = "取消";
        $c["merge"] = $target;
        resetChecks($c);
        return saveCase($c, "登録を取り消し", $why . ($target ? "　統合先 G-" . $target : ""), false);
    }
    fail("操作を確認してください。");
}
