import {finishProp} from './finish.js?v=24';
import * as T from './three.js';
import {GLTFLoader} from './three.js';
import {DRACOLoader} from './three.js';
import {lighting} from './lighting.js?v=24';
import {makeOrders,makeTimer} from './orders.js?v=24';
import {createShutter} from './shutter.js?v=24';
import {createHouse} from './house.js?v=24';
import {createCat,catchAt,hugAt} from './cat.js?v=24';
import {createRoof} from './roof.js?v=24';
import {createFraming} from './framing.js?v=24';
import {createQuality} from './quality.js?v=24';

const $=s=>document.querySelector(s),box=el=>el.getBoundingClientRect();
const clamp=(a,b,c)=>Math.min(c,Math.max(a,b)),PI=Math.PI;
const v=window.rooftop,dialog=$('#dialog'),machine=$('.machine'),field=$('.scene'),kitty=$('#plush');
const element=document.createElement('canvas');
element.className='diorama';element.setAttribute('aria-hidden','true');
const projection=30;
const camera=()=>new T.PerspectiveCamera(projection,1,.04,65);
const embedded=document.documentElement;
const lifetime=new AbortController(),{signal}=lifetime;
let broken=false,renderer,frame=0,dirty=true,lastMode='',low=false,last=0;
function fallback(err){
 if(broken)return;
 broken=true;cancelAnimationFrame(frame);
 embedded.classList.remove('webgl','roof-gl','cat-gl');
 window.diorama=null;element.remove();lifetime.abort();renderer?.dispose();
 if(err)console.warn('Запущена облегчённая сцена',err);
}
async function loadParcels(){
 const decoder=new DRACOLoader().setDecoderPath('scene/draco/').setDecoderConfig({type:'wasm'}).setWorkerLimit(1);
 try{
  const loader=new GLTFLoader().setDRACOLoader(decoder);
  return await Promise.all([
   loader.loadAsync('scene/props.glb?v=24'),loader.loadAsync('scene/house.glb?v=24').catch(()=>null),
   loader.loadAsync('scene/plush/plush_prod.glb?v=22')
  ]);
 }finally{decoder.dispose()}
}
function contactMap(hard=false){
 const el=document.createElement('canvas');el.width=el.height=512;
 const c=el.getContext('2d'),g=c.createRadialGradient(256,256,8,256,256,256);
 g.addColorStop(0,'rgba(28,9,13,.92)');g.addColorStop(hard?.82:.45,'rgba(35,12,16,.64)');g.addColorStop(1,'rgba(43,15,12,0)');
 c.fillStyle=g;c.fillRect(0,0,512,512);return new T.CanvasTexture(el)
}
// Small analytic light cards. Their centres share each parcel's projected
// position throughout the arc, without a full-screen post-processing pass.
function lightCard(parent,preview=false){
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending,
  uniforms:{beat:{value:0}},
  vertexShader:'varying vec2 p;void main(){p=(uv-.5)*1.68;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:preview?`
   uniform float beat;varying vec2 p;
   void main(){
    float r=length(p);
    float aa=max(.005,fwidth(r));
    float ring=1.-smoothstep(.015,.015+aa,abs(r-.526));
    float rim=1.-smoothstep(.0,.168,abs(r-.526));
    float edges=smoothstep(.10,.22,min(abs(p.x),abs(p.y)));
    float a=beat*(ring*edges*.89+.30*rim);
    gl_FragColor=vec4(.77,1.,.87,min(1.,a));
   }`:`
   uniform float beat;varying vec2 p;
   void main(){
    vec2 q=vec2(dot(p,vec2(.65,.76)),dot(p,vec2(-.76,.65)));
    float dist=length(vec2(max(0.,abs(q.x)-.262),q.y));
    float glow=.24*exp(-16.*dist*dist)+.20*exp(-9.*dot(p-vec2(.15,.21),p-vec2(.15,.21)));
    vec2 d=abs(p-vec2(.172,.307));
    float flare=1.-smoothstep(.048,.132,d.x+d.y+24.*sqrt(d.x*d.y)*.1);
    float sparkle=beat*(flare*1.9+exp(-136.*dot(d,d)));
    vec3 tint=mix(vec3(1.,.585,.056),vec3(1.,.99,.88),min(1.,sparkle*2.));
    gl_FragColor=vec4(tint,min(1.,glow+sparkle));
   }`
 });
 const mesh=new T.Mesh(new T.PlaneGeometry(1.68,1.68),material);
 mesh.renderOrder=4;parent.add(mesh);mesh.visible=false;
 return mesh;
}

function cargo(scene,models,quality){
 const group=new T.Group();scene.add(group);
 const batches={},matrix=new T.Object3D(),soft=quality.map(contactMap()),hard=quality.map(contactMap(true));
 for(const id of ['A','Leaves','B','C','K','shadow']){
  const base=models.getObjectByName(id),shade=id==='shadow';
  const geometry=shade?new T.PlaneGeometry(1,1):base.geometry;
  const material=shade?new T.MeshBasicMaterial({map:soft,transparent:true,opacity:.87,depthWrite:false,toneMapped:false}):base.material;
  if(!shade)finishProp(id,material);
  const instances=batches[id]=new T.InstancedMesh(geometry,material,12);
  instances.instanceMatrix.setUsage(T.DynamicDrawUsage);instances.count=0;instances.frustumCulled=false;group.add(instances);
 }
 const put=id=>{const mesh=batches[id];matrix.updateMatrix();mesh.setMatrixAt(mesh.count++,matrix.matrix)};
 const objects=Object.values(batches);
 const gold=lightCard(group),returning=lightCard(group,true);
 const xs=new Float64Array(11),ys=new Float64Array(11),sizes=new Float64Array(11);
 const holder=i=>i===0||i===10;
 const slots=new Int8Array(5),hint=new Float32Array(3);
 slots[4]=10;
 function draw(layout,now,dt){
  const {shaft,rooms}=layout;
  for(const object of objects)object.count=0;
  batches.shadow.material.map=low?hard:soft;
  const sw=v.swap,age=Math.max(0,(now-v.impact)*.001);
  const wobble=v.reduced?0:Math.sin(age*31)*Math.exp(-age*9);
  const bounce=v.reduced?0:Math.exp(-age*17)*Math.sin(age*26);
  const rowSize=Math.min(.777,rooms.w*.268);
  const carSize=Math.min(.68,shaft.w*(v.double?.447:.72));
  const count=v.double?5:4;
  if(sw)for(let i=1;i<=3;i++)slots[i]=sw.floor*3+i;
  const halfGap=v.double?.219*shaft.w:0;
  xs[0]=shaft.x+halfGap;xs[10]=shaft.x-halfGap;
  ys[0]=ys[10]=1-v.lift-.37-.044*bounce;
  sizes[0]=sizes[10]=carSize;
  // Keep the hint on the instanced props only. Slot coordinates used for
  // moves, hit tests and undo always refer to the unshifted shelf.
  gold.visible=returning.visible=false;
  const glint=((now*.001+3.2)%5.45)-4.95;
  gold.material.uniforms.beat.value=v.reduced?0:Math.exp(-glint*glint*64);
  const canPreview=!v.reduced&&!v.moving;
  const approach=1-Math.exp(-28*dt);
  for(let f=0;f<3;f++){
   const target=f===v.preview?1:0;
   hint[f]=canPreview?hint[f]+(target-hint[f])*approach:0;
  }
  for(let i=1;i<=9;i++){
   xs[i]=rooms.x+((i-1)%3-1)*rooms.w*.254;
   ys[i]=1-Math.floor((i-1)/3)-.377;sizes[i]=rowSize;
  }
  for(let i=0;i<v.state.length;i++){
   const what=v.state[i];
   if(v.prize&&i===0)continue;
   let x=xs[i],y=ys[i],size=sizes[i],h=0,turn=0,compression=0,enter=0;
   const source=sw?slots.indexOf(i):-1;
   if(source>=0&&source<count){
    const target=(source+(sw.back?count-1:1))%count,j=slots[target],out=sw.back?target===3:source===3;
    const p=out?sw.arc:sw.straight,lift=sw.direct?0:4*p*(1-p);
    x+=(xs[j]-x)*p;y+=(ys[j]-y)*p;size+=(sizes[j]-size)*p;
    h=out?lift*.55:.028*Math.sin(sw.phase*PI);enter=out?lift*.59:.085*Math.sin(sw.phase*PI);
    if(out)size*=1-.15*lift;
    turn=out?(sw.back?-.23:.23)*lift:-.078*sw.lean;compression=sw.compress;
   }
   if(!holder(i)){
    const amount=hint[Math.floor((i-1)/3)];
    x+=.055*amount;
    if(i%3===0)h+=.05*amount;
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
   if(what==='K'){
    gold.visible=true;gold.position.copy(matrix.position);
    gold.position.z+=.177*size;
    gold.rotation.z=turn;gold.scale.copy(matrix.scale);
   }
   if(i>0&&i<=9&&i%3===0&&!v.moving){
    const f=i/3-1;
    const focus=v.preview===f?(v.reduced?1:hint[f]):0;
    if(focus>.01&&f!==v.locked){
     returning.visible=true;
     const pastry=what==='C';
     returning.position.copy(matrix.position);
     returning.position.z+=size*.45;
     if(pastry)returning.position.y-=size*.178;
     returning.scale.set(size*1.03,size*(pastry?.685:1.026),size);
     returning.material.uniforms.beat.value=focus;
    }
   }
   if(what==='A'){
    matrix.rotation.z+=.105*wobble*(holder(i)?1:.63)+.35*turn;
    put('Leaves')
   }
  }
  for(const object of objects){
   object.visible=object.count>0;
   if(object.visible)object.instanceMatrix.needsUpdate=true;
  }
 }
 return draw
}
async function start(){
 if(!v||!window.WebGL2RenderingContext||!dialog||!machine||!kitty||!field)return;
 const gl=element.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'default',preserveDrawingBuffer:false});
 if(!gl)return;
 element.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback()},{signal});
 window.addEventListener('pagehide',e=>{if(!e.persisted)fallback()},{signal});
 renderer=new T.WebGLRenderer({canvas:element,context:gl,alpha:true,antialias:true});
 let shaderError=false;
 renderer.debug.onShaderError=(gl,p,vs,fs)=>{
  shaderError=true;console.warn('WebGL',gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs));
 };
 const [parcels,building,plush]=await loadParcels(),models=parcels.scene;if(broken)return;
 // One canvas and one environment, shared by four views. No per-object shadow maps.
 const scene=lighting(renderer),board=scene(),portrait=scene(),reward=scene(),sky=scene();
 const quality=createQuality(renderer,refresh);
 signal.addEventListener('abort',()=>{quality.dispose();scene.dispose()});
 const panels=scene(),signs=makeOrders(panels,models),doors=scene(),shutter=createShutter(),timer=makeTimer();
 doors.add(shutter.group);board.add(timer.group);
 const house=createHouse(building?.scene),cat=createCat(plush,{key:models.getObjectByName('K'),foley:v.foley}),pieces=cargo(board,models,quality),cam=camera(),catCam=camera(),keyCam=camera(),roofCam=camera();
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
 const fit=createFraming({cam,roofCam,catCam,keyCam,field,machine,kitty,house,element});
 for(const layer of [board,doors,portrait,reward,panels])quality.prepare(layer);
 let roof,roofNode,width=1,height=1,layout,catBox,rect,boardBox,signBox,modeStart=0,elapsed=0,mx=0,my=0;
 const flash=[0,0,0],focusPose={},emptyPose={};
 function viewport(b,pad=0){
  const left=b.left-rect.left,bottom=rect.bottom-b.bottom;
  renderer.setViewport(left,bottom,b.width,b.height);
  const over=b===boardBox&&!v.swap?b.height*.21/1.21:0;
  renderer.setScissor(left-pad,bottom-pad,b.width+2*pad,b.height+2*pad-over);
  renderer.clearDepth()
 }
 function measure(mode,host){
  dirty=false;
  const m=fit.measure(mode,host);
  if(!m){dirty=true;return}
  ({width,height,layout,catBox,rect,boardBox,signBox}=m);
  if(mode==='play')signs.measure($('#rooms'),layout.u,signBox.width);
  quality.resize(width,height);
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
   lastMode=mode;modeStart=now;dirty=true;quality.restart();
   embedded.classList.toggle('webgl',mode==='play');
   embedded.classList.toggle('cat-gl',mode==='portrait'||mode==='play');
   embedded.classList.toggle('roof-gl',mode==='roof');
  }
  const host=mode==='play'?machine:mode==='roof'?$('.ter-roof'):$('#perch');
  if(!host)return;
  if(mode==='roof'&&!roof){
   roof=createRoof(gray=>createCat(plush,{gray,foley:v.foley}),v.foley);sky.add(roof.group);quality.prepare(sky);
  }
  if(mode==='roof'&&host!==roofNode){
   roofNode?.removeEventListener('click',tapRoof);
   roofNode=host;
   host.addEventListener('click',tapRoof);
  }
  if(!reduced&&now-modeStart>500&&quality.sample(dt))dirty=true;
  low=quality.stats.low;
  if(dirty||element.parentNode!==host||(!reduced&&mode!=='play'&&now-modeStart<490))measure(mode,host);
  if(!rect||dirty){wake();return}
  const [tx,ty]=v.tilt;mx=reduced?0:mx+(tx-mx)*(1-Math.exp(-9*d));my=reduced?0:my+(ty-my)*(1-Math.exp(-9*d));
  renderer.info.reset();
  renderer.setScissorTest(false);renderer.clear();renderer.setScissorTest(true);
  if(mode==='play'){
   viewport(boardBox);
   const age=Math.max(0,(now-v.impact)*.001);
   const impact=reduced?0:Math.exp(-age*14)*Math.max(0,Math.sin(age*26));
   for(let i=0;i<3;i++)flash[i]=reduced?0:Math.max(0,1-(now-v.flash[i])/740);
   house.update({time:elapsed,dt:d,carY:1-v.lift,double:v.double,done:v.done,flash,impact,reduced,low});
   pieces(layout,now,d);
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
   signs.update(v.done,flash);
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
   let pose=v.pose||emptyPose;
   if(tracking&&v.pose){
    // A stacked balcony sits above the three storeys. Keep the vertical
    // direction readable in the lift's own local frame.
    pose=Object.assign(focusPose,v.pose);
    pose.sightY=pose.neckY=clamp(-1,v.lift-1,1);
   }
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
  quality.end(mode);
  if(!reduced||v.moving||now-modeStart<500)wake()
 }
 function tapRoof(e){
  const b=box(roofNode);
  const x=((e.clientX-b.left)/b.width-.5)*fit.roofWidth;
  const y=(.5-(e.clientY-b.top)/b.height)*fit.roofHeight;
  if(roof.tap(x,y,roofCam.position.z))wake();
 }
 function tick(t){try{render(t)}catch(err){fallback(err)}}
 function wake(){
  if(!frame&&!broken&&!document.hidden)frame=requestAnimationFrame(tick);
 }
 function refresh(){dirty=true;wake()}
 const observer=new ResizeObserver(refresh);
 for(const el of [machine,field,dialog,kitty,$('.rack'),$('.speech'),$('#shaft'),$('#stage')]){
  if(el)observer.observe(el);
 }
 const changes=new MutationObserver(refresh);
 changes.observe(dialog,{attributes:true,attributeFilter:['class','open'],childList:true});
 const passive={passive:true,signal};
 window.addEventListener('resize',refresh,passive);
 window.addEventListener('rkresize',refresh,passive);
 window.visualViewport?.addEventListener('resize',refresh,passive);
 document.addEventListener('visibilitychange',()=>{last=0;quality.restart();refresh()},{signal});
 matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change',refresh,{signal});
 T.DefaultLoadingManager.onLoad=refresh;
 signal.addEventListener('abort',()=>{
  observer.disconnect();changes.disconnect();roofNode?.removeEventListener('click',tapRoof);
  if(T.DefaultLoadingManager.onLoad===refresh)T.DefaultLoadingManager.onLoad=undefined;
 });
 window.diorama={
  refresh,roof:refresh,catchAt,hugAt,stats:quality.stats,
  get framing(){return fit.stats},
  react(name){if(!v.reduced||name==='reset')cat.react(name);wake()},
  guest(bit){roof?.callGuest(bit);wake()},
  get motion(){return lastMode==='roof'?roof?.motion:cat.motion},
  get caught(){return cat.heldKey.visible},
  get active(){return !broken&&embedded.classList.contains('cat-gl')}
 };
 wake()
}
start().catch(fallback).finally(()=>{if(!window.diorama)embedded.classList.remove('plush-loading')});
