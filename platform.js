/* Platform services for Rooftop Key. The browser build loads no third-party script.
   The server verifies Telegram's signed launch data. Never trust initDataUnsafe
   for an account, referral credit, entitlements or a payment decision. */
(()=>{
 'use strict';
 const W=window, D=document;
 const LOCAL='plush.roof.v1', SDK_SAVE='rooftop_key_v1', VISITOR='plush.analytics.id';
 const prices=Object.freeze({welcome:65,quiet:225,freeze:25,freeze3:60,club:135,rain:75,dawn:95,charm:60});
 const placements=['hint','rescue','double','archive','gift'];
 const dayMS=86400000, wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const safe=fn=>{try{return fn()}catch{return undefined}};
 const read=key=>safe(()=>W.localStorage.getItem(key));
 const write=(key,value)=>safe(()=>{W.localStorage.setItem(key,value);return true})===true;
 const validObject=v=>v&&typeof v==='object'&&!Array.isArray(v);
 const emit=(name,detail)=>W.dispatchEvent(new W.CustomEvent(name,{detail}));
 const local=()=>{const data=safe(()=>JSON.parse(read(LOCAL)));return validObject(data)?data:null};
 const randomId=()=>W.crypto.randomUUID?.()||'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{
  const n=W.crypto.getRandomValues(new Uint8Array(1))[0]&15;
  return (c==='x'?n:8|(n&3)).toString(16);
 });
 const urlOf=v=>v&&safe(()=>new URL(v,W.location.href));
 const https=v=>{const u=urlOf(v);return u?.protocol==='https:'&&!u.username&&!u.password?u.href:''};
 const apiRoot=value=>{
  const u=urlOf(value);
  if(!u||u.username||u.password||u.search||u.hash)return '';
  if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname)))return '';
  return u.href.replace(/\/+$/,'');
 };
 const timeout=(p,ms=10000)=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(new Error('timeout')),ms);
  Promise.resolve(p).then(resolve,reject).finally(()=>clearTimeout(timer));
 });
 const callback=(invoke,ms=150000)=>timeout(new Promise(resolve=>invoke(resolve)),ms);
 const sdk=(src)=>timeout(new Promise((resolve,reject)=>{
  const s=D.createElement('script');
  s.async=true;s.src=src;s.referrerPolicy='no-referrer';
  s.onload=resolve;s.onerror=()=>reject(new Error('sdk_unavailable'));
  D.head.appendChild(s);
 }),8500);
 const hash=new URLSearchParams(W.location.hash.slice(1));
 const query=new URLSearchParams(W.location.search);
 function detect(config){
  if(['web','telegram','yandex'].includes(config.platform))return config.platform;
  if(W.Telegram?.WebApp?.initData||hash.has('tgWebAppData')||hash.has('tgWebAppVersion'))return 'telegram';
  if(W.YaGames?.init||/(^|\.)games\.(s3\.)?yandex\.net$/i.test(W.location.hostname))return 'yandex';
  return 'web';
 }
 function launchValue(s){return typeof s==='string'&&/^(weekly|archive|routes|collection|daily_\d{8}|ref_[a-zA-Z0-9_-]{1,80})$/.test(s)?s:''}
 function dayNumber(value){
  if(/^\d{8}$/.test(String(value))){
   const s=String(value), d=Date.UTC(+s.slice(0,4),+s.slice(4,6)-1,+s.slice(6,8));
   if(new Date(d).toISOString().slice(0,10).replace(/-/g,'')===s)return d/dayMS;
  }
  return Number.isInteger(value)&&value>=0&&value<1000000?value:Math.floor(Date.now()/dayMS);
 }
 function calendarDay(value){return new Date(dayNumber(value)*dayMS).toISOString().slice(0,10).replace(/-/g,'')}
 async function copy(text){
  try{await W.navigator.clipboard.writeText(text);return 'copied'}catch{}
  const el=D.createElement('textarea'),prior=D.activeElement;
  try{
   el.value=text;el.readOnly=true;el.style.cssText='position:fixed;inset:0;width:1px;height:1px;opacity:0';
   (D.querySelector('dialog[open]')||D.body).appendChild(el);
   el.select();el.setSelectionRange(0,text.length);
   if(D.execCommand('copy'))return 'copied';
  }catch{}finally{el.remove();safe(()=>prior.focus({preventScroll:true}))}
  return 'failed';
 }

 class WebFallbackDriver{
  constructor(owner){this.owner=owner;this.config=owner.config;this.cloud=false}
  async init(){}
  async load(){return local()}
  async save(save){return write(LOCAL,JSON.stringify(save))}
  haptic(){}
  canReward(){return false}
  async share({text,url}){
   if(W.navigator.share){
    try{await W.navigator.share({text,url});return 'shared'}
    catch(e){if(e.name==='AbortError')return 'cancelled'}
   }
   return copy([text,url].filter(Boolean).join('\n'));
  }
 }

 class TelegramDriver extends WebFallbackDriver{
  supports(version){return !this.app?.isVersionAtLeast||this.app.isVersionAtLeast(version)}
  async init(){
   if(!W.Telegram?.WebApp)await sdk('https://telegram.org/js/telegram-web-app.js?65');
   const app=this.app=W.Telegram?.WebApp;
   if(!app)return;
   this.owner.startParam=launchValue(app.initDataUnsafe?.start_param)||this.owner.startParam;
   if(app.isActive===false)this.owner.pause('telegram',true);
   const sync=()=>{
    const styles=D.documentElement.style;
    for(const edge of ['top','right','bottom','left']){
     const size=[app.safeAreaInset,app.contentSafeAreaInset]
      .reduce((n,data)=>n+Math.max(0,Number(data?.[edge])||0),0);
     styles.setProperty('--tg-'+edge,Math.ceil(size)+'px');
    }
    if(app.viewportStableHeight>0)styles.setProperty('--tg-height',Math.floor(app.viewportStableHeight)+'px');
    emit('rkinsets');
   };
   for(const key of ['viewportChanged','safeAreaChanged','contentSafeAreaChanged','fullscreenChanged']){
    safe(()=>app.onEvent(key,sync));
   }
   safe(()=>app.onEvent('deactivated',()=>this.owner.pause('telegram',true)));
   safe(()=>app.onEvent('activated',()=>this.owner.pause('telegram',false)));
   safe(()=>app.expand());
   if(this.supports('7.7'))safe(()=>app.disableVerticalSwipes());
   sync();safe(()=>app.ready());
   if(!app.initData||!this.owner.api)return;
   await this.authenticate();
  }
  async authenticate(){
   const r=await this.owner.rpc('auth',{migration:local(),timezone:this.owner.timezone});
   this.features=r.features||{};
   this.cloud=!!r.state;
   this.initial=r;
  }
  async load(){
   if(!this.cloud)return null;
   const r=this.initial||await this.owner.rpc('load',{});
   this.initial=null;
   return r.save||null;
  }
  async save(save){
   if(!this.cloud||this.conflict||this.owner.version==null)return false;
   this.initial=null;
   try{await this.owner.rpc('save',{save,version:this.owner.version});return true}
   catch(e){
    if(e.status===409){
     this.conflict=true;
     const remote=await this.owner.rpc('load',{});
     emit('rkplatformconflict',remote);
    }
    return false;
   }
  }
  haptic(kind){
   if(!this.supports('6.1'))return;
   const h=this.app?.HapticFeedback;
   if(kind==='light'||kind==='medium')safe(()=>h.impactOccurred(kind));
   if(kind==='success'||kind==='error')safe(()=>h.notificationOccurred(kind));
  }
  async writePermission(){
   if(!this.owner.canNotify)return false;
   if(this.app.initDataUnsafe?.user?.allows_write_to_pm)return true;
   if(!this.supports('6.9'))return false;
   return callback(done=>this.app.requestWriteAccess(done),60000).catch(()=>false);
  }
  block(p){
   const id=this.config.adsGram?.[p];
   return /^\d{1,20}$/.test(String(id))?String(id):'';
  }
  canReward(p){return !!(this.cloud&&this.features.ads!==false&&this.block(p))}
  async reward(placement,params){
   const blockId=this.block(placement);
   if(!W.Adsgram?.init)await sdk('https://sad.adsgram.ai/js/sad.min.js');
   const controller=W.Adsgram.init({blockId});
   const {id}=await this.owner.request('reward/start',{placement,params});
   if(!id)return false;
   let watched=false;
   try{
    const ad=await timeout(controller.show(),180000);
    watched=ad?.done===true&&!ad.error;
   }finally{
    if(!watched)await this.owner.request('reward/cancel',{id}).catch(()=>{});
   }
   if(!watched)return false;
   // A resolved ad promise alone never unlocks a paid benefit. Wait for
   // the independent server callback, which can arrive after the ad closes.
   const deadline=Date.now()+15000;
   do{
    const claim=await this.owner.request('reward/claim',{id});
    if(!claim.pending)return !!(claim.state&&claim.reward);
    await wait(1000);
   }while(Date.now()<deadline);
   await this.owner.request('reward/cancel',{id}).catch(()=>{});
   return false;
  }
  async invoice(product){
   const {link,order}=await this.owner.request('invoice',{product_id:product});
   const target=urlOf(link);
   if(!order||target?.protocol!=='https:'||target.host!=='t.me'||!/^\/(\$|invoice\/)[A-Za-z0-9_-]+$/.test(target.pathname))return 'failed';
   const response=callback(done=>this.app.openInvoice(link,done),300000);
   this.owner.track('stars_invoice_opened',{product_id:product,amount:prices[product]});
   const status=await response;
   if(status!=='paid'&&status!=='pending')return status==='cancelled'?'cancelled':'failed';
   // Only use updated entitlements from the signed account, never from the popup.
   for(const delay of [0,350,700,1400,2200]){
    if(delay)await wait(delay);
    const {state,paid}=await this.owner.request('load',{order}).catch(()=>({}));
    if(state&&paid===true)return 'paid';
   }
   return 'pending';
  }
  async share(opts){
   const {day,text,url,story}=opts;
   if(story&&!this.owner.canStory)return 'failed';
   if(this.cloud&&day!=null&&(this.owner.canStory&&story||this.supports('8.0')&&this.app.shareMessage)){
    const card=await this.owner.request('share',{day:dayNumber(day)}).catch(()=>null);
    if(story&&this.owner.canStory&&https(card?.storyUrl)){
     const href=https(card.url)||url;
     const body=Array.from(card.text||text).slice(0,Math.max(0,199-href.length)).join('');
     const params={text:body+'\n'+href};
     if(this.app.initDataUnsafe?.user?.is_premium)params.widget_link={url:href,name:'Играть'};
     try{this.app.shareToStory(https(card.storyUrl),params);return 'story'}catch{}
    }
    if(!story&&card?.id&&this.app.shareMessage&&this.supports('8.0')){
     try{return await callback(done=>this.app.shareMessage(card.id,done))?'shared':'cancelled'}catch{}
    }
   }
   if(story)return 'failed';
   if(this.app?.openTelegramLink){
    const share=new URL('https://t.me/share/url');
    share.searchParams.set('url',url);share.searchParams.set('text',text);
    try{this.app.openTelegramLink(share.href);return 'opened'}catch{}
   }
   return super.share(opts);
  }
 }

 class YandexDriver extends WebFallbackDriver{
  async init(){
   if(!W.YaGames?.init){
    let src='/sdk.js';
    if(this.config.yandexSdk){
     const external=urlOf(this.config.yandexSdk);
     const official=['sdk','games','s3','yandex','net'].join('.');
     if(external?.hostname!==official||external.protocol!=='https:'||external.pathname!=='/sdk.js')throw Error('invalid_sdk');
     src=external.href;
    }
    await sdk(src);
   }
   const ya=this.ya=await timeout(W.YaGames.init());
   ya.on?.('game_api_pause',()=>this.owner.pause('yandex',true));
   ya.on?.('game_api_resume',()=>this.owner.pause('yandex',false));
   this.owner.startParam=launchValue(ya.environment?.payload)||this.owner.startParam;
   await this.connect();
  }
  async connect(){
   // getPlayer also supports anonymous progress. Never launch a login dialog on load.
   clearTimeout(this.timer);this.timer=0;this.pending=null;
   this.cloud=false;this.player=await timeout(this.ya.getPlayer());
   const remote=await timeout(this.player.getData([SDK_SAVE]));
   this.initial=remote?.[SDK_SAVE]||null;
   this.cloud=true;
   if(!this.initial){
    const migrated=local();
    if(migrated){await this.save(migrated);this.initial=migrated}
   }
  }
  async authorize(){
   if(this.player?.isAuthorized?.())return true;
   await this.ya.auth.openAuthDialog();
   await this.connect();
   return !!this.player?.isAuthorized?.();
  }
  async load(){
   if(!this.cloud)return null;
   if(this.initial!==undefined){const first=this.initial;delete this.initial;return first}
   return (await timeout(this.player.getData([SDK_SAVE])))?.[SDK_SAVE]||null;
  }
  async save(save){
   if(!this.cloud)return false;
   delete this.initial;
   // Yandex limits player data writes to 100 per five minutes.
   // Coalesce bursts, writing the latest snapshot on the trailing edge.
   this.pending=save;
   if(this.timer)return true;
   const delay=(this.sent||0)+4000-Date.now();
   if(delay>0){
    this.timer=setTimeout(()=>{this.timer=0;this.commit().catch(()=>{})},delay);
    return true;
   }
   return this.commit();
  }
  async commit(){
   const current=this.pending;
   if(!current)return false;
   this.pending=null;this.sent=Date.now();
   await timeout(this.player.setData({[SDK_SAVE]:current},true));
   return true;
  }
  ready(){safe(()=>this.ya.features.LoadingAPI.ready())}
  gameplay(active){
   if(active===this.playing)return;
   this.playing=active;
   safe(()=>this.ya.features.GameplayAPI[active?'start':'stop']());
  }
  canReward(){return !!this.ya?.adv?.showRewardedVideo}
  show(rewarded){
   return callback(done=>{
    let earned=false;
    const callbacks={
     onRewarded:()=>{earned=true},
     onClose:shown=>done(rewarded?earned&&shown!==false:shown===true),
     onError:()=>done(false)
    };
    if(rewarded)this.ya.adv.showRewardedVideo({callbacks});
    else this.ya.adv.showFullscreenAdv({callbacks});
   },180000);
  }
  reward(){return this.show(true)}
 }

 // Keep only coarse, predefined game counters. Never log full URLs, messages,
 // signed data, handles, free text, referral codes or payment credentials.
 const tracked=new Set(['app_open','level_start','level_complete','level_fail','daily_complete','daily_share',
  'streak_lost','streak_frozen','roof_purchase','ad_offer_shown','ad_completed','stars_invoice_opened']);
 const dimensions=new Set(['platform','mode','level','level_id','level_number','n','day','days','continued','moves_used','target_moves','hints_used','undos_used',
  'streak','reason','item_id','currency','price','placement','product_id','amount','channel','stars','result','source','index','tier','method']);
 function eventData(props,kind){
  const out={platform:kind};
  for(const [key,value] of Object.entries(props||{})){
   if(key==='platform'||!dimensions.has(key))continue;
   if((Number.isSafeInteger(value)&&Math.abs(value)<100000000)||typeof value==='boolean'||
     (typeof value==='string'&&/^[A-Za-z][A-Za-z0-9_.:-]{0,40}$/.test(value)))out[key]=value;
  }
  if(out.n!=null&&out.level==null)out.level=out.n;
  if(out.days!=null&&out.streak==null)out.streak=out.days;
  return out;
 }
 class PlatformAdapter{
  constructor(config={}){
   this.config=config;this.kind=detect(config);this.api=apiRoot(config.api);
   this.startParam=launchValue(query.get('startapp')||query.get('tgWebAppStartParam')||hash.get('tgWebAppStartParam'));
   this.queue=Promise.resolve();this.state=null;this.version=null;this.lastReward=null;
   this.pauses=new Set();this.events=[];this.batch=[];
   const Driver={telegram:TelegramDriver,yandex:YandexDriver,web:WebFallbackDriver}[this.kind];
   this.driver=new Driver(this);
   this.ready=this.driver.init().catch(()=>{this.offline=true}).then(()=>{
    this.initialized=true;
    if(this.waitingReady)this.gameReady();
    if(this.wantsPlay)this.gameplay(true);
    this.flush();
    return this;
   });
   D.addEventListener('visibilitychange',()=>{
    this.pause('visibility',D.hidden);
    if(D.hidden)this.flush(true);
   });
   W.addEventListener('pagehide',()=>this.flush(true));
   W.addEventListener('online',()=>this.flush());
  }
  get timezone(){return safe(()=>Intl.DateTimeFormat().resolvedOptions().timeZone)||'UTC'}
  get cloud(){return !!this.driver.cloud}
  get canPay(){return this.kind==='telegram'&&this.cloud&&this.driver.features.payments!==false&&!!this.driver.app?.openInvoice&&this.driver.supports('6.1')}
  get canNotify(){
   const a=this.driver.app;
   return this.kind==='telegram'&&this.cloud&&this.driver.features.reminders!==false&&!!(a?.initDataUnsafe?.user?.allows_write_to_pm||
    (a?.requestWriteAccess&&this.driver.supports('6.9')));
  }
  get canStory(){return this.kind==='telegram'&&this.cloud&&this.driver.features.story!==false&&!!this.driver.app?.shareToStory&&this.driver.supports('7.8')}
  get canReward(){return placements.some(p=>this.canRewardFor(p))}
  canRewardFor(p){
   if(this.adBusy||!placements.includes(p)||!this.driver.canReward(p))return false;
   if(p==='hint'&&Date.now()-Math.max(this.lastHint||0,this.state?.adHintAt||0)<30000)return false;
   if(p==='gift'&&Date.now()-Math.max(this.lastGift||0,this.state?.giftAt||0)<dayMS)return false;
   return true;
  }
  get paused(){return this.pauses.size>0}
  pause(reason,on){
   const previous=this.paused;
   if(on)this.pauses.add(reason);else this.pauses.delete(reason);
   if(this.paused===previous)return;
   emit('rkplatformpause',this.paused);
   if(this.initialized)this.driver.gameplay?.(!!this.wantsPlay&&!this.paused);
  }
  gameReady(){
   this.waitingReady=true;
   if(!this.initialized||this.readySent)return;
   this.readySent=true;this.driver.ready?.();
  }
  gameplay(on){
   this.wantsPlay=!!on;
   if(this.initialized)this.driver.gameplay?.(this.wantsPlay&&!this.paused);
  }
  haptic(kind){this.driver.haptic(kind)}
  requestWriteAccess(){return this.driver.writePermission?.()||Promise.resolve(false)}
  async authorize(){
   await this.ready;
   if(this.kind==='telegram')return this.cloud;
   if(this.kind!=='yandex')return false;
   try{return await this.driver.authorize()}catch{return false}
  }
  async rpc(path,payload,keepalive=false){
   const auth=this.driver.app?.initData;
   if(!this.api||!/^([a-z]+\/)?[a-z]+$/.test(path)||(!auth&&path!=='events'))throw Error('unavailable');
   const headers={'Content-Type':'application/json'};
   if(auth)headers.Authorization='tma '+auth;
   const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),10000);
   try{
    const response=await W.fetch(this.api+'/'+path,{
     method:'POST',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
     headers,body:JSON.stringify(payload),signal:abort.signal,keepalive
    });
    const result=await response.json().catch(()=>null);
    if(!response.ok||!validObject(result)){
     if(response.status===401&&this.expired!==auth){
      this.expired=auth;emit('rkplatformexpired');
     }
     const e=new Error(result?.error||'backend_error');e.status=response.status;throw e;
    }
    if(result.state)this.state=result.state;
    if(Number.isInteger(result.version))this.version=result.version;
    if(path==='action'||path==='reward/claim')this.lastReward=result.reward||null;
    if(path==='load')this.driver.initial=null;
    return result;
   }finally{clearTimeout(timer)}
  }
  serial(fn){
   const call=this.queue.then(()=>this.ready).then(fn);
   this.queue=call.catch(()=>{});
   return call;
  }
  request(path,payload={}){
   const key=path.replace(/^\/(?:api\/)?/,'');
   return this.serial(()=>this.rpc(key,payload));
  }
  async action(type,params={}){
   const body={...params,type,id:randomId()};
   return this.serial(async()=>{
    if(!this.cloud||this.kind!=='telegram')throw Error('unavailable');
    try{return (await this.rpc('action',body)).state}
    catch(e){
     if(e.status&&e.status<500)throw e;
     await wait(350);
     return (await this.rpc('action',body)).state;
    }
   });
  }
  load(){return this.serial(()=>this.driver.load())}
  save(value){
   const snapshot=safe(()=>JSON.parse(JSON.stringify(value)));
   if(!validObject(snapshot))return Promise.resolve(false);
   return this.serial(()=>this.driver.save(snapshot)).catch(()=>false);
  }
  async rewarded(placement,params={}){
   if(this.paused||!this.canRewardFor(placement))return false;
   this.adBusy=true;this.lastReward=null;this.pause('ad',true);
   try{
    const granted=await this.driver.reward(placement,params);
    if(granted){
     if(placement==='hint')this.lastHint=Date.now();
     if(placement==='gift')this.lastGift=Date.now();
     this.track('ad_completed',{placement});
    }
    return !!granted;
   }catch{return false}
   finally{this.adBusy=false;this.pause('ad',false)}
  }
  async interstitial(level,noAds=false){
   if(this.kind!=='yandex'||!this.driver.ya?.adv?.showFullscreenAdv||noAds||this.state?.quiet||
      !Number.isInteger(level)||level<6||this.adBusy||this.paused)return false;
   const stamp=Math.max(Number(read('plush.adAt'))||0,this.lastBreak||0);
   if(Date.now()-stamp<180000)return false;
   this.lastBreak=Date.now();write('plush.adAt',String(this.lastBreak));
   this.adBusy=true;this.pause('ad',true);
   try{return await this.driver.show(false)}catch{return false}
   finally{this.adBusy=false;this.pause('ad',false)}
  }
  async invoice(product){
   if(!this.canPay||this.paused||this.paying||!Object.hasOwn(prices,product))return 'failed';
   this.paying=true;this.pause('invoice',true);
   try{return await this.driver.invoice(product)}catch{return 'failed'}
   finally{this.paying=false;this.pause('invoice',false)}
  }
  link(start){
   const {bot,app}=this.config;
   if(this.kind!=='yandex'&&/^[a-zA-Z0-9_]{5,32}$/.test(bot||'')&&(!app||/^[a-zA-Z0-9_]{1,64}$/.test(app))){
    return 'https://t.me/'+bot+(app?'/'+app:'')+'?startapp='+encodeURIComponent(start);
   }
   const ya=this.kind==='yandex'&&https(this.config.yandexGame);
   const u=new URL(ya||W.location.pathname,W.location.href);
   u.searchParams.set(ya?'payload':'startapp',start);
   return u.href;
  }
  dailyLink(day){return this.link('daily_'+calendarDay(day))}
  inviteLink(code){return this.link(launchValue('ref_'+code))}
  async share({text='',url='',day,story=false}={}){
   if(story&&!this.canStory)return 'failed';
   const href=https(url)||this.dailyLink(day);
   return this.driver.share({text:String(text).slice(0,2000),url:href,day,story}).catch(()=>'failed');
  }
  track(name,props={}){
   if(this.config.analytics===false||!tracked.has(name))return;
   const e={name,props:eventData(props,this.kind),at:Date.now()};
   this.events.push(e);
   if(this.events.length>100)this.events.shift();
   if(!this.api)return;
   this.batch.push(e);if(this.batch.length>100)this.batch.shift();
   if(this.batch.length>=12)this.flush();
   else if(!this.timer)this.timer=setTimeout(()=>this.flush(),4000);
  }
  async flush(keepalive=false){
   if(!this.initialized||!this.api||!this.batch.length||this.flushing)return;
   clearTimeout(this.timer);this.timer=null;
   const events=this.batch.splice(0,20);
   this.flushing=true;
   try{
    const body={events};
    if(!this.driver.app?.initData){
     let id=this.anonymousId||read(VISITOR);
     if(!/^[a-z0-9_-]{8,80}$/i.test(id||'')){id=randomId();write(VISITOR,id)}
     body.anonymousId=this.anonymousId=id;
    }
    await this.rpc('events',body,keepalive);
   }catch{
    this.batch=events.concat(this.batch).slice(-100);
    return;
   }finally{this.flushing=false}
   if(this.batch.length)this.flush(keepalive);
  }
 }
 W.PlatformAdapter=PlatformAdapter;
 W.TelegramDriver=TelegramDriver;W.YandexDriver=YandexDriver;W.WebFallbackDriver=WebFallbackDriver;
 W.platform=new PlatformAdapter(W.RKPlatformConfig||{});
})();
