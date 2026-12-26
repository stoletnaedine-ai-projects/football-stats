const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const app = html.match(/<script>([\s\S]+?)<\/script>/)[1];
const nodes = {};
const context = vm.createContext({
  console, assert,
  document: {
    getElementById(id) {
      return nodes[id] ??= {
        style: {},
        showModal() { this.open = true; },
        close() { this.open = false; },
        focus() {},
      };
    },
  },
  window: { scrollTo() {} },
  localStorage: { getItem() {}, setItem() {} },
  setInterval() {}, setTimeout() {}, clearTimeout() {},
});
vm.runInContext(app, context, {filename: 'index.html'});
vm.runInContext(`
function seed(){
 const players='Лебедев И.|Орлов М.|Зайцев С.|Волков А.|Егоров П.|Попов Д.|Никитин А.|Карпов Ю.|Белов Р.|Соколов К.|Иванов М.|Жуков Л.|Новиков С.|Гусев В.|Крылов О.|Быков Е.'.split('|').map((name,i)=>({name,role:[1,2,2,3,3,4,4,5][i%8],base:[73,74,78,81,75,73,71,77,75,78,80,74,79,72,73,71][i]}));
 const start=Date.now()-1154000,teams=[[0,1,2,3,4,5,6,7],[8,9,10,11,12,13,14,15]];
 const game=(place,start,end,ev)=>({place,start,end,teams,keep:[0,8],ev:ev.map(([t,k,p,a=null])=>({t,k,p,a}))});
 return {players,games:[game('Стадион «Маяк»',start-604800000,start-601200000,[[426,'goal',4,3],[833,'goal',13,14],[1092,'save',0],[1503,'good',9],[1596,'goal',5,1],[1763,'goal',10,12],[1980,'save',8],[2450,'goal',14],[2675,'good',2]]),game('Парк «Северный»',start,0,[[97,'save',0],[229,'goal',3,5],[420,'good',9],[586,'goal',12,10],[771,'save',8],[887,'good',2],[1032,'goal',6,4]])]};
}

function protect(fn){fn()}
function persist(){}
function setSyncLabel(){}
db=seed();gid=1;
const empty={goal:0,assist:0,save:0,good:0,own:0};
for (const [k,v] of Object.entries({goal:4,assist:3,save:.5,good:2,own:-2}))assert.equal(points({...empty,[k]:1}),v);
assert.equal(points({...empty,good:5}),6);
assert.equal(points({...empty,save:8}),points({...empty,goal:1}));
let g=game();assert.deepEqual(tally(g).sc,[2,1]);admin=true;
begin('goal');picked(0);commit('own');assert.deepEqual(tally(g).sc,[2,2]);
assert.equal(tally(g).stats[0].own,1);assert.equal(tally(g).stats[0].against,2);
begin('keeper',500);picked(9);assert.equal(tally(g).stats[9].save,1);assert.equal(tally(g).stats[9].against,1);
begin('goal',601);picked(2);commit('goal',1);
assert.deepEqual(tally(g).sc,[3,2]);assert.equal(tally(g).stats[1].assist,1);
g.end=Date.now();assert.equal(totals()[1].assist,2);
let old=totals()[1].rate;
begin('goal',601,g.ev.findIndex(e=>e.t===601));picked(2);commit('goal',6);
assert.equal(totals()[1].assist,1);assert(totals()[1].rate<old);
console.log('Goals, assist reassignment, keeper, own goal, capped points, recalculation OK');
for (const n of [14,15,16]){
draft={ids:new Set(db.players.map((_,i)=>i).slice(0,n)),place:'Поле'};
balance();let first=draft.teams[0].join();balance();
assert.notEqual(first,draft.teams[0].join());assert.equal(new Set(draft.teams.flat()).size,n);
assert.notEqual(side(draft,8),side(draft,0));console.log('balanced',n,draft.teams.map(x=>draft.strength(x)));
}
startMatch();assert.equal(seconds(game()),0);assert.equal(active(),2)
for(let i=0;i<16;i++)profile(i);
for(const t of ['field','games','people'])go(t)
const saved=db;
db={players:['Смирнов Ян','Смирнов Алексей','Абрамов Лев','Яковлев Артём Олег'].map(name=>({name,base:null,role:0})),games:[]};
assert.equal(totals()[0].rate,65);
assert.deepEqual(byAttendance(db.players.keys()),[2,1,0,3]);
const playedGame={teams:[[3],[1]],keep:[3,1],ev:[],place:'Поле',start:1,end:3};
db.games.push({...playedGame,end:0});
assert.equal(totals()[3].played,0);
db.games.push(playedGame);
assert.deepEqual(byAttendance(db.players.keys()),[1,3,2,0]);
assert.equal(totals()[3].rate,65.1);
assert.deepEqual(venueOptions(),['МШК','Искандер','Физра','Поле']);
db.games.push({...playedGame,place:'  фИзРА  '});
assert.equal(venueOptions().length,4);
for(let n=0;n<40;n++)db.games.push(playedGame);
assert.equal(totals()[3].rate,67);
assert.equal(totals()[2].rate,65);
assert.equal(totals()[3].rate,67);
draft={ids:new Set([3,1]),place:'Новый стадион',teams:null};
chooseRoster();
assert($('sheet').innerHTML.includes('Своя площадка'));
for(const v of venues)assert($('sheet').innerHTML.includes('>'+v+'</button>'));
$('venueChoice').children=[];changeVenue(1);assert.equal(draft.place,'Искандер');
$('place').value='Новое поле';changeVenue(-1);assert.equal(draft.place,'Новое поле');
assert($('sheet').innerHTML.indexOf('Яковлев Артём Олег')<$('sheet').innerHTML.indexOf('Абрамов Лев'));
assert($('sheet').innerHTML.includes('Смирнов Алексей'));
draft.place='  Новый   стадион ';
balance();
assert.equal(draft.place,'Новый стадион');
db=saved;
console.log('Names, attendance order, default 65, bonus cap and custom venues PASS');
assert(!matchView().includes('undefined'));
db={players:saved.players.slice(0,6).map(p=>({...p,role:0})),games:[]};
draft={ids:new Set([0,1,2,3,4,5]),place:'Тест'};
balance();assert.deepEqual(draft.keep,[null,null]);
db.players[0].role=1;balance();
assert.deepEqual(draft.keep,[0,null]);
const originalOrder=draft.teams.map(t=>t.slice());
const [a,b]=draft.teams.map(t=>t[1]);swap(a);swap(b);
assert.deepEqual(draft.teams,originalOrder.map(t=>t.map(id=>id===a?b:id===b?a:id)));
const rendered=chooseGrid(draft.teams,'swap',null);
let offset=-1;for(const id of draft.teams.flat()){const next=rendered.indexOf('swap('+id+')');assert(next>offset);offset=next}
swap(a);swap(b);
const other=draft.teams[1][0];
swap(0);swap(other);assert.deepEqual(draft.keep,[null,0]);
setKeeper(1,'');assert.deepEqual(draft.keep,[null,null]);
setKeeper(1,'0');assert.deepEqual(draft.keep,[null,0]);
startMatch();
const m=game(),[blue,red]=m.teams;
begin('save',1);assert($('sheet').innerHTML.includes('teamEvent(0)'));teamEvent(0);
assert.equal(eventLabel(m,m.ev[0]),'Синие');
begin('save',2);picked(0);
begin('goal',3);picked(blue[0]);
const options=$('sheet').innerHTML;
assert(options.includes('Без передачи')&&options.includes('own-action'));
assert(options.includes(nm(blue[1]))&&!options.includes(nm(red[0])));
assert(!options.includes("commit('goal',"+blue[0]+")"));
assert(options.includes('Пенальти'));commit('goal',null,true);assert.equal(m.ev[2].a,null);
 assert(m.ev[2].penalty);assert(matchView().includes('Гол · пенальти'));
begin('goal',4);picked(blue[1]);commit('own');
assert.deepEqual(tally(m).sc,[1,1]);
assert.equal(tally(m).stats[0].against,1);
begin('keeper',5);picked(blue[2]);
begin('save',6);picked(blue[2]);
begin('keeper',7);teamEvent(0);
begin('save',8);teamEvent(0);
assert.deepEqual(tally(m).saves,[3,1]);
assert.equal(tally(m).stats[blue[2]].save,1);
assert.deepEqual(tally(m).kg,[null,0]);
assert(!matchView().includes('undefined'));
m.end=m.start+9000;
lineup();assert($('sheet').innerHTML.indexOf(nm(blue[2]))<$('sheet').innerHTML.indexOf(nm(blue[0])));closeDlg();
const left={...m,start:m.start-20000,end:m.start-10000,ev:[]};
const right={...m,start:m.start+20000,end:m.start+30000,ev:[{k:'goal',p:blue[1],a:blue[2],t:1}]};
db.games=[left,right];const baseline=totals();
db.games.splice(1,0,m);gid=2;tab='games';
assert.notDeepEqual(totals(),baseline);
admin=false;assert(!historyView().includes('Удалить'));askDelete(1);assert(!$('dlg').open);
admin=true;askDelete(1);assert($('sheet').innerHTML.includes('Шаг 1'));
$('reviewDelete').onclick();assert($('sheet').innerHTML.includes('Шаг 2'));
assert.equal(db.games.length,3);closeDlg();assert.equal(db.games.length,3);
askDelete(1);$('reviewDelete').onclick();$('confirmDelete').disabled=false;
$('confirmDelete').onclick();
assert.equal(game(),right);assert.deepEqual(db.games,[left,right]);
assert.deepEqual(totals(),baseline);
console.log('Optional keepers, team saves, solo goals, two warnings and full rating recomputation PASS');
draft={teams:[[0,1,2],[3,4,5]],keep:[0,null],manual:[true,false],place:'Test',mark:2};
moveDraft();assert.deepEqual(draft.teams,[[0,1],[3,4,5,2]]);
const fixture={teams:[[0,1,2],[3,4,5]],keep:[0,3],place:'Test',start:Date.now(),end:0,
 ev:[{k:'goal',p:1,a:2,t:1},{k:'save',p:0,t:2}]};
db.games=[fixture];gid=0;tab='field';
admin=false;lineup();assert(!$('sheet').innerHTML.includes('chooseTransfer'));
admin=true;lineup();assert($('sheet').innerHTML.includes('chooseTransfer'));
previewTransfer(1);assert.deepEqual(tally(fixture).sc,[1,0]);
$('confirmTransfer').onclick();assert.deepEqual(tally(fixture).sc,[0,1]);
assert.equal(fixture.ev[0].a,null);
fixture.end=fixture.start+5000;
assert.equal(totals()[0].l,1);
previewTransfer(0);$('confirmTransfer').onclick();
assert.equal(totals()[0].w,1);assert.equal(totals()[0].save,1);
assert.deepEqual(fixture.keep,[null,3]);assert.equal(transferTeams(fixture,2),null);
console.log('Single transfer before, during and after play PASS');
`, context, {filename:'checks'});
