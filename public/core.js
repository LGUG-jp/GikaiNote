const $ = (s) => document.querySelector(s),
  $$ = (s) => Array.from(document.querySelectorAll(s));
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m],
  );
const add = (s, d) => new Date(Date.parse(s + 'T00:00:00Z') + d * 86400000).toISOString().slice(0, 10);
const day = (s, yr = false) =>
  s ? (yr ? s.slice(0, 4) + '年' : '') + Number(s.slice(5, 7)) + '月' + Number(s.slice(8, 10)) + '日' : '未設定';
const weekday = (s) => day(s, true) + '（' + '日月火水木金土'[new Date(s + 'T00:00:00Z').getUTCDay()] + '）';
const short = (s) => (s ? Number(s.slice(5, 7)) + '/' + Number(s.slice(8)) : '');
const idText = (id) => 'G-' + String(id).padStart(3, '0');
const compact = (s) =>
  String(s ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s/g, '');
const matches = (s, q) => compact(s).includes(compact(q));
const statuses = ['仮登録', '対応中', '保留', '終結'];
const topics = {
  book: 'sky',
  school: 'gold',
  ball: 'purple',
  road: 'gold',
  tree: 'mint',
  building: 'cyan',
  bus: 'sky',
  heart: 'rose',
  office: 'sky',
  file: 'grey',
};
const menus = [
  ['home', 'home', 'ホーム'],
  ['cases', 'folder', '案件一覧'],
  ['requests', 'inbox', '依頼・回答'],
  ['members', 'group', '議員・会派'],
  ['saved', 'mark', 'ブックマーク'],
  ['audit', 'review', '会期の点検'],
  ['handoff', 'swap', '引き継ぎ'],
];
const cats = [
  ['open', '未終結', 'sky'],
  ['late', '期限超過', 'rose'],
  ['today', '確認日が到来', 'gold'],
  ['waiting', '回答待ち', 'purple'],
];
const active = (c) => c.status !== '終結' && c.status !== '取消';
const taskOpen = (t) => !['確認済', '取消'].includes(t.state);
const needsReply = (t) => ['未引受', '引受済'].includes(t.state);
const pending = (c) => c.tasks.filter(needsReply);
function flagInfo(c) {
  const f = flags(c);
  if (!active(c)) return ['終結', 'mint'];
  if (f.includes('late')) return ['期限超過', 'rose'];
  if (f.includes('arrived')) return ['回答確認', 'sky'];
  if (f.includes('today')) return [c.nd === today ? '本日確認' : '要確認', 'gold'];
  if (f.includes('stale')) return ['進展なし', 'gold'];
  if (c.status === '仮登録') return ['仮登録', 'grey'];
  if (f.includes('draft')) return ['議員未確認', 'gold'];
  if (f.includes('unassigned')) return ['担当未定', 'gold'];
  if (f.includes('waiting')) return ['回答待ち', 'purple'];
  if (f.includes('soon')) return ['期限間近', 'gold'];
  return [c.status, c.status === '保留' ? 'grey' : 'mint'];
}
const btn = (a, t, k = '', cls = 'bare', v = '', ex = '') =>
  `<button type="button" class="${cls}" data-act="${a}" data-v="${esc(v)}" ${ex}>${k ? icon(k, 19) : ''}${esc(t)}</button>`;
const ib = (a, k, t, v = '', cls = '', size = 21, fill = false) =>
  `<button type="button" class="ic ${cls}" data-act="${a}" data-v="${esc(v)}" aria-label="${esc(t)}" title="${esc(t)}">${icon(k, size, fill)}</button>`;
const tag = (t, theme = 'sky') => `<span class="tag ${theme}">${esc(t)}</span>`;
const count = (n) => `<span class="count">${n}件</span>`;
const block = (label, body, k = '') =>
  `<section class="block"><div class="label">${k ? icon(k, 17) : ''}${esc(label)}</div><p>${esc(body)}</p></section>`;
const pair = (name, value) =>
  `<div class="fieldPair"><span class="sub">${esc(name)}</span><span>${esc(value)}</span></div>`;
const empty = (t, txt, ico = 'folder', actions = '') =>
  `<div class="empty"><div class="topic sky">${icon(ico, 28)}</div><h3>${esc(t)}</h3><p class="sub">${esc(txt)}</p>${actions}</div>`;
const options = (data, value) =>
  data
    .map((d) => {
      const [v, t] = Array.isArray(d) ? d : [d, d];
      return `<option value="${esc(v)}" ${String(value) === String(v) ? 'selected' : ''}>${esc(t)}</option>`;
    })
    .join('');
const seg = (a, opts, cur) =>
  `<div class="segment">${opts.map(([k, t]) => `<button type="button" data-act="${a}" data-v="${k}" aria-pressed="${k === cur}" class="${k === cur ? 'active' : ''}">${k === cur ? icon('done', 17) : ''}${esc(t)}</button>`).join('')}</div>`;
const navLogo = `<button class="wordmark" data-act="nav" data-v="home" aria-label="議会ノート ホーム">${logo}議会ノート</button>`;
const dlg = $('#dialog');
const field = (key, title, control, required = false) =>
  `<label class="field"><span>${esc(title)}${required ? '<span class="req">必須</span>' : ''}</span>${control}</label>`;
const inp = (key, title, value = '', required = false, type = 'text', hint = '') =>
  field(
    key,
    title,
    `<input class="input" name="${key}" type="${type}" value="${esc(value)}" placeholder="${esc(hint)}" ${required ? 'required' : ''} ${type === 'date' ? 'min="2000-01-01" max="2099-12-31"' : 'maxlength="160"'}>`,
    required,
  );
const dateIn = (key, title, value = '', required = true) => inp(key, title, value, required, 'date');
const area = (key, title, value = '', required = false, placeholder = '', rows = 3) =>
  field(
    key,
    title,
    `<textarea name="${key}" rows="${rows}" maxlength="1600" placeholder="${esc(placeholder)}" ${required ? 'required' : ''}>${esc(value)}</textarea>`,
    required,
  );
const select = (key, title, items, v = '', r = false) =>
  field(key, title, `<select name="${key}" ${r ? 'required' : ''}>${options(items, v)}</select>`, r);
const check = (key, label, val = false) =>
  `<label class="check"><input type="checkbox" name="${key}" ${val ? 'checked' : ''}>${esc(label)}</label>`;
const duo = (a, b) => `<div class="fields">${a}${b}</div>`;
const fold = (t, v) => `<details><summary>${esc(t)}</summary><div class="stack">${v}</div></details>`;
const wrapPart = (id, s) => `<div class="stack" id="${id}">${s}</div>`;
const numbered = (arr) => arr.map((v, i) => [i, v]);
const formEl = (n) => dlg.querySelector('[name="' + n + '"]');
const sub = (s) => `<p class="sub">${esc(s)}</p>`;
const tip = (s) => `<div class="msg">${esc(s)}</div>`;
function toast(txt, duration = 3500) {
  clearTimeout(timer);
  $('#toast').textContent = txt;
  $('#toast').hidden = false;
  timer = setTimeout(() => ($('#toast').hidden = true), duration);
}
function hidePopup() {
  $('#popup').hidden = true;
}
function pop(el, content) {
  const p = $('#popup');
  p.hidden = false;
  p.innerHTML = content;
  const r = el.getBoundingClientRect();
  p.style.top = Math.max(8, Math.min(r.bottom + 6, innerHeight - p.offsetHeight - 12)) + 'px';
  p.style.left = Math.max(8, Math.min(r.right - p.offsetWidth, innerWidth - p.offsetWidth - 10)) + 'px';
  p.querySelector('button')?.focus({ preventScroll: true });
}
function modal(title, content, submit = '', handler = null, extra = '', cancel = 'キャンセル') {
  hidePopup();
  $('#toast').hidden = true;
  requestKey = token();
  formAction = handler;
  if (!dlg.open) lastFocus = document.activeElement;
  dlg.innerHTML = `<form><div class="dialogtop"><h2 id="dialogTitle">${esc(title)}</h2>${ib('close', 'x', '閉じる')}</div><div class="dialogbody">${content}</div>
 ${submit || extra ? `<div class="dialogfoot"><div id="err" role="alert"></div>${extra}${cancel ? btn('close', cancel, '', 'bare') : ''}${submit ? `<button class="btn" type="submit">${esc(submit)}</button>` : ''}</div>` : ''}</form>`;
  dlg.setAttribute('aria-labelledby', 'dialogTitle');
  if (!dlg.open) dlg.showModal();
  else dlg.querySelector('.dialogbody').scrollTop = 0;
  if (innerWidth > 760) dlg.querySelector('[autofocus]')?.focus();
}
function err(msg) {
  $('#err').textContent = msg;
  return false;
}
function closeModal() {
  if (dlg.open) dlg.close();
}
function showPart(id, on) {
  const el = $('#' + id);
  if (!el) return;
  el.hidden = !on;
  el.querySelectorAll('input,textarea,select').forEach((e) => (e.disabled = !on));
}

let who,
  meta = {},
  ui = {},
  board = {},
  today,
  csrf = '',
  seq = 0,
  idle,
  idleGen = 0,
  timer,
  formAction,
  lastFocus,
  busy = false,
  requestKey = '',
  historySeq = 0;
const manager = () => who.role === '管理職',
  planner = () => who.role === '取りまとめ',
  admin = () => who.role === '管理者';
const mine = (c) => c.did === who.did && !planner() && !admin();
const viewTasks = (c) => (planner() ? [] : c.tasks.map((t, i) => ({ i, ...t })));
const findCase = (id) => [...board.items, ...(board.transfers || []), board.selected].find((c) => c?.id === +id);
const current = () => findCase(ui.selected);
const memberName = (e) => (e.m ? e.member + ' 議員' : '発言者を確認中');
const label = (list, id) => list.find((x) => x.id === +id)?.name || '';
const department = (id) => label(meta.departments, id);
const meetInfo = (id) => meta.meetings.find((m) => m.id === +id);
const meetingName = (id, fullDate = false) => {
  const m = meetInfo(id);
  return label(meta.terms, m.term) + '　' + m.name + '（' + (fullDate ? day(m.held, true) : short(m.held)) + '）';
};
// 同一開催日の発言は登録順を保ち、時刻による前後関係を推測しない。
function recentStatements(c) {
  return c.events
    .map((event) => ({ event, held: meetInfo(event.meet).held }))
    .sort((a, b) => b.held.localeCompare(a.held));
}
const pairs = (list) => list.map((x) => [x.id, x.name]);
const officerList = () => meta.users.map((x) => [x.id, x.name + '　(' + x.login + ')']);
const meetingOptions = () => meta.meetings.map((m) => [m.id, meetingName(m.id)]);
const fiscal = (d) => Number(d.slice(0, 4)) - (Number(d.slice(5, 7)) < 4 ? 1 : 0);
const ref = (c) => ({ id: c.id, version: c.version });
const nextAt = (c) =>
  active(c) ? [c.nd, ...deadlines(c).map((x) => x.date)].filter(Boolean).sort()[0] : c.closed;
function deadlines(c) {
  const a = [];
  if (!active(c)) return a;
  if (c.limit) a.push({ date: c.limit, what: c.dept + 'の最終期限' });
  for (const t of pending(c)) a.push({ date: t.due, what: t.dept + 'の回答待ち', task: t });
  for (const e of c.events) {
    for (const p of e.promises) if (p.due && !p.fulfilled) a.push({ date: p.due, what: p.type + 'の期限' });
    if (e.explain === '要説明' && e.exDate) a.push({ date: e.exDate, what: memberName(e) + 'に説明' });
  }
  return a.sort((x, y) => x.date.localeCompare(y.date));
}
function flags(c) {
  const d = deadlines(c),
    f = [];
  if (!active(c)) return f;
  if (d.some((x) => x.date < today)) f.push('late');
  if (c.nd && c.nd <= today) f.push('today');
  if (d.some((x) => x.date >= today && x.date <= add(today, 7))) f.push('soon');
  if (pending(c).length) f.push('waiting');
  if (c.tasks.some((t) => ['回答済', '差戻し'].includes(t.state))) f.push('arrived');
  if (add(c.last, 30) <= today && (c.status !== '保留' || c.nd <= today)) f.push('stale');
  if (c.status === '仮登録' || c.events.some((e) => !e.m)) f.push('draft');
  if ((mine(c) && !c.uid) || c.unassigned) f.push('unassigned');
  return f;
}
const token = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
function showError(e) {
  if (e.status === 401 || e.status === 419) {
    gate(e.message);
    return;
  }
  if (dlg.open && $('#err')) {
    err(e.message);
    if (e.status === 409)
      $('#err').insertAdjacentHTML('beforeend', btn('reload', '最新の状態を取得', 'rewind', 'bare'));
  } else toast(e.message);
}
async function api(op, args = {}) {
  const initial = csrf;
  const response = await fetch('api.php', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'X-Gikai': '1', 'X-CSRF': csrf },
    body: JSON.stringify({ ...args, op }),
  });
  const d = await response
    .json()
    .catch(() => ({ error: 'サーバーの応答を確認できません。IIS・PHP の設定をご確認ください。' }));
  if (d.csrf && initial === csrf) csrf = d.csrf;
  if (!response.ok || d.error) {
    const e = new Error(d.error || '保存できませんでした。');
    e.status = response.status;
    throw e;
  }
  if (op === 'logout') {
    ++idleGen;
    clearTimeout(idle);
  }
  else if (op !== 'session') scheduleIdle(1800000);
  return d;
}
function scheduleIdle(ms = 1800000) {
  const gen = ++idleGen;
  clearTimeout(idle);
  idle = setTimeout(async () => {
    try {
      const d = await api('session');
      if (gen !== idleGen) return;
      if (d.signedIn && d.remaining > 0) {
        scheduleIdle(Math.max(1000, d.remaining * 1000));
        return;
      }
      gate('一定時間操作がなかったためログアウトしました。');
    } catch (e) {
      if (gen !== idleGen) return;
      if (e && (e.status === 401 || e.status === 419)) {
        gate(e.message || '一定時間操作がなかったためログアウトしました。');
        return;
      }
      scheduleIdle(60000);
    }
  }, ms);
}
function gate(msg = '', change = false) {
  ++seq;
  ++idleGen;
  clearTimeout(idle);
  titleObserver.disconnect();
  closeModal();
  document.body.className = 'locked';
  for (const id of ['#main', '#sidebar', '#header', '#dialog', '#paper', '#popup', '#toast'])
    $(id).replaceChildren();
  $('#toast').hidden = true;
  hidePopup();
  board = {};
  meta = {};
  ui = {};
  who = null;
  formAction = null;
  lastFocus = null;
  $('#gate').innerHTML = `<section class="signin"><div class="gatehead">${logo}議会ノート</div>
 <div class="city">${town}</div><h1>${change ? 'パスワードの設定' : 'ログイン'}</h1>
 <p class="sub">${change ? 'ログインに使った初回パスワードをもう一度入力し、新しいパスワードを設定します。' : '議会後の懸案事項を記録し、次の対応を確認できます。'}</p>
 <form id="auth" class="stack">${change ? passFields(true) : field('login', 'ログインID', '<input class="input" name="login" autocomplete="username" required maxlength="48">') + passwordInput('password', 'パスワード')}
 <div id="failure" role="alert" class="danger">${esc(msg)}</div><button class="btn" type="submit">${change ? '変更してはじめる' : 'ログイン'}${icon('right')}</button>
 ${change ? btn('logout', 'ログイン画面に戻る') : ''}</form></section>`;
  $('#auth').onsubmit = async (ev) => {
    ev.preventDefault();
    const form = ev.currentTarget,
      submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    try {
      if (!csrf) await api('session');
      const o = Object.fromEntries(new FormData(form));
      if (change && o.password !== o.confirm) throw new Error('新しいパスワードが一致しません。');
      const d = await api(change ? 'password' : 'login', o);
      if (d.user.mustChange) gate('', true);
      else await boot();
    } catch (e) {
      $('#failure').textContent = e.message;
      submit.disabled = false;
    }
  };
}
function passwordInput(name, title, newPw = false) {
  return field(
    name,
    title,
    `<input class="input" name="${name}" type="password" required autocomplete="${newPw ? 'new-password' : 'current-password'}" ${newPw ? 'minlength="12"' : ''} maxlength="72">`,
  );
}
function passFields(firstLogin = false) {
  return (
    passwordInput('current', firstLogin ? '初回パスワード' : '現在のパスワード') +
    passwordInput('password', '新しいパスワード（12文字以上・72バイト以内）', true) +
    passwordInput('confirm', '新しいパスワードを再入力', true)
  );
}
async function boot() {
  meta = await api('boot');
  who = meta.user;
  today = meta.today;
  if (who.mustChange) return gate('', true);
  ui = {
    page: admin() ? 'manage' : 'home',
    scope: 'dept',
    selected: null,
    tab: 'info',
    cat: 'focus',
    inside: false,
    filters: {},
    q: '',
    member: meta.members.find((m) => m.id)?.id || 0,
    req: 'in',
    session: meta.terms[0]?.id || 0,
    inspect: false,
    owner: '',
    groupView: 'member',
    sort: 'near',
    offset: 0,
    section: 'start',
  };
  await loadView();
  if (!who) return;
  document.body.classList.remove('locked');
  $('#gate').replaceChildren();
}
async function loadView(opts = {}) {
  const ticket = opts.ticket ?? ++seq;
  if (admin()) {
    const data = await api('admin');
    if (ticket !== seq) return;
    Object.assign(meta, data);
    managePage();
    return;
  }
  const params = { ...ui };
  // 検索結果が確定するまで、表示中の案件と操作対象を一致させておく。
  const searching = opts.search !== undefined;
  if (searching) {
    if (ui.page !== 'cases') Object.assign(params, { page: 'cases', filters: {}, cat: 'all' });
    Object.assign(params, { q: opts.search, inside: false, keep: false, offset: 0, tab: 'info' });
  }
  if (!opts.keep && !opts.jump) params.selected = null;
  const data = await api('view', params);
  if (ticket !== seq) return;
  if (data.catalog !== meta.catalog) {
    const fresh = await api('boot');
    if (ticket !== seq) return;
    meta = fresh;
  }
  if (searching) ui = params;
  if (!ui.session && meta.terms[0]) {
    ui.session = meta.terms[0].id;
    // 会期がないままログインした職員が、最初の会期を点検する場合は対象課も取り直す。
    if (ui.page === 'audit' && !ui.inspect) return loadView(opts);
  }
  today = data.today;
  board = data;
  ui.offset = data.offset;
  if (opts.jump && ui.selected && !findCase(ui.selected)) {
    ui.selected = null;
    ui.inside = false;
    toast('案件の表示権限を確認してください。');
  }
  ui.keep = !!(opts.keep && board.selected);
  if (!findCase(ui.selected) && ['home', 'cases', 'saved'].includes(ui.page)) {
    ui.selected = board.items[0]?.id;
    ui.tab = 'info';
    ui.inside = false;
  }
  render(searching);
  if (ui.tab === 'logs') loadLogs().catch(showError);
  if (opts.scroll && $('.listbody')) $('.listbody').scrollTop = opts.scroll;
  if (opts.jump) $('.caserow.selected')?.scrollIntoView({ block: 'nearest' });
}
function navigate(page, opts = {}) {
  hidePopup();
  closeModal();
  document.body.classList.remove('drawer');
  $('#header').classList.remove('searching');
  Object.assign(
    ui,
    {
      page,
      tab: 'info',
      selected: null,
      keep: false,
      inside: false,
      cat: page === 'home' ? 'focus' : 'all',
      filters: {},
      q: '',
      expanded: false,
      offset: 0,
      req: 'in',
    },
    opts,
  );
  return loadView({ jump: !!opts.selected });
}
function jump(id, tab = 'info') {
  return navigate('cases', { selected: +id, inside: true, tab });
}
function requery() {
  ui.offset = 0;
  ui.selected = null;
  ui.inside = false;
  ui.tab = 'info';
  return loadView();
}
async function save(op, data, msg, opts = {}) {
  const pos = $('.listbody')?.scrollTop;
  const r = await api(op, { ...data, token: dlg.open ? requestKey : token() });
  closeModal();
  if (opts.jump) {
    await jump(r.id, opts.tab || 'info');
  } else {
    if (opts.tab) ui.tab = opts.tab;
    await loadView({ keep: !opts.reset, scroll: pos });
  }
  toast(msg);
  return r;
}
function pager() {
  if (board.total <= 40) return '';
  return `<div class="paging">${ib('prev', 'back', '前の40件').replace('<button', board.offset ? '<button' : '<button disabled')}<span>${board.offset + 1}–${board.offset + board.items.length} / ${board.total} 件</span>${ib('nextPage', 'right', '次の40件').replace('<button', board.offset + 40 < board.total ? '<button' : '<button disabled')}</div>`;
}
dlg.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (busy || !formAction) return;
  const form = ev.target;
  const action = formAction;
  const o = Object.fromEntries(
    Array.from(new FormData(form), ([k, v]) => [
      k,
      ['current', 'confirm', 'password'].includes(k) ? String(v) : String(v).trim(),
    ]),
  );
  for (const el of form.querySelectorAll('[required]'))
    if (!el.disabled && !String(el.value).trim()) {
      err('必須項目を入力してください。');
      el.closest('details')?.setAttribute('open', '');
      el.focus();
      return;
    }
  busy = true;
  const submit = form.querySelector('[type="submit"]');
  if (submit) submit.disabled = true;
  try {
    await action(o);
  } catch (e) {
    showError(e);
  } finally {
    busy = false;
    if (submit) submit.disabled = false;
  }
});
dlg.addEventListener('cancel', (e) => {
  if (busy) e.preventDefault();
});
dlg.addEventListener('invalid', (e) => e.target.closest('details')?.setAttribute('open', ''), true);
dlg.addEventListener('close', () => {
  if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
  if (!dlg.open) {
    dlg.replaceChildren();
    formAction = null;
    lastFocus = null;
  }
});
