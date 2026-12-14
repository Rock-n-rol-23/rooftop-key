// Build the static house geometry with npm run build. Dependencies:
// three@0.170 @gltf-transform/core@4.1.1 @gltf-transform/extensions@4.1.1
// @gltf-transform/functions@4.1.1 draco3dgltf@1.5.7
import {createHouse} from '../scene/house.js';
import {Document,NodeIO} from '@gltf-transform/core';
import {KHRDracoMeshCompression} from '@gltf-transform/extensions';
import {draco} from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import {statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const file=fileURLToPath(new URL('../scene/house.glb',import.meta.url));
const {group}=createHouse();
const doc=new Document(),scene=doc.createScene('RooftopKey'),buffer=doc.createBuffer();
const nodeParents=new Map([[group,scene]]);
const mats=new Map();
const acc=(data,type)=>doc.createAccessor().setType(type).setBuffer(buffer).setArray(data);
group.traverse(node=>{
 if(node===group||node.isLight)return;
 const child=doc.createNode(node.name);
 nodeParents.get(node.parent).addChild(child);
 nodeParents.set(node,child);
 child.setTranslation(node.position.toArray());
 if(!node.isMesh)return;
 const {geometry:g,material:m}=node;
 const {position,normal,uv,color}=g.attributes;
 let scale=1;
 for(const v of color.array)scale=Math.max(scale,v);
 const rgb=Uint16Array.from(color.array,x=>Math.round(x/scale*65535));
 if(!mats.has(m)){
  const material=doc.createMaterial(m.name);
  material.setRoughnessFactor(m.roughness??1);
  material.setMetallicFactor(m.metalness??0);
  if(m.transparent)material.setAlphaMode('BLEND');
  mats.set(m,material);
 }
 const p=doc.createPrimitive()
   .setAttribute('POSITION',acc(position.array,'VEC3'))
   .setAttribute('NORMAL',acc(normal.array,'VEC3'))
   .setAttribute('COLOR_0',acc(rgb,'VEC3').setNormalized(true))
   .setIndices(acc(g.index.array,'SCALAR')).setMaterial(mats.get(m));
 if(m.map||m.name.startsWith('Wallpaper'))p.setAttribute('TEXCOORD_0',acc(uv.array,'VEC2'));
 child.setExtras({housePart:node.parent.name,finish:m.name,gain:scale});
 child.setMesh(doc.createMesh(node.name).addPrimitive(p));
});
doc.getRoot().setDefaultScene(scene);
const io=new NodeIO().registerExtensions([KHRDracoMeshCompression]).registerDependencies({
 'draco3d.encoder':await draco3d.createEncoderModule(), 'draco3d.decoder':await draco3d.createDecoderModule()
});
await doc.transform(draco({method:'edgebreaker',quantizePosition:15,quantizeNormal:10,quantizeTexcoord:12,encodeSpeed:4,decodeSpeed:8}));
await io.write(file,doc);
const check=await io.read(file);
let meshes=0,tris=0;
for(const node of check.getRoot().listNodes()){
 if(!node.getMesh())continue;
 meshes++;
 const prim=node.getMesh().listPrimitives()[0];
 if(!prim.getAttribute('COLOR_0').getNormalized())throw new Error('Unnormalized colors!');
 tris+=prim.getIndices().getCount()/3;
}
console.log('Verified GLB:',statSync(file).size,'bytes',meshes,'meshes',tris,'triangles');
