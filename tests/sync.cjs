const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {indexedDB}=require('fake-indexeddb');
const crypto=require('node:crypto').webcrypto;
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const app=html.match(/<script>([\s\S]+?)<\/script>/)[1];
const cloud=fs.readFileSync(__dirname+'/../cloud.js','utf8');
const nodes={};
const doc={getElementById(id){return nodes[id]??={classList:{toggle(){}},style:{},close(){this.open=false},showModal(){this.open=true},focus(){}}},querySelector(){return null},addEventListener(){}};
const context=vm.createContext({console,assert,crypto,URL,document:doc,navigator:{onLine:false},window:{scrollTo(){},addEventListener(){}},localStorage:{getItem(){},setItem(){}},structuredClone,indexedDB,setInterval(){},setTimeout(){},clearTimeout(){}});
vm.runInContext(app+'\n'+cloud,context);
vm.runInContext(`
(async()=>{
 await boot();
 assert(ready);assert.equal(db.players.length,0);
 admin=true;session={access:'test',until:Date.now()+1000000};
 for(const n of ['Первый Игрок','Второй Игрок']){
  db.players.push({name:n,base:null,role:0});await persist(db.players.length-1)
 }
 db.games.push({start:Date.now(),end:0,place:'Field',keep:[0,1],teams:[[0],[1]],ev:[]});gid=0;
 await persist();
 game().ev.push({k:'goal',t:0,p:0,a:null});game().end=Date.now();await persist();
 assert.equal(queue.length,4);
 const saved=await openStorage();assert.equal(saved.queue.length,4);assert.equal(saved.db.games[0].ev.length,1);
 let lost=true;
 const remote={football_players:[],football_matches:[]};
 api=async(path,method='GET',body)=>{
  const table=path.split('/').pop().split('?')[0];const rows=remote[table];
  if(method==='POST'){
   if(rows.some(r=>r.id===body.id))throw {code:409};
   rows.push(body);if(lost){lost=false;throw Error('ack lost')};return [body]
  }
  if(method==='PATCH'){
   const i=rows.findIndex(r=>r.id===body.id);
   if(rows[i].revision+1!==body.revision)return [];
   rows[i]={...rows[i],...body};return [body]
  }
  return rows
 };
 navigator.onLine=true;
 await sync();assert.equal(queue.length,4);
 await sync();assert.equal(queue.length,0);
 assert.equal(remote.football_players.length,2);
 assert.equal(remote.football_matches.length,1);
 assert.equal(remote.football_matches[0].revision,2);
 assert.equal(tally(game()).sc[0],1);
 assert.equal((await openStorage()).queue.length,0);
 navigator.onLine=false;
 const originalID=db.players[0].id,oldGame=JSON.stringify(game()),oldRating=totals()[0].rate;
 admin=false;profile(0);assert(!$('sheet').innerHTML.includes('Изменить позицию'));
 $('profilePosition').value='2';savePosition(0);
 assert.equal(db.players[0].role,0);
 admin=true;profile(0);assert($('sheet').innerHTML.includes('Изменить позицию'));
 editPosition(0);$('profilePosition').value='2';savePosition(0);await flush;closeDlg();
 assert.equal(queue.length,1);assert.equal(queue[0].body.id,originalID);
 assert.equal(queue[0].body.position_code,2);assert.equal(queue[0].body.revision,2);
 assert.equal((await openStorage()).db.players[0].role,2);
 assert.equal(db.players[1].role,0);assert.equal(JSON.stringify(game()),oldGame);
 assert.equal(totals()[0].rate,oldRating);
 navigator.onLine=true;await sync();
 assert.equal(queue.length,0);assert.equal(remote.football_players[0].position_code,2);
 assert.equal(remote.football_players[1].position_code,0);
 console.log('Editor-only position change, offline persistence and sync PASS');
 // A rename keeps the same UUID and never edits a match or creates a new player.
 navigator.onLine=false;tab='people';admin=false;
 assert(!playersView().includes('class="rename"'));
 editName(0);assert(!$('dlg').open);
 admin=true;assert(playersView().includes('class="rename"'));
 const input=$('renameInput'),submit=()=>$('renameForm').onsubmit({preventDefault(){}});
 input.setCustomValidity=err=>{input.error=err};input.reportValidity=()=>{};
 $('playerSearch').value='Первый';
 $('roster').children=[{style:{},querySelector(){return {textContent:db.players[0].name}}}];
 editName(0);
 assert($('sheet').innerHTML.includes('value="Первый Игрок"'));
 input.value='  Один  ';submit();assert(input.error);assert.equal(queue.length,0);
 input.value='второй   ИГРОК';submit();assert(input.error);assert.equal(queue.length,0);
 input.value=' Первый   Игрок ';submit();assert.equal(queue.length,0);assert(!$('dlg').open);
 editName(0);input.value='  Новый   Двойное  Имя ';submit();await flush;
 assert.equal($('playerSearch').value,'Новый Двойное Имя');
 assert.equal(db.players[0].name,'Новый Двойное Имя');
 assert.equal(db.players[0].role,2);assert.equal(db.players.length,2);
 assert.equal(queue.length,1);assert.equal(queue[0].body.id,originalID);
 assert.equal(queue[0].body.display_name,db.players[0].name);
 assert.equal(queue[0].body.revision,3);assert.equal(JSON.stringify(game()),oldGame);
 assert.equal((await openStorage()).db.players[0].name,'Новый Двойное Имя');
 assert(matchView().includes('Новый Двойное Имя'));
 assert.equal(totals()[0].rate,oldRating);assert.equal(totals()[0].goal,1);
 navigator.onLine=true;await sync();assert.equal(queue.length,0);
 assert.equal(remote.football_players[0].display_name,'Новый Двойное Имя');
 assert.equal(remote.football_players[0].id,originalID);
 assert.equal(JSON.stringify(game()),oldGame);
 profile(0);assert($('sheet').innerHTML.includes('Изменить имя'));
 navigator.onLine=false;editName(0,true);input.value='Новый <Имя>';submit();await flush;
 assert($('sheet').innerHTML.includes('Карточка игрока'));
 assert(!$('sheet').innerHTML.includes('<Имя>'));closeDlg();navigator.onLine=true;await sync();
 tab='field';console.log('Name edit from list and profile, validation, history and offline sync PASS');
 navigator.onLine=false;admin=false;profile(0);assert(!$('sheet').innerHTML.includes('Удалить игрока'));closeDlg();
 admin=true;askRemovePlayer(0);$('reviewPlayer').onclick();assert(!db.players[0].archived);closeDlg();
 askRemovePlayer(0);$('reviewPlayer').onclick();$('removePlayer').disabled=false;$('removePlayer').onclick();await flush;
 assert(!rosterIds().includes(0));assert(!playersView().includes(nm(0)));
 assert((await openStorage()).db.players[0].archived);
 assert.equal(JSON.stringify(game()),oldGame);assert.equal(totals()[0].rate,oldRating);
 navigator.onLine=true;await sync();assert(remote.football_players[0].archived);
 navigator.onLine=false;restorePlayer(0);await flush;navigator.onLine=true;await sync();
 assert(rosterIds().includes(0));assert(!remote.football_players[0].archived);
 assert.equal(db.players[0].id,originalID);assert.equal(totals()[0].goal,1);
 console.log('Offline archive, cancellation, restore, history and rating PASS');
 const fixture={teams:[[0],[1]],keep:[null,1],ev:[{k:'save',p:null,s:0,a:null,t:2}],start:Date.now(),end:Date.now()+5000,place:'Field'};
 db.games.push(fixture);gid=1;
 navigator.onLine=false;await persist();
 assert.equal(queue[0].body.keepers[0],null);
 assert.equal(queue[0].body.events[0].s,0);
 const penalty=decode(remote.football_players,[encode({...fixture,ev:[{k:'goal',penalty:true,t:3,p:0,a:null}]},false)]).games[0];
 assert(penalty.ev[0].penalty);assert.equal(penalty.ev[0].a,null);assert.equal(tally(penalty).stats[0].goal,1);
 const restored=decode(remote.football_players,[queue[0].body]).games[0];
 assert.equal(tally(restored).saves[0],1);assert.equal(tally(restored).stats[0].save,0);
 assert.throws(()=>decode(remote.football_players,[{...queue[0].body,events:[{k:'save',p:null,t:1,s:2}]}]));
 askDelete(1);$('reviewDelete').onclick();$('confirmDelete').disabled=false;$('confirmDelete').onclick();await flush;
 const offline=await openStorage();assert.equal(offline.queue.length,2);
 assert(offline.queue[1].body.deleted_at);assert.equal(offline.db.games.length,1);
 navigator.onLine=true;await sync();assert.equal(queue.length,0);
 assert(remote.football_matches[1].deleted_at);assert.equal(db.games.length,1);
 assert.equal(game().id,remote.football_matches[0].id);
 admin=false;
 for(const view of [matchView,playersView,historyView]){
  assert(!/modify[(]|setup[(]|addPlayer[(]|askDelete[(]|showArchive[(]|class="rate"/.test(view()))
 }
 profile(0);assert(!/Войти|рейтинг|Изменить/i.test($('sheet').innerHTML));closeDlg();
 setup();assert(!$('dlg').open);
 await showArchive();assert(!$('dlg').open);
 admin=true;
 await showArchive();assert($('sheet').innerHTML.includes('Восстановить'));
 $('recover-0').onclick();navigator.onLine=false;$('recoverMatch').onclick();await flush;
 assert.equal(queue.length,1);assert.equal(queue[0].body.deleted_at,null);
 navigator.onLine=true;await sync();assert.equal(queue.length,0);
 assert.equal(db.games.length,2);assert.equal(db.games[1].id,fixture.id);
 assert.equal(db.games[1].ev[0].s,0);
 console.log('Read-only spectator screens and admin-only match restore PASS');
 console.log('Offline create, team save and confirmed removal survive sync PASS');
 navigator.onLine=false;
 game().ev.push({k:'save',p:0,t:7,a:null});await persist();
 remote.football_matches[0]={...remote.football_matches[0],revision:3,operation_id:crypto.randomUUID()};
 navigator.onLine=true;await sync();assert.equal(conflict,true);assert.equal(queue.length,1);
 console.log('Offline saves, retry, duplicate prevention, revision conflict: PASS');
 conflict=false;
 const browserAPI=api;
 const testSecret='test-session-only';
 api=async(path,method,body)=>{
  assert.equal(path,'/functions/v1/football-pin');
  assert.equal(method,'POST');
  if(body.action==='login')return {token:testSecret,expires:new Date(Date.now()+3600000).toISOString()};
  assert.equal(body.credential,testSecret);
  assert.equal(body.action,'football_matches');
  return {operation_id:body.payload.operation_id}
 };
 await enterPin('mock');
 assert(admin&&session.pinSession===testSecret);
 await send(queue[0]);session.until=Date.now()-1;expirePin();
 assert(!admin&&!session);assert.equal(queue.length,1);
 api=browserAPI;
 console.log('PIN routing, expiry and pending queue PASS')
 navigator.onLine=false;admin=true;queue=[];db.games=[];gid=-1;
 draft={place:'МШК',ids:new Set([0,1]),teams:null};
 balance();setKeeper(0,'0');saveDraft();await flush;
 assert.equal(queue.length,1);assert.equal(db.games.length,0);
 const draftId=prepared.id;remote.football_matches=[];
 session={access:'test',until:Date.now()+1000000};
 navigator.onLine=true;await sync();assert.equal(queue.length,0);
 assert.equal(db.games.length,0);assert.equal(remote.football_matches[0].id,draftId);
 // Simulate a second PIN device with no cached lineup.
 prepared=null;session={pinSession:testSecret,until:Date.now()+100000};
 api=async(path,method,body)=>{
  if(body?.action==='check'){
   assert.equal(body.payload.read,'draft');
   return {draft:remote.football_matches.find(m=>m.draft_manual&&!m.deleted_at)??null}
  }
  if(body?.action==='football_matches'){
   const [record]=await browserAPI('/rest/v1/football_matches','PATCH',body.payload);
   return record
  }
  if(path.includes('football_matches'))return remote.football_matches.filter(m=>!m.draft_manual&&!m.deleted_at);
  return browserAPI(path,method,body)
 };
 await sync();assert.equal(prepared.id,draftId);assert.equal(prepared.rev,1);
 navigator.onLine=false;
 prepared=(await openStorage()).prepared;db.players.reverse();
 assert(draftPanel().includes('Открыть составы'));
 setup();assert.equal(draft.keep[0],1);assert.equal(draft.teams[0][0],1);
 swap(1);swap(0);setKeeper(1,'1');saveDraft();await flush;
 prepared=(await openStorage()).prepared;setup();assert.equal(draft.teams[1][0],1);
 assert.equal(draft.keep[1],1);assert.equal(queue.length,1);
 const now=Date.now();startMatch();startMatch();await flush;
 assert(game().start>=now);assert.equal(game().place,'МШК');
 assert.equal(db.games.length,1);assert.equal(queue.length,2);
 assert.equal((await openStorage()).prepared,null);
 assert.equal(game().id,draftId);assert.equal(game().rev,3);
 navigator.onLine=true;await sync();assert.equal(queue.length,0);
 assert.equal(remote.football_matches.length,1);assert.equal(remote.football_matches[0].draft_manual,null);
 assert(!prepared);assert.equal(active(),0);assert.equal(game().id,draftId);
 console.log('Desktop to PIN device, offline draft, reordered player IDs, saved swaps, keepers and single delayed start PASS')
 const memory=new Map();
 globalThis.sessionStorage={setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k),removeItem:k=>memory.delete(k)};
 let reloads=0;window.location={replace:()=>reloads++};
 navigator.onLine=false;await updateApp();assert.equal(reloads,0);
 navigator.onLine=true;
 navigator.serviceWorker={register:async()=>({active:{state:'activated'},update:async()=>{}})};
 for(const screen of ['people','games','field']){
  tab=screen;render();assert($('head').innerHTML.includes('updateApp()'));
  await updateApp();tab='other';restoreScreen();assert.equal(tab,screen)
 }
 assert.equal(reloads,3);assert.equal(game().id,draftId);
 console.log('Update from three tabs, offline guard and return to match PASS')
})()
`,context).catch(e=>{console.error(e);process.exitCode=1});
