import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const DAY=86_400_000;
export const dateNumber=time=>Math.floor(time/DAY);
export const stamp=day=>new Date(day*DAY).toISOString().slice(0,10).replaceAll('-','');
export const nonce=()=>randomBytes(18).toString('base64url');
export const integer=(n,lo=0,hi=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi;
export const record=x=>x!=null&&typeof x==='object'&&!Array.isArray(x);
export class Rejection extends Error {
 constructor(message,status=400){ super(message);this.status=status; }
}
export function check(condition,message='invalid',status){
 if(!condition)throw new Rejection(message,status);
}
export function secretMatch(actual,expected){
 if(!actual||!expected||typeof actual!=='string'||typeof expected!=='string')return false;
 const a=Buffer.from(actual),b=Buffer.from(expected);
 return a.length===b.length&&timingSafeEqual(a,b);
}
const sign=(k,x)=>createHmac('sha256',k).update(x).digest();
export const tag=(key,data)=>sign(key,data).toString('hex');

// Only data covered by the Mini App signature can identify a user or referrer.
export function authenticate(raw,botToken,now,maxAge=3600){
 const verify=ok=>check(ok,'invalid_auth',401);
 verify(botToken&&typeof raw==='string'&&raw.length<=12_288);
 const pairs=new URLSearchParams(raw),hash=pairs.get('hash');
 verify(pairs.size===new Set(pairs.keys()).size&&/^[a-f0-9]{64}$/.test(hash));
 pairs.delete('hash');
 const parts=[];
 for(const [key,value] of pairs){
  verify(/^[a-z_0-9]+$/.test(key)&&!/[\r\n]/.test(value));
  parts.push(key+'='+value);
 }
 verify(secretMatch(hash,tag(sign('WebAppData',botToken),parts.sort().join('\n'))));
 const age=Math.floor(now/1000)-Number(pairs.get('auth_date'));
 verify(integer(age,-30,maxAge));
 let user;
 try{ user=JSON.parse(pairs.get('user')); }catch{verify(false)}
 verify(integer(user?.id,1)&&!user.is_bot);
 return {uid:user.id,start:pairs.get('start_param')||''};
}

export function validZone(zone){
 if(typeof zone!=='string'||zone.length>80)return false;
 try{ new Intl.DateTimeFormat('en',{timeZone:zone});return true }catch{return false}
}

export const products=Object.freeze({
 welcome:{title:'Новоселье',description:'5 подсказок, 2 заморозки и лампа для крыши',price:65,hints:5,freezes:2,flag:'welcome'},
 quiet:{title:'Тихая ночь',description:'Без автоматической рекламы. Ещё 3 подсказки каждый день',price:225,flag:'quiet'},
 freeze:{title:'Заморозка серии',description:'Одна защита за день пропуска',price:25,freezes:1},
 freeze3:{title:'Три заморозки',description:'Три защиты за дни пропуска',price:60,freezes:3},
 club:{title:'Клуб крыши',description:'Архив, 5 подсказок в день, 2 заморозки, небо и гость месяца. Продление каждые 30 дней',price:135,freezes:2,subscription_period:2_592_000},
 rain:{title:'Дождливое небо',description:'Дождь над ночными крышами',price:75,flag:'rain'},
 dawn:{title:'Персиковый рассвет',description:'Мягкий утренний свет на крыше',price:95,flag:'dawn'},
 charm:{title:'Сапфировый бант',description:'Сменный бант Плюша на крыше',price:60,flag:'charm'}
});
export function product(id){
 check(typeof id==='string'&&Object.hasOwn(products,id),'product');
 return products[id];
}
export function telegramClient(token){
 return async(method,args)=>{
  const response=await fetch('https://api.telegram.org/bot'+token+'/'+method,{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(args),
   redirect:'error',signal:AbortSignal.timeout(4500)
  });
  const json=await response.json();
  if(!json.ok)throw new Rejection(response.status===403?'bot_blocked':'telegram_unavailable',502);
  return json.result;
 };
}
