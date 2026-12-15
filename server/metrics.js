import {DatabaseSync} from 'node:sqlite';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {dateNumber} from './core.js';

const ratio=(x,y,scale=100)=>y?Math.round(scale*x/y*100)/100:null;
// Aggregate on the host, never export a raw user identifier or a complete event log.
export function metrics(db,now=Date.now()){
 const today=dateNumber(now),yesterday=today-1;
 const sessions=db.prepare("SELECT actor,CAST(created/86400000 AS INTEGER) AS day FROM events WHERE name='app_open' GROUP BY actor,day").all();
 const users=new Map();
 for(const {actor,day} of sessions){
  if(!users.has(actor))users.set(actor,{first:day,days:new Set()});
  const p=users.get(actor);
  p.days.add(day);p.first=Math.min(p.first,day);
 }
 const cohort={};
 // 30 fully matured signup dates per horizon. An unobserved D30 is not a zero.
 for(const horizon of [1,7,30]){
  let eligible=0,returned=0;
  for(const {first,days} of users.values()){
   if(first>yesterday-horizon||first<=yesterday-horizon-30)continue;
   eligible++;if(days.has(first+horizon))returned++;
  }
  cohort['D'+horizon]={eligible,returned,percent:ratio(returned,eligible)};
 }
 const sum=(filter,...args)=>db.prepare('SELECT count(*) n FROM '+filter).get(...args).n;
 const visitors=sessions.filter(x=>x.day===yesterday).length;
 const eventCount=(name,unique=false)=>db.prepare('SELECT count('+(unique?'DISTINCT actor':'*')+') n FROM events WHERE name=? AND CAST(created/86400000 AS INTEGER)=?').get(name,yesterday).n;
 const daily=eventCount('daily_complete',true),shares=eventCount('daily_share',true),rewarded=eventCount('ad_completed');
 const payers=sum('players AS p WHERE CAST(p.created/86400000 AS INTEGER) BETWEEN ? AND ? AND EXISTS (SELECT 1 FROM charges AS c JOIN orders AS o USING(payload) WHERE o.uid=p.uid AND c.refunded IS NULL AND c.created>=p.created AND c.created<p.created+30*86400000)',today-60,today-31);
 const eligible=sum('players WHERE CAST(created/86400000 AS INTEGER) BETWEEN ? AND ?',today-60,today-31);
 const starters=sum('players WHERE CAST(created/86400000 AS INTEGER)=? AND json_extract(state,\'$.best[0]\') IS NOT NULL',yesterday);
 const installs=sum('players WHERE CAST(created/86400000 AS INTEGER)=?',yesterday);
 return {day:new Date(yesterday*86400000).toISOString().slice(0,10),cohort,
  yesterday:{visitors,rewarded,viewsPerDAU:ratio(rewarded,visitors,1),daily,shares,sharePercent:ratio(shares,daily)},
  telegram:{paidWithin30Days:{eligible,payers,percent:ratio(payers,eligible)},firstLevel:{installs,starters,percent:ratio(starters,installs)}}};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const db=new DatabaseSync(process.env.DATABASE_PATH,{readOnly:true});
 try{console.log(JSON.stringify(metrics(db),null,2))}finally{db.close()}
}
