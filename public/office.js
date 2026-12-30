const sections = [
  ['start', 'home', '初期設定'],
  ['org', 'office', '所属課・利用者'],
  ['sessions', 'calendar', '会期・会議'],
  ['directory', 'group', '議員・会派'],
  ['logs', 'history', '監査ログ'],
];
const setupButton = (type, text, rec = null, primary = false) =>
  btn('setup', text, rec ? 'edit' : 'plus', rec ? 'bare' : primary ? 'btn' : 'soft', type + '|' + (rec?.id || 0));
function managePage() {
  const s = ui.section;
  $('#header').innerHTML =
    `<div class="brand">${ib('menu', 'menu', 'メニューを切り替え')}${navLogo}</div>${tag('システム管理', 'purple')}
 <div class="tools"><button class="account" data-act="profile" aria-label="アカウントとログアウト"><span class="avatar">${esc(who.name[0])}</span><span class="identity"><b>${esc(who.name)}</b><small>管理者</small></span>${icon('down', 18)}</button></div>`;
  $('#sidebar').innerHTML =
    `<div class="mobilebrand">${navLogo}${ib('menu', 'x', '閉じる')}</div>
 ${sections.map(([key, k, t]) => `<button class="nav ${s === key ? 'active' : ''}" title="${t}" data-act="section" data-v="${key}" ${s === key ? 'aria-current="page"' : ''}>${icon(k, 19)}<span>${t}</span></button>`).join('')}
 <div class="asidebottom">${town}${btn('profile', 'アカウント', 'setting', 'demo').replace('アカウント', '<span>アカウント</span>')}</div>`;
  const d = meta.departments,
    users = meta.users,
    mem = meta.members.filter((m) => m.id);
  function start() {
    const list = [
      ['department', '所属課', '職員が所属する課を登録します。', d.length, 'office', '課を追加'],
      [
        'user',
        '管理職のアカウント',
        '課ごとに、担当変更や終結を行う管理職を登録します。',
        users.filter((u) => u.role === '管理職' && u.active).length,
        'person',
        '利用者を追加',
      ],
      [
        'term',
        '会期と対象課',
        '点検する課と登録確認の期限を決めます。',
        meta.terms.length,
        'review',
        '会期を追加',
      ],
      [
        'meeting',
        '会議',
        '一般質問や委員会を開催日ごとに登録します。',
        meta.meetings.length,
        'calendar',
        '会議を追加',
      ],
      ['member', '議員名簿', '会派を指定する場合は、先に会派を追加します。', mem.length, 'group', '議員を追加'],
    ];
    const total = list.filter((r) => r[3]).length;
    const next = list.findIndex((r) => !r[3]);
    const missing = d.filter((x) => !x.hasManager).length;
    const title = next < 0 ? '職員用のIDで案件を登録できます' : (total ? '次は' : 'まずは') + '「' + list[next][5] + '」';
    const hint = next < 0
      ? '管理者は案件を閲覧・登録できません。ログアウトして職員用のIDで入り直します。'
      : '管理者はここで台帳を準備します。案件の登録には職員用のIDを使います。';
    return `<div class="setupintro"><div><span class="sub">運用の準備　${total} / ${list.length}</span>
      <h2>${title}</h2>${sub(hint)}</div>${next < 0 ? btn('logout', 'ログアウト', 'back', 'btn') : town}</div>
      ${missing && missing < d.length ? `<div class="msg between wrap">管理職が不在の課が${missing}課あります。${btn('section', '所属課を確認', 'office', 'bare', 'org')}</div>` : ''}
      ${list.map(([key, t, desc, n, k, label], i) => `<div class="setuprow" ${i === next ? 'aria-current="step"' : ''}>
        <span class="topic ${n ? 'mint' : 'sky'}">${icon(n ? 'check' : k, 24)}</span>
        <div class="grow"><b>${i + 1}.　${t}</b> ${n ? tag(n + '件', 'mint') : ''}${sub(desc)}</div>
        <div class="row wrap">${key === 'member' ? setupButton('party', '会派を追加') : ''}${setupButton(key, label, null, i === next)}</div>
      </div>`).join('')}
      ${next < 0 ? '' : `<div class="row setup-exit">${btn('logout', 'ログアウト', 'back', 'outline')}</div>`}`;
  }
  function org() {
    const missingReceivers = d.filter((x) => !x.canReceive).length;
    const missingManagers = d.filter((x) => !x.hasManager).length;
    return `${missingReceivers || missingManagers
      ? tip('設定不足：受け手未登録 ' + missingReceivers + '課、管理職不在 ' + missingManagers + '課。下の所属課一覧で確認してください。')
      : ''}
 <div class="between wrap"><h2>利用者 ${count(users.length)}</h2>${setupButton('user', '利用者を追加')}</div>
 ${table(
   ['ID', '氏名', '所属', '権限', '状況', ''],
   users.map((x) => [
     esc(x.login),
     esc(x.name),
     esc(department(x.dept) || '―'),
     tag(x.role),
     x.active ? (x.must_change ? tag('初回変更待ち', 'gold') : tag('有効', 'mint')) : tag('停止', 'grey'),
     x.id === who.id ? '本人' : setupButton('user', '編集', x),
   ]),
 )}
 <div class="dividerH"></div><div class="between"><h2>所属課 ${count(d.length)}</h2>${setupButton('department', '課を追加')}</div>
 ${sub('有効な担当者・管理職がいない課には依頼できません。管理職が不在の課では登録確認や終結、所管替えを処理できません。')}
 ${table(['課名', '依頼を受ける職員', '管理職'], d.map((x) => [
     esc(x.name),
     x.canReceive ? tag('登録あり', 'mint') : tag('受け手未登録', 'rose'),
     x.hasManager ? tag('登録あり', 'mint') : tag('管理職不在', 'gold'),
   ]))}`;
  }
  function sessions() {
    return `<div class="between wrap"><h2>会期 ${count(meta.terms.length)}</h2>${setupButton('term', '会期を追加')}</div>
 ${table(
   ['会期名', '登録確認の期限', '対象課', ''],
   meta.terms.map((x) => [
     esc(x.name),
     day(x.due, true),
     esc(
       meta.targets
         .filter((t) => t.term === x.id)
         .map((t) => department(t.dept))
         .join('、'),
     ),
     setupButton('term', '編集', x),
   ]),
 )}
 <div class="dividerH"></div><div class="between wrap"><h2>会議 ${count(meta.meetings.length)}</h2>${setupButton('meeting', '会議を追加')}</div>
 ${table(
   ['開催日', '会議名', '会期'],
   meta.meetings.map((x) => [day(x.held, true), esc(x.name), esc(label(meta.terms, x.term))]),
 )}
 <div class="dividerH"></div><div class="between wrap"><b>質問取り前の点検基準日　${day(meta.settings.cutoff, true)}</b>${setupButton('cutoff', '基準日を変更', meta.settings)}</div>`;
  }
  function directoryPage() {
    return `<div class="between wrap"><h2>議員 ${count(mem.length)}</h2>${setupButton('member', '議員を追加')}</div>
 ${table(
   ['氏名', '現在の会派', ''],
   mem.map((m) => [esc(m.name), esc(label(meta.parties, m.party)), setupButton('member', '編集', m)]),
 )}
 <div class="dividerH"></div><div class="between wrap"><h2>会派</h2>${setupButton('party', '会派を追加')}</div><div class="row wrap">${meta.parties.map((x) => tag(x.name)).join('')}</div>`;
  }
  function auditList() {
    return (
      sub('直近100件を表示します。対象は操作に対応する番号です。') +
      table(
        ['日時', '利用者ID', '操作', '対象', '結果'],
        meta.audit.map((r) => [
          esc(r.at),
          esc(r.login || '―'),
          esc(actionNames[r.action] || r.action),
          esc(r.target),
          tag(r.ok ? '成功' : '失敗', r.ok ? 'mint' : 'rose'),
        ]),
      )
    );
  }
  $('#main').innerHTML =
    heading(sections.find((a) => a[0] === s)[2], btn('reload', '更新', 'rewind', 'outline'), true) +
    `<section class="panel controlpanel"><div class="scroll pagebody">${{ start, org, sessions, directory: directoryPage, logs: auditList }[s]()}</div></section>`;
}
const actionNames = {
  login: 'ログイン',
  logout: 'ログアウト',
  password: 'パスワード変更',
  boot: '初期表示',
  view: '一覧表示',
  detail: '詳細',
  history: '履歴',
  print: '印刷用資料',
  user: '利用者設定',
  member: '議員',
  party: '会派',
  term: '会期',
  department: '所属課',
  meeting: '会議',
  create: '仮登録',
  speech: '発言',
  update: '進捗',
  review: '点検',
  termCheck: '登録状況',
  request: '依頼',
  task: '依頼処理',
  admin: '管理画面',
  finish: '終結',
  reopen: '再開',
  cancel: '取消',
  offer: '所管依頼',
  accept: '所管引受',
  decline: '所管辞退',
  assign: '担当変更',
  handoff: '引き継ぎ',
  star: 'ブックマーク',
  rename: '基本情報',
  cutoff: '基準日',
};
function setup(v) {
  const [op, id] = v.split('|');
  const obj = { user: meta.users, member: meta.members, term: meta.terms, cutoff: [meta.settings] }[op]?.find(
    (r) => r.id !== 0 && r.id === +id,
  );
  const name = (title, example = '') => inp('name', title, obj?.name, true, 'text', example);
  const pickDepts = (ids = [], disable = false) =>
    `<div class="stack"><b>対象課</b>${meta.departments.map((d) => `<label class="check"><input type="checkbox" class="depts" value="${d.id}" ${ids.includes(d.id) ? 'checked ' + (disable ? 'disabled' : '') : ''}>${esc(d.name)}</label>`).join('')}</div>`;
  let body = '';
  if ((op === 'user' || op === 'term') && !meta.departments.length)
    return modal('先に所属課を登録してください', setupButton('department', '課を追加'));
  if (op === 'meeting' && !meta.terms.length)
    return modal('先に会期を登録してください', setupButton('term', '会期を追加'));
  switch (op) {
    case 'user':
      body =
        (obj
          ? block('ログインID', obj.login)
          : inp('login', 'ログインID（半角英数字など）', '', true, 'text', '例　staff01')) +
        name('職員の氏名') +
        select(
          'role',
          '権限',
          ['担当者', '管理職', '取りまとめ', '管理者'],
          obj?.role || (ui.section === 'start' ? '管理職' : '担当者'),
        ) +
        wrapPart('officeBox', select('dept', '所属課', pairs(meta.departments), obj?.dept, true)) +
        wrapPart('scopeBox', pickDepts(obj ? JSON.parse(obj.scope) : [])) +
        (obj
          ? check('active', '利用を許可する', obj.active) + check('reset', '初回パスワードを再発行する') +
            '<div id="readinessWarning" class="msg" role="status" hidden></div>'
          : tip('保存後に初回パスワードを一度だけ表示します。'));
      break;
    case 'department':
      body = name('課の名称', '例　生涯学習課');
      break;
    case 'party':
      body = name('会派名');
      break;
    case 'member':
      body =
        name('議員の氏名') +
        select('party', '現在の会派', pairs(meta.parties), obj?.party ?? 0) +
        tip('過去の発言時の氏名・会派はそのまま残ります。');
      break;
    case 'term':
      body =
        (obj ? block('会期名', obj.name) : name('会期名', '例　令和8年12月定例会')) +
        dateIn('due', '登録確認の期限', obj?.due || add(today, 7)) +
        pickDepts(
          obj
            ? meta.targets.filter((t) => t.term === obj.id).map((t) => t.dept)
            : meta.departments.map((d) => d.id),
          !!obj,
        );
      break;
    case 'meeting':
      body =
        select('term', '会期', pairs(meta.terms), null, true) +
        name('会議名・種別', '例　一般質問、文教委員会') +
        dateIn('held', '開催日', today);
      break;
    case 'cutoff':
      body = dateIn('cutoff', '質問取り前の点検基準日', obj.cutoff);
      break;
  }
  modal(actionNames[op] + (obj ? 'を変更' : 'を追加'), body, '保存する', async (o) => {
    const depts = $$('.depts:checked').map((el) => +el.value);
    const r = await api(op, {
      ...o,
      ...(obj ? { ...ref(obj), login: obj.login, name: o.name || obj.name } : {}),
      depts,
      token: requestKey,
    });
    if (r.password) {
      modal(
        '初回パスワード',
        tip('この画面を閉じる前に控え、ご本人に安全な方法でお渡しください。') +
          (r.warning ? tip(r.warning) : '') +
          block('ログインID', o.login || obj.login) +
          `<div class="pw">${esc(r.password)}</div>`,
        '控えました',
        () => closeModal(),
        '',
        '',
      );
    } else {
      closeModal();
      if (r.warning) toast(r.warning, 12000);
      else toast('設定を保存しました');
    }
    await loadView();
  });
  if (op === 'user') {
    function update() {
      const role = formEl('role').value;
      showPart('officeBox', ['担当者', '管理職'].includes(role));
      showPart('scopeBox', role === '取りまとめ');
      if (obj) {
        const stays = formEl('active').checked && ['担当者', '管理職'].includes(role) &&
          +formEl('dept').value === obj.dept;
        const peers = meta.users.filter((u) => u.id !== obj.id && u.dept === obj.dept && u.active);
        const messages = [];
        if (obj.active && obj.role === '管理職' && !(stays && role === '管理職') &&
            !peers.some((u) => u.role === '管理職')) {
          messages.push(department(obj.dept) + 'の最後の管理職です。未処理案件の終結、会期の登録確認、所管替えに後任の管理職が必要です。先に後任を登録することをお勧めします。');
        }
        if (obj.active && ['担当者', '管理職'].includes(obj.role) && !stays &&
            !peers.some((u) => ['担当者', '管理職'].includes(u.role))) {
          messages.push(department(obj.dept) + 'には依頼を受ける職員がいなくなります。利用者を登録してください。');
        }
        const warning = $('#readinessWarning');
        warning.hidden = !messages.length;
        warning.textContent = messages.join(' ');
      }
    }
    dlg.querySelector('form').onchange = update;
    update();
  }
}
