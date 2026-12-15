// Pure progression checks. Use the same scoring rules as the game, without its DOM or SDKs.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=name=>readFileSync(new URL('../'+name+'.js',import.meta.url),'utf8');
const game=source('game'),end=game.indexOf('})(typeof window');
assert.ok(end>0);
const day=date=>Date.parse(date+'T00:00:00Z')/86400000;
const week=day('2026-12-28'),today=day('2027-01-01'),now=today*86400000+12345;
const env={Date:class extends Date{static now(){return now}}};
runInNewContext(game.slice(0,game.indexOf('\n',end)),env);
runInNewContext(source('extra'),env);
const {RoofKit:kit}=env;
const progress=()=>({last:0,dailyCount:0,streak:0,longest:0});
const load=(old,meta=progress())=>kit.local(old,meta,today,week);

// The calendar and share links use UTC, even across New Year and leap days.
assert.equal(kit.startDay,day('2026-12-12'));
assert.equal(kit.stamp(today-1),'20261231');
assert.equal(kit.stamp(today),'20270101');
assert.equal(kit.stamp(day('2028-03-01')-1),'20280229');
assert.equal(kit.when(today),'1 января');
for(const [ms,text] of [[-1,'0 с'],[1,'1 с'],[59000,'59 с'],[60000,'1 мин'],[61000,'2 мин'],[3600000,'1 ч'],[86400000,'24 ч']]){
 assert.equal(kit.timeLeft(ms),text);
}

// Legacy saves have no list of wins. Reconstruct only the known streak, once.
{
 const meta={last:today-2,dailyCount:18,streak:3,longest:7};
 const x=load(undefined,meta);
 assert.deepEqual([...x.dailyWins],[today-4,today-3,today-2]);
 assert.equal(x.hints,3);
 assert.equal(x.freezes,1);
 assert.ok(kit.rescue(meta,x,today));
 x.hints=0;
 const restored=load(x,meta);
 assert.equal(restored.freezes,0);
 assert.equal(restored.hints,0);
 assert.deepEqual([...restored.dailyWins],[today-4,today-3,today-2]);
}
{
 const x=load({week,weeklyWins:[6,7,1,1,0],dailyWins:[today,today+1,today,today-2],
  archive:[today-1,-1,'1',today-1],rescues:[0,1,2.5,36,37],doubled:['daily_42','campaign_5','weekly_4','x'],
  hints:-1,freezes:1.5,bonus:Infinity,sets:42,collectedAt:now+1,adHintAt:now-123,giftAt:-5,
  clubUntil:now+1000,keys:1000,rain:true});
 assert.deepEqual([...x.weeklyWins],[1,6]);
 assert.deepEqual([...x.dailyWins],[today-2,today]);
 assert.deepEqual([...x.archive],[today-1]);
 assert.deepEqual([...x.rescues],[1,36]);
 assert.deepEqual([...x.doubled],['daily_42','campaign_5']);
 assert.deepEqual([x.hints,x.freezes,x.bonus,x.sets,x.collectedAt,x.adHintAt,x.giftAt],[0,0,0,7,now,now-123,0]);
 assert.ok(!x.clubUntil&&!x.keys&&!x.rain);
}

// Replaying a day or setting the device clock back must never pay twice.
{
 const m=progress(),x=load();
 for(let i=1;i<=7;i++){
  const d=today-9+i;
  assert.equal(kit.dailyWin(m,x,d),true);
  assert.equal(kit.dailyWin(m,x,d),false);
  assert.equal(kit.dailyWin(m,x,d-1),false);
  assert.deepEqual([m.streak,m.dailyCount,m.longest,x.dailyWins.length,x.freezes],[i,i,i,i,Number(i===7)]);
 }
 assert.equal(kit.active(m,today-1),7);
 assert.equal(kit.active(m,today),0);
 assert.equal(kit.frozen(m,x,today),true);
 assert.equal(kit.rescue(m,{...x,freezes:0},today),false);
 assert.equal(kit.rescue(m,{...x,declined:today},today),false);
 assert.equal(kit.rescue(m,x,today+1),false);
 assert.equal(kit.rescue(m,x,today),true);
 assert.equal(kit.rescue(m,x,today),false);
 assert.equal(x.freezes,0);
 assert.deepEqual(m,{last:today-1,streak:7,longest:7,dailyCount:7});
 assert.ok(!x.dailyWins.includes(today-1));
 assert.ok(kit.dailyWin(m,x,today));
 assert.deepEqual(m,{last:today,streak:8,longest:8,dailyCount:8});
 assert.ok(kit.dailyWin(m,x,today+3));
 assert.deepEqual(m,{last:today+3,streak:1,longest:8,dailyCount:9});
}

// Weekly wins reset at the Monday boundary. Night shifts and the balance persist.
{
 const x=load();
 const win=(mode,n,d=week)=>kit.sideWin({mode,n,day:d},x);
 assert.equal(win('weekly',1,week-7),false);
 assert.equal(win('night',2),false);
 for(const n of [2,1,6,5,4,3]){
  assert.equal(win('weekly',n),true);
  assert.equal(win('weekly',n),false);
 }
 for(const n of [1,2]){
  assert.equal(win('night',n),true);
  assert.equal(win('night',n),false);
 }
 assert.equal(win('archive',1,today-2),false);
 assert.equal(win('archive',1,today-2),false);
 assert.deepEqual([...x.dailyWins],[today-2]);
 assert.deepEqual([...load(x).weeklyWins],[1,2,3,4,5,6]);
 const next=kit.local(x,progress(),week+7,week+7);
 assert.deepEqual([next.weeklyWins.length,next.night,next.bonus],[0,2,8]);
 assert.ok(kit.sideWin({mode:'weekly',n:1,day:week+7},next));
 assert.equal(next.bonus,9);
}

// Exercise every roof configuration, including partial sets and all sky variants.
let roofs=0;
for(let bed=0;bed<=3;bed++)for(let scope=0;scope<=3;scope++)for(let lights=0;lights<=3;lights++)for(let extras=0;extras<32;extras++){
 const m={built:[bed,scope,lights],extras},x=load();
 const expected=[bed===3&&lights>0,scope===3&&(extras&7)!==0,lights===3&&(extras&24)===24];
 const rows=kit.collections(m);
 assert.deepEqual(Array.from(rows,r=>r.checks.every(Boolean)),expected);
 assert.ok(rows.every(r=>r.checks.length===3&&r.parts.length===3));
 const count=expected.filter(Boolean).length;
 assert.equal(kit.grantSets(m,x),count);
 assert.equal(x.sets,expected.reduce((mask,won,i)=>mask|(Number(won)<<i),0));
 assert.equal(kit.grantSets(m,x),0);
 assert.equal(kit.grantSets(m,load(x)),0);
 assert.equal(x.hints,3+count);
 const restored=load(x);
 assert.equal(kit.grantSets({built:[3,3,3],extras:31},restored),3-count);
 assert.deepEqual([restored.hints,restored.sets],[6,7]);
 roofs++;
}

// Whitelist the complete shared output. No moves, starting layout, or hidden fields.
for(const [used,stars] of [[7,3],[8,2],[10,2],[11,1]]){
 const card=kit.result(today,used,7,12);
 const title='Рейс №20270101 · 1 января',score=used+' / 7 '+'★'.repeat(stars);
 const icons=['🟨🟨🟨',stars>=2?'🟩🟩🟩':'🟩🟩⬜',stars===3?'🟦🟦🟦':'🟦🟦⬜'];
 const text=['Ключ от крыши · '+title,score+' · Серия 12 дн.',...icons,'Сколько ходов понадобится тебе?'].join('\n');
 assert.deepEqual(structuredClone(card),{title,score,icons,text});
}
console.log('PASS UTC calendar, migration, streak rescue, replay rewards, '+roofs+' roof states and spoiler-free share cards');
