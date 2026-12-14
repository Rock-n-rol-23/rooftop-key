import {Box3,Vector3,MathUtils} from './three.js';

const by=s=>document.querySelector(s);
const rect=node=>node.getBoundingClientRect();
const volume=()=>new Box3(new Vector3(),new Vector3());
const bounds=(box,x0,y0,x1,y1)=>{
 box.min.set(x0,y0,0);box.max.set(x1,y1,0);return box;
};

// The house, the mascot and the key are different depth layers, but share
// a single CSS-pixel projection plane with the shelf buttons. At z=0 each
// shelf is exactly one world unit. Reserve the full projected silhouette
// (including the sign rails and the portion of the arc above the top shelf).
export function createFraming({cam,roofCam,catCam,keyCam,field,machine,kitty,house,element}){
 const shaft=by('#shaft'),rooms=by('#rooms'),board=by('#board'),guide=by('.speech'),
       hud=by('.hud'),controls=by('.controls'),stage=by('#stage'),nav=by('nav');
 const PlayfieldBoundingBox=volume(),RooftopBoundingBox=bounds(volume(),-5,-2.81,5,2.81);
 const partBox=volume(),size=new Vector3(),center=new Vector3();
 const stats={safe:{},bounds:{},board:{},roof:{},double:false};
 const out={width:1,height:1,rect:{},boardBox:{},signBox:{},catBox:{},
  layout:{rooms:{},shaft:{},u:1}};
 const part=(slot,x,w,total,u)=>{slot.x=(x+.5*w-.5*total)/u;slot.w=w/u};
 let roofWidth=10,roofHeight=5.62;
 function project(camera,box,width,height){
  const vfov=MathUtils.degToRad(camera.fov);
  const hfov=2*Math.atan(Math.tan(vfov*.5)*width/height);
  box.getSize(size);box.getCenter(center);
  const z=Math.max(size.x*.5/Math.tan(hfov*.5),size.y*.5/Math.tan(vfov*.5));
  camera.aspect=width/height;
  camera.position.set(center.x,center.y,z+box.max.z);
  camera.updateProjectionMatrix();
  return z;
 }
 function measure(mode,host){
  if(element.parentNode!==host)host.appendChild(element);
  const container=rect(host),{layout,catBox,boardBox,signBox,rect:view}=out;
  const kind=document.documentElement.dataset.frame;
  const stacked=kind==='stack';
  if(!container.width||!container.height)return null;
  if(mode==='play'){
   const f=rect(field),s=rect(shaft),r=rect(rooms.querySelector('.rack')),end=rect(rooms);
   const u=layout.u=s.height/3,w=r.right-s.left,h=s.height;
   if(!(u>0&&w>0&&r.width>0&&s.width>0))return null;
   part(layout.shaft,0,s.width,w,u);part(layout.rooms,r.left-s.left,r.width,w,u);
   house.layout(layout);
   // Account for system bars and live HUD dimensions. Wide layouts keep
   // counters in the same side column as the cat, above its speech bubble.
   const a=rect(stage),bar=rect(nav),metrics=rect(hud),buttons=rect(controls);
   const safe=stats.safe;
   safe.left=Math.max(a.left,f.left);safe.right=Math.min(a.right,f.right);
   safe.top=stacked?metrics.bottom:kind==='compact'?a.top:bar.bottom;
   safe.bottom=kind==='compact'?a.bottom:stacked?buttons.top:a.bottom;
   const extra=.21*h;
   const top=Math.min(f.top,s.top-extra);
   const left=Math.min(f.left,s.left),right=Math.max(f.right,end.right);
   const bottom=Math.max(f.bottom,s.bottom);
   bounds(PlayfieldBoundingBox,(s.left-left)/u,(bottom-s.bottom)/u,
          (end.right-left)/u,(bottom-s.top)/u);
   PlayfieldBoundingBox.union(bounds(partBox,0,0,(right-left)/u,(bottom-top)/u));
   const W=right-left,H=bottom-top;
   PlayfieldBoundingBox.getSize(size);
   // Recenter the common framing volume around the physical rooms. The
   // off-axis crop is centred on the shelf grid to preserve the door reveals.
   bounds(PlayfieldBoundingBox,-size.x*.5,-size.y*.5,size.x*.5,size.y*.5);
   const distance=project(cam,PlayfieldBoundingBox,W,H);
   cam.setViewOffset(W,H,(W-w)/2,(H-h)/2-extra,w,h+extra);
   Object.assign(stats.bounds,{width:size.x,height:size.y,centerX:(left+right)/2,centerY:(top+bottom)/2,distance});
   stats.double=board.classList.contains('double');
   Object.assign(stats.board,{left:s.left,right:end.right,top:s.top,bottom:s.bottom});
   Object.assign(boardBox,{left:s.left,bottom:s.bottom,width:w,height:h+extra});
   Object.assign(signBox,{left:r.right,bottom:s.bottom,width:end.right-r.right,height:h});
   const bleed=Math.max(12,Math.ceil(u*.045));
   const pad=Math.max(16,Math.ceil(rect(kitty).width*.22),Math.ceil(f.top-top));
   view.left=Math.floor(f.left-bleed);view.top=Math.floor(f.top-pad);
   view.bottom=Math.ceil(bottom+bleed);view.width=Math.ceil(f.right+bleed)-view.left;
   view.height=view.bottom-view.top;
  }else{
   Object.assign(view,{left:container.left,top:container.top,bottom:container.bottom,width:container.width,height:container.height});
   if(mode==='roof'){
    const z=project(roofCam,RooftopBoundingBox,view.width,view.height);
    roofHeight=2*z*Math.tan(MathUtils.degToRad(roofCam.fov)*.5);roofWidth=roofHeight*roofCam.aspect;
    Object.assign(stats.roof,{width:roofWidth,height:roofHeight,distance:z});
   }
  }
  const width=out.width=Math.max(1,Math.round(view.width)),height=out.height=Math.max(1,Math.round(view.height));
  if(mode!=='roof'){
   const b=rect(kitty),u=b.width,win=mode==='portrait';
   const ledge=win?null:rect(by(stacked?'.eaves':'.balcony'));
   const base=win?b.bottom-3:stacked?ledge.bottom-2:ledge.top+.57*ledge.height;
   const ceiling=win?view.top+2:stacked?Math.max(stats.safe.top+3,rect(field).top-.024*u):rect(guide).bottom+.067*u;
   const scale=Math.max(1,Math.min(u*(win?.9:.98),(base-ceiling)/(win?1.166:1.19)));
   const cx=b.left+u*(win?.5:stacked?.482:.495),cy=base-.566*scale,w=scale*1.34;
   Object.assign(catBox,{left:cx-w*.5,bottom:cy+w*.5,width:w,height:w});
   project(catCam,bounds(partBox,-.67,-.67,.67,.67),w,w);
  }
  // Keep the render target at its intrinsic aspect. Never enlarge a CSS
  // thumbnail to cover the scene. Viewport and scissor use logical pixels.
  Object.assign(element.style,{left:(view.left-container.left)+'px',top:(view.top-container.top)+'px',width:width+'px',height:height+'px'});
  project(keyCam,bounds(partBox,-2,-2*height/width,2,2*height/width),width,height);
  return out;
 }
 return {measure,stats,get roofWidth(){return roofWidth},get roofHeight(){return roofHeight}};
}
