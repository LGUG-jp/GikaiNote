function shell() {
  const unseen = board.notices.count || 0;
  const visible = menus.filter(
    ([key]) => !((key === 'handoff' && !manager()) || (key === 'requests' && planner())),
  );
  $('#header').innerHTML =
    `<div class="brand">${ib('menu', 'menu', 'メニューを切り替え', '', '', 23)}${navLogo}</div>
 <label class="searchbox">${icon('search', 23)}<input id="search" maxlength="160" type="text" enterkeyhint="search" autocomplete="off" aria-label="案件を検索" value="${esc(ui.q)}" placeholder="件名・議員名・答弁内容を検索"><kbd ${ui.q ? 'hidden' : ''}>/</kbd><button type="button" data-act="clearSearch" class="ic sm" aria-label="検索をクリア" ${ui.q ? '' : 'hidden'}>${icon('x', 19)}</button></label>
 <div class="tools">${ib('mobileSearch', 'search', '検索欄を開く', '', 'onlysmall', 23)}${ib('help', 'help', '使い方', '', 'desktophelp', 23)}${ib('notices', 'bell', 'お知らせ' + unseen + '件', '', unseen ? 'notify' : '', 23)}<div class="divider"></div>
 <button class="account" data-act="profile" aria-label="アカウントとログアウト"><span class="avatar">${esc(who.name[0])}</span><span class="identity"><b>${esc(who.name)}</b><small>${esc(who.dept)}　${who.role}</small></span><span class="chev">${icon('down', 18)}</span></button></div>`;
  $('#sidebar').innerHTML =
    `<div class="mobilebrand">${navLogo}${ib('menu', 'x', '閉じる')}</div>${planner() ? btn('nav', '案件一覧', 'folder', 'fab', 'cases').replace('案件一覧', '<span>案件一覧</span>') : btn('add', '案件を登録', 'plus', 'fab').replace('案件を登録', '<span>案件を登録</span>').replace('width="19" height="19"', 'width="24" height="24"').replace('class="fab"', 'class="fab" title="案件を登録"')}
 ${visible.map(([key, k, t], i) => `${i === 5 ? '<div class="navhr"></div><span class="navlabel">議会対応</span>' : ''}<button class="nav ${ui.page === key ? 'active' : ''}" title="${t}" data-act="nav" data-v="${key}" ${ui.page === key ? 'aria-current="page"' : ''}>${icon(k, 21, ui.page === key && ['home', 'mark'].includes(k))}<span>${t}</span>${key === 'requests' && unseen ? '<span class="navnum">' + unseen + '</span>' : ''}</button>`).join('')}
 <div class="asidebottom">${town}<button class="demo" data-act="profile" title="アカウント">${icon('setting', 19)}<span>アカウント</span></button>${btn('help', '使い方', 'help', 'bare mobileonly')}</div>`;
}
function heading(t, extra = '', date = false) {
  return `<div class="pageTop"><div class="pageTitle"><h1>${esc(t)}</h1>${date ? `<button class="date" data-act="reload" title="最新の状態を取得">${icon('calendar', 18)}${weekday(today)}</button>` : ''}</div><div class="actions">${extra}</div></div>`;
}
function render(partial = false) {
  $('#paper').innerHTML = '';
  if (!partial) shell();
  document.body.classList.toggle('inside', ui.inside);
  $('#main').innerHTML =
    ui.page === 'requests'
      ? requestsPage()
      : ui.page === 'members'
        ? membersPage()
        : ui.page === 'audit'
          ? auditPage()
          : ui.page === 'handoff'
            ? handoffPage()
            : listPage();
}
const catName = {
  focus: '要確認の案件',
  open: '未終結の案件',
  late: '期限超過の案件',
  today: '確認日が来た案件',
  waiting: '回答待ちの案件',
  all: 'すべての案件',
  soon: '期限間近の案件',
  stale: '進展がない案件',
  arrived: '回答の確認',
  draft: '登録内容の確認',
  unassigned: '担当未定の案件',
};
function metrics() {
  return `<div class="metrics">${cats.map(([k, label, tone], i) => `<button data-act="metric" data-v="${k}" class="metric ${tone} ${ui.cat === k ? 'active' : ''}" aria-pressed="${ui.cat === k}"><span><label>${label}</label><span class="num">${board.counts[k]}</span><span class="unit">件</span></span>${art(i)}</button>`).join('')}</div>`;
}
function listPage() {
  const home = ui.page === 'home',
    fav = ui.page === 'saved',
    rows = board.items,
    filters = Object.keys(ui.filters);
  const scope = planner()
    ? tag('許可された課の集計')
    : seg(
        'scope',
        [
          ['me', '自分の担当'],
          ['dept', '自課'],
        ],
        ui.scope,
      );
  const header = home
    ? heading('ホーム', scope, true) + metrics()
    : heading(
        fav ? 'ブックマーク' : '案件一覧',
        btn('printList', '印刷', 'print', 'outline') + (planner() ? '' : btn('add', '案件を登録', 'plus', 'btn')),
      );
  let title = ui.q ? '検索結果' : fav ? '保存した案件' : catName[ui.cat];
  const ctrls = `<div class="actions">${btn('filter', '絞り込み', 'tune', 'ctrl ' + (filters.length ? 'active' : ''))}${ib('sort', 'sort', '並べ替え', '', 'sm')}</div>`;
  const tags = [
    ...(ui.q ? [btn('clearSearch', ui.q, 'x', 'chip')] : []),
    ...filters.map((k) => btn('drop', filterLabel(k, ui.filters[k]), 'x', 'chip', k)),
  ];
  if (ui.cat !== (home ? 'focus' : 'all')) tags.unshift(btn('resetCat', '絞り込み解除', 'x', 'chip'));
  return (
    header +
    `<div class="split ${ui.expanded ? 'large' : ''}"><section class="panel listpanel"><div class="listhead"><div class="panelTop"><h2>${title} ${count(board.total)}</h2>${ctrls}</div>${tags.length ? '<div class="filters">' + tags.join('') + '</div>' : ''}</div>
 <div class="scroll listbody">${rows.length ? rows.map(renderRow).join('') : home && !filters.length && ui.cat === 'focus' && board.counts.open ? empty('いま確認が必要な案件はありません', '未終結の案件は ' + board.counts.open + ' 件です。次の確認日や期限が来ると、ここに表示されます。', 'check', btn('metric', '未終結の案件を見る', 'list', 'soft', 'open')) : home && !planner() && !filters.length && !board.counts.open ? empty('未終結の案件はありません', '会議と議員、件名が分かれば登録できます。議員は未確認でも構いません。', 'file', btn('add', '最初の案件を登録', 'plus', 'btn')) : empty(fav && !board.savedCount ? 'まだ保存されていません' : '該当する案件はありません', fav && !board.savedCount ? '案件詳細のブックマークを押して追加します。' : '条件を変更すると、ほかの案件を確認できます。', 'folder', btn('nav', '案件一覧を見る', '', 'soft', 'cases'))}</div>
 ${pager()}${home && !planner() ? ib('add', 'plus', '案件を登録', '', 'mobileadd', 24) : ''}${home ? `<div class="listfoot">${btn('nav', 'すべての案件を見る', 'list', 'bare', 'cases')}</div>` : ''}</section>
 <section class="panel detail" aria-label="案件詳細">${detail()}</section></div>`
  );
}
function renderRow(c) {
  const [t, tone] = flagInfo(c),
    at = nextAt(c),
    sel = ui.selected === c.id,
    deadline = deadlines(c)[0];
  let task = c.dept + '・' + c.owner;
  if (!active(c)) task = c.result;
  else if (deadline?.task) task = deadline.task.dept + 'の回答待ち';
  else if (c.status === '仮登録') task = '答弁内容の確認';
  else if (flags(c).includes('stale')) task = '最終更新 ' + day(c.last);
  else task = c.next;
  const dateText = at === today ? '今日' : day(at);
  return `<div class="caserow ${sel ? 'selected' : ''}" tabindex="0" role="button" aria-pressed="${sel}" data-act="open" data-v="${c.id}" aria-label="${esc(c.title)}の詳細"><span class="topic ${topics[c.icon] || 'sky'}">${icon(c.icon, 23)}</span>
 <div class="grow"><div class="caseTitle ellipsis">${esc(c.title)}${c.star ? '<span class="pin">' + icon('mark', 15, true) + '</span>' : ''}</div><div class="caseMeta ellipsis">${esc(memberName(c.events[0]))}<span class="sep">·</span>${esc(task)}</div></div>
 <div class="caseRight">${tag(t, tone)}<span class="caseDate ${tone === 'rose' ? 'danger' : ''}">${dateText}</span></div>${mine(c) && active(c) ? ib('quick', 'edit', '進捗を記録', c.id, 'quick sm', 18) : ''}</div>`;
}
function detail() {
  const c = current();
  if (!c) return empty('案件を選択', '一覧から案件を選んでください。', 'file');
  const edit = mine(c) && active(c),
    first = c.events[0];
  const tabs = [
    ['info', '概要'],
    ['voices', '発言・答弁'],
    ['tasks', '依頼', viewTasks(c).length],
    ['logs', '履歴'],
  ];
  if (planner()) tabs.splice(2, 2);
  else if (!mine(c)) tabs.pop();
  if (!tabs.some((t) => t[0] === ui.tab)) ui.tab = 'info';
  return `${ui.keep ? `<div class="retained"><span>${board.selectedMatches ? '更新後、案件は別のページに移動しました' : '更新後、一覧の条件から外れました'}</span>${btn('dropKeep', '一覧に戻る', '', 'bare')}</div>` : ''}<div class="dhead"><div class="between"><div class="row">${ib('back', 'back', '一覧に戻る', '', 'sm detailreturn')}<span class="id">${idText(c.id)}</span>${tag(c.status, { 対応中: 'mint', 仮登録: 'grey', 保留: 'gold', 終結: 'grey' }[c.status])}</div>
 <div class="row tight">${ib('star', 'mark', c.star ? 'ブックマークを解除' : 'ブックマークに追加', '', 'sm ' + (c.star ? 'blue' : ''), 21, c.star)}${ib('print', 'print', '案件を印刷', '', 'sm', 20)}${ib('expand', 'expand', ui.expanded ? '一覧と並べて表示' : '詳細を広げる', '', 'sm expandbtn', 20)}${ib('more', 'more', 'その他の操作', '', 'sm')}</div></div>
 <h2>${esc(c.title)}</h2><div class="row wrap tight"><span class="inline">${icon('office', 16)}${esc(c.dept)}</span>${mine(c) ? `<span class="inline">　${icon('person', 16)}${esc(c.owner || '担当未定')}</span>` : ''}</div></div>
 <div class="tabs">${tabs.map(([v, t, n]) => `<button data-act="tab" data-v="${v}" class="tab ${ui.tab === v ? 'active' : ''}" aria-pressed="${ui.tab === v}">${t}${n ? ' ' + n : ''}</button>`).join('')}</div>
 <div class="scroll detailcontent" id="detailbody">${ui.tab === 'info' ? overview(c) : ui.tab === 'voices' ? voices(c) : ui.tab === 'tasks' ? taskPanel(c) : logs(c)}</div>
 <div class="detailfoot">${edit ? btn('request', '他課に依頼', 'inbox', 'outline') + btn('update', '進捗を記録', 'edit', 'btn') : !active(c) && mine(c) && manager() ? btn('reopen', '案件を再開', 'history', 'btn') : !mine(c) && !planner() ? (ui.tab === 'tasks' ? btn('nav', '依頼・回答へ', 'inbox', 'outline', 'requests') : btn('tab', '自課への依頼を確認', 'inbox', 'btn', 'tasks')) : btn('print', '説明用に印刷', 'print', 'outline')}</div>`;
}
function overview(c) {
  const records = recentStatements(c),
    e = records[0].event,
    ds = deadlines(c),
    d = ds[0],
    isDue = d?.date < today;
  let first = active(c)
    ? `<section class="block focus ${isDue ? 'due' : ''}"><div class="between"><div class="label">${icon('review', 18)}次の対応</div>${mine(c) ? ib('update', 'edit', '次の対応を編集', '', 'sm', 17) : ''}</div><strong>${esc(c.next)}</strong><div class="sub inline">${icon('calendar', 16)}次回確認　${day(c.nd)}（${weekday(c.nd).split('（')[1]} </div></section>`
    : `<section class="block focus">${tag(c.result, 'mint')}<strong>${esc(c.decision)}</strong><span class="sub">${day(c.closed, true)} 終結</span></section>`;
  if (active(c) && d)
    first += `<div class="dueLine ${isDue ? 'danger' : ''}">${icon('time', 17)}<span class="grow">${esc(d.what)}　${day(d.date)}まで</span>${d.task && mine(c) ? btn('tab', '依頼を見る', '', 'bare', 'tasks') : ''}</div>`;
  if (active(c) && mine(c) && c.tasks.some((t) => t.state === '回答済' || t.state === '差戻し'))
    first += `<div class="msg between"><strong>未確認の回答・差戻しがあります</strong>${btn('tab', '確認する', '', 'bare', 'tasks')}</div>`;
  if (c.status === '仮登録' && !c.events[0].q && mine(c))
    first += `<div class="msg between"><span>発言内容が未登録です</span>${btn('voice', '内容を登録', 'edit', 'bare', 0)}</div>`;
  return (
    (c.dest ? transferLine(c) : '') +
    (mine(c) && !c.uid ? tip('担当者が未定です。管理職が基本情報から担当者を設定できます。') : '') +
    first +
    (c.status === '保留' && mine(c) ? block('保留の理由と再開条件', c.hold + ' ／ ' + c.resume, 'time') : '') +
    block('現在の状況', c.summary || '進捗はまだ記録されていません。') +
    `<section class="block"><div class="between"><span class="label">${icon('chat', 17)}直近の会議の答弁${records[1]?.held === records[0].held ? "（同日複数）" : ""}</span><button class="linkbtn" data-act="tab" data-v="voices">${c.events.length}件の発言</button></div><p class="progressline">${esc(e.a || (e.q ? '答弁なし　' + e.q : '発言内容を確認中'))}</p><div class="sub" style="margin-top:7px">${esc(memberName(e))}　${esc(meetingName(e.meet, true))}</div></section>` +
    (c.decision && active(c) ? block('決まったこと', c.decision) : '') +
    (c.reason && mine(c) ? block('判断の理由', c.reason) : '') +
    (active(c) && c.problem ? block('未解決のこと', c.problem) : '') +
    `<section class="block"><div class="label">議員への説明</div>${c.events.map((e) => `<div class="between" style="padding:4px 0"><span>${esc(memberName(e))}</span><span>${e.exDate ? day(e.exDate) + '　' : ''}${tag(e.explain, e.explain === '要説明' ? 'gold' : e.explain === '説明済' ? 'mint' : 'grey')}</span></div>`).join('')}</section>` +
    (active(c) && ds.length > 1
      ? `<section class="block"><div class="label">期限一覧</div>${ds.map((dd) => pair(day(dd.date), dd.what)).join('')}</section>`
      : '') +
    (mine(c) && c.memo ? block('課内限定メモ', c.memo, 'lock') : '') +
    (mine(c) && active(c)
      ? `<div class="dividerH"></div><div class="row wrap">${btn('checked', c.checked === today ? '本日点検済み' : '点検済みにする', 'check', 'soft')}${manager() ? btn('finish', '終結条件を確認', 'review', 'outline') : ''}</div>`
      : '')
  );
}
function taskPanel(c) {
  return (
    viewTasks(c)
      .map((t) => taskCard(c, t))
      .join('') ||
    empty(
      '依頼はありません',
      mine(c) ? '「他課に依頼」から回答期限を指定できます。' : 'この案件に関する自課への依頼はありません。',
      'inbox',
    )
  );
}
function taskCard(c, t, context = 'detail') {
  const sender = department(t.sender) || '依頼元未確認';
  const full = context !== 'detail';
  const received = full ? context === 'in' : t.did === who.did;
  const direction = received ? sender + ' からの依頼' : t.dept;
  const inherited = t.sender && t.sender !== c.did;
  let i = t.i,
    b = (act, l, cls = 'soft') => btn('task', l, '', cls, c.id + '|' + i + '|' + act);
  let actions = '';
  if (!planner() && active(c) && taskOpen(t)) {
    if (mine(c))
      actions =
        (t.state === '回答済' ? b('check', '回答を確認', 'btn') : '') +
        (['差戻し', '回答済'].includes(t.state) ? b('again', '再依頼') : b('due', '期限変更')) +
        b('cancel', '依頼取消', 'bare');
    else if (needsReply(t) && (!t.uid || t.uid === who.id || manager()))
      actions =
        (t.state === '未引受' ? b('take', '引き受ける', 'btn') : b('reply', '回答を記録', 'btn')) +
        b('return', '差し戻す', 'bare');
  }
  return `<article class="entry ${needsReply(t) && t.due < today ? 'alerted' : ''}">${full ? btn('jumpTask', c.title, '', 'linkbtn', c.id) : ''}<div class="between"><h3>${esc(direction)}</h3>${tag(t.state, t.state === '未引受' ? 'gold' : taskOpen(t) ? 'sky' : 'mint')}</div>${inherited ? sub('依頼時の依頼元　' + sender + '　／　現在の主担当課　' + c.dept) : ''}<p>${esc(t.job)}</p><div class="sub ${needsReply(t) && t.due < today ? 'danger' : ''}">回答期限　${day(t.due, true)}${needsReply(t) && t.due < today ? '（超過）' : ''}　${esc(t.person || '担当未定')}</div>${t.reply ? `<p class="msg">${esc(t.reply)}</p>` : ''}${actions ? `<div class="row wrap">${actions}</div>` : ''}${t.reason ? sub('理由　' + t.reason) : ''}${t.confirmedBy ? sub('確認者　' + t.confirmedBy) : ''}</article>`;
}
function detailRefresh() {
  if (!$('.detail')) return;
  $('.detail').innerHTML = detail();
  if (ui.tab === 'logs') loadLogs().catch(showError);
  document.body.classList.toggle('inside', ui.inside);
  $$('.caserow').forEach((el) => {
    const selected = +el.dataset.v === ui.selected;
    el.classList.toggle('selected', selected);
    el.setAttribute('aria-pressed', selected);
  });
}

function voices(c) {
  const can = mine(c) && active(c);
  return (
    (can
      ? `<div class="between" style="margin-bottom:13px"><b>発言 ${c.events.length}件</b>${btn('voice', '発言を追加', 'plus', 'bare', -1)}</div>`
      : '') +
    c.events
      .map(
        (
          e,
          i,
        ) => `<article class="entry"><div class="between"><strong>${esc(memberName(e))}</strong>${tag(e.kind)}</div>
 <div class="sub">発言時　${esc(e.partyName)}<br>${esc(meetingName(e.meet))}　${tag(e.verified ? '照合済' : '会議録未照合', e.verified ? 'mint' : 'gold')}</div>
 <p>${esc(e.q || '発言内容を確認中')}</p>${block('答弁の要旨　' + e.speaker, e.a || (e.q ? '答弁なし' : '未確認'))}
 ${e.promises.map((p) => `<div class="row wrap">${tag(p.type)}${tag(p.fulfilled ? '履行済' : '未履行', p.fulfilled ? 'mint' : 'gold')}${p.due ? day(p.due, true) + 'まで' : ''}</div>${p.detail ? sub(p.detail) : ''}${p.proof ? sub(day(p.doneOn, true) + '　' + p.proof) : ''}`).join('') || sub('約束の登録なし')}
 ${block('議員への説明', [e.explain, e.recipient, e.exDate ? day(e.exDate, true) : '', e.exNote || e.why].filter(Boolean).join('　'))}
 ${
   mine(c)
     ? (e.source ? block('資料名・保存先', e.source, 'lock') : '') +
       (e.draftText ? block('答弁書案', e.draftText) : '') +
       (e.minutes ? block('会議録原文', e.minutes) : '') +
       `<div class="row wrap">${can ? btn('voice', '答弁・説明を記録', 'edit', 'outline', i) : ''}${e.q ? btn('splitCase', '別の案件にも登録', 'link', 'bare', i) : ''}</div>`
     : ''
 }</article>`,
      )
      .join('')
  );
}
function logs() {
  return '<div id="logRows" aria-live="polite">履歴を取得しています…</div>';
}
async function loadLogs() {
  const c = current(),
    n = ++historySeq;
  if (!c || !mine(c)) return;
  const d = await api('history', { id: c.id });
  if (n !== historySeq || !$('#logRows') || current() !== c) return;
  $('#logRows').innerHTML = d.history
    .map(
      (
        h,
      ) => `<div class="timeline"><i class="point"></i><span class="small">${esc(h.at.slice(0, 16))}　${esc(h.department + '　' + h.author)}　${h.cid === c.id ? '第' + h.version + '版' : idText(h.cid)}</span>
 <strong>${esc(h.title)}</strong>${h.date !== h.at.slice(0, 10) ? sub('実施日　' + day(h.date, true)) : ''}<p>${esc(h.text)}</p>
 ${h.changed.length ? sub('変更項目　' + h.changed.join('、')) : ''}
${h.cid === c.id && h.changed.length ? btn('changes', '変更内容を見る', 'history', 'bare', h.version) : ''}</div>`,
    )
    .join('');
}
function transferLine(c) {
  const incoming = !mine(c);
  return `<div class="msg stack"><b>${esc(incoming ? c.dept + ' からの所管替え' : department(c.dest) + ' に所管替えを依頼中')}</b>${esc(c.transferReason)}
 <div class="row wrap">${manager() ? (incoming ? btn('accept', '引き受ける', 'check', 'btn', c.id) : '') + btn('decline', incoming ? '辞退する' : '取り下げる', '', 'outline', c.id) : ''}</div></div>`;
}
function requestsPage() {
  const incoming = ui.req === 'in';
  const transfers = (board.transfers || []).filter((c) => (incoming ? !mine(c) : mine(c)));
  const pending = board.pending + transfers.length;
  const breakdown = transfers.length
    ? sub('所管替えの引受待ち ' + transfers.length + '件　／　通常の依頼の未完了 ' + board.pending + '件')
    : '';
  return (
    heading(
      '依頼・回答',
      seg(
        'requests',
        [
          ['in', '受けた依頼'],
          ['out', '出した依頼'],
        ],
        ui.req,
      ),
    ) +
    `<section class="panel"><div class="panelTop"><h2>${esc(who.dept)}　${incoming ? '受けた依頼' : '出した依頼'}</h2>${tag('未完了 ' + pending + '件')}</div>
 <div class="scroll pagebody" style="padding-top:6px">${breakdown}${transfers.map((c) => `<article class="entry">${btn('jump', c.title, '', 'linkbtn', c.id)}${transferLine(c)}</article>`).join('')}
 ${
   board.items.length
     ? `<div class="agenda">${board.items
         .map((c) =>
           taskCard(
             c,
             viewTasks(c).find((t) => t.i === c.seq),
             ui.req,
           ),
         )
         .join('')}</div>`
     : transfers.length ? '' : empty('表示する依頼はありません', '現在の所属課に該当する依頼はありません。', 'inbox')
 }</div>${pager()}</section>`
  );
}
function membersPage() {
  const by = ui.groupView === 'member',
    src = by ? meta.members : meta.parties,
    name = label(src, ui.member) + (by && ui.member ? ' 議員' : '');
  const amounts = new Map(board.directory.map((d) => [d.num, d.amount]));
  const directory = src
    .map(
      ({
        name: v,
        id,
        party,
      }) => `<button class="menuitem ${ui.member === id ? 'active' : ''}" data-act="selectMember" data-v="${id}"><span class="avatar">${by ? esc(v[0]) : icon('group')}</span>
 <span class="grow"><b>${esc(v)}</b>${by ? '<br><small>' + esc(label(meta.parties, party)) + '</small>' : ''}</span><span class="small">${amounts.get(id) || 0}件</span></button>`,
    )
    .join('');
  return (
    heading(
      '議員・会派',
      seg(
        'groupView',
        [
          ['member', '議員別'],
          ['party', '発言時の会派別'],
        ],
        ui.groupView,
      ),
    ) +
    `<div class="two"><section class="panel directory"><div class="panelTop"><h2>${by ? '議員一覧' : '会派一覧'}</h2></div><div class="scroll cabinet">${directory}</div></section>
 <section class="panel memberpanel"><div class="panelTop listhead"><div class="row">${ib('back', 'back', '一覧に戻る', '', 'sm detailreturn')}<h2>${esc(name)}</h2></div><div class="actions">${tag('関連記録 ' + board.total + '件')}${board.total ? ib('printMember', 'print', '表示中の履歴を印刷') : ''}</div></div>
 <div class="scroll pagebody">${
   board.items
     .map((c) => {
       const e = c.events[c.seq];
       return `<div class="entry"><div class="between"><span class="sub">${esc(meetingName(e.meet))}　${esc(memberName(e))}<br>発言時の所属　${esc(e.partyName)}</span>${tag(c.status, active(c) ? 'sky' : 'mint')}</div><h3>${esc(c.title)}</h3>${pair(e.kind, e.q || '確認中')}${pair('答弁', e.a || '答弁なし')}${pair('現在の状況', c.summary || '確認中')}${pair('説明状況', e.explain + '　' + (e.exNote || e.why || (e.exDate ? day(e.exDate) : '')))}<div>${btn('jumpVoice', '案件の詳細を見る', 'file', 'outline', c.id + '|' + c.seq)}</div></div>`;
     })
     .join('') || empty('登録された発言はありません', 'ほかの議員または会派を選択してください。', 'chat')
 }</div>${pager()}</section></div>`
  );
}
function table(head, rows) {
  return `<table class="summary-table"><thead><tr>${head.map((h) => '<th>' + h + '</th>').join('')}</tr></thead><tbody>${rows.map((r) => '<tr>' + r.map((x, i) => '<td class="' + (i === r.length - 1 ? 'actioncol' : '') + '">' + x + '</td>').join('') + '</tr>').join('')}</tbody></table>`;
}
function auditPage() {
  const term = meta.terms.find((s) => s.id === ui.session),
    cutoff = meta.settings.cutoff;
  const rows = board.items.map((c) => [
    btn('jump', c.title, '', 'linkbtn', c.id) + sub(c.dept + '　' + c.next),
    c.checked >= cutoff
      ? tag('確認済', 'mint') + ' ' + day(c.checked) + ' ' + esc(c.checkBy)
      : tag('未確認', 'gold'),
    mine(c) && c.checked < cutoff ? btn('reviewCase', '内容を点検', '', 'outline', c.id) : '',
  ]);
  const after =
    () => `<div class="selectline"><select class="meeting" id="session" aria-label="会期">${options(pairs(meta.terms), ui.session)}</select>${tag('確認期限　' + day(term.due, true), term.due < today ? 'rose' : 'sky')}</div><div class="dividerH"></div>
 <h2>各課の登録状況</h2>${sub('答弁書や委員会メモと照合してから、登録状況を更新します。')}<br>
 ${
   board.checks.length
     ? table(
         ['対象課', '案件数', '登録状況', '確認日・確認者', ''],
         board.checks.map((r, i) => [
           esc(department(r.dept)),
           r.amount + '件',
           tag(r.value, r.value === '未確認' ? 'gold' : 'mint'),
           r.at ? day(r.at) + '　' + esc(r.by) : '未点検',
           manager() ? btn('auditEdit', '登録状況を更新', 'review', 'outline', i) : '',
         ]),
       )
     : tip('表示範囲内に点検の対象課はありません。')
 }
 <div class="dividerH"></div><div class="between wrap"><h2>会期中の登録案件 ${count(board.total)}</h2>${planner() ? '' : btn('add', '案件を登録', 'plus', 'btn')}</div>${board.items.map((c) => `<button class="menuitem" data-act="jump" data-v="${c.id}">${tag(c.status)}<span class="grow">${esc(c.title)}</span><small>${esc(c.dept)}</small></button>`).join('')}`;
  return (
    heading(
      '会期の点検',
      seg(
        'auditTab',
        [
          ['after', '閉会後'],
          ['before', '次の質問取り前'],
        ],
        ui.inspect ? 'before' : 'after',
      ),
    ) +
    `<section class="panel"><div class="scroll pagebody">${ui.inspect ? '<h2>未終結案件の未点検分 ' + count(board.left) + '</h2>' + sub('基準日　' + day(cutoff, true) + '　点検が済んでいない案件を先頭に表示します。') + '<br>' + table(['案件・次の対応', '点検状況', ''], rows) : term ? after() : empty('会期の登録がありません', '管理者に会期の登録を依頼してください。')}</div>${pager()}</section>`
  );
}
function handoffPage() {
  const records = board.items.map((c) => {
    const t = viewTasks(c).find((t) => t.i === c.seq);
    return {
      c,
      id: c.id + '|' + c.seq,
      owner: t ? t.person : c.owner,
      label: t ? t.job : c.title,
      next: t ? c.title : c.next,
      date: t ? t.due : c.nd,
    };
  });
  return (
    heading('引き継ぎ', btn('transfer', '担当を変更', 'swap', 'btn')) +
    `<section class="panel"><div class="scroll pagebody"><div class="selectline"><h2 style="margin:0">${esc(who.dept)}の未完了分</h2><select class="inlineSelect" id="owner" aria-label="現在の担当者">${options([['', 'すべての担当者'], ...officerList()], ui.owner)}</select></div><p class="sub" style="margin:12px 0 20px">案件と自課への依頼を選択し、後任に引き継ぎます。期限と過去の記録者は変わりません。</p>
 ${table(
   [
     '<label class="check"><input type="checkbox" id="allRows">表示分を選択</label>',
     '現在の担当者',
     '確認日・期限',
     '',
   ],
   records.map((r) => [
     `<label class="check"><input class="transferitem" type="checkbox" value="${r.id}"><span>${esc(r.label)}</span></label>${sub(r.next)}`,
     esc(r.owner || '担当未定'),
     day(r.date, true),
     btn('jump', '詳細', '', 'bare', r.c.id),
   ]),
 )}
 ${!records.length ? empty('未完了の案件はありません', '担当者を変更して確認してください。', 'swap') : ''}</div>${pager()}</section>`
  );
}
