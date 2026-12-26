'use strict';
// Supabase publishable key only. Access to writes is decided by RLS.
const endpoint='https://cmnjppsnjqqgfuefobdj.supabase.co', apiKey='sb_publishable_kgZbVKBm-e1TKfpiq36wnQ_CNMf72WW';
const prefix='football-v1-'+new URL(endpoint).hostname;
const authKey=prefix+'-auth';
let storage,session,queue=[],syncing=false,busy=0,stamp=0,conflict=false,blocked=false;
let lastCheck='',statusText='Загрузка…',ready=false,flush=Promise.resolve(),version=0;
function setSyncLabel(s=statusText){
 statusText=s;
 const b=$('sync');
 if(!b)return;
 b.textContent=blocked?'Не удалось сохранить · Скачать копию':conflict?'Конфликт версий · Проверить':busy?'Сохраняем…':queue.length?('На телефоне · '+queue.length+' · '+s):s;
 b.classList.toggle('warn',blocked||conflict||!!queue.length)
}
function openStorage(){
 return new Promise((ok,no)=>{
  const r=indexedDB.open(prefix,1);
  r.onupgradeneeded=()=>r.result.createObjectStore('state');
  r.onerror=()=>no(r.error);
  r.onsuccess=()=>{
   storage=r.result;
   const q=storage.transaction('state').objectStore('state').get('current');
   q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)
  }
 })
}
function checkpoint(){
 const copy=structuredClone({db,queue,lastCheck,prepared});busy++;setSyncLabel();
 flush=flush.then(()=>new Promise((ok,no)=>{
  if(!storage||blocked)return no();
  const tx=storage.transaction('state','readwrite'),st=tx.objectStore('state');
  const read=st.get('current');
  read.onsuccess=()=>{
   if((read.result?.version||0)!==version)return tx.abort();
   st.put({...copy,version:version+1},'current')
  };
  tx.oncomplete=()=>{version++;ok()};
  tx.onabort=()=>no(tx.error)
 })).catch(()=>{blocked=true}).finally(()=>{busy--;setSyncLabel()});
 return flush
}
function encode(row,isPlayer){
 const id=n=>db.players[n].id;
 const record={id:row.id,revision:row.rev,operation_id:row.op};
 if(isPlayer)return {...record,display_name:row.name,archived:!!row.archived,position_code:row.role,initial_rating:row.base??DEFAULT_RATING};
 return {...record,draft_manual:null,venue:row.place,started_at:new Date(row.start).toISOString(),ended_at:row.end?new Date(row.end).toISOString():null,
 teams:row.teams.map(t=>t.map(id)),keepers:row.keep.map(p=>p==null?null:id(p)),
 events:row.ev.map(e=>({k:e.k,t:e.t,...(e.fixed?{fixed:true}:{}),...(e.penalty?{penalty:true}:{}),...(e.p==null?{p:null,s:e.s}:{p:id(e.p)}),a:e.a==null?null:id(e.a)}))}
}
function decode(players,matches){
 const ids=new Map(players.map((p,i)=>[p.id,i]));
 function idx(id){if(!ids.has(id))throw Error('missing player');return ids.get(id)}
 const meta=r=>({id:r.id,op:r.operation_id,rev:r.revision});
 return {players:players.map(p=>({...meta(p),name:p.display_name,archived:!!p.archived,role:p.position_code,base:p.initial_rating??DEFAULT_RATING})),
 games:matches.filter(g=>!g.deleted_at&&!g.draft_manual).map(g=>{
  const teams=g.teams.map(t=>t.map(idx)),keep=g.keepers.map(p=>p===null?null:idx(p));
  if(!keep.every((p,i)=>p==null||teams[i].includes(p)))throw Error('keeper');
  const ev=g.events.map(e=>{
   if(!Object.hasOwn(kinds,e.k)||!Number.isSafeInteger(e.t)||e.t<0)throw Error('event');
   if(e.p===null&&['save','keeper'].includes(e.k)&&[0,1].includes(e.s)&&e.a==null)
    return {k:e.k,t:e.t,p:null,a:null,s:e.s};
   const p=idx(e.p),a=e.a==null?null:idx(e.a);
   if(!teams.some(t=>t.includes(p)&&(a==null||t.includes(a))))throw Error('roster');
   return {k:e.k,t:e.t,p,a,...(e.fixed&&e.k==='save'?{fixed:true}:{}),...(e.penalty&&e.k==='goal'?{penalty:true,a:null}:{})}
  });
  return {...meta(g),teams,keep,ev,place:g.venue,start:Date.parse(g.started_at),end:g.ended_at?Date.parse(g.ended_at):0}
 })}
}
async function persist(playerIndex=null,removed=null,restored=null){
 const isPlayer=playerIndex!==null;
 const r=restored??removed??(isPlayer?db.players[playerIndex]:game());
 r.id??=crypto.randomUUID();r.rev=(r.rev||0)+1;r.op=crypto.randomUUID();
 const body=restored?{id:r.id,revision:r.rev,operation_id:r.op,deleted_at:null}:removed?{id:r.id,revision:r.rev,operation_id:r.op,deleted_at:new Date().toISOString()}:encode(r,isPlayer);
 queue.push({table:isPlayer?'football_players':'football_matches',body});
 stamp++;await checkpoint();
 if(blocked)return notify('Ошибка хранения. Скачай копию.');
 notify(removed?'Матч удалён на телефоне':'Сохранено на телефоне');sync()
}
async function api(path,method='GET',body,bearer){
 const headers={apikey:apiKey,'Content-Type':'application/json'};
 if(bearer)headers.Authorization='Bearer '+bearer;
 if(path.startsWith('/rest/')&&method!=='GET')headers.Prefer='return=representation';
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),10500);
 try{
  const res=await fetch(endpoint+path,{method,headers,body:JSON.stringify(body),signal:ctl.signal,cache:'no-store'});
  if(!res.ok)throw Object.assign(Error('request failed'),{code:res.status});
  const data=await res.text();return data?JSON.parse(data):null
 }finally{clearTimeout(timer)}
}
function saveSession(s){
 session=s;admin=!!s;
 try{if(s)localStorage.setItem(authKey,JSON.stringify(s));else localStorage.removeItem(authKey)}catch{}
}
async function loginRequest(data,refresh=false){
 const old=session;
 const token=await api('/auth/v1/token?grant_type='+(refresh?'refresh_token':'password'),'POST',data);
 if(refresh&&session!==old)throw Error('session changed');
 const next={access:token.access_token,refresh:token.refresh_token,until:Date.now()+token.expires_in*1000};
 if(refresh)saveSession(next);
 if(!await api('/rest/v1/rpc/football_can_edit','POST',{},next.access)){
  if(refresh)saveSession(null);
  throw Object.assign(Error('not editor'),{code:403})
 }
 if(refresh&&session!==next)throw Error('session changed');
 saveSession(next)
}
const pinRequest=(action,credential,payload)=>api('/functions/v1/football-pin','POST',{action,credential,payload});
async function enterPin(code){
 const grant=await pinRequest('login',code);
 if(!grant?.token||!(Date.parse(grant.expires)>Date.now()))throw Error('invalid session');
 saveSession({pinSession:grant.token,until:Date.parse(grant.expires)})
}
function expirePin(){
 if(session?.pinSession&&Date.now()>=session.until){
  saveSession(null);
  if($('dlg').open)closeDlg();
  render();if(queue.length)setSyncLabel('Нужен вход')
 }
}
function protect(fn,useEmail=false,login=false){
 if(blocked)return details();
 expirePin();
 if(admin)return fn();
 if(!login)return;
 let mail='';try{mail=localStorage.getItem(prefix+'-mail')||''}catch{}
 const fields=useEmail?
 '<label for="mail">Почта</label><input id="mail" type="email" autocomplete="username" required value="'+esc(mail)+'"><label for="pin">Пароль</label><input id="pin" type="password" autocomplete="current-password" required>':
 '<label for="pin">PIN ведущего</label><input id="pin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" minlength="4" required autocomplete="off" placeholder="4 цифры" style="text-align:center;font-size:23px;padding:13px">';
 modal('Вход ведущего','<form id="login">'+fields+'<p id="err" role="alert"></p><button class="primary" type="submit">Войти</button></form><button class="quiet full" id="switchLogin">'+(useEmail?'Войти по PIN':'Войти по почте')+'</button><p class="note">Войди с интернетом до выезда на поле. Для просмотра вход не нужен.</p>');
 const form=$('login'),other=$('switchLogin');
 other.onclick=()=>protect(fn,!useEmail,true);
 $('pin').focus();
 form.onsubmit=async e=>{
  e.preventDefault();const button=form.querySelector('button');
  if(button.disabled)return;button.disabled=other.disabled=true;button.textContent='Входим…';
  const email=useEmail?$('mail').value.trim():'',value=$('pin').value;$('pin').value='';
  try{
   if(useEmail){
    await loginRequest({email,password:value});
    try{localStorage.setItem(prefix+'-mail',email)}catch{}
   }else await enterPin(value);
   if(form.isConnected&&$('dlg').open){closeDlg();render();if(fn===openSetup){await sync();if(admin&&!$('dlg').open)openSetup();return}fn()}else render();
   if(syncing)refreshAfterLogin=true;else sync()
  }catch(err){
   const el=form.querySelector('#err');
   el.textContent=err.code===403?'У этого аккаунта нет прав ведущего.':err.code===429?(useEmail?'Повтори вход позже.':'Слишком много попыток. Подожди 15 минут или войди по почте.'):err.code===400||err.code===401?(useEmail?'Проверь почту и пароль.':'Неверный PIN.'):err.code>=500?'Сервис входа временно недоступен.':'Нет связи с сервером. Повтори вход позже.';
   button.disabled=other.disabled=false;button.textContent='Войти'
  }
 }
}
function lock(){
 if(!admin)return protect(()=>{},false,true);
 modal('Выйти на этом устройстве?',(queue.length?'<p>Изменения останутся в очереди до следующего входа.</p>':'')+btn('Выйти','signOut()','danger')+btn('Отмена','closeDlg()','secondary'))
}
function signOut(){
 const previous=session;saveSession(null);closeDlg();render();
 if(previous?.pinSession)pinRequest('logout',previous.pinSession).catch(()=>{});
 else if(previous)api('/auth/v1/logout?scope=local','POST',undefined,previous.access).catch(()=>{});
 if(queue.length)setSyncLabel('Нужен вход')
}
async function send({table,body}){
 if(session?.pinSession){
  try{
   const result=await pinRequest(table,session.pinSession,body);
   if(result?.operation_id!==body.operation_id)throw Error('missing receipt');
   return
  }catch(e){if(e.code===409)conflict=true;throw e}
 }
 const url='/rest/v1/'+table,match='?id=eq.'+body.id;
 let result;
 try{
  result=body.revision===1?await api(url,'POST',body,session.access):await api(url+match+'&revision=eq.'+(body.revision-1),'PATCH',body,session.access);
 }catch(e){if(e.code!==409)throw e}
 if(result?.[0]?.operation_id===body.operation_id)return;
 // Lost acknowledgement or concurrent change. Never blindly overwrite.
 const rows=await api(url+match+'&select=operation_id,revision','GET',undefined,session.access);
 if(rows[0]?.operation_id===body.operation_id)return;
 if(rows[0]?.revision===body.revision-1)throw Object.assign(Error('denied'),{code:403});
 conflict=true;throw Error('conflict')
}
function queueDraft(d,remove=false){
 d.id??=crypto.randomUUID();d.rev=(d.rev||0)+1;
 const body={id:d.id,revision:d.rev,operation_id:crypto.randomUUID()};
 if(remove)body.deleted_at=new Date().toISOString();
 else Object.assign(body,{venue:d.place,teams:d.teams,keepers:d.keep,draft_manual:d.manual,
  started_at:new Date().toISOString(),ended_at:null,events:[]});
 queue.push({table:'football_matches',body});stamp++;
 checkpoint().then(()=>{if(!blocked)sync()})
}
function draftFromRow(row){
 if(!row)return null;
 return {id:row.id,rev:row.revision,place:row.venue,teams:row.teams,keep:row.keepers,manual:row.draft_manual}
}
async function readAll(table,sort,bearer){
 const rows=[];
 for(;;){
  const page=await api('/rest/v1/'+table+'?select=*&order='+sort+'&limit=500&offset='+rows.length,'GET',undefined,bearer);
  rows.push(...page);if(page.length<500)return rows
 }
}
let refreshAfterLogin=false;
async function sync(){
 if(syncing||blocked||conflict||!ready)return;
 if(!navigator.onLine)return setSyncLabel('Нет сети');
 syncing=true;setSyncLabel(queue.length?'Отправка…':'Обновляем…');
 try{
  while(queue.length){
   await flush;if(blocked)return;
   if(!session)return setSyncLabel('Нужен вход');
   if(!session.pinSession&&Date.now()>session.until-60000){
    try{await loginRequest({refresh_token:session.refresh},true)}
    catch(e){if(e.code===400)e.code=401;throw e}
   }
   const first=queue[0];await send(first);
   queue.shift();await checkpoint()
  }
  const check=stamp;
  if(!$('dlg').open){
   const reader=session;
   if(reader?.refresh&&Date.now()>reader.until-60000){
    try{await loginRequest({refresh_token:reader.refresh},true)}
    catch(e){if(e.code===400)e.code=401;throw e}
   }
   const viewer=session;
   const reply=viewer?.pinSession?await pinRequest('check',viewer.pinSession,{read:'draft'}):null;
   const [ps,ms]=await Promise.all([readAll('football_players','id'),readAll('football_matches','started_at,id',viewer?.access)]);
   if(viewer!==session)return;
   if(check===stamp&&!queue.length&&!$('dlg').open&&!document.querySelector('input:focus')){
    const next=decode(ps,ms),previous=game()?.id;
    const remote=viewer?.pinSession?reply.draft:ms.find(g=>g.draft_manual&&!g.deleted_at);
    let incoming=prepared;
    if(viewer){
     if(prepared&&!prepared.id){
      // A v10 local draft stays intact if another organizer already made a draft.
      queueDraft(prepared);setSyncLabel('В очереди');return
     }else incoming=draftFromRow(remote);
    }
    const changed=JSON.stringify(db)!==JSON.stringify(next)||JSON.stringify(prepared)!==JSON.stringify(incoming);
    prepared=incoming;
    if(changed){
     db=next;gid=db.games.findIndex(g=>g.id===previous);
     if(gid<0||tab==='field'&&active()>=0&&game()?.end)gid=active()>=0?active():db.games.length-1;
     render()
    }
    const first=!lastCheck;lastCheck=new Date().toISOString();
    if(changed||first)await checkpoint()
   }
  }
  setSyncLabel(queue.length?'В очереди':'Синхронизировано')
 }catch(e){
  if(e.code===401||e.code===403){saveSession(null);if($('dlg').open)closeDlg();render();setSyncLabel('Нужен вход')}
  else setSyncLabel(e.code?'Ошибка '+e.code+' · Повторить':'Нет связи · Повторить')
 }finally{syncing=false;if(refreshAfterLogin||queue.length&&statusText==='В очереди'){refreshAfterLogin=false;sync()}}
}
function details(){
 const msg=blocked?'Не удалось обновить хранилище. Возможно, матч открыт во второй вкладке. Скачай копию перед перезагрузкой.':conflict?'На другом устройстве матч уже изменён. Отправка остановлена. Сохрани копию для сверки перед выбором версии.':'Ожидают отправки: '+queue.length+'. '+(lastCheck?'Последнее обновление в '+clock(Date.parse(lastCheck))+'.':'');
 modal('Данные на телефоне','<p>'+msg+'</p><p id="swinfo"></p>'+
  (!blocked&&!conflict?btn('Обновить','closeDlg();sync()','primary'):'')+
  (admin?btn('Скачать копию JSON','backup()','secondary'):'')+(admin&&conflict?btn('Взять версию сервера','resolveConflict()','danger'):''));
 $('swinfo').textContent=navigator.serviceWorker?.controller?'Интерфейс доступен без сети на этом устройстве.':'Для первого запуска без сети открой приложение с интернетом и дождись загрузки.'
}
function backup(){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({db,queue})],{type:'application/json'}));
 a.download='football-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function resolveConflict(){
 modal('Заменить конфликтующую запись?','<p>Локальные правки этой записи сохранятся отдельной копией на устройстве. В игру попадёт версия сервера.</p>'+btn('Подтвердить','useRemote()','danger')+btn('Назад','details()','secondary'))
}
async function useRemote(){
 if(!conflict||!queue.length||syncing)return;
 try{
  const id=queue[0].body.id;
  const tx=storage.transaction('state','readwrite');
  tx.objectStore('state').put({db,queue},'backup-'+Date.now());
  await new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=no});
  if(prepared?.id===id)prepared=null;
  queue=queue.filter(x=>x.body.id!==id);stamp++;await checkpoint();
  conflict=false;closeDlg();sync()
 }catch{notify('Не удалось создать копию. Правки на месте.')}
}
let updating=false;
async function updateApp(){
 if(updating)return;
 if(!navigator.onLine)return notify('Для обновления нужен интернет');
 if(blocked)return details();
 updating=true;notify('Проверяем обновления…');
 try{
  if('serviceWorker' in navigator){
   const reg=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
   await reg.update();
   const worker=reg.installing||reg.waiting||reg.active;
   if(!worker)throw Error('No worker');
   if(worker.state!=='activated')await new Promise((ok,no)=>{
    const timer=setTimeout(()=>finish(no),25000);
    function finish(fn){clearTimeout(timer);worker.removeEventListener('statechange',check);fn()}
    function check(){
     if(worker.state==='activated')finish(ok);
     else if(worker.state==='redundant')finish(no)
    }
    worker.addEventListener('statechange',check);check()
   })
  }
  await flush;
  if(blocked||busy||$('dlg').open)return notify('Обнови после завершения текущего действия');
  try{sessionStorage.setItem(prefix+'-return',JSON.stringify({tab,id:game()?.id}))}catch{}
  window.location.replace('./?fs='+Date.now())
 }catch{notify('Не удалось обновить FS. Проверь интернет')}
 finally{updating=false}
}
function restoreScreen(){
 try{
  const key=prefix+'-return',s=JSON.parse(sessionStorage.getItem(key));
  sessionStorage.removeItem(key);
  if(!s||!['field','people','games'].includes(s.tab))return;
  tab=s.tab;
  const i=db.games.findIndex(g=>g.id===s.id);
  if(i>=0)gid=i
 }catch{}
}
async function boot(){
 try{
  const saved=await openStorage();
  if(saved){({db,queue,lastCheck,version,prepared=null}=saved)}
  try{session=JSON.parse(localStorage.getItem(authKey));admin=!!(session?.refresh||(session?.pinSession&&session.until>Date.now()));if(!admin)session=null}catch{}
  gid=active()>=0?active():db.games.length-1;restoreScreen();ready=true
 }catch{blocked=true}
 render();setSyncLabel();sync();
 window.addEventListener('online',sync);window.addEventListener('offline',()=>setSyncLabel('Нет сети'));
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){expirePin();sync()}});
 setInterval(()=>{if(!document.hidden){expirePin();sync()}},30000);
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
  reg.update().catch(()=>{});
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
   if(!queue.length&&!busy&&!$('dlg').open&&active()<0)notify('Приложение обновлено. Открой страницу заново.')
  })
 }).catch(()=>{})
}

// Fetch archived matches only on an explicit editor request.
async function showArchive(){
 expirePin();
 if(!admin||!session)return;
 if(blocked||conflict)return details();
 if(!navigator.onLine||queue.length)return notify('Для архива подключись к сети и дождись синхронизации');
 const viewer=session;
 modal('Архив матчей','<p id="archiveLoading">Загружаем игры…</p>');
 try{
  const rows=viewer.pinSession?(await pinRequest('check',viewer.pinSession,{read:'archive'})).archive:
   await readAll('football_matches','deleted_at.desc&deleted_at=not.is.null&draft_manual=is.null',viewer.access);
  if(session!==viewer||!$('dlg').open||!$('archiveLoading'))return;
  const matches=decode(db.players.map(p=>encode(p,true)),rows.filter(r=>r.deleted_at&&!r.draft_manual).map(r=>({...r,deleted_at:null}))).games;
  modal('Архив матчей',matches.map((g,i)=>
   '<div class="stat section"><h3 class="member-name">'+esc(g.place)+' · '+tally(g).sc.join(' : ')+'</h3><small>'+
   new Date(g.start).toLocaleDateString('ru')+' · '+clock(g.start)+(g.end?' — '+clock(g.end):' · Не завершён')+'</small>'+
   '<button class="secondary" id="recover-'+i+'">Восстановить</button></div>').join('')||'<p>Архив пуст</p>');
  matches.forEach((g,i)=>$('recover-'+i).onclick=()=>{
   if(!admin||session!==viewer)return;
   if(!g.end&&active()>=0)return modal('Идёт другой матч','<p>Сначала заверши текущую игру.</p>');
   modal('Вернуть матч?','<h3 class="member-name">'+esc(g.place)+' · '+tally(g).sc.join(' : ')+'</h3><p>'+
    (g.end?'Игра вернётся в историю. Статистика пересчитается.':'Матч снова станет текущим. Таймер продолжится с исходного времени старта.')+
    '</p><button id="recoverMatch" class="primary">Вернуть матч</button>'+btn('Отмена','closeDlg()','secondary'));
   $('recoverMatch').onclick=()=>{
    if(!admin||viewer!==session||!$('dlg').open||db.games.some(m=>m.id===g.id))return;
    protect(()=>{
     const previous=game();
     db.games.push(g);db.games.sort((a,b)=>a.start-b.start);
     gid=g.end&&previous?db.games.indexOf(previous):db.games.indexOf(g);
     if(!g.end)tab='field';
     closeDlg();persist(null,null,g);render()
    })
   }
  })
 }catch(e){
  if(viewer!==session||!$('dlg').open)return;
  if(e.code===401||e.code===403){saveSession(null);closeDlg();render();notify('Войди снова через кнопку вверху');return}
  modal('Архив матчей','<p>Не удалось загрузить игры. Проверь связь и синхронизацию.</p>'+btn('Повторить','showArchive()','secondary'))
 }
}
