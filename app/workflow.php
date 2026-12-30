<?php
declare(strict_types=1);
function progress(array $p, array &$c): array
{
    $type = pick($p, "type", ["進捗あり", "変化なし", "共有メモのみ"]);
    if (array_key_exists("memo", $p)) {
        $c["memo"] = note($p, "memo", false);
    }
    if ($type === "共有メモのみ") {
        return saveCase($c, "共有メモを更新", "共有メモを更新しました。", false);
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
function requestWork(array $p, array &$c): array
{
    $did = idOf($p, "dept");
    valid($did !== $c["did"] && $c["dest"] !== $did, "依頼先を確認してください。");
    $department = dept($did);
    valid($did > 0 && $c["did"] > 0, "先に主担当課を設定してください。");
    $t = [
        "did" => $did,
        "dept" => $department,
        "job" => note($p, "job"),
        "due" => dt($p, "due", true, 1),
        "state" => "未引受",
        "reply" => "",
        "person" => "",
        "sender" => $c["did"],
        "reason" => "",
    ];
    $c["tasks"][] = $t;
    return saveCase($c, $t["dept"] . "に依頼", $t["job"] . "　期限 " . $t["due"]);
}
function taskStep(array $p, array &$c): array
{
    $i = idOf($p, "index");
    valid(isset($c["tasks"][$i]));
    $t = &$c["tasks"][$i];
    $a = pick($p, "step", ["take", "reply", "return", "check", "again", "due", "cancel"]);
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
    if ($a === "reply" || $a === "return") {
        $t["reply"] = $msg;
    }
    if ($a === "check") {
        $msg = $t["reply"];
    }
    if (in_array($a, ["again", "due", "cancel", "return"], true)) {
        $t["reason"] = $msg;
    }
    if ($a === "again") {
        $t["job"] = note($p, "job");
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
function transferDept(string $op, array $p, array &$c): array
{
    if ($op === "offer") {
        $dest = idOf($p, "dest");
        valid(!$c["dest"] && $dest !== $c["did"]);
        valid(!outstanding($c), "進行中の他課依頼を確認または取消してから所管替えしてください。");
        valid($dest > 0);
        $c["dest"] = $dest;
        $c["transferReason"] = txt($p, "why");
        return saveCase($c, "所管替えを依頼", dept($dest) . "　" . $c["transferReason"], false);
    }
    valid((bool)$c["dest"]);
    $dest = $c["dest"];
    $c["dest"] = 0;
    $c["transferReason"] = "";
    if ($op === "decline") {
        return saveCase($c, "所管替えを取り下げ・辞退", txt($p, "why"), false);
    }
    valid(!outstanding($c));
    $old = $c["dept"];
    resetChecks($c);
    $c["did"] = $dest;
    $c["dept"] = dept($c["did"]);
    $c["owner"] = "";
    resetChecks($c);
    return saveCase($c, "所管替えを引受", $old . " → " . $c["dept"], false);
}
function mutate(string $op, array $p): array
{
    if ($op === "create") {
        return createCase($p);
    }
    if ($op === "termCheck") {
        $id = idOf($p, "term");
        $did = idOf($p,"dept");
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
            "",
            $id,
            $did,
        ]);
        return ["id" => $id];
    }
    $id = idOf($p);
    if ($op === "restore") {
        $body = val("SELECT body FROM cases WHERE id=? AND status='取消'", [$id]);
        valid((bool)$body);
        $c = dec($body);
        ver($p,$c["version"]);
        valid(empty($c["merge"]) && isset($c["priorStatus"]));
        $c["status"] = $c["priorStatus"];
        unset($c["priorStatus"]);
        resetChecks($c);
        return saveCase($c,"取消を元に戻す","",false);
    }
    $c = loadCase($id, idOf($p, "version"));
    if ($op === "reopen") {
        valid($c["status"] === "終結");
        $c["status"] = "対応中";
        $c["result"] = $c["closed"] = $c["limit"] = "";
        $c["next"] = txt($p, "next");
        $c["nd"] = dt($p, "nd", true, 1);
        $c["problem"] = note($p, "why");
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
        return saveCase($c, "質問取り前の点検", "内容を確認しました。", false, true);
    }
    if ($op === "rename") {
        $was = $c["title"] . " ／ " . $c["owner"];
        $c["title"] = txt($p, "title");
        $c["owner"] = txt($p,"owner",false,70);
        $did = num($p["dept"] ?? $c["did"]);
        if ($did !== $c["did"]) {
            valid(!$c["dest"] && !outstanding($c), "未処理の依頼があります。");
            resetChecks($c);
            $c["dept"] = dept($did);
            $c["did"] = $did;
            resetChecks($c);
        }
        return saveCase(
            $c,
            "基本情報を変更",
            $was . " → " . $c["title"] . " ／ " . $c["owner"] . "　" . txt($p, "why",false),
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
        $c["priorStatus"] = $c["status"];
        $c["status"] = "取消";
        $c["merge"] = $target;
        resetChecks($c);
        return saveCase($c, "登録を取り消し", $why . ($target ? "　統合先 G-" . $target : ""), false);
    }
    fail("操作を確認してください。");
}
