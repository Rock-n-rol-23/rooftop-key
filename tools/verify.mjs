// No browser, user profile or installed packages are required for these checks.
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const src=readFileSync(new URL('../game.js',import.meta.url),'utf8');
const sandbox={};
const end=src.indexOf('})(typeof window');
assert.ok(end>0);
runInNewContext(src.slice(0,src.indexOf('\n',end)),sandbox);
const {levels,replay,shift,route,daily}=sandbox.Puzzle;
const recorded=["012","1021","201210","02122","210202","0121221","1101020","10201100","022101211","211010200","1211002212","12120200210","1020200","10122022","022012122","20201001011","012210","01201012","0102020020","01102102020","2012020","02121100","020021211","21001202202","101202020","2121120200","00221001010","202022121211","1210202020","10101020020","202021212212","2202101010010","10110220220","200220202001","2121210202200","20022010101100"];
assert.equal(levels.length,36);
let moves=0;
function solve(level,steps){
 const start=replay(level);
 assert.equal(steps.length,level.par);
 assert.equal(route(start.state,level,start).length,level.par);
 let previous=start;
 for(let i=0;i<steps.length;i++){
  const floor=Number(steps[i]);
  if(!previous.open)assert.equal(replay(level,steps.slice(0,i)+level.lock.floor).valid,false);
  const next=replay(level,steps.slice(0,i+1));
  assert.ok(next.valid&&!next.failed);
  assert.equal(shift(previous.state,floor),next.state);
  assert.equal(shift(next.state,floor,true),previous.state);
  if(previous.open)assert.ok(next.open);
  if(previous.delivered)assert.ok(next.delivered);
  previous=next;
 }
 assert.equal(previous.state,level.goal);
 assert.ok(previous.open&&previous.delivered);
 assert.equal(replay(level,steps+'1').valid,false);
}
for(let i=0;i<levels.length;i++){
 const l=levels[i];
 solve(l,recorded[i]);moves+=recorded[i].length;
 if(l.fragile){
  const limit=l.fragile.limit;
  const missed=[0,1,2].some(f=>{
   const result=replay(l,String(f).repeat(limit));
   return result.valid&&result.failed&&route(result.state,l,result)===null;
  });
  assert.ok(missed,'Missed deadline on level '+(i+1));
 }
}
assert.equal(moves,328);
for(let i=0;i<31;i++){
 const day=20800+i,task=daily(day);
 daily(day-1);assert.deepEqual(task,daily(day));
 solve(task,route(task.start,task,replay(task)));
}
console.log('PASS 36 campaign levels, 328 moves, 31 daily puzzles');
