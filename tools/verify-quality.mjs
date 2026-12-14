import assert from 'node:assert/strict';
import {createQuality} from '../scene/quality.js';
import * as T from '../scene/three.js';
let count=0;
class Screen extends EventTarget{};
let media;
globalThis.window={
 devicePixelRatio:2,
 matchMedia(q){
  assert.equal(q,'(resolution: '+window.devicePixelRatio+'dppx)');
  return media=new Screen()
 }
};
const gl={
 MAX_VIEWPORT_DIMS:1,MAX_RENDERBUFFER_SIZE:2,SAMPLES:3,
 getParameter(k){return k===3?4:k===2?16384:new Int32Array([16384,16384])}
};
const renderer={
 width:300,height:150,dpr:1,info:{render:{calls:33,triangles:234},memory:{textures:9,geometries:43},programs:[]},
 capabilities:{getMaxAnisotropy(){return 16}},getContext(){return gl},
 getPixelRatio(){return this.dpr},setPixelRatio(k){this.dpr=k;this.setSize(this.width,this.height,false)},
 setSize(w,h,style){assert.equal(style,false);this.width=w;this.height=h;gl.drawingBufferWidth=Math.floor(this.dpr*w);gl.drawingBufferHeight=Math.floor(this.dpr*h)}
};
let dirty=0;
const q=createQuality(renderer,()=>dirty++);
const dpr=[3,1,1.125,1.5,1.75,2.5,2];
const change=k=>{window.devicePixelRatio=k;media.dispatchEvent(new Event('change'));assert.equal(dirty,++count)};
const size=(w=2500,h=1300)=>q.resize(w,h);
const drive=(fps,n)=>{for(let i=0;i<n;i++)if(q.sample(1/fps))size()};
for(const k of dpr){
 change(k);
 for(const [w,h] of [[375,619],[843,386],[2067,890],[2500,1300],[5120,2880]]){
  size(w,h);const x=Math.min(2,k);
  assert.equal(q.stats.width,Math.floor(x*w));assert.equal(q.stats.height,Math.floor(x*h));assert.equal(q.stats.dpr,x);
 }
}
console.log('DPR 3→1→1.125→1.5→1.75→2.5→2, 35 sizes, OK');
size();
drive(45,135);
drive(40,119);assert.equal(q.stats.dpr,2);
drive(40,1);assert.equal(q.stats.dpr,1.75);
drive(35,105);assert.equal(q.stats.dpr,1.5);assert.equal(q.stats.low,true);
drive(38,114);assert.equal(q.stats.dpr,1.5);
drive(60,359);assert.equal(q.stats.dpr,1.5);
drive(60,1);assert.equal(q.stats.dpr,1.75);
drive(60,360);assert.equal(q.stats.dpr,2);assert.equal(q.stats.low,false);
drive(60,120);q.end('play');assert.equal(q.stats.fps,60);assert.equal(q.stats.calls,33);
console.log('Adaptive rates 45→40→35→38→60, OK');
const root=new T.Scene(),a=new T.Texture(),b=new T.Texture(),c=new T.Texture();
const geo=new T.PlaneGeometry(),m1=new T.MeshStandardMaterial({map:a,normalMap:b,roughnessMap:b}),m2=new T.ShaderMaterial({uniforms:{city:{value:c}}});
root.add(new T.Mesh(geo,m1),new T.Mesh(geo,m2));q.prepare(root);q.prepare(root);
assert.equal(a.colorSpace,T.SRGBColorSpace);assert.equal(b.colorSpace,T.NoColorSpace);assert.equal(c.colorSpace,T.SRGBColorSpace);
for(const t of [a,b,c]){
 assert.equal(t.minFilter,T.LinearMipmapLinearFilter);assert.equal(t.magFilter,T.LinearFilter);
 assert.ok(t.generateMipmaps);assert.equal(t.anisotropy,8)
}
let disposal=0;
for(const r of [geo,m1,m2,a,b,c])r.addEventListener('dispose',()=>disposal++);
q.dispose();media.dispatchEvent(new Event('change'));assert.equal(dirty,count);assert.equal(disposal,6);
console.log('PBR, custom uniforms, anisotropy, teardown, OK');
console.log('HiDPI · render targets, screen changes, adaptive resolution and PBR filters OK');
