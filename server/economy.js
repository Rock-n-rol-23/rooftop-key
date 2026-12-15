import { randomInt } from 'node:crypto';
import { Store } from './storage.js';
import { puzzleFor,proof,archiveStart,Puzzle } from './rules.js';
import { DAY,dateNumber,check,nonce,tag,integer,record } from './core.js';

function unlockSets(state){
 const {built:b,extras:e}=state;
 const completed=(b[0]===3&&b[2]>=1?1:0)|(b[1]===3&&e&7?2:0)|(b[2]===3&&(e&24)===24?4:0);
 for(const mask of [1,2,4])if((completed&mask)&&!(state.sets&mask))state.hints++;
 state.sets|=completed;
}
const tierPrices=[1,3,6],extraPrices=[10,12,15,5,8];
function buy(s,{kind,index,tier}){
 let price;
 if(kind==='built'){
  check(integer(index,0,2)&&integer(tier,1,3)&&tier===s.built[index]+1,'wrong_tier');
  price=tierPrices[tier-1];
  s.built[index]=tier;
 }else{
  check(kind==='extra'&&integer(index,0,4)&&!(s.extras&(1<<index)),'already_owned');
  price=extraPrices[index];
  s.extras|=1<<index;
 }
 check(s.keys>=price,'keys');
 s.keys-=price;
 unlockSets(s);
 return {price};
}
const once=(array,item)=>{
 if(array.includes(item))return false;
 array.push(item);return true;
};
const AD_TTL=5*60*1000;
const HINT_TTL=30000;
const doubleId=({mode,n,day})=>mode+'_'+(mode==='campaign'?n:day);

export class Game extends Store {
 migrate(s,save){
  // Migrate only legitimate completed campaign routes. An arbitrary score,
  // pressure timer override or old client wallet has no purchasing power.
  for(let i=0;i<Puzzle.levels.length;i++){
   const level=Puzzle.levels[i];
   const candidates=[save.proofs?.[i+1],save.level===i?save.history:null];
   for(const history of candidates){
    if(typeof history!=='string'||!history.length||history.length>4096)continue;
    const result=Puzzle.replay(level,history);
    if(result.valid&&!result.failed&&result.state===level.goal)s.best[i]=Math.min(s.best[i]||Infinity,result.moves);
   }
  }
  s.keys=s.best.filter(Boolean).length;
  // Restore ordinary purchases by tier, with the same prices and caps.
  for(let tier=1;tier<=3;tier++)for(let index=0;index<3;index++){
   const target=save.meta?.built?.[index];
   if(integer(target,tier,3)&&s.built[index]===tier-1&&s.keys>=tierPrices[tier-1])buy(s,{kind:'built',index,tier});
  }
  const extras=save.meta?.extras;
  if(integer(extras,0,31))for(let index=0;index<extraPrices.length;index++){
   if((extras&(1<<index))&&s.keys>=extraPrices[index])buy(s,{kind:'extra',index});
  }
 }
 applyReferral(uid,s,n){
  const row=this.get('SELECT inviter FROM players WHERE uid=? AND referred=0',uid);
  if(!row?.inviter)return;
  // A player may have migrated all 36 routes. Count distinct levels played
  // after joining, including replays, without awarding additional keys.
  s.referralWins??=[];
  if(!once(s.referralWins,n)||s.referralWins.length<3)return;
  delete s.referralWins;
  const sponsor=this.read(row.inviter,false);
  for(const player of [s,sponsor]){player.guest=true;player.hints+=2}
  this.write(row.inviter,sponsor);
  this.run('UPDATE players SET referred=1 WHERE uid=?',uid);
 }
 win(uid,s,req){
  const {mode,n,day,history}=req;
  const moves=proof(puzzleFor(s,req,this.now()),history);
  let first=false;
  if(mode==='campaign'){
   first=!s.best[n-1];
   s.best[n-1]=Math.min(s.best[n-1]||Infinity,moves);
   this.applyReferral(uid,s,n);
  }else if(mode==='weekly'){
   first=once(s.weeklyWins,n);
  }else if(mode==='night'){
   first=s.night+1===n;
   if(first)s.night=n;
  }else if(mode==='archive'){
   once(s.dailyWins,day);
  }else if(mode==='daily'){
   first=once(s.dailyWins,day);
   this.run('INSERT INTO daily VALUES(?,?,?) ON CONFLICT(uid,day) DO UPDATE SET moves=min(moves,excluded.moves)',uid,day,moves);
   if(first){
    if(s.last!==day-1&&s.streak)this.event(uid,'streak_lost',{streak:s.streak});
    s.streak=s.last===day-1?s.streak+1:1;
    s.last=day;s.dailyCount++;
    if(s.streak%7===0)s.freezes++;
    s.longest=Math.max(s.longest,s.streak);
   }
  }
  const keys=first?1:0;
  s.keys+=keys;
  return {keys};
 }
 action(uid,req){
  const {id,type}=req;
  check(typeof id==='string'&&/^[a-zA-Z0-9_-]{8,96}$/.test(id),'action_id');
  const signature=tag(this.analyticsKey,JSON.stringify(req,Object.keys(req).sort()));
  return this.tx(()=>{
   const prior=this.get('SELECT signature,reward FROM actions WHERE uid=? AND action_id=?',uid,id);
   const s=this.read(uid);
   if(prior){
    check(prior.signature===signature,'id_reused',409);
    return {state:s,reward:JSON.parse(prior.reward)};
   }
   let reward={};
   if(type==='win')reward=this.win(uid,s,req);
   else if(type==='buy')reward=buy(s,req);
   else if(type==='hint'){
    check(s.hints>0,'no_hints');s.hints--;
   }else if(type==='collect'){
    check((s.built.some(Boolean)||s.guest||s.welcome||s.extras&24)&&this.now()-s.collectedAt>=DAY,'not_ready');
    s.collectedAt=this.now();s.hints++;reward={hints:1};
   }else if(type==='freeze'){
    check(s.streak&&s.last===dateNumber(this.now())-2&&s.freezes>0,'cannot_freeze');
    s.freezes--;s.last++;this.event(uid,'streak_frozen',{streak:s.streak});
   }else check(false,'action');
   this.run('INSERT INTO actions VALUES(?,?,?,?)',uid,id,signature,JSON.stringify(reward));
   return {state:this.write(uid,s),reward};
  });
 }
 validateOffer(s,placement,params){
  check(record(params),'params');
  const now=this.now(),day=dateNumber(now);
  switch(placement){
   case 'hint':
    check(!s.hints&&now-s.adHintAt>=HINT_TTL,'hint_cooldown');
    break;
   case 'rescue':{
    check(!s.rescues.includes(params.n),'already_rescued');
    const l=puzzleFor(s,{n:params.n,mode:'campaign'},now);
    check(l.fragile,'not_fragile');
    proof(l,params.history,true);
    break;
   }
   case 'archive':
    check(integer(params.day,archiveStart,day-1)&&!s.archive.includes(params.day)&&!s.dailyWins.includes(params.day)&&s.clubUntil<=now,'archive');
    break;
   case 'gift':check(now-s.giftAt>=DAY,'not_ready');break;
   case 'double':{
    const campaign=params.mode==='campaign'&&integer(params.n,1,36)&&s.best[params.n-1];
    const daily=params.mode==='daily'&&params.day===day&&s.dailyWins.includes(day);
    check((campaign||daily)&&!s.doubled.includes(doubleId(params)),'no_double');
    break;
   }
   default:check(false,'placement');
  }
 }
 offer(uid,{placement,params={}}){
  return this.tx(()=>{
   const s=this.read(uid);
   this.validateOffer(s,placement,params);
   const now=this.now(),id=nonce();
   this.run("UPDATE ads SET status='expired' WHERE uid=? AND created<=? AND status IN ('pending','confirmed')",uid,now-AD_TTL);
   const active=this.get("SELECT id,placement,params FROM ads WHERE uid=? AND status IN ('pending','confirmed')",uid);
   if(active){
    check(active.placement===placement&&active.params===JSON.stringify(params),'ad_in_progress',409);
    return {id:active.id};
   }
   this.run("INSERT INTO ads VALUES (?,?,?,?,?,'pending',NULL)",id,uid,placement,JSON.stringify(params),now);
   return {id};
  });
 }
 confirm(uid,placement){
  // AdsGram supplies a Telegram id, not a per-impression identifier. Only
  // acknowledge the unexpired challenge for this player and this exact block.
  this.run("UPDATE ads SET status='confirmed' WHERE uid=? AND placement=? AND status='pending' AND created>?",uid,placement,this.now()-AD_TTL);
 }
 cancel(uid,{id}){
  check(typeof id==='string','reward_id');
  this.run("UPDATE ads SET status='cancelled' WHERE id=? AND uid=? AND status='pending'",id,uid);
  return {ok:true};
 }
 claim(uid,{id}){
  check(typeof id==='string','reward_id');
  return this.tx(()=>{
   const ad=this.get('SELECT * FROM ads WHERE id=? AND uid=?',id,uid);
   check(ad,'reward_id',404);
   const s=this.read(uid);
   if(ad.status==='claimed')return {state:s,reward:JSON.parse(ad.reward)};
   check(ad.created>this.now()-AD_TTL&&!['expired','cancelled'].includes(ad.status),'expired',409);
   if(ad.status==='pending')return {pending:true};
   check(ad.status==='confirmed','unconfirmed',409);
   const {placement}=ad,params=JSON.parse(ad.params);
   this.validateOffer(s,placement,params);
   let reward;
   switch(placement){
    case 'hint':s.adHintAt=this.now();reward={hint:true};break;
    case 'rescue':s.rescues.push(params.n);reward={rescue:true};break;
    case 'double':s.doubled.push(doubleId(params));s.keys++;reward={keys:1};break;
    case 'archive':s.archive.push(params.day);reward={day:params.day};break;
    case 'gift':
     s.giftAt=this.now();
     if(randomInt(2)){s.keys++;reward={keys:1}}else{s.hints++;reward={hints:1}}
     break;
   }
   this.run("UPDATE ads SET status='claimed',reward=? WHERE id=?",JSON.stringify(reward),id);
   this.event(uid,'ad_completed',{placement});
   return {state:this.write(uid,s),reward};
  });
 }
}
