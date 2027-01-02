const $ = (s) => document.querySelector(s),
  main = $('main'),
  dlg = $('dialog'),
  toast = $('#toast');
const paths = {
  help: 'M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3M12 17h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 2 8',
  plus: 'M12 5v14M5 12h14',
  x: 'M6 6l12 12M6 18 18 6',
  dept: 'M3 21h18M5 21V4h10v17m0-12h5v12M8 8h.5M12 8h.5M8 12h.5M12 12h.5M9 21v-5h2v5',
  search: 'M17 17l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  date: 'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M7 14h2m3 0h2m-7 3h2',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
  check: 'M9 12l2 2 5-5M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  edit: 'M13 5H5q-2 0-2 2v12q0 2 2 2h12q2 0 2-2v-7M10 15l1-4 9-9 3 3-9 9z',
  bus: 'M5 18V6q0-3 3-3h8q3 0 3 3v12zM5 11h14M6 18v3m12-3v3M9 15h.1m6 0h.1M10 6h4M2 8v3m20-3v3',
  home: 'M2 11l10-9 10 9M5 9v12h14V9M10 21v-7h4v7',
  leaf: 'M12 21v-7Q11 6 3 7q0 8 9 7m0-2Q12 3 21 3q0 10-9 9M5 21h14',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  back: 'M20 12H4m7-7-7 7 7 7',
  bolt: 'M14 2 4 14h7l-1 8 10-12h-7z',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
};
const icon = (k, w = 18) =>
  '<svg width="' +
  w +
  '" height="' +
  w +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  paths[k] +
  '"/></svg>';
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const btn = (a, t, k = '', cl = '', id = '') =>
  '<button type="button" class="' +
  cl +
  '" data-a="' +
  a +
  '" data-id="' +
  id +
  '">' +
  (k ? icon(k) : '') +
  t +
  '</button>';
const japanDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' });
let today = japanDate.format(new Date());
const fmt = (d) => (d ? Number(d.slice(5, 7)) + '/' + Number(d.slice(8)) : '未設定'),
  gap = (d) => Math.round((Date.parse(d) - Date.parse(today)) / 86400000);
Object.assign(paths, {
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  list: 'M4 5h16M4 12h16M4 19h16M9 5v14',
  settings:
    'M10 2h4l.6 3 2 .9 2.5-1.6 2.5 3.6-2.2 2 .3 2.4 2.4 1.7-2 4-2.8-1-2.1 1.5L15 22h-5l-.6-3-2-.9L4.6 20 2 16l2.3-2-.2-2.5L2 10l2-4 2.9.9 2.3-1.6zM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  bin: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  right: 'm9 6 6 6-6 6',
  left: 'm15 6-6 6 6 6',
});
const colors = [
  ['#deedff', '#275d99'],
  ['#ffe3e9', '#994563'],
  ['#d9f2e7', '#24674d'],
  ['#fce9d1', '#915624'],
  ['#fff0b9', '#795b0f'],
  ['#e9e4ff', '#634ba1'],
  ['#d6f0f6', '#166579'],
  ['#f7e1f3', '#854378'],
];
const tabnames = ['未完了案件', '完了案件', '削除済み案件'],
  fields = ['meet', 'dept', 'who'],
  labels = ['議会名', '担当課', '議員名'];
const askDlg = $('#ask'),
  val = (s) => String(s ?? '').trim(),
  short = (n) =>
    Array.from(n.split(/[\s　]+/)[0])
      .slice(0, 2)
      .join(''),
  stamp = (d) => d.replaceAll('-', '/');
let data = [],
  masters,
  catalog,
  tab = 0,
  filters,
  view = 'list',
  notice,
  undo,
  opened = null,
  queue = [],
  inline = 0,
  setting = 0,
  changing = 0,
  quickDraft = {},
  drafts = {},
  memoDrafts = {};
const choices = () => ({
  dept: 0,
  who: 0,
  meet: 0,
  query: '',
  sort: 'default',
  from: '',
  until: '',
  dueRange: '',
  needed: false,
});
function registered(x) {
  return stamp(x.created.slice(0, 10)) + ' ' + x.created.slice(11, 16);
}
try {
  if (localStorage.getItem('GikaiNoteUnified.view') === 'cards') view = 'cards';
} catch {}
const rec = (f, i) => masters[f].find((v) => v.id === +i),
  nameOf = (f, i) => rec(f, i)?.name || '未設定',
  get = (id) => data.find((x) => x.id === +id),
  status = (x) => (x.del ? 2 : x.done ? 1 : 0);
function av(i, small = false) {
  let v = rec('who', i),
    [bg, fg] = v ? colors[v.color] : ['#edf1f0', '#697c77'];
  return `<span class="avatar ${small ? 'tiny' : ''}" style="background:${bg};color:${fg}" aria-hidden="true">${esc(v?.abbr || '？')}</span>`;
}
const whoName = (x) => esc(x.who ? nameOf('who', x.who) + ' 議員' : '議員未設定');

const deptText = (x) =>
  esc(nameOf('dept', x.dept)) +
  (x.subs.length ? ' ほか' + x.subs.length + '課' : '') +
  (x.subs.includes(filters.dept) ? '（サブ）' : '');
const meta = (x) =>
  `<div class="sub meta"><span class="person">${whoName(x)}</span> · <span>${esc(nameOf('meet', x.meet))}</span> · <span>${deptText(x)}</span></div>`;
const select = (f, value, empty, extra = '') =>
  `<select name="${f}" aria-label="${labels[fields.indexOf(f)]}" ${extra}>${empty ? '<option value="0">' + empty + '</option>' : ''}${masters[f].map((v) => `<option value="${v.id}" ${v.id === +value ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select>`;
const textBtn = (a, label, iconName, cl = 'plain', id = '') =>
  `<button type="button" class="${cl}" title="${label}" aria-label="${label}" data-a="${a}" data-id="${id}">${icon(iconName)}</button>`;
function rank(x) {
  const n = gap(x.due);
  return n < 0 ? 0 : n === 0 ? 1 : n <= 3 ? 2 : gap(x.progress) <= -30 ? 3 : !x.due ? 4 : 5;
}
function tag(x) {
  let n = gap(x.due),
    [c, t] = x.del
      ? ['', x.done ? '完了から削除' : '未完了から削除']
      : x.done
        ? ['mint', '完了']
        : [
            ['red', -n + '日超過'],
            ['orange', '本日確認'],
            ['soon', 'あと' + n + '日'],
            ['purple', -gap(x.progress) + '日間更新なし'],
            ['', '確認日未設定'],
            ['mint', '対応中'],
          ][rank(x)];
  return (
    (x.needed && !status(x) ? '<span class="tag need">進捗要記入</span> ' : '') +
    `<span class="tag ${c}">${icon(x.done && !x.del ? 'check' : x.del ? 'bin' : 'clock', 14)}${t}</span>`
  );
}

const dueLabels = {
  '': '指定なし',
  late: '確認日超過',
  now: '今日まで（超過を含む）',
  week: '今日から7日間',
  missing: '確認日未設定',
  idle: '30日以上更新なし',
};
function matchesPeriod(x) {
  const d = x.created.slice(0, 10),
    n = gap(x.due);
  if ((filters.from && d < filters.from) || (filters.until && d > filters.until)) return false;
  if (status(x) !== 0) return true;
  switch (filters.dueRange) {
    case 'late':
      return n < 0;
    case 'now':
      return n <= 0;
    case 'week':
      return n >= 0 && n < 7;
    case 'missing':
      return !x.due;
    case 'idle':
      return gap(x.progress) <= -30;
    default:
      return true;
  }
}
function sortChoices() {
  const dateField = ['次回確認日', '完了日', '削除日'][tab];
  const options = [['default', tab ? '標準順' : '優先順']];
  for (let [k, label, normal, reverse] of [
    ['date', dateField, '早い順', '遅い順'],
    ['created', '登録日時', '古い順', '新しい順'],
    ['dept', '担当課', '昇順', '降順'],
    ['who', '議員名', '昇順', '降順'],
    ['title', '件名', '昇順', '降順'],
    ['updated', '更新日', '古い順', '新しい順'],
  ]) {
    options.push([k, label + 'が' + normal], ['-' + k, label + 'が' + reverse]);
    if (normal === '昇順') {
      options.at(-2)[1] = label + '（昇順）';
      options.at(-1)[1] = label + '（降順）';
    }
  }
  return options;
}
const collate = new Intl.Collator('ja', { numeric: true });
function compare(a, b, t) {
  const s = filters.sort,
    k = s.replace(/^-/, '');
  const chrono = (x, y) => x.created.localeCompare(y.created) || x.id - y.id;
  const date = (x) => (t === 2 ? x.del : t === 1 ? x.done : x.due);
  if (k === 'default')
    return t
      ? date(b).localeCompare(date(a)) || b.id - a.id
      : rank(a) - rank(b) || date(a).localeCompare(date(b)) || chrono(a, b);
  const v = (x) =>
    k === 'date'
      ? date(x)
      : k === 'updated'
        ? x.logs.at(-1)[0]
        : k === 'who' || k === 'dept'
          ? x[k]
            ? nameOf(k, x[k])
            : ''
          : x[k];
  const l = v(a),
    r = v(b);
  if (!l || !r) return (l ? 0 : 1) - (r ? 0 : 1) || chrono(a, b);
  const dir = s.startsWith('-') ? -1 : 1;
  return dir * (k === 'created' ? chrono(a, b) : collate.compare(l, r)) || chrono(a, b);
}
function groups() {
  today = japanDate.format(new Date());
  const a = [[], [], []],
    q = filters.query.trim().toLowerCase().replace(/\s/g, '');
  for (let x of data) {
    if (
      !matchesPeriod(x) ||
      fields.some(
        (f) => filters[f] && x[f] !== filters[f] && !(f === 'dept' && x.subs.includes(filters.dept)),
      )
    )
      continue;
    if (
      q &&
      ![
        x.title,
        x.ask,
        x.reply,
        x.memo,
        ...x.subs.map((i) => nameOf('dept', i)),
        ...fields.map((f) => nameOf(f, x[f])),
        ...x.logs.map((l) => l[1]),
      ]
        .join(' ')
        .toLowerCase()
        .replace(/\s/g, '')
        .includes(q)
    )
      continue;
    a[status(x)].push(x);
  }
  return a.map((arr, t) => arr.sort((x, y) => compare(x, y, t)));
}
const title = (x) => btn('detail', esc(x.title), '', 'bare title', x.id);
const doneBtn = (x) =>
  x.del
    ? btn('restore', '復元', 'reset', 'sm soft', x.id)
    : x.done
      ? btn('reopen', '再開', 'reset', 'sm', x.id)
      : btn('finish', '完了', 'check', 'sm', x.id);
const actionRow = (x, list = false) =>
  `<div class="row">${doneBtn(x)}${!status(x) ? btn(list ? 'line' : 'progress', list ? '追記' : '記録を追記', 'edit', 'soft sm', x.id) : btn('detail', '詳細', 'right', 'sm', x.id)}</div>`;
const when = (x) => (x.del ? '削除日' : x.done ? '完了日' : '次回確認');
const last = (x) => [...x.logs].reverse().find((l) => l[2] === 'log') || x.logs[0];
function card(x) {
  return `<article class="panel card" data-case="${x.id}"><div class="row cardtop">${av(x.who)}<div class="grow">${title(x)}${meta(x)}</div><div class="signal">${tag(x)}</div></div><div class="row last"><span>${fmt(last(x)[0])} 記録</span><span class="truncate">${esc(last(x)[1])}</span></div><div class="row apart cardfoot"><span class="sub">${icon('date', 16)}${when(x)} ${fmt(x.del || x.done || x.due)}<span class="regcard">登録　${registered(x)}</span></span>${actionRow(x)}</div></article>`;
}
function quick() {
  return `<section class="panel">${$('#art').innerHTML}<div class="quick"><div class="row apart"><h2 class="row">${icon('bolt', 20)}かんたん登録</h2>${btn('newMeet', '議会名を追加', 'plus', 'link')}</div><form data-f="quick">${select('meet', quickDraft.meet || filters.meet, null)}<input name="title" required maxlength="120" aria-label="件名" placeholder="件名を入力して Enter" value="${esc(quickDraft.title)}"><div class="row">${select('who', quickDraft.who ?? filters.who, '議員を選択')}${select('dept', quickDraft.dept ?? filters.dept, '担当課を選択')}</div><div class="hint" role="alert"></div><button class="primary">${icon('plus')}案件を登録</button></form></div></section>`;
}
function recent(a) {
  return `<section class="panel pad"><div class="row apart"><h3>最近の完了</h3>${btn('tab', 'すべて見る', '', 'link', 1)}</div>${
    a
      .slice(0, 3)
      .map(
        (x) =>
          `<div class="recent">${av(x.who, true)}<div class="grow">${btn('detail', esc(x.title), '', 'bare truncate', x.id)}<small>${whoName(x)}　${fmt(x.done)} 完了</small></div></div>`,
      )
      .join('') || '<p class="sub">該当する案件はありません</p>'
  }</section>`;
}
function compose(x, line = false) {
  const draft = drafts[x.id] || {},
    v = esc(draft.note || '');
  return `<form class="${line ? 'inline row' : 'stack composer'}" data-f="log" data-id="${x.id}">${line ? `<textarea name="note" rows="1" class="grow" aria-label="進捗・対応" placeholder="進捗・対応を入力">${v}</textarea>` : `<label>進捗・対応を記録<textarea name="note" rows="2" placeholder="折衝・電話・進捗など、対応したことや次にすることを入力">${v}</textarea></label><div class="row apart wrap">`}<label>次回確認日 <input type="date" name="due" value="${draft.due ?? x.due}"></label><button class="primary">記録する</button>${line ? btn('line', '閉じる', '', 'sm', x.id) : '</div>'}<div role="alert" class="hint"></div></form>`;
}

function col(k, t, width) {
  const active = filters.sort.replace(/^-/, '') === k,
    desc = filters.sort.startsWith('-');
  const direction = active && desc ? 'descending' : active ? 'ascending' : 'none';
  return `<th scope="col" aria-sort="${direction}" style="width:${width}" class="${active ? 'current' : ''}"><button type="button" data-a="sort" data-col="${k}" title="${t}で${active && !desc ? '降順' : '昇順'}に並べ替え">${t}${icon(active ? (desc ? 'down' : 'up') : 'both', 15)}</button></th>`;
}
Object.assign(paths, {
  up: 'M12 20V4m-6 6 6-6 6 6',
  down: 'M12 4v16m-6-6 6 6 6-6',
  both: 'M8 20V4m-4 4 4-4 4 4m4-4v16m-4-4 4 4 4-4',
  narrow: 'M3 6h18M6 12h12M10 18h4',
});
function grid(a) {
  const label = ['次回確認日', '完了日', '削除日'][tab];
  return `<div class="panel tablebox"><table><thead><tr>
 ${col('title', '件名', '22%')}${col('who', '議員名', '14%')}${col('dept', '担当課', '10%')}${col('date', label, '12%')}${col('created', '登録日時', '12%')}
 <th scope="col">最新の記録</th><th scope="col" style="width:148px;text-align:center">操作</th></tr></thead>
 <tbody>${a
   .map(
     (x) => `<tr data-case="${x.id}">
 <td>${btn('detail', esc(x.title), '', 'bare', x.id)}<div class="sub">${esc(nameOf('meet', x.meet))}</div></td>
 <td><div class="personRow">${av(x.who, true)}<span>${x.who ? esc(nameOf('who', x.who)) : '未設定'}</span></div></td>
 <td>${deptText(x)}</td>
 <td><div class="duedate"><span class="mobileLabel">${label} </span>${x.del || x.done || x.due ? stamp(x.del || x.done || x.due) : '未設定'}</div>${tag(x)}</td>
 <td><time datetime="${x.created}"><span class="mobileLabel">登録 </span>${stamp(x.created.slice(0, 10))} <span class="hour">${x.created.slice(11, 16)}</span></time></td>
 <td><div class="summaryText" title="${esc(last(x)[1])}">${esc(last(x)[1])}</div></td>
 <td>${actionRow(x, true)}</td></tr>
 ${inline === x.id ? `<tr class="write"><td colspan="7">${compose(x, true)}</td></tr>` : ''}`,
   )
   .join('')}</tbody></table></div>`;
}
function period() {
  const range = filters.from || filters.until,
    active = range || (!tab && filters.dueRange);
  return btn('period', '日付で絞り込み', 'narrow', 'period' + (active ? ' soft' : ''));
}
function filterDates() {
  modal(`<form data-f="period" class="stack pad">${head('日付で絞り込み')}
 ${
   tab
     ? ''
     : `<label>次回確認日・更新状況（未完了のみ）<select name="dueRange">${Object.entries(dueLabels)
         .map(([k, t]) => `<option value="${k}" ${filters.dueRange === k ? 'selected' : ''}>${t}</option>`)
         .join('')}</select></label>`
 }
 <div><h3>登録日の範囲</h3><small>どちらか一方だけでも指定できます。</small></div>
 <div class="pair"><label>開始日<input name="from" type="date" value="${filters.from}"></label><label>終了日<input name="until" type="date" value="${filters.until}"></label></div>
 <div class="hint" role="alert"></div><div class="row apart">${btn('noDates', '日付を解除', '', 'plain')}<button class="primary">適用する</button></div></form>`);
}
function activeDates() {
  let s = [];
  if (!tab && filters.dueRange) s.push(dueLabels[filters.dueRange]);
  if (filters.from || filters.until) s.push('登録日　' + stamp(filters.from) + ' 〜 ' + stamp(filters.until));
  return s.length ? btn('noDates', s.join('　·　'), 'x', 'soft sm dateChip') : '';
}
function sortControl() {
  return `<select data-filter="sort" class="order" aria-label="並び順">${sortChoices()
    .map(([k, t]) => `<option value="${k}">${t}</option>`)
    .join('')}</select>`;
}
function render() {
  $('.tools').innerHTML =
    btn('settings', '設定', 'settings', 'sm') +
    btn('refresh', '<span>更新</span>', 'reset', 'plain') +
    textBtn('help', '使い方', 'help');
  $('.tools [data-a=refresh]').ariaLabel = '台帳を更新';
  const isCard = view === 'cards',
    d = new Date(japanDate.format(new Date()) + 'T00:00:00'),
    date = d.getMonth() + 1 + '月' + d.getDate() + '日（' + '日月火水木金土'[d.getDay()] + '）';
  main.innerHTML = `<div class="heading row apart"><div class="row"><h1>案件一覧</h1><span class="date">${date}</span></div><div class="row"><div class="dept">${icon('dept')}${select('dept', filters.dept, '全庁', 'data-filter="dept"')}</div>${btn('add', '案件を登録', 'plus', 'primary')}</div></div>
 <div class="${isCard ? 'layout' : ''}"><section style="min-width:0"><div class="row apart wrap filters"><div class="row wrap tabgroup"><div class="tabs"></div>${tab ? '' : '<span id="needed"></span>'}</div><div class="modes">${btn('cards', 'カード', 'grid', isCard ? 'active' : '')}${btn('list', '一覧表', 'list', isCard ? '' : 'active')}</div></div>
 <div class="controls"><div class="find">${icon('search', 17)}<input type="search" value="${esc(filters.query)}" placeholder="件名・議員・メモ・進捗で検索" aria-label="案件を検索"></div>${select('meet', filters.meet, 'すべての議会', 'data-filter="meet"')}${select('who', filters.who, 'すべての議員', 'data-filter="who"')}${period()}${sortControl()}</div>
 <div class="row wrap conditions">${activeDates()}<span id="clear"></span></div>
 <div id="result"></div></section>${isCard ? '<aside class="side">' + quick() + '<div id="recent"></div></aside>' : ''}</div>
 <footer>議会ノート 0.3.0　·　全庁共有できる情報のみ入力してください。</footer>`;
  if ($('.order')) $('.order').value = filters.sort;
  document.querySelectorAll('[data-filter]').forEach((el) => {
    if (+el.value) el.classList.add('on');
    el.onchange = () => {
      let k = el.dataset.filter;
      filters[k] = k === 'sort' ? el.value : +el.value;
      inline = 0;
      render();
    };
  });
  $('.find input').oninput = (e) => {
    filters.query = e.target.value;
    inline = 0;
    results();
  };
  results();
}
function results() {
  const lists = groups(),
    pending = lists[0].filter((x) => x.needed),
    a = !tab && filters.needed ? pending : lists[tab],
    filtered =
      (!tab && filters.needed) ||
      filters.from ||
      filters.until ||
      (!tab && filters.dueRange) ||
      filters.query ||
      fields.some((f) => filters[f]);
  if (!tab) {
    $('#needed').innerHTML = btn('needed', '進捗要記入　' + pending.length + '件', '', 'sm need');
    $('#needed button').setAttribute('aria-pressed', filters.needed);
  }
  $('.tabs').innerHTML = tabnames
    .map((t, i) => btn('tab', t + '<b>' + lists[i].length + '</b>', '', i === tab ? 'active' : '', i))
    .join('');
  document
    .querySelectorAll('.tabs button,.modes button')
    .forEach((el) => el.setAttribute('aria-pressed', el.classList.contains('active')));
  $('#clear').innerHTML = filtered ? btn('clear', '絞り込み解除', 'x', 'plain') : '';
  $('#result').innerHTML = !masters.meet.length
    ? `<section class="panel empty"><h3>最初の議会名を追加しましょう</h3><p>議会名は次の案件でも使えます。</p>${btn('newMeet', '議会名を追加', 'plus', 'primary')}</section>`
    : a.length
      ? view === 'cards'
        ? a.map(card).join('')
        : grid(a)
      : `<div class="panel empty">${icon(filtered ? 'search' : 'check', 34)}<h3>${filtered ? '条件に合う案件がありません' : tabnames[tab] + 'はありません'}</h3>${filtered ? btn('clear', '絞り込みを解除', '', 'soft') : tab === 0 ? btn('add', '案件を登録', 'plus', 'soft') : ''}</div>`;
  if ($('#recent'))
    $('#recent').innerHTML = recent([...lists[1]].sort((x, y) => y.done.localeCompare(x.done)));
}
function modal(html, big = false) {
  toast.hidden = true;
  dlg.classList.toggle('large', big);
  dlg.innerHTML = html;
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
const head = (t) => `<div class="row apart"><h2>${t}</h2>${textBtn('close', '閉じる', 'x')}</div>`;
function showDetail(id, fresh = false) {
  const x = get(id);
  opened = id;
  queue = queue.filter((n) => get(n) && status(get(n)) === status(x));
  if (fresh || !queue.includes(id)) {
    const next = groups()
      [status(x)].filter((y) => status(y) || !filters.needed || y.needed)
      .map((y) => y.id);
    queue = next.includes(id) ? next : [id, ...next];
  }
  const pos = queue.indexOf(id);
  modal(
    `<div class="reader"><aside class="rail"><h3>${tabnames[status(x)]}　<span class="sub">${queue.length}件</span></h3>${queue
      .map((n) => {
        const y = get(n);
        return btn(
          'pick',
          av(y.who, true) +
            `<span class="grow">${esc(y.title)}<small>${whoName(y)}　${fmt(y.del || y.done || y.due)}</small></span>`,
          '',
          'item ' + (id === n ? 'active' : ''),
          n,
        );
      })
      .join('')}</aside>
 <section class="detail"><div class="row apart top"><div class="row">${pos > 0 ? textBtn('pick', '前の案件', 'left', 'sm', queue[pos - 1]) : ''}<small>${pos + 1} / ${queue.length}</small>${pos < queue.length - 1 ? textBtn('pick', '次の案件', 'right', 'sm', queue[pos + 1]) : ''}</div><div class="row">${x.del ? '' : btn('edit', '編集', 'edit', 'plain', id) + textBtn('delete', '案件を削除', 'bin', 'plain dismiss', id)}${doneBtn(x)}${textBtn('close', '閉じる', 'x')}</div></div>
 <div class="row">${av(x.who)}<div class="grow"><h2>${esc(x.title)}</h2>${meta(x)}</div></div>
 <div class="row wrap" style="margin-top:15px">${tag(x)}<span class="sub">${when(x)}　${x.done || x.due || x.del ? stamp(x.del || x.done || x.due) : '未設定'}</span><span class="sub">登録日時　${registered(x)}</span></div>
 <div class="subnames">メイン担当課　${esc(nameOf('dept', x.dept))}${x.subs.length ? '<br>サブ担当課　' + x.subs.map((i) => esc(nameOf('dept', i))).join('、') : ''}</div>
 ${status(x) ? '' : btn('flag', x.needed ? '進捗要記入を解除' : '進捗要記入に追加', x.needed ? 'check' : 'plus', 'sm ' + (x.needed ? 'need' : 'soft'), id)}
 <details open><summary>質問・答弁</summary><p><b class="green">質問　</b>${esc(x.ask || '未記入')}</p><p><b class="green">答弁　</b>${esc(x.reply || '未記入')}</p></details>
 ${x.del ? `<section class="memoBox"><h3>メモ</h3><p class="memoRead">${esc(x.memo || '未記入')}</p><button type="button" class="link memoToggle" hidden>さらに表示</button></section>` : `<form class="stack memoBox" data-f="memo" data-id="${x.id}"><label>メモ<textarea name="memo" rows="2" placeholder="資料の保存場所や共有しておきたい補足など（全庁共有できる範囲で記入）">${esc(memoDrafts[x.id] ?? x.memo ?? '')}</textarea></label><div class="row apart wrap"><button type="button" class="link memoToggle" hidden>さらに表示</button><button class="sm soft">メモを保存</button></div><div role="alert" class="hint"></div></form>`}
 ${!status(x) ? compose(x) : ''}
 <h3>これまでの経過</h3><div class="timeline">${[...x.logs]
   .reverse()
   .map(([d, v, action, at]) => `<div class="event"><small>${stamp(at)}</small><p>${esc(v)}</p></div>`)
   .join('')}</div></section></div>`,
    true,
  );
  const b = $('.rail .active');
  if (b) $('.rail').scrollTop = b.offsetTop - 110;
  $('.detail').scrollTop = 0;
  initMemoBox();
}
const MEMO_LIMIT = 180,
  NOTE_MAX = 10000,
  charLen = (s) => Array.from(String(s ?? '')).length;
let memoObserver = null;
function syncMemoBox(expanded) {
  const box = dlg.querySelector('.memoBox');
  if (!box) return;
  const toggle = box.querySelector('.memoToggle');
  const field = box.querySelector('textarea[name=memo]') || box.querySelector('.memoRead');
  if (!field || !toggle) return;
  if (expanded !== undefined) box.dataset.expanded = expanded ? '1' : '';
  const isExpanded = box.dataset.expanded === '1';
  field.style.height = 'auto';
  const full = field.scrollHeight;
  const overflow = full > MEMO_LIMIT;
  toggle.hidden = !overflow;
  if (overflow && !isExpanded) {
    field.style.height = MEMO_LIMIT + 'px';
    toggle.textContent = 'さらに表示';
    toggle.setAttribute('aria-expanded', 'false');
  } else {
    if (field.tagName === 'TEXTAREA')
      field.style.height = Math.max(62, full + (field.offsetHeight - field.clientHeight)) + 'px';
    toggle.textContent = '折りたたむ';
    toggle.setAttribute('aria-expanded', 'true');
  }
}
function initMemoBox() {
  memoObserver?.disconnect();
  memoObserver = null;
  const box = dlg.querySelector('.memoBox');
  if (!box) return;
  const toggle = box.querySelector('.memoToggle');
  const field = box.querySelector('textarea[name=memo]');
  if (toggle) toggle.onclick = () => syncMemoBox(box.dataset.expanded !== '1');
  if (field) {
    field.onfocus = () => {
      if (box.dataset.expanded !== '1') syncMemoBox(true);
    };
    field.addEventListener('input', () => syncMemoBox(true));
  }
  syncMemoBox(false);
  if (typeof ResizeObserver === 'function') {
    let lastWidth = Math.round(box.getBoundingClientRect().width);
    memoObserver = new ResizeObserver((entries) => {
      const w = Math.round(entries[0].contentRect.width);
      if (w && w !== lastWidth) {
        lastWidth = w;
        requestAnimationFrame(() => syncMemoBox());
      }
    });
    memoObserver.observe(box);
  }
}

function subPicker(v) {
  return `<details class="subs"><summary>サブ担当課　<span id="subCount"></span></summary>
 <input type="search" aria-label="サブ担当課を検索" placeholder="課名で検索">
 <div class="suboptions">${masters.dept.map((m) => `<label class="requirement"><input type="checkbox" name="subs" value="${m.id}" ${v.subs?.includes(m.id) ? 'checked' : ''}>${esc(m.name)}</label>`).join('') || '設定から担当課を登録してください。'}</div></details>`;
}
function bindSubs() {
  const mainDept = dlg.querySelector('[name=dept]'),
    search = dlg.querySelector('[type=search]');
  function update() {
    const checked = dlg.querySelectorAll('[name=subs]:checked');
    $('#subCount').textContent = checked.length + ' / 10課';
    for (let b of dlg.querySelectorAll('[name=subs]')) {
      b.disabled = !b.checked && (checked.length >= 10 || mainDept.value === b.value);
      b.parentElement.hidden = !b.parentElement.textContent.includes(search.value.trim());
    }
  }
  mainDept.onchange = () => {
    for (const b of dlg.querySelectorAll('[name=subs]:checked'))
      if (b.value === mainDept.value) b.checked = false;
    update();
  };
  search.oninput = $('.suboptions').onchange = update;
  update();
}
function edit(x) {
  const v = x || { ...filters, needed: false, ...quickDraft };
  modal(`<form class="stack pad" data-f="save" data-id="${x?.id || 0}">${head(x ? '案件を編集' : '案件を登録')}<label>件名<input required name="title" maxlength="120" placeholder="例　通学路の安全対策" value="${esc(v.title)}"></label><div><div class="row apart"><b>議会名</b>${btn('newMeet', '議会名を追加', 'plus', 'link')}</div>${select('meet', v.meet, null, 'class="fill" required')}</div>
 <div class="pair"><label>議員名${select('who', v.who, '未設定')}</label><label>メイン担当課${select('dept', v.dept, '未設定')}</label></div>
 ${subPicker(v)}
 <label class="requirement"><input type="checkbox" name="needed" ${v.needed ? 'checked' : ''}>進捗要記入</label><label>次回確認日<input type="date" name="due" value="${v.due || ''}"></label>
 <details ${x ? 'open' : ''}><summary>質問・答弁（任意）</summary><label>質問<textarea name="ask" rows="2">${esc(v.ask)}</textarea></label><label>答弁<textarea name="reply" rows="2">${esc(v.reply)}</textarea></label></details>
 <label>メモ（任意）<textarea name="memo" rows="2" placeholder="資料の保存場所や共有しておきたい補足など（全庁共有できる範囲で記入）">${esc((x ? memoDrafts[x.id] : undefined) ?? v.memo ?? '')}</textarea></label><div class="hint" role="alert"></div><div class="savebar">${x ? btn('pick', '戻る', '', 'plain', x.id) : ''}<button class="primary">${x ? '変更を保存' : '登録する'}</button></div></form>`);
  bindSubs();
  dlg.querySelector('input').focus();
}
const used = (f, id) => data.filter((x) => x[f] === id || (f === 'dept' && x.subs.includes(id))).length;
function settings(i = 0, id = 0) {
  opened = null;
  setting = i;
  changing = id;
  const f = fields[i],
    a = masters[f],
    m = rec(f, id),
    label = labels[i];
  modal(`<section class="settings pad">${head('設定')}<div class="tabs">${labels.map((v, j) => btn('setting', v, '', j === i ? 'active' : '', j)).join('')}</div>
 <form class="stack" data-f="master"><label>${label}${m ? 'を編集' : 'を追加'}<input name="name" required maxlength="48" placeholder="例　${['令和9年3月定例会', '市民課', '山田 太郎'][i]}" value="${esc(m?.name)}"></label>
 ${i === 2 ? `<div class="row">${av(id)}<label>アイコンの文字（1〜2文字）<input name="abbr" placeholder="氏名から自動入力" value="${esc(m?.abbr)}"></label></div>` : ''}
 <div class="hint" role="alert"></div><div class="row apart"><small>${m ? '使用中の案件にも反映されます。' : i === 0 ? '新しい議会名を登録時の初期値にします。' : 'Enterでも追加できます。'}</small><div class="row">${m ? btn('setting', '取消', '', 'sm', i) : ''}<button class="primary sm">${m ? '保存' : '追加'}</button></div></div></form>
 <p class="dim">削除済みを含め、案件で使用中の${label}は削除できません。</p>
 ${a
   .map((v) => {
     let n = used(f, v.id);
     return `<div class="row record">${i === 2 ? av(v.id, true) : ''}<div class="grow"><b>${esc(v.name)}</b><div class="dim">${n}件で使用</div></div>${btn('masterEdit', '編集', '', 'plain', v.id)}<button data-a="masterRemove" data-id="${v.id}" class="plain dismiss" ${n || (i === 0 && a.length === 1) ? 'disabled' : ''}>削除</button></div>`;
   })
   .join('')}</section>`);
  const form = dlg.querySelector('form'),
    n = form.elements.name;
  n.focus();
  if (i === 2) {
    let manual = !!id;
    const ab = form.elements.abbr;
    function preview() {
      const [bg, fg] = colors[m?.color ?? 0];
      const el = form.querySelector('.avatar');
      el.style.background = bg;
      el.style.color = fg;
      el.textContent = short(val(ab.value)) || short(val(n.value)) || '？';
    }
    n.oninput = () => {
      if (!manual) ab.value = short(val(n.value));
      preview();
    };
    ab.oninput = () => {
      manual = !!val(ab.value);
      preview();
    };
    preview();
  }
}
function question(title, desc, action, label, id = 0) {
  askDlg.innerHTML = `<div class="stack confirm"><h2>${title}</h2><p>${esc(desc)}</p><div class="row flexend">${btn('cancel', 'キャンセル') + btn(action, label, '', 'primary', id)}</div></div>`;
  askDlg.showModal();
}
function newMeet() {
  askDlg.innerHTML = `<form class="stack pad" data-f="meet"><h2>議会名を追加</h2><label>議会名<input name="name" required maxlength="48" placeholder="例　令和9年3月定例会"></label><div class="hint" role="alert"></div><div class="savebar">${btn('cancel', 'キャンセル')}<button class="primary">追加して選択</button></div></form>`;
  askDlg.showModal();
  askDlg.querySelector('input').focus();
}

let csrf = '',
  busy = false,
  pendingToken = null;
async function api(op, params = {}) {
  const write = op !== 'session' && op !== 'boot';
  const key = write ? JSON.stringify([op, catalog, params]) : '';
  let token = '';
  if (write) {
    if (pendingToken && pendingToken.key === key) token = pendingToken.token;
    else {
      token = Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
        v.toString(16).padStart(2, '0'),
      ).join('');
      pendingToken = { key, token };
    }
  }
  const res = await fetch('api.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Gikai': '1', 'X-CSRF': csrf },
    body: JSON.stringify({ ...params, op, catalog, token }),
  });
  const r = await res.json();
  if (r.csrf) csrf = r.csrf;
  if (!res.ok) throw new Error(r.error || '保存できませんでした。');
  if (write) pendingToken = null;
  return r;
}
async function run(fn) {
  if (busy) return;
  busy = true;
  document.body.classList.add('busy');
  const block = (e) => e.preventDefault();
  document.addEventListener('cancel', block, true);
  document.querySelectorAll('.error').forEach((n) => n.remove());
  try {
    await fn();
  } catch (e) {
    const root = askDlg.open ? askDlg : dlg.open ? dlg : main;
    const box = document.createElement('div');
    box.className = 'error';
    box.role = 'alert';
    box.textContent = e.message + '　入力内容を控え、必要に応じて別タブで最新の台帳を確認してください。';
    const target = root.querySelector('.detail,.settings,form') || root;
    (root === main ? main : target).prepend(box);
    box.scrollIntoView({ block: 'nearest' });
  } finally {
    busy = false;
    document.body.classList.remove('busy');
    document.removeEventListener('cancel', block, true);
  }
}
async function boot() {
  await api('session');
  const r = await api('boot');
  masters = r.masters;
  catalog = r.catalog;
  data = r.data;
  filters = choices();
  render();
}
async function saveItem(op, params) {
  const r = await api(op, params);
  masters = r.masters;
  catalog = r.catalog;
  undo = null;
  return r.id;
}
async function saveCase(op, x, values = {}) {
  const r = await api(op, { ...values, id: x?.id || 0, version: x?.version || 0 });
  const y = r.record;
  if (x) data[data.indexOf(x)] = y;
  else data.unshift(y);
  return y;
}

function notify(t, can = false) {
  clearTimeout(notice);
  toast.innerHTML = esc(t) + (can ? btn('undo', '元に戻す', '', 'link') : '');
  toast.hidden = false;
  notice = setTimeout(() => (toast.hidden = true), 7000);
}
function closeAll() {
  askDlg.close();
  dlg.close();
  opened = null;
  inline = 0;
}
function keepTablePosition(update) {
  const box = $('.tablebox'),
    top = box?.scrollTop || 0,
    left = box?.scrollLeft || 0;
  update();
  const next = $('.tablebox');
  if (next) {
    next.scrollTop = top;
    next.scrollLeft = left;
  }
}
function commit(s, can = false) {
  closeAll();
  keepTablePosition(render);
  notify(s, can);
}

const hasLogDraft = (x) => {
  const d = drafts[x.id];
  return !!(d && (val(d.note) || (d.due !== undefined && d.due !== x.due)));
};
async function change(x, a) {
  const draft = a !== 'flag' && drafts[x.id] ? { ...drafts[x.id] } : null;
  const y = await saveCase(a, x);
  undo = { id: y.id, version: y.version, draft };
  if (a !== 'flag') delete drafts[y.id];
  commit(
    a === 'restore' ? (y.done ? '完了案件' : '未完了案件') + 'に戻しました' : y.logs.at(-1)[1] + 'しました',
    true,
  );
}
function help() {
  modal(
    `<div class="stack pad">${head('議会ノートの使い方')}<p><b>まずは案件を登録</b><br>件名だけでも登録できます。議会名は設定や登録画面から追加できます。</p><p><b>一覧表で並べ替える</b><br>列見出しを押すと昇順、もう一度押すと降順になります。担当課や議員が同じときは登録日時が古い順に並びます。未設定は最後に表示します。</p><p><b>議員や議会で絞り込む</b><br>日付や議員を絞り込んだままカードに切り替えられます。件名を開くと、質問・答弁と経過を確認できます。</p><p><b>次に確認する案件を探す</b><br>優先順では、確認日超過、本日、3日以内、30日以上更新なし、確認日未設定の順に上に表示します。</p><p><b>誤って削除したとき</b><br>「削除済み案件」から、削除前の未完了または完了に復元できます。</p><div class="notice">「メモ」は資料の場所や補足などの常時表示用です。「進捗・対応を記録」に折衝・電話・進捗を記録すると「進捗要記入」が自動で解除されます（日付やメモだけの更新では解除されません）。右上の更新でほかの職員の変更を読み込めます。</div>`,
  );
}

document.addEventListener('click', (e) => {
  let b = e.target.closest('button[data-a]');
  if (!b || b.disabled) return;
  return run(async () => {
    const a = b.dataset.a,
      id = +b.dataset.id,
      x = get(id);
    switch (a) {
      case 'settings':
        settings();
        break;
      case 'setting':
        settings(id);
        break;
      case 'masterEdit':
        settings(setting, id);
        break;
      case 'masterRemove':
        question(
          labels[setting] + 'を削除',
          nameOf(fields[setting], id) + ' を設定から削除しますか？',
          'removeYes',
          '削除する',
          id,
        );
        break;
      case 'removeYes': {
        const f = fields[setting];
        await saveItem('remove', { kind: f, id });
        askDlg.close();
        if (filters[f] === id) filters[f] = 0;
        if (+quickDraft[f] === id) delete quickDraft[f];
        render();
        settings(setting);
        break;
      }
      case 'needed':
        filters.needed = !filters.needed;
        inline = 0;
        results();
        break;
      case 'refresh':
        if (
          (quickDraft.title || Object.keys(drafts).length || Object.keys(memoDrafts).length) &&
          !confirm('更新すると入力途中の内容は失われます。更新しますか？')
        )
          break;
        location.reload();
        break;
      case 'newMeet':
        newMeet();
        break;
      case 'help':
        help();
        break;
      case 'add':
        opened = null;
        edit();
        break;
      case 'edit':
        edit(x);
        break;
      case 'cancel':
        askDlg.close();
        break;
      case 'close':
        dlg.close();
        opened = null;
        break;
      case 'tab':
        tab = id;
        inline = 0;
        render();
        break;
      case 'period':
        filterDates();
        break;
      case 'noDates':
        filters.from = filters.until = filters.dueRange = '';
        dlg.close();
        inline = 0;
        render();
        break;
      case 'sort': {
        const k = b.dataset.col;
        filters.sort = filters.sort === k ? '-' + k : k;
        inline = 0;
        $('.order').value = filters.sort;
        results();
        document.querySelector('[data-col="' + k + '"]')?.focus({ preventScroll: true });
        break;
      }
      case 'clear':
        filters = { ...choices(), sort: filters.sort };
        inline = 0;
        render();
        break;
      case 'cards':
      case 'list':
        view = a;
        try {
          localStorage.setItem('GikaiNoteUnified.view', view);
        } catch {}
        inline = 0;
        render();
        break;
      case 'detail':
        showDetail(id, true);
        break;
      case 'pick':
        showDetail(id);
        break;
      case 'progress':
        opened = null;
        modal(
          `<div class="pad">${head('進捗・対応の追記')}<div class="row" style="margin:17px 0">${av(x.who)}<div class="grow" style="overflow-wrap:anywhere"><h3>${esc(x.title)}</h3>${meta(x)}</div></div><div class="notice">前回　${esc(last(x)[1])}</div>${compose(x)}</div>`,
        );
        dlg.querySelector('textarea').focus();
        break;
      case 'line':
        inline = inline === id ? 0 : id;
        keepTablePosition(results);
        $('.inline [name=note]')?.focus();
        break;
      case 'finish':
        if (hasLogDraft(x)) {
          question(
            '未保存の進捗があります',
            '「' +
              x.title +
              '」には記録していない進捗または次回確認日の変更があります。入力内容を破棄して完了にしますか？',
            'finishYes',
            '破棄して完了',
            id,
          );
          break;
        }
        await change(x, 'finish');
        break;
      case 'finishYes':
        await change(x, 'finish');
        break;
      case 'flag':
      case 'reopen':
      case 'restore':
      case 'deleteYes':
        await change(x, a);
        break;
      case 'delete':
        question(
          '案件を削除',
          '「' + x.title + '」を削除済み案件に移します。後から復元できます。',
          'deleteYes',
          '削除する',
          id,
        );
        break;
      case 'undo':
        if (undo && get(undo.id)?.version === undo.version) {
          const { id: targetId, draft } = undo;
          await saveCase('undo', get(targetId));
          if (draft) drafts[targetId] = draft;
          undo = null;
          commit('元に戻しました');
        }
        break;
    }
  });
});
function saveDraft(e) {
  const f = e.target.form;
  if (!f) return;
  if (f.dataset.f === 'quick') quickDraft = Object.fromEntries(new FormData(f));
  if (f.dataset.f === 'memo') {
    const id = f.dataset.id,
      x = get(id),
      v = e.target.value;
    if (x && val(v) === (x.memo || '')) delete memoDrafts[id];
    else memoDrafts[id] = v;
  }
  if (f.dataset.f === 'log') {
    const id = f.dataset.id,
      d = Object.fromEntries(new FormData(f)),
      x = get(id);
    if (x && !val(d.note) && d.due === x.due) delete drafts[id];
    else drafts[id] = d;
    for (const other of document.querySelectorAll('form[data-f="log"][data-id="' + id + '"]')) {
      if (other === f) continue;
      if (other.elements.note) other.elements.note.value = d.note;
      if (other.elements.due) other.elements.due.value = d.due;
    }
  }
  if (f.querySelector('.hint')) f.querySelector('.hint').textContent = '';
}
document.addEventListener('input', saveDraft);
document.addEventListener('change', saveDraft);
document.addEventListener('submit', (e) => {
  e.preventDefault();
  return run(async () => {
    const f = e.target,
      type = f.dataset.f,
      values = Object.fromEntries(new FormData(f)),
      x = get(f.dataset.id);
    const err = (t) => {
      f.querySelector('.hint').textContent = t;
    };
    for (let k in values) values[k] = val(values[k]);
    if (type === 'period') {
      if (values.from && values.until && values.until < values.from)
        return err('終了日は開始日以降の日付を選んでください。');
      Object.assign(filters, values);
      inline = 0;
      dlg.close();
      render();
      return;
    }
    if (type === 'master' || type === 'meet') {
      const standalone = type === 'meet',
        key = standalone ? 'meet' : fields[setting],
        id = standalone ? 0 : changing,
        n = values.name;
      if (!n) return err('名称を入力してください。');
      if (masters[key].some((m) => m.id !== id && m.name.replace(/\s/g, '') === n.replace(/\s/g, '')))
        return err('同じ名前が登録されています。');
      let ab = values.abbr || short(n);
      if (key === 'who' && (Array.from(ab).length > 2 || /\s/.test(ab)))
        return err('アイコンは空白を除き1〜2文字で入力してください。');
      const v = { id: await saveItem('master', { id, kind: key, name: n, abbr: ab }) };
      if (key === 'meet' && !id) {
        quickDraft.meet = v.id;
        filters.meet = 0;
      }
      undo = null;
      render();
      if (standalone) {
        askDlg.close();
        const list = dlg.querySelector('form[data-f="save"] select[name="meet"]');
        if (dlg.open && list) list.outerHTML = select('meet', v.id, null, 'class="fill" required');
        else $('.quick input')?.focus();
      } else settings(setting);
      return;
    }
    if (type === 'memo') {
      if (values.memo === (x.memo || '')) return err('メモに変更はありません。');
      if (charLen(values.memo) > NOTE_MAX) return err('メモは10,000文字以内で入力してください。');
      const field = f.elements.memo;
      field.readOnly = true;
      let y;
      try {
        y = await saveCase('memo', x, { memo: values.memo });
      } finally {
        field.readOnly = false;
      }
      if (memoDrafts[x.id] !== undefined && val(memoDrafts[x.id]) === y.memo) delete memoDrafts[x.id];
      keepTablePosition(render);
      showDetail(x.id);
      const box = dlg.querySelector('.memoBox');
      box?.insertAdjacentHTML('afterend', '<p role="status" class="green">メモを保存しました</p>');
      return;
    }
    if (type === 'log') {
      if (!values.note && values.due === x.due)
        return err('進捗・対応を入力するか、次回確認日を変更してください。');
      if (charLen(values.note) > NOTE_MAX) return err('進捗・対応は10,000文字以内で入力してください。');
      await saveCase('log', x, values);
      delete drafts[x.id];
      inline = 0;
      if (dlg.open && opened === x.id) {
        keepTablePosition(render);
        showDetail(x.id);
        const node = dlg.querySelector('.timeline');
        node.insertAdjacentHTML('beforebegin', '<p role="status" class="green">記録しました</p>');
      } else commit(values.note ? '進捗・対応を記録しました' : '次回確認日を変更しました');
      return;
    }
    if (!values.title) return err('件名を入力してください。');
    if (!+values.meet) return err('「議会名を追加」から議会名を登録してください。');
    for (let k of fields) values[k] = +values[k] || 0;
    values.subs = new FormData(f).getAll('subs').map(Number);
    values.needed = !!f.elements.needed?.checked;
    if (values.subs.length && !values.dept) return err('メイン担当課を選択してください。');
    if (values.subs.includes(values.dept)) return err('メイン担当課をサブ担当課から外してください。');
    for (const [k, label] of [
      ['ask', '質問'],
      ['reply', '答弁'],
      ['memo', 'メモ'],
    ]) {
      if (charLen(values[k] || '') > NOTE_MAX) return err(label + 'は10,000文字以内で入力してください。');
    }
    const memoField = f.elements.memo;
    if (memoField) memoField.readOnly = true;
    let obj;
    try {
      obj = await saveCase('save', x, values);
    } finally {
      if (memoField) memoField.readOnly = false;
    }
    if (x && drafts[x.id] && drafts[x.id].due === x.due) drafts[x.id].due = obj.due;
    if (x) delete memoDrafts[x.id];
    if (!x) quickDraft = {};
    if (!obj.needed) filters.needed = false;
    tab = status(obj);
    if (!groups()[tab].includes(obj)) filters = { ...choices(), sort: filters.sort };
    if (x && opened === obj.id) {
      keepTablePosition(render);
      showDetail(obj.id, true);
    } else {
      commit(x ? '変更を保存しました' : '案件を登録しました');
      const target = document.querySelector('[data-case="' + obj.id + '"]');
      if (target) {
        target.scrollIntoView({ block: 'center' });
        target.classList.add('fresh');
      }
    }
  });
});
dlg.addEventListener('close', () => {
  opened = null;
  memoObserver?.disconnect();
  memoObserver = null;
});
run(boot);
