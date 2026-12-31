import {issue,invite,credentials} from './finance-provision.mjs';
import {connect} from './finance-device-sync.mjs';

const rsa={name:'RSA-OAEP',hash:'SHA-256'},groups=['bundle'];
const labels={bundle:'固定費・資産'};
const b64=b=>{let s='',a=new Uint8Array(b);for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s)};
const un64=x=>{if(typeof x!=='string'||x.length>2048)throw Error();return Uint8Array.from(atob(x),c=>c.charCodeAt(0))};
const fingerprint=async raw=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)).slice(0,8),n=>n.toString(16).padStart(2,'0')).join('').match(/.{4}/g).join(' ');
function idb(key,value){
 return new Promise((ok,fail)=>{
  const req=indexedDB.open('finance-note-device-v1',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('keys');
  req.onerror=req.onblocked=()=>fail(Error());
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('keys',value?'readwrite':'readonly'),s=tx.objectStore('keys');
   const q=value?s.add(value,key):s.get(key);
   tx.oncomplete=()=>{db.close();ok(q.result)};
   tx.onabort=()=>{db.close();fail(Error())};
  };
 });
}
async function device(create){
 let pair=await idb('pair');
 if(!pair&&create){
  await idb('pair',await crypto.subtle.generateKey({...rsa,modulusLength:3072,publicExponent:new Uint8Array([1,0,1])},false,['wrapKey','unwrapKey']));
  pair=await idb('pair');
 }
 if(!pair||pair.privateKey.extractable)throw Error();
 const raw=await crypto.subtle.exportKey('spki',pair.publicKey);
 return {pair,raw,number:await fingerprint(raw)};
}
function download(name,data){
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
 a.href=url;a.download=name+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
async function loadFile(input){
 const f=input.files[0];if(!f||f.size>4096)throw Error();return JSON.parse(await f.text());
}
const flag='finance-note-auto-v1';
export async function mountFinanceSync(app){
 const $=id=>document.getElementById(id),status=$('finance-sync-status');
 let sessions=[],results={},info,record,identity,starting=false,timer;
 const read=group=>app.validate(app.read(group),group);
 const empty=(raw,group)=>app.empty(raw);
 const explain={waiting:'元の端末からの保存待ち',same:'同期済み',sent:'送信・再確認済み',received:'受信・保存済み',editing:'入力画面を閉じると再確認します',conflict:'両端末で変更あり・停止',review:'内容の違い・全件削除・送信未確認のため停止',missing:'保存版が見つかりません',rollback:'保存版の不整合・停止',blocked:'通信・保存・データの検査で停止',unconfirmed:'送信結果を確認できません',changed:'変更を再確認します',size:'1版の容量上限を超えています',limit:'保存容量上限・停止',denied:'登録IDの承認待ち','local-unconfirmed':'端末保存の確認ができません'};
 function failure(){status.textContent='処理できませんでした。元のデータ・控えを残してください。'}
 let checks=0, candidate=null, offered=null;
 const run=$('finance-sync-run');
 function eligible(raw){
  const {fixedCosts:f,assetData:a}=JSON.parse(raw);
  return f.contracts.length===1 && !a.assets.length && !a.snapshots.length &&
    !a.monthlyManual.length && !a.typeMonthly.length && !a.typeAuto.length && a.startBaseline==null;
 }
 function reviewReason(g){
  try{
   const prefix='finance-note-sync-v1:'+info.channel+':'+g;
   const pending=localStorage.getItem(prefix+':pending');
   if(pending!==null&&pending!=='false')return '前回の送信結果を確認できないため停止しました。';
   if(!record.seed&&localStorage.getItem(prefix+':base')===null){
    const raw=read(g);
    if(empty(raw,g))return '初回受信は未完了です。確認画面で取り込みを許可しなかった場合は、今すぐ確認を押してください。';
    const {fixedCosts:f,assetData:a}=JSON.parse(raw);
    const n=a.snapshots.length+a.monthlyManual.length+a.typeMonthly.length+a.typeAuto.length+Number(a.startBaseline!=null);
    if(eligible(raw)){
     offered=raw;run.textContent='iPhoneの保存版を確認';
     return 'この端末の契約1件を保護しています。先に一括バックアップを保存してください。保存版の件数を確認してから取り込めます。';
    }
    const counts='この端末に契約'+f.contracts.length+'件・資産'+a.assets.length+'件・推移や開始記録'+n+'件。';
    return counts+(n||f.contracts.length||a.assets.length?'記録を保護するため初回受信を停止しました。':'設定が初期状態と異なるため初回受信を停止しました。')+' 上書きしていません。';
   }
  }catch{}
  return '保存内容または送信状態を確認できないため停止しました。';
 }
 function render(){
  offered=candidate=null;
  if(sessions.length)run.textContent='今すぐ確認';
  $('finance-approval').hidden=true;status.textContent=(checks?'再確認 '+checks+'回目　':'')+groups.map(g=>labels[g]+'　'+(results[g]==='review'?reviewReason(g):explain[results[g]]||'確認中')).join(' / ');
  $('finance-invite-section').hidden=!groups.every(g=>['same','sent','received'].includes(results[g]));
 }
 async function show(){
  record=await idb('session');if(!record)return;
  identity=await device(false);
  info=await credentials(record,identity.pair);
  $('finance-sync-code').textContent=info.channel;
  $('finance-sync-new').hidden=true;$('finance-sync-known').hidden=false;
  $('finance-approval').hidden=!record.seed;
  status.textContent='この画面の同期は停止中です。';
 }
 function refresh(){
  if(!sessions.length)return;
  clearTimeout(timer);
  timer=setTimeout(()=>sessions.forEach(s=>s.refresh()),180);
 }
 function stop(){
  candidate=null;clearTimeout(timer);sessions.forEach(s=>s.stop());sessions=[];
  localStorage.setItem(flag,'off');
  if(localStorage.getItem(flag)!=='off')throw Error();
  $('finance-sync-stop').hidden=true;$('finance-sync-run').textContent='同期を開始';
  $('finance-invite-section').hidden=true;
  status.textContent='この画面の同期を停止しました。端末・保存先の記録は残っています。';
 }
 async function start(){
  if(sessions.length){
   clearTimeout(timer);
   if(offered&&!record.seed){
    const raw=read('bundle');
    candidate=raw===offered&&eligible(raw)?raw:null;
   }
   checks++;
   status.textContent='再確認 '+checks+'回目　保存先を確認中です…';
   for(const session of sessions)await session.refresh();
   return;
  }
  if(starting)return;
  starting=true;
  try{
   if(!info)throw Error();
   const active=localStorage.getItem(flag)===info.channel;
   if(!active&&!confirm('固定費・資産・履歴・メモを端末で暗号化し、Supabaseの本人用保存先へ保存します。元の端末の控えを保存しましたか？'))return;
   groups.forEach(read);
   localStorage.setItem(flag,info.channel);
   if(localStorage.getItem(flag)!==info.channel)throw Error();
   checks=0;results={};render();
   $('finance-sync-stop').hidden=false;$('finance-sync-run').textContent='今すぐ確認';
   // Stream-specific revision, AEAD context and backup. A write failure in one cannot erase another.
   for(const group of groups){
    const prefix='finance-note-sync-v1:'+info.channel+':'+group;
    const get=k=>localStorage.getItem(prefix+k);
    function set(k,value){
     const raw=JSON.stringify(value);localStorage.setItem(prefix+k,raw);
     if(get(k)!==raw)throw Error('state');
    }
    const session=connect({key:info.key,channel:info.channel+':'+group,relay:info.relay(group),
     empty:raw=>empty(raw,group)||(candidate===raw&&!record.seed&&get(':base')===null&&read(group)===candidate),validate:raw=>app.validate(raw,group),
     notify(result){results[group]=result;render()},
     local:{
      seed:record.seed,
      read(){if(localStorage.getItem(flag)!==info.channel)throw Error();return read(group)},
      canApply:()=>localStorage.getItem(flag)===info.channel&&app.canApply(),
      acceptFirst:remote=>{
       const prior=read(group);
       if(empty(prior,group))return confirm(labels[group]+'を、この画面の空のデータへ取り込みますか？');
       if(prior!==candidate||record.seed||!eligible(prior)||get(':base')!==null)return false;
       candidate=null;
       const c=remote.fixedCosts.contracts.length,a=remote.assetData.assets.length;
       if(!c&&!a)return false;
       return confirm('iPhoneの保存版：契約'+c+'件・資産'+a+'件。\nこの端末の契約1件と設定を保存版で置き換えます。受信直前の控えはこの端末に残ります。\n一括バックアップを保存し、件数を確認しましたか？ OKで取り込みます。');
      },
      apply:raw=>app.apply(group,raw),
      pending:()=>get(':pending')!==null&&get(':pending')!=='false',
      setPending:v=>set(':pending',v),
      base(){
       const raw=get(':base');if(raw===null)return null;
       const b=JSON.parse(raw);
       if(!Number.isSafeInteger(b.rev)||b.rev<1||typeof b.hash!=='string'||b.hash.length!==44)throw Error('state');
       return b;
      },mark:b=>set(':base',b)
     }
    });
    sessions.push(session);
   }
   // Run each stream once. Subsequent edits and focus events are coalesced.
   for(const session of sessions)await session.refresh();
  }catch{sessions.forEach(s=>s.stop());sessions=[];failure()}finally{starting=false}
 }
 function task(id,fn){
  $(id).onclick=async function(){if(this.disabled)return;this.disabled=true;try{await fn()}catch{failure()}finally{this.disabled=false}};
 }
 task('finance-prepare',async()=>{
  // Must be the existing data-bearing installation, never an empty dashboard copy.
  if(groups.every(g=>empty(read(g),g))){status.textContent='以前のデータが見えるホーム画面から始めてください。';return;}
  if(!confirm('元のホーム画面とバックアップを残したまま、登録IDを作りますか？ この操作ではデータを送信しません。'))return;
  const {pair}=await device(true);await idb('session',{...await issue(pair.publicKey),seed:true});await show();
 });
 task('finance-card',async()=>{
  const d=await device(true);
  $('finance-card-number').textContent='照合番号　'+d.number;
  download('finance-device',{type:'finance-device-v1',pub:b64(d.raw)});
  status.textContent='登録ファイルを元の端末へ渡してください。';
 });
 task('finance-sync-backup',()=>{
  const raw=localStorage.getItem('finance-before-v1');
  if(!raw){status.textContent='受信前の控えはまだありません。';return}
  download('finance-before',JSON.parse(app.validate(raw)));
 });
 task('finance-sync-run',start);
 task('finance-sync-stop',stop);
 task('finance-pick-card',()=>{$('finance-card-file').value='';$('finance-card-file').click()});
 $('finance-card-file').onchange=async()=>{
  try{
   const p=await loadFile($('finance-card-file'));if(p.type!=='finance-device-v1')throw Error();
   const raw=un64(p.pub),key=await crypto.subtle.importKey('spki',raw,rsa,false,['wrapKey']);
   if(key.algorithm.modulusLength!==3072)throw Error();
   const number=await fingerprint(raw);
   if(!confirm('相手の照合番号と一致しますか？\n'+number+'\n自分の端末の番号と比較してください。'))return;
   const wrapped=await invite(record,identity.pair,key);
   download('finance-invite',{type:'finance-invite-v1',number,auth:b64(wrapped.auth),content:b64(wrapped.content)});
   status.textContent='招待ファイルを相手の端末の固定費・資産ノートで開いてください。';
  }catch{failure()}
 };
 task('finance-join',()=>{$('finance-invite-file').value='';$('finance-invite-file').click()});
 $('finance-invite-file').onchange=async()=>{
  try{
   const p=await loadFile($('finance-invite-file')),d=await device(false);
   if(p.type!=='finance-invite-v1'||p.number!==d.number)throw Error();
   const rec={seed:false,auth:un64(p.auth),content:un64(p.content)};
   const c=await credentials(rec,d.pair);
   if(!confirm('元の端末の登録IDと一致しますか？\n'+c.channel))return;
   await idb('session',rec);await show();
  }catch{failure()}
 };
 for(const event of ['pageshow','focus','online','finance-personal-saved','finance-editor-closed'])window.addEventListener(event,refresh);
 try{await show();if(info&&localStorage.getItem(flag)===info.channel)await start()}catch{failure()}
}
