'use strict';
(function assetModule() {
  'use strict';
  const KEY='fixed-cost-assets-v1';
  const TYPES=['現金','預金','株式','投資信託','債券','その他資産'];
  const $=id=>document.getElementById(id);
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=n=>'¥'+Math.round(n).toLocaleString('ja-JP');
  const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
  const isDate=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const t=Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10));return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s;};
  const validMoney=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000000000;
  const uid=()=>typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():'asset-'+Date.now()+'-'+Math.random().toString(36).slice(2);
  const copy=obj=>JSON.parse(JSON.stringify(obj));
  function validate(obj){
    if(!obj||obj.version!==1||!Array.isArray(obj.assets)||obj.assets.length>1000)throw Error('資産バックアップの形式が不正です。');
    const ids=new Set();
    for(const a of obj.assets){
      if(!a||typeof a.id!=='string'||!/^[\w-]{1,100}$/.test(a.id)||ids.has(a.id)||typeof a.name!=='string'||!a.name.trim()||a.name.length>120||!TYPES.includes(a.type)||!validMoney(a.amount)||!isDate(a.date)||typeof a.note!=='string'||a.note.length>600||!Array.isArray(a.history)||a.history.length>200)throw Error('資産データが不正です。');
      ids.add(a.id);
      for(const h of a.history)if(!h||!isDate(h.date)||!validMoney(h.from)||!validMoney(h.to))throw Error('変更履歴が不正です。');
    }
    return {version:1,assets:obj.assets};
  }
  let data={version:1,assets:[]},ready=true;
  try{
    const raw=localStorage.getItem(KEY);if(raw)data=validate(JSON.parse(raw));
    localStorage.setItem('__asset_storage_test__','1');localStorage.removeItem('__asset_storage_test__');
  }catch(err){ready=false;$('assets-warning').hidden=false;console.warn('Asset storage unavailable',err);}
  function save(){
    if(!ready)return false;
    try{localStorage.setItem(KEY,JSON.stringify(data));return true;}catch(err){ready=false;$('assets-warning').hidden=false;return false;}
  }
  function notify(msg){const t=$('toast');t.textContent=msg;t.hidden=false;setTimeout(()=>{if(t.textContent===msg)t.hidden=true;},3200);}
  function commit(before,msg){
    if(!save()){data=before;renderAssets();notify('保存できませんでした。保存設定を確認してください。');return false;}
    renderAssets();notify(msg);return true;
  }
  function renderAssets(){
    const items=data.assets;
    $('assets-total').textContent=money(items.reduce((sum,a)=>sum+a.amount,0));
    $('assets-count').textContent=items.length+'件';
    const sorted=[...items].sort((a,b)=>TYPES.indexOf(a.type)-TYPES.indexOf(b.type)||a.name.localeCompare(b.name,'ja'));
    $('assets-list').innerHTML=sorted.length?sorted.map(a=>`
      <article class="item"><div class="item-header"><div><h3>${esc(a.name)}</h3><span class="tag blue">${esc(a.type)}</span></div><div class="item-price">${money(a.amount)}</div></div>
      <p class="item-meta">評価日：${esc(a.date)}</p>${a.note?`<div class="mini-note">${esc(a.note)}</div>`:''}
      <div class="item-actions"><button class="btn soft small" data-asset-action="edit" data-id="${a.id}">編集</button><button class="btn ghost small" data-asset-action="history" data-id="${a.id}">変更履歴（${a.history.length}）</button><button class="btn danger small" data-asset-action="delete" data-id="${a.id}">削除</button></div><div id="asset-history-${a.id}" hidden></div></article>`).join(''):'<div class="card empty">資産はまだ登録されていません。<br>「＋ 資産を登録」を押してください。</div>';
    const byType=TYPES.map(type=>({type,amount:items.filter(a=>a.type===type).reduce((sum,a)=>sum+a.amount,0)})).filter(a=>a.amount>0).sort((a,b)=>b.amount-a.amount);
    const max=Math.max(1,...byType.map(a=>a.amount));
    $('assets-breakdown').innerHTML=byType.length?byType.map(a=>`<div class="bar-row"><div class="bar-info"><span>${esc(a.type)}</span><strong>${money(a.amount)}</strong></div><div class="bar-back"><div class="bar-value" style="width:${100*a.amount/max}%"></div></div></div>`).join(''):'<div class="empty">資産を登録すると種類別に表示されます。</div>';
    const history=items.flatMap(a=>a.history.map(h=>({name:a.name,...h}))).sort((a,b)=>b.date.localeCompare(a.date));
    $('assets-history').innerHTML=history.length?history.slice(0,50).map(h=>`<div class="asset-history-entry"><strong>${esc(h.name)}</strong><div class="tiny muted">${esc(h.date)}：${money(h.from)} → ${money(h.to)}</div></div>`).join(''):'<div class="empty">金額を変更すると履歴を表示します。</div>';
  }
  function changeMode(next){
    if(next!=='cost'&&next!=='assets')return;
    document.body.classList.toggle('assets-mode',next==='assets');
    $('assets-screen').hidden=next!=='assets';
    document.querySelectorAll('[data-mode-view]').forEach(b=>{const yes=b.dataset.modeView===next;b.classList.toggle('active',yes);b.setAttribute('aria-pressed',String(yes));});
    window.scrollTo(0,0);
  }
  function openForm(id=null){
    const a=id?data.assets.find(a=>a.id===id):null;
    $('assets-modal-title').textContent=a?'資産を編集':'資産を登録';
    $('assets-edit-id').value=a?a.id:'';
    $('assets-name').value=a?a.name:'';
    $('assets-type').innerHTML=TYPES.map(t=>`<option value="${esc(t)}">${esc(t)}</option>`).join('');
    $('assets-type').value=a?a.type:TYPES[0];
    $('assets-amount').value=a?a.amount:'';
    $('assets-date').value=a?a.date:today();
    $('assets-note').value=a?a.note:'';
    $('assets-modal').hidden=false;document.body.style.overflow='hidden';$('assets-name').focus();
  }
  function closeForm(){$('assets-modal').hidden=true;document.body.style.overflow='';}
  $('assets-form').addEventListener('submit',e=>{
    e.preventDefault();
    const id=$('assets-edit-id').value,name=$('assets-name').value.trim(),type=$('assets-type').value,
      amount=Number($('assets-amount').value),date=$('assets-date').value,note=$('assets-note').value.trim();
    if(!name||name.length>120||!TYPES.includes(type)||!validMoney(amount)||!isDate(date)||note.length>600){notify('入力内容を確認してください。');return;}
    const before=copy(data);
    if(id){
      const a=data.assets.find(x=>x.id===id);if(!a){notify('資産が見つかりません。');return;}
      if(a.amount!==amount){a.history.push({date,from:a.amount,to:amount});if(a.history.length>200)a.history=a.history.slice(-200);}
      Object.assign(a,{name,type,amount,date,note});
    }else{
      if(data.assets.length>=1000){notify('登録件数の上限に達しました。');return;}
      data.assets.push({id:uid(),name,type,amount,date,note,history:[]});
    }
    if(commit(before,'資産を保存しました。'))closeForm();
  });
  document.addEventListener('click',e=>{
    const switcher=e.target.closest('[data-mode-view]');if(switcher){changeMode(switcher.dataset.modeView);return;}
    const b=e.target.closest('[data-asset-action]');if(!b)return;
    const act=b.dataset.assetAction,id=b.dataset.id,a=data.assets.find(x=>x.id===id);
    if(act==='new')openForm();
    if(act==='close')closeForm();
    if(act==='edit'&&a)openForm(id);
    if(act==='history'&&a){const panel=$('asset-history-'+id);panel.hidden=!panel.hidden;if(!panel.hidden)panel.innerHTML=`<div class="history"><h4>${esc(a.name)}の変更履歴</h4>${a.history.length?a.history.slice().reverse().map(h=>`<div class="history-entry"><b>${esc(h.date)}</b>${money(h.from)} → ${money(h.to)}</div>`).join(''):'<div class="tiny muted">履歴はありません。</div>'}</div>`;}
    if(act==='delete'&&a&&confirm(`「${a.name}」とその変更履歴を削除しますか？`)){const before=copy(data);data.assets=data.assets.filter(x=>x.id!==id);commit(before,'資産を削除しました。');}
    if(act==='export'){
      const blob=new Blob([JSON.stringify({...data,exportedAt:new Date().toISOString()},null,2)],{type:'application/json;charset=utf-8'});
      const u=URL.createObjectURL(blob),link=document.createElement('a');link.href=u;link.download='資産ノート_バックアップ_'+today()+'.json';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);notify('資産バックアップを作成しました。');
    }
    if(act==='import')$('assets-import-file').click();
  });
  $('assets-import-file').addEventListener('change',async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    if(file.size>2000000){notify('2MB以内のバックアップを選んでください。');return;}
    try{
      const incoming=validate(JSON.parse(await file.text()));
      if(!confirm(`現在の資産 ${data.assets.length} 件をバックアップの ${incoming.assets.length} 件に置き換えますか？\n現在のデータは先にバックアップしてください。`))return;
      const before=copy(data);data=incoming;commit(before,'資産を復元しました。');
    }catch(err){alert('資産を復元できませんでした。\n'+err.message);}
  });
  $('assets-modal').addEventListener('click',e=>{if(e.target===$('assets-modal'))closeForm();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('assets-modal').hidden)closeForm();});
  renderAssets();
})();
