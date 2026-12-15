// Offline operator entry point. Never expose administrative methods on HTTP.
import {settings} from './app.js';
import {telegramClient,check} from './core.js';
import {Game} from './economy.js';
import {Stars} from './payments.js';

const command=process.argv[2];
async function main(){
 const config=settings(process.env);
 const bot=telegramClient(config.token);
 switch(command){
  case 'check':{
   const me=await bot('getMe',{});
   const hook=await bot('getWebhookInfo',{});
   console.log({botMatches:me.username===config.botName,pending:hook.pending_update_count,
    webhookMatches:!!process.env.PUBLIC_ORIGIN&&hook.url===process.env.PUBLIC_ORIGIN+'/telegram/webhook'});
   break;
  }
  case 'register':{
   const url=process.env.PUBLIC_ORIGIN;
   check(url&&url.startsWith('https://')&&new URL(url).origin===url,'public_origin');
   await bot('setWebhook',{url:url+'/telegram/webhook',secret_token:config.hook,
    allowed_updates:['message','pre_checkout_query','callback_query'],drop_pending_updates:false});
   console.log('Webhook registered');
   break;
  }
  case 'refund':{
   const id=process.env.REFUND_CHARGE_ID;
   check(id,'missing_id');
   const db=new Game(config);
   try{
    const row=db.get('SELECT * FROM charges JOIN orders USING(payload) WHERE telegram_payment_charge_id=?',id);
    check(row&&!row.refunded,'charge_missing_or_refunded');
    check(row.uid===Number(process.env.REFUND_USER_ID)&&row.price===Number(process.env.REFUND_AMOUNT),'confirm_user_and_price');
    const ok=await bot('refundStarPayment',{user_id:row.uid,telegram_payment_charge_id:id});
    check(ok===true,'refund_failed');
    new Stars(db,bot).refund(row.uid,{currency:'XTR',total_amount:row.price,invoice_payload:row.payload,telegram_payment_charge_id:id});
    console.log('Refund confirmed');
   }finally{db.close()}
   break;
  }
  default:throw Error('Command required');
 }
}
try{await main()}catch{
 console.error('Operation failed. Verify command, environment and operation status before retrying.');
 process.exitCode=1;
}
