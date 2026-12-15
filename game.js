/* Keep the original route numbers and save format. A turn is a floor index 0,1,2.
   [front][3 top][3 middle][3 bottom][optional reserve] */
(function(host){
 'use strict';
 const levels=[
 ['AAABBBCCCK','KAAABBBCCC',3,'Первый рейс'],
 ['BAACBKACCB','KAAABBBCCC',4,'Золотая находка'],
 ['CAKBBACCBA','KAAABBBCCC',6,'Перепутанные этажи'],
 ['ABACABCKCB','KABABABCCC',5,'Особый заказ'],
 ['CBCCAABKAB','KABBBAACCC',6,'Вечерняя смена'],
 ['ABACKABBCC','KABABCCCAB',7,'Доставка к чаю'],
 ['BKCBBACACA','KABABCBCAC',7,'Хитрый обмен'],
 ['CACAABKBCB','KAABBCCABC',8,'Ключ в пути'],
 ['BCCBACABKA','KABCABCCAB',9,'Двойная мелодия'],
 ['AACBCKCBBA','KABCBCACAB',9,'Лунный вальс'],
 ['CBAACCKBBA','KACBBCACBA',10,'Секрет чердака'],
 ['AAABCCBBKC','KCABBCAABC',11,'Выход на крышу'],
 ['BACCBBKCAA','KAAABBBCCC',7,'Ставни на замке',[0,1]],
 ['AACBBKBCAC','KABABABCCC',8,'Сосед снизу',[2,1]],
 ['CBACCBAABK','KBCBAACCBA',9,'Лавка в центре',[1,0]],
 ['CBKACAABCB','KABACCBACB',11,'Ночная вахта',[1,2]],
 ['AAACBKCCABB','KAAABBBCCCA',6,'Вдвоём в кабине'],
 ['BCACKBBCCAA','KABBBAACCCC',8,'Два билета'],
 ['CABCAABKBCB','KCBABAACCBB',10,'По очереди'],
 ['ABBCCAAKACB','KABCBCBACAA',11,'Второй пассажир'],
 ['CKCBBBCAAA','KAAABBBCCC',7,'До первого звонка',null,[1,4]],
 ['BKCABACACB','KCBBACBCAA',8,'Остывает чай',null,[2,5]],
 ['BBAAKABCCC','KACBACCBBA',9,'Хрупкая посылка',null,[0,5]],
 ['BCBBCKCAAA','KBABBACCAC',11,'Первый луч',null,[1,6]],
 ['BACABCCKABC','KACCCBBABAC',9,'Два этажа вниз',[2,1]],
 ['BBKACABABCC','KBACBBCAACB',10,'За ставнями',[0,1]],
 ['ABABKCCCAAB','KBACCBAABCA',11,'Узор на стекле',[1,2]],
 ['BCCBKACBABA','KBACAACBBCB',12,'Латунный засов',[1,0]],
 ['CCACBKAABB','KAABBCBCAC',10,'Звонок соседу',[0,1],[1,4]],
 ['BABAKCCBCA','KCCABABCAB',11,'Пока спит город',[2,1],[0,5]],
 ['BCACABKCBA','KBACABCACB',12,'Рейс к полуночи',[1,0],[2,6]],
 ['CCBBAKAACB','KACAACBBBC',13,'Время открывать',[1,2],[2,5]],
 ['ABBBKCAACCC','KACCBAABCBC',11,'Важный гость',[2,1],[1,5]],
 ['ACABACBBKBC','KBCCBACABAB',12,'Часовая башня',[1,0],[2,6]],
 ['CKABCBAAACB','KACBBABACCA',13,'Последний звонок',[0,1],[2,6]],
 ['BCCAABBAKCC','KAACCBBCABC',14,'Над всеми крышами',[1,2],[2,6]]
 ].map(([start,goal,par,name,gate,urgent])=>{
  const l={start,goal,par,name};
  if(start.length===11)l.double=true;
  if(gate)l.lock={floor:gate[0],by:gate[1]};
  if(urgent)l.fragile={floor:urgent[0],limit:urgent[1]};
  return l;
 });
 const grade=(n,par)=>n<=par?3:n<=par+3?2:1;
 const row=(s,f)=>s.slice(1+f*3,4+f*3);
 function shift(s,f,back=false){
  const i=f*3+1,other=s[10]||'',tail=s.slice(i+3,10);
  if(back)return s[i]+s.slice(1,i)+s.slice(i+1,i+3)+(other||s[0])+tail+(other?s[0]:'');
  return (other||s[i+2])+s.slice(1,i)+s[0]+s.slice(i,i+2)+tail+(other?s[i+2]:'');
 }
 // Reconstruct latches as well as positions. Undo and reload use exactly the same rules.
 function replay(l,history=''){
  const {lock,fragile}=l;
  let state=l.start,moves=0,at=1,failed=false,valid=typeof history==='string';
  const filled=f=>row(state,f)===row(l.goal,f);
  let open=!lock||filled(lock.by),delivered=!fragile||filled(fragile.floor);
  if(valid)for(const ch of history){
   const f=ch.charCodeAt(0)-48;
   if(f<0||f>2||failed||state===l.goal||(!open&&lock.floor===f)){valid=false;break}
   state=shift(state,f);at=f;moves++;
   if(!open&&filled(lock.by))open=true;
   if(!delivered){
    if(filled(fragile.floor))delivered=true;
    else if(moves>=fragile.limit)failed=true;
   }
  }
  return {state,open,delivered,failed,at,valid,moves};
 }
 // Shortest legal hints. Two bits per item and one bit per permanent latch.
 // BFS visits a position first at the lowest move count, always leaving the most time.
 const OPEN=1<<22,SAFE=1<<23,BOARD=OPEN-1;
 function pack(s){
  let code=0;
  for(let i=0;i<s.length;i++)code|='ABCK'.indexOf(s[i])<<(2*i);
  return code;
 }
 function route(s,l,flags={}){
  if(typeof l==='string')l={goal:l};
  if(flags.failed||flags.valid===false)return null;
  if(s===l.goal)return '';
  const {goal,lock,fragile}=l;
  const dst=pack(goal),wide=s.length===11;
  let src=pack(s);
  if(!lock||flags.open||row(s,lock.by)===row(goal,lock.by))src|=OPEN;
  if(!fragile||flags.delivered||row(s,fragile.floor)===row(goal,fragile.floor))src|=SAFE;
  const budget=fragile?fragile.limit-(flags.moves||0):Infinity;
  if(!(src&SAFE)&&budget<=0)return null;
  const visited=new Map([[src,0]]);
  let layer=[src];
  for(let depth=1;layer.length;depth++){
   const next=[];
   for(const cur of layer){
    for(let f=0;f<3;f++){
     if(!(cur&OPEN)&&lock.floor===f)continue;
     const i=2+f*6,mask=63<<i;
     const out=cur>>>(i+4)&3;
     const pushed=((cur>>>i&15)<<2)|(cur&3);
     let node=(cur&~(mask|3))|(pushed<<i);
     if(wide)node=(node&~(3<<20))|(out<<20)|(cur>>>20&3);
     else node|=out;
     if(((node^dst)&mask)===0){
      if(!(cur&OPEN)&&f===lock.by)node|=OPEN;
      if(!(cur&SAFE)&&f===fragile.floor)node|=SAFE;
     }
     if(!(node&SAFE)&&depth>=budget)continue;
     if(visited.has(node))continue;
     visited.set(node,(cur<<2)|f);
     if((node&BOARD)===dst){
      let path='';
      while(node!==src){const link=visited.get(node);path=(link&3)+path;node=link>>>2}
      return path;
     }
     next.push(node);
    }
   }
   layer=next;
  }
  return null;
 }
 // Select one of C(9,3)*C(6,3) distinct orders without repeating for 1,680 days.
 // The distance layer in reverse BFS guarantees an optimal par, without any clock-based RNG.
 let cachedDay,today;
 function daily(dayNumber=Math.floor(Date.now()/86400000)){
  const day=Math.trunc(dayNumber);
  if(day===cachedDay)return today;
  let seed=(Math.imul(day,1664525)+1013904223)>>>0;
  const rank=((day*853+347)%1680+1680)%1680;
  const goalArray=Array(9).fill('C');
  function choose3(item,choice){
   const free=[0,1,2,3,4,5,6,7,8].filter(n=>goalArray[n]==='C');
   for(let a=0;a<free.length-2;a++)for(let b=a+1;b<free.length-1;b++)for(let c=b+1;c<free.length;c++)
    if(choice--===0){for(const i of [a,b,c])goalArray[free[i]]=item;return}
  }
  choose3('A',rank%84);choose3('B',Math.floor(rank/84));
  const goal='K'+goalArray.join('');
  const par=6+((seed>>>16)%5),seen=new Set([goal]);
  let layer=[goal];
  for(let d=0;d<par;d++){
   const next=[];
   for(const s of layer)for(let f=0;f<3;f++){
    const prev=shift(s,f,true);
    if(!seen.has(prev)){seen.add(prev);next.push(prev)}
   }
   layer=next;
  }
  const options=layer.filter(s=>s[0]!=='K'&&[0,1,2].every(f=>row(s,f)!==row(goal,f)));
  const pool=options.length?options:layer;
  seed=Math.imul(seed^(seed>>>16),2246822507)>>>0;
  const start=pool[seed%pool.length];
  cachedDay=day;
  return today={start,goal,par,name:'Ежедневный рейс'};
 }
 host.Puzzle={levels,row,shift,route,grade,daily,replay};
})(typeof window==='undefined'?globalThis:window);


(async()=>{
'use strict';
const {platform,RoofKit:Kit,Journeys,Puzzle}=window;
await platform.ready;
const {levels,row,shift,route,grade,replay,daily}=window.Puzzle;
const el=id=>document.getElementById(id), q=(selector,root=document)=>root.querySelector(selector);
const car=el('car'),plush=el('plush'),rooms=el('rooms'),fx=el('fx'),parcel=el('parcel'),dialog=el('dialog'),stage=el('stage');
const names={A:'растение',B:'пластинка',C:'круассан',K:'ключ'},floors=['верхний','средний','нижний'],storeKey='plush.roof.v1';
// All item graphics, including the fallback shelf and the flying key, use the
// same inline symbols. The square wrapper is the anchor for WebGL and hit tests.
const glyphSVG=c=>'<svg viewBox="0 0 96 96" aria-hidden="true"><use href="#rk-'+c+'"/></svg>';
const art=(c,off=false)=>'<i aria-hidden="true" class="art '+c+(off?' off':'')+'">'+glyphSVG(c)+'</i>';
const latch='<svg class="latch" viewBox="0 0 96 96" aria-hidden="true"><use href="#rk-lock"/></svg>';
const icon=c=>'<svg class="icon" aria-hidden="true"><use href="#i-'+c+'"/></svg>';
const word=(n,a,b,c)=>n%10===1&&n%100!==11?a:n%10>=2&&n%10<=4&&(n%100<10||n%100>20)?b:c;
const moves=n=>n+' '+word(n,'ход','хода','ходов'), list=s=>Array.from(s,c=>names[c]).join(', ');
const validIndex=n=>Number.isInteger(n)&&n>=0&&n<levels.length;
// An existing v1 save is also a valid campaign save. Keys follow from records,
// not from the number of times a victory animation was shown.
let saved={};try{saved=JSON.parse(localStorage.getItem(storeKey)||'{}')||{}}catch{}
if(platform.cloud){
 const remote=await platform.load().catch(()=>null);
 if(remote&&typeof remote==='object'&&(platform.kind==='telegram'||!saved.updatedAt||remote.updatedAt>saved.updatedAt))saved=remote;
}
const int=n=>Number.isSafeInteger(n)&&n>=0?n:0;
const best=levels.map((l,i)=>{const v=int(saved.best?.[i]);return v>=l.par?v:null});
let level=validIndex(saved.level)?saved.level:0,state,history='',at=1,hints=0,cue=-1,busy=false,screen='',sound=saved.sound!==false,audio=null;
let flags,runDay=null,reward=0,earned='',undoHint=false;
const DAY=86400000,today=()=>Math.floor(Date.now()/DAY);

const starsAt=i=>best[i]?grade(best[i],levels[i].par):0;
const totalStars=()=>best.reduce((sum,_,i)=>sum+starsAt(i),0),done=()=>best.filter(Boolean).length;
const prices=[1,3,6],gifts=[[7,'Лунный венок'],[14,'Воздушный змей'],[30,'Звёздная корона']];
const old=saved.meta||{},meta={
 built:[0,1,2].map(i=>Math.min(3,int(old.built?.[i]))),
 extras:int(old.extras)&31,sky:int(old.sky),
 dailyCount:int(old.dailyCount),last:int(old.last),streak:int(old.streak),longest:int(old.longest)
};
// The wallet follows from wins and permanent purchases. Selecting owned skies is free.
const extraPrices=[10,12,15,5,8];
const spent=(m=meta)=>m.built.reduce((sum,n)=>sum+[0,1,4,10][n],0)+
 extraPrices.reduce((sum,p,i)=>sum+((m.extras&(1<<i))?p:0),0);
if(meta.sky>6||meta.sky>0&&meta.sky<=3&&!(meta.extras&(1<<(meta.sky-1))))meta.sky=0;
// Only navigation and puzzle positions are advisory when a server wallet exists.
const week=()=>Journeys.monday(today());
let x=Kit.local(saved.extra,meta,today(),week()),special=null,networkBusy=false;
let journey=saved.journey||null,undos=0,wearCharm=saved.wearCharm!==false;
const signed=()=>platform.kind==='telegram'&&platform.cloud&&!!platform.state;
const mode=()=>special?.mode||(runDay===null?'campaign':'daily');
const round=()=>({mode:mode(),n:special?.n||level+1,day:special?.day??runDay});
const analytics=(name,props={})=>platform.track(name,{...round(),...props});
const club=()=>signed()&&x.clubUntil>Date.now();
const haveHome=()=>meta.built.some(Boolean)||!!(meta.extras&24)||!!x.guest||!!x.welcome;
function decorate(){
 if(meta.sky>0&&meta.sky<=3&&!(meta.extras&(1<<(meta.sky-1))))meta.sky=0;
 meta.party={lamp:!!x.welcome,referral:!!x.guest,rain:!!x.rain,dawn:!!x.dawn,charm:!!x.charm&&wearCharm,club:club(),event:x.week===week()&&x.weeklyWins.length===6};
 if(meta.sky===4&&!x.rain||meta.sky===5&&!club()||meta.sky===6&&!x.dawn)meta.sky=0;
}
function applyAuthority(a){
 if(!signed()||!a)return;
 for(const k of ['extras','dailyCount','last','streak','longest'])meta[k]=int(a[k]);
 meta.built.splice(0,3,...a.built);
 best.splice(0,levels.length,...a.best);
 for(const k of ['hints','freezes','archive','dailyWins','rain','dawn','charm','quiet','welcome','clubUntil','guest','refCode',
  'week','weeklyWins','night','sets','collectedAt','giftAt','adHintAt','rescues','doubled','reminders','keys']){
  if(a[k]!=null)x[k]=Array.isArray(a[k])?[...a[k]]:a[k];
 }
}
applyAuthority(platform.state);
if(signed()&&saved.freezePrompt){
 x.declined=int(saved.freezePrompt.declined);
 x.lastLost=int(saved.freezePrompt.lastLost);
}
if(!signed())Kit.grantSets(meta,x);
decorate();
const keys=()=>signed()?x.keys:Math.max(0,done()+meta.dailyCount+x.bonus-spent());
const streak=()=>Kit.active(meta,today());
const showFreeze=()=>Kit.frozen(meta,x,today());
const archiveOpen=d=>x.dailyWins.includes(d)||x.archive.includes(d)||club();
function task(){
 if(!special)return runDay===null?levels[level]:daily(runDay);
 if(special.mode==='weekly')return Journeys.weekly(Puzzle,special.day,special.n);
 if(special.mode==='archive')return daily(special.day);
 return Journeys.night(Puzzle,special.n);
}
function data(){
 const l=task();
 return !special&&runDay===null&&l.fragile&&x.rescues.includes(level+1)?
  {...l,fragile:{...l.fragile,limit:l.fragile.limit+3}}:l;
}
function sameRun(a,b){return !!(a&&b&&a.mode===b.mode&&a.n===b.n&&a.day===b.day)}
function canStart(r){
 if(!r||!Number.isInteger(r.n)||r.n<1)return false;
 if(r.mode==='weekly')return r.day===week()&&r.n<=6;
 if(r.mode==='night')return done()===36&&r.n<=x.night+1;
 return r.mode==='archive'&&Number.isInteger(r.day)&&r.day>0&&r.day<today()&&archiveOpen(r.day);
}
let proofs=saved.proofs&&typeof saved.proofs==='object'&&!Array.isArray(saved.proofs)?saved.proofs:{};
let story={history:saved.history,hints:saved.hints,undos:saved.undos};
const blankDay=()=>({day:today(),history:'',hints:0,best:null,undos:0});
let daySave=saved.daySave?.day===today()?{...blankDay(),...saved.daySave}:blankDay();
const snapshotLocal=()=>({level,best,...story,sound,meta,daySave,playingDay:runDay,
 ...(!signed()?{extra:x,proofs}:{wearCharm,freezePrompt:{declined:x.declined,lastLost:x.lastLost}}),journey,away:!!special,updatedAt:Date.now()});
let cloudTimer=0,cloudDraft=null;
function flushCloud(){
 clearTimeout(cloudTimer);
 if(!cloudDraft)return;
 const value=cloudDraft;cloudDraft=null;
 platform.save(value).catch(()=>{});
}
function save(){
 if(flags&&special)journey={...special,history,hints,undos};
 else if(flags&&runDay===null)story={history,hints,undos};
 else if(flags&&runDay===daySave.day)Object.assign(daySave,{history,hints,undos});
 const snapshot=snapshotLocal();
 try{if(!signed())localStorage.setItem(storeKey,JSON.stringify(snapshot))}catch{}
 if(platform.cloud){
  cloudDraft=JSON.parse(JSON.stringify(snapshot));clearTimeout(cloudTimer);
  cloudTimer=setTimeout(flushCloud,440);
 }
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushCloud()});
window.addEventListener('pagehide',flushCloud);
window.addEventListener('rkplatformconflict',()=>{cloudDraft=null;toast('Прогресс изменился на другом устройстве. Обнови игру.')});
function toast(text){
 let t=el('rkToast');
 if(!t){t=document.createElement('div');t.id='rkToast';t.setAttribute('role','status')}
 (dialog.open?dialog:document.body).appendChild(t);
 t.textContent=text;clearTimeout(t.timer);t.timer=setTimeout(()=>t.remove(),3600);
}
async function transact(type,params,local){
 if(networkBusy)return false;
 if(!signed()){if(local()===false)return false;decorate();return true}
 networkBusy=true;
 try{applyAuthority(await platform.action(type,params));decorate();return true}
 catch{toast('Не удалось подтвердить действие. Проверь соединение и повтори.');return false}
 finally{networkBusy=false}
}
async function buy(kind,index,tier,price){
 const sets=x.sets;
 const ok=await transact('buy',{kind,index,tier},()=>{
  if(keys()<price)return false;
  if(kind==='built')meta.built[index]=tier;else meta.extras|=1<<index;
  Kit.grantSets(meta,x);
 });
 if(!ok)return false;
 analytics('roof_purchase',{item_id:kind+'_'+index+'_'+tier,currency:'keys',price});
 if(x.sets!==sets)toast('Коллекция собрана! Получена подсказка.');
 save();updateNav();foley('key');return true;
}
async function recordWin(){
 const oldLongest=meta.longest,previous=keys(),priorStreak=meta.streak,priorLast=meta.last;
 reward=0;earned='';
 const r=round();
 const ok=await transact('win',{...r,history},()=>{
  if(special)reward=+Kit.sideWin(special,x);
  else if(runDay===null){
   reward=best[level]?0:1;
   if(!proofs[level+1]||history.length<proofs[level+1].length)proofs[level+1]=history;
   best[level]=Math.min(best[level]??Infinity,history.length);
  }else if(runDay===today())reward=+Kit.dailyWin(meta,x,today());
 });
 if(!ok)return false;
 if(signed())reward=platform.lastReward?.keys??Math.max(0,keys()-previous);
 if(runDay!==null){
  daySave.best=Math.min(int(daySave.best)||Infinity,history.length);
  const gift=gifts.find(([n])=>n===meta.streak&&n>oldLongest);
  if(gift)earned=gift[1];
  if(reward)analytics('daily_complete',{streak:streak(),moves_used:history.length,target_moves:data().par});
  if(reward&&meta.streak===1&&priorStreak>0)lostStreak(priorStreak,priorLast);
 }
 analytics('level_complete',{moves_used:history.length,target_moves:data().par,hints_used:hints,undos_used:undos});
 platform.haptic('success');decorate();return true;
}
function lostStreak(n,t){
 if(x.lastLost===t)return;
 x.lastLost=t;analytics('streak_lost',{days:n});
}
function announceStart(){
 analytics('level_start',{target_moves:data().par,continued:!!history.length});
}
function resetWeek(){
 if(x.week!==week()){x.week=week();x.weeklyWins=[];decorate()}
}
function offer(placement){
 if(!platform.canRewardFor(placement))return false;
 analytics('ad_offer_shown',{placement});return true;
}
async function watch(placement,params={}){
 if(networkBusy||!platform.canRewardFor(placement))return false;
 networkBusy=true;
 try{
  if(!await platform.rewarded(placement,params)){toast('Видео прервано или недоступно. Попробуй позже.');return false}
  if(signed())applyAuthority(platform.state);
  return true;
 }catch{toast('Видео недоступно. Попробуй позднее.');return false}
 finally{networkBusy=false}
}
function progress(){
 const b=el('hintBalance'),n=x.hints;
 const free=!n&&platform.kind==='web';
 if(b)b.textContent=free?'∞':n;
 el('hint').setAttribute('aria-label',free?'Бесплатная подсказка':'Подсказка. В запасе '+n);
 el('home').classList.toggle('has-gift',haveHome()&&Date.now()-x.collectedAt>=DAY);
}

function updateNav(){
 progress();
 el('home').classList.toggle('first-glow',!!best[0]&&done()===1&&!meta.built[0]&&keys()>0);
 el('wallet').textContent=keys();
 el('home').setAttribute('aria-label','Крыша Плюша. Ключей в запасе — '+keys());
 el('day').classList.toggle('ready',meta.last!==today());
 el('day').setAttribute('aria-label','Ежедневный рейс. '+(meta.last===today()?'Пройден. ':'')+'Серия — '+streak());
 el('dayNumber').textContent=meta.last===today()?'✓':new Date().getUTCDate();
}
function resetClock(){
 const left=DAY-(Date.now()%DAY);
 return [Math.floor(left/3600000),Math.floor(left/60000)%60,Math.floor(left/1000)%60].map(n=>String(n).padStart(2,'0')).join(':');
}
function newDay(){
 if(daySave.day===today())return false;
 if(busy||networkBusy)return false;
 daySave=blankDay();resetWeek();
 if(special?.mode==='weekly'&&special.day!==week()){begin(level,true);weekly();return true}
 if(signed())platform.load().then(()=>{applyAuthority(platform.state);decorate();updateNav()}).catch(()=>{});
 if(runDay!==null)begin(level,true,null);
 updateNav();save();return true;
}
function tickClock(){
 if(document.hidden)return;
 const wasDaily=runDay!==null||dialog.classList.contains('dailyBook');
 const changed=newDay();
 if(changed&&wasDaily){showDaily();return}
 if(el('countdown'))el('countdown').textContent=resetClock();
 if(runDay!==null)el('num').textContent=resetClock();
 if(haveHome()&&Date.now()-x.collectedAt>=DAY&&!el('home').classList.contains('has-gift')){
  progress();
  const button=q('.rosette[data-do="sets"]',dialog);
  if(button){button.classList.add('harvest');button.dataset.do='collect';button.innerHTML=icon('light')+'Забрать подсказку'}
 }
}

const reduced=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer:coarse)');
function controlsFor(input){
 document.documentElement.dataset.input=input;
 el('undo').title=input==='mouse'?'Отмена (Z)':'Отменить ход';
 el('hint').title=input==='mouse'?'Подсказка (H)':'Показать следующий этаж';
 el('restart').title=input==='mouse'?'Заново (R)':'Повторить уровень';
}
controlsFor(coarse.matches?'touch':'mouse');
coarse.addEventListener?.('change',()=>controlsFor(coarse.matches?'touch':'mouse'));
document.addEventListener('pointerdown',e=>{controlsFor(e.pointerType==='mouse'?'mouse':'touch');unlockAudio()},{passive:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&audio?.state==='running')audio.suspend().catch(()=>{});else if(!document.hidden&&audio?.state==='suspended'&&sound)audio.resume().catch(()=>{})});
window.addEventListener('rkplatformpause',({detail})=>{
 if(!audio)return;
 if(detail&&audio.state==='running')audio.suspend().catch(()=>{});
 if(!detail&&sound&&audio.state==='suspended')audio.resume().catch(()=>{});
});
window.addEventListener('rkplatformexpired',()=>toast('Переоткрой игру в Telegram, чтобы продолжить синхронизацию.'));
function unlockAudio(){
 if(!sound||platform.paused)return;
 try{const AudioC=window.AudioContext||window.webkitAudioContext;if(!AudioC)return;
 if(!audio){audio=new AudioC();Kit.ambience(audio)}
 if(audio.state==='suspended')audio.resume().catch(()=>{});
 }catch{}
}
function note(freq,delay=0,time=.28,vol=.053,type='sine'){
 if(!sound||!audio||audio.state!=='running')return;
 try{
 const t=audio.currentTime+delay,osc=audio.createOscillator(),g=audio.createGain();
 osc.type=type;osc.frequency.setValueAtTime(freq,t);g.gain.setValueAtTime(.0001,t);
 g.gain.exponentialRampToValueAtTime(vol,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+time);
 osc.connect(g);g.connect(audio.destination);osc.start(t);osc.stop(t+time+.025);
 }catch{}
}
function bell(freq,d=0){note(freq,d,.52,.054);note(freq*2.001,d,.30,.009);note(freq*3,d,.11,.004)}
function jingle(big=false){(big?[392,523.25,659,784,1046,1174,1318,1568]:[523.25,659.25,784,1046.5]).forEach((n,j)=>bell(n,j*.102))}
function soundIcon(){el('sound').innerHTML=icon(sound?'audio':'mute');el('sound').setAttribute('aria-label',sound?'Выключить звук':'Включить звук');el('sound').setAttribute('aria-pressed',String(sound))}
soundIcon();
el('sound').onclick=()=>{sound=!sound;soundIcon();save();if(sound){unlockAudio();bell(784)}else if(audio){const old=audio;audio=null;old.close().catch(()=>{})}};
const rand=(a,b)=>a+Math.random()*(b-a);
// Native screen pixels for 2D layers, independent of WebGL's thermal budget.
const canvasDensity=()=>Math.max(1,Math.min(3,window.devicePixelRatio||1));
// Animated light pass. It never writes to the puzzle or intercepts input.
function nightCity(){
 const surface=el('nightlife'),sky=surface.parentElement,view=q('.view'),lane=q('.lane');
 let ctx=surface.getContext('2d');
 if(!ctx||!window.Path2D)return;
 const W=1672,H=941,pi=Math.PI,sin=Math.sin,cos=Math.cos,clip=n=>Math.min(1,Math.max(0,n));
 const ease=t=>{t=clip(t);return t*t*(3-2*t)};
 const roofs=matchMedia('(max-aspect-ratio:1/1)'),split=matchMedia('(max-aspect-ratio:3/2)');
 const fitWidth=matchMedia('(min-aspect-ratio:3/2) and (max-aspect-ratio:16/9)');
 const lights=[[20,533],[48,510],[81,550],[117,590],[160,629],[194,649],[221,668],[374,767],[418,811],[474,854],[539,891],[606,920],[679,941],[918,940],[973,927],[1020,909],[1043,887],[1175,923],[1243,892],[1306,854],[1347,820],[1614,123],[1641,143],[1669,146],[1650,99]];
 const flues=[[40,171,1],[78,161,.77],[1610,208,1.14],[1655,219,.64],[1294,554,.72],[1373,535,.54],[1212,584,.5],[504,655,.46],[981,854,.37]];
 // Each pane stops at its sash. Keep paintwork, plants and shutters in front of the light.
 const rooms=[
  [206,463,61,103,'M175 426Q183 411 201 411V458L175 455Z M209 412Q229 416 237 434V462L209 459Z M175 462L201 464V494H175Z M209 465L237 468V501L209 494Z M175 501H188V517H175Z'],
  [192,801,72,147,'M157 746Q167 730 185 728V784H157Z M195 728Q215 729 228 747V785H195Z M156 792H185V831H156Z M195 792H228V835H195Z M208 842H228V875H218Z'],
  [1557,553,67,94,'M1524 534Q1531 509 1553 507V555L1524 558Z M1562 506Q1580 506 1590 522V551L1562 554Z M1524 564L1553 562V597L1524 600Z M1562 560L1590 557V595L1562 597Z'],
  [1534,820,63,52,'M1503 816Q1517 795 1536 794V844H1503Z M1546 795L1564 799L1553 838H1546Z M1504 850H1522L1509 861H1504Z'],
  [1215,748,41,74,'M1195 724Q1200 712 1213 711V740H1195Z M1219 711Q1231 713 1236 723V740H1219Z M1195 745H1213V766H1195Z M1219 745H1236V766H1219Z M1195 770H1213V784H1195Z M1219 770H1236V785H1219Z'],
  [1500,330,43,43,'M1479 350V319Q1481 310 1492 309V348Z M1509 309Q1520 309 1523 320V351L1509 349Z']
 ];
 const windows=rooms.map(([x,y,w,h,d],i)=>{
  const pane=ctx.createLinearGradient(x-w*.4,y-h*.51,x+w*.4,y+h*.51);
  pane.addColorStop(0,'#1b1842');pane.addColorStop(.28,'#363263');
  pane.addColorStop(.33,'#444474');pane.addColorStop(.38,'#353965');
  pane.addColorStop(.61,'#232855');pane.addColorStop(1,'#151337');
  return {x,y,w,h,i,pane,path:new Path2D(d)};
 });
 for(const [x,y,w,h] of [[526,726,16,30],[742,814,15,24],[887,816,13,23],[996,756,16,26],[1058,763,14,17],[1341,457,5,16],[1358,456,6,15],[1392,455,5,13],[1402,455,4,13],[1025,549,4,10],[1039,548,4,10],[448,638,4,16],[478,638,4,16],[523,627,6,15],[543,628,5,15],[435,600,4,16],[1098,641,5,11],[1089,669,6,14],[1120,669,6,14],[903,730,6,13],[916,730,5,13],[692,678,4,6],[760,726,6,16],[742,726,6,14],[861,684,5,13],[881,684,5,13]]){
  const path=new Path2D();
  if(w>12){path.rect(x,y,w*.43,h);path.rect(x+w*.57,y,w*.43,h)}
  else path.rect(x,y,w,h);
  windows.push({x:x+w/2,y:y+h/2,w,h,i:windows.length,path});
 }
 // Independent households. The first lit and dark windows exchange roles soon after entry.
 const schedules=windows.map(({i})=>{
  const on=i<6?[true,false,true,true,true,true][i]:i%3!==0;
  return {on,level:+on,next:[2.15,1.1,4.7,6.6,3.8,8.2,1.6,2.4,1.2,3.3,4][i]??rand(.6,10)};
 });
 function switchLights(dt){
  for(let i=0;i<schedules.length;i++){
   const s=schedules[i];
   if(time>s.next){
    // Leave a home lit in the foreground, even on quiet stretches.
    const lastLight=i<4&&s.on&&!schedules.some((other,j)=>j<4&&i!==j&&other.on);
    if(!lastLight)s.on=!s.on;
    s.next=time+(lastLight?1.8:s.on?rand(6,16):rand(3.2,7.8));
   }
   const goal=+s.on;
   s.level+=(goal-s.level)*(1-Math.exp(-dt*(s.on?5.8:3.9)));
   if(Math.abs(s.level-goal)<.002)s.level=goal;
  }
 }
 // Reusable soft light and smoke sprites, so no blur filters run per frame.
 function texture(stops,ratio){
  const c=document.createElement('canvas'),size=Math.round(256*ratio);
  c.width=c.height=size;
  const g=c.getContext('2d');
  g.setTransform(size/256,0,0,size/256,0,0);
  const paint=g.createRadialGradient(128,128,0,128,128,128);
  stops.forEach(([p,color])=>paint.addColorStop(p,color));
  g.fillStyle=paint;g.fillRect(0,0,256,256);return c;
 }
 let warm,cool,vapour,star,atlasRatio=0;
 function sprites(dpr){
  if(atlasRatio===dpr)return;
  atlasRatio=dpr;
  warm=texture([[0,'#fff6b8'],[.11,'#ffdb6ddf'],[.27,'#ffa0359d'],[.52,'#ff732347'],[.76,'#ff733218'],[1,'#ff693000']],dpr);
  cool=texture([[0,'#150f38'],[.55,'#1b164ace'],[1,'#16104400']],dpr);
  vapour=texture([[0,'#ffe0e8cf'],[.47,'#d7c6f882'],[.8,'#d9bcef25'],[1,'#ded4ff00']],dpr);
  star=texture([[0,'#ffffff'],[.36,'#fffeccf7'],[.75,'#ffc752bf'],[1,'#ed903500']],dpr);
 }
 function spot(map,x,y,rx,ry,alpha){
  if(alpha<.005)return;
  ctx.globalAlpha=clip(alpha);
  ctx.drawImage(map,x-rx,y-ry,rx*2,ry*2);
 }
 let time=0,last=null,due=0,frame=0,w,h,px,py,burst=-10,plans=[],string;
 function buildPlan(box,kind,ax,ay,ox,oy,safe){
  const weight=(x,y)=>{
   const u=ox+ax*x,v=oy+ay*y;
   if(u < -110||u>w+110||v< -90||v>h+110)return 0;
   if(kind==='lane')return clip((y/H-.45)/.28);
   const fromSide=Math.min(u-box.left,box.right-u)/(.58*box.width);
   const a=clip((.99-fromSide)/(roofs.matches ? .93:.56));
   const laneFade=roofs.matches?clip((v-(h-.55*.6445*w))/(.28*.6445*w)):0;
   if((kind==='left'&&(x>W/2||u>w/2))||(kind==='right'&&(x<W/2||u<w/2)))return 0;
   return (1-laneFade)*(kind==='center'?1-a:kind==='left'||kind==='right'?a:1);
  };
  // Do not render lights completely covered by the opaque cabinet.
  const filter=(items,f)=>items.map((r,i)=>[r,f(r,i),i]).filter(([r,a])=>{
   if(a<=.015)return false;
   const x=ox+ax*(r.x??r[0]),y=oy+ay*(r.y??r[1]);
   return x<safe.left+130*ax||x>safe.right-130*ax||y<safe.top+150*ay||y>safe.bottom-130*ay;
  });
  const bulbs=filter(lights,([x,y])=>weight(x,y));
  const smoke=filter(flues,([x,y])=>weight(x,y));
  const panes=filter(windows,({x,y})=>weight(x,y));
  plans.push({ax,ay,ox,oy,bulbs,smoke,panes,small:kind==='lane'});
 }
 // A sparse light layer. On large displays allocate backing stores only over
 // active regions, not the entire 5K screen. Edges coincide on device pixels.
 // Build the draw lists once per resize; a frame never reads layout.
 let layoutKey='';
 const layers=[];
 function prepareLayers(){
  const width=Math.round(w*px),height=Math.round(h*py);
  const sparse=width*height>4194304||width>4096||height>4096;
  const dx=sparse?1024:width,dy=sparse?1024:height;
  let index=0;
  for(let y=0;y<height;y+=dy)for(let x=0;x<width;x+=dx){
   const tw=Math.min(dx,width-x),th=Math.min(dy,height-y);
   const l=x/px,t=y/py,r=(x+tw)/px,b=(y+th)/py;
   let x1=r,y1=b,x2=l,y2=t;
   const hits=(cx,cy,rx,ry)=>{
    if(cx+rx<=l||cx-rx>=r||cy+ry<=t||cy-ry>=b)return false;
    x1=Math.min(x1,cx-rx);y1=Math.min(y1,cy-ry);
    x2=Math.max(x2,cx+rx);y2=Math.max(y2,cy+ry);
    return true;
   };
   const hanging=!!string&&hits(string.start+string.span/2,0,string.span/2+80,string.sag+120);
   const list=[];
   for(const p of plans){
    const {ax,ay,ox,oy,small}=p;
    // Bounds include the full reach of the glow at the instant of a win.
    const size=Math.max(2.4,Math.min(ax,ay)*(small?9:7.1))*12+2;
    const bulbs=p.bulbs.filter(([[u,v]])=>hits(ox+u*ax,oy+v*ay,size,size));
    const smoke=p.smoke.filter(([[u,v,k]])=>hits(ox+(u+40*k)*ax,oy+(v-74*k)*ay,140*k*ax+2,120*k*ay+2));
    const panes=p.panes.filter(([a])=>hits(ox+a.x*ax,oy+a.y*ay,(1.61*a.w+5)*ax+2,(1.05*a.h+5)*ay+2));
    if(bulbs.length||smoke.length||panes.length)list.push({ax,ay,ox,oy,small,bulbs,smoke,panes});
   }
   if(sparse&&!list.length&&!hanging)continue;
   let layer=layers[index];
   if(!layer){
    const c=index?document.createElement('canvas'):surface;
    if(index)surface.before(c);
    layer=layers[index]={canvas:c,context:c.getContext('2d')};
   }
   // Trim each tile to the occupied region, keeping four edges on the
   // integer physical grid even when the browser uses fractional scaling.
   const left=sparse?Math.max(x,Math.floor(x1*px)):x;
   const top=sparse?Math.max(y,Math.floor(y1*py)):y;
   const cw=sparse?Math.min(x+tw,Math.ceil(x2*px))-left:tw;
   const ch=sparse?Math.min(y+th,Math.ceil(y2*py))-top:th;
   const c=layer.canvas;
   c.style.cssText='position:absolute;display:block;inset:auto;pointer-events:none;left:'+left/px+'px;top:'+top/py+'px;width:'+cw/px+'px;height:'+ch/py+'px';
   if(c.width!==cw)c.width=cw;
   if(c.height!==ch)c.height=ch;
   layer.list=list;layer.hanging=hanging;layer.x=left;layer.y=top;
   index++;
  }
  while(layers.length>index){
   const c=layers.pop().canvas;c.width=c.height=1;
   if(c!==surface)c.remove();else c.style.display='none';
  }
 }
 function layout(){
  const box=view.getBoundingClientRect(),r=sky.getBoundingClientRect();
  const safe=q('.cabinet').getBoundingClientRect(),logo=q('.logo').getBoundingClientRect();
  const d=canvasDensity(),soundLeft=el('sound').getBoundingClientRect().left;
  const key=[d,r.width,r.height,box.width,box.height,box.left,box.top,safe.left,safe.top,
             safe.width,safe.height,logo.right,logo.top,soundLeft].join('/');
  if(r.width<1||r.height<1||key===layoutKey)return;
  layoutKey=key;
  w=r.width;h=r.height;
  px=Math.round(w*d)/w;py=Math.round(h*d)/h;
  sprites(d);
  const s=box.height/H;
  plans=[];
  if(roofs.matches||split.matches){
   const cw=box.width-W*s;
   buildPlan(box,'center',s,s,box.left+cw*(roofs.matches ? .34:.5),box.top,safe);
   buildPlan(box,'left',s,s,box.left,box.top,safe);
   buildPlan(box,'right',s,s,box.left+cw,box.top,safe);
  }else{
   const sy=fitWidth.matches?s:Math.max(s,box.width/W);
   buildPlan(box,'single',box.width/W,sy,box.left,box.top+.40*(box.height-H*sy),safe);
  }
  string=null;
  if(roofs.matches){
   const l=lane.getBoundingClientRect(),k=l.height/H;
   buildPlan(l,'lane',k,k,l.left+(l.width-W*k)/2,l.top,safe);
   const space=logo.top;
   string={start:0,span:w,sag:Math.min(space*.46,w*.17,76),n:Math.round(w/Math.max(31,Math.min(56,w/11))),r:Math.max(3,Math.min(w/99,5.6))};
  }else if(w/h>=1.15){
   const start=Math.max(logo.right+4,w*.687);
   const span=Math.min(w*.938,soundLeft+12)-start;
   if(span>97)string={start,span,sag:Math.min(.133*h,span*.29),n:Math.max(5,Math.round(span/Math.max(25,h*.046))),r:Math.max(2.8,Math.min(5.5,h*.0061))};
  }
  prepareLayers();draw();queue();
 }

 function illuminate(room,a,small){
  const {x,y,w:rw,h:rh,path,pane,i}=room;
  const on=schedules[i].level,off=1-on;
  const intensity=.91+.06*sin(time*1.72+i*3)+.03*cos(time*3.1+i);
  const extra=small?1.24:1;
  ctx.globalCompositeOperation='source-over';
  if(off>.002){
   spot(cool,x,y,rw*1.21,rh*.99,a*off*(i<6 ? .57:.25));
   ctx.globalAlpha=clip(a*off*(i<6 ? .84:.68));ctx.fillStyle=pane||"#343262";ctx.fill(path);
   if(pane){
    ctx.save();ctx.clip(path);
    spot(vapour,x-rw*.22,y-rh*.1,rw*.67,rh*.62,a*off*.13);
    ctx.globalAlpha=a*off*.51;ctx.lineWidth=2;ctx.strokeStyle="#181131";ctx.stroke(path);ctx.restore();
   }
  }
  if(on<.002)return;
  ctx.globalCompositeOperation='lighter';
  ctx.globalAlpha=clip(a*on*intensity*(i<6 ? .34:.67)*extra);
  ctx.fillStyle=i%4===0?'#ffa650':'#ffc068';ctx.fill(path);
  spot(warm,x,y+rh*.12,rw*1.38+5,rh*1.04+4,a*on*intensity*(i<6 ? .39:.65)*extra);
  if(rw>25){
   spot(warm,x,y+rh*.55,rw*1.6,rh*.45,a*on*intensity*.22);
   // A neighbour occasionally peers out from behind the sill.
   if(i===0||i===2||i===4){
    const t=(time+({0:3.1,2:14,4:7})[i])%29;
    const rise=ease((t-1.6)/.83)*ease((6.2-t)/.55);
    if(rise>0){
     ctx.save();ctx.clip(path);ctx.globalCompositeOperation='source-over';
     ctx.translate(x+(i===2?-.215:.235)*rw,y+rh*(.55-.26*rise));
     ctx.scale(rw*.015,rw*.015);
     ctx.rotate(.1*sin(time*2.7));ctx.globalAlpha=a*on*.82;ctx.fillStyle='#382039';
     ctx.fill(neighbour);
     if(t>2.65&&t<5.68&&Math.abs(t-4.24)>.10){
      ctx.fillStyle='#ffdc87';
      for(const eye of [-4,3]){ctx.beginPath();ctx.ellipse(eye+sin(time*2),0,1.3,1.65,0,0,2*pi);ctx.fill()}
     }
     ctx.restore();
    }
   }
  }
 }
 const neighbour=new Path2D('M-13 39Q-12 14-7 9Q-14 3-10-5L-11-15L-4-9Q0-10 4-9L11-15L10-5Q14 4 7 9Q14 19 14 39Z');
 function smoke(x,y,size,a,i){
  ctx.globalCompositeOperation='source-over';
  const drift=sin(time*.55+i)*.22+.78;
  for(let n=0;n<15;n++){
   const k=(time*(.143+i%3*.011)+n/15+i*.13)%1;
   const f=time*.94-5.8*k+i*4.9;
   const dx=(k*(49*drift+sin(f)*24+sin(f*2.2)*8)+3*sin(f))*size;
   const dy=(5+100*k+22*k*k)*size;
   const rad=(7+28*k+9*k*sin(f*2))*size;
   const alpha=(1-k)*ease((k+.02)*10)*a;
   spot(vapour,x+dx,y-dy,rad,rad*1.26,.205*alpha);
   spot(vapour,x+dx+cos(f)*rad*.53,y-dy+sin(f)*rad*.28,rad*.66,rad*.91,.15*alpha);
  }
 }
 function bulb(x,y,r,a,i,painted){
  const phase=time*2.5-i*.84;
  const breath=.5+.5*cos(phase);
  const glint=Math.pow(breath,5);
  const wave=Math.exp(-Math.pow(((time-burst)*1.13-.84*x/w-.14)/.17,2));
  const strength=.15+.29*breath+.45*glint+.07*sin(i*7.2+time*3.3)+wave;
  const radius=r*(5.2+1.65*glint+wave*4.9);
  ctx.globalCompositeOperation='source-over';
  if(painted){
   spot(cool,x,y,4.2*r,4.2*r,a*.59*(1-clip(strength)));
  }else{
   ctx.globalAlpha=.95;ctx.fillStyle='#683125';ctx.beginPath();ctx.ellipse(x,y,r*1.15,r*1.28,0,0,2*pi);ctx.fill();
   ctx.fillStyle=i%3?'#ffc565':'#ff9955';ctx.beginPath();ctx.ellipse(x,y,r,r*1.13,0,0,2*pi);ctx.fill();
  }
  ctx.globalCompositeOperation='lighter';
  spot(warm,x,y,radius,radius,a*(.12+strength*.94));
  spot(star,x,y,r*1.05,r*1.21,a*(.26+strength*.84));
  spot(star,x-r*.28,y-r*.38,.44*r,.58*r,a*.85);
  if(strength>.69){
   const shine=clip((strength-.69)*2.5)*a;
   spot(star,x,y,r*3.7,r*.18,shine*.77);spot(star,x,y,r*.2,r*3.3,shine*.8);
  }
 }
 function hangingLights(){
  const {n,r,sag,start,span}=string,low=sag+8+sin(time*.86)*1.3;
  const point=u=>-8+4*u*(1-u)*low+2*sin(2*pi*u)*sin(time*1.26)-(start?24*(1-u)**3:0);
  ctx.globalCompositeOperation='source-over';
  for(let p=0;p<2;p++){
   ctx.beginPath();
   for(let j=0;j<=60;j++){const u=j/60;ctx.lineTo(start+u*span,point(u)-p*.87)}
   ctx.lineWidth=p ? .82:2.55;ctx.strokeStyle=p?'#bf8058':'#191129';ctx.globalAlpha=p ? .77:.95;ctx.stroke();
  }
  for(let i=0;i<n;i++){
   const u=(i+.5)/n,x=start+span*u,y=point(u),len=r*(2.2+.49*cos(i*2.1));
   const b=x+len*(.105*sin(time*1.8-3*u)+.05*sin(time*3.2+i*.47));
   ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
   ctx.strokeStyle='#23122b';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(b,y+len);ctx.stroke();
   ctx.fillStyle='#4b2725';ctx.fillRect(b-r*.58,y+len-1.63*r,1.16*r,r*1.1);
   ctx.fillStyle='#ba7351';ctx.fillRect(b-r*.42,y+len-r*1.47,.84*r,r*.3);
   bulb(b,y+len,r,.98,i,false);
  }
 }
 function draw(){
  if(!w||!h)return;
  for(const layer of layers){
   ctx=layer.context;
   ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,layer.canvas.width,layer.canvas.height);
   ctx.setTransform(px,0,0,py,-layer.x,-layer.y);
   for(const p of layer.list){
    const {ax,ay,ox,oy}=p;
    ctx.save();ctx.translate(ox,oy);ctx.scale(ax,ay);
    for(const [win,a] of p.panes)illuminate(win,a,p.small);
    for(const [[x,y,s],a,i] of p.smoke)smoke(x,y,s,a,i);
    ctx.restore();
    for(const [[x,y],a,i] of p.bulbs)bulb(ox+x*ax,oy+y*ay,Math.max(2.4,Math.min(ax,ay)*(p.small?9:7.1)),a,i,true);
   }
   if(layer.hanging)hangingLights();
   ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  }
 }
 const interval=1000/24;
 function queue(){
  if(layers.length&&!frame&&!document.hidden&&!dialog.open&&!reduced.matches)frame=requestAnimationFrame(tick);
 }
 function tick(stamp){
  frame=0;
  if(document.hidden||dialog.open||reduced.matches){last=null;return}
  if(stamp>=due){
   const dt=last===null?0:Math.min((stamp-last)*.001,.12);
   time+=dt;last=stamp;due=stamp+interval-((stamp-due)%interval);
   switchLights(dt);draw();
  }
  queue();
 }
 function resume(){
  if(frame)cancelAnimationFrame(frame);
  frame=0;last=null;due=0;
  if(!document.hidden){draw();queue()}
 }
 window.addEventListener('rkresize',layout);
 if(typeof ResizeObserver==='function'){
  const observer=new ResizeObserver(layout);
  observer.observe(sky);observer.observe(q('.cabinet'));
 }else window.addEventListener('resize',layout,{passive:true});
 reduced.addEventListener?.('change',resume);
 document.addEventListener('visibilitychange',resume);
 dialog.addEventListener('close',resume);
 layout();
 return {celebrate(){if(!reduced.matches)burst=time}};
}
let city;
try{city=nightCity()}catch(err){console.warn('Огни города недоступны',err)}


for(let i=0;i<48;i++){
 const dot=document.createElement('i');
 dot.style.cssText='left:'+rand(1,99)+'%;top:'+rand(1,99)+'%;--t:'+rand(1.7,5.7)+'s;--d:-'+rand(0,5)+'s;--s:'+rand(1,3.8)+'px';
 el('sparks').appendChild(dot);
}
const springEase=window.CSS?.supports?.('animation-timing-function','linear(0,.5,1)')?
 'linear('+Array.from({length:37},(_,i)=>spring(i/36,.78,8).toFixed(4)).join(',')+')':'ease-out';
document.documentElement.style.setProperty('--spring-ease',springEase);
const playMotion=(element,frames,ms,options={})=>{
 if(reduced.matches||!element||!element.animate||document.hidden)return Promise.resolve();
 try{return element.animate(frames,{duration:ms,easing:springEase,...options}).finished.catch(()=>{})}catch{return Promise.resolve()}
};
function dots(node,count=10,big=false){
 if(reduced.matches||document.hidden)return;
 const box=node.getBoundingClientRect(),x=box.left+box.width/2,y=box.top+box.height/2;
 for(let i=0;i<count;i++){
  const p=document.createElement('span'),a=(i+Math.random())/count*Math.PI*2,dist=rand(.3,1)*(big?Math.min(window.innerWidth*.47,480):Math.min(90,box.width*.72)),dx=Math.cos(a)*dist,dy=Math.sin(a)*dist;
  const sz=rand(big?11:7,big?25:16);
  p.className='lightbit';p.textContent=i%3?'✦':'✧';p.style.cssText='color:'+['#fffbd8','#ffca63','#fff6a8','#ffa637'][i%4]+';font-size:'+sz+'px;left:'+(x-sz/2)+'px;top:'+(y-sz/2)+'px';
  fx.appendChild(p);
  playMotion(p,[{transform:'translate(0,0) scale(.3)',opacity:0},{opacity:1,offset:.12},{opacity:1,offset:.48},{transform:'translate('+dx+'px,'+dy+'px) scale(1.15) rotate(110deg)',opacity:0}],rand(400,730)*(big?1.38:1),{delay:rand(0,110)}).then(()=>p.remove());
 }
}
// Offline mono one-shots. Keep the samples, never a live source, between turns.
const foley=(()=>{
 const tau=2*Math.PI,buffers=new Map(),channels=new WeakMap();
 const lengths={ride:.29,land:.24,pass:.37,pet:1.38,success:.39,order:.69,key:1.05,hint:.52,
                ding1:.70,ding2:.72,ding3:.81,leap:.22,touchdown:.28,joy:.35,meow:.44,sigh:.41};
 function sample(id){
  if(buffers.has(id))return buffers.get(id);
  const rate=id==='key'?24000:16000,dur=lengths[id],buf=audio.createBuffer(1,Math.round(dur*rate),rate),x=buf.getChannelData(0);
  // Add a struck, damped mode with an anti-click attack.
  function ring(at,hz,vol,decay,rise=.002){
   const start=Math.round(at*rate),end=Math.min(x.length,start+Math.ceil(5.5*rate*decay));
   const r=Math.exp(-1/(rate*decay)),step=tau*hz/rate;
   const a=2*r*Math.cos(step),b=r*r,up=1/(rate*rise);
   let v=0,w=-Math.sin(step)*vol/r;
   for(let j=start;j<end;j++){
    x[j]+=v*Math.min(1,(j-start)*up,(end-j-1)/32);
    const y=a*v-b*w;w=v;v=y;
   }
  }
  function band(hz,width){
   const r=Math.exp(-Math.PI*width/rate),a=2*r*Math.cos(tau*hz/rate),b=r*r;
   let y=0,z=0,w=0,u=0;
   return input=>{
    const v=a*y-b*z+(1-b)*.5*(input-u);
    u=w;w=input;z=y;y=v;return v;
   }
  }
  const noise=()=>2*Math.random()-1;
  if(id==='pet'||id==='success'||id==='order'){
   const pet=id==='pet',pitch=id==='order'?1.04:1,level=pet ? .92:id==='order' ? .44:.56;
   const chest=band(98*pitch,57),nose=band(207*pitch,102),lip=band(421*pitch,182),air=band(1010,735);
   let phase=0,strength=.9,rateHz=24*pitch;
   for(let i=0;i<x.length;i++){
    const t=i/rate,n=noise(),breath=Math.sin(5.1*t+.26),inhale=Math.tanh(6*breath);
    phase+=rateHz/rate;
    if(phase>=1){
     phase--;strength=.88+.12*noise();rateHz=(25.1+inhale+1.5*breath+noise()*.97)*pitch;
    }
    const pulse=strength*phase*43*Math.exp(-phase*29),voice=pulse*(1+n*.81);
    const env=Math.min(t*12,1,(dur-t)*(pet?3:6))*(.46+.54*Math.abs(breath));
    x[i]=level*env*(.35*chest(voice)+.23*nose(voice)+.117*lip(voice)+.056*air(n*(.13+.16*inhale*inhale+pulse)));
   }
  }else if(id==='leap'||id==='touchdown'||id==='sigh'){
   // Soft paws on wood, air brushed by fur, and a short descending exhale.
   const land=id==='touchdown',breath=id==='sigh';
   const air=band(breath?850:land?430:1250,breath?565:815),body=band(325,200);
   for(let i=0;i<x.length;i++){
    const t=i/rate,u=t/dur,n=noise(),env=Math.sin(Math.PI*u)**1.35;
    x[i]=env*(.025*air(n)*(1-u)+.021*body(n));
    if(breath)x[i]+=.009*env*Math.sin(tau*(345*t-99*t*t));
   }
   if(land){
    ring(.002,148,.034,.053,.008);ring(.023,178,.025,.048,.007);
    ring(.014,402,.012,.023,.003);
   }else if(!breath)ring(.01,281,.011,.032);
  }else if(id==='meow'||id==='joy'){
   // Small voiced chirp, with a soft onset and a falling vowel formant.
   let phase=0;
   const hello=id==='meow',nasal=band(1110,510);
   for(let i=0;i<x.length;i++){
    const t=i/rate,u=t/dur,env=Math.sin(Math.PI*u)**1.12;
    const tone=(hello?446:585)+(hello?207:115)*Math.sin(Math.PI*u)-u*(hello?70:175);
    phase+=tau*(tone+5*Math.sin(tau*7*t))/rate;
    const voice=Math.sin(phase)+.43*Math.sin(2*phase)+.13*Math.sin(3*phase);
    x[i]=(hello?.033:.019)*env*(.74*voice+.36*nasal(voice+.13*noise()));
   }
  }else if(id==='ride'||id==='land'){
   // The hollow timber frame answers the latch, lower and heavier on landing.
   const up=id==='ride',p=up?1.19:1;
   ring(0,177*p,.056,.042);ring(.001,372*p,.04,.025);
   ring(0,686*p,.028,.018);ring(.003,1198*p,.016,.011);
   ring(.028,232*p,.022,.031);ring(.029,481*p,.012,.017);
   const felt=band(870,1140),wire=band(1080,415),wood=band(188,83);
   for(let i=0;i<x.length;i++){
    const t=i/rate,n=noise();
    x[i]+=.087*felt(n)*Math.exp(-103*t);
    if(up){
     const cog=Math.cos(tau*(17*t+16*t*t))**10;
     x[i]+=Math.sin(Math.PI*t/dur)*(.08*wood(cog)+.013*wire(n*(cog+.2)));
    }
   }
  }else if(id==='pass'){
   const low=band(350,265),high=band(1100,640),wheel=band(162,67);
   for(let i=0;i<x.length;i++){
    const k=i/x.length,n=noise(),roll=Math.cos(tau*(3*k+3*k*k))**6;
    x[i]=Math.sin(Math.PI*k)**2*(.079*low(n)+.043*(1-k)*high(n)+.054*wheel(roll));
   }
   ring(.265,272,.019,.033);ring(.268,810,.008,.014);
  }else if(id==='key'){
   // Tiny double contact, then a crystal high C resolving the arpeggio.
   for(const [at,f,a] of [[0,1568,.026],[.041,2093,.021],[.129,1046.5,.044],[.222,2093,.016]]){
    ring(at,f,a,.205);ring(at,f*1.005,a*.38,.10);
    ring(at,f*2.39,a*.26,.057);ring(at,f*3.93,a*.11,.027);
   }
  }else if(id==='hint'){
   ring(0,987.77,.034,.083);ring(.083,1318.51,.033,.1);ring(.083,2638,.01,.077);
  }else{
   const f=[523.25,659.26,783.99][Number(id.at(-1))-1];
   ring(0,f,.053,.17,.005);ring(.001,f*2.002,.013,.082);
   ring(0,f*2.755,.006,.052);ring(.014,f*4.097,.004,.043);
   ring(.075,f*2,.011,.11,.015);
  }
  for(let i=0;i<x.length;i++)x[i]*=Math.min(1,i/(.0012*rate),(x.length-1-i)/(.021*rate));
  buffers.set(id,buf);return buf;
 }
 function trigger(id,group,delay=0){
  if(!channels.has(audio))channels.set(audio,new Map());
  const voices=channels.get(audio),old=voices.get(group),buf=sample(id),now=audio.currentTime;
  const src=audio.createBufferSource(),g=audio.createGain();
  src.buffer=buf;src.connect(g);g.connect(audio.destination);
  if(group==='fur'||group==='wood'||id==='pass')src.playbackRate.value=.965+Math.random()*.07;
  if(old&&old.start>=now)old.src.stop(now);
  else if(old){
   old.g.gain.setValueAtTime(1,now);
   old.g.gain.linearRampToValueAtTime(0,now+.012);
   old.src.stop(now+.013);
  }
  src.onended=()=>{
   if(voices.get(group)?.src===src)voices.delete(group);
   src.disconnect();g.disconnect();
  };
  src.start(now+delay);voices.set(group,{src,g,start:now+delay});
 }
 return function foley(event,n=1){
  if(!sound||!audio||audio.state==='closed'||document.hidden||!Object.prototype.hasOwnProperty.call(lengths,event))return;
  try{
   if(event==='order')trigger('ding'+(n===2||n===3?n:1),'chime');
   const group=event==='order'||event==='success'||event==='pet'?'fur':event==='ride'||event==='land'?'wood':event;
   trigger(event,group,event==='order' ? .045 : 0);
  }catch{}
 };
})();


// Camera and articulated player character. The illustration supplies the fur, eyes
// and costume textures. Each part uses its own pivot, depth and motion.
function makePortrait(){
 const canvas=el('kitten'),skin=el('fur'),ctx=canvas.getContext('2d',{alpha:true});
 const PI=Math.PI,rad=PI/180,clamp=x=>Math.min(1,Math.max(0,x));
 let live=false,paintLast=null,quality=0,qualityY=0,model=null;
 canvas.style.aspectRatio='1654 / 1632';
 function surface(w,h){
   const b=document.createElement('canvas');b.width=w;b.height=h;return b
 }
 function shape(c,d,paint){
   c.fillStyle=paint;c.fill(typeof d==='string'?new Path2D(d):d)
 }
 function oval(c,x,y,rx,ry,color,angle=0){
   c.beginPath();c.ellipse(x,y,rx,ry,angle,0,2*PI);c.fillStyle=color;c.fill()
 }
 function gradient(c,x,y,r,colors){
   const g=c.createRadialGradient(x,y,0,x,y,r);
   colors.forEach(([f,z])=>g.addColorStop(f,z));return g
 }
 function rotate(c,x,y,deg){
   c.translate(x,y);c.rotate(deg*rad);c.translate(-x,-y)
 }
 function tile(x,y,w,h,draw){
   const b=surface(w,h),c=b.getContext('2d');c.translate(-x,-y);draw(c);
   return (to=ctx)=>to.drawImage(b,x,y)
 }
 function part(x,y,w,h,outline,fade=0){
   return tile(x,y,w,h,c=>{
     c.drawImage(skin,0,0);c.globalCompositeOperation='destination-in';
     if(fade){
       const mask=surface(w,h),m=mask.getContext('2d');m.translate(-x,-y);
       if('filter' in m)m.filter='blur('+fade+'px)';
       shape(m,outline,'black');c.drawImage(mask,x,y)
     }else shape(c,outline,'black')
   })
 }
 function assemble(){
   const tailMask='M-20 440H172C284 453 310 523 249 596Q162 699 248 881Q299 925 320 1017L300 1129Q131 1149 -20 1121Z';
   const tail0=part(0,432,354,762,tailMask,1.5);
   const left=part(170,5,372,505,'M147 -20H490L489 162L528 238Q393 383 325 491L263 464L185 443Z',3);
   const right=part(835,4,419,538,'M973 0H1280V536L1090 497Q1006 348 866 265L889 180Z',3);
   const head=part(40,0,1214,940,
     'M513 180L479 15L793 -22L951 62L908 177Q925 207 978 241Q1116 324 1148 489L1263 503L1260 889L1094 824L1067 823Q961 886 889 893Q887 867 855 874L732 913Q697 904 664 912Q540 849 515 882Q422 855 365 821L258 910L303 774Q220 711 242 631L266 574Q286 515 298 467Q318 367 375 317Q433 246 513 211Z',2);
   const shoulder=tile(230,745,960,439,c=>{
     oval(c,695,920,348,164,gradient(c,664,961,330,[[0,'#996238'],[.82,'#a96230'],[1,'#c57432']]));
     const chest=gradient(c,675,988,454,[[0,'#deb485'],[.56,'#b57644'],[.94,'#9b461d'],[1,'#602719']]);
     shape(c,'M351 1047C312 899 476 769 668 764Q1000 747 1050 996Q999 1157 930 1154Q636 1171 416 1132Z',chest);
     const upper='M270 1140Q275 973 378 848Q447 851 513 870Q689 931 919 875L992 833Q1108 884 1124 1028Q1119 1135 1015 1143Q780 1160 544 1157Z';
     // Undercoat and shoulders remain in place when a paw lifts off the sill.
     for(const side of [-1,1]){
       c.save();c.translate(side===1?919:470,1031);c.scale(side,1);
       c.beginPath();c.ellipse(0,0,125,124,.35,0,Math.PI*2);c.clip();
       c.drawImage(skin,537,783,184,68,-128,-125,259,253);
       c.fillStyle=gradient(c,28,80,213,[[0,'#9b4e2970'],[1,'#6a2c0dac']]);c.fillRect(-150,-160,300,340);c.restore();
     }
     c.save();c.clip(new Path2D(upper));c.drawImage(skin,0,0);c.restore();
   });

   const bow=part(412,811,570,236,'M439 842Q524 878 584 881L685 920L763 899L867 870L967 862L910 942Q912 1016 874 1032L745 990L647 982Q484 1091 503 930Z',4);
   const bell=part(603,946,197,184,'M646 980Q680 969 696 953L710 955L718 971Q788 984 783 1055L766 1062Q750 1117 699 1113Q631 1111 631 1052L619 1052Q616 998 646 980Z',1.25);
   const pawL=part(198,878,448,376,'M232 1132C297 919 545 918 597 1122Q615 1176 573 1259H203Z',4);
   const pawR=part(753,884,443,370,'M799 1124C838 954 1070 922 1125 1096Q1167 1229 1042 1256H808Q780 1161 799 1124Z',3);
   const jaw=part(612,654,350,179,'M638 677Q732 748 808 681Q861 729 928 679L907 786Q832 841 683 780Z',4);
   const snout=part(591,551,393,173,'M594 657Q647 606 745 589Q819 563 901 589Q990 644 925 681Q855 732 805 683Q728 741 594 657Z',5);
   const eyeA=buildEye(0), eyeB=buildEye(1);
   const pawPads=tile(-180,-144,360,288,c=>{
     const pink=(x,y,r)=>gradient(c,x-r*.17,y-r*.35,r*1.1,[[0,'#ffe0ce'],[.18,'#ffb4a1'],[.64,'#ef837a'],[.88,'#ca615a'],[1,'#9a4332']]);
     for(const [x,y,a,l] of [[-98,-11,-27,23],[-40,-53,-9,25],[27,-56,9,25],[90,-25,23,23]]){
       oval(c,x,y+2,l+4,35,'#99463266',a*rad);
       oval(c,x,y,l,31,pink(x,y,32),a*rad);
     }
     shape(c,'M-63 63C-95 32 -51 17 -38 3Q-6 -33 29 1C48 17 102 37 62 61C34 78 21 55 -4 57C-26 57 -41 81 -63 63Z',pink(0,44,74))
   });
   return {left,right,tail0,head,shoulder,pawL,pawR,pawPads,jaw,snout,bell,bow,eyeA,eyeB}
 }

 // Each eye sits behind a pair of articulated lids and a fixed orbital rim.
 function buildEye(id){
   const settings=id?{x:970,y:496,w:108,h:105,angle:-.063,ix:989,iy:505,rx:86,ry:98}
                    :{x:572,y:507,w:136,h:106,angle:.044,ix:610,iy:518,rx:96,ry:98};
   const {x,y,w,h,angle,ix,iy,rx,ry}=settings;
   const iris=tile(-rx-1,-ry-1,2*rx+2,2*ry+2,c=>{
     c.beginPath();c.ellipse(0,0,rx,ry,0,0,2*PI);c.clip();c.drawImage(skin,-ix,-iy)
   });
   // Soft fur over the eye sockets, revealed only where the lids close.
   const fur=tile(-184,-158,368,316,c=>{
     const skinTone=gradient(c,id?12:-22,-54,197,[[0,id?'#ffc372':'#ffd890'],[.64,id?'#e98d43':'#f3a347'],[1,id?'#b45820':'#d06926']]);
     oval(c,0,0,w+38,h+40,skinTone);
     c.globalCompositeOperation='soft-light';c.globalAlpha=.81;
     c.drawImage(skin,672,352,182,193,-w-38,-h-40,2*w+76,2*h+80);
     c.globalCompositeOperation='destination-in';c.globalAlpha=1;
     const m=c.createRadialGradient(0,0,0,0,0,1);
     m.addColorStop(0,'black');m.addColorStop(.87,'black');m.addColorStop(1,'#0000');
     c.scale(w+38,h+40);c.fillStyle=m;c.fillRect(-2,-2,4,4)
   });
   const light=gradient(ctx,-12,-14,w*1.4,[[0,'#fffdfa'],[.56,'#ffefe6'],[.85,id?'#b39a9c':'#d29d77'],[1,'#87524c']]);
   return function(c,ax,ay,closure,joy){
     c.save();c.translate(x,y);c.rotate(angle);
     // A smile lifts the outer corners and forms a curved, crescent-shaped crease.
     const lid=clamp(closure),boost=clamp((lid-.025)*7);
     if(boost>0){c.globalAlpha=boost;fur(c);c.globalAlpha=1}
     const b=1-lid;
     const outer=48-3*lid, inner=61-19*lid;
     const from=id?inner:outer,to=id?outer:inner;
     const squint=18-40*joy;
     const apex=-h-4,base=h;
     const u=apex*b+squint*lid,down=base*b+squint*lid;
     const l=-w+2,r=w-2;
     const path=new Path2D();
     path.moveTo(l,from);
     path.bezierCurveTo(l-21*b,from-114*b-35*lid,-w*.58,u,0,u);
     path.bezierCurveTo(w*.59,u,r+10*b,to-111*b-35*lid,r,to);
     const top=new Path2D(path);
     path.bezierCurveTo(w*(.91*b+.78*lid),to+50*b-29*lid,w*.49,down,0,down);
     path.bezierCurveTo(-w*.50,down,-w*(.95*b+.78*lid),from+52*b-29*lid,l,from);
     path.closePath();
     if(b>.035){
       c.save();c.clip(path);c.fillStyle=light;c.fillRect(-175,-130,350,270);
       const sx=id?16:37, sy=id?5:7;
       const cx=sx+(ax-.62)*(id?29:42),cy=sy+ay*38;
       c.save();c.translate(cx,cy);
       const yaw=(ax-.48)*.35,pitch=ay*.31;
       c.scale(Math.cos(yaw),Math.cos(pitch));iris(c);c.restore();
       const shade=c.createLinearGradient(0,u,0,down+10);
       shade.addColorStop(0,'#230f28ac');shade.addColorStop(.17,'#34234920');shade.addColorStop(.51,'#ffffff00');shade.addColorStop(1,'#6a281428');
       c.fillStyle=shade;c.fillRect(-172,-142,344,285);
       oval(c,cx+rx*.48-ax*4,cy+ry*.45-ay*5,5,5,'#fff2cdac');
       c.restore();
       c.strokeStyle='#662d1a';c.lineWidth=5;c.stroke(path)
     }
     c.lineCap='round';c.lineWidth=11+3*lid;c.strokeStyle='#421c13';c.stroke(top);
     c.strokeStyle='#210d10';c.lineWidth=6+3*lid;c.stroke(top);
     c.restore()
   }
 }


 let bellA=0,bellV=0;
 function draw(pose){
   paintLast=pose;
   if(!live||!quality||document.hidden||window.diorama?.active)return;
   const {t,dt,sightX,sightY,neckX,neckY,tilt,pleased,point,win,play,bat,jump,wind,land,blink,breath,m,p,r,flickTime,earSide,anticipate}=pose;
   const c=ctx,M=model, wave=Math.max(pleased,bat,point);
   const sin=Math.sin;
   const pulse=(v,d)=>v<0||v>d?0:sin(PI*v/d)**2;
   const stride=jump*58-wind*12-land*9;
   const rise=breath*10+bat*21-anticipate*15+stride-11*pleased-15*point+play*8;
   const dx=neckX*31+22*bat+14*point-12*play-pleased*12;
   const dy=-rise+neckY*16+1.6*pleased*sin(62*t);
   const roll=tilt*.73-1.6*neckX;
   const hx=neckX*9, hy=neckY*7;
   const joy=Math.max(win,pleased);
   c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,canvas.width,canvas.height);
   c.setTransform(quality,0,0,qualityY,200*quality,198*qualityY);
   const shadow=(x,y,w,alpha)=>{
     c.save();c.translate(x,y);c.scale(w,36);
     oval(c,0,0,1,1,gradient(c,0,0,1,[[0,'rgba(44,14,24,'+alpha+')'],[1,'rgba(44,14,24,0)']]));
     c.restore()
   }
   shadow(437,1197,208,.72*(1-jump));shadow(954,1197,198,.7*(1-jump)*(1-wave));
   // The tail balances the reach, with inertia at the base.
   c.save();c.translate(0,-stride*.75);
   rotate(c,288,1092,7.3*sin(2.07*t)+2.7*sin(3.5*t-.73)+3*pleased*sin(t*9)-2.5*bat);
   M.tail0();
   c.restore();

   c.save();c.translate(dx*.17,-stride*.86-breath*3);
   M.shoulder();
   c.save();c.translate(dx*.07,dy*.14+stride*.14);rotate(c,701,927,roll*.2);
   M.bow();c.restore();
   c.restore();

   // Head, two ear hinges, the lower jaw and the eyes are independently posed.
   c.save();c.translate(dx,dy);rotate(c,714,637,roll);
   for(const side of ['L','R']){
     const sign=side==='L'?1:-1;
     const a=sign*(earSide===side?pulse(t-flickTime,.19)-.48*pulse(t-flickTime-.17,.25):0);
     const ear= -a*16+sign*(-8.4*pleased+2.6*win+1.25*sin(2*t+sign)-4.5*anticipate)+neckX*3;
     c.save();rotate(c,sign>0?381:1049,355,ear*.8);
     if(sign>0)M.left();else M.right();c.restore()
   }
   c.translate(hx*.6,hy*.6);
   M.head();
   c.save();c.lineCap='round';
   for(const [a,b] of [[0,0],[94,72]]){
     c.beginPath();c.moveTo(615,639+b*.31);
     c.quadraticCurveTo(348+a*.27,570+b*1.1,112+a,646+b);
     c.lineWidth=2.2;c.strokeStyle='#fff9edba';c.stroke()
   }
   c.restore();
   const closure=Math.max(blink,joy);
   M.eyeA(c,sightX,sightY,closure,joy);
   M.eyeB(c,sightX,sightY,closure,joy);
   // A jaw hinge leaves the nose and upper teeth in place as Plush talks.
   const syllable=.99*pulse(m,.26)+.72*pulse(m-.26,.43);
   const jawA= -11-1.3*breath+22*syllable+18*win+10*pleased-7*play;
   c.save();c.translate(0,jawA);
   if(jawA>0)shape(c,'M686 680H891L855 735Q810 766 737 743Z','#390d10');
   M.jaw();c.restore();
   c.save();c.translate(0,1.4*breath+1.8*sin(22*t)*pulse(t-flickTime,.59));
   M.snout();c.restore();c.restore();

   // A damped physical pendulum keeps swinging briefly after landing.
   const goal=-roll*.74+sin(2.35*t)*2.1+sin(18*r)*point*16+15*jump+pleased*4;
   if(dt>0){
     bellV+=(goal-bellA)*150*dt;bellV*=Math.exp(-7.6*dt);bellA+=bellV*dt
   }
   c.save();c.translate(dx*.36,-stride*.68+dy*.15);rotate(c,702,962,bellA);M.bell();c.restore();
   function foreleg(right,effort){
     const x=right?963:432,y=1126,dir=right?1:-1;
     const up=right?Math.max(point*130,bat*345,pleased*152):play*95;
     const advance=right?Math.max(89*point,150*bat,61*pleased):play*63;
     const px=x+dir*(advance+24*jump)+dx*.06,py=y-up-jump*82+land*9;
     const angle=dir*(effort*20+jump*7+bat*7+pleased*8*sin(p*9));
     const palm=clamp((effort-.24)/.54);
     if(up>22){
       c.save();c.globalAlpha=clamp((up-22)/50);c.translate(x,y-stride-53);c.scale(dir,1);
       const fold=new Path2D('M-157 -40Q-37 -86 168 -112Q194 92 -22 84L-162 81Z');
       c.clip(fold);c.drawImage(skin,601,795,227,71,-171,-120,370,210);c.fillStyle=gradient(c,9,-42,205,[[0,'#772708ce'],[.76,'#ad591e68'],[1,'#9b4e2970']]);c.fillRect(-178,-117,381,215);c.restore();
       const elbowX=x+dir*(12+26*effort),elbowY=1050-stride;
       c.save();c.lineCap='round';
       const arm=new Path2D();arm.moveTo(x-dir*28,1006-stride);arm.quadraticCurveTo(elbowX,elbowY,px,py);
       oval(c,x,1020-stride,106,108,gradient(c,x+49,1040-stride,160,[[0,'#f9a53b'],[.56,'#da671f'],[.79,'#b85422'],[1,'#82361400']]));
       const angleA=Math.atan2(Math.min(-20,py-elbowY),px-elbowX),nx=-Math.sin(angleA),ny=Math.cos(angleA);
       const shade=c.createLinearGradient(px-nx*98,py-ny*98,px+nx*98,py+ny*98);
       [[0,'#8e3715'],[.15,'#bc4a15'],[.52,'#ea8727'],[.83,'#ffba58'],[1,'#ffdb8d']].forEach(v=>shade.addColorStop(...v));
       c.strokeStyle=shade;c.lineWidth=168;c.stroke(arm);
       const a=Math.hypot(py-elbowY,px-elbowX);
       if(a>10){
         c.save();c.translate(elbowX,elbowY);c.rotate(angleA);
         const fur=new Path2D('M-70 -44Q-40 -114 39 -102L'+a+' -85V89L12 97C-76 99 -127 16 -70 -44Z');
         c.clip(fur);c.drawImage(skin,965,889,74,89,-110,-107,a+146,215);
         c.globalCompositeOperation='soft-light';c.fillStyle=c.createLinearGradient(0,-100,0,100);
         c.fillStyle.addColorStop(0,'#ad5623');c.fillStyle.addColorStop(.5,'#ffb950');c.fillStyle.addColorStop(1,'#fff2dc');c.fill(fur);c.restore()
       }
       c.restore()
     }
     c.save();c.translate(px,py);c.rotate(angle*rad);
     c.scale(1+.02*jump,1+.12*palm-.04*land);
     c.translate(-x,-y);
     if(palm>0){
       c.globalAlpha=palm;
       oval(c,x,y-9,152,102,gradient(c,x+17,y-15,158,[[0,'#ffdbad'],[.7,'#ffdaa7'],[1,'#dd8b50']]));
       c.globalAlpha=1
     }
     if(right)M.pawR();else M.pawL();
     if(palm>0){
       c.translate(x,y-12);c.globalAlpha=palm;
       oval(c,0,0,149,106,gradient(c,0,0,153,[[0,'#ffd7a3'],[.47,'#ffdaa7dc'],[1,'#ffe7c000']]));
       M.pawPads()
     }
     c.restore()
   }
   foreleg(false,play);foreleg(true,wave)
 }
 function fitCanvas(){
   if(!live||document.hidden||window.diorama?.active)return;
   // CSS layout sizes exclude the temporary entrance transform of a dialog.
   const css=getComputedStyle(canvas),dpr=canvasDensity();
   const w=Math.round(parseFloat(css.width)*dpr),h=Math.round(parseFloat(css.height)*dpr);
   if(!w||!h)return;
   if(canvas.width!==w||canvas.height!==h||!quality){
     if(canvas.width!==w)canvas.width=w;
     if(canvas.height!==h)canvas.height=h;
     ctx.imageSmoothingEnabled=true;
     ctx.imageSmoothingQuality='high';
     quality=w/1654;qualityY=h/1632;
     if(paintLast)draw(paintLast)
   }
 }
 // Keep the full-resolution source fragments in their native atlas space.
 // Only assemble the fallback on devices that actually need it.
 function init(){
   if(document.hidden||!skin.naturalWidth||window.diorama?.active||
      document.documentElement.classList.contains('plush-loading')||
      (dialog.open&&!dialog.contains(plush)))return;
   if(live){fitCanvas();return}
   try{
     model=assemble();live=true;fitCanvas();plush.classList.add('rigged');
     if(typeof ResizeObserver==='function')new ResizeObserver(fitCanvas).observe(canvas);
     else window.addEventListener('resize',fitCanvas);
   }catch(e){live=false;console.error(e)}
 }
 skin.addEventListener('load',init,{once:true});
 window.addEventListener('rkresize',fitCanvas);
 document.addEventListener('visibilitychange',init);
 dialog.addEventListener('close',init);
 if(typeof MutationObserver==='function'){
   new MutationObserver(init).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
 }
 if(skin.complete)init();
 return draw
}


// Plush is articulated in his own coordinate space. The eyes pick a target
// before the neck catches up. The paws stay planted through breathing and turns.
function makePlush(){
 const renderCat=makePortrait();
 const parts=Object.fromEntries([...plush.querySelectorAll('[id]')].map(n=>[n.id,n]));
 const tr=(id,value)=>parts[id].setAttribute('transform',value);

 const sin=Math.sin,pi=Math.PI,bound=(v,min=-1,max=1)=>Math.min(max,Math.max(min,v));
 const mix=(v,target,dt,speed)=>v+(target-v)*(1-Math.exp(-dt*speed));
 const shift=(x,y)=>'translate('+x.toFixed(2)+' '+y.toFixed(2)+')';
 const rot=(a,x,y)=>'rotate('+a.toFixed(2)+' '+x+' '+y+')';
 const pulse=(v,d=1)=>v<0||v>d?0:sin(pi*v/d)**2;
 const smooth=x=>(x=bound(x,0,1))*x*(3-2*x);
 const windowed=(time,a,b,c,d)=>smooth((time-a)/(b-a))*(1-smooth((time-c)/(d-c)));
 let start=performance.now(),prev=start,time=0,frameId=0;
 let sightX=.23,sightY=-.12,neckX=.1,neckY=0,posX=0,posY=0,follow=-10;
 let idleX=.59,idleY=-.14,idleTime=1.5,blinkTime=1.85,flickTime=.68,earSide='L',double=false;
 let pet=-30,paw=-30,stretch=-30,prize=-30,focus=-30,say=-30,forceTime=0,targetX=0,targetY=0;
 let first=true, tracking=null;
 let visitor=6.6,scatter=-10,flies=[],shoo=0;
 function dismiss(){
    if(time>=visitor&&time<visitor+4.9){scatter=time;shoo=Number(parts.bug.getAttribute('opacity'))}
    visitor=time+rand(14,22);
 }
 // Cubic flight with a short hover, a dive to the whiskers and a quick escape.
 const orbit=[[0,8,105],[.65,66,33],[1.3,146,69],[2.12,238,70],[2.7,311,132],[3.26,323,193],[3.55,334,155],[3.98,307,27],[4.9,184,-4]];
 function firefly(t){
   const u=t-visitor;
   if(u<0&&t-scatter>=.22&&flies.length===0)return null;
   if(u>4.9){visitor=t+rand(16,25);flies=[];parts.bug.setAttribute('opacity',0);parts.traces.setAttribute('opacity',0);return null}
   if(u<0){
     const alpha=shoo*(1-smooth((t-scatter)/.22));
     parts.bug.setAttribute('opacity',alpha);parts.traces.setAttribute('opacity',alpha);
     if(!alpha)flies=[];return null
   }
   let i=0;
   while(i<orbit.length-2&&u>orbit[i+1][0])i++;
   const a=orbit[Math.max(0,i-1)],b=orbit[i],c=orbit[i+1],d=orbit[Math.min(i+2,orbit.length-1)];
   const w=(u-b[0])/(c[0]-b[0]),alpha=windowed(u,0,.39,4.22,4.89);
   const get=k=>b[k]+.5*w*(c[k]-a[k]+w*(2*a[k]-5*b[k]+4*c[k]-d[k]+w*(3*b[k]-3*c[k]+d[k]-a[k])));
   const x=get(1)+6*sin(u*8.6),y=get(2)+6*sin(u*11)+4*sin(u*4);
   tr('bug',shift(x,y)+rot(14*sin(6*u)+22,0,0));
   parts.bug.setAttribute('opacity',alpha);
   tr('wings','scale('+(Math.abs(sin(29*u))*.75+.26)+' 1)');
   tr('flash','scale('+(1+.14*sin(12*u))+')');
   flies.unshift([x,y]);if(flies.length>20)flies.pop();
   parts.traces.setAttribute('opacity',alpha*.8);
   Array.from(parts.traces.children).forEach((a,i)=>{
     const v=flies[Math.min(flies.length-1,2*(i+1))];a.setAttribute('cx',v[0]);a.setAttribute('cy',v[1]+i*.65)
   });
   return {x:(x-222)/108,y:(y-137)/116,anticipate:pulse(u-2.67,.54),bat:windowed(u,3.03,3.29,3.38,3.87),wonder:windowed(u,.1,.7,3.57,4.63)}
 }

 function look(clientX,clientY,life=.85,manual=false){
   if(reduced.matches)return;
   const b=plush.getBoundingClientRect();
   const x=(clientX-b.left-b.width*.622)/Math.max(1,b.width),y=(clientY-b.top-b.height*.41)/Math.max(1,b.height);
   const length=Math.hypot(x,y),amount=1/Math.max(.45,length);
   if(manual){if(time>=visitor||visitor-time<1.6)dismiss();posX=x*amount;posY=y*amount;follow=time+life}
   else{targetX=x*amount;targetY=y*amount;forceTime=time+life}
 }
 function attend(node,life=.85){
   if(!node)return;
   const b=node.getBoundingClientRect();
   look(b.left+b.width*.5,b.top+b.height*.5,life)
 }
 function act(what,node){
   if(what==='pet'||what==='reach'||what==='focus'||what==='win')dismiss();
   if(what==='pet'){pet=time;forceTime=0;follow=0}
   if(what==='stroke'){if(time-pet>.56)pet=time-.48;forceTime=0;follow=0}
   if(what==='reach')paw=time;
   if(what==='speak')say=time;
   if(what==='focus'){focus=time;say=time}
   if(what==='win'){prize=time;say=time}
   if(what==='reset'){tracking=null;dismiss();visitor=time+6.6;pet=paw=prize=stretch=say=focus=-30;forceTime=0;idleTime=time+1;idleX=.62;idleY=-.08}
   if(node)attend(node,what==='focus'?1.9:.74);
 }
 function tick(stamp){
   frameId=0;
   const dt=bound((stamp-prev)*.001,0,.052);
   if(!first&&dt<.014&&stamp!==0&&!reduced.matches){resume();return}
   prev=stamp;
   if(!reduced.matches)time+=dt;
   const t=time;
   if(tracking&&tracking.isConnected)attend(tracking,.26);else tracking=null;
   if(t>idleTime){
     const n=Math.random();
     if(n<.24){idleX=-.65;idleY=-.6}
     else if(n<.48){idleX=0;idleY=.03}
     else if(n<.71){idleX=.72;idleY=.36}
     else {idleX=.57;idleY=-.6}
     idleTime=t+rand(1.4,3.8);
     if(n<.19&&t-stretch>10&&t>forceTime&&t>follow)stretch=t;
   }
   if(t-blinkTime>.6){blinkTime=t+rand(1.55,4.7);double=Math.random()<.19}
   if(t-flickTime>.64){flickTime=t+rand(1.1,4.8);earSide=Math.random()>.48?'L':'R'}
   const fly=firefly(t),bat=fly?.bat||0,wonder=fly?.wonder||0;
   const p=t-pet,r=t-paw,j=t-prize,f=t-focus,z=t-stretch,m=t-say;
   const pleased=windowed(p,0,.19,.92,1.43),play=windowed(z,0,.55,1.05,1.68)*(t>forceTime&&t>follow?1:0);
   const jump=sin(pi*bound((j-.09)/.51,0,1)),wind=pulse(j,.14),land=pulse(j-.59,.26);
   const win=windowed(j,.045,.18,.52,.9),point=windowed(r,0,.19,.32,.61);
   const blink=windowed(t-blinkTime,0,.076,.10,.215)+(double?windowed(t-blinkTime,.26,.33,.36,.5):0);
   const happy=Math.max(pleased,win*.99),breath=sin(t*2.35)+.12*sin(t*4.7);

   const goalX=fly?bound(fly.x):t<forceTime?targetX:t<follow?posX:idleX,goalY=fly?bound(fly.y):t<forceTime?targetY:t<follow?posY:idleY;
   sightX=mix(sightX,goalX*(1-happy),dt,21);sightY=mix(sightY,goalY*(1-happy),dt,21);
   neckX=mix(neckX,sightX,dt,6.6);neckY=mix(neckY,sightY,dt,6.8);
   const tilt=neckX*3.1-6*bat+4*wonder*sin(t*4.4)+6*play+pleased*(7*sin(p*6)-6)+.85*sin(t*1.72)-5*pulse(f,.86)-6*jump;
   const pose={t,dt,attentive:!!fly||t<forceTime||t<follow,sightX,sightY,neckX,neckY,tilt,pleased,point,win,play,bat,jump,wind,land,blink,breath,m,p,r,flickTime,earSide,anticipate:fly?.anticipate||0,focus};
   if(window.rooftop)window.rooftop.pose=pose;
   if(!window.diorama?.active)renderCat(pose);
   first=false;
   resume();
 }
 function resume(){if(!frameId&&!document.hidden&&(!dialog.open||screen==="victory"||screen==="finale")&&!reduced.matches)frameId=requestAnimationFrame(tick)}
 document.addEventListener('pointermove',e=>{if(!dialog.open&&e.pointerType!=='touch')look(e.clientX,e.clientY,2.1,true)},{passive:true});
 document.addEventListener('pointerdown',e=>{if(!dialog.open)look(e.clientX,e.clientY,1,true)},{passive:true});
 document.addEventListener('visibilitychange',resume);
 dialog.addEventListener('close',resume);
 reduced.addEventListener?.('change',()=>{if(reduced.matches){first=true;time=0;act('reset');tick(0)}else resume()});
 tick(start);
 return {act,attend,wake:resume,track(node){tracking=node}}
}
const kitten=makePlush();

// A shared clock keeps the meshes and the HTML fallback in the same phase.
// The analytic response of a damped mass to a unit step, normalized at the end.
function spring(t,z=.69,w=9.4){
 const b=Math.sqrt(1-z*z),s=x=>1-Math.exp(-w*z*x)*(Math.cos(b*w*x)+z/b*Math.sin(b*w*x));
 return t<=0?0:t>=1?1:s(t)/s(1);
}
const pending=[];
let waveStart=-1e4;
const visual=window.rooftop={
 state:'',lift:1,urgent:-1,sand:0,locked:-1,opening:null,rattle:-1e4,swap:null,impact:-1e4,pose:null,flash:[-1e4,-1e4,-1e4],prize:null,
 foley,preview:-1,done:[false,false,false],double:false,get meta(){return meta},
 get moving(){return busy},get reduced(){return reduced.matches},
 get mode(){return screen},get wave(){return waveStart},
 get tilt(){return reduced.matches?[0,0]:tilt}
};
let tilt=[0,0],calibration=null;
window.tiltOn=false;
window.stopTilt=()=>{
 window.removeEventListener('deviceorientation',orient);
 calibration=null;tilt=[0,0];window.tiltOn=false;
};
reduced.addEventListener?.('change',()=>{if(reduced.matches)window.stopTilt()});
function orient(e){
 if(reduced.matches||!Number.isFinite(e.gamma)||!Number.isFinite(e.beta))return;
 if(!calibration)calibration=[e.gamma,e.beta];
 const clamp=n=>Math.min(1,Math.max(-1,n/18));
 const a=(screenAngle()*Math.PI)/180,dx=clamp(e.gamma-calibration[0]),dy=clamp(e.beta-calibration[1]);
 tilt=[dx*Math.cos(a)+dy*Math.sin(a),dy*Math.cos(a)-dx*Math.sin(a)];
}
function screenAngle(){return window.screen.orientation?.angle||window.orientation||0}
window.enableTilt=async()=>{
 if(!window.DeviceOrientationEvent||reduced.matches)return false;
 try{
  if(typeof DeviceOrientationEvent.requestPermission==='function'&&await DeviceOrientationEvent.requestPermission()!=='granted')return false;
  calibration=null;window.addEventListener('deviceorientation',orient,{passive:true});window.tiltOn=true;return true
 }catch{return false}
};
window.addEventListener('orientationchange',()=>calibration=null);
document.addEventListener('pointermove',e=>{
 if(e.pointerType==='mouse'&&!reduced.matches)tilt=[2*e.clientX/innerWidth-1,2*e.clientY/innerHeight-1];
},{passive:true});
document.addEventListener('pointerleave',()=>tilt=[0,0]);
const carY=i=>'translateY('+(100*i)+'%)';
function clock(ms,step,speedup=true,direct=false){
 if(document.hidden){step(1);return Promise.resolve()}
 return new Promise((resolve,reject)=>{
  let elapsed=0,stamp=performance.now(),speed=1,id;
  function tick(now){
   try{
    const dt=Math.max(0,now-stamp);stamp=now;
    const target=speedup&&pending.length?1.86:1;
    speed+=(target-speed)*(1-Math.exp(-dt/19));
    elapsed+=dt*speed;
    const t=document.hidden||(!direct&&reduced.matches)?1:Math.min(1,elapsed/ms);
    step(t);
    if(t<1){id=requestAnimationFrame(tick);return}
    document.removeEventListener('visibilitychange',finish);resolve();
   }catch(error){document.removeEventListener('visibilitychange',finish);reject(error)}
  }
  function finish(){if(document.hidden){cancelAnimationFrame(id);tick(performance.now())}}
  document.addEventListener('visibilitychange',finish);
  tick(stamp);
 });
}
async function ride(to){
 const from=at;at=to;window.diorama?.refresh();
 el('reserveGoal')?.classList.toggle('lower',to===0);
 if(from===to)return;
 kitten.track(car);foley('ride');
 const ms=Math.abs(to-from)===1?270:295;
 function place(y){visual.lift=y;car.style.transform=carY(y)}
 if(reduced.matches||document.hidden){
  if(window.diorama?.active&&!document.hidden)await clock(65,p=>place(from+(to-from)*p),false,true);
  else{
   if(!document.hidden)car.animate?.([{transform:carY(from)},{transform:carY(to)}],{duration:65,easing:'linear'});
   place(to);
  }
 }else await clock(ms,t=>place(from+(to-from)*spring(t,.695,9.3)));
 impact();foley('land');
}
function impact(){
 if(reduced.matches)return;
 visual.impact=performance.now();
 playMotion(q('.platform',car),[{transform:'translateY(0)'},{transform:'translateY(17%)',offset:.19},{transform:'translateY(-8%)',offset:.48},{transform:'none'}],210);
 playMotion(q('.inside',car),[{filter:'none'},{filter:'brightness(1.7)',offset:.27},{filter:'none'}],210);
}
function exchange(f,back){
 if(document.hidden)return Promise.resolve();
 const nodes=[q('i',parcel),...rooms.children[f].querySelectorAll('.place i')];
 if(data().double)nodes.push(q('i',el('reserve')));
 const length=nodes.length,rects=nodes.map(n=>n.getBoundingClientRect());
 const moves=nodes.map((source,i)=>{
  const j=(i+(back?length-1:1))%length,out=back?j===3:i===3;
  const a=rects[i],b=rects[j],dx=b.left-a.left+(b.width-a.width)/2,dy=b.top-a.top+(b.height-a.height)/2;
  const clone=source.cloneNode(true);clone.classList.add('flying','cargo');
  clone.style.cssText='left:'+a.left+'px;top:'+a.top+'px;width:'+a.width+'px;height:'+a.height+'px;';
  fx.appendChild(clone);if(out)kitten.track(clone);
  source.style.visibility='hidden';
  return {clone,dx,dy,out,ratio:b.width/Math.max(1,a.width),size:Math.min(a.width,b.width)};
 });
 const dispose=()=>{moves.forEach(({clone})=>clone.remove());visual.swap=null};
 if(reduced.matches){
  // One short straight displacement with no bounce or particles.
  if(window.diorama?.active){
   const sw=visual.swap={floor:f,back,phase:0,straight:0,arc:0,lean:0,compress:0,direct:true};
   return clock(68,p=>{sw.arc=sw.straight=p},false,true).finally(dispose);
  }
  moves.forEach(({clone,dx,dy,ratio})=>{
   const a=clone.animate?.([{transform:'none'},{transform:'translate('+dx+'px,'+dy+'px) scale('+ratio+')'}],{duration:68,easing:'linear'});
   if(a)a.finished.catch(()=>{}).then(()=>clone.remove());else clone.remove();
  });
  return Promise.resolve()
 }
 const sw=visual.swap={floor:f,back,phase:0,straight:0,arc:0,lean:0,compress:0};
 return clock(309,t=>{
  const u=Math.min(1,t*1.11),a=t*t*(3-2*t);
  sw.phase=t;sw.straight=spring(u,.79,9);sw.arc=a;
  sw.lean=Math.sin(Math.PI*u)*(.4+.6*Math.sin(Math.PI*u))*(back?-1:1);
  sw.compress=Math.sin(Math.max(0,t-.65)*Math.PI*5.7)*.078;
  for(const {clone,dx,dy,out,ratio,size} of moves){
   const progress=out?a:sw.straight,lift=out?4*a*(1-a)*.84:.04*Math.sin(u*Math.PI);
   const roll=out?(back?13:-13)*4*a*(1-a):4.5*sw.lean;
   const scale=(1+progress*(ratio-1))*(1-(out?.12:0)*lift);
   clone.style.transform='translate3d('+dx*progress+'px,'+(dy*progress-size*lift)+'px,0) rotate('+roll+'deg) scale('+scale*(1+sw.compress)+','+scale*(1-sw.compress)+')';
  }
 }).finally(()=>{dispose();impact()})
}
function volley(btn){
 const rack=q('.rack',btn),plate=q('.plate',btn);
 visual.flash[Number(btn.dataset.floor)]=performance.now();
 city?.celebrate();kitten.act('win');window.diorama?.react('react_order_done');dots(rack,16);dots(plate,5);
 playMotion(q('.beam',btn),[{transform:'translateX(-104%)',opacity:0},{opacity:1,offset:.21},{opacity:.95,offset:.64},{transform:'translateX(104%)',opacity:0}],685);
 playMotion(q('.ticket',btn),[{transform:'scale(.96)'},{transform:'scale(1.09)',offset:.36},{transform:'none'}],390);
 playMotion(rack,[{filter:'brightness(1)'},{filter:'brightness(1.52) saturate(1.12)',offset:.3},{filter:'brightness(1)'}],630);
}
async function keyFlight(){
 const key=q('.art',parcel);
 if(!key||reduced.matches||document.hidden){foley('key');return}
 const a=key.getBoundingClientRect(),paw=plush.getBoundingClientRect();
 const x=a.left+a.width/2,y=a.top+a.height/2,X=paw.left+.65*paw.width,Y=paw.top+.79*paw.height;
 const mx=innerWidth*.5,my=innerHeight*.485,size=Math.min(innerWidth*.33,innerHeight*.24,216);
 const spark=key.cloneNode(true),aura=document.createElement('div');
 spark.classList.add('flying','flyingKey');aura.className='sunbeam';
 spark.style.cssText='left:'+a.left+'px;top:'+a.top+'px;width:'+a.width+'px;height:'+a.height+'px';
 fx.append(aura,spark);key.style.visibility='hidden';kitten.track(spark);dots(parcel,14);
 // The 3D catch begins under the last turn of the spinning key. Its clock is
 // shared with the flight so a frame drop cannot detach the key from the paws.
 const stage=window.diorama?.active?window.diorama:null;
 const k=visual.prize={x,y,size:a.width,angle:0,opacity:1,time:-1,arc:0,targetX:X,targetY:Y,endSize:size*.21};
 function set(x,y,w,angle,alpha=1){
  Object.assign(k,{x,y,size:w,angle,opacity:alpha});
  spark.style.opacity=alpha;
  spark.style.transform='translate3d('+(x-a.left-a.width/2)+'px,'+(y-a.top-a.height/2)+'px,0) perspective(540px) rotateY('+angle+'rad) scale('+w/a.width+')';
 }
 try{
  await clock(365,t=>{
   const p=spring(t,.78,8);set(x+(mx-x)*p,y+(my-y)*p,a.width+(size-a.width)*p,0);aura.style.opacity=Math.min(1,t*1.8);
  },false);
  if(!stage)foley('key');
  dots(spark,16);
  await clock(550,t=>{
   if(stage)k.time=.55*t-.25;
   set(mx,my,size*(1+.11*Math.sin(t*Math.PI)),2*Math.PI*spring(t,.82,7.4));
  },false);
  await clock(stage?(stage.catchAt-.30)*1000:470,t=>{
   const p=t*t*(3-2*t),f=4*p*(1-p);
   if(stage){k.time=.30+(stage.catchAt-.30)*t;k.arc=p}
   set(mx+(X-mx)*p,my+(Y-my)*p-Math.min(my,Y)*.58*f,size*(1-.79*p),Math.PI*2+.38*f,Math.min(1,(1-t)*7));
   aura.style.opacity=1-p;
  },false);
  kitten.act('win');dots(plush,13);
  if(stage&&stage===window.diorama){
   const settle=stage.hugAt+.27-stage.catchAt;
   await clock(settle*1000,t=>{k.time=stage.catchAt+settle*t},false);
  }else if(stage)foley('key');
 }finally{spark.remove();aura.remove();visual.prize=null}
}
function wrongOrder(f){
 const goal=row(data().goal,f),have=row(state,f);
 if(have===goal||[...goal].sort().join('')!==[...have].sort().join(''))return;
 const slot=[...goal].findIndex((a,i)=>have[i]!==a),btn=rooms.children[f],node=btn.querySelectorAll('.recipe>span')[slot];
 if(!node)return;
 node.classList.add('explain');
 guide('Посмотри на '+(slot+1)+'-е место слева. Там нужно поставить '+({A:'растение',B:'пластинку',C:'круассан'})[goal[slot]]+'.');
 waveStart=performance.now();kitten.act('reach',node);window.diorama?.react('react_hint');
}
function unlockDoor(btn){
 if(reduced.matches||document.hidden)return;
 const shade=document.createElement('span');shade.className='opening';
 const opening=visual.opening={floor:Number(btn.dataset.floor),t:0};
 shade.innerHTML='<i></i><i></i>'+latch;
 q('.rack',btn).appendChild(shade);
 foley('land');note(880,.04,.12,.021);
 clock(530,t=>{
   opening.t=t;
   const p=spring(Math.max(0,(t-.12)/.88),.9,6.6);
   shade.children[0].style.transform='perspective(380px) rotateY('+94*p+'deg)';
   shade.children[1].style.transform='perspective(380px) rotateY('+-94*p+'deg)';
   shade.lastElementChild.style.transform='translateY('+t*t*550+'%) rotate('+(22*Math.sin(t*5))+'deg)';
   shade.lastElementChild.style.opacity=Math.max(0,1-t*1.42);
 },false).finally(()=>{shade.remove();if(visual.opening===opening)visual.opening=null})
}


let lastPat=0;
function pat(){
 if(busy||dialog.open||Date.now()-lastPat<1200)return;lastPat=Date.now();
 unlockAudio();kitten.act('pet');foley('pet');window.diorama?.react('rooftop_interact');
 if(reduced.matches){
    plush.classList.add('loved');
    setTimeout(()=>plush.classList.remove('loved'),1050)
 }
 if(reduced.matches)return;
 const b=plush.getBoundingClientRect();
 for(let i=0;i<3;i++){
  const p=document.createElement('span');p.className='littleHeart';p.innerHTML=icon('heart');
  p.style.left=(b.left+b.width*(.61+(i-1)*.13))+'px';p.style.top=(b.top+b.height*.36)+'px';
  fx.appendChild(p);
  playMotion(p,[{opacity:0,transform:'scale(.3)'},{opacity:1,offset:.3},{opacity:0,transform:'translate('+((i-1)*23)+'px,-56px) scale(1.1) rotate('+((i-1)*20)+'deg)'}],790,{delay:75*i,fill:'backwards'}).then(()=>p.remove())
 }
};
let stroking=null;
plush.addEventListener('pointerdown',e=>{
 if(busy||dialog.open||!e.isPrimary||e.button!==0)return;
 stroking={id:e.pointerId,x:e.clientX,y:e.clientY};
 try{plush.setPointerCapture(e.pointerId)}catch{}
 pat()
});
plush.addEventListener('pointermove',e=>{
 if(!stroking||e.pointerId!==stroking.id||busy||dialog.open)return;
 if(Math.hypot(e.clientX-stroking.x,e.clientY-stroking.y)<5)return;
 stroking.x=e.clientX;stroking.y=e.clientY;
 kitten.act('stroke');
 if(Date.now()-lastPat>1350){lastPat=Date.now();foley('pet');window.diorama?.react('rooftop_interact')}
});
for(const evt of ['pointerup','pointercancel','lostpointercapture'])plush.addEventListener(evt,()=>{stroking=null});
plush.addEventListener('click',e=>{if(!e.detail||!window.PointerEvent)pat()});
function createRows(){
 for(let f=0;f<3;f++){
  const btn=document.createElement('button');btn.className='floor';btn.dataset.floor=String(f);
  btn.innerHTML='<span class="rack"><span class="plate">'+(3-f)+'</span>'+Array(3).fill('<span class="place">'+art('A')+'</span>').join('')+'<span class="flash"><span class="beam"></span></span><span class="shutter"></span></span><span class="ticket"></span>';
  btn.setAttribute('aria-keyshortcuts',String(3-f));
  let hold=0,held=false,origin;
  const preview=on=>{
   const active=on&&!busy&&!dialog.open&&btn.getAttribute('aria-disabled')!=='true';
   visual.preview=active?f:-1;btn.classList.toggle('peek',active);window.diorama?.refresh();
  };
  btn.addEventListener('pointerdown',e=>{
   if(!e.isPrimary||e.button!==0)return;
   held=false;origin=[e.clientX,e.clientY];clearTimeout(hold);
   if(e.pointerType!=='mouse')hold=setTimeout(()=>{
    if(busy||dialog.open||btn.getAttribute('aria-disabled')==='true')return;
    held=true;preview(true);platform.haptic('light');
    guide('В лифт вернётся '+names[state[3+f*3]]+'. Отпусти и нажми для хода.');
   },330);
  });
  const release=()=>{clearTimeout(hold);origin=null;if(held){preview(false);guide(coach())}};
  btn.addEventListener('pointermove',e=>{if(origin&&Math.hypot(e.clientX-origin[0],e.clientY-origin[1])>12)release()});
  for(const ev of ['pointercancel','pointerleave','pointerup'])btn.addEventListener(ev,release);
  btn.addEventListener('contextmenu',e=>e.preventDefault());
  btn.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')preview(true)});
  btn.addEventListener('pointerleave',()=>preview(false));
  btn.addEventListener('focus',()=>preview(btn.matches(':focus-visible')));
  btn.addEventListener('blur',()=>preview(false));
  btn.onclick=e=>{if(held&&(e.detail||e.pointerType==='touch')){held=false;return}held=false;request(f)};rooms.appendChild(btn)
 }
}
createRows();
function guide(text){
 text=text.replace(/(\d)-й этаж/g,'$1‑й\u00a0этаж');
 if(el('guide').textContent===text)return;
 kitten.act('speak');el('guide').textContent=text;
 playMotion(el('guide'),[{opacity:.64,transform:'translateY(3px)'},{opacity:1,transform:'none'}],210);
}
function tally(){
 return [0,1,2].filter(f=>row(state,f)===row(data().goal,f)).length;
}
function coach(){
 const d=data(),n=tally();
 if(state===d.goal)return 'Все заказы на месте. Ключ у Плюша!';
 if(flags.failed)return 'Хрупкий груз не успел. Отмени ход и попробуй снова.';
 if(undoHint)return 'Отмени последний ход. Отсюда уже не успеть.';
 if(cue>=0)return 'Нажми на '+(3-cue)+'-й этаж. В лифт вернётся '+names[state[3+cue*3]]+'.';
 if(special&&!history)return special.mode==='archive'?'Рейс за '+Kit.when(special.day)+'. Собери заказы.':data().name+'. Ключ должен вернуться в лифт.';
 if(runDay===null&&!special){
  if(!level&&!history)return 'Нажми на 3-й этаж. Растение поедет на полку!';
  if(!level&&history==='0')return 'Теперь на 2-й этаж! Там ждут пластинку.';
  if(!level&&history==='01')return 'На 1-й этаж! Там наш золотой ключ.';
  if(level===1&&!history)return 'Вещь из лифта встанет слева. Крайняя справа поедет ко мне.';
  if(level===2&&!history)return 'Собери по три одинаковые вещи. Цели на вывесках справа.';
  if(level===3&&!history)return 'Теперь важен порядок. Повтори узор на каждой вывеске.';
  if(level===6&&!history)return 'Иногда нужно сдвинуть даже готовый заказ.';
 }
 if(!flags.delivered)return 'Хрупкий груз! Собери '+(3-d.fragile.floor)+'-й этаж за '+moves(d.fragile.limit-history.length)+'.';
 if(!flags.open)return 'Собери '+(3-d.lock.by)+'-й этаж, чтобы открыть '+(3-d.lock.floor)+'-й.';
 if(n===3)return 'Ключ нужен первым в лифте. Сдвинь один из заказов.';
 if(d.double&&!history)return 'В лифте две вещи. Сначала едет правая, затем левая.';
 if(runDay!==null&&!history)return 'Рейс дня! Собери заказы в порядке слева направо.';
 if(state[0]==='K')return 'Ключ можно вернуть на этаж и забрать в конце.';
 if(n===2)return 'Уже два заказа! Готовые полки тоже можно сдвигать.';
 if(n===1)return 'Один заказ готов! Осталось ещё два.';
 if(history.length>d.par+2)return 'Нужна помощь? Покажу следующий ход.';
 return d.double?'В конце справа нужен ключ, слева — '+names[d.goal[10]]+'.':'Расставь вещи как на вывесках справа. Смотри на огоньки!';
}
// The level in the upper triangle is proportional to the square root of the
// remaining fraction. The lower chamber receives exactly the missing area.
function hourglass(amount){
 const h=Math.round(23*Math.sqrt(amount)),w=Math.round(17*Math.sqrt(amount));
 const top='M32 39L'+(32-w)+' '+(39-h)+'H'+(32+w)+'Z';
 const bottom='M15 64L'+(32-w)+' '+(41+h)+'H'+(32+w)+'L49 64Z';
 return '<svg class="sand" viewBox="0 0 64 80" aria-hidden="true"><use href="#rk-hourglass"/><path d="'+top+bottom+'" fill="#ffea6d"/></svg>';
}
function drawTarget(order,r,g){
 const equal=g[0]===g[1]&&g[0]===g[2],matches=[...r].filter((c,i)=>c===g[i]).length;
 order.classList.toggle('mixed',!equal);
 order.innerHTML=equal?art(g[0])+'<b>'+matches+'<small>/3</small></b>':
  '<span class="recipe">'+Array.from(g,(c,i)=>'<span class="'+(c===r[i]?'matched':'')+'">'+art(c)+'</span>').join('')+'</span>';
 order.innerHTML+='<span class="check">'+icon('check')+'</span>';
}
function paint(){
 const d=data(),day=runDay!==null;
 el("board").classList.toggle("multi",[0,1,2].some(f=>new Set(row(d.goal,f)).size>1));
 el('board').classList.remove('intro');
 const tutorial=!day&&!special&&level<3&&!best[level]&&cue<0&&!undoHint&&state!==d.goal;
 const pointer=tutorial?Number(route(state,d,flags)?.[0]):-1;
 el('board').classList.toggle('double',!!d.double);
 el('number').parentNode.toggleAttribute('data-daily',day);
 el('modeName').textContent=special?({weekly:'Неделя',night:'Ночь',archive:'Архив'})[special.mode]:day?'Рейс':'Уровень';
 el('num').textContent=special?(special.mode==='archive'?new Date(special.day*DAY).getUTCDate():special.n):day?resetClock():level+1;
 el('total').textContent=day?'':special?(special.mode==='weekly'?'/ 6':''):'/ '+levels.length;
 el('moves').textContent=history.length;el('par').textContent=d.par;
 el('number').setAttribute('aria-label',special?'Другие рейсы. '+data().name:day?'Ежедневный рейс. Показать серию':'Уровень '+(level+1)+' из '+levels.length+'. Выбрать уровень');
 car.style.transform=carY(at);parcel.innerHTML=art(state[0]);
 el('reserve').innerHTML=d.double?art(state[10]):'';
 el('shaft').setAttribute('aria-label','В лифте '+names[state[0]]+(d.double?', следом '+names[state[10]]:''));
 el('reserveGoal')?.remove();
 if(d.double)el('shaft').insertAdjacentHTML('beforeend','<div id="reserveGoal" class="'+(at===0?'lower':'')+'" aria-label="В конце слева '+names[d.goal[10]]+', справа ключ">'+art(d.goal[10])+art('K')+'</div>');
 for(let f=0;f<3;f++){
  const btn=rooms.children[f],r=row(state,f),g=row(d.goal,f),locked=!flags.open&&d.lock.floor===f;
  const urgent=!flags.delivered&&d.fragile.floor===f;
  btn.classList.toggle('complete',r===g);
  btn.classList.remove('peek');
  btn.classList.toggle('cue',f===cue||f===pointer);
  btn.classList.toggle('tutorial',f===pointer);
  if(!q('.slideGuide',btn))q('.rack',btn).insertAdjacentHTML('beforeend','<span aria-hidden="true" class="slideGuide"><svg viewBox="0 0 136 19"><path d="M4 9.5H129m-9-7 10 7-10 7" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg></span>');
  btn.classList.toggle('locked',locked);
  btn.classList.toggle('urgent',urgent);
  btn.setAttribute('aria-disabled',String(locked||flags.failed));
  const note=locked?' Закрыт до сборки '+(3-d.lock.by)+'-го этажа.':urgent?' Хрупкий груз, осталось '+moves(d.fragile.limit-history.length)+'.':'';
  btn.setAttribute('aria-label','Этаж '+(3-f)+'. В лифте '+names[state[0]]+'. На этаже '+list(r)+'. Заказ — '+list(g)+'. В лифт вернётся '+names[r[2]]+'.'+note);
  const items=btn.querySelectorAll('.place');
  for(let i=0;i<3;i++){
   items[i].classList.toggle('correct',r[i]===g[i]);
   const item=items[i].firstElementChild;item.style.visibility='visible';
   if(!item.classList.contains(r[i])){
    item.className='art '+r[i];
    item.querySelector('use').setAttribute('href','#rk-'+r[i]);
   }
  }
  q('.shutter',btn).innerHTML=locked?latch+'<strong>Собери '+(3-d.lock.by)+'-й этаж</strong>':'';
  drawTarget(q('.ticket',btn),r,g);
  if(urgent){
   const left=Math.max(0,d.fragile.limit-history.length),amount=left/d.fragile.limit;
   btn.style.setProperty('--sand',amount);
   q('.ticket',btn).insertAdjacentHTML('beforeend','<span class="deadline">'+hourglass(amount)+left+'</span>');
  }
 }
 visual.preview=-1;
 visual.state=state;visual.lift=at;visual.double=!!d.double;
 visual.locked=flags.open?-1:d.lock.floor;
 visual.urgent=flags.delivered?-1:d.fragile.floor;
 visual.sand=flags.delivered?0:Math.max(0,1-history.length/d.fragile.limit);
 visual.done=[0,1,2].map(f=>row(state,f)===row(d.goal,f));
 window.diorama?.refresh();
 highlightQueue();guide(coach());updateNav();
 el('undo').disabled=!history;el('restart').disabled=!history&&cue<0;el('hint').disabled=state===d.goal||flags.failed;
 el('undo').classList.toggle('needUndo',undoHint||flags.failed);
}
function bringHome(){
 if(plush.parentElement!==q('.friend'))q('.friend').insertBefore(plush,q('.balcony'));
}
function begin(n,restore=false,day=null,side=null){
 if(side&&!canStart(side))return timetable();
 special=side;
 if(!validIndex(n))return;
 visual.opening=null;visual.swap=null;visual.prize=null;visual.flash.fill(-1e4);visual.impact=waveStart=-1e4;
 bringHome();level=n;runDay=day;pending.length=0;busy=false;cue=-1;undoHint=false;
 reward=0;earned='';
 const checkpoint=side?(sameRun(journey,side)?journey:{}):day===null?story:daySave;
 undos=restore?int(checkpoint.undos):0;
 history=restore&&typeof checkpoint.history==='string'?checkpoint.history:'';
 flags=replay(data(),history);
 if(!flags.valid){flags=replay(data());history=''}
 if(flags.state===data().goal){
  if(!side&&day===null&&best[level]){const next=best.findIndex(x=>!x);if(next>=0)level=next}
  flags=replay(data());history='';
 }
 state=flags.state;at=flags.at;hints=history?int(checkpoint.hints):0;
 if(dialog.open)dialog.close();screen='';platform.gameplay(true);kitten.act('reset');window.diorama?.react('reset');paint();save();
 for(const [i,room] of Array.from(rooms.children).entries()){
  playMotion(room,[{transform:'translateY(7px)',opacity:.35},{transform:'none',opacity:1}],270,{delay:i*55,fill:'backwards'})
 }
 playMotion(car,[{transform:'translateY(-28%)',opacity:0},{transform:carY(at),opacity:1}],410);
 announceStart();if(flags.failed)missed();
}

function highlightQueue(){
 [...rooms.children].forEach((btn,f)=>btn.classList.toggle('queued',pending.some(tap=>!tap.back&&tap.f===f)));
}
function drain(){
 while(!busy&&pending.length&&!dialog.open&&state!==data().goal){
  const next=pending.shift();
  request(next.f,next.back);
 }
 if(dialog.open||state===data().goal)pending.length=0;
 highlightQueue();
}
function request(f,back=false){
 if(dialog.open||state===data().goal||platform.paused||networkBusy)return;
 if(busy){pending.push({f,back});highlightQueue();return}
 const day=runDay;
 if(newDay()){if(day!==null)showDaily();if(day!==null||dialog.open)return}
 if(back&&!history)return;
 if(!back&&flags.failed){missed();return}
 if(!back&&!flags.open&&data().lock.floor===f){
  guide('Сначала собери '+(3-data().lock.by)+'-й этаж. Тогда замок откроется.');
  platform.haptic('error');visual.rattle=performance.now();note(181,0,.14,.025);window.diorama?.react('react_undo_fail');
  playMotion(q('.latch',rooms.children[f]),[{transform:'rotate(0)'},{transform:'rotate(-16deg)'},{transform:'rotate(13deg)'},{transform:'none'}],275);
  return;
 }
 change(back?Number(history.at(-1)):f,back);
}
async function change(f,back){
 visual.preview=-1;busy=true;cue=-1;undoHint=false;
 const before=state,j=rooms.children[f],wasLocked=!flags.open;
 const updated=back?history.slice(0,-1):history+String(f);
 const next=replay(data(),updated);
 if(!next.valid){busy=false;return}
 rooms.querySelectorAll('.cue,.peek,.tutorial').forEach(b=>b.classList.remove('cue','peek','tutorial'));
 try{
   window.diorama?.react(back?'react_undo_fail':f===0?'look_floor_up':f===2?'look_floor_down':'move');
   await ride(f);
   foley('pass');platform.haptic('light');kitten.act('reach',back?parcel:j.querySelector('.place'));
   await exchange(f,back);
   if(special?.mode==='weekly'&&special.day!==week()){pending.length=0;busy=false;newDay();return}
   if(runDay!==null&&runDay!==today()){pending.length=0;busy=false;newDay();showDaily();return}
   flags=next;state=flags.state;history=updated;
   if(back){undos++;paint();await ride(flags.at)}
   const hit=!back&&row(state,f)===row(data().goal,f)&&row(before,f)!==row(state,f);
   const finished=state===data().goal;
   const result=finished?recordWin():null;
   paint();if(!finished)save();
   if(hit){
    platform.haptic('medium');foley('order',Math.max(1,tally()));volley(j);
   }else if(!back&&!flags.failed)foley('success');
   if(wasLocked&&flags.open){
    const unlatched=rooms.children[data().lock.floor];
    unlockDoor(unlatched);dots(q('.plate',unlatched),11);
    playMotion(q('.rack',unlatched),[{filter:'brightness(.5)'},{filter:'brightness(1.33)'},{filter:'none'}],490);
    guide('Открыт '+(3-data().lock.floor)+'-й этаж! Замок уже не закроется.');
   }
   if(!hit&&!back&&!flags.failed&&state!==data().goal)wrongOrder(f);
   if(flags.failed){
    analytics('level_fail',{reason:'fragile',moves_used:history.length});platform.haptic('error');
    pending.length=0;
    if(window.diorama?.active&&!reduced.matches){
     window.diorama.react('react_undo_fail');
     await clock(1280,()=>{},false);
    }
    missed();return;
   }
   if(finished){
    pending.length=0;
    const [ok]=await Promise.all([result,keyFlight().catch(()=>{})]);
    if(!ok){modal('pendingWin','<div class="sheet"><h2>Подтвердить рейс</h2><p>Нет ответа сервера. Награда появится после проверки.</p>'+keyBtn('syncwin','Повторить',true)+linkBtn('replayLast','Вернуться к последнему ходу')+'</div>',false);return}
    save();updateNav();victory();return;
   }
 }catch(err){
   console.error(err);fx.replaceChildren();paint();
   if(state===data().goal)victory();
 }finally{
  busy=false;
  drain();
 }
}
el('undo').onclick=()=>request(0,true);
el('restart').onclick=()=>{
 if(busy||dialog.open||networkBusy)return;
 if(history&&state!==data().goal&&!flags.failed)analytics('level_fail',{reason:'restart',moves_used:history.length});
 note(330);begin(level,false,runDay,special)
};
el('hint').onclick=()=>giveHint(false);
async function giveHint(unlocked){
 if(busy||networkBusy||dialog.open||state===data().goal||flags.failed)return;
 const r=route(state,data(),flags);
 if(!r){undoHint=true;paint();window.diorama?.react('react_undo_fail');return}
 const teaching=level<3&&mode()==='campaign'&&!best[level];
 if(cue<0&&!teaching&&!unlocked){
  if(x.hints){
   if(!await transact('hint',{},()=>{x.hints--}))return;
  }else if(offer('hint')){
   page('Следующий ход','Посмотри видео, и Плюш покажет один оптимальный ход.',keyBtn('hintVideo','▶ Показать за видео',true),linkBtn('close','Вернуться'));
   return;
  }else if(signed()||platform.canReward||Date.now()-x.adHintAt<30000){
   const delay=x.adHintAt+30000-Date.now();
   return page('Подсказки',delay>0?'Повтори через '+Kit.timeLeft(delay)+'.':'Посмотри на крыше, готов ли подарок Плюша.',keyBtn('sets','Мои награды',true),linkBtn('close','К игре'));
  }
 }
 if(cue===-1)hints++;
 cue=Number(r[0]);paint();save();foley('hint');window.diorama?.react('react_hint');kitten.act('focus',rooms.children[cue].querySelector('.plate'));
 playMotion(rooms.children[cue],[{transform:'translateX(0)'},{transform:'translateX(1%)'},{transform:'translateX(0)'}],260);
};
function badge(n){return [1,2,3].map(i=>art('S',i>n)).join('')}
function modal(kind,content,close=true){
 platform.gameplay(false);
 bringHome();
 screen=kind;dialog.className=kind;
 dialog.innerHTML=(close?'<button class="round close" aria-label="Закрыть" data-do="close">'+icon('x')+'</button>':'')+content;
 if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
 const target=q('[data-main]',dialog)||q('button',dialog);
 target?.focus({preventScroll:true});
}
function shut(){
 if(networkBusy||screen==='pendingWin')return;
 platform.gameplay(true);
 if(screen==='missed'){dialog.close();screen='';request(0,true);return}
 if(screen==='victory'||screen==='finale'){showLevels(true);return}
 if(state===data().goal){victory();return}
 bringHome();dialog.close();screen='';
}
function firstUnfinished(){for(let i=1;i<=levels.length;i++){const j=(level+i)%levels.length;if(!best[j])return j}return -1}
function missed(){
 const extra=!special&&runDay===null&&!x.rescues.includes(level+1)&&offer('rescue')?keyBtn('rescue','▶ Вернуть ход и получить ещё 3'):'';
 modal('missed','<div class="sheet">'+art('P')+'<h2 id="modalTitle">Не успели в срок</h2><p>Нужно собрать '+(3-data().fragile.floor)+'-й этаж за первые '+moves(data().fragile.limit)+'. Можно отменить ход и выбрать другой этаж.</p><div class="buttons"><button data-do="again" class="control">Заново</button><button data-do="close" class="control gold" data-main>Отменить ход</button></div>'+extra+'</div>',false);
}

// The shop shares a single coordinate system with the original 1672 by 941 roof illustration.
function terraceArt(){
 const grad=(id,colors,x='0',y='1')=>'<linearGradient id="ter-'+id+'" x2="'+x+'" y2="'+y+'">'+colors.split(' ').map((color,j,arr)=>'<stop offset="'+j/(arr.length-1)+'" stop-color="#'+color+'"/>').join('')+'</linearGradient>';
 const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
 const defs=`<defs>
 ${grad('gold','fff6b0 f8be55 ae471c 73302a f4a53a')}
 ${grad('brass','ffe191 fff6b5 e7a137 bc5b23 642637 9e4f23 f5a541')}
 ${grad('wood','35152a 813336 f0af62 994129 4c1a29','1','0')}
 ${grad('copper','ffad4b ffde82 ef9042 98422d 4e2133 92482b')}
 ${grad('teal','ffdf90 4bcfcc 178192 10415f 301c4a 234d62')}
 ${grad('bed','c2fcdd 36babc 1b8090 214361 1a193e')}
 ${grad('basket','ffe683 b5643d 893c2e 4b1f26')}
 ${grad('throw','fff2b0 ef8959 bf344b 692042 a03542')}
 ${grad('glass','ffffed 92eafa 3877bd 31216a 140e2e','1','1')}
 ${grad('fur','fff1c5 bbb3ca 747297 483e70 25203e')}
 ${grad('wing','b2eafa 2e95c2 31599a 211947')}
 ${grad('silk','ffda85 ec5b56 942958')}
 <radialGradient id="ter-halo"><stop stop-color="#ffffe1"/><stop offset=".18" stop-color="#ffce69" stop-opacity=".85"/><stop offset=".49" stop-color="#ff9338" stop-opacity=".38"/><stop offset="1" stop-color="#f64439" stop-opacity="0"/></radialGradient>
 <radialGradient id="ter-shade"><stop stop-color="#0e0921" stop-opacity=".97"/><stop offset=".65" stop-color="#190d24" stop-opacity=".72"/><stop offset="1" stop-color="#1d0935" stop-opacity="0"/></radialGradient>
 <radialGradient id="ter-cheek" cx=".62" cy=".35" r=".7"><stop stop-color="#fffcdb"/><stop offset=".56" stop-color="#f5d9c5"/><stop offset="1" stop-color="#93677d"/></radialGradient>
 <pattern id="ter-weave" width="21" height="14" patternUnits="userSpaceOnUse"><path d="M-5 3q5 9 10 0t10 0t10 0M-5 10q5 9 10 0t10 0t10 0" fill="none" stroke="#ffe0a2" stroke-width="2"/></pattern>
 <pattern id="ter-knit" width="12" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(-13)"><path d="M1 0Q1 7 6 8Q11 6 11 0" fill="none" stroke="#ffdfab" stroke-width="2"/></pattern>
 <path id="ter-star" d="M0 -14Q1 -1 11 0Q1 2 0 14Q-2 2 -11 0Q-2 -2 0 -14" fill="#fff9bd"/>
 <g id="ter-jewel"><circle r="11" fill="url(#ter-brass)" stroke="#531638" stroke-width="2"/><circle r="7" fill="url(#ter-glass)"/><circle cx="-3.5" cy="-2" r="2.6" fill="ivory"/></g>
 <g id="ter-lamp">
  <circle r="38" fill="url(#ter-halo)"/><path d="M-5 -12h10v8h-10z" fill="#763124" stroke="#ffde88"/>
  <ellipse rx="7" ry="9" fill="#ffb238" stroke="#ffc473"/><ellipse rx="5.6" ry="7.5" fill="#fffbaf"/><circle cx="-1" cy="-2" r="4" fill="white"/>
 </g>
 <g id="ter-bird" stroke-linecap="round" stroke-linejoin="round">
  <path d="M-3 -26l-4 23h-5m18-22L8 -3h6" fill="none" stroke="#652735" stroke-width="4"/>
  <path d="M-8 -21L-45 -34L-36 -23L-43 -22L-7 -13Z" fill="url(#ter-wing)" stroke="#26204b" stroke-width="2"/>
  <ellipse cy="-23" rx="22" ry="20" fill="url(#ter-gold)" stroke="#5d2935" stroke-width="2"/>
  <path d="M-1 -24Q-24 -12 -32 -28Q-23 -45 -8 -40Z" fill="url(#ter-wing)" stroke="#27234e" stroke-width="2"/>
  <path d="M-25 -26l12 -3m-6 7l9 -4" stroke="#a9defe" stroke-width="2"/>
  <g class="ter-tilt"><g transform="translate(8 -42)">
   <circle r="19" fill="url(#ter-wing)" stroke="#201744" stroke-width="2"/>
   <path d="M-13 3Q-7 -5 1 -2Q13 -15 19 -3Q20 15 3 15Q-10 13 -13 3" fill="url(#ter-cheek)"/>
   <path d="M15 -2L28 2L15 7Z" fill="url(#ter-gold)" stroke="#672c35" stroke-width="1.5"/>
   <circle cy="-3" cx="5" r="6" fill="#1e112c"/><circle cy="-5" cx="3" r="2.4" fill="white"/>
  </g></g>
 </g>
 </defs>`;
 const prizes=[
  `<g transform="translate(134 60)" fill="url(#ter-gold)">
   <circle r="50" fill="none" stroke="#ffd774" stroke-width="2.5"/>${repeat(15,i=>'<path transform="rotate('+(i*24)+')" d="M50 0Q41 -3 44 -15Q54 -9 50 0Q54 -7 61 -8Q60 1 50 0"/>')}
   <g class="ter-flick"><use href="#ter-star" x="48" y="-25"/><use href="#ter-star" x="-35" y="-33"/></g>
  </g>`,
  `<g class="ter-kite">
   <path d="M692 151Q717 189 673 202Q649 209 661 240" stroke="#ffdda5" stroke-width="2.2" fill="none"/>
   <path d="M685 169L712 160L707 177ZM678 185L692 209L668 207ZM646 207L676 218L655 227Z" fill="url(#ter-silk)"/>
   <path d="M680 95L722 110L692 158L655 115Z" fill="url(#ter-silk)" stroke="#ffcf73" stroke-width="2"/>
   <path d="M680 95L686 113L655 115ZM686 113L722 110L692 158Z" fill="#ffdd89"/>
  </g>`,
  `<g transform="translate(489 70) rotate(-8)" stroke-linejoin="round">
    <path d="M-45 19L-65 -42L-27 -20L0 -57L28 -20L66 -42L44 19Q1 8 -45 19Z" fill="url(#ter-brass)" stroke="#843419" stroke-width="4"/>
    <path d="M-47 8Q0 -3 47 8L44 22Q0 14 -44 22Z" fill="url(#ter-gold)" stroke="#8c3d19" stroke-width="3"/>
    <use href="#ter-jewel" transform="translate(0 -14) scale(1.38)"/>${[-65,0,65].map(x=>'<circle cx="'+x+'" cy="'+(x?-42:-56)+'" r="8" fill="url(#ter-gold)"/>').join('')}
    <g class="ter-flick"><use href="#ter-star" x="57" y="-38"/><use href="#ter-star" x="-41" y="12"/></g>
   </g>`
 ];
 return {defs,prizes,repeat};
}
function openTerrace(){
 decorate();
 const tour=!special&&screen==='victory'&&level===0&&runDay===null&&reward===1&&!meta.built[0]&&keys()>0;
 const skies=['Лунная ночь','Тёплый закат','Тихий снегопад','Северное сияние'];
 const costs=prices,trophies=gifts;
 const shelves=[
  ['Лежанка','Мягкая подушка','Плетёная корзинка','Вязаный плед'],
  ['Телескоп','Подзорная труба','Латунная оправа','Звёздный искатель'],
  ['Гирлянда','Золотые огоньки','Прилетит синица','В гости придёт Дымок']
 ];
 const coin=n=>n+' '+word(n,'ключ','ключа','ключей');
 const group=(i,k,content)=>'<g data-part="'+i+'-'+k+'">'+content+'</g>';
 const {defs,prizes,repeat}=terraceArt();
 const bed=group(0,1,`<ellipse cx="517" cy="545" rx="292" ry="28" opacity=".8" fill="url(#ter-shade)"/>
 <path d="M340 451 Q252 458 267 504 C277 571 728 571 749 502Q760 480 742 469 Q726 502 651 508L598 504Q562 528 509 513Q480 507 464 514Q402 524 383 501Q342 499 340 451Z" fill="url(#ter-bed)" stroke="#341735" stroke-width="3"/>
 <path d="M276 478C250 560 735 571 749 493" fill="none" stroke="#fdd57d" stroke-width="5"/>
 <path d="M282 472Q298 457 331 458M300 491Q325 510 356 508M675 523Q701 520 720 510" fill="none" stroke="#ecffe9" stroke-width="4" opacity=".8"/>`)
 +group(0,2,`<g fill="url(#ter-basket)"><path id="ter-bowl" d="M269 481Q273 469 282 487C316 546 694 562 741 491Q751 476 756 490L739 523C687 571 337 576 283 518Z" stroke="#402037" stroke-width="3"/>
 </g><use href="#ter-bowl" fill="url(#ter-weave)" opacity=".55"/>
 <path d="M272 481C312 549 696 565 751 489" fill="none" stroke="#4c1823" stroke-width="17" stroke-linecap="round"/>
 <path d="M272 480C312 548 696 564 751 488" fill="none" stroke="#d98547" stroke-width="12" stroke-linecap="round"/>
 <path d="M273 477C313 545 696 561 752 485" fill="none" stroke="#ffe199" stroke-width="6" stroke-dasharray="2 7" stroke-linecap="round"/>
 <use href="#ter-jewel" transform="translate(504 544) scale(1.3)"/>`)
 +group(0,3,`<g stroke-linejoin="round">
 <ellipse cx="323" cy="527" rx="107" ry="27" fill="url(#ter-shade)"/>
 ${repeat(15,i=>'<path d="M'+(236+i*9)+' '+(501+2*i)+'q-4 13 -12 23" stroke="#ffce84" stroke-width="4" fill="none"/>')}
 <g fill="url(#ter-throw)"><path id="ter-cloth" d="M337 434C310 442 287 437 267 452Q255 459 249 478Q241 497 217 517Q238 529 256 524Q285 539 308 530Q324 544 360 538L390 513Q344 502 337 434Z" stroke="#471d32" stroke-width="3"/>
 </g><use href="#ter-cloth" fill="url(#ter-knit)" opacity=".35"/>
 <path d="M232 505Q290 529 374 526M251 484Q320 507 375 505" stroke="#f6c575" stroke-width="5" fill="none"/>
 <path d="M246 491Q315 515 379 513" stroke="#fdebaf" stroke-width="5" stroke-dasharray="7 7" fill="none"/>
 <path d="M264 524Q280 491 291 483L281 529M304 532Q321 501 328 502L319 534" fill="#5c1635" opacity=".52"/>
 <path d="M269 458C292 440 305 460 338 445L353 490Q322 468 259 475Z" fill="url(#ter-throw)" stroke="#833043" stroke-width="3"/>
 <path d="M274 460Q301 450 332 455" stroke="#ffedb9" stroke-width="5" fill="none"/></g>`);

 const telescope=group(1,1,`<ellipse cx="799" cy="485" rx="128" ry="28" opacity=".66" fill="url(#ter-shade)"/>
  <g stroke="#402137" stroke-width="3">
   ${[[798,278,12,220],[803,282,-2,243],[807,283,-22,210]].map(([x,y,a,l])=>`<g transform="translate(${x} ${y}) rotate(${a})"><path d="M-11 0H11L6 ${l}H-6Z" fill="url(#ter-wood)"/>
   <rect x="-8" y="${l-26}" width="16" height="24" rx="5" fill="url(#ter-brass)"/>
   <rect x="-12" y="12" width="24" height="42" rx="4" fill="url(#ter-brass)"/>
   <rect x="-10" y="${l*.6}" width="20" height="14" rx="4" fill="url(#ter-gold)"/></g>`).join('')}
   <rect x="792" y="222" width="22" height="58" fill="url(#ter-wood)"/>
   <ellipse cx="802" cy="277" rx="31" ry="15" fill="url(#ter-gold)"/>
   <rect x="767" y="250" width="69" height="28" rx="10" fill="url(#ter-brass)"/>
   <g transform="translate(801 217) rotate(-30) scale(.94)">
    <path d="M-151 -12H-94L-94 12H-151Z" fill="url(#ter-teal)"/>
    <rect x="-154" y="-19" width="13" height="38" rx="5" fill="url(#ter-gold)"/>
    <path d="M-121 -17L-53 -21V21L-121 17Z" fill="url(#ter-brass)"/>
    <path d="M-87 -24L93 -44V44L-87 24Z" fill="url(#ter-copper)"/>
    <rect x="-91" y="-27" width="15" height="54" rx="5" fill="url(#ter-gold)"/>
    <path d="M-71 -14L79 -31" stroke="#fff0a5" stroke-width="5" stroke-linecap="round" opacity=".8"/>
    <rect x="78" y="-50" width="26" height="100" rx="8" fill="url(#ter-gold)"/>
    <ellipse cx="103" rx="15" ry="48" fill="url(#ter-brass)"/><ellipse cx="104" rx="11" ry="41" fill="url(#ter-glass)"/>
    <path d="M106 -31Q98 -10 103 8" stroke="#edffff" stroke-width="5" fill="none" stroke-linecap="round"/>
   </g>
   <circle cx="801" cy="222" r="20" fill="url(#ter-gold)"/>
   <circle cx="801" cy="222" r="10" fill="url(#ter-copper)"/>
  </g>`)
 +group(1,2,`<g transform="translate(801 217) rotate(-30) scale(.94)" stroke="#532539" stroke-width="2">
  <path d="M-52 -27L64 -40V40L-52 27Z" fill="url(#ter-teal)"/>
  <rect x="-64" y="-30" width="17" height="60" rx="5" fill="url(#ter-brass)"/>
  <rect x="51" y="-44" width="20" height="88" rx="5" fill="url(#ter-brass)"/>
  <path d="M-40 -20L47 -29M-40 20L47 29" stroke="#ffe59e" fill="none"/>
  ${repeat(5,i=>'<use href="#ter-star" transform="translate('+(i*17-34)+' 0) scale('+(i%2 ? .37 : .64)+')"/>')}
 </g>
 <use href="#ter-jewel" transform="translate(801 222) scale(1.65)"/>
 <use href="#ter-jewel" transform="translate(801 264)"/>`)
 +group(1,3,`<g transform="translate(801 217) rotate(-30) scale(.94)" stroke="#52203b" stroke-width="2">
  <rect x="-37" y="-53" width="11" height="30" fill="url(#ter-gold)"/>
  <rect x="12" y="-53" width="11" height="30" fill="url(#ter-gold)"/>
  <rect x="-61" y="-67" width="107" height="23" rx="7" fill="url(#ter-brass)"/>
  <rect x="-62" y="-70" width="12" height="28" rx="5" fill="url(#ter-teal)"/>
  <rect x="29" y="-74" width="18" height="34" rx="6" fill="url(#ter-teal)"/>
  <ellipse cx="47" cy="-57" rx="5" ry="16.5" fill="url(#ter-glass)"/>
 </g>
 <g class="ter-flick"><circle cx="885" cy="145" r="46" fill="url(#ter-halo)"/><use href="#ter-star" transform="translate(885 145) scale(1.7)"/></g>`);
 function strand(x,y,dx,sag,n){
  const wire='M'+x+' '+y+'q'+(dx/2)+' '+(sag*2)+' '+dx+' 0';
  return '<path d="'+wire+'" fill="none" stroke="#381e40" stroke-width="7"/><path d="'+wire+'" stroke="#df9459" fill="none" stroke-width="2"/>'+
  repeat(n-1,i=>{
   const t=(i+1)/n,drop=8+(i%2)*9;
   return `<g transform="translate(${x+t*dx} ${y+4*sag*t*(1-t)})"><path d="M0 0v${drop}" stroke="#411d35" stroke-width="4"/><g class="ter-flick" style="animation-delay:-${i*.39}s"><use href="#ter-lamp" y="${drop+8}"/></g></g>`;
  });
 }
 const lights=group(2,1,strand(-55,-27,455,139,11)+strand(580,-42,473,114,10))
  +group(2,2,`<use href="#ter-bird" transform="translate(101 155) scale(.9)"/>`)
  +group(2,3,`<g transform="translate(253 410) rotate(-7)">
   <ellipse rx="98" ry="21" opacity=".59" fill="url(#ter-shade)"/>
   <path d="M-59 -4Q-56 -87 0 -81Q65 -87 57 -4Z" fill="url(#ter-fur)" stroke="#372443" stroke-width="3"/>
   <path d="M-28 -44L-24 -7Q-2 7 28 -12L36 -53Z" fill="url(#ter-cheek)"/>
   <g class="ter-dymok" stroke-linecap="round">
    <path d="M-70 -115Q-87 -146 -77 -174Q-70 -183 -31 -153Q-5 -161 26 -154Q68 -192 78 -176Q86 -161 73 -116Q96 -84 66 -55C41 -31 -36 -30 -64 -52Q-94 -79 -70 -115Z" fill="url(#ter-fur)" stroke="#fabad0" stroke-width="3"/>
    <path d="M-68 -128Q-80 -178 -69 -169L-44 -148M40 -147Q83 -194 65 -129" fill="#b46379"/>
    <path d="M-57 -139L-75 -156L-58 -150M57 -141L73 -156L58 -151" fill="#fff3d3" opacity=".8"/>
    <path d="M-19 -137Q-20 -165 -8 -170L-6 -157Q7 -178 20 -170L13 -146" fill="url(#ter-fur)"/>
    <path d="M-72 -75Q-40 -98 -7 -88L0 -110L8 -88Q48 -99 76 -71Q57 -36 2 -38Q-61 -38 -72 -75" fill="url(#ter-cheek)"/>
    ${[-1,1].map(s=>`<g transform="scale(${s} 1)">
      <path d="M19 -125Q35 -139 47 -129" stroke="#523454" stroke-width="6" fill="none"/>
      <ellipse cx="34" cy="-100" rx="25" ry="27" stroke="#3b254c" stroke-width="4" fill="#fff9dc"/>
      <g class="ter-iris"><ellipse cx="30" cy="-97" rx="20" ry="23" fill="url(#ter-teal)"/><ellipse cx="29" cy="-98" rx="16" ry="19" fill="#1e1228"/></g>
      <path d="M27 -68Q59 -78 94 -71M30 -64Q62 -67 85 -56" stroke="#fff2e4" stroke-width="2.5" fill="none"/>
      <path d="M51 -78l4 -6M59 -77l5 -5" fill="none" stroke="#ed8082" stroke-width="4"/>
    </g>`).join('')}
    <circle cx="-37" cy="-105" r="7" fill="white"/><circle cx="22" cy="-105" r="7" fill="white"/>
    <ellipse cx="-11" cy="-69" rx="20" ry="14" fill="url(#ter-cheek)"/><ellipse cx="11" cy="-69" rx="20" ry="14" fill="url(#ter-cheek)"/>
    <path d="M-10 -81Q0 -85 10 -81Q12 -75 0 -72Q-14 -76 -10 -81" fill="url(#ter-silk)" stroke="#642539" stroke-width="2"/>
    <path d="M-18 -62Q0 -52 17 -63Q1 -36 -18 -62" fill="#642039"/><path d="M-8 -55Q1 -60 8 -55Q1 -48 -8 -55" fill="#ffabb0"/>
   </g>
   <path d="M-47 -40Q-5 -27 43 -40L38 -27Q4 -19 -44 -29Z" fill="url(#ter-silk)"/>
   <use href="#ter-jewel" y="-24"/>
   ${[-39,39].map(x=>`<g transform="translate(${x} 0)"><ellipse rx="23" ry="16" fill="url(#ter-cheek)" stroke="#7b5765" stroke-width="2"/><path d="M-7 14L-8 7M7 14L8 7" fill="none" stroke="#946c67" stroke-width="3"/></g>`).join('')}
  </g>`);

 const icons=[
  '<ellipse cx="50" cy="58" rx="43" ry="25" fill="url(#ter-basket)" stroke="#4d2237" stroke-width="3"/><ellipse cx="50" cy="47" rx="43" ry="22" fill="url(#ter-bed)" stroke="#ffce7e" stroke-width="5"/><path d="M45 40q20 -14 40 4l-6 34Q57 88 41 74Z" fill="url(#ter-throw)"/><path d="M44 60L81 62M44 68L81 70" stroke="#ffce74" stroke-width="5" stroke-dasharray="5 5"/>',
  '<path d="M28 87L53 44L73 88M54 51V90" fill="none" stroke="#ffc679" stroke-width="7"/><g transform="translate(51 40) rotate(-29)"><rect x="-47" y="-9" width="43" height="18" rx="4" fill="url(#ter-brass)"/><path d="M-24 -12L36 -19V19L-24 12Z" stroke="#ffcc5e" stroke-width="3" fill="url(#ter-teal)"/><rect x="22" y="-23" width="15" height="46" rx="5" fill="url(#ter-brass)"/></g><use href="#ter-jewel" x="52" y="50"/>',
  '<path d="M-5 5Q50 81 110 0" fill="none" stroke="#ffd579" stroke-width="4"/><use href="#ter-lamp" transform="translate(20 44) scale(1.38)"/><use href="#ter-lamp" transform="translate(50 63) scale(1.75)"/><use href="#ter-lamp" transform="translate(80 44) scale(1.38)"/>'
 ];
 const butterfly='<g stroke="#582049" stroke-width="1.5" stroke-linejoin="round">'+[-1,1].map(side=>'<g transform="scale('+side+' 1)"><g class="ter-fan"><path d="M0 -4Q21 -33 29 -21T17 -1Q30 11 15 14Q6 16 0 3Z" fill="url(#ter-silk)"/><path d="M4 -2Q25 -27 25 -15T4 -2M6 3Q19 -1 18 5T6 3Z" fill="#ffefbc" stroke="none"/><circle cx="18" cy="-13" r="3.3" fill="url(#ter-glass)"/></g><path d="M0 -7Q4 -17 10 -15" fill="none"/></g>').join('')+'<ellipse rx="2.7" ry="12" fill="url(#ter-brass)"/></g>';
 const roofExtras='<g class="ter-blizzard" aria-hidden="true">'+repeat(48,i=>'<circle style="animation-delay:-'+((i*3.23)%7)+'s" fill="#eaffff" opacity="'+(.43+(i%6)/10)+'" r="'+(2+i%4)+'" cx="'+((i*313)%1000)+'" cy="'+((i*211)%535)+'"/>')+
 '</g><g class="ter-snowcap" fill="#f3f6ff" stroke="#bfd3f7" stroke-width="2"><path d="M-9 443Q18 436 31 444Q59 432 107 441T155 438Q185 438 174 457L165 456Q160 487 151 457L144 454Q143 477 135 454H-10Z"/><path d="M851 438Q869 425 895 434T949 436H1007V455H909Q892 482 890 454Q882 459 877 450T851 451Z"/></g>'+
 '<g class="ter-friend ter-bird2" data-visitor="8"><g transform="translate(951 196) scale(-.91 .91)"><circle cy="-33" r="52" fill="transparent"/><use href="#ter-bird"/></g></g>'+
 '<g class="ter-friend ter-moth" data-visitor="16"><g transform="translate(194 98) rotate(-17) scale(1.46)"><circle r="35" fill="transparent"/><circle r="33" fill="url(#ter-halo)"/>'+butterfly+'</g></g>';
 const badges=[
 '<path d="M10 1A9 9 0 1 0 22 17A12 12 0 0 1 10 1Z" fill="#fff4b4"/><path d="M29 5l1 5 5 1-5 1-1 5-1-5-5-1 5-1Z" fill="white"/>',
 '<circle cx="14" cy="12" r="11" fill="#fff0b0"/><path d="M0 16h31M8 21h25" stroke="#ffe0a2" stroke-width="2"/>',
 '<g fill="none" stroke="#effcff" stroke-linecap="round" stroke-width="2.4">'+repeat(6,i=>'<path transform="rotate('+(i*60)+' 13 13)" d="M13 13V0M9 4L13 7L17 4"/>')+'</g>',
 '<path d="M-2 14Q6 -8 19 6T42 0M-2 23Q7 0 19 13T39 14" stroke="#83ffda" fill="none" stroke-width="3"/>'];
 const landscape=i=>'<svg class="ter-sky-art" viewBox="0 0 145 68" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g transform="translate(48 7)">'+badges[i]+'</g><path d="M-8 43L20 26L45 40L62 30L80 41L105 18L150 39V75H-8Z" fill="#23204f" opacity=".58"/><path d="M-9 46L10 34L31 46L44 36L55 43H68L83 37H89V30H96V33L106 39L123 28L151 42V72H-9Z" fill="#181535"/><path d="M9 44h3M21 45h2M44 42h2M92 37h2M120 39h3M125 39h3" stroke="#ffd28b" stroke-width="3"/></svg>';
 const skiesHTML=skies.map((label,i)=>'<button type="button" class="ter-sky" data-sky="'+i+'">'+landscape(i)+'<span class="sky-title">'+label+'</span><span class="sky-price"></span></button>').join('');
 const visitors=['Вторая синица','Ночной мотылёк'];
 const guestDetails=['Споёт на парапете','Кружит у огонька'];
 const visitorsHTML=visitors.map((label,i)=>'<button type="button" class="ter-visitor" data-guest="'+(8<<i)+'"><svg class="ter-token" viewBox="0 0 100 100" aria-hidden="true">'+(i?'<g transform="translate(50 56) scale(1.32)">'+butterfly+'</g>':'<use href="#ter-bird" transform="translate(55 82)"/>')+'</svg><span class="ter-descr"><span class="ter-label">'+label+'</span><span class="ter-next">'+guestDetails[i]+'</span></span><span class="ter-price"></span></button>').join('');
 const tabs=['Уют','Небо','Гости'].map((title,i)=>'<button type="button" id="roof-tab-'+i+'" aria-controls="roof-pane-'+i+'" aria-selected="'+(!i)+'" role="tab" tabindex="'+(i?-1:0)+'">'+title+'</button>').join('');
 const shop=shelves.map(([label],i)=>`<button class="ter-buy" type="button" data-buy="${i}"><svg class="ter-token" viewBox="0 0 100 100" aria-hidden="true">${icons[i]}</svg><span class="ter-descr"><span class="ter-label">${label}<span class="ter-pips" aria-hidden="true"><i></i><i></i><i></i></span></span><span class="ter-next"></span></span><span class="ter-price"></span></button>`).join('');
 const award=prizes.filter((_,i)=>meta.longest>=trophies[i][0]).join('');
 modal('terrace',`<div class="ter-heading"><span class="ter-balance"></span><h2 id="modalTitle">Крыша Плюша</h2></div>
 <div class="ter-body"><div class="ter-scenery">
 <div class="ter-roof" role="img"><svg viewBox="0 0 1000 562" aria-hidden="true">${defs}${award}${bed}${telescope}${lights}${roofExtras}</svg></div>
 <p class="ter-reward"></p></div>
 <div class="ter-workshop">
 <div role="tablist" aria-label="На крыше" class="ter-tabs" ${tour?'hidden':''}>${tabs}</div>
 <div role="tabpanel" class="ter-shop" id="roof-pane-0" aria-labelledby="roof-tab-0">${shop}</div>
 <div role="tabpanel" class="ter-skies" id="roof-pane-1" aria-labelledby="roof-tab-1" hidden>${skiesHTML}</div>
 <div role="tabpanel" class="ter-shop ter-friends" id="roof-pane-2" aria-labelledby="roof-tab-2" hidden>${visitorsHTML}</div>
 <div class="ter-note" role="status" aria-live="polite"></div>
 <div class="ter-continue" hidden><button type="button" class="control gold"></button></div>
 </div></div>`);
 if(!tour){
  const ready=haveHome()&&Date.now()-x.collectedAt>=DAY;
  const sub=q('.ter-reward',dialog);
  sub.innerHTML='<button class="rosette '+(ready?'harvest':'')+'" data-do="'+(ready?'collect':'sets')+'">'+(ready?icon('light')+'Забрать подсказку':'✦ Коллекции')+'</button>';
 }
 const scene=q('.ter-roof',dialog),balance=q('.ter-balance',dialog),noteEl=q('.ter-note',dialog);
 const buttons=Array.from(dialog.querySelectorAll('.ter-buy'));
 const next=trophies.find(([d])=>meta.longest<d);
 if(tour)q('.ter-reward',dialog).textContent=next?'✦  За серию в '+next[0]+' дней — «'+next[1]+'»':'✦  Все три украшения за серии собраны!';
 const tabButtons=Array.from(dialog.querySelectorAll('.ter-tabs button'));
 const panes=Array.from(dialog.querySelectorAll('.ter-workshop [role=tabpanel]'));
 const skyButtons=Array.from(dialog.querySelectorAll('.ter-sky')),guestButtons=Array.from(dialog.querySelectorAll('.ter-visitor'));
 const sub=q('.ter-reward',dialog),cont=q('.ter-continue',dialog);
 let selected=0;
 function prompt(){
  if(tour)return meta.built[0]?'Плюш довольно мурчит.':'Купи лежанку за первый ключ.';
  if(selected===1)return (meta.extras&7)===7?'Меняй небо, когда захочешь.':'Открытое небо можно выбирать бесплатно.';
  if(selected===2)return 'Пригласи гостя. Нажми на него, чтобы поиграть.';
  if(meta.built[1]&&window.diorama?.active)return 'Нажми на телескоп. Плюш покажет, как смотрит на звёзды.';
  if(meta.built.every(n=>n===3))return 'Всё готово! Загляни во вкладки «Небо» и «Гости».';
  return buttons.some(b=>b.dataset.state==='available')?'Нажми на цену, чтобы купить улучшение.':'За первую победу на каждом уровне даётся ключ.';
 }
 function changeTab(i){
  if(tour||i<0||i>2)return;
  selected=i;
  tabButtons.forEach((b,j)=>{
   b.tabIndex=i===j?0:-1;
   b.setAttribute('aria-selected',String(i===j));panes[j].hidden=i!==j;
  });
  noteEl.textContent=prompt();
  tabButtons[i].focus({preventScroll:true});
  window.diorama?.roof?.(scene,meta);
 }
 tabButtons.forEach((b,i)=>{
  b.onclick=()=>changeTab(i);
  b.onkeydown=e=>{
   const n={ArrowRight:(i+1)%3,ArrowLeft:(i+2)%3,Home:0,End:2}[e.key];
   if(n!==undefined){e.preventDefault();changeTab(n)}
  };
 });
 function refresh(){
  const cash=keys(),installed=[];
  balance.innerHTML=art('K')+' '+cash;balance.setAttribute('aria-label','В наличии '+coin(cash));
  buttons.forEach((b,i)=>{
   const tier=meta.built[i],price=costs[tier],title=shelves[i][0],name=shelves[i][Math.min(3,tier+1)],ready=tier===3;
   for(let j=1;j<=3;j++)q('[data-part="'+i+'-'+j+'"]',scene).style.display=j<=tier?'':'none';
   if(tier)installed.push(title.toLowerCase()+', ступень '+tier);
   b.disabled=ready;
   b.dataset.state=ready?'done':price>cash?'wait':'available';
   b.setAttribute('aria-label',title+'. '+(ready?'Все улучшения собраны':name+'. '+(tier?'Улучшить':'Купить')+' за '+coin(price)+(price>cash?'. Не хватает ключей':'')));
   q('.ter-next',b).textContent=ready?'Все улучшения собраны':name;
   q('.ter-price',b).innerHTML=ready?icon('check'):price+art('K');
   b.querySelectorAll('.ter-pips i').forEach((p,k)=>p.classList.toggle('ter-on',k<tier));
  });
  const prizesWon=trophies.filter(([d])=>meta.longest>=d).map(t=>t[1]);
  scene.dataset.weather=String(meta.sky);
  window.roofBonus?.(scene,meta);
  if(!tour&&haveHome()&&Date.now()-x.collectedAt>=DAY&&q('.rosette',dialog)){
   const t=q('.rosette',dialog);t.dataset.do='collect';t.classList.add('harvest');t.innerHTML=icon('light')+'Забрать подсказку';
  }
  skyButtons.forEach((b,i)=>{
   const owns=!i||!!(meta.extras&(1<<(i-1))), active=i===meta.sky,price=extraPrices[i-1];
   b.dataset.state=active?'active':owns?'owned':price>cash?'wait':'available';
   b.setAttribute('aria-pressed',String(active));
   b.setAttribute('aria-label',skies[i]+'. '+(active?'Установлено':owns?'Выбрать бесплатно':'Купить за '+coin(price)));
   q('.sky-price',b).innerHTML=active?icon('check'):owns?'Выбрать':price+art('K');
  });
  guestButtons.forEach((b,i)=>{
   const bit=8<<i,owns=!!(meta.extras&bit),price=extraPrices[i+3];
   b.dataset.state=owns?'owned':price>cash?'wait':'available';
   b.setAttribute('aria-label',visitors[i]+'. '+(owns?'Позвать':'Пригласить за '+coin(price)));
   q('.ter-price',b).innerHTML=owns?'Позвать':price+art('K');
   q('[data-visitor="'+bit+'"]',scene).style.display=owns?'':'none';
   if(owns)installed.push(visitors[i]);
  });
  scene.setAttribute('aria-label',['Крыша Плюша',skies[meta.sky]||['Тёплый дождь','Небо клуба','Персиковый рассвет'][meta.sky-4],...installed,...prizesWon].join('. '));
  if(tour){
   const bought=!!meta.built[0],target=firstUnfinished();
   sub.textContent=bought?'Лежанка на месте!':'«Обустроим мой уголок?»';
   dialog.dataset.tour=bought?'thanks':'bed';
   panes[0].hidden=bought;
   cont.hidden=!bought;
   const go=q('button',cont);
   go.textContent=target>=0?'Уровень '+(target+1)+' →':'Готово';
   if(target>=0)go.dataset.level=String(target);else go.dataset.do='close';
  }else delete dialog.dataset.tour;
  noteEl.textContent=prompt();
  window.diorama?.roof?.(scene,meta);
 }
 async function claim(i){
  if(tour||!Number.isInteger(i)||i<0||i>=extraPrices.length)return false;
  const bit=1<<i;
  if(meta.extras&bit)return true;
  const diff=extraPrices[i]-keys();
  if(diff>0){
   noteEl.textContent='Не хватает ключей. Собери ещё '+coin(diff)+'.';
   playMotion(balance,[{transform:'scale(1)'},{transform:'scale(1.13)'},{transform:'scale(1)'}],240);return false;
  }
  return buy('extra',i,1,extraPrices[i]);
 }
 function welcome(bit){
  if(!(meta.extras&bit))return;
  const bird=bit===8;
  noteEl.textContent=bird?'Синица отвечает тебе песней.':'Мотылёк танцует у фонаря.';
  if(bird){note(1046,0,.15,.022);note(1568,.105,.15,.016);note(1174,.22,.2,.018)}
  else{note(659,0,.23,.023);note(880,.16,.29,.02)}
  window.diorama?.guest?.(bit);
  if(reduced.matches)return;
  const actor=q('[data-visitor="'+bit+'"]',scene);
  actor.getAnimations?.().forEach(a=>a.cancel());
  const frames=Array.from({length:36},(_,k)=>{
   const t=k/35;
   const x=bird?-5*Math.sin(Math.PI*t):-4.4*Math.sin(2*Math.PI*t);
   const y=bird?-14*Math.abs(Math.sin(2*Math.PI*t))*(1-t):-9*Math.sin(Math.PI*t);
   return {transform:'translate('+x+'%, '+y+'%)'};
  });
  playMotion(actor,frames,bird?700:1160,{easing:'linear'});
 }
 skyButtons.forEach((b,i)=>b.onclick=async()=>{
  if(tour||i===meta.sky)return;
  if(i&&!await claim(i-1))return;
  meta.sky=i;save();updateNav();refresh();
  noteEl.textContent=['Луна снова над домом.','Солнце садится за крышами.','Тише… Падает снег.','Смотри, как светится небо!'][i];
 });
 guestButtons.forEach((b,i)=>b.onclick=async()=>{
  const bit=8<<i;
  if(meta.extras&bit){welcome(bit);return}
  if(!await claim(i+3))return;
  save();updateNav();refresh();noteEl.textContent=i?'К фонарю прилетел мотылёк.':'Синица уже на крыше!';
 });
 scene.querySelectorAll('[data-visitor]').forEach(a=>a.addEventListener('click',()=>welcome(+a.dataset.visitor)));
 buttons.forEach((b,i)=>b.onclick=async()=>{
  const tier=meta.built[i];
  if(tier>=3||tour&&(i!==0||tier!==0))return;
  if(keys()<costs[tier]){
   noteEl.textContent='Не хватает ключей. Собери ещё '+coin(Math.max(0,costs[tier]-keys()))+'.';
   playMotion(balance,[{transform:'scale(1)'},{transform:'scale(1.15)'},{transform:'scale(1)'}],310);
   return;
  }
  if(!await buy('built',i,tier+1,costs[tier]))return;
  refresh();
  noteEl.textContent=meta.built.every(n=>n===3)?'Крыша готова! Плюш зовёт друзей на новоселье.':[[
   'Теперь у Плюша есть мягкая подушка.','Плюш устроился в плетёной корзинке.','Теперь и в прохладу лапкам тепло!'
  ],['Плюш готов наблюдать за звёздами.','Новая оправа блестит при свете луны.','Плюш нашёл созвездие Льва!'],['Вечером зажглись новые огоньки.','На огонёк прилетела синица!','Котёнок Дымок теперь живёт на крыше!']][i][tier];
  const added=q('[data-part="'+i+'-'+(tier+1)+'"]',scene);
  playMotion(added,[{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'translateY(-3px)',offset:.72},{opacity:1,transform:'translateY(0px)'}],550);

  if(tour){
   noteEl.textContent='«Вот теперь можно и вздремнуть!»';
   q('button',cont).focus({preventScroll:true});
  }
  if(b.disabled)(buttons.find(item=>!item.disabled)||q('.close',dialog))?.focus({preventScroll:true});
 });
 refresh();
 if(tour)buttons[0].focus({preventScroll:true});
}


function showLevels(force=false){
 if(networkBusy||!force&&(busy||dialog.open))return;
 let cards='';
 const labels=['Первые доставки','Узор на полках','Секрет чердака','Этажи под замком','Двойной лифт','Хрупкий груз','Замки и два места','Доставка в срок','Над крышами'];
 levels.forEach((v,i)=>{
  if(i%4===0)cards+='<div class="chapter">'+labels[i/4]+'</div>';
  cards+='<button class="levelPick '+(best[i]?'solved':'')+'" data-level="'+i+'" title="'+v.name+'" aria-label="Уровень '+(i+1)+'. '+v.name+'. '+(best[i]?'Рекорд — '+moves(best[i]):'Ещё не пройден')+'" '+(i===level?'aria-current="true" data-main':'')+'>'+(i+1)+'<span class="badges">'+badge(starsAt(i))+'</span></button>';
 });
 modal('levels','<div class="sheet"><div class="levelsTop"><h2 class="padded" id="modalTitle">Уровни</h2></div><p>Пройдено '+done()+' из '+levels.length+' · Звёзд '+totalStars()+' из '+levels.length*3+'</p><div class="quick"><button class="control" data-do="timetable">Другие рейсы</button><button class="control teal" data-do="day">Рейс дня</button></div><div class="pickGrid">'+cards+'</div><p class="aside">Можно выбрать любой уровень</p></div>');
 const btn=q('[aria-current]',dialog);
 if(level>=8)dialog.scrollTop=Math.max(0,btn.offsetTop-dialog.clientHeight*.46);
 if(done()===36)q('.quick',dialog).insertAdjacentHTML('beforebegin','<div class="night-start">'+keyBtn('night','Ночная смена №'+(x.night+1),true)+'</div>');
}
function help(){
 if(dialog.open||busy||networkBusy)return;
 const d=data(),keys=document.documentElement.dataset.input==='mouse'?'<p class="aside">Этажи выбираются клавишами 3, 2, 1. Z — отмена, H — подсказка, R — заново.</p>':'';
 let specific='';
 if(d.double)specific+='<p><b>Двойной лифт.</b> Правая вещь идёт на полку, левая занимает её место. Вытолкнутая вещь встаёт слева. В конце справа нужен ключ, слева — '+names[d.goal[10]]+'.</p>';
 if(d.lock)specific+='<p><b>Замок.</b> Собери '+(3-d.lock.by)+'-й этаж, чтобы открыть '+(3-d.lock.floor)+'-й. Он останется открытым до конца рейса.</p>';
 if(d.fragile)specific+='<p><b>Хрупкий груз.</b> Собери '+(3-d.fragile.floor)+'-й этаж за первые '+moves(d.fragile.limit)+'. Дальше ограничений нет.</p>';
 modal('how','<div class="sheet"><h2 class="padded" id="modalTitle">Как играть</h2>'+specific+
 '<div class="rule">'+art('P')+'<span>Выбери этаж. Груз из лифта займёт <b>первое место слева</b>. Остальные вещи сдвинутся вправо.</span></div>'+
 '<div class="rule">'+art('B')+'<span>Крайняя справа вещь <b>вернётся в лифт</b>. Её можно повезти на другой этаж.</span></div>'+
 '<div class="rule">'+art('A')+'<span>На вывеске справа виден заказ. Одна картинка означает три одинаковые вещи. Для разных вещей важен <b>порядок слева направо</b>.</span></div>'+
 '<div class="rule">'+art('K')+'<span>Собери все заказы и оставь ключ в лифте. За первую победу на уровне или в рейсе дня получишь <b>ключ для крыши</b>.</span></div>'+
 '<div class="rule">'+art('S')+'<span>Уложись в цель для трёх звёзд. До трёх лишних ходов — две. Задержи палец на этаже, чтобы увидеть, что вернётся в кабину.</span></div>'+
 '<div class="rulesNote">'+keys+'<p class="aside">Нажми на Плюша, чтобы его погладить.</p><a class="guide-link" href="review.html" target="_blank" rel="noopener">Правила в картинках</a></div><div class="buttons"><button data-main data-do="close" class="control gold">Понятно</button></div></div>');
}
// Shared pages use native dialogs and the same engraved controls as the house.
const linkBtn=(doit,label)=>'<button class="link" data-do="'+doit+'">'+label+'</button>';
const keyBtn=(doit,label,main=false)=>'<button class="control '+(main?'gold':'teal')+'" '+(main?'data-main ':'')+'data-do="'+doit+'">'+label+'</button>';
const entry=(doit,glyph,title,desc,mark='›')=>'<button class="route-row" data-do="'+doit+'"><span class="seal">'+art(glyph)+'</span><span><b>'+title+'</b><small>'+desc+'</small></span><strong>'+mark+'</strong></button>';
const labelDays=n=>n+' '+word(n,'день','дня','дней');
function page(title,lead,content,footer='',kind=''){
 modal('book '+kind,'<div class="sheet"><h2 class="padded" id="modalTitle">'+title+'</h2>'+(lead?'<p class="aside">'+lead+'</p>':'')+content+(footer?'<div class="bookFoot">'+footer+'</div>':'')+'</div>');
}
function settingsHome(){
 const k=platform.kind,online=signed();
 page('Настройки','', '<div class="triplet">'+
  keyBtn('snd',icon(sound?'audio':'mute')+(sound?'Звук вкл.':'Звук выкл.'))+keyBtn('help',icon('help')+'Правила')+
  '</div><div class="routes">'+
  entry('levels','S','Уровни',done()+' из 36 пройдено')+
  entry('timetable','P','Другие рейсы','Неделя, архив, ночная смена')+
  entry('sets','A','Коллекции','Собирай подсказки на крыше')+
  (online&&x.refCode?entry('invite','P','Позови соседа','Два бонуса за три уровня'):'')+
  (platform.canNotify?entry('alerts','calendar','Напоминания',x.reminders?.hour?x.reminders.hour+':00 · местное время':'Выключены'):'')+
  (platform.canPay?entry('shop','K','Лавка Плюша','Украшения и запас на потом'):'')+
  (online?entry('sync','K','Сохранение в Telegram','Прогресс привязан к профилю'):entry('backup','K','Перенос прогресса','Экспорт и импорт кода'))+
  '</div>',(coarse.matches&&window.enableTilt&&!reduced.matches?linkBtn('tilt',window.tiltOn?'Отключить наклон':'Включить наклон'):'')+
  '<small class="build">Ключ от крыши · 2.4'+(k==='yandex'?' · Яндекс Игры':online?' · Telegram':'')+'</small>');
}
function timetable(){
 resetWeek();
 const n=x.weeklyWins.length;
 page('Другие рейсы','Новые маршруты по знакомым крышам',
 '<div class="routes">'+entry('day','calendar','Рейс дня',meta.last===today()?'Ключ уже у Плюша':'Новая головоломка каждый день')+
 entry('week','S',Journeys.theme(week()),'Шесть доставок за неделю',n+'/6')+
 entry('archive','K','Архив рейсов','Повтори любимый день')+
 entry('night','B','Ночная смена',done()===36?'Бесконечный маршрут · №'+(x.night+1):'После всех уровней',done()===36?'›':done()+'/36')+'</div>',
 linkBtn('levels','К уровням')+linkBtn('story','К игре'));
}
function weekly(){
 resetWeek();
 const w=week(),first=Array.from({length:6},(_,i)=>i+1).find(n=>!x.weeklyWins.includes(n));
 const content=Array.from({length:6},(_,i)=>{
  const n=i+1,won=x.weeklyWins.includes(n);
  return '<button class="weekCard '+(won?'cleared':'')+'" data-do="weekPick" data-n="'+n+'">'+art(won?'S':['A','B','C','P','K','S'][i])+'<b>Рейс '+n+'</b><small>'+(won?'Готово':(5+i)+' '+word(5+i,'ход','хода','ходов'))+'</small></button>';
 }).join('');
 page(Journeys.theme(w),'Неделя с '+Kit.when(w)+' по '+Kit.when(w+6),
 '<div class="weekGrid">'+content+'</div><p>'+(first?'Выполни все шесть заказов. На крыше до конца недели засияет луна.':'Луна светит на твоей крыше до конца недели!')+'</p>',
 first?'<button data-main class="control gold" data-n="'+first+'" data-do="weekPick">Рейс '+first+' →</button>':keyBtn('roof','Посмотреть крышу',true));
}
function startSide(r){
 if(!canStart(r))return timetable();
 begin(level,sameRun(journey,r),null,r);
}
let archiveMonth;
function calendar(offset=0){
 const now=today(),anchor=new Date(now*DAY);
 const dt=offset&&archiveMonth?new Date(Date.UTC(archiveMonth.getUTCFullYear(),archiveMonth.getUTCMonth()+offset,1)):
  new Date(Date.UTC(anchor.getUTCFullYear(),anchor.getUTCMonth(),1));
 const start=dt.getTime()/DAY,end=Date.UTC(dt.getUTCFullYear(),dt.getUTCMonth()+1,1)/DAY;
 if(offset&&(start>now||end<=Kit.startDay))return;
 archiveMonth=dt;
 const month=dt.toLocaleDateString('ru',{month:'long',year:'numeric',timeZone:'UTC'});
 const watchable=platform.canRewardFor('archive');
 let cells=Array.from(['Пн','Вт','Ср','Чт','Пт','Сб','Вс'],s=>'<small>'+s+'</small>').join('');
 cells+='<i></i>'.repeat((dt.getUTCDay()+6)%7);
 for(let j=start;j<end;j++){
  const won=x.dailyWins.includes(j),future=j>now||j<Kit.startDay&&j!==now,locked=!future&&j<now&&!archiveOpen(j)&&(watchable||signed());
  cells+='<button data-do="date" data-d="'+j+'" '+(future?'disabled':'')+' class="'+(j===now?'now ':'')+(won?'cleared':locked?'pay':'')+'" aria-label="'+Kit.when(j)+(won?', пройден':locked?', закрыт':'')+'">'+(j-start+1)+(won?'<i>✓</i>':locked?'<i>▶</i>':'')+'</button>';
 }
 const nav='<div class="month"><button aria-label="Предыдущий месяц" data-do="prev" '+(start<=Kit.startDay?'disabled':'')+'>‹</button><b>'+month+'</b><button aria-label="Следующий месяц" data-do="next" '+(end>now?'disabled':'')+'>›</button></div>';
 page('Архив рейсов','',nav+'<div class="dates">'+cells+'</div><p class="aside">'+(watchable&&!club()?'▶ Открой пропущенный день за видео. ':'')+'Архивные рейсы не меняют серию и не приносят ключи.</p>',linkBtn('day','Рейс дня')+linkBtn('timetable','Все режимы'),'calendar');
}
function openDate(day){
 if(day===today())return showDaily();
 if(day>=today()||day<Kit.startDay)return;
 if(!archiveOpen(day)){
  if(offer('archive')){
   page(Kit.when(day),'Один просмотр откроет этот рейс навсегда.',
    '<button class="control gold" data-do="unlock" data-d="'+day+'">▶ Открыть за видео</button>',linkBtn('archive','Назад')+(platform.canPay?linkBtn('shop','Клуб крыши'):''));
   return;
  }
  if(signed())return page(Kit.when(day),'Сейчас нет доступных видео.',platform.canPay?keyBtn('shop','Клуб крыши'):'',linkBtn('archive','Назад'));
  x.archive.push(day);save();
 }
 startSide({mode:'archive',n:1,day});
}
function freezeNotice(){
 page('Спасём серию?','Вчера пропущен один рейс.',
  '<div class="stamp">'+art('S')+'<b>'+labelDays(meta.streak)+' подряд</b></div>'+
  '<p>'+(x.freezes?'Заморозка сохранит серию. Пройди сегодняшний рейс, чтобы её продолжить.':'Нет заморозок. За каждые семь дней подряд Плюш дарит одну.')+'</p>'+
  (x.freezes?keyBtn('protect','Использовать · '+x.freezes+' в запасе',true):platform.canPay?keyBtn('shop','За заморозкой',true):''),
  linkBtn('lose','Начать новую серию'));
}
function showDaily(){
 if(busy||networkBusy)return;
 newDay();if(showFreeze())return freezeNotice();
 const won=meta.last===today(),started=daySave.history&&replay(daily(),daySave.history).state!==daily().goal;
 const n=streak();
 const {defs,prizes}=terraceArt();
 const glyph=i=>'<svg viewBox="'+['55 -19 158 158','610 84 158 158','401 -35 172 172'][i]+'" aria-hidden="true">'+(i===0?defs:'')+prizes[i]+'</svg>';
 const label=started?'Продолжить рейс':won?'Улучшить результат':'Начать рейс';
 page('Рейс дня',Kit.when(today())+' · Цель '+moves(daily().par)+(daySave.best?' · Рекорд '+daySave.best:''),
  '<div class="logbook"><div class="ribbon"><b>'+art('S')+(n?labelDays(n)+' подряд':'Начни серию сегодня')+'</b><span>❄ '+x.freezes+'</span></div>'+
  '<div class="milestones">'+gifts.map(([d,title],i)=>'<div class="'+(meta.longest>=d?'won':'')+'">'+glyph(i)+'<b>'+(meta.longest>=d?'✓ ':'')+labelDays(d)+'</b><span>'+title+'</span></div>').join('')+'</div>'+
  '<p class="aside">'+(won?'Сегодняшний ключ у Плюша!':'За семь дней подряд получишь заморозку серии.')+'</p></div>'+
  '<div class="departure">'+keyBtn('startDay',label,true)+'<span>До нового рейса <b id="countdown">'+resetClock()+'</b></span></div>'+
  '<div class="routes">'+entry('archive','calendar','Архив','Рейсы прошлых дней')+entry('week','S',Journeys.theme(week()),'Событие недели',x.weeklyWins.length+'/6')+'</div>',
  (won&&daySave.best?linkBtn('share','Поделиться рейсом'):'')+(platform.canNotify?linkBtn('alerts','Напоминания'):'')+linkBtn('timetable','Все режимы')+(runDay!==null||special?linkBtn('story','К игре'):''),'dailyBook');
}
async function shareDay(story=false){
 const d=runDay??today(),used=runDay!==null&&state===data().goal?history.length:daySave.best;
 if(!used)return;
 const card=Kit.result(d,used,daily(d).par,streak()),url=platform.dailyLink(Kit.stamp(d));
 let status;
 try{status=await platform.share({url,text:card.text,day:d,story})}catch{status='failed'}
 if(status==='failed'){
  const box=document.createElement('textarea');
  box.setAttribute('aria-label','Результат и ссылка');box.readOnly=true;box.value=card.text+'\n'+url;
  page('Мой рейс','Скопируй результат и отправь друзьям.','<div id="resultText"></div>',linkBtn('day','К рейсу дня'));
  el('resultText').appendChild(box);box.select();
 }else if(status!=='cancelled'){
  analytics('daily_share',{method:status,day:d});
  toast(status==='copied'?'Результат и ссылка скопированы.':'Карточка рейса готова.');
 }
}
function setPage(){
 const rows=Kit.collections(meta).map(({name,checks,parts,art:g},i)=>{
  const n=checks.filter(Boolean).length;
  return '<div class="collection"><span class="seal">'+art(g)+'</span><div><b>'+name+'</b><progress value="'+n+'" max="3"></progress><small>'+parts.map((p,j)=>(checks[j]?'✓ ':'')+p).join(' · ')+'</small></div><b>'+n+'/3</b></div>';
 }).join('');
 const left=x.collectedAt+DAY-Date.now();
 const gift=haveHome()?(left>0?'<p>Следующий сбор через '+Kit.timeLeft(left)+'</p>':keyBtn('collect','Забрать подсказку',true)):'<p class="aside">Обустрой крышу и получай подсказку раз в сутки.</p>';
 const video=x.giftAt+DAY<=Date.now()&&offer('gift')?keyBtn('gift','▶ Подарок Плюша'):'';
 page('Коллекции','За каждый полный набор Плюш подарит подсказку.',rows+gift+video,
  (x.rain||x.dawn||x.charm||club()?linkBtn('wardrobe','Мой декор'):'')+linkBtn('roof','На крышу')+(platform.canPay?linkBtn('shop','Лавка'):'')+(x.refCode?linkBtn('invite','Позови соседа'):''));
}
function wardrobe(){
 const sky=(id,name,artwork)=>entry('sky'+id,artwork,name,id===meta.sky?'Сейчас на крыше':'Выбрать небо',id===meta.sky?'✓':'›');
 page('Мой декор','Украшения Плюша на крыше','<div class="routes">'+
  (x.charm?entry('charm','P','Сапфировый бант',wearCharm?'Сменить на бирюзовый':'Надеть на Плюша',wearCharm?'✓':'›'):'')+
  (x.rain?sky(4,'Тёплый дождь','A'):'')+(x.dawn?sky(6,'Персиковый рассвет','C'):'')+
  (club()?sky(5,'Небо клуба','S'):'')+sky(0,'Лунная ночь','K')+'</div>',linkBtn('sets','Коллекции')+linkBtn('roof','На крышу'));
}
function alerts(){
 const h=x.reminders?.hour;
 page('Напоминания','Время по твоему часовому поясу. Не больше двух сообщений в сутки.',
  '<div class="routes">'+[10,19].map(t=>entry('at'+t,'calendar',t+':00','Новый рейс',h===t?'✓':'›')).join('')+
  entry('risk','S','Серия под угрозой','От трёх дней подряд, за три часа до сброса',x.reminders?.risk?'✓':'○')+
  entry('at0','B','Отключить всё','Без уведомлений',h?'›':'✓')+'</div>',linkBtn('settings','Настройки'));
}
async function saveAlerts(cmd){
 if(!platform.canNotify)return;
 const r=x.reminders||{};
 if(cmd==='risk'&&!r.hour)return toast('Сначала выбери время напоминания.');
 const hour=cmd==='risk'?r.hour:(Number(cmd.slice(2))||null);
 try{
  if(hour&&!r.hour&&!await platform.requestWriteAccess())return toast('Отправка сообщений выключена.');
  const a=await platform.request('reminders',{hour,risk:!!hour&&(cmd==='risk'?!r.risk:!!r.risk),timezone:platform.timezone});
  applyAuthority(a.state);alerts();
 }catch{toast('Настройки не сохранились. Попробуй ещё раз.')}
}
const goods=[
 ['welcome','Новоселье',65,'5 подсказок, 2 заморозки и лампа','K'],
 ['freeze','Заморозка',25,'Спасает один пропущенный день','S'],
 ['freeze3','Три заморозки',60,'Запас на три пропуска','S'],
 ['quiet','Тихая ночь',225,'Навсегда без авторекламы, 3 подсказки в день','B'],
 ['club','Клуб крыши',135,'Архив, 5 подсказок в день, 2 заморозки в месяц, небо и гость месяца. Автопродление каждые 30 дней','P'],
 ['rain','Тёплый дождь',75,'Новое небо для крыши навсегда','A'],
 ['dawn','Персиковый рассвет',95,'Утреннее небо для крыши навсегда','C'],
 ['charm','Сапфировый бант',60,'Сменный бант Плюша на крыше','P']
];
function storePage(){
 if(!platform.canPay)return;
 const rows=goods.filter(([id])=>id==='welcome'?!!best[4]&&!x.welcome:id==='club'?!club():!x[id]).map(([id,title,cost,desc,g])=>
  entry('pay_'+id,g,title,desc,cost+' ★')).join('');
 page('Лавка Плюша','Оплата в Telegram Stars. Подтверди покупку в окне Telegram.',
 '<div class="routes">'+rows+'</div>',linkBtn('sets','Коллекции')+linkBtn('day','Рейс дня')+linkBtn('refresh','Проверить оплаты'));
}
async function pay(id){
 if(!platform.canPay||networkBusy)return;
 networkBusy=true;
 try{
  const status=await platform.invoice(id);
  if(status==='paid'){
   applyAuthority(platform.state);decorate();updateNav();save();
   if(['rain','dawn','charm'].includes(id))wardrobe();else if(showFreeze())freezeNotice();else storePage();
   toast('Покупка получена!');
  }else if(status!=='cancelled')toast(status==='pending'?'Платёж проверяется. Нажми «Проверить оплаты» позже.':'Счёт не открылся. Попробуй позже.');
 }catch{toast('Оплата сейчас недоступна.')}
 finally{networkBusy=false}
}
async function invite(){
 if(!signed()||!x.refCode)return;
 const url=platform.inviteLink(x.refCode);
 if(!url)return;
 let result;
 try{result=await platform.share({url,text:'Стать соседями в «Ключе от крыши»? Пройди три уровня. Оба получим ёжика и две подсказки!'})}catch{}
 if(result==='copied')toast('Ссылка скопирована.');
 if(!result||result==='failed')toast('Не получилось поделиться. Попробуй ещё раз.');
}

async function command(cmd,b){
 if(!cmd||networkBusy||platform.paused)return;
 switch(cmd){
 case 'close':return shut();
 case 'story':return begin(level,true);
 case 'levels':return showLevels(true);
 case 'again':return begin(level,false,runDay,special);
 case 'roof':return openTerrace();
 case 'day':return showDaily();
 case 'startDay':if(newDay()||showFreeze())return showDaily();return begin(level,true,today());
 case 'share':return shareDay();
 case 'storycard':return shareDay(true);
 case 'archive':return calendar();
 case 'prev':return calendar(-1);
 case 'next':return calendar(1);
 case 'date':return openDate(+b.dataset.d);
 case 'unlock':{
  const day=+b.dataset.d;
  if(await watch('archive',{day})){
   if(!x.archive.includes(day))x.archive.push(day);
   save();openDate(day);
  }return;
 }
 case 'week':return weekly();
 case 'weekPick':return startSide({mode:'weekly',day:week(),n:+b.dataset.n});
 case 'night':
  if(done()<36)return page('Ночная смена','Пройди все 36 уровней, чтобы открылась бесконечная смена с новыми заказами.',
   '<progress max="36" value="'+done()+'"></progress><p>Готово '+done()+' из 36</p>',keyBtn('levels','Выбрать уровень',true));
  return startSide({mode:'night',day:0,n:x.night+1});
 case 'advance':{
  if(special?.mode==='weekly'){
   const next=[1,2,3,4,5,6].find(n=>!x.weeklyWins.includes(n));
   return next?startSide({mode:'weekly',n:next,day:week()}):openTerrace();
  }
  if(special?.mode==='night')return startSide({mode:'night',day:0,n:x.night+1});
  return calendar();
 }
 case 'protect':
  if(showFreeze()&&x.freezes>0&&await transact('freeze',{},()=>Kit.rescue(meta,x,today()))){
   analytics('streak_frozen',{days:meta.streak});save();updateNav();showDaily();toast('Серия сохранена. Пройди сегодняшний рейс!');
  }return;
 case 'lose':
  if(showFreeze()){lostStreak(meta.streak,meta.last);x.declined=today();save()}
  return showDaily();
 case 'sets':return setPage();
 case 'collect':
  if(haveHome()&&Date.now()-x.collectedAt>=DAY&&await transact('collect',{},()=>{x.hints++;x.collectedAt=Date.now()})){
   save();updateNav();foley('order',2);platform.haptic('medium');
   if(screen==='terrace')openTerrace();else setPage();
   toast('Плюш дарит подсказку! В запасе '+x.hints);
  }return;
 case 'gift':
  if(x.giftAt+DAY<=Date.now()&&await watch('gift')){
   const k=signed()?platform.lastReward?.keys:Math.random()<.5;
   if(!signed()){if(k)x.bonus++;else x.hints++;x.giftAt=Date.now()}
   save();updateNav();setPage();toast(k?'Плюш принёс ключ!':'Плюш принёс подсказку!');
  }return;
 case 'double':
  if(reward===1&&!x.doubled.includes(doubleID())&&await watch('double',round())){
   if(!signed()){x.bonus++;x.doubled.push(doubleID())}
   save();updateNav();b.remove();q('.reward',dialog).innerHTML=art('K')+'<b>+2</b> Двойная награда!';
  }return;
 case 'hintVideo':
  if(await watch('hint')){x.adHintAt=Date.now();shut();giveHint(true)}return;
 case 'rescue':
  if(!flags.failed||x.rescues.includes(level+1)||special)return;
  if(!await watch('rescue',{n:level+1,history}))return;
  if(!signed())x.rescues.push(level+1);
  dialog.close();screen='';save();request(0,true);toast('Ещё три хода на хрупкий груз!');return;
 case 'wardrobe':return wardrobe();
 case 'charm':if(x.charm){wearCharm=!wearCharm;save();openTerrace()}return;
 case 'sky0':case 'sky4':case 'sky5':case 'sky6':
  if(({sky0:true,sky4:x.rain,sky5:club(),sky6:x.dawn})[cmd]){meta.sky=Number(cmd.slice(-1));save();openTerrace()}return;
 case 'sync':
  page('Облачный профиль','В Telegram сохраняются проверенные рейсы, серия и покупки. Локальная копия браузера остаётся на устройстве.',
  '<p>Пройдено '+done()+' из 36</p>',linkBtn('settings','Настройки'));return;
 case 'replayLast':
  if(screen!=='pendingWin')return;
  history=history.slice(0,-1);save();return begin(level,true,runDay,special);
 case 'syncwin':{
  if(newDay()){if(!dialog.open)showDaily();return}
  if(await recordWin()){paint();save();victory()}return;
 }
 case 'timetable':return timetable();
 case 'invite':return invite();
 case 'shop':return storePage();
 case 'alerts':return alerts();
 case 'at0':case 'at10':case 'at19':case 'risk':return saveAlerts(cmd);
 case 'settings':return settingsHome();
 case 'backup':return backupPanel();
 case 'snd':el('sound').click();return settingsHome();
 case 'tilt':if(window.tiltOn)window.stopTilt();else if(!await window.enableTilt())return toast('Датчик недоступен.');return settingsHome();
 case 'help':dialog.close();screen='';return help();
 case 'refresh':
  await platform.load();applyAuthority(platform.state);decorate();updateNav();save();return showFreeze()?freezeNotice():storePage();
 }
 if(cmd.startsWith('pay_'))return pay(cmd.slice(4));
}
function doubleID(){return mode()+'_'+(runDay??level+1)}
function victory(){
 const count=history.length,v=grade(count,data().par),next=firstUnfinished(),day=runDay!==null;
 const final=!day&&!special&&next===-1&&reward===1;
 const target=next<0?(level+1)%levels.length:next;
 const title=special?{weekly:'Рейс выполнен!',archive:'Доставка из архива',night:'Смена удалась!'}[special.mode]:
  day?'Рейс дня выполнен!':final?'Мы на крыше!':v===3?'Идеальная доставка!':'Все заказы на месте!';
 const sub=special?(special.mode==='archive'?Kit.when(special.day):data().name):
  day?'Рейс дня · '+labelDays(streak())+' подряд':'Уровень '+(level+1)+' · '+data().name;
 const record=day?daySave.best:best[level];
 const opening=!special&&!day&&!final&&level===0&&reward===1&&!meta.built[0]&&keys()>0;
 const message=opening?'«Купим мне лежанку на крышу?»':earned?'На крыше ждёт «'+earned+'»!':
  special?.mode==='weekly'&&x.weeklyWins.length===6?'До конца недели на крыше светит луна!':
  day&&reward&&streak()%7===0?'Ещё одна заморозка в запасе!':final?'Все 36 уровней пройдены!':reward?'Новый ключ для крыши Плюша!':v===3?'Самый короткий путь!':'Сэкономь '+moves(count-data().par)+' для трёх звёзд.';
 const action=special?keyBtn('advance',special.mode==='archive'?'К архиву':special.mode==='weekly'&&x.weeklyWins.length===6?'На крышу!':'Дальше →',true):
  day?keyBtn('share','Поделиться рейсом',true):final?keyBtn('night','Ночная смена',true):opening?keyBtn('roof','На крышу!',true):
  '<button class="control gold" data-main data-level="'+target+'">Уровень '+(target+1)+'</button>';
 const shortage=meta.built.some(n=>n<3&&prices[n]>keys())||extraPrices.some((p,i)=>!(meta.extras&1<<i)&&p>keys());
 const video=reward===1&&!special&&shortage&&!x.doubled.includes(doubleID())&&offer('double')?linkBtn('double','▶ Удвоить ключи'):'';
 const deal=platform.canPay&&!special&&!day&&level===4&&!x.welcome?linkBtn('shop','Новоселье · 65 ★'):'';
 const result=day?Kit.result(runDay,count,data().par,streak()):null;
 const card=day?'<div class="miniCard"><span aria-hidden="true">'+result.icons.join('<br>')+'</span><b>№'+Kit.stamp(runDay)+'<br>'+result.score+'</b></div>':'';
 modal(final?'finale':'victory','<div class="winArt"><div class="rays"></div><div id="perch"></div><div class="prizeKey">'+art('K')+'</div><div class="rating" role="img" aria-label="'+v+' из 3 звёзд">'+badge(v)+'</div></div><div class="sheet"><div class="smallTitle">'+sub+'</div><h2 id="modalTitle">'+title+'</h2>'+
 (card||'<div class="shortResult">'+moves(count)+' · Цель '+data().par+(!special?' · Рекорд '+record:'')+'</div>')+
 '<p class="reward">'+(reward?art('K')+'<b>+1</b> ':'')+message+'</p><div class="buttons">'+
 (day?linkBtn('story','К игре'):keyBtn('again','Ещё раз'))+action+'</div><div class="footLinks">'+
 linkBtn('levels',icon('grid')+'Уровни')+(opening?'<button class="link" data-level="'+target+'">Уровень '+(target+1)+' →</button>':day?linkBtn('day','Календарь'):linkBtn('roof','На крышу '+art('K')+keys()))+
 '</div>'+video+deal+(day&&platform.canStory?linkBtn('storycard','В историю'):'')+'</div>',false);
 el('perch').appendChild(plush);kitten.act('win');kitten.wake();
 dialog.querySelectorAll('.rating i').forEach((a,i)=>{
  playMotion(a,[{transform:'translateY(22%) scale(.12)',opacity:0},{transform:'scale(1.2)',offset:.72},{transform:'none'}],350,{delay:110+i*128,fill:'backwards'})
 });
}
async function nextLevel(n){
 if(!validIndex(n)||networkBusy)return;
 if(screen==='victory'&&!special&&runDay===null&&level>=5&&n!==level&&platform.kind==='yandex'){
  networkBusy=true;
  try{await platform.interstitial(level+1,!!x.quiet)}catch{}finally{networkBusy=false}
 }
 begin(n,n===level&&(runDay!==null||!!special));
}

dialog.addEventListener('cancel',e=>{e.preventDefault();shut()});
dialog.onclick=e=>{
 const b=e.target.closest('button');
 if(!b){if(e.target===dialog){const rect=dialog.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)shut()}return}
 if(networkBusy||platform.paused)return;
 if(b===plush){kitten.act('pet');foley('pet');window.diorama?.react('wink');return}
 if(b.hasAttribute('data-level')){
  const n=Number(b.dataset.level);
  if(n===level&&screen==='levels'&&!special&&runDay===null&&state!==data().goal)shut();
  else nextLevel(n);
  return;
 }
 command(b.dataset.do,b).catch(()=>toast('Не удалось выполнить действие. Попробуй ещё раз.'));
};
el('levels').onclick=()=>showLevels();
el('number').onclick=()=>{if(busy||networkBusy||dialog.open)return;if(special)timetable();else if(runDay!==null)showDaily();else showLevels()};
el('help').onclick=help;
el('home').onclick=()=>{if(!busy&&!networkBusy&&!dialog.open)openTerrace()};
el('day').onclick=()=>{if(!busy&&!dialog.open)showDaily()};
document.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||dialog.open)return;
 unlockAudio();
 if(/^([1-3])$/.test(e.key)){e.preventDefault();request(3-Number(e.key));return}
 const action={KeyZ:'undo',KeyH:'hint',KeyR:'restart',KeyM:'sound',KeyL:'levels',Slash:'help'}[e.code];
 if(action){e.preventDefault();el(action).click()}
});

let backupPanel;
// RK2 is a portable snapshot. Its checksum detects copying errors, not ownership.
(()=>{
 const prefix='RK2-', maxCode=40000;
 const snapshot=()=>({
  level,best:[...best],history:story.history||'',hints:int(story.hints),sound,
  meta:{...meta,built:[...meta.built]},daySave:{...daySave},playingDay:runDay,
  extra:Kit.local(x,meta,today(),week()),journey,away:!!special,proofs
 });
 const check=ok=>{if(!ok)throw new Error('Invalid save')};
 function checksum(bytes){
  let x=0xffffffff;
  for(const b of bytes){
   x^=b;
   for(let j=0;j<8;j++)x=(x>>>1)^((x&1)?0xedb88320:0);
  }
  return (x^0xffffffff)>>>0;
 }
 function pack(s){
  const bytes=[],m=s.meta,d=s.daySave;
  function put(n){
   check(Number.isSafeInteger(n)&&n>=0);
   while(n>=128){bytes.push(128+(n%128));n=Math.floor(n/128)}
   bytes.push(n);
  }
  // Five three-way floor choices fit into one byte, including undo history.
  function path(h){
   check(typeof h==='string'&&h.length<=65535&&/^[012]*$/.test(h));
   put(h.length);
   for(let i=0;i<h.length;i+=5)bytes.push(parseInt(h.slice(i,i+5),3));
  }
  const [a,b,c]=m.built;
  bytes.push(s.level,a|(b<<2)|(c<<4)|(s.sound?64:0)|(s.playingDay===null?0:128),m.extras|(m.sky<<5));
  for(const n of [d.day,m.dailyCount,m.last,m.streak,m.longest,s.hints,d.hints,d.best||0])put(n);
  // Sparse records. A score of zero extra turns is still a completed level.
  for(let i=0;i<s.best.length;i+=8){
   const slice=s.best.slice(i,i+8);
   bytes.push(slice.reduce((bits,n,j)=>n?bits|(1<<j):bits,0));
   slice.forEach((n,j)=>{if(n)put(n-levels[i+j].par)});
  }
  path(s.history);path(d.history);
  if(s.extra){
   const ext=new TextEncoder().encode(JSON.stringify([s.extra,s.journey??null,!!s.away,s.proofs||{}]));
   check(bytes.length+ext.length<29990);bytes.push(1,...ext);
  }
  const crc=checksum(bytes);
  for(let k=0;k<4;k++)bytes.push((crc>>>(k*8))&255);
  return prefix+btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 }
 function unpack(code){
  code=code.replace(/\s/g,'');
  check(code.length<=maxCode&&/^RK2-[A-Za-z0-9_-]+$/.test(code));
  const raw=atob(code.slice(prefix.length).replace(/-/g,'+').replace(/_/g,'/'));
  const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)),end=bytes.length-4;
  check(end>0&&checksum(bytes.subarray(0,end))===new DataView(bytes.buffer).getUint32(end,true));
  let cursor=0;
  function byte(){check(cursor<end);return bytes[cursor++]}
  function get(){
   let n=0,factor=1;
   while(true){
    const b=byte();n+=(b%128)*factor;
    check(Number.isSafeInteger(n));
    if(b<128)return n;
    factor*=128;check(Number.isSafeInteger(factor));
   }
  }
  function path(){
   const n=get();check(n<=65535);
   let h='';
   for(let i=0;i<n;i+=5){
    const k=Math.min(n-i,5),v=byte();
    check(v<3**k);h+=v.toString(3).padStart(k,'0');
   }
   return h;
  }
  const index=byte(),bits=byte(),items=byte(),day=get();
  check(validIndex(index)&&items<128&&day>0&&day<=today());
  const m={built:[bits&3,(bits>>2)&3,(bits>>4)&3],extras:items&31,sky:items>>5,
   dailyCount:get(),last:get(),streak:get(),longest:get()};
  check(!m.sky||(m.extras&(1<<(m.sky-1))));
  check(m.last<=day&&m.dailyCount<=m.last&&m.streak<=m.longest&&m.longest<=m.dailyCount);
  check(m.dailyCount?m.streak>0:m.last===0);
  const h=get(),d={day,hints:get(),best:get()||null};
  const records=levels.map(()=>null);
  for(let i=0;i<levels.length;i+=8){
   const mask=byte();
   for(let j=0;j<8;j++)if(mask&(1<<j)){
    check(validIndex(i+j));
    const n=get()+levels[i+j].par;check(Number.isSafeInteger(n));records[i+j]=n;
   }
  }

  const route=path();d.history=path();
  const s={level:index,sound:!!(bits&64),history:route,hints:h,best:records,meta:m,daySave:d,playingDay:bits&128?day:null};
  if(cursor<end){
   check(byte()===1);
   const [ext,run,away,proof]=JSON.parse(new TextDecoder().decode(bytes.slice(cursor,end)));
   check(typeof ext==='object'&&ext&&typeof away==='boolean');
   check(!Array.isArray(ext)&&proof&&typeof proof==='object'&&!Array.isArray(proof));
   check(Object.entries(proof).every(([key,path])=>/^(?:[1-9]|[12]\d|3[0-6])$/.test(key)&&typeof path==='string'&&/^[012]*$/.test(path)));
   check(run===null||(['night','archive','weekly'].includes(run?.mode)&&Number.isSafeInteger(run.n)&&run.n>0&&
    Number.isSafeInteger(run.day)&&run.day>=0&&run.day<=day&&typeof run.history==='string'&&/^[012]*$/.test(run.history)));
   Object.assign(s,{extra:ext,journey:run,away,proofs:proof});
  }
  check(records.filter(Boolean).length+m.dailyCount+int(s.extra?.bonus)>=spent(m));
  check(pack(s)===code);
  const validRun=(l,h,b)=>{
   const r=replay(l,h);check(r.valid&&!r.failed&&(r.state!==l.goal||(b&&b<=h.length)));
  };
  const l=levels[index];
  validRun(l.fragile&&s.extra?.rescues?.includes(index+1)?{...l,fragile:{...l.fragile,limit:l.fragile.limit+3}}:l,route,records[index]);
  const task=daily(day);
  check(!d.best||(m.last===day&&d.best>=task.par));
  validRun(task,d.history,d.best);
  return s;
 }
 function apply(s){
  // Only restore the daily board on its original UTC day. Keep all earned rewards.
  if(s.daySave.day!==today())s={...s,daySave:blankDay(),playingDay:null};
  try{
   localStorage.setItem(storeKey,JSON.stringify(s));
  }catch{return false}
  best.splice(0,best.length,...s.best);
  Object.assign(meta,s.meta);
  x=Kit.local(s.extra,meta,today(),week());journey=s.journey||null;proofs=s.proofs||{};Kit.grantSets(meta,x);decorate();
  story={history:s.history,hints:s.hints};daySave=s.daySave;
  sound=s.sound;soundIcon();
  if(!sound&&audio){const old=audio;audio=null;old.close().catch(()=>{})}
  begin(s.level,true,s.playingDay,s.away&&canStart(journey)?journey:null);
  return true;
 }
 function info(s){
  const m=s.meta,count=s.best.filter(Boolean).length,x=Kit.local(s.extra,m,today(),week());
  return [s.level+1,count,s.best.reduce((sum,n,i)=>sum+(n?grade(n,levels[i].par):0),0),
   count+m.dailyCount+int(s.extra?.bonus)-spent(m),m.last>=today()-1?m.streak:0,m.longest,
   m.built.reduce((n,x)=>n+x,0)+m.extras.toString(2).split('1').length-1,x.hints,x.freezes,x.weeklyWins.length,x.night];
 }
 const message=(node,text,bad=false)=>{node.textContent=text;node.classList.toggle('bk-error',bad)};
 const feedback='<div class="bk-feedback" role="status" aria-live="polite"></div>';
 const title=text=>'<h2 id="modalTitle" class="padded">'+text+'</h2>';
 const storageError='Браузер заблокировал сохранение. Проверь доступ к памяти и свободное место. Прогресс не изменён.';
 function confirmImport(next){
  const before=snapshot(),a=info(before),b=info(next);
  const labels=['Уровень','Пройдено','Звёзды','Ключи','Серия дней','Рекорд серии','Улучшения','Подсказки','Заморозки','Рейсы недели','Ночные смены'];
  const rows=labels.map((name,i)=>'<tr><th scope="row">'+name+'</th><td>'+a[i]+'</td><td>'+b[i]+'</td></tr>').join('');
  const oldDay=next.daySave.day!==today()?' Сегодняшний рейс начнётся сначала.':'';
  modal('settings','<div class="sheet bk-sheet">'+title('Импорт')+
   '<p>Код заменит сохранение в этом браузере.'+oldDay+'</p>'+
   '<table class="bk-compare"><thead><tr><th></th><th scope="col">Сейчас</th><th scope="col">Из кода</th></tr></thead><tbody>'+rows+'</tbody></table>'+
   '<div class="buttons"><button data-main class="control" id="bkCancel">Отмена</button><button class="control teal" id="bkConfirm">Заменить</button></div>'+feedback+'</div>');
  el('bkCancel').onclick=()=>settings(true);
  el('bkConfirm').onclick=()=>{
   if(!apply(next)){message(q('.bk-feedback',dialog),storageError,true);return}
   modal('settings','<div class="sheet bk-sheet">'+art('K')+title('Прогресс восстановлен')+
    '<p>Сохранение уже в игре. Ты можешь вернуть прежний прогресс, пока это окно открыто.</p>'+
    '<div class="buttons"><button data-do="close" class="control gold" data-main>Играть</button></div>'+
    '<button class="link" id="bkRevert">Отменить замену</button>'+feedback+'</div>');
   el('bkRevert').onclick=()=>{
    if(!apply(before))message(q('.bk-feedback',dialog),'Не удалось вернуть прежний прогресс. Проверь свободное место и попробуй снова.',true);
   };
  };
 }
 function settings(importing=false){
  const switcher='<div class="bk-switches"><button data-do="settings">‹ Настройки</button></div>';
  const summary='<div class="bk-summary"><span>Пройдено '+done()+' из '+levels.length+'</span><span>'+art('S')+totalStars()+'</span><span>'+art('K')+keys()+'</span></div>';
  modal('settings','<div class="sheet bk-sheet">'+title('Перенос прогресса')+switcher+
   '<div class="bk-main">'+summary+'<div class="bk-tabs" role="group" aria-label="Перенос прогресса">'+
   '<button data-main id="bkExport" aria-pressed="true">Экспорт</button>'+
   '<button id="bkImport" aria-pressed="false">Импорт</button></div>'+
   '<div id="bkPanel"></div></div></div>');
  let draft='';
  function panel(isImport){
   if(el('bkVerify'))draft=el('bkCode').value;
   el('bkExport').setAttribute('aria-pressed',String(!isImport));
   el('bkImport').setAttribute('aria-pressed',String(isImport));
   const hint=isImport?'Вставь код с другого устройства. Сначала сравни оба сохранения.':'Код сохранит уровни, рейсы, крышу и награды. Обновляй копию после игры.';
   el('bkPanel').innerHTML='<label for="bkCode">'+hint+'</label>'+
    '<textarea id="bkCode" rows="2" dir="ltr" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" aria-label="Код сохранения" '+
    (isImport?'placeholder="RK2-…"':'readonly')+'></textarea>'+
    '<div class="buttons"><button class="control gold" '+(isImport?'id="bkVerify">Проверить код':'id="bkCopy">Скопировать код')+'</button></div>'+feedback;
   const field=el('bkCode'),notice=q('.bk-feedback',dialog);
   if(isImport){
    field.value=draft;
    field.oninput=()=>{message(notice,'');field.removeAttribute('aria-invalid')};
    el('bkVerify').onclick=()=>{
     let candidate;
     try{candidate=unpack(field.value)}catch{
      field.setAttribute('aria-invalid','true');
      message(notice,'Проверь код. Вставь его целиком, начиная с RK2-.',true);return;
     }
     let current;
     try{current=pack(snapshot())}catch{}
     if(current===pack(candidate)){message(notice,'Этот прогресс уже на устройстве.');return}
     confirmImport(candidate);
    };
   }else{
    try{field.value=pack(snapshot())}catch{
     message(notice,'Слишком много ходов. Закончи уровень и попробуй снова.',true);
     el('bkCopy').disabled=true;return;
    }
    if(innerHeight>=590)field.style.height=Math.min(110,Math.max(field.offsetHeight,field.scrollHeight+4))+'px';
    field.onclick=()=>field.select();
    el('bkCopy').onclick=async()=>{
     try{
      await navigator.clipboard.writeText(field.value);
      message(notice,'Код скопирован. Сохрани его в заметках.');
     }catch{
      if(!field.isConnected)return;
      field.focus();field.select();
      message(notice,'Код выделен. Выбери «Скопировать» в меню устройства.');
     }
    };
   }
  }
  el('bkExport').onclick=()=>panel(false);
  el('bkImport').onclick=()=>panel(true);
  panel(importing);
  if(importing)el('bkImport').focus({preventScroll:true});
 }
 backupPanel=()=>settings();
 el('settings').onclick=()=>{if(!busy&&!networkBusy&&!dialog.open)settingsHome()};
})();


platform.track('app_open',{source:platform.startParam?'link':'direct'});
window.addEventListener('rkplatformexpired',()=>toast('Обнови игру для подключения к Telegram.'));
const launch=platform.startParam||'';
begin(level,true,saved.playingDay===today()&&meta.last!==today()?today():null,saved.away&&canStart(journey)?journey:null);
if(!dialog.open){
 if(showFreeze())freezeNotice();
 else if(launch==='weekly')weekly();
 else if(launch==='archive')calendar();
 else if(launch==='collection')setPage();
 else if(launch==='routes')timetable();
 else if(/^daily_\d{8}$/.test(launch)){
  const date=launch.slice(6);
  const d=Date.UTC(+date.slice(0,4),+date.slice(4,6)-1,+date.slice(6))/DAY;
  if(d>=Kit.startDay&&d<today())openDate(d);else showDaily();
 }else if(meta.streak&&meta.last<today()-2){lostStreak(meta.streak,meta.last);save()}
}
if(platform.offline&&platform.kind==='telegram')toast('Игра запущена локально. Открой заново для подключения к Telegram.');
if(window.WebGL2RenderingContext&&location.protocol!=='file:'){
 import('./scene/diorama.js?v=24').catch(e=>{
  document.documentElement.classList.remove('plush-loading');
  console.warn('Запущена облегчённая сцена',e);
 });
}
el('brief').hidden=true;
requestAnimationFrame(()=>platform.gameReady());
setInterval(tickClock,1000);
document.addEventListener('visibilitychange',tickClock);

})();
