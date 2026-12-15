import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DAY,dateNumber,nonce} from '../core.js';
import {Game} from '../economy.js';
import {Puzzle,Journeys} from '../rules.js';

const t0=Date.UTC(2026,11,15,10);
function setup(t){
 let time=t0;
 const game=new Game({path:':memory:',analyticsKey:'test',clock:()=>time});
 t.after(()=>game.close());
 const login=(uid=1,start='',migration)=>game.login({uid,start},{timezone:'Europe/Moscow',migration}).state;
 const state=(uid=1)=>game.load(uid).state;
 const act=(payload,uid=1)=>game.action(uid,{id:nonce(),...payload});
 const campaign=(n,uid=1)=>act({mode:'campaign',type:'win',n,history:solve(Puzzle.levels[n-1])},uid);
 const day=()=>dateNumber(time);
 const daily=()=>act({mode:'daily',type:'win',day:day(),history:solve(Puzzle.daily(day()))});
 return {game,login,state,act,campaign,day,daily,add:ms=>time+=ms};
}
function solve(level){return Puzzle.route(level.start,level,Puzzle.replay(level))}
test('untrusted migrations and cloud uploads cannot overwrite economic values',t=>{
 const {game,login,state,act}=setup(t);
 const migration={history:'02',hints:100,meta:{streak:666},rain:true,keys:99};
 login(1,'',migration);
 assert.equal(state().keys,0);assert.equal(state().hints,3);assert.equal(state().streak,0);
 assert.deepEqual(game.load(1).save,migration);
 const result=game.save(1,{save:{keys:500},version:0});
 assert.equal(result.version,1);assert.equal(result.state.keys,0);
 assert.throws(()=>game.save(1,{save:{hint:10},version:0}),/stale_save/);
 login(1,'',{keys:2});assert.equal(game.load(1).save.keys,500);
 assert.throws(()=>act({type:'buy',kind:'built',tier:1,index:0}),/keys/);
 assert.deepEqual(state().built,[0,0,0]);
});
test('campaign replay, unordered levels, concurrency keys, all collections, roof cooldown, night shifts',t=>{
 const {login,act,campaign,add,state}=setup(t);
 login();
 assert.throws(()=>act({type:'win',mode:'night',n:1,history:'1'}),/night_locked/);
 for(const history of ['100','0121','012r','333'])assert.throws(()=>act({type:'win',mode:'campaign',n:1,history}),/history|invalid_result/);
 campaign(36);
 assert.equal(state().keys,1);
 const payload={type:'win',mode:'campaign',n:1,history:'012',id:nonce()};
 assert.equal(act(payload).reward.keys,1);
 assert.equal(act(payload).reward.keys,1);
 assert.equal(campaign(1).reward.keys,0);
 assert.throws(()=>act({...payload,type:'hint'}),/id_reused/);
 for(let n=2;n<=35;n++)campaign(n);
 assert.equal(state().keys,36);
 for(let n=1;n<=20;n++){
  const history=solve(Journeys.night(Puzzle,n));
  const task={type:'win',mode:'night',n,history};
  assert.equal(act(task).reward.keys,1);
  assert.equal(act(task).reward.keys,0);
 }
 const weekly={type:'win',mode:'weekly',day:state().week};
 for(let n=1;n<=6;n++){
  const task={...weekly,n,history:solve(Journeys.weekly(Puzzle,weekly.day,n))};
  assert.equal(act(task).reward.keys,1);
  assert.equal(act(task).reward.keys,0);
 }
 assert.deepEqual(state().weeklyWins,[1,2,3,4,5,6]);
 assert.equal(state().keys,62);
 for(const index of [0,1,2])for(const tier of [1,2,3])act({type:'buy',kind:'built',index,tier});
 for(const index of [0,3,4])act({type:'buy',kind:'extra',index});
 assert.equal(state().keys,9);assert.equal(state().hints,6);assert.equal(state().sets,7);
 assert.throws(()=>act({type:'buy',kind:'extra',index:0}),/owned/);
 assert.equal(act({type:'collect'}).reward.hints,1);
 add(DAY-1);
 assert.throws(()=>act({type:'collect'}),/not_ready/);
 add(1);assert.equal(act({type:'collect'}).state.hints,8);
 add(DAY*7);
 assert.equal(state().weeklyWins.length,0);assert.throws(()=>act({...weekly,n:1}),/wrong_week/);
});
test('signed referral is attached at registration, not after winning, one grant to each player',t=>{
 const {login,state,campaign}=setup(t);
 const owner=login();
 login(2,'ref_'+owner.refCode);
 login(3);login(3,'ref_'+owner.refCode);
 for(const uid of [2,3])for(const n of [1,2])campaign(n,uid);
 assert.equal(state().guest,false);
 for(const uid of [2,3])for(const n of [4,4,6])campaign(n,uid);
 for(const uid of [1,2]){assert.equal(state(uid).hints,5);assert.equal(state(uid).guest,true)}
 assert.equal(state(3).guest,false);
});
test('server day and daily replay enforce freezes at 7/14, one-day rescue, no retroactive keys',t=>{
 const {login,state,add,daily,act,day}=setup(t);
 login();
 const old=day();
 for(let i=0;i<7;i++){if(i)add(DAY);daily();daily()}
 assert.equal(state().keys,7);assert.equal(state().freezes,1);
 assert.throws(()=>act({type:'win',mode:'daily',day:old,history:solve(Puzzle.daily(old))}),/wrong_day/);
 assert.throws(()=>act({type:'freeze'}),/cannot_freeze/);
 add(DAY*2);act({type:'freeze'});
 assert.throws(()=>act({type:'freeze'}),/cannot_freeze/);
 for(let i=0;i<7;i++){if(i)add(DAY);daily()}
 assert.equal(state().keys,14);assert.equal(state().longest,14);assert.equal(state().freezes,1);
 add(DAY*3);assert.equal(state().streak,0);daily();
 assert.equal(state().streak,1);assert.equal(state().dailyCount,15);
});
test('AdsGram offers require player/block SSV, cannot be reused, enforce per-placement limits',t=>{
 const {login,act,game,campaign,day,add,state}=setup(t);
 login();login(2);
 const start=(placement,params={})=>game.offer(1,{placement,params});
 const claim=id=>game.claim(1,{id});
 const earn=(placement,params={})=>{
  const {id}=start(placement,params);
  assert.deepEqual(claim(id),{pending:true});
  game.confirm(1,placement);return claim(id);
 };
 assert.throws(()=>start('hint'),/cooldown/);
 for(let i=0;i<3;i++)act({type:'hint'});
 assert.throws(()=>act({type:'hint'}),/no_hints/);
 const {id}=start('hint');
 game.confirm(2,'hint');game.confirm(1,'gift');
 assert.deepEqual(claim(id),{pending:true});
 assert.throws(()=>game.claim(2,{id}),/reward_id/);
 game.confirm(1,'hint');game.confirm(1,'hint');
 assert.equal(claim(id).reward.hint,true);assert.equal(claim(id).state.hints,0);
 assert.throws(()=>start('hint'),/cooldown/);
 add(30000);earn('hint');
 campaign(2);earn('double',{mode:'campaign',n:2});
 assert.throws(()=>start('double',{mode:'campaign',n:2}),/no_double/);
 const prior=day()-1,history=solve(Puzzle.daily(prior));
 const task={type:'win',mode:'archive',day:prior,history};
 assert.throws(()=>act(task),/closed_archive/);
 earn('archive',{day:prior});assert.equal(act(task).reward.keys,0);
 assert.equal(state().streak,0);assert.equal(state().dailyCount,0);
 const cancel=start('gift');game.cancel(1,cancel);game.confirm(1,'gift');
 assert.throws(()=>claim(cancel.id),/expired/);
 const {reward}=earn('gift');assert.equal(reward.hints||reward.keys,1);
 add(DAY-1);assert.throws(()=>start('gift'),/not_ready/);
 add(1);earn('gift');
 assert.throws(()=>start('rescue',{n:1,history:'0'}),/not_fragile/);
 assert.throws(()=>start('rescue',{n:21,history:'0'}),/invalid_result/);
 earn('rescue',{n:21,history:'0000'});
 assert.throws(()=>start('rescue',{n:21,history:'0000'}),/already_rescued/);
 const l=Puzzle.levels[20],extended={...l,fragile:{...l.fragile,limit:7}};
 for(const prefix of ['000','111','222','001','011','020','201']){
  const flags=Puzzle.replay(extended,prefix),solution=Puzzle.route(flags.state,extended,flags);
  const history=prefix+solution;
  if(!solution||!Puzzle.replay(l,history).failed)continue;
  assert.equal(act({type:'win',mode:'campaign',n:21,history}).reward.keys,1);return;
 }
 assert.fail('No saved delivery');
});

test('first migration accepts genuine routes and ordinary purchases, without creating referral or paid benefits',t=>{
 const {login,state}=setup(t);
 const sponsor=login();
 const supplied={level:2,history:'201210',proofs:{1:'012',2:'1021',4:'012',27:'',99:'0'},best:Array(36).fill(3),
  extra:{hints:999,clubUntil:Date.UTC(2050,11,15),welcome:true,guest:true,rain:true},
  meta:{built:[3,3,3],extras:31,dailyCount:900}};
 const s=login(2,'ref_'+sponsor.refCode,supplied);
 assert.deepEqual(s.best.filter(Boolean),[3,4,6]);
 assert.equal(s.keys,0);assert.deepEqual(s.built,[1,1,1]);assert.equal(s.extras,0);
 assert.equal(s.hints,3);assert.equal(s.clubUntil,0);assert.ok(!s.welcome&&!s.guest&&!s.rain);
 assert.equal(state().guest,false);assert.equal(state().hints,3);
 assert.equal(login(2,'',supplied).keys,0);
});

test('a migrated campaign requires three distinct live wins, with no duplicate keys or referral grants',t=>{
 const {login,state,campaign}=setup(t);
 const ref='ref_'+login().refCode;
 const proofs=Object.fromEntries(Puzzle.levels.map((l,i)=>[i+1,solve(l)]));
 login(2,ref,{proofs});
 assert.equal(state(2).keys,36);
 for(const n of [1,1,2,2])assert.equal(campaign(n,2).reward.keys,0);
 for(const uid of [1,2]){assert.equal(state(uid).guest,false);assert.equal(state(uid).hints,3)}
 login(2,ref,{proofs});
 for(const n of [3,3,4,5,6])assert.equal(campaign(n,2).reward.keys,0);
 for(const uid of [1,2]){assert.equal(state(uid).guest,true);assert.equal(state(uid).hints,5)}
 assert.equal(state(2).keys,36);
});
