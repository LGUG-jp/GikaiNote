<?php
declare(strict_types=1);
require __DIR__.'/../app/core.php';
require __DIR__.'/../app/access.php';
try{secureTransport();}catch(Problem $e){http_response_code(403);header('Content-Type: text/plain; charset=utf-8');exit($e->getMessage());}
header('Cache-Control: private, no-store');
header("Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
?>
<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>議会ノート｜議会後の懸案事項管理</title>
<link rel="stylesheet" href="fonts/font.css"><link rel="stylesheet" href="style.css?v=5"><link rel="icon" type="image/svg+xml" href="icon.svg">
</head><body class="locked">
<div id="gate" class="gate" role="main"><div class="signin">議会ノートを開いています…<noscript>JavaScriptを有効にしてください。</noscript></div></div>
<header id="header"></header><aside id="sidebar"></aside><div id="scrim" data-act="menu"></div><main id="main"></main>
<dialog id="dialog"></dialog><div id="popup" hidden></div><div id="toast" role="status" aria-live="polite" hidden></div><section id="paper"></section>
<?php foreach(['icons','core','views','forms','office','app'] as $name): ?>
<script src="<?=$name?>.js?v=10"></script>
<?php endforeach; ?>
</body></html>
