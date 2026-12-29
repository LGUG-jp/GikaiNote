<?php
declare(strict_types=1);
function scopeSQL(bool $shared = false, string $col = "c.dept"): string
{
    global $u;
    if (isPlanner()) {
        return "$col IN (" . implode(",", array_map("num", dec($u["scope"]))) . ")";
    }
    must(worker());
    $did = (int) $u["dept"];
    if (!$shared) {
        return "$col=$did";
    }
    $transfer = isManager() ? " OR c.dest=$did" : "";
    return "(c.dept=$did OR c.id IN (SELECT cid FROM requests WHERE dept=$did AND state!='取消')$transfer)";
}
// 共有案件の期日は共有概要・発言と自課の未回答依頼だけから抽出する。
function visibleDeadlinesSQL(int $did): string
{
    return "SELECT json_extract(c.body,'$.limit') AS due WHERE json_extract(c.body,'$.limit')!=''
        UNION ALL SELECT r.due FROM requests r WHERE r.cid=c.id AND r.dept=$did AND r.state IN ('未引受','引受済')
        UNION ALL SELECT json_extract(e.value,'$.exDate') FROM json_each(c.body,'$.events') e
            WHERE json_extract(e.value,'$.explain')='要説明' AND json_extract(e.value,'$.exDate')!=''
        UNION ALL SELECT json_extract(p.value,'$.due') FROM json_each(c.body,'$.events') e,
            json_each(e.value,'$.promises') p
            WHERE json_extract(p.value,'$.fulfilled')=0 AND json_extract(p.value,'$.due')!=''";
}
function metricsSQL(?int $sharedDept = null): array
{
    $now = today();
    $soon = plus(7);
    $stale = plus(-30);
    $f = [
        "late" => "c.late_at<'$now'",
        "today" => "c.nd<='$now'",
        "waiting" => "c.waiting=1",
        "arrived" => "c.arrived=1",
        "draft" => "c.draft=1",
        "unassigned" => "c.owner IS NULL",
        "stale" => "(c.last<='$stale' AND (c.status!='保留' OR c.nd<='$now'))",
        "soon" => "EXISTS (SELECT 1 FROM deadlines d WHERE d.cid=c.id AND d.due BETWEEN '$now' AND '$soon')",
    ];
    if ($sharedDept !== null) {
        $did = $sharedDept;
        $visible = visibleDeadlinesSQL($did);
        $own = "c.dept=$did";
        $f["late"] = "(CASE WHEN $own THEN {$f["late"]} ELSE EXISTS(SELECT 1 FROM ($visible) WHERE due<'$now') END)";
        $f["soon"] = "(CASE WHEN $own THEN {$f["soon"]} ELSE EXISTS(SELECT 1 FROM ($visible) WHERE due BETWEEN '$now' AND '$soon') END)";
        $f["waiting"] = "(CASE WHEN $own THEN c.waiting=1 ELSE EXISTS(SELECT 1 FROM requests r
            WHERE r.cid=c.id AND r.dept=$did AND r.state IN ('未引受','引受済')) END)";
        $f["arrived"] = "(CASE WHEN $own THEN c.arrived=1 ELSE EXISTS(SELECT 1 FROM requests r
            WHERE r.cid=c.id AND r.dept=$did AND r.state IN ('回答済','差戻し')) END)";
        $f["unassigned"] = "($own AND c.owner IS NULL)";
    }
    $f["focus"] = "(" . implode(" OR ", $f) . ")";
    $f["open"] = "1";
    return $f;
}
// 既存の限定欄索引は候補抽出だけに使用する。本文から案件共通・発言単位を再構成するため再保存は不要。
function registerPrivateSearch(): void
{
    global $db;
    $db->sqliteCreateFunction("gikai_private_words", static function (string $body, int $seq): string {
        static $lastBody = null, $case = [], $words = [];
        if ($lastBody !== $body) {
            $lastBody = $body;
            $case = dec($body);
            $words = [];
        }
        if (!isset($words[$seq])) {
            if ($seq === -1) {
                $words[$seq] = normal($case["memo"] . $case["reason"] . $case["owner"] . $case["hold"] . $case["resume"]);
            } else {
                $e = $case["events"][$seq];
                $words[$seq] = normal($e["source"] . $e["draftText"] . $e["minutes"] . $e["exNote"] .
                    $e["why"] . implode("", array_column($e["promises"], "proof")));
            }
        }
        return $words[$seq];
    }, 2, PDO::SQLITE_DETERMINISTIC);
}
function condition(array $p, string $page): array
{
    global $u;
    $f = $p["filters"] ?? [];
    valid(is_array($f));
    $q = txt($p, "q", false, 160);
    $shared = in_array($page, ["cases", "saved"], true);
    $did = (int) $u["dept"];
    $uid = (int) $u["id"];
    $authorized = scopeSQL($shared);
    $where = ["c.status!='取消'", $authorized];
    $bind = [];
    $link = [];
    $cat = txt($p, "cat", false) ?: "all";
    $flags = metricsSQL($shared && !isPlanner() ? $did : null);
    if ($page === "home" && worker() && ($p["scope"] ?? "") === "me") {
        $where[] = "c.owner=$uid";
    }
    if ($page === "saved") {
        $where[] = "c.id IN(SELECT cid FROM bookmarks WHERE uid=$uid)";
    }
    if ($cat !== "all") {
        valid(isset($flags[$cat]));
        $where[] = "c.status!='終結'";
        $where[] = $flags[$cat];
    }
    if (isset($f["dept"])) {
        $where[] = "c.dept=" . idOf($f, "dept");
    }
    if (isset($f["co"])) {
        $co = idOf($f, "co");
        $where[] = "c.id IN (SELECT cid FROM requests WHERE dept=$co AND state!='取消')";
        if (!isPlanner() && $co !== $did) {
            $where[] = scopeSQL();
        }
    }
    if (!empty($f["status"])) {
        $where[] = "c.status=?";
        $bind[] = pick($f, "status", [...OPEN_STATES, "終結"]);
    }
    if (!empty($f["notChecked"])) {
        $where[] = scopeSQL();
        $where[] = "c.status!='終結' AND c.checked<(SELECT cutoff FROM settings)";
    }
    if (isset($f["member"])) {
        $link[] = "l.member=" . idOf($f, "member");
    }
    if (isset($f["party"])) {
        $link[] = "l.party=" . idOf($f, "party");
    }
    if (isset($f["session"])) {
        $link[] = "m.term=" . idOf($f, "session");
    }
    if (!empty($f["unverified"])) {
        $link[] = "l.verified=0";
    }
    if (!empty($f["year"])) {
        $y = idOf($f, "year");
        valid($y >= 1999 && $y < 2100);
        $next = $y + 1;
        $link[] = "m.held>='$y-04-01' AND m.held<'$next-04-01'";
    }
    if (!empty($f["meet"])) {
        $link[] = "m.name=?";
        $bind[] = txt($f, "meet");
    }
    if ($q !== "") {
        $words = preg_split("/\s+/u", $q, -1, PREG_SPLIT_NO_EMPTY);
        valid(count($words) <= 10, "検索語は10個以内にしてください。");
        if (!isPlanner()) {
            registerPrivateSearch();
        }
        foreach ($words as $word) {
            $key = normal($word);
            $common = "instr(c.public_text,?)>0 OR instr(l.words,?)>0";
            array_push($bind, $key, $key);
            if (!isPlanner()) {
                $common .= " OR (CASE WHEN c.dept=$did AND instr(c.private_text,?)>0 THEN
                    (instr(gikai_private_words(c.body,-1),?)>0 OR instr(gikai_private_words(c.body,l.seq),?)>0)
                    ELSE 0 END) OR EXISTS(SELECT 1 FROM requests r
                    WHERE r.cid=c.id AND (c.dept=$did OR (r.dept=$did AND r.state!='取消')) AND instr(r.words,?)>0)";
                array_push($bind, $key, $key, $key, $key);
            }
            $link[] = "($common)";
        }
    }
    $same = $link ? implode(" AND ", $link) : "1";
    if ($page === "members") {
        $where[] = $same;
    } elseif ($link) {
        $where[] = "EXISTS(SELECT 1 FROM links l JOIN meetings m ON m.id=l.meet WHERE l.cid=c.id AND $same)";
    }
    return [implode(" AND ", $where), $bind];
}
function notices(): array
{
    global $u;
    if (!worker()) {
        return [];
    }
    $did = $u["dept"];
    $sql = "SELECT c.id,r.seq FROM requests r JOIN cases c ON c.id=r.cid WHERE c.status NOT IN ('終結','取消')
    AND ((r.dept=? AND r.state IN ('未引受','引受済')) OR (c.dept=? AND r.state IN ('回答済','差戻し')))";
    if (isManager()) {
        $sql .= " UNION ALL SELECT id,-1 FROM cases WHERE dest=" . (int) $did;
    }
    $args = [$did, $did];
    return [
        "count" => (int) val("SELECT COUNT(*) FROM ($sql)", $args),
        "ids" => rows("$sql ORDER BY 1 DESC LIMIT 8", $args),
    ];
}
function checkRows(int $term): array
{
    $scope = scopeSQL(false, "k.dept");
    return rows(
        "SELECT k.*, (SELECT count(DISTINCT c.id) FROM cases c JOIN links l ON c.id=l.cid JOIN meetings m ON m.id=l.meet
        WHERE c.dept=k.dept AND m.term=k.term AND c.status!='取消') AS amount
        FROM checks k WHERE k.term=? AND $scope ORDER BY k.dept",
        [$term],
    );
}
function view(array $p): array
{
    global $u;
    must(worker() || isPlanner());
    $page = pick($p, "page", ["home", "cases", "saved", "requests", "members", "audit", "handoff"]);
    $scope = scopeSQL();
    $did = (int) $u["dept"];
    $uid = $u["id"];
    $extra = [];
    $join = "";
    $added = "";
    $order =
        "CASE WHEN c.status='終結' THEN 2 WHEN c.late_at<'" .
        today() .
        "' THEN 0 ELSE 1 END,CASE WHEN c.status!='終結' THEN c.near END,c.near DESC,c.id DESC";
    if (in_array($page, ["cases", "saved"], true) && !isPlanner()) {
        $visible = visibleDeadlinesSQL($did);
        $near = "CASE WHEN c.dept=$did OR c.status='終結' THEN c.near
            ELSE min(c.nd,coalesce((SELECT min(due) FROM ($visible)),c.nd)) END";
        $late = metricsSQL($did)["late"];
        $order = "CASE WHEN c.status='終結' THEN 2 WHEN $late THEN 0 ELSE 1 END,
            CASE WHEN c.status!='終結' THEN $near END,($near) DESC,c.id DESC";
    }
    $sort = $p["sort"] ?? "near";
    if ($sort === "new") {
        $order = "c.stamp DESC,c.id DESC";
    }
    if ($sort === "old") {
        $order = "c.last,c.id";
    }
    if ($page === "home") {
        $s = $scope . (worker() && ($p["scope"] ?? "") === "me" ? " AND c.owner=$uid" : "");
        $extra["counts"] = one(
            "SELECT count(*) AS open,coalesce(sum(c.late_at<'" .
                today() .
                "'),0) AS late,coalesce(sum(c.nd<='" .
                today() .
                "'),0) AS today,coalesce(sum(c.waiting),0) AS waiting FROM cases c WHERE $s AND c.status NOT IN ('終結','取消')",
        );
    }
    if ($page === "saved") {
        $extra["savedCount"] = (int) val("SELECT count(*) FROM cases c WHERE c.status!='取消' AND " .
            scopeSQL(true) . " AND EXISTS(SELECT 1 FROM bookmarks b WHERE b.cid=c.id AND b.uid=$uid)");
    }
    if ($page === "members") {
        $mode = ($p["groupView"] ?? "") === "party" ? "party" : "member";
        $extra["directory"] = rows(
            "SELECT l.$mode AS num,COUNT(DISTINCT l.sid) AS amount FROM cases c JOIN links l ON l.cid=c.id WHERE c.status!='取消' AND $scope GROUP BY l.$mode",
        );
        $join = " JOIN links l ON l.cid=c.id JOIN meetings m ON m.id=l.meet";
        $added = ",l.seq";
        $order = "m.held DESC,c.id DESC,l.seq";
        $p["filters"][$mode] = idOf($p, "member");
    }
    if ($page === "audit") {
        if (!empty($p["inspect"])) {
            $p["cat"] = "open";
            $order = "c.checked,c.id DESC";
            $extra["left"] = val(
                "SELECT count(*) FROM cases c WHERE $scope AND c.status NOT IN ('取消','終結') AND c.checked<(SELECT cutoff FROM settings)",
            );
        } else {
            $term = idOf($p, "session");
            $extra["checks"] = checkRows($term);
            $p["filters"]["session"] = $term;
        }
    }
    if ($page === "requests" || $page === "handoff") {
        must(worker() && ($page === "requests" || isManager()));
        $in = ($p["req"] ?? "") === "in";
        $access = $in ? "r.dept=$did AND r.state!='取消'" : "c.dept=$did";
        if ($page === "handoff") {
            $access = "r.dept=$did AND r.state IN ('未引受','引受済')";
            $o = empty($p["owner"]) ? "" : "=" . idOf($p, "owner");
            $access .= $o ? " AND r.person$o" : "";
            $base =
                "SELECT id AS cid,-1 AS seq,nd AS due,0 AS inactive FROM cases WHERE dept=$did AND status NOT IN ('取消','終結')" .
                ($o ? " AND owner$o" : "") .
                " UNION ALL ";
        } else {
            $base = "";
        }
        $join = " JOIN ($base SELECT c.id AS cid,r.seq,r.due,r.state IN ('確認済','取消') AS inactive FROM requests r JOIN cases c ON c.id=r.cid WHERE $access) x ON x.cid=c.id";
        $where = "c.status!='取消'";
        $params = [];
        $added = ",x.seq";
        $order = "x.inactive,x.due,c.id DESC,x.seq";
        $extra["pending"] = val("SELECT count(*) FROM cases c $join WHERE $where AND x.inactive=0");
        if (isManager()) {
            $extra["transfers"] = array_map(
                fn($r) => project(dec($r["body"])),
                rows("SELECT body FROM cases WHERE dest=$did OR (dept=$did AND dest IS NOT NULL)"),
            );
        }
    } else {
        [$where, $params] = condition($p, $page);
    }
    $from = " FROM cases c $join WHERE $where";
    $total = (int) val("SELECT COUNT(*)$from", $params);
    $offset = min(num($p["offset"] ?? 0), max(0, (int) floor(($total - 1) / PER_PAGE) * PER_PAGE));
    $data = rows(
        "SELECT c.body,EXISTS(SELECT 1 FROM bookmarks b WHERE b.cid=c.id AND b.uid=$uid) AS star $added $from ORDER BY $order LIMIT " .
            PER_PAGE .
            " OFFSET $offset",
        $params,
    );
    $items = [];
    foreach ($data as $row) {
        $c = project(dec($row["body"]));
        $c["star"] = (bool) $row["star"];
        if (isset($row["seq"])) {
            $c["seq"] = $row["seq"];
        }
        $items[] = $c;
    }
    $extra["notices"] = notices();
    if (!empty($p["selected"])) {
        $s = idOf($p, "selected");
        if (!in_array($s, array_column($items, "id"), true)) {
            $body = val("SELECT body FROM cases WHERE id=?", [$s]);
            if ($body && canSee($c = dec($body))) {
                // 現在のページから外れた理由を、同じ認可・検索条件で判断する。
                $extra["selectedMatches"] = (bool) val("SELECT EXISTS(SELECT 1$from AND c.id=?)", [...$params, $s]);
                $extra["selected"] = project($c) + [
                    "star" => (bool) one("SELECT 1 FROM bookmarks WHERE uid=? AND cid=?", [$uid, $s]),
                ];
            }
        }
    }
    $extra["today"] = today();
    $extra["catalog"] = val("SELECT version FROM catalog");
    return compact("items", "total", "offset") + $extra;
}
function historyOf(array $c): array
{
    must(ownerOf($c));
    $ids = array_map("num", [$c["id"], ...$c["merged"] ?? []]);
    $log = rows(
        "SELECT cid,version,at,performed AS date,department,author,title,description AS text,changed FROM history WHERE cid IN (" .
            implode(",", $ids) .
            ") ORDER BY id DESC",
    );
    foreach ($log as &$r) {
        $r["changed"] = dec($r["changed"]);
    }
    return $log;
}
function printData(array $p): array
{
    $ids = $p["rows"] ?? null;
    valid(is_array($ids) && count($ids) > 0 && count($ids) <= 300, "印刷件数を確認してください。");
    $list = [];
    foreach ($ids as $r) {
        $c = loadCase(idOf($r), idOf($r, "version"));
        $e = $c["events"][idOf($r, "index")] ?? null;
        valid($e !== null);
        $list[] = [
            "c" => array_intersect_key(
                $c,
                array_flip(["id", "title", "status", "dept", "summary", "decision", "problem", "next", "nd"]),
            ),
            "e" => array_intersect_key(
                $e,
                array_flip(["meet", "member", "partyName", "m", "kind", "q", "a", "explain", "exDate"]),
            ),
        ];
        audit("print", $c["id"]);
    }
    return ["records" => $list];
}
function readOperation(string $op, array $p): array
{
    global $u;
    if ($op === "boot") {
        return userInfo() + ($u["must_change"] ? [] : directory());
    }
    must(!$u["must_change"], "先にパスワードを変更してください。");
    if ($op === "view") {
        return view($p);
    }
    if ($op === "admin") {
        must($u["role"] === ADMIN);
        return directory() + [
            "audit" => rows(
                "SELECT a.*,u.login FROM audit a LEFT JOIN users u ON a.uid=u.id ORDER BY a.id DESC LIMIT 100",
            ),
        ];
    }
    if ($op === "changes") {
        return changeLog(loadCase(idOf($p)), idOf($p, "version"));
    }
    if ($op === "history") {
        return ["history" => historyOf(loadCase(idOf($p)))];
    }
    if ($op === "detail") {
        $c = loadCase(idOf($p));
        return [
            "item" => project($c) + [
                "star" => (bool) one("SELECT 1 FROM bookmarks WHERE uid=? AND cid=?", [$u["id"], $c["id"]]),
            ],
        ];
    }
    if ($op === "suggest") {
        must(worker());
        $q = normal(txt($p, "title", false));
        $m = num($p["m"] ?? 0);
        $skip = num($p["skip"] ?? 0);
        return [
            "results" => rows(
                "SELECT c.id,c.version,json_extract(body,'$.title') AS title FROM cases c WHERE c.dept=? AND c.id!=? AND c.status NOT IN ('終結','取消') AND
        ((?!='' AND instr(c.public_text,?)>0) OR (?!=0 AND EXISTS(SELECT 1 FROM links l WHERE l.cid=c.id AND l.member=?))) ORDER BY c.id DESC LIMIT 8",
                [$u["dept"], $skip, $q, $q, $m, $m],
            ),
        ];
    }
    fail("不明な操作です。", 400);
}

// 履歴の明細は現在の主担当課だけに返す。所管替え前の版は課内限定情報を除外する。
function changeLog(array $c, int $version): array
{
    must(ownerOf($c));
    $id = $c["id"];
    $row = one("SELECT * FROM history WHERE cid=? AND version=?", [$id, $version]);
    valid($row !== null, "指定した版がありません。");
    $new = dec($row["snapshot"]);
    $old = dec(val("SELECT snapshot FROM history WHERE cid=? AND version=?", [$id, $version - 1]) ?: "{}");
    $describe = function (array $a, string $k) use ($c): string {
        if (!$a) {
            return "";
        }
        $same = $a["did"] === $c["did"];
        if ($k === "memo" && !$same) {
            return "旧課の限定情報";
        }
        if ($k === "uid") {
            return $a["owner"] ?: "担当未定";
        }
        if ($k === "did") {
            return $a["dept"];
        }
        if ($k === "dest") {
            return $a["dest"] ? dept($a["dest"]) : "";
        }
        if ($k === "tasks") {
            $out = [];
            foreach ($a["tasks"] as $t) {
                $out[] = implode("　", [
                    $t["dept"],
                    $t["job"],
                    $t["due"],
                    $t["person"],
                    $t["state"],
                    $t["reply"],
                    $t["reason"] ?? "",
                ]);
            }
            return implode("\n", $out);
        }
        if ($k === "events") {
            $out = [];
            foreach ($a["events"] as $i => $e) {
                $part = [
                    $i + 1 . ". " . $e["member"] . "（" . $e["partyName"] . "）",
                    $e["kind"] . "　" . $e["q"],
                    "答弁　" . $e["speaker"] . " " . $e["a"],
                ];
                foreach ($e["promises"] as $p) {
                    $part[] =
                        $p["type"] .
                        "　" .
                        $p["detail"] .
                        "　" .
                        $p["due"] .
                        "　" .
                        ($p["fulfilled"] ? $p["doneOn"] . " " . $p["proof"] : "未履行");
                }
                $part[] =
                    "説明　" .
                    $e["explain"] .
                    "　" .
                    $e["recipient"] .
                    " " .
                    $e["exDate"] .
                    " " .
                    $e["exNote"] .
                    $e["why"];
                $part[] = $e["verified"] ? "照合済" : "未照合";
                if ($same) {
                    $part[] = $e["source"] . " " . $e["draftText"] . " " . $e["minutes"];
                }
                $out[] = implode("\n", $part);
            }
            return implode("\n\n", $out);
        }
        return (string) ($a[$k] ?? "");
    };
    $rows = [];
    foreach (dictionary() as $k => $label) {
        if (($old[$k] ?? null) === ($new[$k] ?? null)) {
            continue;
        }
        $before = $describe($old, $k);
        $after = $describe($new, $k);
        if ($before !== $after) {
            $rows[] = compact("label", "before", "after");
        }
    }
    return compact("rows");
}
