async function act(a, v, el) {
  if (a !== 'mobileSearch') cancelPendingSearch();
  const c = who && !admin() ? current() : null;
  if (a !== 'menu') document.body.classList.remove('drawer');
  if (!who && a !== 'logout') return;
  switch (a) {
    case 'nav':
      if (admin()) {
        ui.section = 'start';
        return loadView();
      }
      return navigate(v);
    case 'prev':
    case 'nextPage':
      ui.offset = Math.max(0, board.offset + (a === 'prev' ? -40 : 40));
      ui.selected = null;
      ui.tab = 'info';
      return loadView();
    case 'section':
      ui.section = v;
      return loadView();
    case 'setup':
      return setup(v);
    case 'menu':
      document.body.classList.toggle(innerWidth <= 1160 ? 'drawer' : 'mini');
      break;
    case 'reload':
      closeModal();
      await loadView({ keep: true });
      toast('最新の状態になりました');
      break;
    case 'dropKeep':
      return requery();
    case 'metric':
      ui.cat = ui.cat === v ? 'focus' : v;
      ui.filters = {};
      return requery();
    case 'scope':
      ui.scope = v;
      ui.filters = {};
      ui.cat = 'focus';
      return requery();
    case 'open':
      if (ui.selected !== +v) ui.tab = 'info';
      ui.keep = false;
      ui.selected = +v;
      ui.inside = true;
      detailRefresh();
      break;
    case 'jump':
      return jump(v);
    case 'jumpTask':
      return jump(v, 'tasks');
    case 'jumpVoice': {
      const [id, index] = v.split('|');
      await jump(id, 'voices');
      $('#detailbody')?.querySelectorAll('article')[index]?.scrollIntoView({ block: 'nearest' });
      break;
    }
    case 'back':
      ui.inside = false;
      document.body.classList.remove('inside');
      break;
    case 'tab':
      closeModal();
      ui.tab = v;
      detailRefresh();
      break;
    case 'expand':
      ui.expanded = !ui.expanded;
      $('.split').classList.toggle('large', ui.expanded);
      detailRefresh();
      break;
    case 'star':
      return save(
        'star',
        { ...ref(c), on: !c.star },
        c.star ? 'ブックマークを解除しました' : 'ブックマークに追加しました',
      );
    case 'sort':
      pop(
        el,
        [
          ['near', '期限の近い順'],
          ['new', '更新日の新しい順'],
          ['old', '進展が古い順'],
        ]
          .map(([k, t]) => btn('sortMode', t, ui.sort === k ? 'done' : 'sort', ui.sort === k ? 'active' : '', k))
          .join(''),
      );
      break;
    case 'sortMode':
      ui.sort = v;
      return requery();
    case 'filter':
      return filterForm();
    case 'drop':
      delete ui.filters[v];
      return requery();
    case 'resetCat':
      ui.cat = ui.page === 'home' ? 'focus' : 'all';
      // 「要確認」は未終結だけが対象。会期・議員などの指定は保つ。
      if (ui.cat === 'focus' && ui.filters.status === '終結') delete ui.filters.status;
      return requery();
    case 'resetFilter':
      ui.filters = {};
      ui.cat = ui.page === 'home' ? 'focus' : 'all';
      closeModal();
      return requery();
    case 'clearSearch':
      $('#header').classList.remove('searching');
      if (ui.q) {
        ui.q = '';
        return requery();
      } else $('#search').blur();
      break;
    case 'mobileSearch':
      $('#header').classList.add('searching');
      $('#header [data-act="clearSearch"]').hidden = false;
      $('#search').focus();
      break;
    case 'more':
      return menuMore(c, el);
    case 'fullTitle':
      if (c) modal(idText(c.id) + '　件名の全文', `<p>${esc(c.title)}</p>`);
      break;
    case 'add':
      return addForm();
    case 'splitCase':
      return addForm(c, +v);
    case 'quick':
      ui.keep = false;
      ui.selected = +v;
      ui.tab = 'info';
      detailRefresh();
      return updateForm(current());
    case 'update':
      return updateForm(c);
    case 'request':
      return requestForm(c);
    case 'voice':
      return voiceForm(c, +v);
    case 'addPromise':
      $('#promises').insertAdjacentHTML('beforeend', promiseRow());
      syncSpeech();
      $('#promises').lastElementChild.querySelector('select').focus();
      break;
    case 'removePromise':
      el.closest('.promise').remove();
      break;
    case 'appendFromAdd': {
      const init = { m: +formEl('m').value, q: formEl('title').value, meet: +formEl('meet').value };
      const { item } = await api('detail', { id: v });
      if (el.isConnected) voiceForm(item, -1, init);
      break;
    }
    case 'checked':
    case 'reviewCase':
      return reviewCase(v ? findCase(v) : c);
    case 'task':
      return taskForm(v);
    case 'requests':
      ui.req = v;
      return requery();
    case 'selectMember':
      ui.member = +v;
      ui.inside = true;
      ui.offset = 0;
      return loadView();
    case 'groupView':
      ui.groupView = v;
      ui.member = (v === 'party' ? meta.parties : meta.members).find((m) => m.id)?.id || 0;
      return requery();
    case 'auditTab':
      ui.inspect = v === 'before';
      return requery();
    case 'auditEdit':
      return auditEdit(+v);
    case 'transfer':
      return transfer();
    case 'offer':
    case 'accept':
    case 'decline':
      return offerForm(v ? findCase(v) : c, a);
    case 'rename':
      return modal(
        '案件の基本情報',
        inp('title', '件名', c.title, true) +
          select('uid', '担当者', [...officerList(), [0, '担当未定']], c.uid) +
          inp('why', '変更理由', '', true),
        '保存する',
        (o) => save('rename', { ...ref(c), ...o }, '保存しました'),
      );
    case 'cancelCase':
      return cancelCase(c);
    case 'finish':
      return finishForm(c);
    case 'reopen':
      return reopenForm(c);
    case 'close':
      return closeModal();
    case 'help':
      return help();
    case 'focusHelp':
      return focusHelp();
    case 'notices': {
      const count = board.notices.count || 0;
      pop(
        el,
        sub('お知らせ　' + count + '件') +
          (count
            ? board.notices.ids
                .map((x) =>
                  btn(
                    x.seq < 0 ? 'jump' : 'jumpTask',
                    idText(x.id) + (x.seq < 0 ? '　所管替えの依頼' : '　依頼・回答を確認'),
                    'inbox',
                    '',
                    x.id,
                  ),
                )
                .join('') + btn('nav', '依頼・回答へ', 'right', '', 'requests')
            : sub('新しいお知らせはありません。')),
      );
      break;
    }
    case 'changes': {
      const d = await api('changes', { id: c.id, version: +v });
      if (current()?.id !== c.id) return;
      return modal(
        '変更内容　第' + v + '版',
        sub(c.title) +
          (d.rows
            .map((r) => block(r.label + '　変更前', r.before || '―') + block(r.label + '　変更後', r.after || '―'))
            .join('<div class="dividerH"></div>') || tip('表示できる変更はありません。')),
      );
    }
    case 'profile':
      return profile();
    case 'logout':
      await api('logout');
      return gate();
    case 'password':
      return modal('パスワードを変更', passFields(), '変更する', async (o) => {
        if (o.confirm !== o.password) return err('新しいパスワードが一致しません。');
        await api('password', o);
        closeModal();
        toast('パスワードを変更しました');
      });
    case 'print':
    case 'printList':
    case 'printMember':
      return printSheet(a);
  }
}
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el) {
    if (!ev.target.closest('#popup')) hidePopup();
    return;
  }
  ev.preventDefault();
  if (busy) return;
  hidePopup();
  act(el.dataset.act, el.dataset.v || '', el).catch(showError);
});
document.addEventListener('keydown', (e) => {
  if (dlg.open || !who || e.isComposing) return;
  if (admin()) {
    if (e.key === 'Escape') document.body.classList.remove('drawer');
    return;
  }
  if (e.key === 'Escape') {
    hidePopup();
    document.body.classList.remove('drawer');
    if ($('#header').classList.contains('searching')) $('#header').classList.remove('searching');
    else if (ui.inside && innerWidth <= 960) act('back');
    return;
  }
  if (e.target.matches('input,select,textarea')) {
    if (e.key === 'Enter' && !e.isComposing && e.target.id === 'search') {
      $('#header').classList.remove('searching');
      e.target.blur();
    }
    return;
  }
  if (e.key === '/' && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    act('mobileSearch');
  }
  if (e.target.matches('.caserow') && ['Enter', ' '].includes(e.key)) {
    e.preventDefault();
    e.target.click();
  }
});
let searchTimer, searchTicket;
function searchControls(q) {
  $('.searchbox kbd').hidden = !!q;
  $('#header [data-act="clearSearch"]').hidden = !q && innerWidth > 760;
}
function cancelPendingSearch() {
  if (searchTicket !== seq) return;
  clearTimeout(searchTimer);
  ++seq;
  $('#search').value = ui.q;
  searchControls(ui.q);
}
// IMEによっては確定時に isComposing=false の input が来ない。両方届く場合は検索を重ねない。
document.addEventListener('compositionend', searchInput);
document.addEventListener('input', searchInput);
function searchInput(e) {
  if (e.target.id !== 'search' || e.isComposing || !e.target.isConnected) return;
  const q = e.target.value;
  searchControls(q);
  if (q === ui.q) return cancelPendingSearch();
  clearTimeout(searchTimer);
  const ticket = ++seq;
  searchTicket = ticket;
  searchTimer = setTimeout(async () => {
    if (seq !== ticket) return;
    try {
      await loadView({ search: q, ticket });
      if (ticket === seq) searchTicket = undefined;
    } catch (error) {
      // 入力は修正できるよう残す。別の操作に移ったときは表示中の検索語に戻す。
      if (ticket === seq || error.status === 401 || error.status === 419) showError(error);
    }
  }, 220);
}
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'owner') {
    ui.owner = el.value;
    requery().catch(showError);
  }
  if (el.id === 'allRows') $$('.transferitem').forEach((x) => (x.checked = el.checked));
  if (el.classList.contains('transferitem')) {
    let all = $$('.transferitem').length,
      n = $$('.transferitem:checked').length;
    if ($('#allRows')) {
      $('#allRows').checked = n === all;
      $('#allRows').indeterminate = n > 0 && n < all;
    }
  }
  if (el.id === 'session') {
    ui.session = +el.value;
    requery().catch(showError);
  }
});
window.addEventListener('resize', hidePopup);
window.addEventListener('afterprint', () => ($('#paper').innerHTML = ''));
window.addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload();
});
(async () => {
  const d = await api('session');
  if (d.signedIn) await boot();
  else gate();
})().catch((e) => gate(e.message));
