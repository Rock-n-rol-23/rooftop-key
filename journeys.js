// Identical inputs on the client and the bot must always give the same puzzle.
// No clock, DOM, stored player data or random source enters the generator.
(function (host) {
 'use strict';
 const themes=['Дождливый вечер','Полнолуние','Звездопад','Сиреневый туман',
  'Первый снег','Праздник фонарей','Золотые облака','Лунная радуга'];
 const WIDE=1, LOCK=2, TIMER=4;
 const weekModes=[0,TIMER,WIDE,LOCK,WIDE|TIMER,WIDE|LOCK|TIMER];
 const nightModes=[WIDE,TIMER,LOCK,WIDE|TIMER,0,WIDE|LOCK,LOCK|TIMER,WIDE|LOCK|TIMER];
 const mod=(v,n)=>((v%n)+n)%n;
 function monday(day){
  if(!Number.isSafeInteger(day))throw new RangeError('Invalid UTC day');
  // 1970-01-01 was a Thursday.
  return day-mod(day%7+3,7);
 }
 function theme(day){
  return themes[mod((monday(day)+3)/7,themes.length)];
 }
 function random(key){
  let s=2166136261;
  for(let i=0;i<key.length;i++)s=Math.imul(s^key.charCodeAt(i),16777619);
  return n=>{
   s=(s+0x9e3779b9)|0;
   let a=Math.imul(s^(s>>>16),0x21f0aaad);
   a=Math.imul(a^(a>>>15),0x735a2d97);
   return ((a^(a>>>15))>>>0)%n;
  };
 }
 function recipe(mode,depth,pick){
  const goods=Array.from('AAABBBCCC');
  for(let i=goods.length-1;i>0;i--){
   const j=pick(i+1);
   [goods[i],goods[j]]=[goods[j],goods[i]];
  }
  const goal='K'+goods.join('')+(mode&WIDE?'ABC'[pick(3)]:'');
  let path='',by=0,floor=1,limit=0;
  const add=options=>{
   const f=options[pick(options.length)];
   // Three identical pushes in a row tend to leave very short shortcuts.
   path+=path.endsWith(String(f)+f)?options[(options.indexOf(f)+1)%options.length]:f;
  };
  if(mode&(LOCK|TIMER)){
   by=pick(3);
   floor=by===1?2*pick(2):1;
   const other=3-by-floor;
   limit=Math.floor(depth/2)+pick(2);
   // In the forward witness the last visit to "by" closes its order.
   // This opens the adjacent shutter and delivers any fragile cargo on time.
   while(path.length<limit-1)add([by,other]);
   path+=String(by)+floor;
   while(path.length<depth)add([floor,other]);
  }else{
   while(path.length<depth)add([0,1,2]);
  }
  return {goal,path,by,floor,limit};
 }

 // Guaranteed legal witnesses at depths 5…12 for both cabin sizes. They
 // bound search time even for unlucky seeds. BFS still verifies each par.
 const reserves=['00210','002101','0021011','00210010','002101010','0021000101','02211001010','020221100101'];
 function reserve(mode,depth,pick){
  const rename=['ABC','ACB','BAC','BCA','CAB','CBA'][pick(6)];
  const goal=('KACBBACCAB'+(mode&WIDE?'A':'')).replace(/[ABC]/g,c=>rename['ABC'.indexOf(c)]);
  return {goal,path:reserves[depth-5],by:2,floor:1,limit:depth===12?5:3};
 }
 function generate(Puzzle,key,mode,depth,name){
  const pick=random(key);
  let searches=0;
  for(let i=0;i<=36;i++){
   const backup=i===36||searches>=12;
   const {goal,path,by,floor,limit}=(backup?reserve:recipe)(mode,depth,pick);
   let start=goal;
   for(let j=path.length-1;j>=0;j--)start=Puzzle.shift(start,Number(path[j]),true);
   if(start[0]==='K'||start[10]==='K'||[0,1,2].some(f=>Puzzle.row(start,f)===Puzzle.row(goal,f)))continue;
   const task={start,goal,name};
   if(mode&WIDE)task.double=true;
   if(mode&LOCK)task.lock=Object.freeze({floor,by});
   if(mode&TIMER)task.fragile=Object.freeze({floor:by,limit});
   const result=Puzzle.replay(task,path);
   if(!result.valid||result.failed||result.state!==goal)continue;
   searches++;
   // The inverse walk proves reachability, never optimality. Reject shortcuts
   // so that all players get the intended difficulty and three-star target.
   const solution=Puzzle.route(start,task);
   if(solution?.length!==depth)continue;
   task.par=solution.length;
   return Object.freeze(task);
  }
  throw new Error('Puzzle rules no longer match the journey generator');
 }
 const caches=new WeakMap();
 function get(Puzzle,key,mode,depth,name){
  let cache=caches.get(Puzzle);
  if(!cache)caches.set(Puzzle,cache=new Map());
  if(!cache.has(key)){
   const task=generate(Puzzle,key,mode,depth,name);
   if(cache.size>=12)cache.delete(cache.keys().next().value);
   cache.set(key,task);
  }
  return cache.get(key);
 }
 function night(Puzzle,n){
  if(!Number.isSafeInteger(n)||n<1)throw new RangeError('Invalid shift');
  const index=(n-1)%nightModes.length,mode=nightModes[index];
  // After three rotations give special deliveries one extra optimal move.
  // The plain single-cabin stop remains a breather between the harder ones.
  const depth=8+Math.floor(index/2)+(n>24&&mode?1:0);
  return get(Puzzle,'night/'+n,mode,depth,'Ночная смена · №'+n);
 }
 function weekly(Puzzle,week,n){
  if(monday(week)!==week||!Number.isSafeInteger(n)||n<1||n>weekModes.length)throw new RangeError('Invalid weekly stage');
  return get(Puzzle,'week/'+week+'/'+n,weekModes[n-1],4+n,theme(week)+' · '+n+'/'+weekModes.length);
 }
 host.Journeys=Object.freeze({night,weekly,monday,theme,count:weekModes.length});
})(typeof window==='undefined'?globalThis:window);
