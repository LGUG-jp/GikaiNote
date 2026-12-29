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
function endLogin(): void
{
    $_SESSION = [];
    session_regenerate_id(true);
    $_SESSION["csrf"] = bin2hex(random_bytes(24));
}
function login(array $p): array
{
    global $u;
    $id = strtolower(txt($p, "login", true, 64));
    $pw = $p["password"] ?? null;
    valid(is_string($pw) && strlen($pw) <= 256 && !str_contains($pw, "\0"));
    $ip = hash("sha256", $_SERVER["REMOTE_ADDR"] ?? "");
    $key = hash("sha256", "id" . $id);
    $now = time();
    sql("DELETE FROM attempts WHERE at<?", [$now - 600]);
    must(
        (int) val("SELECT COUNT(*) FROM attempts WHERE subject=?", [$key]) < 8 &&
            (int) val("SELECT COUNT(*) FROM attempts WHERE subject=?", [$ip]) < 60,
        "試行回数が多いため、10分ほど待ってから再度お試しください。",
        429,
    );
    $row = one("SELECT * FROM users WHERE login=?", [$id]);
    $ok = password_verify($pw, $row["hash"] ?? '$2y$12$zQd3dQTR9aPKPN53eewZcO1HqU2b1ZKjoCfc1B2YHDaOoM0zNSGiK');
    if (!$ok || !$row || !$row["active"]) {
        sql("INSERT INTO attempts VALUES(?,?),(?,?)", [$key, $now, $ip, $now]);
        fail("ログインIDまたはパスワードを確認してください。", 401);
    }
    sql("DELETE FROM attempts WHERE subject=?", [$key]);
    endLogin();
    $_SESSION += ["uid" => $row["id"], "auth" => $row["version"], "since" => $now, "last" => $now];
    $u = $row;
    audit("login");
    return userInfo();
}
function authenticate(): void
{
    global $u;
    $now = time();
    if (
        isset($_SESSION["uid"]) &&
        $now - $_SESSION["last"] < IDLE_LIMIT &&
        $now - $_SESSION["since"] < SESSION_LIMIT
    ) {
        $u = one("SELECT * FROM users WHERE id=? AND version=? AND active=1", [
            $_SESSION["uid"],
            $_SESSION["auth"],
        ]);
        if ($u) {
            $_SESSION["last"] = $now;
            return;
        }
    }
    endLogin();
    fail("再度ログインしてください。", 401);
}
function userInfo(): array
{
    global $u;
    return [
        "user" => [
            "id" => $u["id"],
            "name" => $u["name"],
            "role" => $u["role"],
            "did" => $u["dept"],
            "dept" => $u["dept"] ? dept($u["dept"]) : (isPlanner() ? "担当範囲" : "システム"),
            "mustChange" => (bool) $u["must_change"],
        ],
        "today" => today(),
    ];
}
function changePassword(array $p): array
{
    global $u;
    $pw = $p["password"] ?? null;
    valid(
        is_string($pw) &&
            strlen($pw) <= 72 &&
            preg_match('/^.{12,72}$/uD', $pw) &&
            !str_contains($pw, "\0") &&
            trim($pw) === $pw,
        "新しいパスワードは12文字以上、72バイト以内で入力してください。",
    );
    valid(
        is_string($p["current"] ?? null) && password_verify($p["current"], $u["hash"]),
        "現在のパスワードが一致しません。",
    );
    valid($p["current"] !== $pw, "別のパスワードを指定してください。");
    sql("UPDATE users SET hash=?,must_change=0,version=version+1 WHERE id=?", [
        password_hash($pw, PASSWORD_DEFAULT),
        $u["id"],
    ]);
    $_SESSION["auth"] = ++$u["version"];
    $u["must_change"] = 0;
    session_regenerate_id(true);
    $_SESSION["csrf"] = bin2hex(random_bytes(24));
    return userInfo();
}
// 依頼の受け手は有効な担当者・管理職のみ。新設課や初回変更待ちの登録は許可する。
function hasReceiver(int $did): bool
{
    return (bool) one("SELECT id FROM users WHERE dept=? AND active=1 AND role IN (?,?)", [$did, STAFF, LEAD]);
}
function hasLead(int $did): bool
{
    return (bool) one("SELECT id FROM users WHERE dept=? AND active=1 AND role=?", [$did, LEAD]);
}
function directory(): array
{
    global $u;
    $d = rows("SELECT * FROM departments ORDER BY id");
    // 業務本文・件数も、他課の利用者名も追加公開しない。
    if (worker() || $u["role"] === ADMIN) {
        $staffing = array_column(rows(
            "SELECT dept,COUNT(*) AS receivers,SUM(role=?) AS managers FROM users WHERE active=1 AND role IN (?,?) GROUP BY dept",
            [LEAD, STAFF, LEAD],
        ), null, "dept");
        foreach ($d as &$department) {
            $info = $staffing[$department["id"]] ?? [];
            $department["canReceive"] = !empty($info["receivers"]);
            if ($u["role"] === ADMIN) {
                $department["hasManager"] = !empty($info["managers"]);
            }
        }
        unset($department);
    }
    $a = [
        "catalog" => val("SELECT version FROM catalog"),
        "departments" => $d,
        "parties" => rows("SELECT * FROM parties ORDER BY id"),
        "members" => rows("SELECT * FROM members ORDER BY id"),
        "terms" => rows("SELECT * FROM terms ORDER BY id DESC"),
        "meetings" => rows("SELECT * FROM meetings ORDER BY held DESC,id DESC"),
        "settings" => one("SELECT * FROM settings"),
    ];
    if ($u["role"] === ADMIN) {
        $a["users"] = rows(
            "SELECT id,login,name,role,dept,scope,active,version,must_change FROM users ORDER BY id",
        );
        $a["targets"] = rows("SELECT term,dept FROM checks");
    } elseif (worker()) {
        $a["users"] = rows(
            "SELECT id,name,login FROM users WHERE dept=? AND active=1 AND role IN (?,?) ORDER BY id",
            [$u["dept"], STAFF, LEAD],
        );
    }
    return $a;
}
function departmentSet(array $p): array
{
    $ids = $p["depts"] ?? [];
    valid(is_array($ids) && count($ids) > 0, "対象課を選択してください。");
    $ids = array_values(array_unique(array_map("num", $ids)));
    foreach ($ids as $id) {
        dept($id);
    }
    return $ids;
}
function configure(string $op, array $p): array
{
    global $u;
    must($u["role"] === ADMIN);
    $id = num($p["id"] ?? 0);
    switch ($op) {
        case "department":
        case "party":
            $table = $op === "department" ? "departments" : "parties";
            sql("INSERT INTO $table(name) VALUES(?)", [txt($p, "name", true, 70)]);
            return ["id" => lastId()];
        case "member":
            $name = txt($p, "name", true, 70);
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
                valid($name === $term["name"], "登録済みの会期名は変更できません。");
                sql("UPDATE terms SET due=?,version=version+1 WHERE id=?", [$due, $id]);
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
            valid((bool) one("SELECT id FROM terms WHERE id=?", [$term]));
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
        case "user":
            $role = pick($p, "role", [LEAD, STAFF, PLAN, ADMIN]);
            $name = txt($p, "name", true, 60);
            $did = in_array($role, [ADMIN, PLAN], true) ? null : idOf($p, "dept");
            if ($did !== null) {
                dept($did);
            }
            $scope = enc($role === PLAN ? departmentSet($p) : []);
            $login = txt($p, "login", true, 48);
            valid(preg_match('/^[a-zA-Z0-9._-]{1,48}$/D', $login) === 1, "IDには半角英数字と . _ - が使えます。");
            if (!$id) {
                $pw = newPassword();
                sql("INSERT INTO users(login,name,role,dept,scope,hash) VALUES(?,?,?,?,?,?)", [
                    $login,
                    $name,
                    $role,
                    $did,
                    $scope,
                    password_hash($pw, PASSWORD_DEFAULT),
                ]);
                return ["id" => lastId(), "password" => $pw];
            }
            must($id !== $u["id"], "自分の権限・有効状態は変更できません。");
            $old = one("SELECT * FROM users WHERE id=?", [$id]);
            valid($old !== null);
            ver($p, $old["version"]);
            $active = (int) !empty($p["active"]);
            if (!$active || $did !== $old["dept"]) {
                valid(
                    !one("SELECT id FROM cases WHERE owner=? AND status NOT IN ('終結','取消')", [$id]) &&
                        !one(
                            "SELECT cid FROM requests r JOIN cases c ON c.id=r.cid WHERE person=? AND r.state IN ('未引受','引受済') AND c.status NOT IN ('終結','取消')",
                            [$id],
                        ),
                    "未完了の担当があります。管理職の「引き継ぎ」で先に担当を変更してください。",
                );
            }
            // 最後の管理職を外す変更は案内するが、停止・異動を新たに禁止しない。
            $wasLead = $old["active"] && $old["role"] === LEAD;
            $wasReceiver = $old["active"] && in_array($old["role"], [STAFF, LEAD], true);
            sql("UPDATE users SET name=?,role=?,dept=?,scope=?,active=?,version=version+1 WHERE id=?", [
                $name,
                $role,
                $did,
                $scope,
                $active,
                $id,
            ]);
            $result = compact("id");
            $warnings = [];
            if ($wasLead && !hasLead($old["dept"])) {
                $warnings[] = dept($old["dept"]) . "の管理職が不在です。登録確認・終結・所管替え等のため、後任の管理職を登録してください。";
            }
            if ($wasReceiver && !hasReceiver($old["dept"])) {
                $warnings[] = dept($old["dept"]) . "には依頼を受ける職員がいません。利用者を登録してください。";
            }
            if ($warnings) {
                $result["warning"] = implode(" ", $warnings);
            }
            if (!empty($p["reset"])) {
                $pw = newPassword();
                sql("UPDATE users SET hash=?,must_change=1 WHERE id=?", [
                    password_hash($pw, PASSWORD_DEFAULT),
                    $id,
                ]);
                sql("DELETE FROM attempts WHERE subject=?", [hash("sha256", "id" . strtolower($old["login"]))]);
                return $result + ["password" => $pw];
            }
            return $result;
    }
    fail("未対応の設定です。");
}
