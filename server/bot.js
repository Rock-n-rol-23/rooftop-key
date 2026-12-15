import { DAY,stamp,check,nonce,integer,dateNumber } from './core.js';
import { Puzzle } from './rules.js';

function link(config,day){
 const app='https://t.me/'+config.botName+(config.appName?'/'+config.appName:'');
 return app+'?startapp=daily_'+stamp(day);
}
export async function share(db,bot,config,uid,day){
 const today=dateNumber(db.now());
 check(integer(day,today,today),'not_today');
 const entry=db.get('SELECT moves FROM daily WHERE uid=? AND day=?',uid,day);
 check(entry,'daily_required');
 const {moves}=entry,s=db.read(uid),{par}=Puzzle.daily(day),stars=Puzzle.grade(moves,par);
 const icons=['🟨','🟩','🟦'].map((c,i)=>c+c+(i<stars?c:'⬜'));
 const text=['Ключ от крыши · Рейс №'+stamp(day),moves+' / '+par+' '+'★'.repeat(stars)+' · Серия '+s.streak+' дн.',...icons,'Сколько ходов понадобится тебе?'].join('\n');
 const url=link(config,day);
 const result={type:'article',id:nonce(),title:'Рейс дня · Ключ от крыши',
  input_message_content:{message_text:text+'\n'+url,link_preview_options:{is_disabled:true}},
  reply_markup:{inline_keyboard:[[{text:'Играть',url}]]}};
 const message=await bot('savePreparedInlineMessage',{user_id:uid,result,allow_user_chats:true,allow_group_chats:true,allow_channel_chats:true});
 return {id:message.id,text,url,storyUrl:config.storyUrl};
}

const dates=new Map();
function local(timezone,now){
 if(!dates.has(timezone)){
  if(dates.size>=100)dates.delete(dates.keys().next().value);
  dates.set(timezone,new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',day:'2-digit',month:'2-digit',year:'numeric',timeZone:timezone}));
 }
 return Object.fromEntries(dates.get(timezone).formatToParts(now).map(({type,value})=>[type,value]));
}
// One reservation per local and UTC day for each type. A failed send may lose
// that notification, but restarting a process cannot duplicate it.
function reserve(db,uid,config){
 return db.tx(()=>{
  const now=db.now(),day=dateNumber(now);
  const s=db.read(uid,false),r=s.reminders;
  if(!r.hour||s.last===day)return;
  const p=local(r.timezone,now);
  const risk=r.risk&&s.streak>=3&&s.last===day-1&&now%DAY>=21*3600000&&now%DAY<21*3600000+600000;
  if(!risk&&!(+p.hour===r.hour&&+p.minute<10))return;
  const recently=db.get('SELECT count(*) AS n,max(created) AS latest FROM alerts WHERE uid=? AND created>?',uid,now-DAY);
  if(recently.n>=2||recently.latest>now-60*60000)return;
  const kind=risk?'risk':'new';
  const changed=db.run('INSERT OR IGNORE INTO alerts VALUES(?,?,?,?,?)',uid,kind,day,p.year+'-'+p.month+'-'+p.day,now);
  if(!changed.changes)return;
  const text=risk?'До нового рейса осталось около трёх часов. Успеем сохранить серию?':'Плюш ждёт на крыше. Новый рейс уже готов!';
  return {chat_id:uid,text,reply_markup:{inline_keyboard:[
   [{text:'Открыть рейс',url:link(config,day)}],
   [{text:'Отключить напоминания',callback_data:'stop_reminders'}]
  ]}};
 });
}
export async function remind(db,bot,config,pause=()=>new Promise(resolve=>setTimeout(resolve,50))){
 if(!config.reminders)return;
 const rows=db.all("SELECT uid FROM players WHERE json_extract(state,'$.reminders.hour') IS NOT NULL");
 for(const {uid} of rows){
  const message=reserve(db,uid,config);
  if(!message)continue;
  try{await bot('sendMessage',message)}
  catch(e){if(e.message==='bot_blocked')db.stop(uid)}
  await pause();
 }
}
export async function webhook(db,bot,stars,config,update){
 const m=update.message,cb=update.callback_query;
 if(update.pre_checkout_query){
  if(config.payments)await stars.checkout(update.pre_checkout_query);
  else await bot('answerPreCheckoutQuery',{pre_checkout_query_id:update.pre_checkout_query.id,ok:false,error_message:'Сейчас покупки недоступны.'});
 }else if(m?.successful_payment){
  stars.settle(m.from?.id,m.successful_payment);
 }else if(m?.refunded_payment){
  stars.refund(m.chat?.id,m.refunded_payment);
 }else if(cb?.data==='stop_reminders'&&integer(cb.from?.id,1)){
  db.stop(cb.from.id);
  await bot('answerCallbackQuery',{callback_query_id:cb.id,text:'Напоминания выключены'});
 }else if(m?.chat?.type==='private'&&m.chat.id===m.from?.id&&typeof m.text==='string'){
  const command=m.text.split(/[\s@]/)[0];
  const send=(text,buttons)=>bot('sendMessage',{chat_id:m.chat.id,text,reply_markup:buttons});
  if(command==='/stop'){
   db.stop(m.chat.id);
   await send('Напоминания выключены.');
  }else if(command==='/paysupport'||command==='/support'){
   await send('Поддержка покупок. Пришли номер операции из квитанции и описание проблемы сюда — '+config.support);
  }else if(command==='/terms'&&config.termsUrl){
   await send('Условия покупок и возвратов — '+config.termsUrl);
  }else if(command==='/start'){
   await send('Помоги Плюшу доставить заказы и найти ключ. Напоминания включаются в настройках игры. Команда /stop их выключает.',{
    inline_keyboard:[[{text:'Открыть игру',url:'https://t.me/'+config.botName+(config.appName?'/'+config.appName:'')+'?startapp=play'}]]
   });
  }
 }
}
