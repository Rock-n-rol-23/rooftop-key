import { DatabaseSync } from 'node:sqlite';
import { DAY,tag,check,record,nonce,dateNumber,validZone } from './core.js';
import { Puzzle,Journeys } from './rules.js';

const schema='PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;'+
 'CREATE TABLE IF NOT EXISTS players(uid INTEGER PRIMARY KEY, created INTEGER NOT NULL, code TEXT NOT NULL UNIQUE, inviter INTEGER REFERENCES players(uid), referred INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL, save TEXT, version INTEGER NOT NULL DEFAULT 0);'+
 'CREATE TABLE IF NOT EXISTS actions(uid INTEGER REFERENCES players(uid), action_id TEXT, signature TEXT NOT NULL, reward TEXT NOT NULL, PRIMARY KEY(uid,action_id));'+
 'CREATE TABLE IF NOT EXISTS daily(uid INTEGER REFERENCES players(uid), day INTEGER, moves INTEGER NOT NULL, PRIMARY KEY(uid,day));'+
 'CREATE TABLE IF NOT EXISTS ads(id TEXT PRIMARY KEY, uid INTEGER REFERENCES players(uid), placement TEXT NOT NULL, params TEXT NOT NULL, created INTEGER NOT NULL, status TEXT NOT NULL, reward TEXT);'+
 'CREATE INDEX IF NOT EXISTS ad_player ON ads(uid,status,created);'+
 'CREATE TABLE IF NOT EXISTS orders(payload TEXT PRIMARY KEY, uid INTEGER REFERENCES players(uid), sku TEXT NOT NULL, price INTEGER NOT NULL, created INTEGER NOT NULL, reserved INTEGER, query TEXT);'+
 'CREATE INDEX IF NOT EXISTS order_owner ON orders(uid,sku);'+
 'CREATE TABLE IF NOT EXISTS charges(telegram_payment_charge_id TEXT PRIMARY KEY, payload TEXT NOT NULL REFERENCES orders(payload), created INTEGER NOT NULL, expires INTEGER NOT NULL, refunded INTEGER);'+
 'CREATE INDEX IF NOT EXISTS charge_order ON charges(payload);'+
 'CREATE TABLE IF NOT EXISTS alerts(uid INTEGER REFERENCES players(uid), kind TEXT, day INTEGER, local_date TEXT, created INTEGER NOT NULL, PRIMARY KEY(uid,kind,day), UNIQUE(uid,kind,local_date));'+
 'CREATE INDEX IF NOT EXISTS alert_time ON alerts(uid,created);'+
 'CREATE TABLE IF NOT EXISTS events(actor TEXT NOT NULL, name TEXT NOT NULL, created INTEGER NOT NULL, data TEXT NOT NULL);'+
 'CREATE INDEX IF NOT EXISTS event_time ON events(created);'+
 'CREATE INDEX IF NOT EXISTS event_actor ON events(actor,name,created);';
const events=new Set(('app_open level_start level_complete level_fail daily_complete daily_share streak_lost streak_frozen roof_purchase ad_offer_shown ad_completed stars_invoice_opened stars_payment_success').split(' '));
const fields=new Set(('level level_id level_number mode n day days moves_used target_moves hints_used undos_used reason item_id currency price placement product_id amount streak platform').split(' '));
function cleanData(props){
 const obj={};
 if(record(props))for(const [k,v] of Object.entries(props)){
  if(!fields.has(k))continue;
  if(Number.isSafeInteger(v)||(typeof v==='string'&&/^[\w.-]{1,52}$/.test(v)))obj[k]=v;
 }
 return JSON.stringify(obj);
}
function emptyState(zone){
 return {keys:0,hints:3,freezes:0,streak:0,last:0,longest:0,dailyCount:0,
  best:Puzzle.levels.map(()=>null),built:[0,0,0],extras:0,archive:[],dailyWins:[],
  rain:false,dawn:false,charm:false,quiet:false,welcome:false,clubUntil:0,guest:false,refCode:nonce(),
  week:0,weeklyWins:[],night:0,sets:0,collectedAt:0,giftAt:0,adHintAt:0,
  rescues:[],doubled:[],reminders:{hour:null,risk:false,timezone:validZone(zone)?zone:'UTC'},rev:0};
}
function snapshot(save){
 check(record(save),'save_object');
 const value=JSON.stringify(save);
 check(Buffer.byteLength(value)<=64*1024,'save_too_large',413);
 return value;
}
export class Store {
 constructor({path,analyticsKey,clock=Date.now}){
  this.db=new DatabaseSync(path);
  this.db.exec(schema);
  this.now=clock;
  this.analyticsKey=analyticsKey;
 }
 close(){this.db.close()}
 get(query,...args){return this.db.prepare(query).get(...args)}
 all(query,...args){return this.db.prepare(query).all(...args)}
 run(query,...args){return this.db.prepare(query).run(...args)}
 tx(fn){
  this.db.exec('BEGIN IMMEDIATE');
  try{
   const value=fn();
   if(value?.then)throw Error('async_transaction');
   this.db.exec('COMMIT');
   return value;
  }catch(e){this.db.exec('ROLLBACK');throw e}
 }
 actor(uid){return tag(this.analyticsKey,'tg:'+uid)}
 event(uid,name,props){
  this.run('INSERT INTO events(actor,name,created,data) VALUES (?,?,?,?)',this.actor(uid),name,this.now(),cleanData(props));
 }
 track(uid,{events:batch,anonymousId}){
  check(Array.isArray(batch)&&batch.length<=50,'events');
  if(!uid)check(typeof anonymousId==='string'&&/^[\w-]{8,80}$/.test(anonymousId),'anonymous_id');
  const actor=uid?this.actor(uid):tag(this.analyticsKey,'guest:'+anonymousId);
  return this.tx(()=>{
   for(const e of batch){
    if(!events.has(e?.name)||e.name==='stars_payment_success')continue;
    // Payments and Telegram server-side reward events are logged only at settlement.
    if(uid&&['ad_completed','stars_invoice_opened','streak_frozen','streak_lost'].includes(e.name))continue;
    this.run('INSERT INTO events(actor,name,created,data) VALUES(?,?,?,?)',actor,e.name,this.now(),cleanData(e.props));
   }
   return {ok:true};
  });
 }
 cleanup(){
  const now=this.now();
  return this.tx(()=>{
   this.run('DELETE FROM events WHERE created<?',now-120*DAY);
   this.run('DELETE FROM ads WHERE created<?',now-7*DAY);
   this.run('DELETE FROM alerts WHERE created<?',now-8*DAY);
  });
 }
 // Background jobs and other players' actions must not count as a visit.
 read(uid,visit=true){
  const row=this.get('SELECT state FROM players WHERE uid=?',uid);
  check(row,'sign_in_first',401);
  const s=JSON.parse(row.state);
  if(visit)this.rollover(uid,s);
  return s;
 }
 write(uid,s){
  s.rev++;
  this.run('UPDATE players SET state=? WHERE uid=?',JSON.stringify(s),uid);
  return s;
 }
 rollover(uid,s){
  const now=this.now(),today=dateNumber(now),week=Journeys.monday(today);
  let dirty=false;
  if(s.week!==week){s.week=week;s.weeklyWins=[];dirty=true}
  if(s.last<today-2&&s.streak){
   this.event(uid,'streak_lost',{streak:s.streak});
   s.streak=0;dirty=true;
  }
  // Grant the premium daily allowance once, on the first visit of that UTC day.
  for(const k of ['club','quiet']){
   if((k==='club'?s.clubUntil>now:s.quiet)&&s[k+'Day']!==today){
    s[k+'Day']=today;s.hints+=k==='club'?5:3;dirty=true;
   }
  }
  if(dirty)this.write(uid,s);
 }
 load(uid){
  const current=this.get('SELECT version,save FROM players WHERE uid=?',uid);
  const state=this.read(uid);
  return {version:current.version,save:JSON.parse(current.save),state};
 }
 login({uid,start},{timezone,migration}){
  return this.tx(()=>{
   if(!this.get('SELECT uid FROM players WHERE uid=?',uid)){
    const s=emptyState(timezone);
    if(record(migration))this.migrate(s,migration);
    const ref=start.match(/^ref_([\w-]{24})$/)?.[1];
    const inviter=ref&&this.get('SELECT uid FROM players WHERE code=?',ref)?.uid;
    this.run('INSERT INTO players(uid,created,code,inviter,state,save) VALUES(?,?,?,?,?,?)',
     uid,this.now(),s.refCode,inviter||null,JSON.stringify(s),record(migration)?snapshot(migration):null);
   }
   return this.load(uid);
  });
 }
 save(uid,{save,version}){
  const payload=snapshot(save);
  return this.tx(()=>{
   const current=this.load(uid);
   check(version===current.version,'stale_save',409);
   this.run('UPDATE players SET save=?,version=version+1 WHERE uid=?',payload,uid);
   return {...current,save,version:version+1};
  });
 }
 reminders(uid,{hour,risk,timezone}){
  check([null,10,19].includes(hour)&&typeof risk==='boolean'&&validZone(timezone),'reminders');
  return this.tx(()=>{
   const s=this.read(uid);
   s.reminders={hour,risk:hour!==null&&risk,timezone};
   return {state:this.write(uid,s)};
  });
 }
 stop(uid){
  return this.tx(()=>{
   if(!this.get('SELECT uid FROM players WHERE uid=?',uid))return;
   const s=this.read(uid,false);s.reminders.hour=null;s.reminders.risk=false;this.write(uid,s);
  });
 }
}
