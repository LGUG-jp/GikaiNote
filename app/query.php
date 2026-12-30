<?php
declare(strict_types=1);
function homeScope(array $p): string
{
    $scope = $p["scope"] ?? "all";
    return $scope === "all" ? "1" : "c.dept=" . num($scope);
}
function metricsSQL(): array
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
        "unassigned" => "(c.dept=0 OR c.owner IS NULL)",
        "stale" => "(c.last<='$stale' AND (c.status!='保留' OR c.nd<='$now'))",
        "soon" => "EXISTS (SELECT 1 FROM deadlines d WHERE d.cid=c.id AND d.due BETWEEN '$now' AND '$soon')",
    ];
    // 氏名は任意。課が決まっていれば氏名の空欄だけでは要確認にしない。
    $f["focus"] = "(" . implode(" OR ", array_diff_key($f, ["unassigned"=>true])) . " OR c.dept=0)";
    $f["open"] = "1";
    return $f;
}
// 補足情報の索引は候補抽出だけに使用する。本文から案件共通・発言単位を再構成するため再保存は不要。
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
    $f = $p["filters"] ?? [];
    valid(is_array($f));
    $q = txt($p, "q", false, 160);
    $where = ["c.status!='取消'"];
    if ($page === "home") $where[] = homeScope($p);
    $bind = [];
    $link = [];
    $cat = txt($p, "cat", false) ?: "all";
    $flags = metricsSQL();
    if ($page === "saved") {
        $ids = $p["stars"] ?? [];
        valid(is_array($ids));
        $where[] = "c.id IN (" . implode(",",array_map("num",$ids)) . ")";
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
    }
    if (!empty($f["status"])) {
        $where[] = "c.status=?";
        $bind[] = pick($f, "status", [...OPEN_STATES, "終結"]);
    }
    if (!empty($f["notChecked"])) {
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
        registerPrivateSearch();
        foreach ($words as $word) {
            $key = normal($word);
            $common = "instr(c.public_text,?)>0 OR instr(l.words,?)>0";
            array_push($bind, $key, $key);
            $common .= " OR (CASE WHEN instr(c.private_text,?)>0 THEN
                (instr(gikai_private_words(c.body,-1),?)>0 OR instr(gikai_private_words(c.body,l.seq),?)>0)
                ELSE 0 END) OR EXISTS(SELECT 1 FROM requests r
                WHERE r.cid=c.id AND instr(r.words,?)>0)";
            array_push($bind, $key, $key, $key, $key);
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
    $sql = "SELECT c.id,r.seq FROM requests r JOIN cases c ON c.id=r.cid WHERE c.status NOT IN ('終結','取消')
        AND r.state NOT IN ('確認済','取消') UNION ALL SELECT id,-1 FROM cases WHERE dest IS NOT NULL";
    $args = [];
    return [
        "count" => (int) val("SELECT COUNT(*) FROM ($sql)", $args),
        "ids" => rows("$sql ORDER BY 1 DESC LIMIT 8", $args),
    ];
}
function checkRows(int $term): array
{
    return rows(
        "SELECT k.*, (SELECT count(DISTINCT c.id) FROM cases c JOIN links l ON c.id=l.cid JOIN meetings m ON m.id=l.meet
        WHERE c.dept=k.dept AND m.term=k.term AND c.status!='取消') AS amount
        FROM checks k WHERE k.term=? ORDER BY k.dept",
        [$term],
    );
}
function view(array $p): array
{
    $page = pick($p, "page", ["home", "cases", "saved", "requests", "members", "audit"]);
    $extra = [];
    $join = "";
    $added = "";
    $order =
        "CASE WHEN c.status='終結' THEN 2 WHEN c.late_at<'" .
        today() .
        "' THEN 0 ELSE 1 END,CASE WHEN c.status!='終結' THEN c.near END,c.near DESC,c.id DESC";
    $sort = $p["sort"] ?? "near";
    if ($sort === "new") {
        $order = "c.stamp DESC,c.id DESC";
    }
    if ($sort === "old") {
        $order = "c.last,c.id";
    }
    if ($page === "home") {
        $s = homeScope($p);
        $extra["counts"] = one(
            "SELECT count(*) AS open,coalesce(sum(c.late_at<'" .
                today() .
                "'),0) AS late,coalesce(sum(c.nd<='" .
                today() .
                "'),0) AS today,coalesce(sum(c.waiting),0) AS waiting FROM cases c WHERE $s AND c.status NOT IN ('終結','取消')",
        );
    }
    if ($page === "members") {
        $mode = ($p["groupView"] ?? "") === "party" ? "party" : "member";
        $extra["directory"] = rows(
            "SELECT l.$mode AS num,COUNT(DISTINCT l.sid) AS amount FROM cases c JOIN links l ON l.cid=c.id WHERE c.status!='取消' GROUP BY l.$mode",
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
                "SELECT count(*) FROM cases c WHERE c.status NOT IN ('取消','終結') AND c.checked<(SELECT cutoff FROM settings)",
            );
        } else {
            $term = idOf($p, "session");
            $extra["checks"] = checkRows($term);
            $p["filters"]["session"] = $term;
        }
    }
    if ($page === "requests") {
        $did = num($p["requestDept"] ?? 0);
        $incoming = ($p["req"] ?? "in") === "in";
        $column = $incoming ? "r.dept" : "r.sender";
        $access = $did ? "$column=$did" : "1";
        $join = " JOIN (SELECT c.id AS cid,r.seq,r.due,r.state IN ('確認済','取消') AS inactive FROM requests r JOIN cases c ON c.id=r.cid WHERE $access) x ON x.cid=c.id";
        $where = "c.status!='取消'";
        $params = [];
        $added = ",x.seq";
        $order = "x.inactive,x.due,c.id DESC,x.seq";
        $extra["pending"] = val("SELECT count(*) FROM cases c $join WHERE $where AND x.inactive=0");
        $column = $incoming ? "dest" : "dept";
        $filter = $did ? " AND $column=$did" : "";
        $extra["transfers"] = array_map(fn($r)=>dec($r["body"]),
            rows("SELECT body FROM cases WHERE dest IS NOT NULL $filter"));
    } else {
        [$where, $params] = condition($p, $page);
    }
    $from = " FROM cases c $join WHERE $where";
    $total = (int) val("SELECT COUNT(*)$from", $params);
    $offset = min(num($p["offset"] ?? 0), max(0, (int) floor(($total - 1) / PER_PAGE) * PER_PAGE));
    $data = rows(
        "SELECT c.body $added $from ORDER BY $order LIMIT " .
            PER_PAGE .
            " OFFSET $offset",
        $params,
    );
    $items = [];
    foreach ($data as $row) {
        $c = dec($row["body"]);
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
                // 現在のページから外れた理由を、同じ検索条件で判断する。
                $extra["selectedMatches"] = (bool) val("SELECT EXISTS(SELECT 1$from AND c.id=?)", [...$params, $s]);
                $extra["selected"] = $c;
            }
        }
    }
    $extra["today"] = today();
    $extra["catalog"] = val("SELECT version FROM catalog");
    return compact("items", "total", "offset") + $extra;
}
function historyOf(array $c): array
{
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
    if ($op === "boot") {
        return directory() + ["today"=>today()];
    }
    if ($op === "view") {
        return view($p);
    }
    if ($op === "trash") {
        return ["items"=>rows("SELECT id,version,json_extract(body,'$.title') AS title FROM cases
            WHERE status='取消' AND json_extract(body,'$.merge')=0 AND json_extract(body,'$.priorStatus') IS NOT NULL ORDER BY stamp DESC")];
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
            "item" => $c,
        ];
    }
    if ($op === "suggest") {
        $q = normal(txt($p, "title", false));
        $m = num($p["m"] ?? 0);
        $skip = num($p["skip"] ?? 0);
        return [
            "results" => rows(
                "SELECT c.id,c.version,json_extract(body,'$.title') AS title FROM cases c WHERE c.id!=? AND c.status NOT IN ('終結','取消') AND
        ((?!='' AND instr(c.public_text,?)>0) OR (?!=0 AND EXISTS(SELECT 1 FROM links l WHERE l.cid=c.id AND l.member=?))) ORDER BY c.id DESC LIMIT 8",
                [$skip, $q, $q, $m, $m],
            ),
        ];
    }
    fail("不明な操作です。", 400);
}

function changeLog(array $c, int $version): array
{
    $id = $c["id"];
    $row = one("SELECT * FROM history WHERE cid=? AND version=?", [$id, $version]);
    valid($row !== null, "指定した版がありません。");
    $new = dec($row["snapshot"]);
    $old = dec(val("SELECT snapshot FROM history WHERE cid=? AND version=?", [$id, $version - 1]) ?: "{}");
    $describe = function (array $a, string $k): string {
        if (!$a) {
            return "";
        }
        if ($k === "owner") {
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
                $part[] = $e["source"] . " " . $e["draftText"] . " " . $e["minutes"];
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
