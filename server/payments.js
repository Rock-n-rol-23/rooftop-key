import { check,nonce,product,integer,Rejection } from './core.js';

function eligible(p,s,sku,now){
 if(p.flag)check(!s[p.flag],'owned',409);
 if(sku==='welcome')check(!!s.best[4],'welcome_locked');
 if(sku==='club')check(s.clubUntil<=now,'subscribed',409);
}
function receipt(order,user,payment){
 check(order&&order.uid===user&&order.price===payment.total_amount&&payment.currency==='XTR','mismatched_checkout');
 return product(order.sku);
}

export class Stars {
 constructor(db,bot){this.db=db;this.bot=bot}
 async invoice(uid,sku){
  const db=this.db,now=db.now();
  const p=product(sku),payload=nonce();
  db.tx(()=>{
   eligible(p,db.read(uid),sku,now);
   db.run('INSERT INTO orders(payload,uid,sku,price,created) VALUES(?,?,?,?,?)',payload,uid,sku,p.price,now);
  });
  const link=await this.bot('createInvoiceLink',{
   title:p.title,description:p.description,payload,currency:'XTR',provider_token:'',
   prices:[{label:p.title,amount:p.price}],subscription_period:p.subscription_period
  });
  db.event(uid,'stars_invoice_opened',{product_id:sku,amount:p.price});
  return {link,order:payload};
 }
 paid(uid,order){
  check(typeof order==='string'&&order.length<=128,'order');
  return !!this.db.get('SELECT 1 FROM charges JOIN orders USING(payload) WHERE uid=? AND payload=? AND refunded IS NULL',uid,order);
 }
 async checkout(q){
  const db=this.db,now=db.now();
  let ok=false;
  try{
   db.tx(()=>{
    check(typeof q.id==='string'&&typeof q.invoice_payload==='string','checkout');
    const o=db.get('SELECT * FROM orders WHERE payload=?',q.invoice_payload);
    const p=receipt(o,q.from?.id,q);
    if(o.query===q.id){ok=true;return}
    check(!o.query&&o.created>now-30*60000,'invoice_expired');
    eligible(p,db.read(o.uid),o.sku,now);
    // Avoid two overlapping approvals for a non-consumable or subscription.
    if(p.flag||p.subscription_period){
     const busy=db.get('SELECT payload FROM orders WHERE uid=? AND sku=? AND reserved>? AND NOT EXISTS (SELECT 1 FROM charges WHERE charges.payload=orders.payload)',o.uid,o.sku,now-180000);
     check(!busy,'checkout_pending');
    }
    db.run('UPDATE orders SET query=?, reserved=? WHERE payload=?',q.id,now,o.payload);
    ok=true;
   });
  }catch(e){if(!(e instanceof Rejection))throw e}
  await this.bot('answerPreCheckoutQuery',{pre_checkout_query_id:q.id,ok,
   error_message:ok?undefined:'Проверь доступность покупки в игре и открой новый счёт.'});
  return ok;
 }
 settle(uid,payment){
  const db=this.db,now=db.now(),id=payment.telegram_payment_charge_id;
  check(typeof id==='string'&&id.length>0&&typeof payment.invoice_payload==='string','charge');
  return db.tx(()=>{
   const o=db.get('SELECT * FROM orders WHERE payload=?',payment.invoice_payload);
   const p=receipt(o,uid,payment);
   check(o.query,'unapproved_charge');
   const dupe=db.get('SELECT payload FROM charges WHERE telegram_payment_charge_id=?',id);
   if(dupe){check(dupe.payload===o.payload,'charge_reused');return false}
   const prior=db.get('SELECT MAX(expires) AS latest, COUNT(*) AS n FROM charges WHERE payload=?',o.payload);
   let expires=0;
   if(p.subscription_period){
    check(payment.is_recurring&&integer(payment.subscription_expiration_date,1,8_640_000_000_000),'subscription');
    expires=payment.subscription_expiration_date*1000;
    check(!prior.n||expires>prior.latest,'duplicate_period');
   }else check(!prior.n&&!payment.is_recurring,'duplicate_invoice');
   const s=db.read(uid);
   db.run('INSERT INTO charges(telegram_payment_charge_id,payload,created,expires) VALUES(?,?,?,?)',id,o.payload,now,expires);
   if(p.flag)s[p.flag]=true;
   s.freezes+=p.freezes||0;
   s.hints+=p.hints||0;
   if(expires)s.clubUntil=Math.max(expires,s.clubUntil);
   db.rollover(uid,s);
   db.write(uid,s);
   db.event(uid,'stars_payment_success',{product_id:o.sku,amount:o.price});
   return true;
  });
 }
 refund(uid,payment){
  const db=this.db,id=payment.telegram_payment_charge_id;
  check(typeof id==='string','charge');
  return db.tx(()=>{
   const row=db.get('SELECT * FROM charges JOIN orders USING(payload) WHERE telegram_payment_charge_id=?',id);
   const p=receipt(row,uid,payment);
   check(!payment.invoice_payload||row.payload===payment.invoice_payload,'mismatched_refund');
   if(row.refunded)return false;
   db.run('UPDATE charges SET refunded=? WHERE telegram_payment_charge_id=?',db.now(),id);
   const remaining=db.get('SELECT COUNT(*) n, MAX(expires) latest FROM charges JOIN orders USING(payload) WHERE uid=? AND sku=? AND refunded IS NULL',uid,row.sku);
   const s=db.read(uid,false);
   if(p.flag)s[p.flag]=!!remaining.n;
   if(p.subscription_period)s.clubUntil=remaining.latest||0;
   // Never create a negative balance or invalidate already completed flights.
   s.freezes=Math.max(0,s.freezes-(p.freezes||0));
   s.hints=Math.max(0,s.hints-(p.hints||0));
   db.write(uid,s);
   db.event(uid,'stars_refund',{product_id:row.sku,amount:row.price});
   return true;
  });
 }
}
