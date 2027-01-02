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
<link rel="stylesheet" href="fonts/font.css"><link rel="stylesheet" href="style.css?v=3.0"><link rel="icon" type="image/svg+xml" href="icon.svg">
</head><body>
<header><div class="bar"><div class="logo"><svg width="35" height="38" viewBox="0 0 36 38"><rect x="4" y="2" width="30" height="34" rx="7" fill="#086d5d"/><path d="M2 11h6M2 19h6M2 27h6" stroke="#72bf9c" stroke-width="3.3" stroke-linecap="round"/><path d="M13 12h13M13 17h9m-8 7 4 4 9-9" fill="none" stroke="white" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.3"/></svg>議会ノート<span class="demo">全庁共有</span></div><div class="row tools"></div></div></header>
<main>台帳を読み込んでいます…<noscript>JavaScriptを有効にしてください。</noscript></main><dialog></dialog><dialog id="ask"></dialog><div id="toast" role="status" hidden></div>
<template id="art">
<svg class="town" viewBox="0 0 340 128" fill="none" aria-hidden="true">
<rect width="340" height="128" fill="#e3f4ed"/><circle cx="247" cy="44" r="23" fill="#ffdf85"/>
<path d="M0 27h37q4-11 17-7 17-22 35 0 12-2 15 7h19M261 30h14q10-16 21-7 12-18 31 0l13 1v6" fill="#fff"/>
<path d="M0 56Q31 37 77 66T185 65T290 54L340 38V130H0" fill="#badfd1"/><path d="M0 77Q41 49 99 85T255 78T340 68V128H0" fill="#93cdb9"/>
<g stroke="#277969" stroke-width="1.4" stroke-linejoin="round"><path d="m109 37q5-2 8 3 2-5 8-5m-31 8q4 0 6 3 1-4 6-4m99-25q4 0 6 3 2-4 6-4"/>
<path fill="#fcf9e9" d="M23 112V81h42v31M225 113V78h61v35"/><path fill="#5ba88c" d="m19 82 15-15h22l13 15zm201-3 15-15h35l20 15z"/><path fill="#fbfffa" d="M78 111V63h140v48z"/><path fill="#40947d" d="M73 64l13-14h122l15 14z"/><path d="M89 73h120M89 86h120M89 99h120" stroke="#69ac9c" stroke-width="7" stroke-dasharray="7 6"/>
<path fill="#fffced" d="M128 111V40h40v71z"/><path fill="#247767" d="m121 41 27-17 27 17z"/><path d="M148 24V7l17 4-17 5" fill="#ffbb62"/><circle cx="148" cy="54" r="8" fill="white"/><path d="M148 49v5l4 2m-15 15v23m7-23v23m8-23v23m7-23v23" stroke-width="2"/><path d="M139 111V99h18v12M125 110h46v5h-46z" fill="#74b6a1"/>
<g id="tree"><path d="M43 106c-25 0-18-23-14-29 2-29 28-32 30 0q16 31-16 29z" fill="#71b799"/><path d="M44 71v45m-8-32 8 8 10-13"/></g><use href="#tree" x="228" y="-3"/><use href="#tree" transform="translate(45 36) scale(.69)"/><use href="#tree" transform="translate(195 38) scale(.68)"/>
<path d="M0 115h340"/><path fill="#429478" d="M0 124V77q17 1 18 17 12-3 17 15 15-6 22 6 27-16 40 4H0m340 3V67q-24-3-29 22-20-3-21 20-16-6-23 5-16-8-27 8z"/>
</g><path fill="#c0e4cd" d="M0 120h340v8H0z"/><path d="M104 122h38m30 1h44" stroke="#589c84" stroke-linecap="round"/></svg></template>
<script src="app.js?v=3.0"></script></body></html>