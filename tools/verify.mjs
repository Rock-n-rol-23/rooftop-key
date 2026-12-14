// No browser, user profile or installed packages are required for these checks.
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const src=readFileSync(new URL('../game.js',import.meta.url),'utf8');
const sandbox={};
const end=src.indexOf('})(typeof window');
assert.ok(end>0);
runInNewContext(src.slice(0,src.indexOf('\n',end)),sandbox);
const {levels,replay,shift,route,daily}=sandbox.Puzzle;
const recorded=["012","1021","201210","02122","210202","0121221","1101020","10201100","022101211","211010200","1211002212","12120200210","1020200","10122022","022012122","20201001011","012210","01201012","0102020020","01102102020","2012020","02121100","020021211","21001202202","101202020","2121120200","00221001010","202022121211","1210202020","10101020020","202021212212","2202101010010","10110220220","200220202001","2121210202200","20022010101100"];
assert.equal(levels.length,36);
let moves=0;
function solve(level,steps){
 const start=replay(level);
 assert.equal(steps.length,level.par);
 assert.equal(route(start.state,level,start).length,level.par);
 let previous=start;
 for(let i=0;i<steps.length;i++){
  const floor=Number(steps[i]);
  if(!previous.open)assert.equal(replay(level,steps.slice(0,i)+level.lock.floor).valid,false);
  const next=replay(level,steps.slice(0,i+1));
  assert.ok(next.valid&&!next.failed);
  assert.equal(shift(previous.state,floor),next.state);
  assert.equal(shift(next.state,floor,true),previous.state);
  if(previous.open)assert.ok(next.open);
  if(previous.delivered)assert.ok(next.delivered);
  previous=next;
 }
 assert.equal(previous.state,level.goal);
 assert.ok(previous.open&&previous.delivered);
 assert.equal(replay(level,steps+'1').valid,false);
}
for(let i=0;i<levels.length;i++){
 const l=levels[i];
 solve(l,recorded[i]);moves+=recorded[i].length;
 if(l.fragile){
  const limit=l.fragile.limit;
  const missed=[0,1,2].some(f=>{
   const result=replay(l,String(f).repeat(limit));
   return result.valid&&result.failed&&route(result.state,l,result)===null;
  });
  assert.ok(missed,'Missed deadline on level '+(i+1));
 }
}
assert.equal(moves,328);
for(let i=0;i<31;i++){
 const day=20800+i,task=daily(day);
 daily(day-1);assert.deepEqual(task,daily(day));
 solve(task,route(task.start,task,replay(task)));
}
console.log('PASS 36 campaign levels, 328 moves, 31 daily puzzles');

// Guard the silhouette at the narrowest crop, the victory portrait.
// Check projected mesh vertices, including the flexible ears and tail.
const {createCat}=await import('../scene/cat.js');
const distance=1.34/(2*Math.tan(Math.PI/12));
for(const gray of [false,true]){
 const cat=createCat(gray),arm=cat.palm.geometry.attributes.position;
 const resting=arm.array.slice();
 const poses=[{}, {tilt:-11,bat:1,neckX:.9,neckY:-.8}, {tilt:9,play:1},
  {wave:1,blink:1}, {catchKey:1}, {t:1,tilt:-14,win:1,pleased:1,jump:1},
  {land:1}, {rest:1,tilt:-5}, {}];
 for(const pose of poses){
  cat.update({dt:1/60,...pose});cat.group.updateMatrixWorld(true);
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  cat.group.traverseVisible(mesh=>{
   if(!mesh.geometry)return;
   const p=mesh.geometry.attributes.position.array,e=mesh.matrixWorld.elements;
   for(let i=0;i<p.length;i+=3){
    const x=p[i],y=p[i+1],z=p[i+2];
    const k=distance/(distance-e[2]*x-e[6]*y-e[10]*z-e[14]);
    const u=(e[0]*x+e[4]*y+e[8]*z+e[12])*k;
    const v=(e[1]*x+e[5]*y+e[9]*z+e[13])*k;
    minX=Math.min(minX,u);maxX=Math.max(maxX,u);minY=Math.min(minY,v);maxY=Math.max(maxY,v);
   }
  });
  assert.ok(minX>-.551&&maxX<.551&&minY>-.562&&maxY<.617,
   JSON.stringify({gray,pose,minX,maxX,minY,maxY}));
  assert.ok(maxX-minX>.85&&maxY-minY>.87,'Incomplete silhouette');
 }
 assert.deepEqual(arm.array,resting,'Paw must return to the same rest pose');
}
console.log('PASS both kittens, 9 poses, projected bounds and paw reset');
