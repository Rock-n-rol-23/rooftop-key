// Run with node tools/verify-journeys.mjs. Use the shipped rule set for both
// environments, without loading SDKs, the browser UI, or a player's save.
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';

const script=name=>readFileSync(new URL('../'+name+'.js',import.meta.url),'utf8');
const game=script('game'),journeys=script('journeys');
const end=game.indexOf('})(typeof window');
assert.ok(end>0);
const rules=game.slice(0,game.indexOf('\n',end));
const client={},server={};
runInNewContext(journeys+'\n'+rules,{window:client});
runInNewContext(rules+'\n'+journeys,server);
const {Journeys:J,Puzzle:P}=client;
const day=ymd=>Date.parse(ymd+'T00:00:00Z')/86400000;
const monday=day('2026-12-14');
assert.equal(J.monday(0),-3);
assert.equal(J.monday(-4),-10);
assert.equal(J.count,6);
for(let i=0;i<7;i++){
 assert.equal(J.monday(monday+i),monday);
 assert.equal(J.theme(monday+i),J.theme(monday));
}
assert.equal(J.monday(monday+7),monday+7);
assert.notEqual(J.theme(monday+7),J.theme(monday));
assert.equal(J.monday(day('2027-01-01')),day('2026-12-28'));
assert.throws(()=>J.weekly(P,monday+1,1),/Invalid/);
assert.throws(()=>J.weekly(P,monday,7),/Invalid/);
for(const n of [0,-1,1.2,'1',NaN,Infinity,Number.MAX_SAFE_INTEGER+1]){
 assert.throws(()=>J.night(P,n),/Invalid/);
 assert.throws(()=>J.weekly(P,monday,n),/Invalid/);
}

// Independent forward search on strings. Track both permanent latches
// because equal shelves can have different legal continuations.
function minimum(task){
 const queue=[''],seen=new Set();
 for(let i=0;i<queue.length;i++){
  const path=queue[i],s=P.replay(task,path);
  if(!s.valid||s.failed)continue;
  if(s.state===task.goal)return path.length;
  const key=s.state+Number(s.open)+Number(s.delivered);
  if(seen.has(key))continue;
  seen.add(key);
  for(let f=0;f<3;f++)queue.push(path+f);
 }
 return null;
}

const boards=new Set(),modes=new Set();
function solve(task,verifyHints=false){
 const {start,goal,lock,fragile,par}=task;
 assert.equal(goal.length,task.double?11:10);
 assert.match(goal,/^K[ABC]+$/);
 assert.equal([...goal].sort().join(''),[...start].sort().join(''));
 assert.notEqual(start[0],'K');
 assert.notEqual(start[10],'K');
 for(let f=0;f<3;f++)assert.notEqual(P.row(start,f),P.row(goal,f));
 if(lock){
  assert.equal(Math.abs(lock.floor-lock.by),1);
  assert.equal(P.replay(task,String(lock.floor)).valid,false);
 }
 if(fragile){
  assert.ok(fragile.limit<par);
  const late=P.replay(task,String([0,1,2].find(f=>f!==fragile.floor&&f!==lock?.floor)).repeat(fragile.limit));
  assert.ok(late.valid&&late.failed);
 }
 const hints=P.route(start,task,P.replay(task));
 assert.match(hints,/^[012]+$/);
 assert.equal(hints.length,par);
 if(verifyHints){
  assert.equal(minimum(task),par);
  let prefix='';
  while(prefix.length<par){
   const s=P.replay(task,prefix);
   const rest=P.route(s.state,task,s);
   assert.equal(rest.length,par-prefix.length);
   prefix+=rest[0];
  }
  assert.equal(P.replay(task,prefix).state,goal);
 }
 const win=P.replay(task,hints);
 assert.ok(win.valid&&!win.failed&&win.delivered&&win.open);
 assert.equal(win.state,goal);
 assert.equal(P.grade(win.moves,par),3);
 assert.equal(P.replay(task,hints+'0').valid,false);
}
function check(method,...args){
 const task=J[method](P,...args),other=server.Journeys[method](server.Puzzle,...args);
 assert.equal(JSON.stringify(task),JSON.stringify(other));
 assert.ok(!boards.has(task.start+task.goal),'duplicate at '+method+' '+args.join('/'));
 boards.add(task.start+task.goal);
 modes.add(+!!task.double+2*!!task.lock+4*!!task.fragile);
 solve(task,method==='night'?args[0]<=8:args[0]===monday);
 return task;
}
const first=J.night(P,1);
assert.equal(first.start,'CBCAKACBABA');
assert.equal(first.goal,'KCBAACABCBA');
for(let n=1;n<=512;n++){
 const l=check('night',n);
 assert.ok(l.par>=8&&l.par<=12);
}
assert.equal(modes.size,8);
assert.deepEqual(first,J.night(P,1)); // after cache eviction
check('night',Number.MAX_SAFE_INTEGER);
for(let week=monday;week<monday+52*7;week+=7){
 for(let n=1;n<=J.count;n++){
  const task=check('weekly',week,n);
  assert.equal(task.par,4+n);
  assert.ok(task.name.includes(J.theme(week)));
 }
}

// Force every random candidate to leave K in the cabin, then run the
// generator's bounded fallback through the normal solver and validator.
for(const task of [1,2,3,4,5,6,7,8,31,32].map(n=>['night',n]).concat(
 Array.from({length:J.count},(_,i)=>['weekly',monday,i+1]))){
 const [method,...args]=task;
 const depth=J[method](P,...args).par;
 let remaining=36*depth;
 const unlucky={...P,shift:(s,f,reverse)=>remaining-- > 0 ? s : P.shift(s,f,reverse)};
 const fallback=J[method](unlucky,...args);
 assert.equal(fallback.par,depth);
 solve(fallback);
}
console.log('PASS 513 night shifts, 52 weekly packs, 8 mechanics combinations, client/server parity and optimal hints');
