'use strict';
(function assetModule() {
  'use strict';
  const KEY='fixed-cost-assets-v1';
  const DEFAULT_TYPES=['現金','預金','株式','投資信託','債券','その他資産'];
  const DEFAULT_INVEST=['株式','投資信託','債券'];
  let TYPES=[...DEFAULT_TYPES];
  const INVEST=new Set(DEFAULT_INVEST);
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
  const validTotal=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000000000000;
  const uid=()=>typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():'asset-'+Date.now()+'-'+Math.random().toString(36).slice(2);
  const copy=obj=>JSON.parse(JSON.stringify(obj));

 const totalAssets=()=>data.assets.reduce((s,a)=>s+a.amount,0);
 function recordSnapshot(previous=null){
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
   const typeTotals=new Map();
   for(const a of data.assets)typeTotals.set(a.type,(typeTotals.get(a.type)||0)+a.amount);
   if(previous)for(const a of previous.assets)if(TYPES.includes(a.type)&&!typeTotals.has(a.type))typeTotals.set(a.type,0);
   if(!Array.isArray(data.typeAuto))data.typeAuto=[];
   for(const p of data.typeAuto)if(p.month===month&&!typeTotals.has(p.type))typeTotals.set(p.type,0);
   data.typeAuto=data.typeAuto.filter(p=>p.month!==month);
   for(const [type,amount] of typeTotals)data.typeAuto.push({type,month,amount});
   data.typeAuto.sort((a,b)=>a.month.localeCompare(b.month)||a.type.localeCompare(b.type,'ja'));
   const date=today(),total=totalAssets();
   if(!Array.isArray(data.snapshots))data.snapshots=[];
   const found=data.snapshots.find(s=>s.date===date);
   if(found){found.total=total;found.recorded=true;}
   else data.snapshots.push({date,total,recorded:true});
   data.snapshots.sort((a,b)=>a.date.localeCompare(b.date));
   if(data.snapshots.length>1800)data.snapshots=data.snapshots.slice(-1800);
 }
 function plusMonths(month,n){
   const d=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7))-1+n,1));
   return d.toISOString().slice(0,7);
 }
 const monthlyPoints=()=>{
   const current=today().slice(0,7);
   const map=new Map((data.snapshots||[]).filter(x=>x.date<=today()&&(data.assets.length>0||x.date.slice(0,7)!==current||x.total!==0||x.recorded===true)).map(p=>[p.date.slice(0,7),p]));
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
   renderLifetime();
 }
let selectedTrendMonth='',trendState=null;
function typeColor(type){
  const colors=['#ffa514','#19b9ac','#f54269','#8581f5','#68b8ff','#b58afa','#9bc95c','#e99c70'];
  const preferred={'sbi証券':0,'銀行':1,'預金':1,'パチンコ':2,'現金':3};
  const key=String(type).normalize('NFKC').replace(/\s+/g,'').toLowerCase();
  const index=Object.prototype.hasOwnProperty.call(preferred,key)?preferred[key]:4+Math.max(0,TYPES.indexOf(type))%4;
  return colors[index];
}
function recordedView(month,live=false,index=null){
  const now=today().slice(0,7);
  if(live&&data.assets.length){
    const sums=new Map();
    for(const a of data.assets)sums.set(a.type,(sums.get(a.type)||0)+a.amount);
    return {month:now,date:'現在の登録残高',total:totalAssets(),groups:[...sums].map(([type,amount])=>({type,amount,color:typeColor(type)})).sort((a,b)=>b.amount-a.amount),live:true};
  }
  const snapshot=(index?index.points:monthlyPoints()).get(month),sums=new Map();
  if(index){for(const [type,amount] of index.byMonth.get(month)||[])sums.set(type,amount);}
  else{
    for(const p of data.typeAuto||[])if(p.month===month)sums.set(p.type,p.amount);
    for(const p of data.typeMonthly||[])if(p.month===month)sums.set(p.type,p.amount);
  }
  // Current categories may be used only if a total was actually captured on the same date and agrees.
  if(month===now&&snapshot&&!snapshot.manual&&data.assets.length&&snapshot.date===today()&&snapshot.total===totalAssets()&&!sums.size){
    sums.clear();for(const a of data.assets)sums.set(a.type,(sums.get(a.type)||0)+a.amount);
  }
  return {month,date:snapshot?.manual?month+' 月末（登録値）':snapshot?.date||month,total:snapshot?.total??null,groups:[...sums].map(([type,amount])=>({type,amount,color:typeColor(type)})).sort((a,b)=>b.amount-a.amount),live:false};
}
function compositionMarkup(view,donut=false){
  const groups=view.groups,total=view.total,sum=groups.reduce((n,g)=>n+g.amount,0);
  const known=total!==null&&sum===total&&groups.length>0,denominator=known?total:sum;
  const label=view.live?'現在の登録残高':view.date;
  const note=!groups.length?'この時点の種類別内訳は未登録です。過去CSVの各金額列を種類別に登録してください。':!known?(total===null?'総資産の記録がないため、内訳合計に対する比率を表示します。':'総資産と登録済み内訳の合計が一致しません。内訳合計に対する比率を表示します。差額：'+signedMoney(total-sum)):'';
  const legend=groups.map(p=>`<div class="simple-composition-row"><span class="simple-color" style="background:${p.color}"></span><span class="simple-composition-name">${esc(p.type)}</span><strong>${money(p.amount)}</strong><span class="simple-percent">${denominator>0?(100*p.amount/denominator).toFixed(1)+'%':'—'}</span></div>`).join('');
  let graphic='';
  if(donut&&sum>0){
    let offset=0;const c=2*Math.PI*87;
    const arcs=groups.filter(p=>p.amount>0).map(p=>{const len=c*p.amount/sum;const markup=`<circle cx="110" cy="110" r="87" fill="none" stroke="${p.color}" stroke-width="25" stroke-dasharray="${len} ${Math.max(0,c-len)}" stroke-dashoffset="${-offset}" transform="rotate(-90 110 110)"/>`;offset+=len;return markup;}).join('');
    graphic=`<svg viewBox="0 0 220 220" role="img" aria-label="種類別資産構成" style="width:min(100%,320px);display:block;margin:10px auto 18px">${arcs}<text x="110" y="102" text-anchor="middle" font-size="12" fill="#aab0c2">${known?'総資産':'内訳合計'}</text><text x="110" y="124" text-anchor="middle" font-size="${money(sum).length>14?12:18}" font-weight="700" fill="#fff">${esc(money(sum))}</text></svg>`;
  }else if(sum>0){graphic=`<div class="simple-stack" aria-label="資産の構成">${groups.filter(p=>p.amount>0).map(p=>`<span style="background:${p.color};flex:${p.amount} 1 0"></span>`).join('')}</div>`;}
  return `<p class="help composition-date">${esc(label)}${!view.live&&total!==null?' ・ 総資産 '+money(total):''}</p>${graphic}${legend}${note?`<p class="help">${esc(note)}</p>`:''}${!groups.length&&!view.live?'<button type="button" class="btn soft small" data-asset-link="settings">過去CSVの登録・確認</button>':''}`;
}
let portfolioChoice='';
function renderPortfolio(){
  const target=$('assets-portfolio-donut'),select=$('assets-portfolio-month');
  if(!target)return;
  const now=today().slice(0,7);
  const months=[...new Set([...monthlyPoints().keys(),...(data.typeMonthly||[]).map(p=>p.month),...(data.typeAuto||[]).map(p=>p.month)])].filter(m=>m<=now).sort().reverse();
  const choices=(data.assets.length?'<option value="live">現在の資産</option>':'')+months.map(m=>`<option value="${m}">${m.replace('-','年')}月の記録</option>`).join('');
  if(select){
    const previous=portfolioChoice;
    if(select.innerHTML!==choices)select.innerHTML=choices;
    select.value=(previous==='live'&&data.assets.length)||months.includes(previous)?previous:data.assets.length?'live':months[0]||'';
    select.disabled=!choices;
  }
  const choice=select?.value||(data.assets.length?'live':months[0]);
  if(!choice){target.innerHTML='<div class="empty">資産・過去記録がまだ登録されていません。</div>';const breakdown=$('assets-breakdown');if(breakdown)breakdown.innerHTML=target.innerHTML;return;}
  const view=recordedView(choice==='live'?now:choice,choice==='live');
  target.innerHTML=compositionMarkup(view,true);
  const breakdown=$('assets-breakdown');
  if(breakdown)breakdown.innerHTML=compositionMarkup(view,false);
}
function updateTrendSelection(month){
  if(!trendState)return;
  const p=trendState.observed.find(v=>v.month===month);if(!p)return;
  selectedTrendMonth=month;
  const view=recordedView(month,false,trendState.index);
  const selected=$('assets-trend-selected'),detail=$('assets-trend-detail'),change=$('assets-trend-change');
  if(selected)selected.textContent=money(p.snapshot.total);
  if(detail)detail.innerHTML=`<h3>${esc(view.date)}の内訳</h3>`+compositionMarkup(view,false);
  const all=trendState.index?.points||monthlyPoints(),first=[...all.entries()].sort((a,b)=>a[0].localeCompare(b[0]))[0];
  const base=data.startBaseline&&(p.snapshot.manual?data.startBaseline.date.slice(0,7)<=month:data.startBaseline.date<=p.snapshot.date)?data.startBaseline:first?.[0]<=month?first[1]:null;
  if(change){
    const diff=base?p.snapshot.total-base.total:null;
    change.textContent=(diff===null?'比較データなし':signedMoney(diff)+(base.total>0?'（'+(diff>0?'+':'')+(100*diff/base.total).toFixed(1)+'%）':''))+' ・ '+view.date;
    change.classList.toggle('gain',diff!==null&&diff>0);change.classList.toggle('loss',diff!==null&&diff<0);
  }
  const cursor=$('assets-trend-cursor'),dot=$('assets-trend-dot');
  if(cursor){cursor.setAttribute('x1',trendState.x(p.index));cursor.setAttribute('x2',trendState.x(p.index));}
  if(dot){dot.setAttribute('cx',trendState.x(p.index));dot.setAttribute('cy',trendState.y(p.snapshot.total));}
  const svg=$('assets-trend-svg');if(svg)svg.setAttribute('aria-label','資産推移。選択中 '+view.date+' '+money(p.snapshot.total)+'。左右キーで記録を選択できます。');
}
function renderChart(){
  const target=$('assets-chart'),monthsMap=monthlyPoints(),now=today().slice(0,7);
  const range=$('assets-chart-range').value||'12',raw=[...monthsMap.keys()].sort();
  const start=range==='all'?(raw[0]||now):plusMonths(now,-Number(range)+1),months=[];
  for(let m=start;m<=now&&months.length<1200;m=plusMonths(m,1))months.push(m);
  const observed=months.map((month,index)=>({month,index,snapshot:monthsMap.get(month)})).filter(p=>p.snapshot);
  if(!observed.length){trendState=null;target.innerHTML='<div class="empty">表示期間に資産評価額の記録がありません。</div>';if($('assets-trend-selected'))$('assets-trend-selected').textContent='記録なし';if($('assets-trend-change'))$('assets-trend-change').textContent='';if($('assets-trend-detail'))$('assets-trend-detail').innerHTML='';return;}
  const W=680,H=330,L=65,R=19,T=18,B=40;
  const byMonth=new Map();
  for(const records of [data.typeAuto||[],data.typeMonthly||[]])for(const p of records){if(!byMonth.has(p.month))byMonth.set(p.month,new Map());byMonth.get(p.month).set(p.type,p.amount);}
  const index={points:monthsMap,byMonth};
  const views=observed.map(p=>({...p,view:recordedView(p.month,false,index)}));
  const categoryNames=[...new Set(views.flatMap(p=>p.view.groups.map(g=>g.type)))];
  const max=views.reduce((max,p)=>p.view.groups.reduce((m,g)=>Math.max(m,g.amount),Math.max(max,p.snapshot.total)),100)*1.07;
  const x=i=>L+(months.length===1?(W-L-R)/2:i*(W-L-R)/(months.length-1)),y=n=>T+(H-T-B)*(1-n/max);
  function pathOf(points){let prev=-10;return points.map(p=>{const cmd=p.index===prev+1?' L':' M';prev=p.index;return cmd+x(p.index).toFixed(1)+','+y(p.amount).toFixed(1);}).join('');}
  const axes=Array.from({length:5},(_,i)=>{const val=max*i/4,yy=y(val);const label=val>=1e8?(val/1e8).toFixed(1)+'億':val>=1e4?(val/1e4).toFixed(0)+'万':Math.round(val)+'円';return `<line x1="${L}" x2="${W-R}" y1="${yy}" y2="${yy}" stroke="#343646"/><text x="${L-7}" y="${yy+4}" text-anchor="end" fill="#aab0c3" font-size="13">${label}</text>`;}).join('');
  const step=Math.max(1,Math.ceil(months.length/6));
  const ticks=months.map((m,i)=>i%step===0||i===months.length-1?`<text x="${x(i)}" y="${H-12}" text-anchor="${i===0?'start':i===months.length-1?'end':'middle'}" fill="#aab0c3" font-size="14">${m.slice(2).replace('-','/')}</text>`:'').join('');
  const categoryLines=categoryNames.map(type=>{const points=views.flatMap(p=>{const g=p.view.groups.find(g=>g.type===type);return g?[{index:p.index,amount:g.amount}]:[];});return `<path d="${pathOf(points)}" fill="none" stroke="${typeColor(type)}" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"/>${points.map(p=>`<circle cx="${x(p.index)}" cy="${y(p.amount)}" r="2.5" fill="${typeColor(type)}"/>`).join("")}`;}).join('');
  const totalPath=pathOf(observed.map(p=>({index:p.index,amount:p.snapshot.total})));
  target.innerHTML=`<svg id="assets-trend-svg" tabindex="0" viewBox="0 0 ${W} ${H}" role="img" style="width:100%;display:block;touch-action:pan-y"><g>${axes}</g>${categoryLines}<path d="${totalPath}" fill="none" stroke="#f1f2ff" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>${observed.map(p=>`<circle cx="${x(p.index)}" cy="${y(p.snapshot.total)}" r="3" fill="#f1f2ff"/>`).join('')}<line id="assets-trend-cursor" x1="0" x2="0" y1="${T}" y2="${H-B}" stroke="#a5aabe" stroke-width="1.5" stroke-dasharray="5 5"/><circle id="assets-trend-dot" r="6" fill="#101016" stroke="#fff" stroke-width="3"/>${ticks}</svg>`;
  trendState={observed,x,y,W,H,index};
  updateTrendSelection(observed.some(p=>p.month===selectedTrendMonth)?selectedTrendMonth:observed.at(-1).month);
}
function installTrendSelection(){
  const target=$('assets-chart');if(!target)return;
  let pointer=null,startX=0,startY=0,horizontal=false;
  const pick=clientX=>{
    const svg=$('assets-trend-svg');if(!svg||!trendState)return;
    const rect=svg.getBoundingClientRect();if(!rect.width)return;
    const xx=(clientX-rect.left)*trendState.W/rect.width;
    const closest=trendState.observed.reduce((best,p)=>Math.abs(trendState.x(p.index)-xx)<Math.abs(trendState.x(best.index)-xx)?p:best);
    if(closest.month!==selectedTrendMonth)updateTrendSelection(closest.month);
  };
  target.addEventListener('pointerdown',e=>{if(e.button!==undefined&&e.button!==0)return;pointer=e.pointerId;startX=e.clientX;startY=e.clientY;horizontal=false;});
  target.addEventListener('pointermove',e=>{if(e.pointerId!==pointer)return;const dx=Math.abs(e.clientX-startX),dy=Math.abs(e.clientY-startY);if(!horizontal&&dx>7&&dx>dy){horizontal=true;target.setPointerCapture?.(pointer);}if(horizontal)pick(e.clientX);});
  target.addEventListener('pointerup',e=>{if(e.pointerId!==pointer)return;if(horizontal||Math.hypot(e.clientX-startX,e.clientY-startY)<12)pick(e.clientX);pointer=null;horizontal=false;});
  target.addEventListener('pointercancel',()=>{pointer=null;horizontal=false;});
  target.addEventListener('keydown',e=>{if(!trendState||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const arr=trendState.observed,i=arr.findIndex(p=>p.month===selectedTrendMonth);const next=e.key==='Home'?0:e.key==='End'?arr.length-1:Math.max(0,Math.min(arr.length-1,i+(e.key==='ArrowLeft'?-1:1)));updateTrendSelection(arr[next].month);});
  const select=$('assets-portfolio-month');if(select)select.addEventListener('change',()=>{portfolioChoice=select.value;renderPortfolio();});
}
  // The optional starting balance is separate from month-end records.
  function renderLifetime(){
    const amount=$('assets-lifetime-amount'),rate=$('assets-lifetime-rate'),detail=$('assets-lifetime-detail');
    if(!amount||!rate||!detail)return;
    const baseSetting=data.startBaseline||null;
    const points=monthlyPoints();
    const first=[...points.entries()].sort((a,b)=>a[0].localeCompare(b[0]))[0];
    const currentMonth=today().slice(0,7),current=points.get(currentMonth);
    const base=baseSetting||first?.[1];
    const baselineMonth=baseSetting?baseSetting.date.slice(0,7):first?.[0];
    const baseLabel=baseSetting?baseSetting.date:(first?.[1]?.date||'');
    const usable=current&&(data.assets.length>0||current.recorded===true)&&base&&baselineMonth&&(baseSetting?(current.manual?baseSetting.date.slice(0,7)<=currentMonth:baseSetting.date<current.date):baselineMonth<currentMonth);
    for(const node of [amount,rate]){node.classList.toggle('gain',false);node.classList.toggle('loss',false);}
    if(!usable){
      amount.textContent='比較データなし';rate.textContent='';
      detail.textContent=base?'開始時点：'+baseLabel+' ・ '+money(base.total)+'（比較記録が不足）':'開始時点の資産記録がありません';
    }else{
      const diff=current.total-base.total;
      amount.textContent=signedMoney(diff);
      rate.textContent=base.total===0?'増減率：算出不可':(diff>0?'+':'')+(100*diff/base.total).toFixed(1)+'%';
      for(const node of [amount,rate]){node.classList.toggle('gain',diff>0);node.classList.toggle('loss',diff<0);}
      detail.textContent='開始時点：'+baseLabel+' ・ '+money(base.total);
    }
    const label=$('assets-baseline-status');
    if(label)label.textContent=baseSetting?'設定中：'+baseSetting.date+' ／ '+money(baseSetting.total):'未設定（最初の月次記録から自動計算）';
  }
  function installLifetime(){
    const form=$('assets-baseline-form');if(!form)return;
    const date=$('assets-baseline-date'),total=$('assets-baseline-total');
    date.max=today();
    const fill=()=>{date.value=data.startBaseline?.date||'';total.value=data.startBaseline?String(data.startBaseline.total):'';};
    $('assets-baseline-details').addEventListener('toggle',()=>{if($('assets-baseline-details').open){date.max=today();fill();}});
    form.addEventListener('submit',e=>{
      e.preventDefault();
      const value=Number(total.value);
      if(!isDate(date.value)||date.value>=today()||!String(total.value).trim()||!validTotal(value)){notify('本日より前の日付と0円以上の開始時点の資産額を入力してください。');return;}
      const before=copy(data);data.startBaseline={date:date.value,total:value};
      if(commit(before,'開始時点を保存しました。',false))fill();
    });
    $('assets-baseline-clear').addEventListener('click',()=>{
      if(!data.startBaseline)return;
      if(!confirm('開始時点の手動設定を解除して、自動計算に戻しますか？'))return;
      const before=copy(data);data.startBaseline=null;
      if(commit(before,'開始時点の設定を解除しました。',false))fill();
    });
  }
  function validate(obj){
    if(!obj||obj.version!==1||!Array.isArray(obj.assets)||obj.assets.length>1000)throw Error('資産バックアップの形式が不正です。');
    const types=obj.types===undefined?[...DEFAULT_TYPES]:obj.types;
    if(!Array.isArray(types)||types.length<1||types.length>100||
       types.some(t=>typeof t!=='string'||!t.trim()||t.length>40||t!==t.trim())||
       new Set(types).size!==types.length)throw Error('資産種類の設定が不正です。');
    const investmentTypes=obj.investmentTypes===undefined?DEFAULT_INVEST.filter(t=>types.includes(t)):obj.investmentTypes;
    if(!Array.isArray(investmentTypes)||investmentTypes.length>types.length||
       investmentTypes.some(t=>!types.includes(t))||new Set(investmentTypes).size!==investmentTypes.length)
      throw Error('投資種類の設定が不正です。');
    const ids=new Set();
    for(const a of obj.assets){
      if(!a||typeof a.id!=='string'||!/^[\w-]{1,100}$/.test(a.id)||ids.has(a.id)||typeof a.name!=='string'||!a.name.trim()||a.name.length>120||!types.includes(a.type)||!validMoney(a.amount)||!isDate(a.date)||typeof a.note!=='string'||a.note.length>600||!Array.isArray(a.history)||a.history.length>200)throw Error('資産データが不正です。');
      ids.add(a.id);
      for(const h of a.history)if(!h||!isDate(h.date)||!validMoney(h.from)||!validMoney(h.to))throw Error('変更履歴が不正です。');
    }
    const snapshots=obj.snapshots===undefined?[]:obj.snapshots;
    if(!Array.isArray(snapshots)||snapshots.length>1800)throw Error('資産推移の記録形式が不正です。');
    const dates=new Set();
    for(const entry of snapshots){
      if(!entry||!isDate(entry.date)||!validTotal(entry.total)||(entry.recorded!==undefined&&typeof entry.recorded!=='boolean')||dates.has(entry.date))throw Error('資産推移の記録に不正な値があります。');
      dates.add(entry.date);
    }
    const monthlyManual=obj.monthlyManual===undefined?[]:obj.monthlyManual;
    if(!Array.isArray(monthlyManual)||monthlyManual.length>240)throw Error('過去の資産総額の記録が不正です。');
    const manualMonths=new Set();
    for(const p of monthlyManual){
      if(!p||!validMonth(p.month)||!validTotal(p.total)||manualMonths.has(p.month))throw Error('過去の資産総額の形式が不正です。');
      manualMonths.add(p.month);
    }
    for(const a of obj.assets){
      if(a.costBasis===undefined)a.costBasis=null;
      // Preserve legacy principal data without requiring a visible investment-type setting.
       if(a.costBasis!==null&&!validMoney(a.costBasis))throw Error('旧バージョンの保存データが不正です。');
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
    const typeMonthly=obj.typeMonthly===undefined?[]:obj.typeMonthly;
    if(!Array.isArray(typeMonthly)||typeMonthly.length>5000)throw Error('種類別の過去記録が多すぎます。');
    const pairs=new Set();
    for(const p of typeMonthly){
      if(!p||!types.includes(p.type)||!validMonth(p.month)||!validTotal(p.amount))throw Error('種類別の過去記録が不正です。');
      const key=p.type+'\u0000'+p.month;
      if(pairs.has(key))throw Error('種類別の過去記録が重複しています。');
      pairs.add(key);
    }
    const typeAuto=obj.typeAuto===undefined?[]:obj.typeAuto;
    if(!Array.isArray(typeAuto)||typeAuto.length>24000)throw Error('種類別の自動記録が上限を超えています。');
    const autoPairs=new Set();
    for(const p of typeAuto){
      if(!p||!types.includes(p.type)||!validMonth(p.month)||!validTotal(p.amount))throw Error('種類別の自動記録が不正です。');
      const key=JSON.stringify([p.type,p.month]);if(autoPairs.has(key))throw Error('種類別の自動記録が重複しています。');autoPairs.add(key);
    }
    const startBaseline=obj.startBaseline??null;
    if(startBaseline!==null&&(!isDate(startBaseline.date)||!validTotal(startBaseline.total)))throw Error('開始時点の資産記録が不正です。');
    return {version:1,startBaseline:startBaseline===null?null:{date:startBaseline.date,total:startBaseline.total},assets:obj.assets,snapshots:[...snapshots].sort((a,b)=>a.date.localeCompare(b.date)),
      monthlyManual:[...monthlyManual].sort((x,y)=>x.month.localeCompare(y.month)),
      types:[...types],investmentTypes:[...investmentTypes],
      typeMonthly:[...typeMonthly].sort((a,b)=>a.month.localeCompare(b.month)||a.type.localeCompare(b.type,'ja')),typeAuto:[...typeAuto].sort((a,b)=>a.month.localeCompare(b.month)||a.type.localeCompare(b.type,'ja'))};
  }
  let data={version:1,assets:[],snapshots:[],monthlyManual:[],types:[...DEFAULT_TYPES],investmentTypes:[...DEFAULT_INVEST],typeMonthly:[],typeAuto:[]},ready=true;
  function syncTypes(){
    TYPES=[...data.types];
    INVEST.clear();
    for(const t of data.investmentTypes)INVEST.add(t);
  }
  let lastStored=null;
  try{
    lastStored=localStorage.getItem(KEY);if(lastStored!==null)data=validate(JSON.parse(lastStored));
  }catch(err){ready=false;$('assets-warning').hidden=false;console.warn('Asset storage unavailable',err);}
  syncTypes();
  function save(){
    if(!ready)return false;
    try{
      if(localStorage.getItem(KEY)!==lastStored){ready=false;$('assets-warning').hidden=false;return false;}
      const serialized=JSON.stringify(data);localStorage.setItem(KEY,serialized);if(localStorage.getItem(KEY)!==serialized)throw Error();lastStored=serialized;window.dispatchEvent(new Event('finance-personal-saved'));$('assets-warning').hidden=true;return true;
    }catch(err){$('assets-warning').hidden=false;return false;}
  }
  function notify(msg){const t=$('toast');t.textContent=msg;t.hidden=false;setTimeout(()=>{if(t.textContent===msg)t.hidden=true;},3200);}
  function commit(before,msg,shouldRecord=true){
    try{if(shouldRecord)recordSnapshot(before);validate(copy(data));}catch(err){data=before;syncTypes();renderAssets();notify('保存できません：'+err.message);return false;}
    syncTypes();
    if(!save()){data=before;syncTypes();renderAssets();notify('保存できませんでした。保存設定を確認してください。');return false;}
    renderAssets();notify(msg);return true;
  }

  let selectedAssetId='';
  const previousMonth=()=>plusMonths(today().slice(0,7),-1);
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
  const CSV_HEADERS=['資産名','種類','評価額（円）','評価日','メモ'];
  const csvSafeText=s=>{const value=String(s??'');return /^[\s]*[=+\-@]/.test(value)?"'"+value:value;};
  const csvQuote=s=>'"'+csvSafeText(s).replace(/"/g,'""')+'"';
  const csvUnquoteValue=s=>s.startsWith("'")&&/^[\s]*[=+\-@]/.test(s.slice(1))?s.slice(1):s;
  function downloadCSV(){
    const lines=[CSV_HEADERS,...data.assets.map(a=>[a.name,a.type,String(a.amount),a.date,a.note])]
      .map(row=>row.map(csvQuote).join(',')).join('\r\n');
    const blob=new Blob(['\uFEFF'+lines+'\r\n'],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download='資産ノート_一覧_'+today()+'.csv';
    document.body.appendChild(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
    notify('資産一覧のCSVを作成しました。');
  }
  function parseCSV(text,maxRows=1001){
    const rows=[];let row=[],field='',inQuote=false,justClosed=false;
    const pushField=()=>{row.push(field);field='';justClosed=false;};
    const pushRow=()=>{pushField();if(row.some(c=>c.trim()!==''))rows.push(row);row=[];if(rows.length>maxRows)throw Error('CSVの行数が上限を超えています。');};
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(inQuote){
        if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else{inQuote=false;justClosed=true;}}
        else field+=c;
      }else if(c==='"'){
        if(field!==''||justClosed)throw Error('CSVの引用符が不正です。');
        inQuote=true;
      }else if(c===','){pushField();}
      else if(c==='\n'){pushRow();}
      else if(c==='\r'){
        if(text[i+1]==='\n')i++;
        pushRow();
      }else{
        if(justClosed)throw Error('引用符の後に不正な文字があります。');
        field+=c;
      }
    }
    if(inQuote)throw Error('閉じられていないCSVの引用符があります。');
    if(field!==''||row.length)pushRow();
    return rows;
  }
  const parseWholeMoney=value=>/^\d+$/.test(value.trim())?Number(value.trim()):NaN;
  function parseAssetsCSV(text){
    const rows=parseCSV(text.replace(/^\uFEFF/,''));
    if(rows.length<2)throw Error('CSVには見出しと1行以上の資産が必要です。');
    const head=rows.shift().map(x=>x.trim());
    if(new Set(head).size!==head.length)throw Error('CSVの見出しが重複しています。');
    const idx=CSV_HEADERS.map(h=>head.indexOf(h));
    if(idx.some(i=>i<0)||new Set(idx).size!==idx.length)throw Error('必要なCSV列が不足しています。CSV出力したファイルを使用してください。');
    const keys=new Set();
    return rows.map((r,i)=>{
      if(r.length!==head.length)throw Error((i+2)+'行目の列数が一致しません。');
      const val=n=>r[idx[n]];
      const name=csvUnquoteValue(val(0)).trim(),type=csvUnquoteValue(val(1)).trim(),
        amount=parseWholeMoney(val(2)),date=val(3).trim(),note=csvUnquoteValue(val(4));
      if(!name||name.length>120||!TYPES.includes(type)||!validMoney(amount)||!isDate(date)||date>today()||note.length>600)
        throw Error((i+2)+'行目の値が不正です。資産名、種類、金額、日付を確認してください。');
      const key=type+'\u0000'+name.toLocaleLowerCase('ja');
      if(keys.has(key))throw Error((i+2)+'行目の資産名と種類が重複しています。');
      keys.add(key);
      return {name,type,amount,date,note,key};
    });
  }
  function applyAssetsCSV(rows){
    const before=copy(data);
    let additions=0,updates=0;
    const oldMap=new Map();
    for(const a of data.assets){
      const key=a.type+'\u0000'+a.name.toLocaleLowerCase('ja');
      if(oldMap.has(key))throw Error('既存資産に同じ名前・種類の重複があります。CSVの取込前に整理してください。');
      oldMap.set(key,a);
    }
    const occupied=new Set(data.assets.map(a=>a.type));
    for(const r of rows){
      if(oldMap.has(r.key))continue;
      if(occupied.has(r.type))throw Error('「'+r.type+'」は登録済みの種類です。既存資産と同じ名前・種類のCSVを使用してください。');
      occupied.add(r.type);
    }
    if(data.assets.length+rows.filter(x=>!oldMap.has(x.key)).length>1000)
      throw Error('登録できる資産は1000件までです。');
    for(const r of rows){const a=oldMap.get(r.key);if(a&&a.date<=today()&&r.date<a.date)throw Error('「'+a.name+'」のCSV評価日が現在の評価日より古いため、取込を中止しました。');}
    for(const r of rows){
      const a=oldMap.get(r.key);
      if(a){
        updates++;
        if(a.amount!==r.amount){a.history.push({date:r.date,from:a.amount,to:r.amount});if(a.history.length>200)a.history=a.history.slice(-200);}
        Object.assign(a,{name:r.name,type:r.type,amount:r.amount,date:r.date,note:r.note});
      }else{
        additions++;
        data.assets.push({id:uid(),name:r.name,type:r.type,amount:r.amount,date:r.date,costBasis:null,note:r.note,history:[],monthly:[]});
      }
    }
    return {before,additions,updates};
  }


  let selectedType='';
  function renderTypeSettings(){
    $('assets-type-list').innerHTML=TYPES.map(type=>{
      const number=data.assets.filter(a=>a.type===type).length;
      const historyCount=new Set([...data.typeMonthly,...(data.typeAuto||[])].filter(p=>p.type===type).map(p=>p.month)).size;
      const blocked=number>0||historyCount>0||TYPES.length===1;
      return '<div class="asset-type-row"><div><b>'+esc(type)+'</b><div class="tiny muted">'+number+'件の資産・'+historyCount+'か月の過去記録</div>'+
        '</div><div class="asset-type-actions">'+
        '<button type="button" class="btn small soft" data-asset-action="type-rename" data-type="'+esc(type)+'">名前変更</button>'+
        '<button type="button" class="btn small danger" data-asset-action="type-delete" data-type="'+esc(type)+'"'+(blocked?' disabled title="使用中・過去記録のある種類や最後の1種類は削除できません"':'')+'>削除</button></div></div>';
    }).join('');
    if(!TYPES.includes(selectedType))selectedType=TYPES[0];
    const choices=TYPES.map(t=>'<option value="'+esc(t)+'">'+esc(t)+'</option>').join('');
    const select=$('assets-type-history-select');
    if(select.innerHTML!==choices)select.innerHTML=choices;
    select.value=selectedType;
    renderTypeHistory();
  }
  function renderTypeHistory(){
    const type=selectedType;
    const manual=data.typeMonthly.filter(p=>p.type===type).sort((a,b)=>a.month.localeCompare(b.month));
    const current=today().slice(0,7);
    const monthly=new Map((data.typeAuto||[]).filter(p=>p.type===type&&p.month<=current).map(p=>[p.month,{...p,source:'auto'}]));
    for(const p of manual.filter(p=>p.month<current))monthly.set(p.month,{...p,source:'manual'});
    const registered=data.assets.filter(a=>a.type===type);
    if(registered.length)monthly.set(current,{month:current,amount:registered.reduce((sum,a)=>sum+a.amount,0),source:'auto'});
    const range=$('assets-chart-range').value||'12';
    const recordedMonths=[...monthly.keys()].sort();
    const start=range==='all'?(recordedMonths[0]||current):plusMonths(current,-Number(range)+1);
    const slots=[];
    for(let month=start;month<=current&&slots.length<1200;month=plusMonths(month,1))slots.push(month);
    const observed=slots.map((month,i)=>({month,index:i,entry:monthly.get(month)})).filter(x=>x.entry);
    if(!observed.length)$('assets-type-chart').innerHTML='<div class="empty">この期間の種類別評価額はありません。</div>';
    else{
      const values=observed.map(o=>o.entry.amount),lo=Math.min(...values),hi=Math.max(...values);
      const pad=Math.max(100,(hi-lo)*.16,hi*.06),bottom=Math.max(0,lo-pad),top=hi+pad||1;
      const W=680,H=226,L=68,R=16,T=18,B=42;
      const x=i=>L+(slots.length===1?(W-L-R)/2:(W-L-R)*i/(slots.length-1));
      const y=n=>T+(H-T-B)*(1-(n-bottom)/(top-bottom));
      const axis=Array.from({length:4},(_,i)=>{const val=bottom+(top-bottom)*i/3,py=y(val);const label=val>=1e8?(val/1e8).toFixed(1)+'億':val>=1e4?(val/1e4).toFixed(1)+'万':Math.round(val)+'円';return '<line x1="'+L+'" x2="'+(W-R)+'" y1="'+py+'" y2="'+py+'" stroke="#e3edf5"/><text x="'+(L-6)+'" y="'+(py+4)+'" text-anchor="end" font-size="11" fill="#72889e">'+label+'</text>';}).join('');
      const path=observed.map((o,i)=>((i&&o.index===observed[i-1].index+1)?' L':' M')+x(o.index).toFixed(1)+','+y(o.entry.amount).toFixed(1)).join('');
      const ticks=slots.map((m,i)=>i%Math.max(2,Math.ceil(slots.length/7))===0||i===slots.length-1?'<text x="'+x(i)+'" y="'+(H-12)+'" text-anchor="middle" fill="#71869a" font-size="11">'+Number(m.slice(5))+'月</text>':'').join('');
      const dots=observed.map(o=>'<circle cx="'+x(o.index)+'" cy="'+y(o.entry.amount)+'" r="4.5" fill="#1768b5" stroke="white" stroke-width="1.5"><title>'+esc(o.month)+'：'+money(o.entry.amount)+(o.entry.source==='manual'?'（過去の手動入力）':'（現在の登録額）')+'</title></circle>').join('');
      $('assets-type-chart').innerHTML='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(type)+'の種類別資産推移" style="display:block;width:100%;height:auto">'+axis+'<path d="'+path+'" stroke="#1768b5" stroke-width="3" fill="none" stroke-linecap="round"/>'+ticks+dots+'</svg>';
    }
    const sorted=manual.slice().reverse();
    $('assets-type-month-list').innerHTML=sorted.length?sorted.map(p=>'<div class="asset-manual-line"><div><strong>'+esc(p.month)+'</strong><div class="tiny muted">'+money(p.amount)+'</div></div><div class="button-row">'+
      '<button type="button" class="btn small soft" data-asset-action="type-month-edit" data-type="'+esc(type)+'" data-month="'+esc(p.month)+'">編集</button>'+
      '<button type="button" class="btn small danger" data-asset-action="type-month-delete" data-type="'+esc(type)+'" data-month="'+esc(p.month)+'">削除</button>'+
      '</div></div>').join(''):'<p class="help">この種類の過去の月は未登録です。</p>';
  }

function renderSimpleDashboard(){
  const home=$('assets-home-trend'),composition=$('assets-home-composition'),portfolio=$('assets-portfolio-donut');
  if(!home||!composition||!portfolio)return;
  const points=monthlyPoints(),now=today().slice(0,7),start=plusMonths(now,-12);
  const slots=Array.from({length:13},(_,i)=>plusMonths(start,i));
  const observed=slots.map((m,i)=>({m,i,p:points.get(m)})).filter(x=>x.p);
  const base=points.get(start),last=points.get(now);
  const delta=$('assets-home-trend-change');
  delta.textContent=base&&last?signedMoney(last.total-base.total):'';
  delta.classList.toggle('gain',!!(base&&last&&last.total>base.total));
  delta.classList.toggle('loss',!!(base&&last&&last.total<base.total));
  if(!observed.length)home.innerHTML='<div class="empty">資産の記録がありません。</div>';
  else{
    const values=observed.map(x=>x.p.total),lo=Math.min(...values),hi=Math.max(...values),pad=Math.max(100,(hi-lo)*.15,hi*.025),min=Math.max(0,lo-pad),max=hi+pad;
    const W=640,H=170,L=8,R=8,T=12,B=28;
    const x=i=>L+(W-L-R)*i/12,y=n=>T+(H-T-B)*(1-(n-min)/(max-min));
    let line='',area='',segment=[];
    const flush=()=>{if(!segment.length)return;const first=segment[0],last=segment.at(-1);if(segment.length>1)area+=' M'+x(first.i)+','+(H-B)+' '+segment.map(p=>'L'+x(p.i)+','+y(p.p.total)).join(' ')+' L'+x(last.i)+','+(H-B)+' Z';segment=[];};
    for(const p of observed){if(segment.length&&segment.at(-1).i+1!==p.i)flush();line+=(segment.length?' L':' M')+x(p.i)+','+y(p.p.total);segment.push(p);}flush();
    const end=observed.at(-1);
    home.innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="過去12か月の総資産推移" style="width:100%;display:block"><defs><linearGradient id="simpleTrendFill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#8994ff" stop-opacity=".32"/><stop offset="1" stop-color="#8994ff" stop-opacity="0"/></linearGradient></defs><path d="M${L},${T+38} H${W-R} M${L},${T+95} H${W-R}" stroke="#343646" fill="none"/><path d="${area}" fill="url(#simpleTrendFill)"/><path d="${line}" fill="none" stroke="#8994ff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>${observed.map(p=>`<circle cx="${x(p.i)}" cy="${y(p.p.total)}" r="${p===end?5:2.5}" fill="${p===end?'#fff':'#8994ff'}"><title>${esc(p.m)}：${money(p.p.total)}</title></circle>`).join('')}<text x="${L}" y="${H-5}" font-size="15" fill="#969cad">${start.replace('-','/')}</text><text x="${W-R}" y="${H-5}" font-size="15" fill="#969cad" text-anchor="end">${now.replace('-','/')}</text></svg>`;
  }
  const latest=[...monthlyPoints().keys()].sort().at(-1);
  const view=data.assets.length?recordedView(now,true):latest?recordedView(latest):null;
  composition.innerHTML=view?compositionMarkup(view,false):'<div class="empty">資産を登録すると構成を表示します。</div>';
  renderPortfolio();
}
let assetPage='home';
function changeAssetPage(page){
  if(!['home','trend','input','portfolio','settings'].includes(page))return;
  const panels=[...document.querySelectorAll('[data-asset-page]')];if(!panels.length)return;
  assetPage=page;
  panels.forEach(node=>node.hidden=node.dataset.assetPage!==page);
  document.querySelectorAll('[data-asset-nav]').forEach(node=>{const active=node.dataset.assetNav===page;node.classList.toggle('active',active);if(active)node.setAttribute('aria-current','page');else node.removeAttribute('aria-current');});
  const heading=$('asset-page-title');if(heading)heading.textContent={home:'ホーム',trend:'資産推移',input:'資産入力',portfolio:'ポートフォリオ',settings:'設定'}[page];
  if(page==='portfolio')renderPortfolio();
  window.scrollTo(0,0);
}
  function renderAssets(){
    const items=data.assets;
    const currentPoint=monthlyPoints().get(today().slice(0,7));
    $('assets-total').textContent=items.length?money(items.reduce((sum,a)=>sum+a.amount,0)):currentPoint?.recorded===true&&currentPoint.total===0?money(0):'未登録';
    $('assets-count').textContent=items.length+'件';
    compareRender();renderChart();renderHistorical();renderIndividualTrend();renderTypeSettings();renderSimpleDashboard();
    const sorted=[...items].sort((a,b)=>TYPES.indexOf(a.type)-TYPES.indexOf(b.type)||a.name.localeCompare(b.name,'ja'));
    const management=sorted.map(a=>`<article class="item"><div class="item-header"><h3>${esc(a.name)}</h3><strong>${money(a.amount)}</strong></div>
      ${a.note?`<div class="mini-note">${esc(a.note)}</div>`:''}
      <div class="item-actions"><button type="button" class="btn soft small" data-asset-action="edit" data-id="${esc(a.id)}">詳細編集</button><button type="button" class="btn ghost small" data-asset-action="history" data-id="${esc(a.id)}">変更履歴（${a.history.length}）</button><button type="button" class="btn danger small" data-asset-action="delete" data-id="${esc(a.id)}">削除</button></div><div id="asset-history-${esc(a.id)}" hidden></div></article>`).join('');
    const manager=$('assets-manage-list');
    const grouped=TYPES.map(type=>({type,items:sorted.filter(a=>a.type===type)})).filter(g=>g.items.length);
    $('assets-list').innerHTML=grouped.length?grouped.map(g=>`<section class="quick-asset-group"><h2 class="quick-asset-category">${esc(g.type)}</h2>${g.items.map(a=>`<button type="button" class="item quick-asset-card" data-asset-action="quick-edit" data-id="${esc(a.id)}"><span class="quick-asset-info"><strong>${esc(a.name)}</strong><small>前回入力日：${esc(formatQuickDate(a.date))}</small><b>${money(a.amount)}</b></span><span class="simple-chevron" aria-hidden="true">›</span></button>`).join('')}</section>`).join(''):'<div class="card empty">資産はまだ登録されていません。</div>';
    if(manager)manager.innerHTML=management||'<div class="empty">登録済みの資産はありません。</div>';
    else $('assets-list').innerHTML+=management;
    const history=items.flatMap(a=>a.history.map(h=>({name:a.name,...h}))).sort((a,b)=>b.date.localeCompare(a.date));
    $('assets-history').innerHTML=history.length?history.slice(0,50).map(h=>`<div class="asset-history-entry"><strong>${esc(h.name)}</strong><div class="tiny muted">${esc(h.date)}：${money(h.from)} → ${money(h.to)}</div></div>`).join(''):'<div class="empty">金額を変更すると履歴を表示します。</div>';
  }
  function changeMode(next){
    if(next!=='cost'&&next!=='assets')return;
    document.body.classList.toggle('assets-mode',next==='assets');
    document.documentElement?.classList.toggle('assets-mode',next==='assets');
    $('assets-screen').hidden=next!=='assets';
    document.querySelectorAll('[data-mode-view]').forEach(b=>{const yes=b.dataset.modeView===next;b.classList.toggle('active',yes);b.setAttribute('aria-pressed',String(yes));});
    if(next==='assets')changeAssetPage(assetPage);
    else window.scrollTo(0,0);
  }
function formatQuickDate(date){
  if(!isDate(date))return date;
  const d=new Date(date+'T00:00:00Z');
  return date.replace(/-/g,'/')+'（'+'日月火水木金土'[d.getUTCDay()]+'）';
}
function updateQuickViewport(){
  const panel=$('assets-quick-modal');if(!panel||panel.hidden)return;
  const v=window.visualViewport;
  if(v&&v.height>0){panel.style.setProperty('--quick-height',v.height+'px');panel.style.setProperty('--quick-top',Math.max(0,v.offsetTop)+'px');}
}
let quickAssetId='',quickPreviousOverflow='';
function closeQuick(){
  const panel=$('assets-quick-modal');if(!panel||panel.hidden)return;
  $('assets-quick-amount').blur();panel.hidden=true;quickAssetId='';
  document.body.style.overflow=quickPreviousOverflow;
}
function openQuick(id){
  const a=data.assets.find(x=>x.id===id),panel=$('assets-quick-modal');
  if(!a)return;
  if(!panel){openForm(id,true);return;}
  quickAssetId=id;
  $('assets-quick-title').textContent=a.name;
  $('assets-quick-last').textContent='現在の残高：'+money(a.amount);
  const date=$('assets-quick-date');date.value=today();date.max=today();date.min=a.date<=today()?a.date:today();
  $('assets-quick-amount').value='';$('assets-quick-error').textContent='';
  quickPreviousOverflow=document.body.style.overflow;document.body.style.overflow='hidden';panel.hidden=false;updateQuickViewport();
  $('assets-quick-amount').focus();
}
function installQuick(){
  const form=$('assets-quick-form');if(!form)return;
  const panel=$('assets-quick-modal'),amount=$('assets-quick-amount'),date=$('assets-quick-date'),error=$('assets-quick-error');
  const fail=message=>{error.textContent=message;};
  form.addEventListener('submit',e=>{
    e.preventDefault();
    const a=data.assets.find(x=>x.id===quickAssetId);
    if(!a){fail('資産が見つかりません。閉じて選び直してください。');return;}
    const raw=String(amount.value).normalize('NFKC').trim();
    if(!/^(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)$/.test(raw)||!validMoney(Number(raw.replace(/,/g,'')))){fail('0円以上の整数を入力してください。');return;}
    if(!isDate(date.value)||date.value>today()||(a.date<=today()&&date.value<a.date)){fail('前回評価日から本日までの日付を選択してください。');return;}
    const value=Number(raw.replace(/,/g,'')),before=copy(data);
    if(a.amount!==value){a.history.push({date:date.value,from:a.amount,to:value});if(a.history.length>200)a.history=a.history.slice(-200);}
    a.amount=value;a.date=date.value;
    if(commit(before,'資産を更新しました。'))closeQuick();
    else fail('保存できませんでした。再読み込みしてからお試しください。');
  });
  for(const node of [amount,date])node.addEventListener('input',()=>{error.textContent='';});
  panel.addEventListener('click',e=>{if(e.target===panel)closeQuick();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden)closeQuick();});
  if(window.visualViewport){window.visualViewport.addEventListener('resize',updateQuickViewport);window.visualViewport.addEventListener('scroll',updateQuickViewport);}
}
  function openForm(id=null,quick=false){
    const a=id?data.assets.find(a=>a.id===id):null;
    $('assets-modal-title').textContent=a?'資産を編集':'資産を登録';
    $('assets-edit-id').value=a?a.id:'';
    $('assets-type').innerHTML=TYPES.map(t=>`<option value="${esc(t)}">${esc(t)}</option>`).join('');
    $('assets-type').value=a?a.type:TYPES[0];
    $('assets-amount').value=a?a.amount:'';
    $('assets-date').value=a&&!quick&&a.date<=today()?a.date:today();
    $('assets-date').max=today();$('assets-date').min=a&&a.date<=today()?a.date:'';
    $('assets-note').value=a?a.note:'';
    $('assets-modal').hidden=false;document.body.style.overflow='hidden';(a||quick?$('assets-amount'):$('assets-type')).focus();
  }
  function closeForm(){$('assets-modal').hidden=true;document.body.style.overflow='';}
  $('assets-form').addEventListener('submit',e=>{
    e.preventDefault();
    const id=$('assets-edit-id').value,type=$('assets-type').value,
      amount=Number($('assets-amount').value),date=$('assets-date').value,note=$('assets-note').value.trim();
    if(!TYPES.includes(type)||String($('assets-amount').value).trim()===''||!validMoney(amount)||!isDate(date)||date>today()||note.length>600){notify('入力内容を確認してください。');return;}
    const before=copy(data);
    if(id){
      const a=data.assets.find(x=>x.id===id);if(!a){notify('資産が見つかりません。');return;}
      if(date>today()||(a.date<=today()&&date<a.date)){notify('前回評価日から本日までの日付を選択してください。');return;}
      // Keep existing custom names; automatically derived names follow their category.
      const name=a.name===a.type?type:a.name;
      if(type!==a.type&&data.assets.some(x=>x.id!==id&&x.type===type)){notify('同じ種類の資産が登録済みです。既存の資産を更新してください。');return;}
      if(a.amount!==amount){a.history.push({date,from:a.amount,to:amount});if(a.history.length>200)a.history=a.history.slice(-200);}
      Object.assign(a,{name,type,amount,date,note});
    }else{
      if(data.assets.length>=1000){notify('登録件数の上限に達しました。');return;}
      if(data.assets.some(x=>x.type===type)){notify('この種類は登録済みです。資産入力画面から残高を更新してください。');return;}
      data.assets.push({id:uid(),name:type,type,amount,date,note,costBasis:null,history:[],monthly:[]});
    }
    if(commit(before,'資産を保存しました。'))closeForm();
  });
  document.addEventListener('click',e=>{
    const switcher=e.target.closest('[data-mode-view]');if(switcher){changeMode(switcher.dataset.modeView);return;}
    const navigation=e.target.closest('[data-asset-nav], [data-asset-link]');if(navigation){changeAssetPage(navigation.dataset.assetNav||navigation.dataset.assetLink);return;}
    const b=e.target.closest('[data-asset-action]');if(!b)return;
    const act=b.dataset.assetAction,id=b.dataset.id,a=data.assets.find(x=>x.id===id);
    if(act==='type-rename'){
      const old=b.dataset.type;
      if(!TYPES.includes(old))return;
      const entered=prompt('資産の種類の新しい名前を入力してください。',old);
      if(entered===null)return;
      const name=entered.trim();
      if(!name||name.length>40||(name!==old&&TYPES.includes(name))){notify('重複しない40文字以内の名前を入力してください。');return;}
      if(name===old)return;
      const before=copy(data);
      data.types=data.types.map(t=>t===old?name:t);
      data.investmentTypes=data.investmentTypes.map(t=>t===old?name:t);
      data.assets.forEach(a=>{if(a.type===old){if(a.name===old)a.name=name;a.type=name;}});
      data.typeMonthly.forEach(p=>{if(p.type===old)p.type=name;});
      (data.typeAuto||[]).forEach(p=>{if(p.type===old)p.type=name;});
      if(selectedType===old)selectedType=name;
      commit(before,'種類名を変更しました。',false);
    }
    if(act==='type-delete'){
      const type=b.dataset.type;
      if(!TYPES.includes(type))return;
      if(TYPES.length<=1||data.assets.some(a=>a.type===type)||data.typeMonthly.some(p=>p.type===type)||(data.typeAuto||[]).some(p=>p.type===type)){
        notify('使用中・過去記録がある種類、または最後の1種類は削除できません。');return;
      }
      if(!confirm('資産の種類「'+type+'」を削除しますか？'))return;
      const before=copy(data);
      data.types=data.types.filter(t=>t!==type);
      data.investmentTypes=data.investmentTypes.filter(t=>t!==type);
      commit(before,'資産の種類を削除しました。',false);
    }
    if(act==='type-month-edit'){
      const type=b.dataset.type,month=b.dataset.month,p=data.typeMonthly.find(x=>x.type===type&&x.month===month);
      if(p){selectedType=type;$('assets-type-history-select').value=type;$('assets-type-month').value=month;$('assets-type-month-amount').value=p.amount;renderTypeHistory();}
    }
    if(act==='type-month-delete'){
      const type=b.dataset.type,month=b.dataset.month,p=data.typeMonthly.find(x=>x.type===type&&x.month===month);
      if(p&&confirm('「'+type+'」の'+month+'の過去記録を削除しますか？')){
        const before=copy(data);data.typeMonthly=data.typeMonthly.filter(x=>!(x.type===type&&x.month===month));
        commit(before,'種類別の過去記録を削除しました。',false);
      }
    }
    if(act==='new')openForm();
    if(act==='month-edit'){const p=data.monthlyManual.find(x=>x.month===b.dataset.month);if(p){$('assets-month').value=p.month;$('assets-month-total').value=p.total;}}
    if(act==='month-delete'){const p=data.monthlyManual.find(x=>x.month===b.dataset.month);if(p&&confirm('過去'+p.month+'の資産総額の手動記録を削除しますか？')){const before=copy(data);data.monthlyManual=data.monthlyManual.filter(x=>x.month!==p.month);commit(before,'月末資産額の記録を削除しました。',false);}}
    if(act==='asset-month-edit'){const a=data.assets.find(x=>x.id===selectedAssetId),p=a?.monthly.find(x=>x.month===b.dataset.month&&x.source==='manual');if(p){$('assets-individual-month').value=p.month;$('assets-individual-amount').value=p.amount;}}
    if(act==='asset-month-delete'){const a=data.assets.find(x=>x.id===selectedAssetId),p=a?.monthly.find(x=>x.month===b.dataset.month&&x.source==='manual');if(p&&confirm('この資産の'+p.month+'の手動記録を削除しますか？')){const before=copy(data);a.monthly=a.monthly.filter(x=>x.month!==p.month);commit(before,'個別資産の月別記録を削除しました。',false);}}

    if(act==='snapshot'){if(!data.assets.length){notify('資産を登録してから総額を記録してください。');return;}const before=copy(data);commit(before,'本日の資産総額を記録しました。');}
    if(act==='close')closeForm();
    if(act==='edit'&&a)openForm(id);
    if(act==='quick-edit'&&a)openQuick(id);
    if(act==='quick-close')closeQuick();
    if(act==='input-history'){const d=$('assets-input-history');if(d){d.open=!d.open;if(d.open)d.scrollIntoView({block:'nearest'});}}
    if(act==='history'&&a){const panel=$('asset-history-'+id);panel.hidden=!panel.hidden;if(!panel.hidden)panel.innerHTML=`<div class="history"><h4>${esc(a.name)}の変更履歴</h4>${a.history.length?a.history.slice().reverse().map(h=>`<div class="history-entry"><b>${esc(h.date)}</b>${money(h.from)} → ${money(h.to)}</div>`).join(''):'<div class="tiny muted">履歴はありません。</div>'}</div>`;}
    if(act==='delete'&&a&&confirm(`「${a.name}」とその変更履歴を削除しますか？`)){const before=copy(data);data.assets=data.assets.filter(x=>x.id!==id);commit(before,'資産を削除しました。');}
    if(act==='csv-export')downloadCSV();
    if(act==='csv-import')$('assets-csv-import-file').click();
    if(act==='export'){
      const blob=new Blob([JSON.stringify({...data,exportedAt:new Date().toISOString()},null,2)],{type:'application/json;charset=utf-8'});
      const u=URL.createObjectURL(blob),link=document.createElement('a');link.href=u;link.download='資産ノート_バックアップ_'+today()+'.json';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);notify('資産バックアップを作成しました。');
    }
    if(act==='import')$('assets-import-file').click();
  });
  $('assets-csv-import-file').addEventListener('change',async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    if(file.size>2000000){notify('2MB以内のCSVを選んでください。');return;}
    try{
      const bytes=await file.arrayBuffer();
      let text=new TextDecoder('utf-8').decode(bytes);
      if(text.includes('\uFFFD'))text=new TextDecoder('shift_jis').decode(bytes);
      const records=parseAssetsCSV(text);
      const existing=new Set(data.assets.map(a=>a.type+'\u0000'+a.name.toLocaleLowerCase('ja')));
      const additions=records.filter(x=>!existing.has(x.key)).length;
      const changes=records.length-additions;
      if(!confirm('CSVから'+records.length+'件を読み込みます。\n新規：'+additions+'件、更新：'+changes+'件\n既存のほかの資産は削除しません。\n履歴の保全のためJSONバックアップは保存済みですか？'))return;
      const {before}=applyAssetsCSV(records);
      commit(before,'CSVから'+records.length+'件を登録・更新しました。');
    }catch(err){
      alert('CSVを取り込めませんでした。\n'+err.message);
    }
  });
  $('assets-import-file').addEventListener('change',async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    if(file.size>2000000){notify('2MB以内のバックアップを選んでください。');return;}
    try{
      const incoming=validate(JSON.parse(await file.text()));
      if(!confirm(`現在の資産 ${data.assets.length} 件・種類設定・種類別の過去月記録を、バックアップ内の資産 ${incoming.assets.length} 件と設定にすべて置き換えますか？\n現在のデータは先にバックアップしてください。`))return;
      const before=copy(data);data=incoming;syncTypes();
      if(commit(before,'資産を復元しました。',false)){
        if(!$('assets-quick-modal').hidden)closeQuick();
        if(!$('assets-modal').hidden)closeForm();
      }
    }catch(err){alert('資産を復元できませんでした。\n'+err.message);}
  });
  $('assets-modal').addEventListener('click',e=>{if(e.target===$('assets-modal'))closeForm();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('assets-modal').hidden)closeForm();});
  $('assets-chart-range').addEventListener('change',()=>{renderChart();renderIndividualTrend();renderTypeHistory();});
  $('assets-individual-select').addEventListener('change',e=>{selectedAssetId=e.target.value;renderIndividualTrend();});
  $('assets-type-history-select').addEventListener('change',e=>{selectedType=e.target.value;renderTypeHistory();});
  function refreshPastMonth(initialize=false){
    const past=previousMonth();
    for(const id of ['assets-month','assets-individual-month','assets-type-month']){
      const node=$(id);node.max=past;
      if(initialize||!node.value||node.value>past)node.value=past;
    }
  }
  refreshPastMonth(true);
  function refreshAssetDates(){refreshPastMonth();compareRender();renderChart();renderIndividualTrend();renderTypeHistory();renderSimpleDashboard();}
  if(typeof window.addEventListener==='function')window.addEventListener('focus',refreshAssetDates);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshAssetDates();});

  $('assets-type-form').addEventListener('submit',e=>{
    e.preventDefault();
    const name=$('assets-type-new-name').value.trim();
    if(!name||name.length>40||TYPES.includes(name)||TYPES.length>=100){
      notify('種類名は40文字以内・重複なしで登録してください。');return;
    }
    const before=copy(data);
    data.types.push(name);
    if(commit(before,'資産の種類を追加しました。',false)){
      $('assets-type-new-name').value='';
    }
  });
  $('assets-type-month-form').addEventListener('submit',e=>{
    e.preventDefault();
    const type=selectedType,month=$('assets-type-month').value,raw=$('assets-type-month-amount').value;
    const amount=Number(raw);
    if(!TYPES.includes(type)||!validMonth(month)||month>=today().slice(0,7)||String(raw).trim()===''||!validTotal(amount)){
      notify('種類・過去の月・評価額を確認してください。');return;
    }
    const before=copy(data),existing=data.typeMonthly.find(p=>p.type===type&&p.month===month);
    if(existing)existing.amount=amount;
    else{
      if(data.typeMonthly.length>=5000){notify('種類別の過去記録が上限に達しました。');return;}
      data.typeMonthly.push({type,month,amount});
    }
    data.typeMonthly.sort((a,b)=>a.month.localeCompare(b.month)||a.type.localeCompare(b.type,'ja'));
    if(commit(before,month+'の種類別資産額を保存しました。',false))$('assets-type-month-amount').value='';
  });
  $('assets-month-form').addEventListener('submit',e=>{
    e.preventDefault();const month=$('assets-month').value,total=Number($('assets-month-total').value);
    if(!validMonth(month)||month>=today().slice(0,7)||String($('assets-month-total').value).trim()===''||!validTotal(total)){notify('過去の月と有効な資産総額を入力してください。');return;}
    const before=copy(data),existing=data.monthlyManual.find(x=>x.month===month);
    if(existing)existing.total=total;
    else{if(data.monthlyManual.length>=240){notify('登録月数の上限に達しました。');return;}data.monthlyManual.push({month,total});}
    data.monthlyManual.sort((a,b)=>a.month.localeCompare(b.month));
    if(commit(before,month+'の月末資産額を登録しました。',false))$('assets-month-total').value='';
  });
  $('assets-individual-month-form').addEventListener('submit',e=>{
    e.preventDefault();
    const a=data.assets.find(x=>x.id===selectedAssetId),month=$('assets-individual-month').value,amount=Number($('assets-individual-amount').value);
    if(!a||!validMonth(month)||month>=today().slice(0,7)||String($('assets-individual-amount').value).trim()===''||!validMoney(amount)){notify('資産・過去の月・評価額を確認してください。');return;}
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
function installHistoricalCSV(){
  const file=$('history-csv-file');if(!file)return;
  const panel=$('history-csv-panel'),result=$('history-csv-preview'),apply=$('history-csv-apply');
  const initial=$('history-csv-initial');
  const mode=$('history-csv-mode'),dateSel=$('history-csv-date'),labelSel=$('history-csv-label'),amountSel=$('history-csv-amount'),longTarget=$('history-csv-target'),overwrite=$('history-csv-overwrite'),create=$('history-csv-create');
  let rows=[],headers=[],pending=null,reading=false;
  const norm=v=>String(v??'').normalize('NFKC').trim();
  const totalNames=new Set(['総資産','総資産額','資産総額','資産合計','合計','合計額','総額','合計残高','資産残高合計','total','totalassets','totalasset','totalbalance','assetstotal']);
  const canonical=v=>norm(v).toLowerCase().replace(/\s+/g,'').replace(/(?:\(円\)|\[円\]|円|jpy)$/i,'');
  const isTotal=v=>totalNames.has(canonical(v));
  const dateNames=new Set(['日付','年月','年月日','対象月','月','記録日','基準日','評価日','集計日','date','month','datetime','timestamp']);
  const amountNames=new Set(['金額','残高','資産額','評価額','評価額合計','amount','balance','value','assets']);
  const labelNames=new Set(['種類','資産種類','資産名','資産','分類','カテゴリー','カテゴリ','口座','口座名','金融機関','type','category','name','account','asset']);
  const opt=(v,n)=>'<option value="'+esc(v)+'">'+esc(n)+'</option>';
  const colOptions=()=>opt('','選択してください')+headers.map((h,i)=>opt(String(i),h||'列 '+(i+1))).join('');
  const findCol=set=>{const i=headers.findIndex(h=>set.has(canonical(h)));return i<0?'':String(i)};
  function invalidate(){pending=null;apply.disabled=true;result.textContent='設定を確認して「取込内容を確認」を押してください。';}
  function populate(){
    dateSel.innerHTML=labelSel.innerHTML=amountSel.innerHTML=colOptions();
    dateSel.value=findCol(dateNames);
    labelSel.value=findCol(labelNames);
    amountSel.value=findCol(amountNames);
    mode.value=labelSel.value!==''&&amountSel.value!==''?'long':'wide';
    buildMappings();showMode();
    if(initial){initial.disabled=data.assets.length!==0;initial.checked=false;}
    // Recognize the common four-category portfolio export; leave other layouts to manual mapping.
    const standard=['sbi証券','銀行','パチンコ','現金'];
    if(headers.length===6&&dateSel.value!==''&&headers.some(isTotal)&&standard.every(n=>headers.some(h=>canonical(h)===n))){
      create.checked=true;
      headers.forEach((h,i)=>{if(!standard.includes(canonical(h)))return;const node=$('history-csv-map-'+i);if(node&&!node.value)node.value='new:'+h;});
    }
  }
  function showMode(){
    $('history-csv-wide').hidden=mode.value!=='wide';
    $('history-csv-long').hidden=mode.value!=='long';
    invalidate();
  }
  function buildMappings(){
    const dateIndex=dateSel.value;
    const choices=opt('','読み込まない')+opt('total','総資産')+
      TYPES.map(t=>opt('type:'+t,'種類：'+t)).join('')+
      data.assets.map(a=>opt('asset:'+a.id,'個別：'+a.name+'（'+a.type+'）')).join('');
    $('history-csv-mappings').innerHTML=headers.map((h,i)=>{
      if(String(i)===dateIndex)return '';
      return '<div class="field"><label for="history-csv-map-'+i+'">'+esc(h||'列 '+(i+1))+'</label><select class="input" id="history-csv-map-'+i+'">'+choices+(h&&h.length<=40?opt('new:'+h,'新しい種類：'+h):'')+'</select></div>';
    }).join('');
    headers.forEach((h,i)=>{
      if(String(i)===dateIndex)return;
      const node=$('history-csv-map-'+i);if(!node)return;
      const exact=TYPES.find(t=>canonical(t)===canonical(h));
      const matches=data.assets.filter(a=>canonical(a.name)===canonical(h));
      node.value=isTotal(h)?'total':exact?'type:'+exact:matches.length===1?'asset:'+matches[0].id:'';
      node.addEventListener('change',invalidate);
    });
    invalidate();
  }
  function parseDate(raw){
    const v=norm(raw);let m=v.match(/^(\d{4})[-/.年](\d{1,2})(?:[-/.月](\d{1,2})日?)?(?:月)?(?:[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/);
    if(!m)throw Error('日付は YYYY-MM、YYYY/MM/DD、YYYY年M月D日 などで入力してください。');
    const month=m[1]+'-'+m[2].padStart(2,'0');
    if(!validMonth(month))throw Error('存在しない年月です。');
    const day=m[3]?m[3].padStart(2,'0'):null;
    if(day&&!isDate(month+'-'+day))throw Error('存在しない日付です。');
    return {month,order:day?Number(day):32};
  }
  function parseAmount(raw,individual){
    let v=norm(raw);if(!v)return null;
    v=v.replace(/^(?:JPY\s*|¥\s*)/i,'').replace(/\s*(?:円|JPY)$/i,'').trim();
    if(!/^\+?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.0+)?$/.test(v))throw Error('金額は0以上の整数（円）で指定してください。万円単位・負数・小数は変換しません。');
    const n=Number(v.replace(/,/g,''));
    if(!(individual?validMoney(n):validTotal(n)))throw Error('金額が登録範囲外です。');
    return n;
  }
  function plan(){
    if(!rows.length)throw Error('CSVを選んでください。');
    if(dateSel.value==='')throw Error('日付の列を選んでください。');
    if(!ready||localStorage.getItem(KEY)!==lastStored)throw Error('資産データを再読み込みしてください。');
    const di=Number(dateSel.value),long=mode.value==='long';
    const li=Number(labelSel.value),ai=Number(amountSel.value);
    if(long&&(labelSel.value===''||amountSel.value===''||new Set([di,li,ai]).size!==3))throw Error('日付・種類（資産名）・金額の異なる3列を指定してください。');
    const mappings=long?[]:headers.map((h,i)=>({i,d:i===di?'':$('history-csv-map-'+i)?.value||''})).filter(x=>x.d);
    if(!long&&!mappings.length)throw Error('読み込む金額の列を指定してください。');
    const destKeys=mappings.map(x=>x.d.startsWith('new:')?'type:'+norm(x.d.slice(4)):x.d.startsWith('type:')?'type:'+norm(x.d.slice(5)):x.d);
    if(new Set(destKeys).size!==destKeys.length)throw Error('複数の列が同じ登録先です。列の指定を確認してください。');
    const initialize=!!initial?.checked;
    if(initialize&&(data.assets.length!==0||long))throw Error('現在の資産の一括初期登録は、資産0件の横形式CSVのみ対応します。');
    const next=copy(data),newTypes=new Set(),latest=new Map(),seen=new Map();
    const current=today().slice(0,7);let skippedDate=0,blank=0,duplicates=0;
    function resolveType(name){
      const exact=next.types.find(t=>t===name)||next.types.find(t=>norm(t)===norm(name));
      if(exact)return exact;
      if(!create.checked)throw Error('未登録の種類「'+name+'」があります。種類の新規作成を許可してください。');
      if(!name||name.length>40||next.types.length>=100)throw Error('種類名または登録上限を確認してください。');
      next.types.push(name);newTypes.add(name);return name;
    }
    function resolveMappedDestination(dest){
      if(dest.startsWith('new:'))return 'type:'+resolveType(dest.slice(4));
      if(dest.startsWith('type:')&&!next.types.includes(dest.slice(5)))throw Error('種類設定が変更されています。CSVを選び直してください。');
      if(dest.startsWith('asset:')&&!next.assets.some(a=>a.id===dest.slice(6)))throw Error('資産設定が変更されています。CSVを選び直してください。');
      if(dest!=='total'&&!dest.startsWith('type:')&&!dest.startsWith('asset:'))throw Error('登録先を確認してください。');
      return dest;
    }
    // Resolve only columns containing eligible values, preserving blank-column semantics.
    const resolvedColumns=new Map(),resolvedOwners=new Map();
    function resolveWide(entry){
      if(resolvedColumns.has(entry.i))return resolvedColumns.get(entry.i);
      const dest=resolveMappedDestination(entry.d);
      if(resolvedOwners.has(dest)&&resolvedOwners.get(dest)!==entry.i)throw Error('複数の列が同じ登録先です。列の指定を確認してください。');
      resolvedColumns.set(entry.i,dest);resolvedOwners.set(dest,entry.i);return dest;
    }
    function resolveLong(name){
      if(!name)throw Error('種類・資産名が空欄です。');
      if(isTotal(name))return 'total';
      if(longTarget.value==='asset'){
        const found=data.assets.filter(a=>norm(a.name)===norm(name));
        if(found.length!==1)throw Error('個別資産「'+name+'」を一意に特定できません。資産一覧で登録・整理してください。');
        return 'asset:'+found[0].id;
      }
      return 'type:'+resolveType(name);
    }
    for(let i=0;i<rows.length;i++){
      const row=rows[i];
      try{
        const dt=parseDate(row[di]);
        if(dt.month>current||(dt.month===current&&!initialize)){skippedDate++;continue;}
        if(dt.month===current&&(dt.order===32||dt.month+'-'+String(dt.order).padStart(2,'0')>today()))throw Error('現在の資産を登録するには、本日以前の正確な日付が必要です。');
        const entries=long?[{i:ai,d:null}]:mappings;
        const rowDestinations=new Set();
        for(const entry of entries){
          // Skip empty amount cells without creating categories or inventing zero balances.
          if(!norm(row[entry.i])){blank++;continue;}
          const dest=long?resolveLong(norm(row[li])):resolveWide(entry);
          if(rowDestinations.has(dest))throw Error('複数の列が同じ登録先です。列の指定を確認してください。');
          rowDestinations.add(dest);
          const amount=parseAmount(row[entry.i],dest.startsWith('asset:'));
          const key=JSON.stringify([dest,dt.month]),dayKey=JSON.stringify([dest,dt.month,dt.order]);
          if(seen.has(dayKey)){
            if(seen.get(dayKey)!==amount)throw Error('同一日・同一資産の金額が重複して異なります。CSVを整理してください。');
            duplicates++;
          }else seen.set(dayKey,amount);
          const prior=latest.get(key);
          if(!prior||prior.order<dt.order)latest.set(key,{dest,month:dt.month,order:dt.order,amount});
        }
      }catch(err){throw Error('データ行 '+(i+1)+'：'+err.message);}
    }
    let added=0,updated=0,skipped=0;
    const changes=[];
    const currentRows=[...latest.values()].filter(p=>p.month===current);
    let initialCount=0,initialDate='',initialTotal=null;
    if(initialize){
      const total=currentRows.find(p=>p.dest==='total');
      const components=currentRows.filter(p=>p.dest.startsWith('type:'));
      if(!total||!components.length||components.length!==mappings.length-1||components.some(p=>p.order!==total.order)||components.reduce((sum,p)=>sum+p.amount,0)!==total.amount)throw Error('当月の総資産と内訳が同一日付・同一合計になるように全列を指定してください。');
      if(components.some(p=>!validMoney(p.amount)))throw Error('現在の個別資産額が登録上限を超えています。');
      initialDate=current+'-'+String(total.order).padStart(2,'0');initialTotal=total.amount;
      for(const p of components){const type=p.dest.slice(5);next.assets.push({id:uid(),name:type,type,amount:p.amount,date:initialDate,note:'CSVから初期登録',costBasis:null,history:[],monthly:[{month:current,amount:p.amount,source:'auto'}]});changes.push({description:'現在の資産：'+type,month:current,amount:p.amount});}
      initialCount=components.length;
      // No registered assets existed: zero-only current-month points are uninitialized, not balances.
      next.snapshots=next.snapshots.filter(x=>x.date!==initialDate&&!(x.date.slice(0,7)===current&&x.total===0&&x.recorded!==true));
      if(next.snapshots.some(x=>x.date>initialDate&&x.date.slice(0,7)===current))throw Error('CSVより新しい当月記録があるため、初期登録できません。');
      next.snapshots.push({date:initialDate,total:initialTotal,recorded:true});
      next.typeAuto=(next.typeAuto||[]).filter(p=>p.month!==current);
      for(const p of components)next.typeAuto.push({type:p.dest.slice(5),month:current,amount:p.amount});
      changes.push({description:'現在の総資産',month:current,amount:initialTotal});
    }
    for(const p of [...latest.values()].filter(p=>p.month<current).sort((a,b)=>a.month.localeCompare(b.month)||a.dest.localeCompare(b.dest,'ja'))){
      let existing,items,record,description,already=false;
      if(p.dest==='total'){
        items=next.monthlyManual;existing=items.find(x=>x.month===p.month);
        already=next.snapshots.some(x=>x.date.slice(0,7)===p.month);
        record={month:p.month,total:p.amount};description='総資産';
      }else if(p.dest.startsWith('type:')){
        const type=p.dest.slice(5);
        items=next.typeMonthly;existing=items.find(x=>x.type===type&&x.month===p.month);
        already=(next.typeAuto||[]).some(x=>x.type===type&&x.month===p.month);
        record={type,month:p.month,amount:p.amount};description='種類：'+type;
      }else{
        const a=next.assets.find(x=>x.id===p.dest.slice(6));
        items=a.monthly;existing=items.find(x=>x.month===p.month);
        record={month:p.month,amount:p.amount,source:'manual'};description='個別：'+a.name;
      }
      if((existing||already)&&!overwrite.checked){skipped++;continue;}
      if(existing){Object.assign(existing,record);updated++;}
      else{items.push(record);if(already)updated++;else added++;}
      changes.push({description,month:p.month,amount:p.amount});
    }
    // Do not add categories that had no imported records.
    next.types=next.types.filter(t=>!newTypes.has(t)||next.typeMonthly.some(p=>p.type===t)||next.assets.some(a=>a.type===t));
    const normalized=validate(next);
    return {next:normalized,added,updated,skipped,skippedDate,blank,duplicates,changes,initialCount,initialDate,initialTotal,newTypes:normalized.types.filter(t=>newTypes.has(t)),baseline:lastStored,month:current};
  }
  function preview(){
    invalidate();
    try{
      const p=plan();pending=p;
      const summary=['新規 '+p.added+' 件／上書き '+p.updated+' 件／既存を保持 '+p.skipped+' 件',
        '当月・未来の行 '+p.skippedDate+' 件除外／空欄 '+p.blank+' 件除外／同一値の重複 '+p.duplicates+' 件',
        '追加する種類：'+(p.newTypes.join('、')||'なし')];
      if(p.initialCount)summary.unshift('現在の資産：'+p.initialCount+'件・'+money(p.initialTotal)+'（'+p.initialDate+'）を新規登録');
      if(p.changes.length){
        summary.push('取込例（先頭10件）：',...p.changes.slice(0,10).map(x=>x.month+'　'+x.description+'　'+money(x.amount)));
        if(p.changes.length>10)summary.push('ほか '+(p.changes.length-10)+' 件');
      }else summary.push('追加・変更できる過去記録がありません。');
      result.textContent=summary.join('\n');apply.disabled=!p.changes.length;
    }catch(err){result.textContent='確認できません：'+err.message;}
  }
  file.addEventListener('change',async e=>{
    const selected=e.target.files[0];e.target.value='';if(!selected||reading)return;
    reading=true;pending=null;apply.disabled=true;panel.hidden=true;rows=[];headers=[];
    create.checked=false;overwrite.checked=false;if(initial)initial.checked=false;result.textContent='';$('history-csv-filename').textContent='';
    try{
      if(selected.size>8*1024*1024)throw Error('8MB以内のCSVを選択してください。');
      const bytes=await selected.arrayBuffer();let text;
      try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
      catch(err){text=new TextDecoder('shift_jis',{fatal:true}).decode(bytes);}
      const parsed=parseCSV(text.replace(/^\uFEFF/,''),20001);
      if(parsed.length<2)throw Error('見出しとデータ行が必要です。');
      headers=parsed.shift().map(norm);
      if(headers.length>100||headers.some(h=>!h)||new Set(headers).size!==headers.length)throw Error('空欄・重複のない100列以内の見出しが必要です。');
      if(parsed.some(row=>row.length!==headers.length))throw Error('見出しとデータの列数が一致しません。');
      rows=parsed;populate();panel.hidden=false;
      $('history-csv-filename').textContent=selected.name+'（'+rows.length+'行）';
    }catch(err){rows=[];headers=[];result.textContent='CSVを読み込めません：'+err.message;alert(result.textContent);}
    finally{reading=false;}
  });
  dateSel.addEventListener('change',buildMappings);
  mode.addEventListener('change',showMode);
  for(const el of [labelSel,amountSel,longTarget,overwrite,create,initial].filter(Boolean))el.addEventListener('change',invalidate);
  $('history-csv-check').addEventListener('click',preview);
  apply.addEventListener('click',()=>{
    if(!pending||apply.disabled)return;
    const p=pending;
    if(!ready||lastStored!==p.baseline||localStorage.getItem(KEY)!==p.baseline||today().slice(0,7)!==p.month){invalidate();alert('データが変更されたため再確認してください。');return;}
    if(!confirm('過去記録を新規 '+p.added+' 件・上書き '+p.updated+' 件取り込みます。\n'+(p.initialCount?'現在の資産 '+p.initialCount+'件・'+money(p.initialTotal)+' を初期登録します。固定費は変更しません。':'現在の評価額・固定費は変更しません。')+'\n事前の一括バックアップは保存済みですか？'))return;
    if(localStorage.getItem(KEY)!==p.baseline){invalidate();alert('確認中にデータが変更されました。');return;}
    const before=copy(data);data=p.next;
    if(commit(before,'過去の資産データを取り込みました。',false)){
      pending=null;apply.disabled=true;panel.hidden=true;rows=[];headers=[];
      result.textContent='取込完了';
      $('history-csv-filename').textContent='取込完了：過去 '+(p.added+p.updated)+'件'+(p.initialCount?'・現在の資産 '+p.initialCount+'件':'');
    }else invalidate();
  });
}
function installCombinedBackup(){
  const fixed=window.fixedCostBackupBridge;
  const input=$('combined-backup-file');
  if(!fixed||!input)return; // Old cached HTML continues to use separate backup controls.
  const FORMAT='fixed-cost-asset-note';
  const MAX_BYTES=24*1024*1024;
  const buttons=[...document.querySelectorAll('[data-backup-action]')];
  let busy=false,locked=false;
  const setBusy=value=>{busy=value;buttons.forEach(b=>b.disabled=value);};
  function readAssets(){
    if(!ready||localStorage.getItem(KEY)!==lastStored)throw Error('資産データが未読込、または別画面で更新されています。再読み込みしてから保存してください。');
    return validate(copy(data));
  }
  function adoptAssets(next){
    if($('assets-quick-modal')&&!$('assets-quick-modal').hidden)closeQuick();
    if(!$('assets-modal').hidden)closeForm();
    data=next;lastStored=JSON.stringify(next);ready=true;$('assets-warning').hidden=true;
    syncTypes();renderAssets();
  }
  function decode(obj){
    if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error('JSONの形式が正しくありません。');
    if(Object.prototype.hasOwnProperty.call(obj,'format')){
      if(obj.format!==FORMAT||obj.version!==1||!obj.fixedCosts||!obj.assetData)throw Error('一括バックアップの形式が不正です。');
      return {cost:fixed.validate(obj.fixedCosts),asset:validate(obj.assetData)};
    }
    const hasCost=Array.isArray(obj.contracts)||Array.isArray(obj.categories);
    const hasAsset=Array.isArray(obj.assets);
    if(hasCost===hasAsset)throw Error('バックアップの種類を判別できません。');
    return hasCost?{cost:fixed.validate(obj)}:{asset:validate(obj)};
  }
  function saveBoth(next){
    // Validate and serialize all intended data before the first write.
    const writes=[];
    if(next.cost)writes.push({key:fixed.key,value:JSON.stringify(next.cost)});
    if(next.asset)writes.push({key:KEY,value:JSON.stringify(next.asset)});
    for(const item of writes)item.old=localStorage.getItem(item.key);
    if(next.cost)fixed.read();
    if(next.asset)readAssets();
    const done=[];
    try{
      for(const item of writes){
        if(localStorage.getItem(item.key)!==item.old)throw Error();
        localStorage.setItem(item.key,item.value);
        done.push(item);
      }
      for(const item of writes)if(localStorage.getItem(item.key)!==item.value)throw Error();
    }catch(err){
      let rollbackOK=true;
      for(const item of done.reverse()){
        try{
          if(localStorage.getItem(item.key)!==item.value)throw Error();
          if(item.old===null)localStorage.removeItem(item.key);else localStorage.setItem(item.key,item.old);
          if(localStorage.getItem(item.key)!==item.old)throw Error();
        }
        catch(e){rollbackOK=false;}
      }
      if(!rollbackOK){
        locked=true;setBusy(true);
        throw Error('保存に失敗し、元のデータへの復旧も確認できませんでした。アプリを再読み込みし、保存済みのバックアップを確認してください。');
      }
      throw Error('保存に失敗したため、変更を取り消しました。端末の空き容量や保存設定を確認してください。');
    }
    // Only replace in-memory data after all storage writes succeed.
    try{
      if(next.cost)fixed.adopt(next.cost);
      if(next.asset)adoptAssets(next.asset);
    }catch(err){
      alert('データは保存されましたが画面の更新に失敗しました。アプリを再読み込みしてください。');
      locked=true;setBusy(true);window.location.reload();return false;
    }
    return true;
  }
  function download(){
    const backup={format:FORMAT,version:1,exportedAt:new Date().toISOString(),fixedCosts:fixed.read(),assetData:readAssets()};
    const json=JSON.stringify(backup,null,2);
    const blob=new Blob([json],{type:'application/json;charset=utf-8'});
    if(blob.size>MAX_BYTES)throw Error('バックアップが24MBを超えています。');
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download='固定費・資産ノート_一括バックアップ_'+today()+'.json';
    document.body.appendChild(link);
    try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);}
    notify('固定費と資産の一括バックアップを作成しました。ファイルへの保存を確認してください。');
  }
  document.addEventListener('click',e=>{
    const button=e.target.closest('[data-backup-action]');
    if(!button||busy)return;
    if(button.dataset.backupAction==='import'){input.click();return;}
    if(button.dataset.backupAction==='export'){
      try{download();}catch(err){alert('バックアップを作成できませんでした。\n'+err.message);}
    }
  });
  input.addEventListener('change',async e=>{
    const file=e.target.files[0];e.target.value='';if(!file||busy)return;
    setBusy(true);
    try{
      if(file.size>MAX_BYTES)throw Error('24MB以内のJSONファイルを選んでください。');
      const next=decode(JSON.parse((await file.text()).replace(/^\uFEFF/,'')));
      const label=next.cost&&next.asset?'固定費と資産の両方':next.cost?'固定費のみ（資産は変更しません）':'資産のみ（固定費は変更しません）';
      const counts=[next.cost?'契約 '+next.cost.contracts.length+'件':'',next.asset?'資産 '+next.asset.assets.length+'件':''].filter(Boolean).join('・');
      const previousCost=next.cost?localStorage.getItem(fixed.key):null,previousAsset=next.asset?localStorage.getItem(KEY):null;
      if(!confirm(label+'を復元します。\nバックアップ内：'+counts+'\n対象の現在データは、履歴や種類設定も含めて置き換わります。\n復元前の一括バックアップは保存済みですか？'))return;
      if((next.cost&&localStorage.getItem(fixed.key)!==previousCost)||(next.asset&&localStorage.getItem(KEY)!==previousAsset))throw Error('確認中に別画面でデータが変更されました。再読み込みしてから復元してください。');
      if(!saveBoth(next))return;window.dispatchEvent(new Event('finance-personal-saved'));
      if(next.cost&&next.asset)localStorage.removeItem('finance-receiving-v1');notify(label+'の復元が完了しました。');
    }catch(err){alert('復元できませんでした。\n'+err.message);}
    finally{if(!locked)setBusy(false);}
  });

  if($('finance-sync')) {
    const encode=(cost,asset)=>JSON.stringify({format:FORMAT,version:1,fixedCosts:cost,assetData:asset});
    const pristine=encode(fixed.freshState(),validate({version:1,assets:[]}));
    const guard='finance-receiving-v1';
    function readBundle(){
      if(locked||busy||localStorage.getItem(guard)||!$('assets-warning').hidden||!$('storage-warning').hidden)throw Error();
      return encode(fixed.read(),readAssets());
    }
    function normalize(raw){
      const obj=JSON.parse(raw);
      if(obj.format!==FORMAT||obj.version!==1)throw Error();
      const n=decode(obj);
      if(encode(n.cost,n.asset)!==raw)throw Error();
      return raw;
    }
    function canApply(){
      return !locked&&!busy&&!document.querySelector('.modal-overlay:not([hidden]),input:focus,textarea:focus,select:focus') &&
        !document.querySelector('#history-csv-file')?.files?.length;
    }
    function apply(group,raw){
      const next=decode(JSON.parse(normalize(raw))),prior=readBundle();
      if(!canApply())throw Error();
      const key='finance-before-v1';
      localStorage.setItem(key,prior);
      if(localStorage.getItem(key)!==prior||readBundle()!==prior)throw Error();
      localStorage.setItem(guard,'1');
      if(localStorage.getItem(guard)!=='1')throw Error();
      try{if(!saveBoth(next))throw Error()}catch(err){
        if(!locked&&encode(fixed.read(),readAssets())===prior)localStorage.removeItem(guard);
        throw err;
      }
      if(encode(fixed.read(),readAssets())!==raw)throw Error();
      localStorage.removeItem(guard);
    }
    import('./finance-sync-ui.mjs').then(m=>m.mountFinanceSync({
      read:readBundle,validate:normalize,empty:raw=>raw===pristine,canApply,apply
    })).catch(()=>{$('finance-sync-status').textContent='同期機能を読み込めません。端末の記録は保持しています。'});
  }
  setBusy(false);
}
  renderAssets();
  changeMode('assets');
  installCombinedBackup();
  installHistoricalCSV();
  installLifetime();
  installQuick();
  installTrendSelection();
})();

