const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {indexedDB}=require('fake-indexeddb');
const crypto=require('node:crypto').webcrypto;
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const app=html.match(/<script>([\s\S]+?)<\/script>/)[1];
const cloud=fs.readFileSync(__dirname+'/../cloud.js','utf8');
const nodes={};
const doc={getElementById(id){return nodes[id]??={classList:{toggle(){}},style:{},close(){},focus(){}}},querySelector(){return null},addEventListener(){}};
const context=vm.createContext({console,assert,crypto,URL,document:doc,navigator:{onLine:false},window:{addEventListener(){}},localStorage:{getItem(){},setItem(){}},structuredClone,indexedDB,setInterval(){},setTimeout(){},clearTimeout(){}});
vm.runInContext(app+'\n'+cloud,context);
vm.runInContext(`
(async()=>{
 await boot();
 assert(ready);assert.equal(db.players.length,0);
 admin=true;session={access:'test',until:Date.now()+1000000};
 for(const n of ['A','B']){
  db.players.push({name:n,base:null,role:0});await persist(true)
 }
 db.games.push({start:Date.now(),end:0,place:'Field',keep:[0,1],teams:[[0],[1]],ev:[]});gid=0;
 await persist();
 game().ev.push({k:'goal',t:0,p:0,a:null});await persist();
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
   rows[i]=body;return [body]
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
 game().ev.push({k:'save',p:0,t:7,a:null});await persist();
 remote.football_matches[0]={...remote.football_matches[0],revision:3,operation_id:crypto.randomUUID()};
 navigator.onLine=true;await sync();assert.equal(conflict,true);assert.equal(queue.length,1);
 console.log('Offline saves, retry, duplicate prevention, revision conflict: PASS')
})()
`,context).catch(e=>{console.error(e);process.exitCode=1});
