<?php
declare(strict_types=1);

function catalog(): array
{
    $items = ["meet" => [], "dept" => [], "who" => []];
    foreach (rows("SELECT id,kind,name,abbr,id%8 AS color FROM items ORDER BY id DESC") as $row) {
        $items[$row["kind"]][] = $row;
    }
    return ["masters" => $items, "catalog" => val("SELECT version FROM catalog")];
}

function item(string $kind, int $id): void
{
    valid((bool)val("SELECT 1 FROM items WHERE kind=? AND id=?", [$kind,$id]), "設定項目を確認してください。");
}

function configure(string $op, array $p): array
{
    $kind = pick($p, "kind", ["dept","meet","who"]);
    $id = idOf($p);
    if ($id) {
        item($kind, $id);
    }
    if ($op === "remove") {
        valid($id > 0);
        $used = val("SELECT 1 FROM cases WHERE json_extract(body,?)=?
            OR (?='dept' AND EXISTS(SELECT 1 FROM json_each(body,'$.subs') WHERE value=?)) LIMIT 1",
            ["$.".$kind,$id,$kind,$id]);
        valid(!$used, "使用中の項目は削除できません。");
        sql("DELETE FROM items WHERE id=?", [$id]);
    } else {
        $name = txt($p, "name", true, 48);
        $abbr = $kind === "who" ? txt($p, "abbr", true, 2) : "";
        valid(!preg_match('/\s/u', $abbr));
        if ($id) {
            sql("UPDATE items SET name=?,abbr=? WHERE id=?", [$name,$abbr,$id]);
        } else {
            sql("INSERT INTO items(kind,name,abbr) VALUES(?,?,?)", [$kind,$name,$abbr]);
            $id = lastId();
        }
    }
    sql("UPDATE catalog SET version=version+1");
    return ["id"=>$id] + catalog();
}

function readCases(?int $id = null): array
{
    $result = [];
    foreach (rows("SELECT * FROM cases".($id ? " WHERE id=?" : ""), $id ? [$id] : []) as $r) {
        $result[$r["id"]] = ["id"=>$r["id"],"version"=>$r["version"],"created"=>$r["created"],"logs"=>[]] + dec($r["body"]) + ["memo"=>""];
    }
    $events = rows("SELECT cid,at,message,action FROM events".($id ? " WHERE cid=?" : "")." ORDER BY cid,version", $id ? [$id] : []);
    foreach ($events as $e) {
        $result[$e["cid"]]["logs"][] = [substr($e["at"],0,10),$e["message"],$e["action"],$e["at"]];
    }
    return array_values($result);
}

function checkedFields(array $p): array
{
    $main = idOf($p,"dept");
    $who = idOf($p,"who");
    $meet = idOf($p,"meet");
    item("meet",$meet);
    if ($main) item("dept",$main);
    if ($who) item("who",$who);
    $subs = $p["subs"] ?? null;
    valid(is_array($subs) && array_is_list($subs) && count($subs)<=10, "サブ担当課は10課までです。");
    valid(!$subs || $main, "メイン担当課を選択してください。");
    $seen = [$main];
    foreach ($subs as $sub) {
        valid(is_int($sub) && !in_array($sub,$seen,true), "担当課が重複しています。");
        item("dept",$sub);
        $seen[] = $sub;
    }
    valid(is_bool($p["needed"] ?? null));
    return [
        "title"=>txt($p,"title",true,120), "ask"=>note($p,"ask",false), "reply"=>note($p,"reply",false), "memo"=>note($p,"memo",false),
        "meet"=>$meet, "dept"=>$main, "who"=>$who, "subs"=>$subs, "needed"=>$p["needed"],
        "due"=>dt($p,"due",false),
    ];
}

// BEGIN IMMEDIATE covers the revision check, the new state and its history entry.
function mutate(string $op, array $p): array
{
    $id = idOf($p);
    $old = [];
    $at = stamp();
    if (!$id) {
        valid($op === "save");
        $v = 1;
        $c = checkedFields($p) + ["done"=>"","del"=>"","progress"=>today()];
        sql("INSERT INTO cases(version,created,body) VALUES(1,?,?)",[$at,enc($c)]);
        $id = lastId();
        $message = "案件を登録";
        $op = "create";
    } else {
        $r = one("SELECT * FROM cases WHERE id=?",[$id]);
        valid((bool)$r);
        ver($p,$r["version"]);
        $v = $r["version"]+1;
        $old = $c = dec($r["body"]);
        valid(!$c["del"] || in_array($op,["restore","undo"],true));
        switch ($op) {
            case "save":
                $c = checkedFields($p) + $old;
                $names = ["title"=>"件名","ask"=>"質問","reply"=>"答弁","memo"=>"メモ","who"=>"議員","meet"=>"議会",
                    "dept"=>"メイン担当課","subs"=>"サブ担当課","due"=>"次回確認日","needed"=>"進捗要記入"];
                $changed = [];
                foreach ($names as $key=>$label) {
                    if (($old[$key] ?? "") !== $c[$key]) $changed[] = $label;
                }
                valid((bool)$changed,"変更はありません。");
                $message = implode("・",$changed)."を変更";
                break;
            case "flag":
                valid(!$c["done"]);
                $c["needed"] = !$c["needed"];
                $message = $c["needed"] ? "進捗要記入に追加" : "進捗要記入を解除";
                break;
            case "memo":
                $memo = note($p,"memo",false);
                valid($memo !== ($old["memo"] ?? ""),"メモに変更はありません。");
                $c["memo"] = $memo;
                $message = "メモを更新";
                break;
            case "log":
                valid(!$c["done"]);
                $message = note($p,"note",false);
                $due = dt($p,"due",false);
                valid($message !== "" || $due !== $old["due"],"進捗・対応を記入するか、次回確認日を変更してください。");
                if ($message !== "") {
                    $c["progress"] = today();
                    $c["needed"] = false;
                } else {
                    $op = "date";
                }
                if ($due !== $old["due"]) {
                    $message = trim($message." ".($due ? "次回確認日を".$due."に変更" : "次回確認日を解除"));
                }
                $c["due"] = $due;
                break;
            case "finish":
                valid(!$c["done"]);
                $c["done"] = today();
                $message = "対応を完了";
                break;
            case "reopen":
                valid((bool)$c["done"]);
                $c["done"] = "";
                $message = "対応を再開";
                break;
            case "deleteYes":
                $c["del"] = today();
                $message = "案件を削除";
                break;
            case "restore":
                valid((bool)$c["del"]);
                $c["del"] = "";
                $message = "案件を復元";
                break;
            case "undo":
                $last = one("SELECT action,previous FROM events WHERE cid=? AND version=?",[$id,$v-1]);
                valid(in_array($last["action"],["finish","reopen","deleteYes","restore","flag"],true));
                $c = dec($last["previous"]);
                $message = "直前の状態変更を取り消し";
                break;
            default:
                fail("操作を確認してください。");
        }
        sql("UPDATE cases SET body=?, version=? WHERE id=?",[enc($c),$v,$id]);
    }
    sql("INSERT INTO events VALUES(?,?,?,?,?,?)",[$id,$v,$at,$op,$message,enc($old)]);
    return ["id"=>$id,"record"=>readCases($id)[0]];
}
