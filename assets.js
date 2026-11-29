'use strict';
(function assetModule() {
  'use strict';
  const KEY='fixed-cost-assets-v1';
  const TYPES=['現金','預金','株式','投資信託','債券','その他資産'];
  const INVEST=new Set(['株式','投資信託','債券']);
  const validMonth=m=>typeof m==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(m)&&isDate(m+'-01');
  const sameMonth=(date,month)=>date.slice(0,7)===month;
  const safeChange=(amount,from)=>amount===from?0:amount-from;
  const signedMoney=n=>n<0?'−'+money(Math.abs(n)):n>0?'+'+money(n):money(0);
  const monthlyDate=m=>m+'（手動）';

  const $=id=>document.getElementById(id);
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=n=>'¥'+Math.round(n).toLocaleString('ja-JP');
  const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
  const isDate=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const t=Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10));return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s;};
  const validMoney=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000000000;
  const uid=()=>typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():'asset-'+Date.now()+'-'+Math.random().toString(36).slice(2);
  const copy=obj=>JSON.parse(JSON.stringify(obj));

 const totalAssets=()=>data.assets.reduce((s,a)=>s+a.amount,0);
 function recordSnapshot(){
   // Keep one valuation per asset per calendar month. Never infer past amounts.
   const month=today().slice(0,7);
   for(const a of data.assets){
     if(!Array.isArray(a.monthly))a.monthly=[];
     const current=a.monthly.find(p=>p.month===month);
     if(current){current.amount=a.amount;current.source='auto';}
     else a.monthly.push({month,amount:a.amount,source:'auto'});
     a.monthly.sort((x,y)=>x.month.localeCompare(y.month));
     if(a.monthly.length>240)a.monthly=a.monthly.slice(-240);
   }
   const date=today(),total=totalAssets();
   if(!Array.isArray(data.snapshots))data.snapshots=[];
   const found=data.snapshots.find(s=>s.date===date);
   if(found)found.total=total;
   else data.snapshots.push({date,total});
   data.snapshots.sort((a,b)=>a.date.localeCompare(b.date));
   if(data.snapshots.length>1800)data.snapshots=data.snapshots.slice(-1800);
 }
 function plusMonths(month,n){
   const d=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7))-1+n,1));
   return d.toISOString().slice(0,7);
 }
 const monthlyPoints=()=>{
   const map=new Map((data.snapshots||[]).filter(x=>x.date<=today()).map(p=>[p.date.slice(0,7),p]));
   // Explicitly supplied historic month-end totals override any automatic point for that month.
   for(const p of data.monthlyManual||[])if(p.month<=today().slice(0,7))map.set(p.month,{date:monthlyDate(p.month),total:p.total,manual:true});
   return map;
 };
 function compareRender(){
   const byMonth=monthlyPoints(),current=today().slice(0,7);
   function show(id,reference,description){
     const base=byMonth.get(reference),now=byMonth.get(current);
     if(!now||!base){$(id).textContent='比較データなし';$(id).classList.toggle('positive',false);$(id).classList.toggle('negative',false);$(id+'-detail').textContent=(!now?'今月':description)+'の記録がありません';return;}
     const diff=now.total-base.total;
     const sign=diff>0?'+':'';
     const percentage=base.total===0?'割合：算出不可':`${sign}${(100*diff/base.total).toFixed(1)}%`;
     const node=$(id);node.textContent=diff<0?'−'+money(Math.abs(diff)):sign+money(diff);node.classList.toggle('positive',diff>0);node.classList.toggle('negative',diff<0);
     $(id+'-detail').textContent=percentage+' ・ 比較対象 '+base.date;
   }
   show('assets-mom',plusMonths(current,-1),'前月');
   show('assets-yoy',plusMonths(current,-12),'前年同月');
 }
 function renderChart(){
   const monthsMap=monthlyPoints(),now=today().slice(0,7);
   const range=$('assets-chart-range').value||'12';
   const raw=[...monthsMap.keys()].sort();
   const start=range==='all'?(raw[0]||now):plusMonths(now,-Number(range)+1);
   const months=[];
   for(let m=start;m<=now&&months.length<1200;m=plusMonths(m,1))months.push(m);
   const points=months.map((month,i)=>({month,index:i,snapshot:monthsMap.get(month)||null}));
   const observed=points.filter(x=>x.snapshot);
   if(!observed.length){$('assets-chart').innerHTML='<div class="empty">表示期間に資産評価額の記録がありません。</div>';return;}
   const values=observed.map(p=>p.snapshot.total);
   let min=Math.min(...values),max=Math.max(...values);
   const padValue=Math.max(100,Math.round((max-min)*.16),Math.round(max*.07));
   min=Math.max(0,min-padValue);max+=padValue;
   if(max===min)max=min+1;
   const left=66,right=18,top=18,bottom=46,width=680,height=256,plotWidth=width-left-right,plotHeight=height-top-bottom;
   const x=i=>left+(months.length===1?plotWidth/2:i*plotWidth/(months.length-1));
   const y=value=>top+plotHeight-(value-min)/(max-min)*plotHeight;
   let path='',prev=-10;
   for(const p of observed){path+=(p.index===prev+1?' L':' M')+x(p.index).toFixed(1)+','+y(p.snapshot.total).toFixed(1);prev=p.index;}
   const axes=Array.from({length:4},(_,i)=>{
     const value=min+(max-min)*i/3,yy=y(value);
     return `<line x1="${left}" x2="${width-right}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" stroke="#e3edf6" stroke-width="1"/><text x="${left-7}" y="${(yy+4).toFixed(1)}" text-anchor="end" fill="#758ca2" font-size="11">${value>=100000000?(value/100000000).toFixed(1)+'億':value>=10000?(value/10000).toFixed(1)+'万':Math.round(value).toLocaleString('ja-JP')+'円'}</text>`;
   }).join('');
   const step=months.length<=12?2:Math.max(3,Math.ceil(months.length/8));
   const ticks=months.map((m,i)=>{
     if(i%step!==0&&i!==months.length-1)return '';
     const label=m.slice(5)==='01'||i===0?`${Number(m.slice(0,4))}年${Number(m.slice(5))}月`:`${Number(m.slice(5))}月`;
     return `<text x="${x(i).toFixed(1)}" y="${height-13}" text-anchor="middle" fill="#758ca2" font-size="11">${label}</text>`;
   }).join('');
   const dots=observed.map(p=>`<circle cx="${x(p.index).toFixed(1)}" cy="${y(p.snapshot.total).toFixed(1)}" r="4.4" fill="#1768b5" stroke="white" stroke-width="1.5"><title>${p.snapshot.date}：${money(p.snapshot.total)}</title></circle>`).join('');
   $('assets-chart').innerHTML=`<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="資産総額の月別推移。記録のない月は線をつなぎません。" style="width:100%;height:auto;display:block">${axes}<path d="${path}" fill="none" stroke="#1768b5" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${dots}${ticks}</svg>`;
 }

  function validate(obj){
    if(!obj||obj.version!==1||!Array.isArray(obj.assets)||obj.assets.length>1000)throw Error('資産バックアップの形式が不正です。');
    const ids=new Set();
    for(const a of obj.assets){
      if(!a||typeof a.id!=='string'||!/^[\w-]{1,100}$/.test(a.id)||ids.has(a.id)||typeof a.name!=='string'||!a.name.trim()||a.name.length>120||!TYPES.includes(a.type)||!validMoney(a.amount)||!isDate(a.date)||typeof a.note!=='string'||a.note.length>600||!Array.isArray(a.history)||a.history.length>200)throw Error('資産データが不正です。');
      ids.add(a.id);
      for(const h of a.history)if(!h||!isDate(h.date)||!validMoney(h.from)||!validMoney(h.to))throw Error('変更履歴が不正です。');
    }
    const snapshots=obj.snapshots===undefined?[]:obj.snapshots;
    if(!Array.isArray(snapshots)||snapshots.length>1800)throw Error('資産推移の記録形式が不正です。');
    const dates=new Set();
    for(const entry of snapshots){
      if(!entry||!isDate(entry.date)||!validMoney(entry.total)||dates.has(entry.date))throw Error('資産推移の記録に不正な値があります。');
      dates.add(entry.date);
    }
    const monthlyManual=obj.monthlyManual===undefined?[]:obj.monthlyManual;
    if(!Array.isArray(monthlyManual)||monthlyManual.length>240)throw Error('過去の資産総額の記録が不正です。');
    const manualMonths=new Set();
    for(const p of monthlyManual){
      if(!p||!validMonth(p.month)||!validMoney(p.total)||manualMonths.has(p.month))throw Error('過去の資産総額の形式が不正です。');
      manualMonths.add(p.month);
    }
    for(const a of obj.assets){
      if(a.costBasis===undefined)a.costBasis=null;
      if(a.costBasis!==null&&(!INVEST.has(a.type)||!validMoney(a.costBasis)))throw Error('投資元本の形式が正しくありません。');
      if(a.monthly===undefined)a.monthly=[];
      if(!Array.isArray(a.monthly)||a.monthly.length>240)throw Error('個別資産の推移が不正です。');
      const months=new Set();
      for(const p of a.monthly){
        if(!p||!validMonth(p.month)||!validMoney(p.amount)||!['auto','manual'].includes(p.source)||months.has(p.month))
          throw Error('資産の月別評価額の形式が不正です。');
        months.add(p.month);
      }
      a.monthly.sort((x,y)=>x.month.localeCompare(y.month));
    }
    return {version:1,assets:obj.assets,snapshots:[...snapshots].sort((a,b)=>a.date.localeCompare(b.date)),monthlyManual:[...monthlyManual].sort((x,y)=>x.month.localeCompare(y.month))};
  }
  let data={version:1,assets:[],snapshots:[],monthlyManual:[]},ready=true;
  try{
    const raw=localStorage.getItem(KEY);if(raw)data=validate(JSON.parse(raw));
    localStorage.setItem('__asset_storage_test__','1');localStorage.removeItem('__asset_storage_test__');
  }catch(err){ready=false;$('assets-warning').hidden=false;console.warn('Asset storage unavailable',err);}
  function save(){
    if(!ready)return false;
    try{localStorage.setItem(KEY,JSON.stringify(data));return true;}catch(err){ready=false;$('assets-warning').hidden=false;return false;}
  }
  function notify(msg){const t=$('toast');t.textContent=msg;t.hidden=false;setTimeout(()=>{if(t.textContent===msg)t.hidden=true;},3200);}
  function commit(before,msg,shouldRecord=true){
    if(shouldRecord)recordSnapshot();
    if(!save()){data=before;renderAssets();notify('保存できませんでした。保存設定を確認してください。');return false;}
    renderAssets();notify(msg);return true;
  }

  let selectedAssetId='';
  const previousMonth=()=>plusMonths(today().slice(0,7),-1);
  const formatGain=(value,basis)=>{const gain=value-basis;return signedMoney(gain)+(basis>0?'（'+(gain/basis*100).toFixed(1)+'%）':'（率は算出不可）');};
  function renderInvestment(){
    const eligible=data.assets.filter(a=>INVEST.has(a.type)&&a.costBasis!==null);
    const amount=eligible.reduce((n,a)=>n+a.amount,0),basis=eligible.reduce((n,a)=>n+a.costBasis,0),gain=amount-basis;
    $('assets-invest-value').textContent=money(amount);
    $('assets-invest-basis').textContent=money(basis);
    const display=$('assets-invest-gain');
    display.textContent=eligible.length?signedMoney(gain):'未登録';
    display.classList.toggle('positive',eligible.length>0&&gain>0);
    display.classList.toggle('negative',eligible.length>0&&gain<0);
    $('assets-invest-rate').textContent=!eligible.length?'投資元本を登録した資産はありません':basis>0?'評価損益率 '+(gain/basis*100).toFixed(1)+'%':'元本が0円のため損益率は算出できません';
    $('assets-invest-note').textContent=eligible.length+'件の元本登録済み資産を集計。未登録の投資資産は対象外です。追加投資・売却・配当・税金を含む正確な運用利回りではありません。';
  }
  function renderHistorical(){
    const past=data.monthlyManual.slice().sort((a,b)=>b.month.localeCompare(a.month));
    $('assets-month-list').innerHTML=past.length?past.map(p=>'<div class="asset-manual-line"><div><strong>'+esc(p.month)+'</strong><div class="tiny muted">'+money(p.total)+'（手動入力）</div></div><div class="button-row"><button type="button" class="btn small soft" data-asset-action="month-edit" data-month="'+p.month+'">編集</button><button type="button" class="btn small danger" data-asset-action="month-delete" data-month="'+p.month+'">削除</button></div></div>').join(''):'<p class="help">過去の月末資産額はまだ登録されていません。</p>';
  }
  function renderIndividualTrend(){
    const select=$('assets-individual-select');
    const ids=data.assets.map(a=>a.id);
    if(!ids.includes(selectedAssetId))selectedAssetId=ids[0]||'';
    const choices=data.assets.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+'（'+esc(a.type)+'）</option>').join('');
    if(select.innerHTML!==choices)select.innerHTML=choices;
    select.value=selectedAssetId;
    const a=data.assets.find(a=>a.id===selectedAssetId);
    for(const id of ['assets-individual-month','assets-individual-amount'])
      $(id).disabled=!a;
    $('assets-individual-month-form').querySelector('button[type=submit]').disabled=!a;
    if(!a){
      $('assets-individual-chart').innerHTML='<div class="empty">資産を登録すると個別の推移が表示されます。</div>';
      $('assets-individual-month-list').innerHTML='';
      return;
    }
    const history=a.monthly.filter(p=>p.month<=today().slice(0,7));
    const points=new Map(history.map(p=>[p.month,p]));
    const months=[...points.keys()].sort();
    const range=$('assets-chart-range').value||'12';
    const now=today().slice(0,7),start=range==='all'?(months[0]||now):plusMonths(now,-Number(range)+1);
    const slots=[];
    for(let m=start;m<=now&&slots.length<1200;m=plusMonths(m,1))slots.push(m);
    const observed=slots.map((month,i)=>({month,index:i,p:points.get(month)})).filter(x=>x.p);
    if(!observed.length){$('assets-individual-chart').innerHTML='<div class="empty">この期間の評価額記録はありません。</div>';}
    else{
      const values=observed.map(x=>x.p.amount),minValue=Math.min(...values),maxValue=Math.max(...values);
      const pad=Math.max(100,(maxValue-minValue)*.16,maxValue*.06);
      const bottom=Math.max(0,minValue-pad),top=maxValue+pad||1,W=680,H=230,L=66,R=15,T=15,B=44;
      const px=i=>L+(slots.length===1?(W-L-R)/2:(W-L-R)*i/(slots.length-1));
      const py=n=>T+(H-T-B)*(1-(n-bottom)/(top-bottom));
      const path=observed.map((v,i)=>((i>0&&v.index===observed[i-1].index+1)?' L':' M')+px(v.index).toFixed(1)+','+py(v.p.amount).toFixed(1)).join('');
      const ticks=slots.map((m,i)=>(i%Math.max(2,Math.ceil(slots.length/7))===0||i===slots.length-1)?'<text x="'+px(i)+'" y="'+(H-12)+'" font-size="11" fill="#70869d" text-anchor="middle">'+esc(Number(m.slice(5))+'月')+'</text>':'').join('');
      const lines=[0,1,2,3].map(n=>{const v=bottom+(top-bottom)*n/3,y=py(v);const lbl=v>=1e8?(v/1e8).toFixed(1)+'億':v>=1e4?(v/1e4).toFixed(1)+'万':Math.round(v)+'円';return '<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y+'" y2="'+y+'" stroke="#e6eef6"/><text x="'+(L-6)+'" y="'+(y+4)+'" text-anchor="end" font-size="11" fill="#71869c">'+lbl+'</text>';}).join('');
      const dots=observed.map(v=>'<circle cx="'+px(v.index)+'" cy="'+py(v.p.amount)+'" r="4.5" stroke="white" stroke-width="1.5" fill="#1768b5"><title>'+esc(v.month)+'：'+money(v.p.amount)+(v.p.source==='manual'?'（手動）':'')+'</title></circle>').join('');
      $('assets-individual-chart').innerHTML='<svg role="img" aria-label="'+esc(a.name)+'の月別評価額の推移" viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto;display:block">'+lines+'<path d="'+path+'" stroke="#1768b5" stroke-width="3" fill="none" stroke-linecap="round"/>'+ticks+dots+'</svg>';
    }
    const manual=a.monthly.filter(x=>x.source==='manual').slice().sort((x,y)=>y.month.localeCompare(x.month));
    $('assets-individual-month-list').innerHTML=manual.length?manual.map(p=>'<div class="asset-manual-line"><div><strong>'+esc(p.month)+'</strong><div class="tiny muted">'+money(p.amount)+'</div></div><div class="button-row"><button type="button" class="btn small soft" data-asset-action="asset-month-edit" data-month="'+p.month+'">編集</button><button type="button" class="btn small danger" data-asset-action="asset-month-delete" data-month="'+p.month+'">削除</button></div></div>').join(''):'<p class="help">個別資産の過去評価額はまだ手入力されていません。</p>';
  }
  function showCostBasis(){
    const yes=INVEST.has($('assets-type').value);
    $('assets-cost-row').hidden=!yes;
    $('assets-cost-basis').disabled=!yes;
    if(!yes)$('assets-cost-basis').value='';
  }

  function renderAssets(){
    const items=data.assets;
    $('assets-total').textContent=money(items.reduce((sum,a)=>sum+a.amount,0));
    $('assets-count').textContent=items.length+'件';
    compareRender();renderChart();renderInvestment();renderHistorical();renderIndividualTrend();
    const sorted=[...items].sort((a,b)=>TYPES.indexOf(a.type)-TYPES.indexOf(b.type)||a.name.localeCompare(b.name,'ja'));
    $('assets-list').innerHTML=sorted.length?sorted.map(a=>`
      <article class="item"><div class="item-header"><div><h3>${esc(a.name)}</h3><span class="tag blue">${esc(a.type)}</span></div><div class="item-price">${money(a.amount)}</div></div>
      <p class="item-meta">評価日：${esc(a.date)}</p>
      ${INVEST.has(a.type)?'<p class="asset-gain '+(a.costBasis!==null?(a.amount-a.costBasis>=0?'positive':'negative'):'')+'">'+(a.costBasis===null?'投資元本：未登録':'投資元本：'+money(a.costBasis)+' ／ 評価損益：'+formatGain(a.amount,a.costBasis))+'</p>':''}
      ${a.note?`<div class="mini-note">${esc(a.note)}</div>`:''}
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
    $('assets-cost-basis').value=a&&a.costBasis!==null?a.costBasis:'';
    showCostBasis();
    $('assets-amount').value=a?a.amount:'';
    $('assets-date').value=a?a.date:today();
    $('assets-note').value=a?a.note:'';
    $('assets-modal').hidden=false;document.body.style.overflow='hidden';$('assets-name').focus();
  }
  function closeForm(){$('assets-modal').hidden=true;document.body.style.overflow='';}
  $('assets-form').addEventListener('submit',e=>{
    e.preventDefault();
    const id=$('assets-edit-id').value,name=$('assets-name').value.trim(),type=$('assets-type').value,
      amount=Number($('assets-amount').value),date=$('assets-date').value,note=$('assets-note').value.trim(),
      costBasis=INVEST.has(type)&&$('assets-cost-basis').value.trim()!==''?Number($('assets-cost-basis').value):null;
    if(!name||name.length>120||!TYPES.includes(type)||!validMoney(amount)||!isDate(date)||note.length>600||(costBasis!==null&&!validMoney(costBasis))){notify('入力内容を確認してください。');return;}
    const before=copy(data);
    if(id){
      const a=data.assets.find(x=>x.id===id);if(!a){notify('資産が見つかりません。');return;}
      if(a.amount!==amount){a.history.push({date,from:a.amount,to:amount});if(a.history.length>200)a.history=a.history.slice(-200);}
      Object.assign(a,{name,type,amount,date,note,costBasis});
    }else{
      if(data.assets.length>=1000){notify('登録件数の上限に達しました。');return;}
      data.assets.push({id:uid(),name,type,amount,date,note,costBasis,history:[],monthly:[]});
    }
    if(commit(before,'資産を保存しました。'))closeForm();
  });
  document.addEventListener('click',e=>{
    const switcher=e.target.closest('[data-mode-view]');if(switcher){changeMode(switcher.dataset.modeView);return;}
    const b=e.target.closest('[data-asset-action]');if(!b)return;
    const act=b.dataset.assetAction,id=b.dataset.id,a=data.assets.find(x=>x.id===id);
    if(act==='new')openForm();
    if(act==='month-edit'){const p=data.monthlyManual.find(x=>x.month===b.dataset.month);if(p){$('assets-month').value=p.month;$('assets-month-total').value=p.total;}}
    if(act==='month-delete'){const p=data.monthlyManual.find(x=>x.month===b.dataset.month);if(p&&confirm('過去'+p.month+'の資産総額の手動記録を削除しますか？')){const before=copy(data);data.monthlyManual=data.monthlyManual.filter(x=>x.month!==p.month);commit(before,'月末資産額の記録を削除しました。',false);}}
    if(act==='asset-month-edit'){const a=data.assets.find(x=>x.id===selectedAssetId),p=a?.monthly.find(x=>x.month===b.dataset.month&&x.source==='manual');if(p){$('assets-individual-month').value=p.month;$('assets-individual-amount').value=p.amount;}}
    if(act==='asset-month-delete'){const a=data.assets.find(x=>x.id===selectedAssetId),p=a?.monthly.find(x=>x.month===b.dataset.month&&x.source==='manual');if(p&&confirm('この資産の'+p.month+'の手動記録を削除しますか？')){const before=copy(data);a.monthly=a.monthly.filter(x=>x.month!==p.month);commit(before,'個別資産の月別記録を削除しました。',false);}}

    if(act==='snapshot'){if(!data.assets.length){notify('資産を登録してから総額を記録してください。');return;}const before=copy(data);commit(before,'本日の資産総額を記録しました。');}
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
      const before=copy(data);data=incoming;if(data.assets.length&&data.snapshots.length===0)recordSnapshot();commit(before,'資産を復元しました。',false);
    }catch(err){alert('資産を復元できませんでした。\n'+err.message);}
  });
  $('assets-modal').addEventListener('click',e=>{if(e.target===$('assets-modal'))closeForm();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('assets-modal').hidden)closeForm();});
  $('assets-chart-range').addEventListener('change',()=>{renderChart();renderIndividualTrend();});
  $('assets-type').addEventListener('change',showCostBasis);
  $('assets-individual-select').addEventListener('change',e=>{selectedAssetId=e.target.value;renderIndividualTrend();});
  const pastMonth=previousMonth();
  $('assets-month').max=pastMonth;
  $('assets-individual-month').max=pastMonth;
  $('assets-month').value=pastMonth;
  $('assets-individual-month').value=pastMonth;
  $('assets-month-form').addEventListener('submit',e=>{
    e.preventDefault();const month=$('assets-month').value,total=Number($('assets-month-total').value);
    if(!validMonth(month)||month>=today().slice(0,7)||!validMoney(total)){notify('過去の月と有効な資産総額を入力してください。');return;}
    const before=copy(data),existing=data.monthlyManual.find(x=>x.month===month);
    if(existing)existing.total=total;
    else{if(data.monthlyManual.length>=240){notify('登録月数の上限に達しました。');return;}data.monthlyManual.push({month,total});}
    data.monthlyManual.sort((a,b)=>a.month.localeCompare(b.month));
    if(commit(before,month+'の月末資産額を登録しました。',false))$('assets-month-total').value='';
  });
  $('assets-individual-month-form').addEventListener('submit',e=>{
    e.preventDefault();
    const a=data.assets.find(x=>x.id===selectedAssetId),month=$('assets-individual-month').value,amount=Number($('assets-individual-amount').value);
    if(!a||!validMonth(month)||month>=today().slice(0,7)||!validMoney(amount)){notify('資産・過去の月・評価額を確認してください。');return;}
    const before=copy(data),entry=a.monthly.find(x=>x.month===month);
    if(entry){entry.amount=amount;entry.source='manual';}
    else{if(a.monthly.length>=240){notify('この資産の記録月数が上限に達しました。');return;}a.monthly.push({month,amount,source:'manual'});}
    a.monthly.sort((x,y)=>x.month.localeCompare(y.month));
    if(commit(before,month+'の個別評価額を登録しました。',false))$('assets-individual-amount').value='';
  });
  if(data.assets.length>0&&ready&&(data.snapshots.length===0||data.assets.some(a=>!a.monthly?.length))){
    // Create a baseline only on the actual current date for old app versions.
    recordSnapshot();
    if(!save()){$('assets-warning').hidden=false;}
  }
  renderAssets();
  changeMode('assets');
})();
