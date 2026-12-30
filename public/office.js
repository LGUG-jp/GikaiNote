const catalogs = {
  department: ['課','departments'], term: ['会期','terms'], meeting: ['会議','meetings'],
  member: ['議員','members'], party: ['会派','parties'],
};
function assignmentFields(did, owner='') {
  return select('dept','主担当課',[[0,'担当課未定'],...pairs(meta.departments)],did) +
    btn('inline','課を追加','plus','linkbtn','department') + inp('owner','担当者（任意）',owner);
}
async function settings() {
  meta = await api('boot');
  modal('設定', sub('変更は全庁に反映されます。') +
    Object.entries(catalogs).map(([op,[title,key]]) =>
      '<section class="block"><div class="between"><b>'+title+'</b>'+
      btn('setup',title+'を追加','plus','soft',op)+'</div>'+
      meta[key].filter(x=>x.id).map(x=>btn('setup',op==='meeting'?meetingName(x.id,true):x.name,'edit','bare',op+'|'+x.id)).join('')+
      '</section>').join('') +
    btn('setup','点検基準日を変更','calendar','outline','cutoff')+
    btn('trash','取り消した案件を復元','history','outline'));
}
async function trash() {
  const {items} = await api('trash');
  modal('取り消した案件',sub('誤登録として取り消した案件を元に戻せます。重複統合は対象外です。')+
    (items.map(x=>'<div class="between"><span>'+esc(idText(x.id)+' '+x.title)+'</span>'+
      btn('restore','復元','history','soft',x.id+'|'+x.version)+'</div>').join('') || sub('復元できる案件はありません。')));
}
// 親フォームをDOMごと保持し、入力やイベント、送信キーもそのまま戻す。
function inlineSetup(op) {
  const form = dlg.querySelector('form'), handler = formAction, key = requestKey;
  function back(id) {
    dlg.oncancel = null;
    dlg.replaceChildren(form);
    requestKey = key;
    formAction = handler;
    if (id && op === 'meeting') {
      $('#meetingField').innerHTML = select('meet','会議',meetingOptions(),id,true);
      form.querySelector('[type=submit]').disabled = false;
    }
    if (id && op === 'department') {
      formEl('dept').innerHTML = options([[0,'担当課未定'],...pairs(meta.departments)],id);
    }
    if (id && op === 'member') {
      formEl('m').innerHTML = options(speakerOptions(),id);
      formEl('m').dispatchEvent(new Event('change',{bubbles:true}));
    }
    form.oninput?.();
    const field = {meeting:'meet',department:'dept',member:'m'}[op];
    (formEl(field) || form.querySelector('[data-act=inline]'))?.focus();
  }
  setup(op,back);
  dlg.oncancel = e=>{e.preventDefault(); if(!busy) back();};
  dlg.querySelectorAll('[data-act="close"]').forEach(el=>el.onclick=e=>{
    e.stopPropagation();
    if(!busy) back();
  });
}
function setup(value, back) {
  const [op, raw] = value.split('|'), id = Number(raw||0);
  const [title, list] = catalogs[op] || ['点検基準日',''];
  const obj = list ? (id > 0 ? meta[list].find(x=>x.id===id) : null) : meta.settings;
  const version = obj?.version ?? meta.catalog;
  if (op==='meeting' && !meta.terms.length && !back)
    return modal('会期を先に登録してください',btn('setup','会期を追加','plus','btn','term'));
  let html = op==='cutoff' ? dateIn('cutoff','点検基準日',obj.cutoff) :
    inp('name',title+'名',obj?.name || '',true,'text',op==='meeting'?'例　一般質問':'');
  if (op==='meeting') {
    html += id ? sub(label(meta.terms,obj.term)) :
      select('term','会期',[...pairs(meta.terms),[0,'新しい会期を追加']],ui.session || meta.terms[0]?.id || 0,true)+
      wrapPart('newTerm',inp('termName','新しい会期名','',false,'text','例　12月定例会')+dateIn('due','登録確認期限',add(today,14),false));
    html += dateIn('held','開催日',obj?.held||today);
  }
  if(op==='term') html += dateIn('due','登録確認期限',obj?.due||add(today,14))+
    sub('点検対象の課（案件を登録した課は自動で追加）')+meta.departments.map(d=>{
      const checked=meta.targets.some(t=>t.term===id && t.dept===d.id);
      return '<label class="check"><input type="checkbox" class="target" value="'+d.id+'" '+(checked?'checked disabled':'')+'>'+esc(d.name)+'</label>';
    }).join('');
  if(op==='member') html += select('party','会派',pairs(meta.parties),obj?.party||0);
  if (op==='department' && id) html += sub('既存案件の表示名も更新します。組織変更の場合は新しい課の追加をお勧めします。');
  modal(title+(obj?'を変更':'を追加'),html,'保存する',async o=>{
    if(op==='term') o.depts=$$('.target:checked').map(x=>+x.value);
    if(op==='meeting' && id) o.term=obj.term;
    const result=await api(op,{...o,id,version,token:requestKey});
    meta=await api('boot');
    if(back) back(result.id);
    else {
      closeModal();
      await loadView({keep:true});
      await settings();
    }
    toast('設定を保存しました');
  });
  if(op==='meeting'&&!id) {
    const sync=()=>showPart('newTerm',formEl('term').value==='0');
    formEl('term').onchange=sync;
    sync();
  }
}
