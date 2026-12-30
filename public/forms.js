function addForm(source = null, index = 0) {
  if (!meta.meetings.length)
    return modal(
      '会議を登録してください',
      tip('管理者が「会期・会議」から会議を登録すると、案件の登録を始められます。'),
    );
  const meet =
    ui.page === 'audit' && !ui.inspect ? meta.meetings.find((s) => s.term === ui.session) : meta.meetings[0];
  if (!meet) return modal('この会期に会議がありません', tip('管理者に会議の追加を依頼してください。'));
  const e = source?.events[index];
  modal(
    e ? '同じ発言から別の案件を登録' : '案件を登録',
    (e
      ? tip(meetingName(e.meet) + '　' + memberName(e) + '\n' + e.q) +
        sub('発言と答弁を関連付けます。約束・説明は新しい案件で個別に記録します。')
      : sub('会議と件名で仮登録できます。発言・答弁は保存後に記録します。') +
        select('meet', '会議', meetingOptions(), meet.id, true) +
        select('m', '発言した議員', speakerOptions(), 0)) +
      inp('title', '件名', '', true, 'text', '例　市立図書館の開館時間延長') +
      '<div class="suggest" id="suggestions" aria-live="polite"></div>' +
      fold(
        '担当・次回確認を変更',
        select('uid', '担当者', officerList(), who.id, true) +
          inp('next', '次の対応', '答弁と担当を確認', true) +
          dateIn('nd', '次回確認日', add(today, 3)),
      ) +
      '<div id="addInfo" class="msg" aria-live="polite"></div>',
    '仮登録する',
    (o) =>
      save(
        'create',
        { ...o, ...(e ? { sourceId: source.id, sourceVersion: source.version, index } : {}) },
        '案件を仮登録しました',
        { jump: true },
      ),
  );
  let timeout;
  const form = dlg.querySelector('form');
  const update = () => {
    const info =
      who.dept +
      '　' +
      formEl('uid').selectedOptions[0].textContent +
      ' が担当　／　次回確認 ' +
      day(formEl('nd').value, true);
    if ($('#addInfo').textContent !== info) $('#addInfo').textContent = info;
    if (e) return;
    clearTimeout(timeout);
    const m = +formEl('m').value,
      title = formEl('title').value;
    $('#suggestions').replaceChildren();
    if (!m && title.length < 2) return;
    timeout = setTimeout(async () => {
      if (!form.isConnected) return;
      try {
        const { results } = await api('suggest', { m, title });
        if (!form.isConnected || formEl('title').value !== title || +formEl('m').value !== m) return;
        $('#suggestions').innerHTML = results.length
          ? '同じ論点なら、既存の案件に発言を追加できます。' +
            results
              .slice(0, 3)
              .map((c) => btn('appendFromAdd', c.title, 'plus', 'linkbtn', c.id))
              .join('')
          : '';
      } catch (err) {
        showError(err);
      }
    }, 250);
  };
  form.oninput = update;
  update();
}
function speakerOptions() {
  return [[0, '未確認（後で選択可）'], ...pairs(meta.members.filter((m) => m.id))];
}
function promiseRow(p = {}) {
  return `<div class="promise stack entry"><div class="between"><b>答弁で約束したこと</b>${ib('removePromise', 'x', 'この約束を削除')}</div>
 ${duo(select('commitType', '内容', ['検討', '調査', '実施', '報告', 'その他'], p.type), dateIn('commitDue', '約束した期日', p.due || '', false))}
 ${inp('detail', '具体的な内容', p.detail)}${check('fulfilled', '対応を履行した', p.fulfilled)}
 <div class="evidence stack">${dateIn('doneOn', '履行日', p.doneOn || today)}${area('proof', '履行内容・根拠', p.proof, true, '実施内容と確認できる資料など', 2)}</div></div>`;
}
function syncSpeech() {
  const state = formEl('explain').value;
  showPart('whyBox', state === '不要');
  showPart('exDateBox', ['説明済', '要説明'].includes(state));
  showPart('exNoteBox', state === '説明済');
  $$('.promise').forEach((row) => {
    const on = row.querySelector('[name=fulfilled]').checked;
    row.querySelector('.evidence').hidden = !on;
    row.querySelectorAll('.evidence textarea,.evidence input').forEach((x) => (x.disabled = !on));
  });
}
function voiceForm(c, i, init = null) {
  if (!mine(c) || !active(c)) return;
  const e = init || c.events[i] || { m: 0, meet: meta.meetings[0].id };
  const party = e.party ?? meta.members.find((m) => m.id === e.m)?.party;
  modal(
    i < 0 ? '発言を追加' : '発言・答弁と説明を記録',
    sub(c.title) +
      select('meet', '会議', meetingOptions(), e.meet, true) +
      duo(
        select('m', '議員', speakerOptions(), e.m),
        select('party', '発言時の会派', pairs(meta.parties), party),
      ) +
      select('kind', '発言の種類', ['質問', '要望', '指摘'], e.kind) +
      area('q', '発言の要旨（共有）', e.q, true, '質問・要望・指摘の内容', 2) +
      area('a', '実際の答弁の要旨（共有）', e.a, false, '答弁がなかった場合は空欄', 2) +
      inp('speaker', '答弁者', e.speaker) +
      `<div class="stack" id="promises">${(e.promises || []).map(promiseRow).join('')}</div>${btn('addPromise', '約束を追加', 'plus', 'outline')}` +
      sub('「検討」「調査」「実施」などを約束したときは、1件ずつ登録します。') +
      select('explain', '議員への説明', ['未確認', '要説明', '説明済', '不要'], e.explain) +
      wrapPart('whyBox', inp('why', '説明が不要な理由', e.why, true)) +
      wrapPart('exDateBox', dateIn('exDate', '説明日・予定日', e.exDate || today)) +
      wrapPart(
        'exNoteBox',
        inp('recipient', '説明の相手', e.recipient || (e.m ? memberName(e) : ''), true) +
          area('exNote', '説明した内容', e.exNote, true, '説明の要旨', 2),
      ) +
      fold(
        '原資料と会議録の照合',
        inp('source', '資料名・保存先・ページ（主担当課限定）', e.source) +
          area('draftText', '答弁書案', e.draftText, false, '', 2) +
          area('minutes', '会議録の原文', e.minutes, false, '', 3) +
          check('verified', '確定会議録と照合済み', e.verified),
      ) +
      (i >= 0 && e.q
        ? inp('whyEdit', '変更理由', '', false, '発言や答弁の訂正、約束の変更時は必須') +
          sub('発言を訂正するとこの案件のみに新しい版が残ります。')
        : ''),
    '保存する',
    (o) => {
      const promises = $$('.promise').map((row) => {
        const get = (k) => row.querySelector('[name="' + k + '"]');
        return {
          type: get('commitType').value,
          due: get('commitDue').value,
          detail: get('detail').value,
          fulfilled: get('fulfilled').checked,
          proof: get('proof').value,
          doneOn: get('doneOn').value,
        };
      });
      return save(
        'speech',
        { ...ref(c), ...o, promises, ...(i >= 0 ? { index: i } : {}) },
        '発言・答弁を保存しました',
        { tab: 'voices', jump: ui.selected !== c.id },
      );
    },
  );
  formEl('m').onchange = () => {
    const m = meta.members.find((m) => m.id === +formEl('m').value);
    formEl('party').value = m.party;
    if (!e.recipient) formEl('recipient').value = m.id ? m.name + ' 議員' : '';
  };
  dlg.querySelector('form').addEventListener('change', syncSpeech);
  syncSpeech();
}
function updateForm(c) {
  const draft = c.status === '仮登録',
    needsSpeech = draft && !c.events[0].q,
    states = draft ? (needsSpeech ? ['仮登録'] : ['仮登録', '対応中']) : ['対応中', '保留'];
  modal(
    '進捗を記録',
    sub(c.title) +
      duo(
        select('type', '記録の種類', ['進捗あり', '変化なし', '課内メモのみ']),
        dateIn('performed', '実施日', today),
      ) +
      wrapPart('moving', area('note', '進捗・協議内容（共有）', '', true, '例　財政課から経費の回答を受領', 3)) +
      wrapPart('still', select('why', '変化がない理由', ['回答待ち', '判断待ち', '日程待ち', 'その他'])) +
      wrapPart(
        'retro',
        tip(
          '最終進捗日（' +
            day(c.last, true) +
            '）より前の実施日のため、履歴にのみ追記します。現在の状況・状態・次の対応は変更しません。',
        ) + check('updateCurrent', '現在の状況・状態・次の対応もこの内容で更新する', false),
      ) +
      wrapPart(
        'normal',
        inp('next', '次の対応（共有）', c.next, true) +
          duo(
            dateIn('nd', '次回確認日', c.nd <= today ? add(today, 7) : c.nd),
            select('status', '状態', states, draft && !needsSpeech ? '対応中' : c.status),
          ) +
          (needsSpeech ? tip('仮登録のまま記録できます。「対応中」にするには、先に最初の発言の要旨を記録してください。') : '') +
          wrapPart(
            'holdbox',
            inp('hold', '保留にする理由', c.hold, true) + inp('resume', '再検討する条件', c.resume, true),
          ) +
          fold(
            '決定事項・未解決点・最終期限',
            area('decision', '決まったこと', c.decision, false, '', 2) +
              area('reason', '判断の理由', c.reason, false, '', 2) +
              area('problem', '未解決のこと', c.problem, false, '', 2) +
              dateIn('limit', '案件の最終期限', c.limit, false),
          ),
      ) +
      area('memo', '課内限定メモ', c.memo, false, '主担当課だけに表示', 2),
    '記録する',
    (o) => save('update', { ...ref(c), ...o }, '記録しました。履歴から確認できます。'),
  );
  function sync() {
    const normal = formEl('type').value !== '課内メモのみ';
    const retro = normal && !!formEl('performed').value && formEl('performed').value < c.last;
    const updateCurrent = !retro || formEl('updateCurrent').checked;
    showPart('moving', formEl('type').value === '進捗あり');
    showPart('still', formEl('type').value === '変化なし');
    showPart('retro', retro);
    showPart('normal', normal && updateCurrent);
    showPart('holdbox', normal && updateCurrent && formEl('status').value === '保留');
    formEl('performed').disabled = !normal;
  }
  dlg.querySelector('form').onchange = sync;
  sync();
}
const others = () => pairs(meta.departments.filter((d) => d.id !== who.did));
const receiverMissing = (id) => meta.departments.find((d) => d.id === +id)?.canReceive === false;
const receiverHelp = '依頼先に有効な担当者・管理職がいません。管理者に利用者の登録を依頼してください。';
function requestForm(c) {
  if (!others().length)
    return modal('依頼先の登録が必要です', tip('管理者に依頼先の課の登録を依頼してください。'));
  modal(
    '他課に依頼',
    sub(c.title) +
      select('dept', '依頼先', others().map(([id, name]) => [id, name + (receiverMissing(id) ? '（受け手未登録）' : '')]), '', true) +
      '<div id="receiverHelp" class="msg" role="status" hidden></div>' +
      area('job', '依頼内容', '', true, '何を確認してほしいですか？') +
      dateIn('due', '回答期限', add(today, 7)) +
      tip('依頼先の「依頼・回答」に表示されます。主担当課の次回確認日は変わりません。'),
    '依頼を登録',
    (o) => save('request', { ...ref(c), ...o }, '依頼を登録しました', { tab: 'tasks' }),
  );
  function updateReceiver() {
    const missing = receiverMissing(formEl('dept').value);
    $('#receiverHelp').hidden = !missing;
    $('#receiverHelp').textContent = missing ? receiverHelp : '';
    const deptSelect = formEl('dept');
    if (missing) deptSelect.setAttribute('aria-describedby', 'receiverHelp');
    else deptSelect.removeAttribute('aria-describedby');
    if ($('#err').textContent === receiverHelp) $('#err').textContent = '';
  }
  formEl('dept').onchange = updateReceiver;
  updateReceiver();
}
function taskForm(v) {
  const [id, index, a] = v.split('|'),
    c = findCase(id),
    t = viewTasks(c).find((t) => t.i === +index);
  const title = {
    take: '引き受ける',
    check: '回答を確認',
    reply: '回答を記録',
    return: '差し戻す',
    due: '期限を変更',
    cancel: '依頼を取り消す',
    again: '再依頼する',
  }[a];
  modal(
    title,
    sub(c.title) +
      tip(t.job + '　／　' + day(t.due, true) + 'まで') +
      (a === 'take'
        ? sub(who.name + ' がこの依頼を引き受けます。')
        : a === 'check'
          ? block('回答内容', t.reply)
          : area('msg', a === 'reply' ? '回答内容' : '理由', '', true)) +
      (['again', 'due'].includes(a) ? dateIn('due', '新しい回答期限', add(today, 7)) : '') +
      (a === 'again' ? area('job', '依頼内容', t.job, true) + (receiverMissing(t.did) ? tip(receiverHelp) : '') : ''),
    title,
    (o) => save('task', { ...ref(c), index, step: a, ...o }, '依頼を更新しました'),
  );
}
function finishForm(c) {
  const tests = [
    [c.status === '対応中', '対応中の案件である'],
    [c.events.every((e) => e.q && e.m), '発言者・発言内容を確認した'],
    [
      c.events.every((e) => e.promises.every((p) => p.fulfilled && p.proof && p.doneOn)),
      '答弁で約束した対応をすべて記録した',
    ],
    [
      c.events.every(
        (e) => (e.explain === '不要' && e.why) || (e.explain === '説明済' && e.recipient && e.exDate && e.exNote),
      ),
      '必要な議員説明が完了した',
    ],
    [c.tasks.every((t) => !taskOpen(t)), 'すべての依頼の回答を確認した'],
    [!c.dest, '未処理の所管替えがない'],
  ];
  const ok = tests.every((t) => t[0]),
    needsTalk = tests.slice(1, 4).some((t) => !t[0]);
  modal(
    '終結条件の確認',
    sub(c.title) +
      tests
        .map(
          ([v, t]) =>
            `<div class="compactline" style="color:${v ? '#146a4e' : '#a43731'}">${icon(v ? 'check' : 'alert', 19)}<span>${t}　${v ? '確認済' : '未完了'}</span></div>`,
        )
        .join('') +
      (ok
        ? select('result', '対応結果', ['検討終了', '実施済', '見送り', '報告済']) +
          area('decision', '結論', c.decision, true) +
          area('reason', '判断の理由', c.reason, true) +
          dateIn('closed', '終結日', today)
        : tip('未完了の内容を記録してから、もう一度確認してください。') +
          `<div class="row wrap">${needsTalk ? btn('tab', '発言・答弁を確認', '', 'soft', 'voices') : ''}${!tests[4][0] ? btn('tab', '依頼を確認', '', 'soft', 'tasks') : ''}${!tests[0][0] ? btn('update', '状態を変更', '', 'soft') : ''}</div>`),
    ok ? '終結する' : '',
    (o) => save('finish', { ...ref(c), ...o }, '終結しました。議員別の履歴に残ります。'),
  );
}
function reopenForm(c) {
  modal(
    '案件を再開',
    sub(c.title) +
      area('why', '再開理由', '', true) +
      inp('next', '次の対応', '', true) +
      dateIn('nd', '次回確認日', add(today, 3)),
    '再開する',
    (o) => save('reopen', { ...ref(c), ...o }, '案件を再開しました'),
  );
}
function cancelCase(c) {
  let candidates = [];
  modal(
    '登録の取り消し',
    tip('通常の一覧・集計から除外します。重複の場合は、統合先を検索して選んでください。') +
      inp('lookup', '統合先の件名または番号') +
      select('target', '処理', [['', '誤登録として取り消す']]) +
      area('reason', '取消理由', '', true),
    '確定する',
    (o) =>
      save(
        'cancel',
        { ...ref(c), ...o, targetVersion: candidates.find((x) => x.id === +o.target)?.version },
        '取消を記録しました',
        { reset: true },
      ),
  );
  formEl('lookup').oninput = async (ev) => {
    const title = ev.target.value;
    formEl('target').innerHTML = options([['', '誤登録として取り消す']]);
    if (!title) return;
    try {
      const r = await api('suggest', { title, skip: c.id });
      if (!ev.target.isConnected || ev.target.value !== title) return;
      candidates = r.results;
      formEl('target').innerHTML = options([
        ['', '誤登録として取り消す'],
        ...candidates.map((c) => [c.id, '重複　' + idText(c.id) + ' ' + c.title + ' に統合']),
      ]);
    } catch (e) {
      showError(e);
    }
  };
}
function transfer() {
  const rows = $$('.transferitem:checked').map((el) => {
    const [id, i] = el.value.split('|');
    return { ...ref(findCase(id)), ...(i < 0 ? {} : { index: i }) };
  });
  if (!rows.length) return toast('引き継ぐ案件や依頼を選択してください');
  modal(
    '担当を変更',
    tip(rows.length + ' 件の担当をまとめて変更します。') +
      select(
        'uid',
        '後任者',
        [['', '選択してください'], ...officerList(), [0, '担当未定（管理職が確認）']],
        '',
        true,
      ) +
      inp('why', '変更の理由', '人事異動に伴う引き継ぎ', true),
    '引き継ぐ',
    (o) => save('handoff', { ...o, rows }, '引き継ぎを記録しました'),
  );
}
function offerForm(c, op) {
  const title = {
    offer: '所管替えを依頼',
    accept: '所管を引き受ける',
    decline: mine(c) ? '依頼を取り下げる' : '所管替えを辞退',
  }[op];
  modal(
    title,
    sub(c.title) +
      (op === 'offer'
        ? select('dest', '新しい主担当課', others(), '', true) +
          tip('引受までは自課が担当します。旧課の限定メモ、資料の所在、答弁書案は引き継がれません。')
        : '') +
      (op === 'accept'
        ? tip('引き受けると主担当課が切り替わり、あなたが担当者になります。')
        : inp('why', '理由', '', true)),
    title,
    (o) => save(op, { ...ref(c), ...o }, '所管替えを更新しました', { reset: op !== 'offer' }),
  );
}
function menuMore(c, el) {
  pop(
    el,
    btn('print', '説明用に印刷', 'print', '') +
      (mine(c) && active(c)
        ? btn('voice', '発言を追加', 'plus', '', -1) +
          btn('checked', '点検済みにする', 'check', '') +
          (manager()
            ? btn('rename', '基本情報を変更', 'edit', '') +
              (!c.dest && others().length ? btn('offer', '所管替えを依頼', 'swap', '') : '') +
              btn('finish', '終結条件を確認', 'review', '') +
              btn('cancelCase', '登録を取り消す', 'x', 'danger')
            : '')
        : '') +
      (manager() && mine(c) && !active(c) ? btn('reopen', '案件を再開', 'history', '') : ''),
  );
}
function reviewCase(c) {
  const records = recentStatements(c);
  const recent = records.filter((r) => r.held === records[0].held);
  const earlier = records.slice(recent.length);
  const answer = ({ event: e }) =>
    '<article class="entry">' +
    sub(meetingName(e.meet, true) + '　' + memberName(e)) +
    block(e.kind, e.q || '発言内容を確認中') +
    block('答弁', e.a || (e.q ? '答弁なし' : '未確認')) +
    '</article>';
  modal(
    '質問取り前の点検',
    sub(c.title) +
      '<strong>直近の会議の発言・答弁</strong>' +
      recent.map(answer).join('') +
      (earlier.length ? fold('以前の発言・答弁（' + earlier.length + '件）', earlier.map(answer).join('')) : '') +
      block('現在の状況', c.summary || '未記録') +
      block('次の対応', c.next + '　' + day(c.nd)),
    '点検済みにする',
    () => save('review', ref(c), '点検日と確認者を記録しました'),
  );
}
function auditEdit(i) {
  const r = board.checks[i];
  modal(
    '登録状況を更新',
    sub(label(meta.terms, r.term) + '　' + who.dept) +
      tip('対象となる案件が ' + r.amount + ' 件あります。答弁書と委員会メモを確認してください。') +
      select('value', '確認結果', ['未確認', r.amount ? '登録済' : '対象なし'], r.amount ? '登録済' : '対象なし'),
    '保存する',
    (o) => save('termCheck', { term: r.term, version: r.version, ...o }, '登録状況を更新しました'),
  );
}

function filterLabel(k, v) {
  return (
    {
      member: '議員　' + label(meta.members, v),
      party: '会派　' + label(meta.parties, v),
      session: label(meta.terms, v),
      dept: '主担当　' + department(v),
      unverified: '会議録未照合',
      notChecked: '質問取り前の未点検',
      co: '協力 ' + department(v),
      year: v + '年度',
    }[k] || v
  );
}
function filterForm() {
  const f = ui.filters,
    sel = (key, t, arr) => select(key, t, [['', 'すべて'], ...arr], f[key] ?? '');
  modal(
    '案件の絞り込み',
    select(
      'cat',
      '確認したい案件',
      Object.entries(catName).filter(([k]) => k !== 'focus' || ui.page === 'home'),
      ui.cat,
    ) +
      duo(sel('status', '状態', statuses), sel('member', '議員', pairs(meta.members))) +
      duo(sel('party', '発言時の会派', pairs(meta.parties)), sel('session', '会期', pairs(meta.terms))) +
      duo(sel('dept', '主担当課', pairs(meta.departments)), sel('co', '協力課', pairs(meta.departments))) +
      duo(
        sel('meet', '会議名・委員会', [...new Set(meta.meetings.map((m) => m.name))]),
        sel(
          'year',
          '年度',
          [...new Set(meta.meetings.map((m) => fiscal(m.held)))].map((y) => [y, y + '年度']),
        ),
      ) +
      check('unverified', '会議録との照合待ち', f.unverified) +
      check('notChecked', '次の質問取りに向けて未点検', f.notChecked),
    '適用する',
    (o) => {
      ui.cat = o.cat;
      delete o.cat;
      ui.filters = Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== ''));
      closeModal();
      return requery();
    },
    btn('resetFilter', 'リセット', '', 'bare'),
  );
  formEl('status').onchange = () => {
    if (formEl('status').value === '終結') {
      formEl('cat').value = 'all';
      formEl('notChecked').checked = false;
    }
  };
  formEl('cat').onchange = formEl('notChecked').onchange = () => {
    if (formEl('status').value === '終結' && (formEl('cat').value !== 'all' || formEl('notChecked').checked))
      formEl('status').value = '';
  };
}
function eventMatches(e, f, q, c) {
  const m = meetInfo(e.meet);
  const shared = [
    idText(c.id),
    c.title,
    c.dept,
    c.next,
    c.summary,
    c.problem,
    c.decision,
    c.result,
    e.member,
    e.partyName,
    e.a,
    e.q,
    e.speaker,
  ].join('');
  return (
    (!f.member || e.m === +f.member) &&
    (!f.party || e.party === +f.party) &&
    (!f.session || m.term === +f.session) &&
    (!f.meet || m.name === f.meet) &&
    (!f.year || fiscal(m.held) === +f.year) &&
    (!f.unverified || !e.verified) &&
    (!q ||
      q
        .trim()
        .split(/\s+/)
        .every((s) => matches(shared, s)))
  );
}
async function printSheet(kind) {
  const c = current();
  const rows =
    kind === 'printMember'
      ? board.items.map((c) => ({ ...ref(c), index: c.seq }))
      : (kind === 'print' ? [c] : board.items).flatMap((c) =>
          c.events.flatMap((e, index) =>
            kind === 'print' || eventMatches(e, ui.filters, ui.q, c) ? [{ ...ref(c), index }] : [],
          ),
        );
  if (!rows.length) return toast('共有できる発言がありません。検索条件を確認してください。');
  const { records } = await api('print', { rows });
  const title = kind === 'print' ? c.title : kind === 'printMember' ? '議員・会派別の発言履歴' : '案件一覧';
  const fields = [
    ['a', '答弁'],
    ['summary', '現状'],
    ['decision', '結論'],
    ['explain', '説明状況'],
    ['problem', '残課題'],
    ['next', '次の対応'],
  ];
  modal(
    '印刷プレビュー',
    sub('A4縦　表示分の発言 ' + records.length + '件　／　課内メモ・原資料の所在は除外') +
      '<div class="row wrap">' +
      fields.map(([key, t]) => check(key, t, true)).join('') +
      '</div><div class="papertext" id="preview"></div>',
    '印刷する',
    () => {
      $('#paper').innerHTML =
        `<h1>議会ノート　${esc(title)}</h1><time>${day(today, true)} 現在　庁内用</time>` +
        $('#preview').innerHTML;
      closeModal();
      window.print();
    },
  );
  function preview() {
    $('#preview').innerHTML = records
      .map(({ c, e }) => {
        const values = {
          a: e.a || 'なし',
          summary: c.summary || '未記録',
          decision: c.decision || '未決定',
          explain: e.explain + (e.exDate ? '　' + day(e.exDate, true) : ''),
          problem: c.problem,
          next: c.next ? c.next + '（' + day(c.nd, true) + '確認）' : '',
        };
        return `<article><h2>${idText(c.id)}　${esc(c.title)}（${esc(c.status)}）</h2><p>${esc(c.dept)}　${esc(meetingName(e.meet))}　${esc(memberName(e))}（${esc(e.partyName)}）</p><p>${esc(e.kind)}　${esc(e.q || '未確認')}</p>${fields
          .filter(([k]) => formEl(k).checked && values[k])
          .map(([k, t]) => '<p>' + t + '　' + esc(values[k]) + '</p>')
          .join('')}</article>`;
      })
      .join('');
  }
  dlg.querySelector('form').onchange = preview;
  preview();
}
function profile() {
  modal(
    'アカウント',
    block(who.dept + '　' + who.role, who.name, 'person') +
      btn('password', 'パスワードを変更', 'lock', 'outline') +
      btn('logout', 'ログアウト', 'back', 'btn') +
      sub('サーバーとの通信が30分間ないとログアウトします。'),
  );
}
function focusHelp() {
  modal(
    '「要確認」に表示される案件',
    sub('未終結のうち、次のいずれかに当てはまる案件です。複数の条件に当てはまっても1件と数えます。') +
      block('期限・確認日', '期限を過ぎた、今日から7日以内に期限がある、または次回確認日が今日以前の案件です。', 'calendar') +
      block('依頼・回答', '回答待ちの依頼や、未確認の回答・差し戻しがあります。', 'inbox') +
      block('登録・担当', '仮登録、発言した議員が未確認、または担当者が未定の案件です。', 'file') +
      block('進展なし', '30日以上進展がない案件です。保留中は次回確認日まで、この条件から外れます。', 'time') +
      tip('上の集計を押すと、その条件の案件に切り替わります。もう一度押すと「要確認」に戻ります。'),
  );
}
function help() {
  const version = sub('議会ノート　0.1.0　／　庁内試行版');
  if (planner())
    return modal(
      '取りまとめ担当の使い方',
      block('ホームで状況を確認する', '指定された課の集計と、期限や回答を確認する必要がある案件を表示します。', 'home') +
        block('案件を探す', '「案件一覧」で課や会期を絞り込めます。「議員・会派」では発言ごとの経緯を確認できます。', 'search') +
        block('会期の点検', '閉会後の各課の登録状況と、次の質問取り前の点検状況を確認できます。', 'review') +
        block('閲覧できる範囲', '案件の概要や発言・答弁の要旨を閲覧できます。課内限定メモや依頼本文は表示されません。', 'lock') +
        version,
    );
  modal(
    '議会ノートの使い方',
    block(
      '案件を登録する',
      '会議を選び、件名を入力して仮登録します。議員は未確認でも構いません。再質問は同じ案件の「発言・答弁」から追加できます。',
      'plus',
    ) +
      block(
        '進捗を残す',
        '「発言・答弁を記録」で最初の発言を補います。「進捗を記録」で状態を「対応中」にし、次の対応と確認日を残します。',
        'edit',
      ) +
      block(
        '他課と調整する',
        '「他課に依頼」から期限を指定し、依頼先が「依頼・回答」で引受、回答を行います。主担当課が確認すると完了します。',
        'inbox',
      ) +
      block(
        '管理職による引き継ぎと終結',
        manager()
          ? '担当変更は「引き継ぎ」、所管替えは案件の「その他の操作」から行います。「終結条件を確認」で残った約束や説明を確認できます。'
          : '担当者や主担当課の変更は管理職に依頼します。約束の履行と議員への説明を記録し、依頼の回答を確認したら、管理職に終結を依頼します。',
        'review',
      ) +
      block(
        '共有の範囲',
        '現状・次の対応・発言や答弁の要旨は関係課や取りまとめ担当にも表示されます。課内限定メモは主担当課のみが参照できます。原本は庁内の既存保管先で管理します。',
        'lock',
      ) +
      version,
  );
}
