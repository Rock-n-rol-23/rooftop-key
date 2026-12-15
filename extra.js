/* Side activities share a calendar, not a second campaign save.
   The browser never grants Telegram purchases or server-side entitlements. */
(function(host){
 'use strict';
 const dayMs=864e5;
 const natural=(v,cap=1e8)=>Number.isSafeInteger(v)&&v>=0?Math.min(cap,v):0;
 const cleanList=(a,n)=>Array.isArray(a)?[...new Set(a.filter(v=>Number.isSafeInteger(v)&&v>0&&v<=n))].sort((a,b)=>a-b):[];
 const stamp=d=>new Date(d*dayMs).toISOString().slice(0,10).replaceAll('-','');
 const when=d=>new Date(d*dayMs).toLocaleDateString('ru',{timeZone:'UTC',day:'numeric',month:'long'});
 const seconds=ms=>Math.ceil(Math.max(0,ms)/1000);
 const timeLeft=ms=>{const s=seconds(ms);return s>3599?Math.ceil(s/3600)+' ч':s>59?Math.ceil(s/60)+' мин':s+' с'};
 const startDay=Date.UTC(2026,11,12)/dayMs;
 function local(old,meta,today,week){
  const x=old||{},wins=cleanList(x.dailyWins,today);
  if(!old&&meta.last&&meta.streak){
   const a=Math.max(1,meta.last-Math.min(meta.streak,3660)+1);
   for(let i=a;i<=meta.last;i++)wins.push(i);
  }
  return {
   hints:x.hints==null?3:natural(x.hints),freezes:old?natural(x.freezes):Number(meta.longest>=7),
   bonus:natural(x.bonus),night:natural(x.night),week,
   weeklyWins:x.week===week?cleanList(x.weeklyWins,6):[],dailyWins:wins,archive:cleanList(x.archive,today),
   lastLost:natural(x.lastLost),declined:natural(x.declined),sets:natural(x.sets,7),
   rescues:cleanList(x.rescues,36),doubled:Array.isArray(x.doubled)?x.doubled.filter(s=>/^(daily|campaign)_\d+$/.test(s)):[],
   collectedAt:natural(x.collectedAt,Date.now()),adHintAt:natural(x.adHintAt,Date.now()),giftAt:natural(x.giftAt,Date.now())
  };
 }
 const collections=m=>[
  {name:'Уютный балкон',art:'P',checks:[m.built[0]>0,m.built[2]>0,m.built[0]===3],parts:['Лежанка','Гирлянда','Плед']},
  {name:'Обсерватория',art:'S',checks:[m.built[1]>0,m.built[1]===3,!!(m.extras&7)],parts:['Телескоп','Искатель','Новое небо']},
  {name:'Звёздные гости',art:'A',checks:[m.built[2]===3,!!(m.extras&8),!!(m.extras&16)],parts:['Дымок','Синица','Мотылёк']}
 ];
 function grantSets(m,x){
  let gained=0;
  collections(m).forEach(({checks},i)=>{
   if(!(x.sets&(1<<i))&&checks.every(Boolean)){x.sets|=1<<i;gained++;x.hints++}
  });
  return gained;
 }
 const frozen=(m,x,t)=>m.streak>0&&m.last===t-2&&x.declined!==t;
 const active=(m,t)=>m.last>=t-1?m.streak:0;
 function rescue(m,x,t){
  if(!frozen(m,x,t)||!x.freezes)return false;
  --x.freezes;m.last=t-1;return true;
 }
 function dailyWin(m,x,t){
  if(t<=m.last)return false;
  m.streak=active(m,t)+1;m.last=t;m.dailyCount++;
  m.longest=Math.max(m.longest,m.streak);
  if(!x.dailyWins.includes(t))x.dailyWins.push(t);
  if(m.streak%7===0)x.freezes++;
  return true;
 }
 function sideWin(r,x){
  if(r.mode==='night'&&r.n===x.night+1)x.night++;
  else if(r.mode==='weekly'&&r.day===x.week&&!x.weeklyWins.includes(r.n))x.weeklyWins.push(r.n);
  else if(r.mode==='archive'){if(!x.dailyWins.includes(r.day))x.dailyWins.push(r.day);return false}
  else return false;
  ++x.bonus;return true;
 }
 function result(day,used,par,streak){
  // Only score and par affect the grid. No row IDs or item sequence.
  const stars=host.Puzzle.grade(used,par),icons=['🟨','🟩','🟦'].map((c,i)=>Array.from({length:3},(_,j)=>i<stars||j<2?c:'⬜').join(''));
  const title='Рейс №'+stamp(day)+' · '+when(day);
  const score=used+' / '+par+' '+'★'.repeat(stars);
  const text=['Ключ от крыши · '+title,score+' · Серия '+streak+' дн.',...icons,'Сколько ходов понадобится тебе?'].join('\n');
  return {title,score,icons,text};
 }
 function ambience(ctx){
  if(!ctx||ctx.__roofNight)return;
  ctx.__roofNight=true;
  // A band-limited air bed with a slow, nearly inaudible harmonic swell.
  const bus=ctx.createGain(),wave=ctx.createOscillator(),swell=ctx.createGain();
  wave.frequency.value=.087;swell.gain.value=.003;wave.connect(swell);swell.connect(bus.gain);
  bus.gain.setValueAtTime(0,ctx.currentTime);bus.gain.linearRampToValueAtTime(.012,ctx.currentTime+2.5);
  bus.connect(ctx.destination);wave.start();
  const buf=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate),data=buf.getChannelData(0);
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
  const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter();
  filter.type='lowpass';filter.frequency.value=970;
  src.loop=true;src.buffer=buf;src.connect(filter);filter.connect(bus);src.start();
  for(const hz of [146.83,220,293.66]){
   const osc=ctx.createOscillator(),gain=ctx.createGain();
   gain.gain.value=.08;osc.frequency.value=hz;osc.connect(gain);gain.connect(bus);osc.start();
  }
 }
 host.RoofKit={natural,local,stamp,when,startDay,timeLeft,collections,grantSets,frozen,active,rescue,dailyWin,sideWin,result,ambience};
})(globalThis);
