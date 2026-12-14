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
// Deterministic quarter-sawn oak. Bands follow the contour rather than
// stretching across the radiused moulding or clipping at the joints.
function oakMap(){
 const {sin,cos,pow,PI}=Math;
 let seed=1209;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5;
 const pixels=Buffer.alloc(1024*256*3);
 for(let j=0;j<256;j++)for(let i=0;i<1024;i++){
  const x=(i+.5)/1024,y=(j+.5)/256;
  const u=x*2*PI,w=y*2*PI;
  const grain=w+.075*sin(u*2+sin(w*4))+.09*sin(u*3+w*2)+
   .13*sin(3*w+u)*pow(.5+.5*cos(u*3.0),5);
  const whorl=sin(10*grain+1.2*sin(17*grain-u));
  const fine=pow(.5+.5*sin(grain*31+2*sin(6*grain)),3);
  const light=whorl*12+sin(7*grain)*6+fine*25+rand()*22;
  // TextureLoader flips Y, so store the rows top to bottom.
  const k=3*((255-j)*1024+i);
  pixels[k]=Math.round(169+light);
  pixels[k+1]=Math.round(89+light*.83);
  pixels[k+2]=Math.round(47+light*.59);
 }
 return pixels;
}
// Optional atlas build for changed artwork only. The normal Node build uses
// tracked WebP files. ImageMagick copies texels 1:1, without scaling the art.
if(process.argv.includes('--textures')){
 const {execFileSync}=await import('node:child_process');
 const pack=(parts,name,input)=>execFileSync('magick',
  [...parts,'-strip','-quality','90','-define','webp:method=5',name+'.webp'],
  {cwd:new URL('../assets/',import.meta.url),input});
 pack(['-size','1024x256','-depth','8','rgb:-'],'oak',oakMap());
 // Only the three painted 940.5 × 326.04 regions are sampled. Keep a gutter
 // around each room at every edge, and recalculate UVs in wall() accordingly.
 pack([0,418,836].flatMap(y=>['(','rooms.webp','-crop','1024x340+115+'+y,'+repage',')'])
  .concat(['-append','-bordercolor','#5b2822','-border','0x2']),'walls-pot');
 // Extrude the skyline edge into unused space to protect lower mip levels.
 pack(['city.webp','-virtual-pixel','Edge','-filter','point','-set',
  'option:distort:viewport','2048x1024-188-41','-distort','SRT','0','+repage'],'sky-pot');
}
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
 if(m.map||m.name==='Quarter-sawn oak'||m.name.startsWith('Wallpaper'))p.setAttribute('TEXCOORD_0',acc(uv.array,'VEC2'));
 child.setExtras({housePart:node.parent.name,finish:m.name,gain:scale});
 child.setMesh(doc.createMesh(node.name).addPrimitive(p));
});
doc.getRoot().setDefaultScene(scene);
const io=new NodeIO().registerExtensions([KHRDracoMeshCompression]).registerDependencies({
 'draco3d.encoder':await draco3d.createEncoderModule(), 'draco3d.decoder':await draco3d.createDecoderModule()
});
await doc.transform(draco({method:'edgebreaker',quantizePosition:16,quantizeNormal:12,quantizeTexcoord:14,quantizeColor:12,encodeSpeed:4,decodeSpeed:8}));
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
