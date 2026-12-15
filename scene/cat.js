// Plush • WebGL 2. The balcony, rooftop and Dymok use one set of buffers and
// textures. Every actor gets its own armature, morph values and animation clock.
import * as T from './three.js';
import {finishProp} from './finish.js?v=24';

const clamp=x=>Math.max(0,Math.min(x,1));
const loops=new Set(['idle_balcony','rooftop_sleep','victory_hold_loop','state_tense']);
const cues={
 react_order_done:[[12,'joy']],react_undo_fail:[[15,'sigh']],rooftop_interact:[[18,'meow']],
 victory_catch_key:[[12,'leap'],[21,'key'],[30,'touchdown']]
};
const fps=30,blend=.24;
export const catchAt=21/fps, hugAt=46/fps;

// Mesh.clone() alone shares the source's skeleton. Rebind each joint by
// identity, keeping shared geometry and inverse bind transforms read-only.
function cloneRig(source){
 const group=source.clone(true),copies=new Map(),skins=[];
 function pair(a,b){
  copies.set(a,b);
  if(a.isSkinnedMesh)skins.push(a);
  a.children.forEach((child,i)=>pair(child,b.children[i]));
 }
 pair(source,group);
 const skeletons=new Map();
 for(const mesh of skins){
  const sourceSkin=mesh.skeleton;
  if(!skeletons.has(sourceSkin)){
   const bones=sourceSkin.bones.map(node=>copies.get(node));
   skeletons.set(sourceSkin,new T.Skeleton(bones,sourceSkin.boneInverses));
  }
  copies.get(mesh).bind(skeletons.get(sourceSkin),mesh.bindMatrix);
 }
 return group;
}

// Keep PBR lighting and the model's tangent-space normal map. Only the coat
// picks up a warm grazing reflection. No extra meshes or postprocessing.
export function finishCat(mesh,gray=false){
 if(!mesh.isSkinnedMesh)return;
 mesh.frustumCulled=false;
 const material=mesh.material=mesh.material.clone();
 const eyes=material.name==='Mat_Plush_Eyes';
 material.envMapIntensity=eyes?.034:.76;
 material.customProgramCacheKey=()=>'plush-rig-'+(eyes?'eyes':'coat')+(gray?'-smoke':'');
 material.onBeforeCompile=shader=>{
  // A closing eyelid covers the corneal highlights. Read the same weights the
  // GPU uses for deformation, so an asymmetric wink only shades one eye.
  if(eyes){
   const {blink_L,blink_R,eyes_happy,eyes_sleep}=mesh.morphTargetDictionary;
   const lid='varying float plushLid;\n';
   shader.vertexShader=lid+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    plushLid=0.;
    #ifdef USE_MORPHTARGETS
     plushLid=(position.x>0.?morphTargetInfluences[${blink_L}]:morphTargetInfluences[${blink_R}])
       +morphTargetInfluences[${eyes_happy}]+morphTargetInfluences[${eyes_sleep}];
    #endif
   `);
   shader.fragmentShader=lid+shader.fragmentShader;
  }
  if(gray)shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 c=diffuseColor.rgb;
   float l=dot(c,vec3(.28,.58,.14));
   float warm=smoothstep(.035,.22,c.r-c.b);
   vec3 smoke=mix(vec3(.052,.049,.103),vec3(.75,.827,.965),l);
   diffuseColor.rgb=mix(c,smoke,${eyes?'warm*.68':'warm'});
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',(eyes?`
   outgoingLight-=.90*reflectedLight.directSpecular;
   // r170 uses scene.environmentIntensity (.38) for inherited maps,
   // ignoring material.envMapIntensity. Limit the reflected softboxes too.
   outgoingLight-=.91*reflectedLight.indirectSpecular;
   outgoingLight=mix(outgoingLight,vec3(.047,.012,.011),smoothstep(.43,.92,plushLid));
  `:`
   float edge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
   float velvet=smoothstep(.67,.81,roughnessFactor);
   float lamp=clamp(.5+normal.y*.54+.18*normal.x,0.,1.);
   outgoingLight+=velvet*edge*edge*(.10+.72*lamp)*vec3(.93,.49,.18);
  `)+'\n#include <opaque_fragment>');
 };
 return material;
}

export function dressKey(source,socket){
 const key=source.clone();
 key.name='Plush_Key';
 key.material=finishProp('K',source.material.clone());
 key.material.emissive.setRGB(.115,.044,.003);
 key.position.set(0,0,0);key.scale.setScalar(.36);key.rotation.set(0,0,-.73);
 socket.add(key);
 return key;
}

export function createCat(gltf,{gray=false,key=null,foley=()=>{}}={}){
 const group=cloneRig(gltf.scene);
 const node=name=>group.getObjectByName(name);
 const sockets={head:node('Socket_Head'),face:node('Socket_Face'),neck:node('Socket_Neck'),key:node('Socket_Key_Paws')};
 const face=[];
 group.traverse(object=>{
  if(!object.isSkinnedMesh)return;
  finishCat(object,gray);
  const {morphTargetDictionary:dict,morphTargetInfluences:values}=object;
  if(values)face.push({dict,values,base:values.slice()});
 });
 const heldKey=key?dressKey(key,sockets.key):null;
 if(heldKey)heldKey.visible=false;
 const mixer=new T.AnimationMixer(group);
 const actions=new Map(gltf.animations.map(clip=>{
  const action=mixer.clipAction(clip);
  if(!loops.has(clip.name)){
   action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;
  }
  return [clip.name,action];
 }));
 const joints=['Neck','Head','Eye_L','Eye_R'].map(name=>{
  const bone=node(name);
  return {bone,base:bone.quaternion.clone()};
 });
 const turn=new T.Quaternion(),euler=new T.Euler();
 let current=null,clip='',mode='',queued='',once=false,reduced=false,overlay=false;
 let idle=0,variation=0,arrived=-1,look=0,wink=2,swat=false;
 const target={neckX:0,neckY:0,sightX:0,sightY:0};
 const live=new Set();
 function play(name,fade=blend){
  const next=actions.get(name)||actions.get('idle_balcony');
  if(fade&&next===current&&(!once||next.time<next.getClip().duration-.27))return;
  const from=current;
  if(!fade||!from){
   mixer.stopAllAction();live.clear();
  }else{
   // Preserve the actual contribution of interrupted fades. A rapid sequence
   // of move inputs should never bring back an old action at full weight.
   for(const a of live){
    if(a===next||a===from)continue;
    a.setEffectiveWeight(a.getEffectiveWeight()).fadeOut(fade);
   }
  }
  next.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).play();
  if(fade&&from&&from!==next){
   from.setEffectiveWeight(from.getEffectiveWeight()).crossFadeTo(next,fade,false);
  }
  live.add(next);current=next;clip=next.getClip().name;once=!loops.has(clip);
  idle=0;
 }
 function advance(delta){
  const previous=current.time;
  mixer.update(delta);
  for(const a of live)if(a!==current&&!a.enabled){a.stop();live.delete(a)}
  if(!reduced&&cues[clip]){
   for(const [frame,id] of cues[clip])if(previous<frame/fps&&current.time>=frame/fps)foley(id);
  }
 }
 function react(name){
  if(name==='reset'){mode='';queued='';idle=0;arrived=-1;look=0;return}
  if(name==='wink'){wink=0;return}
  // A queued floor input may arrive in the very same frame as a delivered
  // order. Let the happy beat land; the procedural gaze still follows the lift.
  if(name==='move'||name.startsWith('look_floor_')){
   idle=0;
   if(queued.startsWith('react_')||(clip==='react_order_done'&&current.time<.43))return;
   if(name==='move'){
    if(once&&clip.startsWith('idle_'))queued='idle_balcony';
    return;
   }
  }
  queued=name;
 }
 function clearOverlay(){
  if(!overlay)return;
  for(const {bone,base} of joints)bone.quaternion.copy(base);
  for(const {values,base} of face)for(let i=0;i<values.length;i++)values[i]=base[i];
  overlay=false;
 }
 function overlayGaze(dt,pose,free){
  // Always save, then restore, the actual pose of the mixer. Tracks can be
  // sparse and the mixer skips identical samples on adjacent frames.
  let open=1;
  const smile=wink<.42?Math.sin(Math.PI*wink/.42)**2:0;
  const speech=free&&pose.m>=0&&pose.m<.58?.32*Math.sin(Math.PI*pose.m/.58)**2*(.65-.35*Math.cos(23*pose.m)):0;
  for(const {values,dict,base} of face){
   for(let i=0;i<values.length;i++)base[i]=values[i];
   if(smile)values[dict.eyes_happy]*=1-.91*smile;
   const shut=Math.max(values[dict.eyes_sleep],values[dict.eyes_happy],values[dict.blink_L],values[dict.blink_R]);
   const amount=clamp(1-shut);
   if(smile)values[dict.blink_R]+=smile*amount;
   // The eye nearest the eyepiece stays open. Close the far eye gradually.
   if(pose.telescope)values[dict.blink_L]+=pose.telescope*.97*amount;
   if(speech)values[dict.mouth_open_meow]+=speech*(1-values[dict.mouth_open_meow]);
   open=Math.min(open,amount*(1-smile));
  }
  wink+=dt;
  const attend=free&&!['idle_look_around','idle_groom_stretch','rooftop_interact','react_undo_fail'].includes(clip);
  look+=((attend?1:0)-look)*(1-Math.exp(-dt*12));
  const focus=look*open;
  // Smooth screen-space discontinuities when the pointer yields to the
  // elevator. Eyes respond before the neck; neither can overrun the eyelid.
  for(const axis in target){
   const value=Math.max(-1,Math.min(1,pose[axis]||0));
   target[axis]+=(value-target[axis])*(1-Math.exp(-dt*(axis[0]==='n'?19:37)));
  }
  const x=target.neckX,y=target.neckY;
  for(let i=0;i<joints.length;i++){
   const {bone,base}=joints[i];base.copy(bone.quaternion);
   if(i===0)euler.set(.022*y*look,.045*x*look,0,'YXZ');
   if(i===1)euler.set(.043*y*look+.052*smile,.096*x*look,.068*smile-.019*x*look,'YXZ');
   if(i>=2)euler.set(.077*target.sightY*focus,.077*target.sightX*focus,0,'YXZ');
   bone.quaternion.multiply(turn.setFromEuler(euler));
  }
  overlay=true;
 }
 function update({dt=0,reduced:still=false,mode:view='play',pose={},urgent=false,flight=-1}={}){
  clearOverlay();
  const hold=view==='portrait',asleep=view==='sleep',catching=flight>=0&&!still;
  const home=hold?'victory_hold_loop':asleep?'rooftop_sleep':urgent?'state_tense':'idle_balcony';
  if(!current||mode!==view||still!==reduced){
   const bedtime=!still&&!reduced&&((view==='sleep'&&mode==='roof')||(view==='roof'&&mode==='sleep'));
   if(!hold||clip!=='victory_hold_loop'||still!==reduced)play(home,bedtime?.30:0);
   mode=view;reduced=still;arrived=-1;look=0;wink=2;
  }
  if(heldKey)heldKey.visible=hold||catching&&flight>=catchAt;
  if(still){
   queued='';advance(0);return;
  }
  if(catching){
   if(arrived<0){play('victory_catch_key');arrived=0}
   // The whole arc and the skeleton run on one clock. Preserve the exact
   // attachment and landing frames even across a slow WebGL frame.
   if(arrived<hugAt&&flight>=hugAt){
    advance(hugAt-arrived);arrived=hugAt;play('victory_hold_loop');
   }
   advance(Math.max(0,flight-arrived));arrived=flight;queued='';
  }else{
   arrived=-1;
   if(!hold&&queued)play(queued,asleep?.30:blend);
   else if((once&&current.time>=current.getClip().duration-blend)||(!once&&home!==clip))play(home,asleep?.30:blend);
   queued='';
   if(!hold&&!asleep&&clip==='idle_balcony'){
    idle+=dt;
    if(idle>(gray?9.6:6.2)&&!pose.attentive)play(variation++%2?'idle_groom_stretch':'idle_look_around');
   }
   if(!hold&&!asleep&&pose.anticipate>.20&&!swat&&!urgent&&!once)play('rooftop_interact');
   swat=pose.anticipate>.20;
   advance(dt);
  }
  overlayGaze(dt,pose,!asleep&&!hold&&(!catching||flight<.2));
 }
 return {group,update,react,sockets,heldKey,get motion(){return clip}};
}
