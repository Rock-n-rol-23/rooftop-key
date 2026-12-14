import {finishProp} from './finish.js';
import * as T from './three.js';
import {GLTFLoader} from './three.js';
import {DRACOLoader} from './three.js';
import {lighting} from './lighting.js';
import {makeOrders,makeTimer} from './orders.js';
import {createShutter} from './shutter.js';
import {createHouse} from './house.js';
import {createCat,catchAt,hugAt} from './cat.js?v=22';
import {createRoof} from './roof.js?v=22';

const $=s=>document.querySelector(s),box=el=>el.getBoundingClientRect();
const clamp=(a,b,c)=>Math.min(c,Math.max(a,b)),PI=Math.PI;
const v=window.rooftop,dialog=$('#dialog'),machine=$('.machine'),field=$('.scene'),kitty=$('#plush');
const element=document.createElement('canvas');
element.className='diorama';element.setAttribute('aria-hidden','true');
const projection=30,dist=h=>h/(2*Math.tan(PI*projection/360));
const camera=()=>new T.PerspectiveCamera(projection,1,.04,65);
const embedded=document.documentElement;
const mobile=matchMedia('(pointer:coarse)');
let broken=false,renderer,frame=0,dirty=true,lastMode='',ratio=1,low=false,last=0;
function fallback(err){
 if(broken)return;
 broken=true;cancelAnimationFrame(frame);
 embedded.classList.remove('webgl','roof-gl','cat-gl');
 window.diorama=null;element.remove();
 if(err)console.warn('Запущена облегчённая сцена',err);
}
async function loadParcels(){
 const decoder=new DRACOLoader().setDecoderPath('scene/draco/').setDecoderConfig({type:'wasm'}).setWorkerLimit(1);
 try{
  const loader=new GLTFLoader().setDRACOLoader(decoder);
  return await Promise.all([
   loader.loadAsync('scene/props.glb'),loader.loadAsync('scene/house.glb').catch(()=>null),
   loader.loadAsync('scene/plush/plush_prod.glb?v=22')
  ]);
 }finally{decoder.dispose()}
}
function contactMap(hard=false){
 const el=document.createElement('canvas');el.width=el.height=64;
 const c=el.getContext('2d'),g=c.createRadialGradient(32,32,1,32,32,32);
 g.addColorStop(0,'rgba(28,9,13,.92)');g.addColorStop(hard?.82:.45,'rgba(35,12,16,.64)');g.addColorStop(1,'rgba(43,15,12,0)');
 c.fillStyle=g;c.fillRect(0,0,64,64);return new T.CanvasTexture(el)
}
function cargo(scene,models){
 const group=new T.Group();scene.add(group);
 const batches={},matrix=new T.Object3D(),soft=contactMap(),hard=contactMap(true);
 for(const id of ['A','Leaves','B','C','K','shadow']){
  const base=models.getObjectByName(id),shade=id==='shadow';
  const geometry=shade?new T.PlaneGeometry(1,1):base.geometry;
  const material=shade?new T.MeshBasicMaterial({map:soft,transparent:true,opacity:.87,depthWrite:false,toneMapped:false}):base.material;
  if(!shade)finishProp(id,material);
  const instances=batches[id]=new T.InstancedMesh(geometry,material,12);
  instances.instanceMatrix.setUsage(T.DynamicDrawUsage);instances.count=0;instances.frustumCulled=false;group.add(instances);
 }
 const put=id=>{const mesh=batches[id];matrix.updateMatrix();mesh.setMatrixAt(mesh.count++,matrix.matrix)};
 function draw(layout,now){
  const {shaft,rooms}=layout;
  for(const object of Object.values(batches))object.count=0;
  batches.shadow.material.map=low?hard:soft;
  const holder=i=>i===0||i===10;
  const sw=v.swap,age=Math.max(0,(now-v.impact)*.001);
  const wobble=v.reduced?0:Math.sin(age*31)*Math.exp(-age*9);
  const bounce=v.reduced?0:Math.exp(-age*17)*Math.sin(age*26);
  const rowSize=Math.min(.777,rooms.w*.268);
  const carSize=Math.min(.68,shaft.w*(v.double?.447:.72));
  function locate(i){
   if(holder(i))return [shaft.x+(v.double?(i===0?.219:-.219)*shaft.w:0),1-v.lift-.37-.044*bounce,carSize];
   const place=i-1;
   return [rooms.x+((place%3)-1)*rooms.w*.254,1-Math.floor(place/3)-.377,rowSize];
  }
  const slots=sw?[0,sw.floor*3+1,sw.floor*3+2,sw.floor*3+3,...(v.double?[10]:[])]:[];
  for(let i=0;i<v.state.length;i++){
   const what=v.state[i];
   if(v.prize&&i===0)continue;
   let [x,y,size]=locate(i),h=0,turn=0,compression=0,enter=0;

   const source=slots.indexOf(i);
   if(source>=0){
    const target=(source+(sw.back?slots.length-1:1))%slots.length,j=slots[target],out=sw.back?target===3:source===3;
    const [x2,y2,s2]=locate(j),p=out?sw.arc:sw.straight,lift=sw.direct?0:4*p*(1-p);
    x+=(x2-x)*p;y+=(y2-y)*p;size+=(s2-size)*p;
    h=out?lift*.55:.028*Math.sin(sw.phase*PI);enter=out?lift*.59:.085*Math.sin(sw.phase*PI);
    if(out)size*=1-.15*lift;
    turn=out?(sw.back?-.23:.23)*lift:-.078*sw.lean;compression=sw.compress;
   }
   const z=.041+enter;
   // A contact patch rests just behind the silhouette. Match its depth to
   // the foot of the model, including the perspective on the lowest shelf.
   const ax=what==='K'?-.29:what==='B'?-.12:0;
   matrix.position.set(x+size*ax,y+.013,.018);
   matrix.scale.set(size*(what==='K'?.60:what==='A'?.84:1.04)*(1-h*.46),low?.045:.086,1);
   matrix.rotation.set(0,0,0);put('shadow');
   matrix.position.set(x,y+size*(1-compression)*.5+h,z);
   matrix.scale.set(size*(1+compression),size*(1-compression),size);
   matrix.rotation.set(-.018,-x*.037,turn,'YXZ');
   put(what);
   if(what==='A'){
    matrix.rotation.z+=.105*wobble*(holder(i)?1:.63)+.35*turn;
    put('Leaves')
   }
  }
  for(const object of Object.values(batches))object.instanceMatrix.needsUpdate=true;
 }
 return draw
}
async function start(){
 if(!v||!window.WebGL2RenderingContext||!dialog||!machine||!kitty||!field)return;
 const gl=element.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'default',preserveDrawingBuffer:false});
 if(!gl)return;
 element.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback()});
 renderer=new T.WebGLRenderer({canvas:element,context:gl,alpha:true,antialias:true});
 let shaderError=false;
 renderer.debug.onShaderError=(gl,p,vs,fs)=>{
  shaderError=true;console.warn('WebGL',gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs));
 };
 const [parcels,building,plush]=await loadParcels(),models=parcels.scene;if(broken)return;
 // One canvas and one environment, shared by four views. No per-object shadow maps.
 const scene=lighting(renderer),board=scene(),portrait=scene(),reward=scene(),sky=scene();
 const panels=scene(),signs=makeOrders(panels,models),doors=scene(),shutter=createShutter(),timer=makeTimer();
 doors.add(shutter.group);board.add(timer.group);
 const house=createHouse(building?.scene),cat=createCat(plush,{key:models.getObjectByName('K'),foley:v.foley}),pieces=cargo(board,models),cam=camera(),catCam=camera(),keyCam=camera(),roofCam=camera();
 const key=models.getObjectByName('K').clone();key.material=key.material.clone();finishProp('K',key.material);key.material.transparent=true;
 board.add(house.group);portrait.add(cat.group);
 cat.group.position.set(.04,-.50,0);
 const feet=cat.group.getObjectByName('Root');
 const shade=new T.Mesh(new T.PlaneGeometry(.76,.069),new T.MeshBasicMaterial({
  transparent:true,map:contactMap(),opacity:.83,depthWrite:false,toneMapped:false
 }));
 shade.position.set(.03,-.492,.077);portrait.add(shade);reward.add(key);
 const palm=new T.Vector3(),turn=new T.Quaternion(),heldScale=new T.Vector3();
 renderer.autoClear=false;renderer.setClearColor(0,0);
 ratio=clamp(1,window.devicePixelRatio||1,2);
 let roof,roofNode,width=1,height=1,layout,catBox,rect,boardBox,signBox,modeStart=0,elapsed=0,mx=0,my=0,good=0,samples=0,sampleTime=0;
 function setProjection(c,w,h,worldHeight){
  c.aspect=w/h;c.position.z=dist(worldHeight);c.updateProjectionMatrix()
 }
 function viewport(b,pad=0){
  const left=b.left-rect.left,bottom=rect.bottom-b.bottom;
  renderer.setViewport(left,bottom,b.width,b.height);
  const over=b===boardBox&&!v.swap?b.height*.21/1.21:0;
  renderer.setScissor(left-pad,bottom-pad,b.width+2*pad,b.height+2*pad-over);
  renderer.clearDepth()
 }
 function measure(mode,host){
  dirty=false;
  if(element.parentNode!==host)host.appendChild(element);
  const container=box(host);
  if(mode==='play'){
   const f=box(field),s=box($('#shaft')),r=box($('.rack')),u=s.height/3;
   const w=s.width+r.width,h=s.height;
   if(!u||!w){dirty=true;return}
   const part=(x,W)=>({x:(x+W*.5-w*.5)/u,w:W/u});
   layout={shaft:part(0,s.width),rooms:part(s.width,r.width)};
   house.layout(layout);
   // Bleed beyond the front edges keeps airborne cargo and the ears visible.
   const pad=Math.max(16,box(kitty).width*.22);
   rect={left:f.left-12,top:f.top-pad,bottom:f.bottom+12,width:f.width+24,height:f.height+pad+12};
   boardBox={left:s.left,bottom:s.bottom,width:w,height:h};
   setProjection(cam,w,h,3);
   const extra=h*.21;
   cam.setViewOffset(w,h,0,-extra,w,h+extra);
   boardBox.height+=extra;
   const rooms=$('#rooms');
   signBox={left:r.right,bottom:s.bottom,width:box(rooms).right-r.right,height:h};
   signs.measure(rooms,u,signBox.width);
  }else{
   rect=container;
   if(mode==='roof')setProjection(roofCam,rect.width,rect.height,5.62);
  }
  width=Math.max(1,Math.round(rect.width));height=Math.max(1,Math.round(rect.height));
  if(mode!=='roof'){
   // The paw line belongs to the ledge, independent of the cat's head tilt.
   // Keep the entire tail in the portrait even on a narrow victory screen.
   const b=box(kitty),u=b.width,win=mode==='portrait';
   const stacked=!win&&matchMedia('(max-aspect-ratio:1/1)').matches;
   const ledge=box($(stacked?'.eaves':'.balcony'));
   const base=win?b.bottom-3:stacked?ledge.bottom-2:ledge.top+.57*ledge.height;
   const ceiling=win?rect.top+2:stacked?box($('.hud')).bottom+4:box($('.speech')).bottom+.062*u;
   const scale=Math.min(u*(win?.9:.964),(base-ceiling)/(win?1.166:1.20));
   const cx=b.left+u*(win?.5:stacked?.482:.494),cy=base-.566*scale,w=scale*1.34;
   catBox={left:cx-w*.5,bottom:cy+w*.5,width:w,height:w};
   setProjection(catCam,w,w,1.34);
  }
  Object.assign(element.style,{left:(rect.left-container.left)+'px',top:(rect.top-container.top)+'px',width:width+'px',height:height+'px'});
  const renderDpr=Math.min(ratio,Math.max(1,Math.sqrt(2950000/(width*height))));
  if(renderer.getPixelRatio()!==renderDpr)renderer.setPixelRatio(renderDpr);
  if(element.width!==Math.floor(width*renderDpr)||element.height!==Math.floor(height*renderDpr))renderer.setSize(width,height,false);
  setProjection(keyCam,width,height,height/width*4);
 }
 function adjust(dt){
  if(v.reduced||dt<=0||dt>.22)return;
  samples++;sampleTime+=dt;
  if(sampleTime<1.35)return;
  const fps=samples/sampleTime;sampleTime=0;samples=0;
  if(fps<55){
   good=0;
   if(mobile.matches)low=true;
   if(ratio>1){ratio=Math.max(1,ratio-.25);dirty=true}
  }else if(fps>58&&++good>=4){
   good=0;low=false;
   const max=Math.min(2,window.devicePixelRatio||1);
   if(ratio<max){ratio=Math.min(max,ratio+.25);dirty=true}
  }
 }
 function render(now){
  frame=0;if(broken||document.hidden)return;
  const mode=dialog.open?(v.mode==='terrace'?'roof':v.mode==='victory'||v.mode==='finale'?'portrait':'pause'):'play';
  if(mode==='pause'){lastMode=mode;return}
  // Idle pacing on ProMotion/120 Hz panels. Never postpone the first input frame.
  if(!dirty&&!v.moving&&now-last<10.2&&mode===lastMode){wake();return}
  const dt=last?Math.max(0,(now-last)/1000):0;last=now;
  const reduced=v.reduced,d=reduced?0:Math.min(dt,.06);
  elapsed+=d;
  if(mode!==lastMode){
   embedded.classList.remove('plush-loading');
   lastMode=mode;modeStart=now;dirty=true;
   embedded.classList.toggle('webgl',mode==='play');
   embedded.classList.toggle('cat-gl',mode==='portrait'||mode==='play');
   embedded.classList.toggle('roof-gl',mode==='roof');
  }
  const host=mode==='play'?machine:mode==='roof'?$('.ter-roof'):$('#perch');
  if(!host)return;
  if(mode==='roof'&&!roof){
   roof=createRoof(gray=>createCat(plush,{gray,foley:v.foley}));sky.add(roof.group);
  }
  if(mode==='roof'&&host!==roofNode){
   roofNode=host;
   host.addEventListener('click',e=>{
    const b=host.getBoundingClientRect();
    if(roof.tap((e.clientX-b.left)/b.width*10-5,2.81-(e.clientY-b.top)/b.height*5.62))wake()
   });
  }
  if(now-modeStart>500&&dt>0&&dt<1)adjust(dt);
  if(dirty||element.parentNode!==host||(!reduced&&mode!=='play'&&now-modeStart<490))measure(mode,host);
  if(!rect||dirty){wake();return}
  const [tx,ty]=v.tilt;mx=reduced?0:mx+(tx-mx)*(1-Math.exp(-9*d));my=reduced?0:my+(ty-my)*(1-Math.exp(-9*d));
  renderer.setScissorTest(false);renderer.clear();renderer.setScissorTest(true);
  if(mode==='play'){
   viewport(boardBox);
   const age=Math.max(0,(now-v.impact)*.001);
   const impact=reduced?0:Math.exp(-age*14)*Math.max(0,Math.sin(age*26));
   house.update({time:elapsed,dt:d,carY:1-v.lift,double:v.double,done:v.done,flash:v.flash.map(t=>reduced?0:Math.max(0,1-(now-t)/740)),impact,reduced,low});
   pieces(layout,now);
   board.rotation.set(-my*.036,mx*.041,0);
   timer.update(layout.rooms,v.urgent,v.sand);
   renderer.render(board,cam);
   if(v.locked>=0||v.opening){
    const floor=v.locked>=0?v.locked:v.opening.floor;
    const t=v.locked>=0?0:v.opening.t;
    const shake=reduced?0:clamp(0,(now-v.rattle)/310,1);
    shutter.update({room:layout.rooms,floor,t,shake});
    doors.rotation.copy(board.rotation);renderer.clearDepth();renderer.render(doors,cam);
   }
   viewport(signBox);
   renderer.render(panels,signs.cam);
  }
  if(mode==='roof'){
   viewport(rect);sky.rotation.set(-my*.016,mx*.022,0);
   roof.update({time:elapsed,dt:d,meta:v.meta,reduced,low});renderer.render(sky,roofCam);
  }else{
   viewport(catBox);
   const k=mode==='play'?v.prize:null;
   const tracking=v.moving&&!k&&mode==='play';
   const pose=tracking&&v.pose?{...v.pose,
    // In a stacked layout the balcony is above all three floors. Keep
    // vertical eye direction readable in the elevator's own local frame.
    sightY:clamp(-1,v.lift-1,1),neckY:clamp(-1,v.lift-1,1)
   }:v.pose||{};
   cat.update({mode,dt:d,reduced,pose,urgent:v.urgent>=0,flight:k?.time??-1});
   shade.material.opacity=.83*Math.exp(-6*feet.position.y);
   renderer.render(portrait,catCam);
   if(k&&!cat.heldKey.visible){
    // Keep the airborne parcel in its screen-sized viewport until the catch.
    // The final transform matches the actual bone, including the jump, tilt,
    // scale, viewpoint and depth. The held prop then renders inside the rig.
    renderer.setViewport(0,0,width,height);renderer.setScissor(0,0,width,height);renderer.clearDepth();
    const m=4/width;
    let {x,y,size}=k;
    key.rotation.set(0,k.angle,0);
    if(k.arc>0){
     cat.heldKey.matrixWorld.decompose(palm,turn,heldScale);
     const apparent=catCam.position.z/(catCam.position.z-palm.z);
     palm.project(catCam);
     const targetX=catBox.left+(.5+.5*palm.x)*catBox.width;
     const targetY=catBox.bottom-(.5+.5*palm.y)*catBox.height;
     const targetSize=heldScale.x*apparent*catBox.width/1.34;
     x+=(targetX-k.targetX)*k.arc;y+=(targetY-k.targetY)*k.arc;
     size+=(targetSize-k.endSize)*k.arc;
     key.quaternion.slerp(turn,k.arc);
    }
    key.position.set((x-rect.left-width/2)*m,(rect.bottom-y-height/2)*m,0);
    key.scale.setScalar(size*m);key.material.opacity=1;
    key.material.emissive.setRGB(.28-.165*k.arc,.11-.066*k.arc,.015-.012*k.arc);
    renderer.render(reward,keyCam);
   }
  }
  if(shaderError){fallback();return}
  if(!reduced||v.moving||now-modeStart<500)wake()
 }
 function wake(){
  if(!frame&&!broken&&!document.hidden)frame=requestAnimationFrame(t=>{try{render(t)}catch(err){fallback(err)}})
 }
 function refresh(){dirty=true;wake()}
 const observer=new ResizeObserver(refresh);
 for(const el of [machine,field,dialog,kitty,$('.rack'),$('.speech')])observer.observe(el);
 new MutationObserver(refresh).observe(dialog,{attributes:true,attributeFilter:['class','open'],childList:true});
 window.addEventListener('resize',refresh,{passive:true});
 document.addEventListener('visibilitychange',()=>{last=0;refresh()});
 matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change',refresh);
 T.DefaultLoadingManager.onLoad=refresh;
 window.diorama={
  refresh,roof:refresh,catchAt,hugAt,
  react(name){if(!v.reduced||name==='reset')cat.react(name);wake()},
  guest(bit){roof?.callGuest(bit);wake()},
  get motion(){return lastMode==='roof'?roof?.motion:cat.motion},
  get caught(){return cat.heldKey.visible},
  get active(){return !broken&&embedded.classList.contains('cat-gl')}
 };
 wake()
}
start().catch(fallback).finally(()=>{if(!window.diorama)embedded.classList.remove('plush-loading')});
