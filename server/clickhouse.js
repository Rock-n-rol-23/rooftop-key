import {DatabaseSync} from 'node:sqlite';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

function transaction(db,fn){
 db.exec('BEGIN IMMEDIATE');
 try{const value=fn();db.exec('COMMIT');return value}
 catch(e){db.exec('ROLLBACK');throw e}
}
function prepare(db){
 db.exec('PRAGMA busy_timeout=3000');
 transaction(db,()=>{
  const fields=db.prepare('PRAGMA table_info(events)').all().map(r=>r.name);
  if(!fields.includes('export_id'))db.exec('ALTER TABLE events ADD COLUMN export_id TEXT');
  if(!fields.includes('exported'))db.exec('ALTER TABLE events ADD COLUMN exported INTEGER NOT NULL DEFAULT 0');
  db.exec('CREATE INDEX IF NOT EXISTS pending_events ON events(created) WHERE exported=0');
 });
}
function batch(db){
 return transaction(db,()=>{
  // Assign a durable random id before making an HTTP request. A retry reuses
  // exactly the same event_id even after a crash or a lost acknowledgement.
  const rows=db.prepare('SELECT rowid,export_id,actor,name,created,data FROM events WHERE exported=0 ORDER BY created,rowid LIMIT 500').all();
  const identify=db.prepare('UPDATE events SET export_id=lower(hex(randomblob(16))) WHERE rowid=? RETURNING export_id');
  return rows.map(r=>({
   rowid:r.rowid,event_id:r.export_id||identify.get(r.rowid).export_id,
   actor:r.actor,name:r.name,created_ms:r.created,data:r.data
  }));
 });
}
export async function exportEvents(env,{db,send=fetch}={}){
 if(env.ENABLE_CLICKHOUSE!=='1')return {disabled:true,sent:0};
 const url=new URL(env.CLICKHOUSE_URL);
 if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash||
   !/^[a-zA-Z_][a-zA-Z_0-9]*$/.test(env.CLICKHOUSE_DATABASE||'')||
   !env.CLICKHOUSE_USER||!env.CLICKHOUSE_PASSWORD)throw Error('Invalid ClickHouse configuration');
 url.searchParams.set('database',env.CLICKHOUSE_DATABASE);
 url.searchParams.set('query','INSERT INTO rk_event_log (event_id,actor,name,created_ms,data) FORMAT JSONEachRow');
 url.searchParams.set('wait_end_of_query','1');
 url.searchParams.set('async_insert','0');
 const own=!db;
 db??=new DatabaseSync(env.DATABASE_PATH);
 try{
  prepare(db);
  const ack=db.prepare('UPDATE events SET exported=1 WHERE rowid=? AND export_id=? AND exported=0');
  let sent=0;
  for(let i=0;i<20;i++){
   const rows=batch(db);
   if(!rows.length)break;
   const response=await send(url,{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
    headers:{'Content-Type':'application/x-ndjson','X-ClickHouse-User':env.CLICKHOUSE_USER,'X-ClickHouse-Key':env.CLICKHOUSE_PASSWORD},
    body:rows.map(({rowid,...event})=>JSON.stringify(event)).join('\n')+'\n'
   });
   if(!response.ok||(await response.text()).trim())throw Error('Unconfirmed insert');
   transaction(db,()=>{for(const r of rows)sent+=ack.run(r.rowid,r.event_id).changes});
   if(rows.length<500)break;
  }
  return {sent};
 }finally{if(own)db.close()}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await exportEvents(process.env)))}
 catch{console.error('ClickHouse export incomplete. Check configuration and retry.');process.exitCode=1}
}
