// Offline contract tests. SDKs, clicks, invoices, storage and fetch are all local fakes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';
const source=readFileSync(new URL('../platform.js',import.meta.url),'utf8');
const defaults=readFileSync(new URL('../platform-config.js',import.meta.url),'utf8');
const key='plush.roof.v1';
function fixture({url='https://example.test/rooftop-key/',config,storage={},reply,telegram,ya,ad,loader}={}){
 const document=new EventTarget(),window=new EventTarget(),calls=[],scripts=[],logs=[],vars={};
 document.documentElement={style:{setProperty(k,v){vars[k]=v}}};
 document.createElement=()=>({});
 document.head={appendChild(s){scripts.push(s.src);if(loader)loader(s,window);else s.onerror()}};
 window.CustomEvent=CustomEvent;window.crypto=webcrypto;window.location=new URL(url);
 window.navigator={clipboard:{writeText:async text=>logs.push(text)}};
 window.localStorage={getItem:k=>storage[k]??null,setItem:(k,v)=>{storage[k]=v}};
 window.fetch=async(address,options)=>{
  const route=address.split('/api/')[1];
  const request={address,route,options,body:JSON.parse(options.body)};
  calls.push(request);
  if(!reply)throw Error('unexpected network request');
  const result=await reply(route,request.body);
  return {json:async()=>result,ok:!result.error,status:result.status||200};
 };
 if(telegram)window.Telegram={WebApp:telegram};
 if(ya)window.YaGames=ya;
 if(ad)window.Adsgram=ad;
 const context={window,document,URL,URLSearchParams,AbortController,clearTimeout,
  setTimeout:(f,n)=>setTimeout(f,n<3000?1:n)};
 runInNewContext(defaults,context);
 if(config)window.RKPlatformConfig={...window.RKPlatformConfig,...config};
 runInNewContext(source,context);
 return {window,document,logs,calls,scripts,vars,p:window.platform};
}
{
 const {p,calls,scripts,logs,window}=fixture({url:'https://example.test/app/?startapp=daily_20251212#unsafe'});
 await p.ready;assert.equal(p.kind,'web');assert.equal(p.cloud,false);
 assert.equal(p.startParam,'daily_20251212');assert.equal(p.canPay,false);assert.equal(p.canNotify,false);
 assert.equal(await p.rewarded('gift'),false);assert.equal(await p.invoice('welcome'),'failed');
 assert.equal(await p.interstitial(10),false);assert.equal(await p.requestWriteAccess(),false);
 assert.equal(await p.save({x:45}),true);assert.equal((await p.load()).x,45);
 const link=p.dailyLink('20251212');assert.equal(link,'https://example.test/app/?startapp=daily_20251212');
 assert.equal(await p.share({text:'Пять ходов',url:link}),'copied');assert.equal(logs[0],'Пять ходов\n'+link);
 window.navigator.share=async()=>{throw new DOMException('cancel','AbortError')};
 assert.equal(await p.share({text:'Cancel',url:link}),'cancelled');assert.equal(logs.length,1);
 for(let n=0;n<150;n++)p.track('level_start',{n,username:'someone',token:'secret'});
 assert.equal(p.events.length,100);assert.equal(p.events.at(-1).props.level,149);
 assert.ok(!JSON.stringify(p.events).includes('secret'));assert.deepEqual(calls,[]);assert.deepEqual(scripts,[]);
}
{
 const {p,scripts,calls}=fixture({url:'https://example.test/#tgWebAppVersion=8.0'});
 await p.ready;assert.equal(p.kind,'telegram');assert.equal(p.cloud,false);
 assert.equal(p.canReward,false);assert.equal(p.canPay,false);
 assert.equal(scripts.length,1);assert.ok(scripts[0].startsWith('https://telegram.org/js/telegram-web-app.js'));
 assert.deepEqual(calls,[]);
}
{
 const {p,calls}=fixture({config:{api:'https://game.test/api'},reply:()=>({ok:true})});
 await p.ready;p.track('level_complete',{n:1,moves_used:3,target_moves:3,hints_used:1,undos_used:0,email:'private@example.test'});
 p.track('stars_payment_success',{amount:999});p.track('free_user_text',{});
 await p.flush();assert.equal(calls.length,1);
 const batch=calls[0].body;assert.equal(batch.events.length,1);
 assert.ok(batch.anonymousId);assert.equal(batch.events[0].props.hints_used,1);
 assert.ok(!JSON.stringify(batch).includes('@'));assert.ok(!calls[0].options.headers.Authorization);
}
{
 let rev=1,version=7,conflict=false,paid=false,claim=false,retry=0,expire=false;
 const seen=[],hooks={},state=()=>({rev,keys:4});
 const app={initData:'signed-fixture',initDataUnsafe:{start_param:'ref_friend',user:{is_premium:true}},
  isVersionAtLeast:()=>true,safeAreaInset:{top:13,bottom:7},contentSafeAreaInset:{top:26,right:2},
  viewportStableHeight:700,expand:()=>seen.push('expand'),disableVerticalSwipes:()=>seen.push('swipes'),
  ready:()=>seen.push('ready'),onEvent:(k,f)=>hooks[k]=f,requestWriteAccess:cb=>cb(true),
  HapticFeedback:{impactOccurred:k=>seen.push(k),notificationOccurred:k=>seen.push(k)},
  shareMessage:(id,cb)=>{seen.push(id);cb(true)},shareToStory:(_,params)=>seen.push(params.widget_link.url),
  openInvoice:(link,cb)=>{seen.push(link);cb('paid')}};
 const reply=(route,body)=>{
  if(expire)return {status:401,error:'invalid_auth'};
  switch(route){
   case 'auth':return {state:state(),save:{level:8},version};
   case 'load':return {state:{...state(),rev:++rev},save:{level:9},version,paid:paid&&body.order==='ORDER'};
   case 'save':if(conflict)return {error:'conflict',status:409};
    if(body.version!==version)throw Error('wrong version');
    return {state:state(),save:body.save,version:++version};
   case 'action':if(!retry++)throw Error('disconnect');
    return {state:{rev:++rev,keys:5},reward:{keys:1}};
   case 'invoice':return {link:'https://t.me/$test-123',order:'ORDER'};
   case 'share':return {id:'PREPARED',storyUrl:'https://game.test/story.jpg'};
   case 'events':return {ok:true};
   case 'reward/start':return {id:'AD_ID'};
   case 'reward/claim':return claim?{state:state(),reward:{hint:true}}:{error:'expired',status:409};
   case 'reward/cancel':return {ok:true};
   default:throw Error('unexpected endpoint '+route);
  }
 };
 let result={done:false,error:false};
 const ad={init:()=>({show:async()=>result})};
 const {p,vars,window,calls,scripts}=fixture({telegram:app,reply,ad,storage:{[key]:'{"level":4}'},
  config:{api:'https://game.test/api/',bot:'ExampleBot',app:'game',adsGram:{hint:'150',gift:'161'}}});
 await p.ready;
 assert.equal(p.kind,'telegram');assert.equal(p.cloud,true);assert.equal(p.startParam,'ref_friend');
 assert.deepEqual(seen,['expand','swipes','ready']);assert.equal(calls[0].body.migration.level,4);
 assert.equal(calls[0].options.headers.Authorization,'tma signed-fixture');
 assert.equal(vars['--tg-top'],'39px');assert.equal(vars['--tg-height'],'700px');
 app.safeAreaInset.top=24;hooks.safeAreaChanged();assert.equal(vars['--tg-top'],'50px');
 assert.equal((await p.load()).level,8);assert.equal((await p.load()).level,9);
 assert.equal(p.canNotify,true);assert.equal(await p.requestWriteAccess(),true);
 for(const name of ['light','medium','success','error'])p.haptic(name);
 assert.deepEqual(seen.slice(-4),['light','medium','success','error']);
 assert.equal(await p.interstitial(8),false);
 const saves=await Promise.all([p.save({a:1}),p.save({a:2})]);
 assert.deepEqual(saves,[true,true]);assert.equal(version,9);
 assert.equal((await p.action('win',{mode:'campaign',n:1,history:'012'})).keys,5);
 const actions=calls.filter(c=>c.route==='action');assert.equal(actions[0].body.id,actions[1].body.id);
 assert.equal(p.lastReward.keys,1);assert.equal(p.canRewardFor('rescue'),false);
 assert.equal(await p.rewarded('hint'),false);assert.equal(calls.at(-1).route,'reward/cancel');
 result={done:true,error:false};assert.equal(await p.rewarded('hint'),false);
 claim=true;assert.equal(await p.rewarded('hint'),true);assert.equal(p.lastReward.hint,true);
 assert.equal(p.canRewardFor('hint'),false);assert.equal(p.canRewardFor('gift'),true);
 assert.equal(p.canPay,true);assert.equal(await p.invoice('invalid'),'failed');
 assert.equal(await p.invoice('welcome'),'pending'); // a rev change alone is never a receipt
 paid=true;assert.equal(await p.invoice('welcome'),'paid');
 assert.equal(p.dailyLink(20000),'https://t.me/ExampleBot/game?startapp=daily_20241004');
 assert.equal(p.inviteLink('friend'),'https://t.me/ExampleBot/game?startapp=ref_friend');
 assert.equal(await p.share({day:'20241004',text:'Рейс'}),'shared');assert.equal(calls.at(-1).body.day,20000);
 assert.equal(await p.share({day:20000,story:true}),'story');assert.equal(seen.at(-1),p.dailyLink(20000));
 let notified=false;window.addEventListener('rkplatformconflict',()=>notified=true);
 conflict=true;assert.equal(await p.save({a:3}),false);assert.equal(notified,true);
 await p.flush();
 const batch=calls.find(c=>c.route==='events').body;
 assert.equal(batch.anonymousId,undefined);assert.ok(!JSON.stringify(batch).includes('signed-fixture'));
 assert.equal(batch.events.filter(e=>e.name==='ad_completed').length,1);
 assert.ok(!batch.events.some(e=>e.name==='stars_payment_success'));
 let expired=false;window.addEventListener('rkplatformexpired',()=>expired=true);expire=true;
 await assert.rejects(p.action('hint'),/invalid_auth/);assert.equal(expired,true);
 assert.deepEqual(scripts,[]);
}
{
 const telegram={initData:'signed-fixture',shareToStory(){},requestWriteAccess(){},openInvoice(){}};
 const {p,calls}=fixture({telegram,config:{api:'https://game.test/api',adsGram:{gift:'123'}},
  reply:()=>({version:0,save:null,state:{rev:0},features:{payments:false,story:false,reminders:false,ads:false}})});
 await p.ready;
 assert.equal(p.cloud,true);
 for(const option of ['canNotify','canStory','canPay','canReward'])assert.equal(p[option],false);
 assert.equal(await p.invoice('quiet'),'failed');assert.equal(await p.requestWriteAccess(),false);
 assert.equal(await p.rewarded('gift'),false);assert.equal(await p.share({story:true}),'failed');
 assert.equal(calls.length,1);
}
{
 let grant=false,fullscreen=0;
 const seen=[],hooks={};
 const player={isAuthorized:()=>true,getData:()=>({rooftop_key_v1:{history:'20'}}),setData:(save,flush)=>seen.push([save,flush])};
 const game={on:(k,f)=>hooks[k]=f,features:{GameplayAPI:{start:()=>seen.push('start'),stop:()=>seen.push('stop')},
  LoadingAPI:{ready:()=>seen.push('ready')}},getPlayer:async()=>player,
  adv:{showRewardedVideo:({callbacks:c})=>{if(grant)c.onRewarded();c.onClose(true)},
       showFullscreenAdv:({callbacks:c})=>{fullscreen++;c.onClose(true)}}};
 const {p,scripts,window}=fixture({config:{platform:'yandex'},loader:(s,w)=>{w.YaGames={init:async()=>game};s.onload()}});
 p.gameReady();p.gameplay(true);await p.ready;
 assert.deepEqual(scripts,['/sdk.js']);assert.equal(p.kind,'yandex');assert.equal(p.cloud,true);
 assert.deepEqual(seen,['ready','start']);assert.equal((await p.load()).history,'20');
 assert.equal(await p.save({history:'21'}),true);assert.equal(seen.at(-1)[0].rooftop_key_v1.history,'21');
 const pauses=[];window.addEventListener('rkplatformpause',e=>pauses.push(e.detail));
 hooks.game_api_pause();hooks.game_api_resume();assert.deepEqual(pauses,[true,false]);
 assert.equal(await p.rewarded('gift'),false);grant=true;assert.equal(await p.rewarded('gift'),true);
 assert.equal(await p.rewarded('gift'),false);
 assert.equal(await p.interstitial(5),false);assert.equal(await p.interstitial(6,true),false);
 assert.equal(await p.interstitial(6),true);assert.equal(await p.interstitial(8),false);
 assert.equal(fullscreen,1);assert.equal(p.canPay,false);
}
console.log('PASS PlatformAdapter · web, Telegram, Yandex, migration, analytics, opt-in, sharing, ads, invoice receipt');
