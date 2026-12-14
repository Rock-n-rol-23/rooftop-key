import * as T from './three.js';

// The stage and the portrait studio render straight to the multisampled
// canvas. PMREM is only a shared radiance map, never a post-process target.
const channels={
 map:T.SRGBColorSpace,emissiveMap:T.SRGBColorSpace,
 normalMap:T.NoColorSpace,roughnessMap:T.NoColorSpace,
 metalnessMap:T.NoColorSpace,aoMap:T.NoColorSpace,alphaMap:T.NoColorSpace
};
const native=()=>window.devicePixelRatio||1;
const maximum=dpr=>Math.max(1,Math.min(dpr,2));
export function createQuality(renderer,invalidate){
 const gl=renderer.getContext(),info=renderer.info,view=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
 const limit=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
 const maxW=Math.min(view[0],limit),maxH=Math.min(view[1],limit);
 const stats={mode:'',calls:0,triangles:0,fps:0,frames:0,cssWidth:0,cssHeight:0,width:0,height:0,
  nativeDpr:native(),dpr:1,low:false,samples:gl.getParameter(gl.SAMPLES),
  anisotropy:Math.min(renderer.capabilities.getMaxAnisotropy(),8),textures:0,geometries:0,programs:0};
 // The board, shutter, kitten and travelling key have separate cameras.
 // Sum them all instead of just reporting the last call to render().
 info.autoReset=false;
 const resources=new Set(),images=new Set();
 function map(texture,space=T.SRGBColorSpace){
  if(!texture?.isTexture||resources.has(texture))return texture;
  resources.add(texture);
  texture.colorSpace=space;
  texture.generateMipmaps=true;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.magFilter=T.LinearFilter;
  texture.anisotropy=stats.anisotropy;
  if(texture.image?.close)images.add(texture.image);
  if(texture.image)texture.needsUpdate=true;
  return texture;
 }
 function material(m){
  if(!m||resources.has(m))return;
  resources.add(m);
  for(const k in channels)map(m[k],channels[k]);
  map(m.uniforms?.city?.value);
 }
 // The same batches and textures are reused on every level and every visit
 // to the roof. Traverse only on creation, including initially hidden guests.
 function prepare(root){
  root.traverse(o=>{
   if(o.geometry)resources.add(o.geometry);
   if(o.isInstancedMesh)resources.add(o);
   if(o.skeleton)resources.add(o.skeleton);
   if(Array.isArray(o.material))o.material.forEach(material);
   else material(o.material);
  });
 }
 let requested=maximum(stats.nativeDpr),watch;
 let count=0,seconds=0,windowCount=0,windowTime=0,healthy=0;
 function restart(){
  count=seconds=windowCount=windowTime=healthy=0;
 }
 function unwatch(){
  if(watch?.removeEventListener)watch.removeEventListener('change',density);
  else watch?.removeListener(density);
 }
 function subscribe(){
  watch=window.matchMedia('(resolution: '+stats.nativeDpr+'dppx)');
  if(watch.addEventListener)watch.addEventListener('change',density);
  else watch.addListener(density);
 }
 function density(){
  unwatch();
  stats.nativeDpr=native();requested=maximum(stats.nativeDpr);stats.low=false;
  restart();subscribe();invalidate();
 }
 subscribe();
 function resize(w,h){
  // Also catch display changes where the browser coalesced scale and resize.
  if(native()!==stats.nativeDpr)density();
  const ratio=Math.min(requested,maxW/w,maxH/h);
  const changed=w!==stats.cssWidth||h!==stats.cssHeight;
  const before=renderer.getPixelRatio();
  // setPixelRatio also resizes the current buffer in three r170. Shrink the
  // logical size first when moving from a big 1x screen to a smaller Retina.
  if(changed&&before<=ratio)renderer.setSize(w,h,false);
  if(before!==ratio)renderer.setPixelRatio(ratio);
  if(changed&&before>ratio)renderer.setSize(w,h,false);
  if(changed||before!==ratio){
   stats.cssWidth=w;stats.cssHeight=h;stats.dpr=ratio;
   stats.width=gl.drawingBufferWidth;stats.height=gl.drawingBufferHeight;
  }
 }
 function sample(dt){
  if(!(dt>0)||dt>.5){restart();return false}
  count++;seconds+=dt;windowCount++;windowTime+=dt;
  if(seconds>=1){
   stats.fps=Math.round(10*count/seconds)/10;count=seconds=0;
  }
  // One step per sustained 3 s of slow rendering. Two good windows to
  // recover. The 2D HUD, vector artwork and input coordinates stay native.
  if(windowTime<3-1e-6)return false;
  const rate=windowCount/windowTime,before=requested,top=maximum(stats.nativeDpr);
  windowCount=windowTime=0;
  if(rate<45-1e-6){
   healthy=0;stats.low=true;
   requested=Math.max(Math.min(top,1.5),requested-.25);
  }else if(rate>=58){
   if(++healthy>=2){
    healthy=0;requested=Math.min(top,requested+.25);
    stats.low=requested<top;
   }
  }else healthy=0;
  return before!==requested;
 }
 function end(mode){
  stats.mode=mode;stats.frames++;
  stats.calls=info.render.calls;stats.triangles=info.render.triangles;
  stats.geometries=info.memory.geometries;stats.textures=info.memory.textures;
  stats.programs=info.programs.length;
 }
 function dispose(){
  unwatch();
  for(const r of resources)r.dispose();
  for(const image of images)image.close();
  resources.clear();images.clear();
 }
 return {stats,prepare,map,resize,sample,restart,end,dispose};
}
