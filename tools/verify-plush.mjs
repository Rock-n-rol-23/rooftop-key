// Offline acceptance test for the shipped character, using the game's own
// Three r170 bundle and the Draco decoder from npm. Run with Node 20+.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import draco from 'draco3dgltf';
import * as T from '../scene/three.js';

assert.equal(T.REVISION,'170');
const d=await draco.createDecoderModule();
// Node has no Worker/Image. Replace only the transport, use real Draco
// attribute IDs, glTF component types and the original GLTFLoader parser.
const loader=new T.GLTFLoader().setDRACOLoader({
  preload(){},
  decodeDracoFile(bytes,done,ids,types){
    const dec=new d.Decoder(), mesh=new d.Mesh(), out=new T.BufferGeometry();
    function copy(C,n,fn){
      const size=n*C.BYTES_PER_ELEMENT, p=d._malloc(size);
      try { fn(p,size);return new C(d.HEAPU8.buffer,p,n).slice() }
      finally { d._free(p) }
    }
    try{
      const status=dec.DecodeArrayToMesh(new Int8Array(bytes),bytes.byteLength,mesh);
      assert.ok(status.ok(),status.error_msg());
      for(const [name,id] of Object.entries(ids)){
        const attr=dec.GetAttributeByUniqueId(mesh,id), size=attr.num_components();
        const C=globalThis[types[name]], type=d['DT_'+types[name].replace('Array','').toUpperCase()];
        const arr=copy(C,mesh.num_points()*size,(p,n)=>dec.GetAttributeDataArrayForAllPoints(mesh,attr,type,n,p));
        out.setAttribute(name,new T.BufferAttribute(arr,size));
      }
      out.setIndex(new T.BufferAttribute(copy(Uint32Array,mesh.num_faces()*3,(p,n)=>dec.GetTrianglesUInt32Array(mesh,n,p)),1));
      done(out);
    }finally{ d.destroy(mesh);d.destroy(dec) }
  }
}).register(p=>({
  name:'EXT_texture_webp',
  async loadTexture(i){
    const tex=p.json.textures[i].extensions.EXT_texture_webp;
    const src=p.json.images[tex.source];
    const buf=Buffer.from(await p.getDependency('bufferView',src.bufferView));
    assert.equal(buf.toString('ascii',8,12),'WEBP');
    // No rasterization in this test. Read the actual VP8/VP8L/VP8X size.
    const kind=buf.toString('ascii',12,16);
    const [w,h]=kind==='VP8L'?[1+(buf.readUInt16LE(21)&16383),1+((buf.readUInt32LE(21)>>>14)&16383)]:
      kind==='VP8X'?[1+buf.readUIntLE(24,3),1+buf.readUIntLE(27,3)]:[buf.readUInt16LE(26)&16383,buf.readUInt16LE(28)&16383];
    assert.deepEqual([w,h],[1024,1024]);
    return new T.Texture({width:w,height:h});
  }
}));
async function read(name){
  const file=readFileSync(new URL('../scene/plush/'+name+'.glb',import.meta.url));
  return loader.parseAsync(new Uint8Array(file).buffer,'');
}

const expected={
  idle_balcony:[4,6],idle_look_around:[2,2.5],idle_groom_stretch:[2.5,3.5],
  look_floor_up:[1,1],look_floor_down:[1,1],react_order_done:[1,1.2],state_tense:[2,3],
  react_undo_fail:[1.2,1.5],react_hint:[1,1.2],victory_catch_key:[2,2.4],
  victory_hold_loop:[3,4],rooftop_sleep:[5,6],rooftop_interact:[1.5,2]
};
const names='blink_L blink_R eyes_happy eyes_sleep eyes_wide brows_curious brows_sad mouth_smile mouth_open_meow'.split(' ');
const {scene,animations,parser:{json}}=await read('plush_prod');
for(const ext of ['KHR_draco_mesh_compression','EXT_texture_webp'])assert.ok(json.extensionsRequired.includes(ext),ext);
assert.equal(json.skins[0].name,'Armature_Plush');
const cues={victory_catch_key:[12,21,30],react_order_done:[12],react_undo_fail:[15],rooftop_interact:[18]};
const byName=name=>scene.getObjectByName(name);
const body=[byName('Plush_Mesh'),byName('Plush_Eyes')];
const bones=body[0].skeleton.bones;
assert.ok(bones.length>=25&&bones.length<=40);
assert.deepEqual(body.map(o=>o.material.name),['Mat_Plush_Body','Mat_Plush_Eyes']);
for(const o of body){
  assert.ok(o.isSkinnedMesh&&o.material.isMeshStandardMaterial);
  for(const slot of ['map','aoMap','normalMap','roughnessMap','metalnessMap'])assert.ok(o.material[slot]?.isTexture,slot);
  assert.deepEqual(Object.keys(o.morphTargetDictionary),names);
  const {skinWeight:w,skinIndex:b}=o.geometry.attributes;
  assert.equal(w.itemSize,4);
  for(let i=0;i<w.count;i++){
    assert.ok(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<.0001,'weights');
    for(let k=0;k<4;k++)assert.ok(b.getComponent(i,k)<bones.length,'bone index');
  }
}
for(const key of ['Head','Neck','Face','Key_Paws']){
  const s=byName('Socket_'+key);
  assert.ok(s?.isBone&&s.quaternion.w===1&&s.scale.toArray().every(x=>x===1),key);
}
const rest=new T.Box3().setFromObject(scene,true);
assert.ok(Math.abs(rest.min.y)<.0001&&Math.abs(rest.max.y-1)<.0001,'Pivot and sitting height');
for(const name of names)assert.ok(body.some(o=>o.geometry.morphAttributes.position[o.morphTargetDictionary[name]].array.some(x=>x!==0)),name);
const cap=(await read('accessory_test')).scene;
byName('Socket_Head').add(cap);
const hat=[];cap.traverse(o=>{if(o.isMesh)hat.push(o)});
const tris=list=>list.reduce((n,o)=>n+o.geometry.index.count/3,0);
assert.ok(tris(body)>=4000&&tris(body)<=8000&&tris(hat)>0&&tris(body)+tris(hat)<=10000,'triangle budget');
const wanted=process.argv.includes('--slice')?['idle_balcony','victory_catch_key']:Object.keys(expected);
assert.deepEqual(animations.map(c=>c.name).sort(),wanted.sort());

const mixer=new T.AnimationMixer(scene), point=new T.Vector3();
// Same perspective and pivot offset as the balcony camera. The viewer
// uses an orthographic orbit around x = -.033, with a wider frame for sleep.
const projectDistance=1.34/(2*Math.tan(Math.PI/12));
let radius2=0;
function expand(objects,box){
  for(const o of objects)for(let i=0;i<o.geometry.attributes.position.count;i++){
    o.getVertexPosition(i,point).applyMatrix4(o.matrixWorld);
    radius2=Math.max(radius2,(point.x+.033)**2+point.z**2);
    const k=projectDistance/(projectDistance-point.z);
    point.x=(point.x+.04)*k;point.y=(point.y-.5)*k;
    box.expandByPoint(point);
  }
}
function grip(){
  const pos=name=>byName(name).getWorldPosition(new T.Vector3());
  const key=pos('Socket_Key_Paws'),l=pos('Wrist_L'),r=pos('Wrist_R');
  const across=l.clone().sub(r), along=key.clone().sub(r).dot(across)/across.lengthSq();
  const delta=key.distanceTo(l.lerp(r,.5));
  assert.ok(along>.3&&along<.7&&delta<.15,'Key not centered between wrists');
  return delta;
}
const rounded=x=>Number(x.toFixed(4));
const limits=b=>[b.min.x,b.max.x,b.min.y,b.max.y].map(rounded);
let samples=0;
for(const [i,clip] of animations.entries()){
  const id=clip.name,{loop,events,fps}=json.animations[i].extras;
  const [min,max]=expected[id],frames=Math.round(clip.duration*fps);
  assert.ok(fps===30&&clip.duration>=min-1e-5&&clip.duration<=max+1e-5,id);
  if(cues[id])assert.deepEqual(events.map(e=>e.frame),cues[id],id+' sound frames');
  for(const tr of clip.tracks){
    assert.ok(byName(tr.name.split('.')[0]),tr.name);
    assert.ok(tr.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline,tr.name);
    assert.ok(tr.times.length===frames+1&&tr.times.every((time,j)=>Math.abs(time-j/30)<1e-5),tr.name);
    const n=tr.getValueSize(), v=tr.values;
    if(loop)assert.deepEqual(v.slice(0,n),v.slice(-n),'Open seam or tangent '+id+' / '+tr.name);
  }
  const action=mixer.clipAction(clip).setLoop(T.LoopOnce,1);
  action.clampWhenFinished=true;action.reset().play();
  const bare=new T.Box3(), dressed=new T.Box3(),caught=events.find(e=>e.name==='catch')?.frame;
  let gap=0;radius2=0;
  // Include every interpolated half-frame as well as the 30 Hz samples.
  for(let f=0;f<=2*frames;f++){
    mixer.setTime(f/60);scene.updateMatrixWorld(true);
    for(const mesh of body)assert.ok(mesh.morphTargetInfluences.every(v=>v>=-1e-5&&v<=1.00001),id);
    for(const bone of bones)assert.ok(bone.matrixWorld.elements.every(Number.isFinite),id);
    expand(body,bare);expand(hat,dressed);samples++;
    if(id==='victory_hold_loop'||f===caught*2)gap=Math.max(gap,grip());
  }
  action.stop();dressed.union(bare);
  assert.ok(limits(dressed).every(x=>Math.abs(x)<1.5)&&bare.max.z<1.5&&bare.min.z>-1.5,'Invalid pose '+id);
  assert.ok(radius2<.71**2,'Outside the viewer '+id);
  if(id!=='rooftop_sleep'){
    assert.ok(bare.min.x>-.555&&bare.max.x<.555&&bare.min.y>-.59&&bare.max.y<.634,'Balcony crop '+id);
  }
  if(id==='victory_catch_key')assert.ok(gap>0,'Missing catch frame');
  if(process.argv.includes('--bounds'))console.log(id,limits(bare),limits(dressed),'r='+rounded(Math.sqrt(radius2)),gap?'key '+rounded(gap):'');
}
console.log('PASS Three r'+T.REVISION,animations.length+' clips,',samples+' poses,',bones.length+' joints,',tris(body)+' + '+tris(hat)+' triangles');
