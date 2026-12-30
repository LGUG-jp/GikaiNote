<?php
declare(strict_types=1);
function secureTransport(): bool
{
    $tls = in_array(strtolower($_SERVER["HTTPS"] ?? ""), ["on", "1"], true);
    $local =
        PHP_SAPI === "cli-server" &&
        in_array($_SERVER["REMOTE_ADDR"] ?? "", ["127.0.0.1", "::1"], true) &&
        preg_match('/^(127\.0\.0\.1|localhost|\[::1\])(:[0-9]+)?$/Di', $_SERVER["HTTP_HOST"] ?? "");
    must($tls || $local, "庁内の HTTPS で開いてください。");
    return $tls;
}
function startSession(bool $secure): void
{
    $dir = dataDir() . "/sessions";
    if (!is_dir($dir) && !@mkdir($dir, 0700) && !is_dir($dir)) {
        fail("セッションの保存先を確認してください。", 503);
    }
    session_save_path($dir);
    session_name("GIKAI" . substr(hash("sha256", __DIR__), 0, 12));
    ini_set("session.use_strict_mode", "1");
    ini_set("session.use_only_cookies", "1");
    ini_set("session.gc_maxlifetime", (string) IDLE_LIMIT);
    session_set_cookie_params([
        "path" => rtrim(str_replace("\\", "/", dirname($_SERVER["SCRIPT_NAME"])), "/") . "/",
        "secure" => $secure,
        "httponly" => true,
        "samesite" => "Strict",
    ]);
    if (!session_start()) {
        fail("セッションを開始できません。", 503);
    }
    $_SESSION["csrf"] ??= bin2hex(random_bytes(24));
}
function directory(): array
{
    $d = rows("SELECT * FROM departments WHERE id>0 ORDER BY id");
    $a = [
        "catalog" => val("SELECT version FROM catalog"),
        "departments" => $d,
        "parties" => rows("SELECT * FROM parties ORDER BY id"),
        "members" => rows("SELECT * FROM members ORDER BY id"),
        "terms" => rows("SELECT * FROM terms ORDER BY id DESC"),
        "meetings" => rows("SELECT * FROM meetings ORDER BY held DESC,id DESC"),
        "settings" => one("SELECT * FROM settings"),
    ];
    $a["targets"] = rows("SELECT term,dept FROM checks");
    return $a;
}
function departmentSet(array $p): array
{
    $ids = $p["depts"] ?? [];
    valid(is_array($ids), "対象課を選択してください。");
    $ids = array_values(array_unique(array_map("num", $ids)));
    foreach ($ids as $id) {
        valid($id > 0);
        dept($id);
    }
    return $ids;
}
function configure(string $op, array $p): array
{

    $id = num($p["id"] ?? 0);
    switch ($op) {
        case "department":
        case "party":
            $table = $op === "department" ? "departments" : "parties";
            if ($id) {
                ver($p, (int)val("SELECT version FROM catalog"));
                valid((bool)one("SELECT id FROM $table WHERE id=?", [$id]));
                $name = txt($p,"name",true,70);
                sql("UPDATE $table SET name=? WHERE id=?", [$name,$id]);
                if ($op === "department") renameDepartment($id, $name);
                return compact("id");
            }
            sql("INSERT INTO $table(name) VALUES(?)", [txt($p, "name", true, 70)]);
            return ["id" => lastId()];
        case "member":
            $name = txt($p, "name", true, 70);
            valid($name !== "未確認", "「未確認」は議員名として登録できません。");
            $party = idOf($p, "party");
            valid((bool) one("SELECT id FROM parties WHERE id=?", [$party]));
            if (!$id) {
                sql("INSERT INTO members(name,party) VALUES(?,?)", [$name, $party]);
                $id = lastId();
            } else {
                $m = one("SELECT * FROM members WHERE id=?", [$id]);
                valid($m !== null);
                ver($p, $m["version"]);
                sql("UPDATE members SET name=?,party=?,version=version+1 WHERE id=?", [$name, $party, $id]);
            }
            return compact("id");
        case "term":
            $due = dt($p, "due");
            $name = txt($p, "name", true, 80);
            $depts = departmentSet($p);
            if (!$id) {
                sql("INSERT INTO terms(name,due) VALUES(?,?)", [$name, $due]);
                $id = lastId();
            } else {
                $term = one("SELECT * FROM terms WHERE id=?", [$id]);
                valid($term !== null);
                ver($p, $term["version"]);
                sql("UPDATE terms SET name=?,due=?,version=version+1 WHERE id=?", [$name,$due,$id]);
                foreach (rows("SELECT dept FROM checks WHERE term=?", [$id]) as $r) {
                    valid(in_array($r["dept"], $depts, true), "登録済みの対象課は除外できません。");
                }
            }
            foreach ($depts as $did) {
                sql("INSERT OR IGNORE INTO checks(term,dept) VALUES(?,?)", [$id, $did]);
            }
            return compact("id");
        case "meeting":
            $term = idOf($p, "term");
            if (!$term) {
                $term = configure("term", ["name"=>txt($p,"termName"),"due"=>dt($p,"due")])["id"];
            }
            valid((bool) one("SELECT id FROM terms WHERE id=?", [$term]));
            if ($id) {
                ver($p, (int)val("SELECT version FROM catalog"));
                valid((bool)one("SELECT id FROM meetings WHERE id=? AND term=?", [$id,$term]));
                sql("UPDATE meetings SET name=?,held=? WHERE id=?", [txt($p,"name"),dt($p,"held"),$id]);
                return compact("id");
            }
            sql("INSERT INTO meetings(term,name,held) VALUES(?,?,?)", [
                $term,
                txt($p, "name", true, 80),
                dt($p, "held"),
            ]);
            return ["id" => lastId()];
        case "cutoff":
            ver($p, (int) val("SELECT version FROM settings"));
            sql("UPDATE settings SET cutoff=?,version=version+1", [dt($p, "cutoff")]);
            return [];
    }
    fail("設定項目を確認してください。");
}

// 変更前の名前は履歴に残し、現行の検索・印刷・依頼表示だけを更新する。
function renameDepartment(int $id, string $name): void
{
    $targets = rows("SELECT id FROM cases WHERE dept=? OR id IN (SELECT cid FROM requests WHERE dept=?)", [$id,$id]);
    foreach ($targets as $row) {
        $c = dec(val("SELECT body FROM cases WHERE id=?", [$row["id"]]));
        if ($c["did"] === $id) $c["dept"] = $name;
        foreach ($c["tasks"] as &$task) {
            if ($task["did"] === $id) $task["dept"] = $name;
        }
        unset($task);
        saveCase($c, "課名を変更", $name, false, true);
    }
}
