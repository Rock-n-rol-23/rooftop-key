// Bake the rig, PBR maps and animation performances. Run with Node from any cwd.
// node tools/export-plush.mjs --validate
import {strict as assert} from 'node:assert';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {BufferGeometry,BufferAttribute,Vector3} from 'three';
import {Document,NodeIO} from '@gltf-transform/core';
import {EXTTextureWebP,KHRDracoMeshCompression} from '@gltf-transform/extensions';
import draco from 'draco3dgltf';
import {makeClips,fps} from './clips.mjs';

const file = path => new URL(path,import.meta.url);
const assets = name => file('../scene/plush/'+name);
const {joints}=JSON.parse(readFileSync(file('rig.json')));
const {meshes,shapes,accessory}=JSON.parse(readFileSync(file('geometry.json')));
const clips=makeClips(joints);
const validate=process.argv.includes('--validate');
const validator=validate?createRequire(import.meta.url)('gltf-validator'):null;
const io=new NodeIO().registerExtensions([EXTTextureWebP,KHRDracoMeshCompression]).registerDependencies({
  'draco3d.encoder':await draco.createEncoderModule(),
  'draco3d.decoder':await draco.createDecoderModule()
});

function normalize3(values){
  const out=Float32Array.from(values);
  for(let i=0;i<out.length;i+=3){
    const len=Math.hypot(out[i],out[i+1],out[i+2]);
    assert.ok(len>1e-9,'Undefined normal at vertex '+i/3);
    for(let k=0;k<3;k++)out[i+k]/=len;
  }
  return out;
}

// Freeze the tangent frame before quantization. Don't split UV seams or
// reindex after binding the skin. At a texture pole use any orthogonal axis.
function tangents(prim){
  const geometry=new BufferGeometry().setIndex(new BufferAttribute(prim.getIndices().getArray(),1));
  for(const [slot,semantic] of [['position','POSITION'],['normal','NORMAL'],['uv','TEXCOORD_0']]){
    const a=prim.getAttribute(semantic);
    geometry.setAttribute(slot,new BufferAttribute(a.getArray(),a.getElementSize()));
  }
  geometry.computeTangents();
  const {normal,tangent}=geometry.attributes;
  const n=new Vector3(),v=new Vector3();
  for(let i=0;i<normal.count;i++){
    n.fromBufferAttribute(normal,i);v.fromBufferAttribute(tangent,i);
    if(!(v.lengthSq()>.99)||Math.abs(n.dot(v))>.001){
      if(Math.abs(n.y)<.95)v.set(0,1,0);else v.set(1,0,0);
      v.cross(n).normalize();tangent.setXYZW(i,v.x,v.y,v.z,1);
    }
  }
  return tangent.array;
}

// Signed roundoff in four independently quantized weights can pull a vertex
// off the surface. Assign the residual to the dominant influence instead.
function packWeights(m){
  const ids=new Uint8Array(m.joints.length), w=new Uint16Array(m.weights.length);
  assert.equal(w.length, m.pos.length/3*4);
  assert.equal(ids.length,w.length);
  for(let i=0;i<w.length;i+=4){
    const entries=new Map();
    for(let k=i;k<i+4;k++){
      const b=m.joints[k],weight=m.weights[k];
      assert.ok(Number.isInteger(b)&&joints[b]&&weight>=0&&weight<=1.00001,'Bad influence '+k);
      if(weight>0)entries.set(b,(entries.get(b)||0)+weight);
    }
    const influences=[...entries].sort((a,b)=>b[1]-a[1]);
    const sum=influences.reduce((n,p)=>n+p[1],0);
    assert.ok(Math.abs(sum-1)<.0001,'Unnormalized weights on vertex '+i/4+' of '+m.name);
    let pending=65535;
    influences.forEach(([b,v],k)=>{
      const q=Math.round(65535*v/sum);
      if(q){ids[i+k]=b;w[i+k]=q;pending-=q}
    });
    w[i]+=pending;
  }
  return {ids,w};
}

function indicesFor(m){
  const out=[];
  for(const face of m.faces){
    assert.ok(face.length===3||face.length===4,'Only triangles and quads can be baked');
    assert.ok(face.every(i=>Number.isInteger(i)&&i>=0&&i<m.pos.length/3));
    const [a,b,c,d]=face;
    out.push(a,b,c);
    if(face.length===4)out.push(a,c,d);
  }
  return new Uint16Array(out);
}

// glTF packs each sample as derivative-in / value / derivative-out. The
// derivatives are per second. Wrap tangent estimates over loop seams and use
// a monotone cubic for blend shape weights, which may never overshoot [0,1].
function spline(track,n,loop){
  const {path,values}=track, stride=values.length/n;
  assert.equal(stride,({rotation:4,translation:3,scale:3,weights:shapes.length})[path]);
  const data=new Float32Array(values.length*3);
  for(let i=0;i<n;i++){
    const a=i?i-1:n-2, b=i<n-1?i+1:1;
    let projection=0;
    for(let k=0;k<stride;k++){
      const idx=i*stride+k, v=values[idx],d0=v-values[a*stride+k],d1=values[b*stride+k]-v;
      if(loop&&i===n-1)assert.ok(Math.abs(v-values[k])<1e-5,'Open seam on '+track.node);
      let slope=(d0+d1)*.5;
      if(path==='weights')slope=d0*d1<=0?0:2*d0*d1/(d0+d1);
      if(!loop&&(i===0||i===n-1))slope=0;
      if(Math.abs(slope)<1e-12)slope=0;
      const p=i*3*stride+k;
      data[p]=data[p+2*stride]=slope*fps;
      data[p+stride]=v;
      projection+=v*slope*fps;
    }
    if(path==='rotation'){
      // Keep the tangent on the unit quaternion's tangent plane.
      for(let k=0;k<4;k++){
        const p=i*12+k;
        data[p]=data[p+8]=data[p]-projection*data[p+4];
      }
    }
  }
  assert.ok(data.every(Number.isFinite),'Non-finite track '+track.node+'/'+path);
  if(loop)data.copyWithin(data.length-stride*3,0,stride*3);
  return data;
}

function bakeClips(doc,acc,nodes){
  const times=new Map(),outputs=new Map();
  for(const clip of clips){
    const n=Math.round(clip.duration*fps)+1;
    if(!times.has(n))times.set(n,acc('SCALAR',Float32Array.from({length:n},(_,i)=>i/fps)));
    const anim=doc.createAnimation(clip.name).setExtras({fps,loop:clip.loop,events:clip.events||[]});
    const samplers=new Map();
    for(const track of clip.tracks){
      const {path,node,values}=track;
      assert.ok(nodes.has(node),'Unknown animated node '+node);
      const type=path==='weights'?'SCALAR':path==='rotation'?'VEC4':'VEC3';
      const stride=values.length/n;
      const bind=path==='weights'?shapes.map(()=>0):path==='rotation'?[0,0,0,1]
        :path==='scale'?[1,1,1]:nodes.get(node).getTranslation();
      if(values.every((v,k)=>Math.abs(v-bind[k%stride])<1e-9))continue;
      const data=spline(track,n,clip.loop);
      const hash=type+createHash('sha256').update(data).digest('hex');
      if(!outputs.has(hash)){
        // Idle intervals and blinks have many exact zeros. Sparse CUBICSPLINE
        // outputs keep every frame and both tangents, even for held bones.
        outputs.set(hash,acc(type,data,true));
      }
      const output=outputs.get(hash);
      if(!samplers.has(output)){
        const s=doc.createAnimationSampler().setInput(times.get(n)).setOutput(output).setInterpolation('CUBICSPLINE');
        anim.addSampler(s);
        samplers.set(output,s);
      }
      const targets=path==='weights'?meshes.map(m=>m.name):[node];
      for(const target of targets){
        anim.addChannel(doc.createAnimationChannel().setTargetNode(nodes.get(target))
          .setTargetPath(path).setSampler(samplers.get(output)));
      }
    }
    assert.ok(anim.listChannels().length,'No nontrivial animation in '+clip.name);
  }
}

function build(capOnly){
  const doc=new Document(),buf=doc.createBuffer(),scene=doc.createScene(capOnly?'Plush_Accessory':'Plush');
  doc.getRoot().setDefaultScene(scene);
  doc.createExtension(EXTTextureWebP).setRequired(true);
  const map=name=>doc.createTexture(name).setImage(new Uint8Array(readFileSync(assets(name+'.webp')))).setMimeType('image/webp');
  const color=map('BaseColor'),normal=map('Normal'),orm=map('ORM');
  const nodes=new Map();
  const acc=(type,array,compact=false)=>{
    const result=doc.createAccessor().setType(type).setArray(array).setBuffer(buf);
    if(compact){
      const stride=result.getElementSize();
      let nonzero=0;
      for(let k=0;k<array.length;k+=stride){
        for(let j=k;j<k+stride;j++)if(array[j]!==0){nonzero++;break}
      }
      result.setSparse(nonzero<=result.getCount()/2);
    }
    return result;
  };
  let skin;
  if(!capOnly){
    skin=doc.createSkin('Armature_Plush');
    const inverse=[];
    const rest=new Map();
    for(const {name,parent,p} of joints){
      const bone=doc.createNode(name);
      if(parent){
        nodes.get(parent).addChild(bone);
        bone.setTranslation(p.map((v,i)=>v-rest.get(parent)[i]));
      }else{
        assert.equal(name,'Root');assert.deepEqual(p,[0,0,0]);
        scene.addChild(bone);skin.setSkeleton(bone);
      }
      rest.set(name,p);nodes.set(name,bone);
      skin.addJoint(bone);
      inverse.push(1,0,0,0, 0,1,0,0, 0,0,1,0, -p[0],-p[1],-p[2],1);
    }
    skin.setInverseBindMatrices(acc('MAT4',Float32Array.from(inverse)));
  }
  for(const m of (capOnly?[accessory]:meshes)){
    const mat=doc.createMaterial(m.material).setBaseColorTexture(color).setNormalTexture(normal)
      .setMetallicRoughnessTexture(orm).setOcclusionTexture(orm).setRoughnessFactor(1).setMetallicFactor(1);
    assert.equal(m.pos.length,m.norm.length);
    assert.equal(m.pos.length/3*2,m.uv.length);
    const prim=doc.createPrimitive().setMaterial(mat)
      .setAttribute('POSITION',acc('VEC3',Float32Array.from(m.pos)))
      .setAttribute('NORMAL',acc('VEC3',normalize3(m.norm)))
      .setAttribute('TEXCOORD_0',acc('VEC2',Float32Array.from(m.uv)))
      .setIndices(acc('SCALAR',indicesFor(m)));
    prim.setAttribute('TANGENT',acc('VEC4',tangents(prim)));
    const mesh=doc.createMesh(m.name+'_Geometry').addPrimitive(prim);
    const node=doc.createNode(m.name).setMesh(mesh);
    nodes.set(m.name,node);scene.addChild(node);
    if(!capOnly){
      mesh.setWeights(shapes.map(()=>0));
      node.setSkin(skin);
      const {ids,w}=packWeights(m);
      prim.setAttribute('JOINTS_0',acc('VEC4',ids))
          .setAttribute('WEIGHTS_0',acc('VEC4',w).setNormalized(true));
      for(const shape of shapes){
        const deltas=m.morph[shape]?.length?m.morph[shape]:new Float32Array(m.pos.length);
        assert.equal(deltas.length,m.pos.length);
        prim.addTarget(doc.createPrimitiveTarget(shape).setAttribute('POSITION',acc('VEC3',Float32Array.from(deltas),true)));
      }
    }
  }
  if(!capOnly)bakeClips(doc,acc,nodes);
  return doc;
}

function compress(doc){
  // The extension's SEQUENTIAL encoder keeps morph deltas aligned to skin
  // vertices. Calling the generic draco() transform would weld input first.
  doc.createExtension(KHRDracoMeshCompression).setRequired(true).setEncoderOptions({
    method:KHRDracoMeshCompression.EncoderMethod.SEQUENTIAL,encodeSpeed:3,decodeSpeed:6,
    quantizationBits:{POSITION:16,NORMAL:12,TEX_COORD:14,GENERIC:16,COLOR:8}
  });
  return doc;
}

async function verifyDraco(master,prod){
  const decoded=await io.readBinary(prod);
  const a=master.getRoot().listMeshes(),b=decoded.getRoot().listMeshes();
  assert.equal(b.length,a.length);
  const errors={};
  for(let i=0;i<a.length;i++){
    const src=a[i].listPrimitives()[0],dst=b[i].listPrimitives()[0];
    assert.deepEqual(dst.listTargets().map(t=>t.getName()),shapes);
    const compare=(attr,av,bv,limit)=>{
      assert.equal(av.length,bv.length,attr);
      let high=0;
      for(let k=0;k<av.length;k++)high=Math.max(Math.abs(av[k]-bv[k]),high);
      assert.ok(high<=limit,attr+' component drift '+high+' > '+limit);
      errors[attr]=Math.max(errors[attr]||0,high);
    };
    compare('indices',src.getIndices().getArray(),dst.getIndices().getArray(),0);
    for(const [attr,limit] of Object.entries({POSITION:.00002,NORMAL:.002,TANGENT:.00004,TEXCOORD_0:.00004,JOINTS_0:0,WEIGHTS_0:0})){
      compare(attr,src.getAttribute(attr).getArray(),dst.getAttribute(attr).getArray(),limit);
    }
    for(const [j,target] of src.listTargets().entries()){
      compare('morph',target.getAttribute('POSITION').getArray(),
        dst.listTargets()[j].getAttribute('POSITION').getArray(),0);
    }
  }
  console.log('Draco maximum absolute component errors',errors);
}

const character=build(false);
const master=await io.writeBinary(character);
const production=await io.writeBinary(compress(character));
const cap=await io.writeBinary(build(true));
await verifyDraco(character,production);
const binaries={plush_master:master,plush_prod:production,accessory_test:cap};
for(const [name,bytes] of Object.entries(binaries)){
  const report=validator&&await validator.validateBytes(bytes,{uri:name+'.glb',format:'glb'});
  console.log(name+'.glb',bytes.length,'bytes',report?'Khronos glTF Validator '+report.validatorVersion+
    ', errors: '+report.issues.numErrors+', warnings: '+report.issues.numWarnings:'');
  if(report?.issues.numErrors){
    console.error(report.issues.messages.filter(i=>i.severity===0).slice(0,10));
    throw Error('Validation failed: '+name);
  }
}
assert.ok(production.byteLength<=1800000,'Production GLB exceeds 1.8 MB');
for(const [name,bytes] of Object.entries(binaries))writeFileSync(assets(name+'.glb'),bytes);
