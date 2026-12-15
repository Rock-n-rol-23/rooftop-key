import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Store} from '../storage.js';
import {exportEvents} from '../clickhouse.js';

test('optional ClickHouse exporter retries with stable identities and only sends anonymous fields',async t=>{
 const store=new Store({path:':memory:',analyticsKey:'test'});
 t.after(()=>store.close());
 const db=store.db, requests=[],visible=new Set();
 const env={ENABLE_CLICKHOUSE:'1',CLICKHOUSE_URL:'https://events.example.test:8443',CLICKHOUSE_DATABASE:'analytics',CLICKHOUSE_USER:'writer',CLICKHOUSE_PASSWORD:'fake'};
 const send=async(url,opts)=>{
  assert.equal(url.protocol,'https:');assert.equal(url.searchParams.get('database'),'analytics');
  assert.equal(opts.redirect,'error');
  assert.ok(!url.href.includes('fake'));
  const rows=opts.body.trim().split('\n').map(s=>JSON.parse(s));
  for(const r of rows){
   assert.deepEqual(Object.keys(r).sort(),['actor','created_ms','data','event_id','name']);
   assert.match(r.actor,/^[a-f0-9]{64}$/);
   assert.match(r.event_id,/^[a-f0-9]{32}$/);
   visible.add(r.event_id);
  }
  requests.push(rows);
  if(requests.length===1)throw Error('lost response after commit');
  return new Response('',{status:200});
 };
 const run=(config=env)=>exportEvents(config,{db,send});
 const event=()=>store.event(1839,'level_complete',{moves_used:4,name:'excluded'});
 event();event();
 assert.equal((await run({})).disabled,true);
 await assert.rejects(run({...env,CLICKHOUSE_URL:'http://events.example.test'}));
 assert.equal(requests.length,0);
 await assert.rejects(run(),/lost response/);
 assert.equal((await run()).sent,2);
 assert.deepEqual(requests[0],requests[1]);
 assert.equal(visible.size,2);
 assert.equal((await run()).sent,0);
 assert.equal(requests.length,2);
 event();
 assert.equal((await run()).sent,1);
 assert.equal(visible.size,3);
 assert.doesNotMatch(JSON.stringify(requests),/excluded/);
});
