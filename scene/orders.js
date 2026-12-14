import * as T from './three.js';

// Each sign is under a transparent button. Align by layout coordinates, so a
// transient CSS pulse on the counter cannot displace the geometry next frame.
export function makeOrders(scene,models){
 const cam=new T.OrthographicCamera(-1,1,1.5,-1.5,.1,10);
 cam.position.z=4;
 const brass=new T.MeshStandardMaterial({color:0xffbc5f,metalness:.69,roughness:.29,emissive:0x492007});
 const enamel=new T.MeshStandardMaterial({color:0x155051,metalness:.07,roughness:.4});
 const socket=new T.MeshStandardMaterial({color:0x18202e,roughness:.57});
 const pin=new T.CylinderGeometry(.012,.012,1,9);
 const round=new T.RoundedBoxGeometry(1,1,1,2,.148);
 const edge=new T.RoundedBoxGeometry(1,1,1,2,.081);
 const batches={},matrix=new T.Object3D();
 const batch=(name,g,m,n=10)=>{
  const o=new T.InstancedMesh(g,m,n);o.frustumCulled=false;o.count=0;
  scene.add(o);batches[name]=o;
 };
 batch('rod',pin,brass);
 batch('rim',round,brass);
 batch('panel',round,enamel);
 batch('slot',edge,socket);
 batch('hook',new T.TorusGeometry(.026,.008,5,14),brass);
 for(const id of ['A','Leaves','B','C']){
  const base=models.getObjectByName(id);batch(id,base.geometry,base.material);
 }
 const put=(name,x,y,z,w,h,d,angle=0)=>{
  matrix.rotation.set(0,angle,0);matrix.position.set(x,y,z);matrix.scale.set(w,h,d);matrix.updateMatrix();
  const o=batches[name];o.setMatrixAt(o.count++,matrix.matrix);
 };
 function measure(rooms,u,width){
  for(const b of Object.values(batches))b.count=0;
  cam.left=-width*.5/u;cam.right=-cam.left;cam.updateProjectionMatrix();
  for(let f=0;f<3;f++){
   const ticket=rooms.children[f].querySelector('.ticket'),mix=ticket.classList.contains('mixed');
   const w=ticket.offsetWidth/u,h=ticket.offsetHeight/u;
   const y=1-f+.5-ticket.offsetTop/u-h/2,top=1.5-f;
   put('rim',0,y-.012,0,w,h+.025,.082);
   put('panel',0,y,.024,w-.04,h-.028,.068);
   for(const dir of [-1,1]){
    const x=dir*.338*w,p=y+h*.415;
    put('rod',x,(top+p)*.5,.058,1,top-p-.011,1);
    put('hook',x,p,.064,1,1,1);
   }
   for(const cell of ticket.querySelectorAll('.art')){
    let x=0,dy=0;
    for(let n=cell;n&&n!==ticket;n=n.offsetParent){
     x+=n.offsetLeft;dy+=n.offsetTop;
    }
    const size=cell.offsetWidth/u;
    x=(x+ticket.clientLeft)/u+.5*size-w*.5;
    const cy=y+h/2-(dy+ticket.clientTop)/u-.5*size;
    const id=cell.classList[1];
    if(mix)put('slot',x,cy,.066,size*1.03,size*1.03,.009);
    const scale=size*(mix?.93:1.04),center=cy+(id==='C'?.177*scale:0);
    put(id,x,center,.26,scale,scale,scale,.025);
    if(id==='A')put('Leaves',x,center,.26,scale,scale,scale,.025);
   }
  }
  for(const b of Object.values(batches))b.instanceMatrix.needsUpdate=true;
 }
 return {cam,measure};
}

// A second, physical indicator beside the fragile order's numbered plaque.
// Sand volume is conserved as it passes from one cone to the other.
export function makeTimer(){
 const g=new T.Group();
 const brass=new T.MeshStandardMaterial({color:0xffd878,metalness:.62,roughness:.25,emissive:0x391504});
 const crystal=new T.MeshStandardMaterial({color:0xafffff,transparent:true,opacity:.27,depthWrite:false,roughness:.16,metalness:.12});
 const grain=new T.MeshStandardMaterial({color:0xffdc58,emissive:0xff8a15});
 const make=(shape,mat,x=0,y=0)=>{
  const mesh=new T.Mesh(shape,mat);mesh.position.set(x,y,0);g.add(mesh);return mesh;
 };
 const grains=[];
 for(const a of [-1,1]){
  make(new T.CylinderGeometry(.087,.087,.022,14),brass,0,.126*a);
  make(new T.CylinderGeometry(.006,.006,.235,6),brass,a*.077,0);
  make(new T.CylinderGeometry(.067,.009,.108,14),crystal,0,a*.056).rotation.z=a<0?Math.PI:0;
  const dust=make(new T.CylinderGeometry(.056,.006,.102,14),grain);
  dust.rotation.z=a<0?Math.PI:0;grains.push(dust);
 }
 return {group:g,update(room,f,remaining){
  g.visible=f>=0;
  if(!g.visible)return;
  g.position.set(room.x-.406*room.w,1-f+.193,.171);
  grain.emissiveIntensity=.1+remaining*.84;
  const high=Math.cbrt(remaining);
  grains[1].visible=high>0;grains[1].scale.setScalar(high);grains[1].position.y=.051*high;
  // Only the visible top of the lower cone descends as the reservoir refills.
  const low=1-high;
  const bottom=grains[0];
  bottom.visible=low>0;
  if(bottom.visible&&bottom.scale.y!==low){
   const pos=bottom.geometry.attributes.position;
   // The narrow end at the top follows the falling sand level.
   for(let i=0;i<pos.count;i++)if(pos.getY(i)<0){
    const phi=Math.atan2(pos.getX(i),pos.getZ(i)),r=.006+.05*high;
    if(Math.hypot(pos.getX(i),pos.getZ(i))>.001)pos.setXYZ(i,Math.sin(phi)*r,pos.getY(i),Math.cos(phi)*r);
   }
   pos.needsUpdate=true;
   bottom.scale.set(1,low,1);bottom.position.y=-.104+.051*low;
  }
 }};
}
