import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createHmac} from 'node:crypto';
import {Game} from '../economy.js';
import {Stars} from '../payments.js';
import {DAY,dateNumber,authenticate,nonce} from '../core.js';
import {settings,buildServer} from '../app.js';
import {remind,share,webhook} from '../bot.js';
import {Puzzle} from '../rules.js';
import {metrics} from '../metrics.js';

const now=Date.UTC(2026,11,15,7);
const config={token:'test-token',hook:'test-hook',ads:'test-ad-key',analyticsKey:'test-analytics-salt',
 origins:['https://game.example'],botName:'RooftopTestBot',appName:'roof',support:'@example',
 payments:true,reminders:true,storyUrl:'https://game.example/night.jpg'};
function signed(uid=12,time=now){
 const headers={auth_date:Math.floor(time/1000),query_id:'unit_test',signature:'sample',
  user:JSON.stringify({id:uid,first_name:'Test'}),start_param:'daily_20261215'};
 const text=Object.keys(headers).sort().map(k=>k+'='+headers[k]).join('\n');
 const key=createHmac('sha256','WebAppData').update(config.token).digest();
 const hash=createHmac('sha256',key).update(text).digest('hex');
 return new URLSearchParams({...headers,hash}).toString();
}
function mock(t){
 let clock=now;
 const db=new Game({path:':memory:',analyticsKey:config.analyticsKey,clock:()=>clock});
 t.after(()=>db.close());
 const calls=[];
 const bot=async(method,data)=>{
  calls.push({method,data});
  return method==='createInvoiceLink'?'https://t.me/$test':method==='savePreparedInlineMessage'?{id:'card'}:true;
 };
 const stars=new Stars(db,bot);
 const state=()=>db.load(12).state;
 const add=ms=>clock+=ms;
 const login=()=>db.login({uid:12,start:''},{});
 return {db,calls,bot,stars,state,add,login};
}
test('HMAC protects Telegram ID, signed referral and expiry. Empty configuration fails closed',()=>{
 assert.throws(()=>settings({}),/Configure/);
 assert.deepEqual(authenticate(signed(),config.token,now),{uid:12,start:'daily_20261215'});
 for(const raw of [signed().replace('daily','ref'),signed(12,now-DAY),signed(12,now+60000),signed()+'&user={}',signed().replace('Test','Other')]){
  assert.throws(()=>authenticate(raw,config.token,now),/invalid_auth/);
 }
});
test('HTTP auth, cloud revision, CORS, backend-only ads and secret Telegram webhook on loopback',async t=>{
 const {db,bot}=mock(t);
 const {http}=buildServer(config,{db,bot});http.listen(0,'127.0.0.1');
 await once(http,'listening');
 t.after(()=>http.close());
 const base='http://127.0.0.1:'+http.address().port;
 const post=async(path,data,auth='tma '+signed(),headers={})=>{
  const response=await fetch(base+path,{method:'POST',headers:{'content-type':'application/json',Authorization:auth,Origin:config.origins[0],...headers},body:JSON.stringify(data)});
  return {status:response.status,...await response.json()};
 };
 assert.equal((await post('/api/load',{})).status,401);
 assert.equal((await post('/api/auth',{},'tma bad')).status,401);
 assert.equal((await post('/api/auth',{},'',{Origin:'https://forbidden.example'})).status,403);
 const auth=await post('/api/auth',{timezone:'Europe/Moscow'});
 assert.deepEqual(auth.features,{payments:true,reminders:true,ads:true,story:true});
 assert.equal(auth.state.hints,3);
 assert.equal((await post('/api/save',{version:0,save:{hints:999,keys:99}})).state.keys,0);
 assert.equal((await post('/api/save',{version:0,save:{}})).status,409);
 assert.equal((await post('/api/load',{})).state.hints,3);
 assert.equal((await post('/telegram/webhook',{message:{text:'/stop'}})).status,404);
 assert.equal((await post('/telegram/webhook',{},'',{'x-telegram-bot-api-secret-token':config.hook})).status,200);
 const {id}=await post('/api/reward/start',{placement:'gift'});
 const callback='/adsgram?user_id=12&placement=gift&token=';
 assert.equal((await fetch(base+callback+'bad')).status,404);
 assert.equal((await post('/api/reward/claim',{id})).pending,true);
 assert.equal((await fetch(base+callback+config.ads)).status,200);
 const first=await post('/api/reward/claim',{id}),second=await post('/api/reward/claim',{id});
 assert.ok(first.reward.keys||first.reward.hints);assert.deepEqual(first,second);
 assert.equal((await post('/api/events',{anonymousId:'anon-test',events:[{name:'app_open'}]},'')).status,200);
});
async function buy(ctx,sku,price){
 const {stars}=ctx;
 const {order}=await stars.invoice(12,sku);
 const payment={currency:'XTR',total_amount:price,invoice_payload:order,telegram_payment_charge_id:nonce()};
 const q={id:nonce(),from:{id:12},...payment};
 assert.equal(await stars.checkout({...q,total_amount:1}),false);
 assert.equal(await stars.checkout({...q,from:{id:44}}),false);
 assert.equal(await stars.checkout(q),true);
 assert.equal(await stars.checkout(q),true);
 assert.equal(stars.paid(12,order),false);
 return payment;
}
test('Stars amount, user binding, recurring and one-time settlements, idempotent webhook and refunds',async t=>{
 const ctx=mock(t),{state,stars,login,db,calls,bot}=ctx;
 login();
 await assert.rejects(stars.invoice(12,'welcome'),/welcome_locked/);
 db.action(12,{type:'win',mode:'campaign',n:5,history:'210202',id:nonce()});
 const welcome=await buy(ctx,'welcome',65);
 assert.equal(calls[0].data.currency,'XTR');
 assert.equal(calls[0].data.prices[0].amount,65);
 assert.equal(state().welcome,false);
 assert.throws(()=>stars.settle(12,{...welcome,currency:'USD'}),/mismatched/);
 assert.throws(()=>stars.settle(13,welcome),/mismatched/);
 const message={from:{id:12},successful_payment:welcome};
 await webhook(db,bot,stars,config,{message});
 await webhook(db,bot,stars,config,{message});
 assert.equal(stars.paid(12,welcome.invoice_payload),true);
 assert.equal(stars.paid(13,welcome.invoice_payload),false);
 assert.equal(state().welcome,true);assert.equal(state().hints,8);assert.equal(state().freezes,2);
 await assert.rejects(stars.invoice(12,'welcome'),/owned/);
 assert.throws(()=>stars.settle(12,{...welcome,telegram_payment_charge_id:nonce()}),/duplicate_invoice/);
 assert.equal(stars.refund(12,welcome),true);assert.equal(stars.refund(12,welcome),false);
 assert.equal(stars.paid(12,welcome.invoice_payload),false);
 assert.equal(state().welcome,false);assert.equal(state().hints,3);assert.equal(state().freezes,0);
 for(const [sku,amount] of [['rain',75],['charm',60],['dawn',95],['quiet',225],['freeze',25],['freeze3',60]]){
  const payment=await buy(ctx,sku,amount);
  assert.ok(stars.settle(12,payment));assert.equal(stars.settle(12,payment),false);
 }
 assert.equal(state().hints,6);assert.equal(state().freezes,4);assert.ok(state().rain&&state().quiet&&state().dawn&&state().charm);
 const club=await buy(ctx,'club',135);
 assert.equal(calls.filter(c=>c.method==='createInvoiceLink').at(-1).data.subscription_period,2592000);
 assert.throws(()=>stars.settle(12,club),/subscription/);
 const first={...club,is_recurring:true,is_first_recurring:true,subscription_expiration_date:(now+30*DAY)/1000};
 stars.settle(12,first);
 assert.equal(state().hints,11);assert.equal(state().freezes,6);assert.equal(state().clubUntil,now+30*DAY);
 ctx.add(DAY);assert.equal(state().hints,19);
 ctx.add(28*DAY);
 const second={...first,is_first_recurring:false,telegram_payment_charge_id:nonce(),subscription_expiration_date:(now+60*DAY)/1000};
 stars.settle(12,second);assert.equal(state().freezes,8);
 assert.equal(state().clubUntil,now+60*DAY);
 assert.equal(stars.refund(12,second),true);assert.equal(state().clubUntil,now+30*DAY);
 ctx.add(DAY);assert.ok(state().clubUntil<=db.now());
});
test('Telegram local time, two notification caps, unsubscribe and spoiler-free verified sharing',async t=>{
 const {db,login,bot,stars,add,calls,state}=mock(t);
 const run=()=>remind(db,bot,config,async()=>{});
 login();
 await run();assert.equal(calls.length,0);
 db.reminders(12,{hour:10,risk:true,timezone:'Europe/Moscow'});
 await run();await run();assert.equal(calls.length,1);
 const open=()=>{const day=dateNumber(db.now()),l=Puzzle.daily(day);
  const history=Puzzle.route(l.start,l,Puzzle.replay(l));
  db.action(12,{id:nonce(),type:'win',mode:'daily',day,history});
 };
 open();
 const card=await share(db,bot,config,12,dateNumber(now));
 assert.equal(card.id,'card');
 assert.equal(card.url,'https://t.me/RooftopTestBot/roof?startapp=daily_20261215');
 assert.match(card.text,/🟨/);assert.doesNotMatch(card.text,/пластин|круассан|растени/);
 add(DAY);open();add(DAY);open();add(DAY);
 calls.length=0;
 await run();add(14*3600000);await run();await run();
 assert.equal(calls.length,2);assert.equal(calls[1].data.reply_markup.inline_keyboard[1][0].callback_data,'stop_reminders');
 await webhook(db,bot,stars,config,{callback_query:{id:'ok',data:'stop_reminders',from:{id:12}}});
 assert.equal(state().reminders.hour,null);
 calls.length=0;add(10*3600000);await run();assert.equal(calls.length,0);
});
test('event allowlist, anonymous retention, privacy and exclusion of spoofed payouts',t=>{
 const {db,add}=mock(t);
 const track=()=>db.track(null,{anonymousId:'random-test',events:[
  {name:'app_open',props:{email:'private',platform:'web'}},{name:'stars_payment_success'},{name:'not_a_signal'}]});
 track();track();add(DAY);track();add(DAY);
 assert.deepEqual(metrics(db.db,db.now()).cohort.D1,{eligible:1,returned:1,percent:100});
 assert.equal(metrics(db.db,db.now()).cohort.D30.percent,null);
 const events=db.all('SELECT * FROM events');
 assert.equal(events.length,3);assert.doesNotMatch(JSON.stringify(events),/private|random-test/);
 add(121*DAY);db.cleanup();assert.equal(db.get('SELECT COUNT(*) n FROM events').n,0);
});


test('a reminder poll, unsubscribe and refund cannot trigger a daily allowance',async t=>{
 const ctx=mock(t),{db,login,bot,add,stars,state}=ctx;
 login();
 const payment=await buy(ctx,'quiet',225);
 stars.settle(12,payment);
 db.reminders(12,{hour:10,risk:false,timezone:'Europe/Moscow'});
 assert.equal(state().hints,6);
 add(DAY);
 await remind(db,bot,config,async()=>{});
 db.stop(12);
 stars.refund(12,payment);
 assert.equal(state().hints,6);
 assert.equal(state().quiet,false);
});
