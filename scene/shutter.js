// Two pairs of folding oak shutters. One world unit is a floor height.
// Each half pivots once at the jamb and again at the centre hinge.
import * as T from './three.js';
import {RoundedBoxGeometry} from './three.js';
import {mergeGeometries} from './three.js';

const {PI,sin,cos,exp,min,max}=Math;
const clamp=t=>max(0,min(1,t));
const width=.755;
const groupIn=(parent,name)=>{
 const g=new T.Group();g.name=name;parent.add(g);return g;
};
function spring(t,damping,frequency){
 const u=clamp(t),k=damping/frequency;
 return (1-exp(-damping*u)*(cos(frequency*u)+k*sin(frequency*u)))/
  (1-exp(-damping)*(cos(frequency)+k*sin(frequency)));
}
function oak(){
 // The texture is tileable, follows the lamellae and needs no network access.
 const w=512,h=128,data=new Uint8Array(w*h*4);
 let seed=3819;
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const u=i/w*2*PI,v=j/h*2*PI;
  const phase=v+.09*sin(u*2+v)+.03*cos(7*v-u*4);
  const fiber=sin(23*phase+2*sin(phase*5))+sin(16*phase+u);
  const fleck=(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296-.5;
  const d=9*sin(6*phase)+7*fiber+fleck*21;
  const k=(j*w+i)*4;
  data[k]=187+d;data[k+1]=100+.78*d;data[k+2]=52+.57*d;data[k+3]=255;
 }
 const tex=new T.DataTexture(data,w,h);
 tex.wrapS=tex.wrapT=T.RepeatWrapping;
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;
 tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true;
 return tex;
}
function batch(parent,material){
 const shapes=[];
 function add(shape,tint){
  if(!shape.index){
   const indices=new Uint16Array(shape.attributes.position.count);
   for(let i=0;i<indices.length;i++)indices[i]=i;
   shape.setIndex(new T.BufferAttribute(indices,1));
  }
  if(!shape.attributes.color){
   const f=new Float32Array(shape.attributes.position.count*3),c=new T.Color(tint);
   for(let i=0;i<f.length;i+=3)c.toArray(f,i);
   shape.setAttribute('color',new T.BufferAttribute(f,3));
  }
  shapes.push(shape);
 }
 add.flush=()=>parent.add(new T.Mesh(mergeGeometries(shapes),material));
 return add;
}
const block=(w,h,d,x,y,z,r=0)=>(
 r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d)
).translate(x,y,z);
const stud=(x,y,z,r)=>new T.SphereGeometry(r,r>.02?14:10,r>.02?8:6).scale(1,1,.6).translate(x,y,z);
function slat(i,offset){
 // Lower lip, sawn face, bevel, then shadow under the next slat.
 const profile=[[0,.019,.53],[.09,.041,.86],[.17,.045,1.31],[.73,.021,.88],[.94,.014,.54],[1,.013,.32]];
 const g=new T.PlaneGeometry(1,1,9,profile.length-1);
 const {position:p,uv}=g.attributes;
 const c=new T.BufferAttribute(new Float32Array(p.count*3),3);
 for(let k=0;k<p.count;k++){
  const u=uv.getX(k),[v,z,l]=profile[Math.round(uv.getY(k)*(profile.length-1))];
  const x=.014+(width-.028)*u;
  const ao=.58+.42*min(1,min(u,1-u)*7);
  const light=(offset===0?1.12:.9)*ao*l*(i%2?.91:1);
  p.setXYZ(k,x,-.16+(i+v)*.114,z);
  c.setXYZ(k,light,light*(.88+.03*i),light*.82);
  uv.setXY(k,1.84*u+.28*i+.5*offset,.83*v+.26*i);
 }
 g.setAttribute('color',c);g.computeVertexNormals();
 return g;
}
function leaf(parent,wood,metal,inner){
 const panel=groupIn(parent,inner?'Inner panel':'Outer panel');
 const timber=batch(panel,wood),iron=batch(panel,metal);
 const rim=0xe49338,edge=0xffcf70;
 timber(block(width,.797,.054,width/2,.021,-.021,.009),0x6a3736);
 for(let i=0;i<5;i++)timber(slat(i,inner?1:0));
 for(const side of [-1,1]){
  const x=width/2+side*(width/2-.022);
  timber(block(.042,.589,.063,x,.129,.026,.008),0xe2aa81);
  iron(block(.007,.549,.009,x,.133,.056),rim);
 }
 // Recessed name rail. Its centre follows the HTML instruction at y = -.245.
 timber(block(width,.187,.041,width/2,-.245,.025,.007),0x975657);
 for(const y of [-.355,-.151,.411]){
  timber(block(width,.044,.075,width/2,y,.023,.009),0xf3b682);
  iron(block(width,.009,.009,width/2,y+.006,.062),rim);
 }
 // Antiqued brass barrel hinges and tapered iron straps with domed brass pins.
 for(const y of [.302,-.039]){
  iron(block(.19,.059,.02,.094,y,.056,.009),0x522d2a);
  iron(stud(.193,y,.067,.028),0x613326);
  iron(block(.151,.01,.006,.097,y,.067),rim);
  for(const x of [.065,.143,.193])iron(stud(x,y,.069,.014),edge);
  iron(new T.CylinderGeometry(.026,.026,.114,8).translate(.014,y,.067),rim);
  for(const d of [-.048,.048])iron(new T.CylinderGeometry(.029,.029,.015,8).translate(.014,y+d,.067),edge);
 }
 if(inner){
  // The keeper plates meet above the raised centre line of the text rail.
  iron(block(.297,.114,.032,width-.155,.069,.065,.014),0x572a22);
  iron(block(.284,.023,.018,width-.156,.074,.081,.008),rim);
  iron(stud(width-.268,.075,.09,.024),edge);
  iron(stud(width-.259,.079,.102,.008),0x8e4829);
 }else for(const y of [-.247,.412]){
  iron(stud(.065,y,.063,.021),edge);
 }
 timber.flush();iron.flush();
 return panel;
}
function padlock(parent,brass,dark){
 const lock=groupIn(parent,'Release'),hoop=groupIn(lock,'Spring shackle');
 const gold=batch(lock,brass),cut=batch(lock,dark);
 const body=0xffae36,light=0xffdf7c;
 const path=[[-.118,.055],[-.118,.198],[-.118,.23]];
 for(let i=1;i<=12;i++){
  const a=PI*(1-i/12);path.push([.118*cos(a),.23+.109*sin(a)]);
 }
 path.push([.118,.189],[.118,.126]);
 const curve=new T.CatmullRomCurve3(path.map(([x,y])=>new T.Vector3(x,y,0)));
 const pin=batch(hoop,brass);
 pin(new T.TubeGeometry(curve,44,.035,14,false),light);pin.flush();
 for(const x of [-.118,.118]){
  gold(new T.CylinderGeometry(.045,.054,.03,18).translate(x,.158,0),body);
 }
 // A pierced, bevelled escutcheon. The dark recess is behind the aperture.
 const plate=new T.Shape();
 plate.moveTo(-.155,.153);
 plate.lineTo(.155,.153);plate.quadraticCurveTo(.207,.153,.207,.101);
 plate.lineTo(.207,-.037);plate.quadraticCurveTo(.207,-.089,.154,-.103);
 plate.quadraticCurveTo(0,-.139,-.154,-.103);
 plate.quadraticCurveTo(-.207,-.089,-.207,-.037);
 plate.lineTo(-.207,.101);plate.quadraticCurveTo(-.207,.153,-.155,.153);
 const hole=new T.Path();
 hole.absarc(0,.053,.051,-PI/3,4*PI/3,false);
 hole.lineTo(-.041,-.056);hole.lineTo(.041,-.056);hole.closePath();
 plate.holes.push(hole);
 const casting=new T.ExtrudeGeometry(plate,{depth:.062,curveSegments:12,
  bevelEnabled:true,bevelSegments:3,bevelThickness:.014,bevelSize:.013});
 gold(casting.translate(0,0,-.025),body);
 cut(block(.148,.195,.015,0,.03,.008),0x260d17);
 gold(block(.344,.015,.022,0,.128,.052,.006),light);
 for(const s of [-1,1]){
  gold(block(.038,.216,.043,.182*s,.028,.043,.014),light);
  gold(stud(.151*s,.019,.054,.017),0xcf791c);
  gold(stud(.15*s,.023,.061,.009),light);
 }
 gold.flush();cut.flush();
 return {lock,hoop};
}
export function createShutter(){
 const group=new T.Group();group.name='Shutters';group.visible=false;
 const timber=new T.MeshStandardMaterial({map:oak(),vertexColors:true,roughness:.58,metalness:.035,envMapIntensity:.22});
 const bronze=new T.MeshStandardMaterial({vertexColors:true,roughness:.31,metalness:.65,envMapIntensity:.86,emissive:0x240d04});
 const brass=new T.MeshStandardMaterial({vertexColors:true,roughness:.24,metalness:.55,envMapIntensity:1.04,emissive:0x602703});
 const dark=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
 const left=groupIn(group,'Left jamb');
 const outer=leaf(left,timber,bronze,false);
 const inner=leaf(outer,timber,bronze,true);inner.position.x=width;
 const right=left.clone();right.name='Right jamb';group.add(right);
 const hinges=[[outer,inner],[right.getObjectByName(outer.name),right.getObjectByName(inner.name)]];
 const {lock,hoop}=padlock(group,brass,dark);
 const update=({room,floor,t=0,shake=0})=>{
  group.visible=!!room&&floor>=0&&floor<=2&&t<1;
  if(!group.visible)return;
  group.position.set(room.x,1-floor,0);
  const u=clamp((t-.12)/.88);
  const fold=spring(u,5.6,5.6);
  const angle=fold*1.472;
  const finish=clamp((u-.75)*4);
  const sx=room.w/3.2;
  for(let i=0;i<2;i++){
   const sign=i?-1:1,[hinge,second]=hinges[i],jamb=hinge.parent;
   jamb.position.x=-sign*(width*2-.016*fold)*sx;
   // Folding the two panels against each other keeps the free end in the track.
   jamb.scale.set(sign*sx*(1-finish*finish),1,.73*(1-finish*finish));
   hinge.rotation.y=angle;
   second.rotation.y=-2*angle;
  }
  const drop=clamp(t/.6);
  lock.visible=drop<1;
  if(!lock.visible)return;
  const loosen=spring(drop*3.2,5.5,6.1),fall=clamp((drop-.19)/.81);
  const shiver=sin(5*PI*shake)*sin(PI*shake)*exp(-shake);
  hoop.position.y=.069*loosen;
  hoop.rotation.z=-.082*loosen;
  lock.position.set(.03*shiver+.059*fall,.048*loosen-.45*fall*fall,.136+.17*loosen);
  lock.rotation.set(.24*fall,-.25*fall,.225*shiver+.144*loosen-.83*fall*fall);
  lock.scale.setScalar((.86+.14*min(1,sx))*(1+.1*loosen)*(1-clamp((drop-.55)/.45)**2));
 };
 return {group,update};
}
