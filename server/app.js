import {createServer} from 'node:http';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Game} from './economy.js';
import {Stars} from './payments.js';
import {share,webhook,remind} from './bot.js';
import {record,Rejection,check,secretMatch,authenticate,telegramClient,integer} from './core.js';

export function settings(env){
 const conf={
  token:env.BOT_TOKEN||'',hook:env.WEBHOOK_SECRET||'',ads:env.ADSGRAM_SECRET||'',
  botName:env.BOT_USERNAME||'',appName:env.APP_NAME||'',analyticsKey:env.ANALYTICS_KEY||'',
  support:env.SUPPORT_CONTACT||'',termsUrl:env.TERMS_URL||'',storyUrl:env.STORY_URL||'',
  path:env.DATABASE_PATH||'',host:env.HOST||'127.0.0.1',port:Number(env.PORT||8787),
  origins:(env.GAME_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean),
  payments:env.ENABLE_STARS==='1',reminders:env.ENABLE_REMINDERS==='1',maxAge:Number(env.AUTH_MAX_AGE||3600)
 };
 const value=(ok,key)=>{if(!ok)throw Error('Configure '+key)};
 value(conf.token&&/^[\w]{5,32}$/.test(conf.botName)&&/^\w{0,64}$/.test(conf.appName),'BOT_TOKEN, BOT_USERNAME, APP_NAME');
 value(/^[\w-]{32,256}$/.test(conf.hook)&&conf.analyticsKey.length>=32&&conf.hook!==conf.analyticsKey,'WEBHOOK_SECRET, ANALYTICS_KEY');
 value(!conf.ads||(/^[\w-]{32,128}$/.test(conf.ads)&&![conf.hook,conf.analyticsKey].includes(conf.ads)),'ADSGRAM_SECRET');
 value(conf.origins.length&&conf.origins.every(o=>/^https:\/\/[^/?#]+$/.test(o)&&new URL(o).origin===o),'GAME_ORIGINS');
 value(conf.path&&conf.path!==':memory:'&&conf.path.startsWith('/'),'DATABASE_PATH');
 value(integer(conf.maxAge,60,86400)&&integer(conf.port,1,65535),'AUTH_MAX_AGE, PORT');
 value(!conf.storyUrl||conf.storyUrl.startsWith('https://'),'STORY_URL');
 value(!conf.payments||(conf.support&&conf.termsUrl.startsWith('https://')),'SUPPORT_CONTACT, TERMS_URL');
 return conf;
}
async function body(req){
 check(/^application\/json(?:;|$)/i.test(req.headers['content-type']||''),'json',415);
 const chunks=[];
 let size=0;
 for await(const chunk of req){
  size+=chunk.length;check(size<=96*1024,'body_too_large',413);
  chunks.push(chunk);
 }
 let data;
 try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{check(false,'invalid_json')}
 check(record(data),'invalid_json');
 return data;
}
function throttler(){
 const buckets=new Map();
 return (key,limit)=>{
  const minute=Math.floor(Date.now()/60000);
  if(buckets.size>20000){
   for(const [id,entry] of buckets)if(entry.minute!==minute)buckets.delete(id);
   check(buckets.size<=20000,'slow_down',429);
  }
  const entry=buckets.get(key);
  if(!entry||entry.minute!==minute)buckets.set(key,{n:1,minute});
  else check(++entry.n<=limit,'slow_down',429);
 };
}
function send(res,status,data){
 res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
 res.end(data?JSON.stringify(data):undefined);
}
export function buildServer(config,{db=new Game(config),bot=telegramClient(config.token)}={}){
 const stars=new Stars(db,bot);
 const rate=throttler();
 const http=createServer({requestTimeout:15000,headersTimeout:10000,maxHeaderSize:16384},async(req,res)=>{
  try{
   const {pathname,searchParams}=new URL(req.url,'http://localhost');
   const origin=req.headers.origin;
   if(pathname==='/health'&&req.method==='GET')return send(res,200,{ok:true});
   if(pathname==='/adsgram'&&req.method==='GET'){
    check(secretMatch(searchParams.get('token'),config.ads),'not_found',404);
    const uid=Number(searchParams.get('user_id')),placement=searchParams.get('placement');
    check(integer(uid,1)&&['gift','hint','rescue','double','archive'].includes(placement),'reward');
    db.confirm(uid,placement);
    return send(res,200,{ok:true});
   }
   if(pathname==='/telegram/webhook'&&req.method==='POST'){
    check(secretMatch(req.headers['x-telegram-bot-api-secret-token'],config.hook),'not_found',404);
    await webhook(db,bot,stars,config,await body(req));
    return send(res,200,{ok:true});
   }
   check(pathname.startsWith('/api/'),'not_found',404);
   if(origin){
    check(config.origins.includes(origin),'origin',403);
    res.setHeader('Vary','Origin');
    res.setHeader('Access-Control-Allow-Origin',origin);
    res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
   }
   if(req.method==='OPTIONS')return send(res,204);
   check(req.method==='POST','method',405);
   const key=pathname.slice(5),data=await body(req);
   const auth=req.headers.authorization||'';
   if(key==='events'&&!auth){
    rate('public:'+req.socket.remoteAddress,300);
    return send(res,200,db.track(null,data));
   }
   const raw=auth.startsWith('tma ')?auth.slice(4):key==='auth'?data.initData:'';
   const profile=authenticate(raw,config.token,db.now(),config.maxAge),uid=profile.uid;
   rate(uid,240);
   if(['share','invoice','reward/start','auth'].includes(key))rate(key+uid,20);
   let answer;
   switch(key){
    case 'auth':
     answer=db.login(profile,data);
     answer.features={payments:config.payments,reminders:config.reminders,story:!!config.storyUrl,ads:!!config.ads};
     break;
    case 'save':answer=db.save(uid,data);break;
    case 'load':
     answer=db.tx(()=>db.load(uid));
     if(data.order!=null)answer.paid=stars.paid(uid,data.order);
     break;
    case 'action':answer=db.action(uid,data);break;
    case 'events':answer=db.track(uid,data);break;
    case 'reminders':
     check(config.reminders||data.hour===null,'reminders_disabled',503);
     answer=db.reminders(uid,data);break;
    case 'invoice':
     check(config.payments,'stars_disabled',503);
     answer=await stars.invoice(uid,data.product_id);break;
    case 'share':answer=await share(db,bot,config,uid,data.day);break;
    case 'reward/start':
     check(config.ads,'ads_disabled',503);
     answer=db.offer(uid,data);break;
    case 'reward/claim':answer=db.claim(uid,data);break;
    case 'reward/cancel':answer=db.cancel(uid,data);break;
    default:check(false,'not_found',404);
   }
   send(res,200,answer);
  }catch(e){
   // Neither initData, query strings, Telegram error payloads nor token-bearing URLs enter logs.
   const known=e instanceof Rejection;
   const status=known?e.status:500;
   if(status>=500)console.error('Rooftop API',status,known?e.message:'internal');
   if(!res.headersSent)send(res,status,{error:known?e.message:'internal'});
  }
 });
 return {http,db,stars,remind:()=>remind(db,bot,config)};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 process.umask(0o077);
 const config=settings(process.env),app=buildServer(config);
 let busy=false;
 const tick=setInterval(async()=>{
  if(busy)return;
  busy=true;
  try{await app.remind()}catch{console.error('Reminder job interrupted')}finally{busy=false}
 },60000);
 const clean=setInterval(()=>app.db.cleanup(),3600000);
 app.db.cleanup();
 app.http.listen(config.port,config.host,()=>console.log('Rooftop API listening on port',config.port));
 const close=()=>{
  clearInterval(tick);clearInterval(clean);
  app.http.close(()=>{if(!busy)app.db.close()});
 };
 process.once('SIGINT',close);process.once('SIGTERM',close);
}
