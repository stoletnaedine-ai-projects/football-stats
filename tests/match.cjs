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
console.log('PASS');
assert(!matchView().includes('undefined'));
`, context, {filename:'checks'});
