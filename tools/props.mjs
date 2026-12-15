// Rooftop Key: self-contained source of the five instanced props.
// npm i three@0.170 @gltf-transform/core@4.1.1 @gltf-transform/extensions@4.1.1 @gltf-transform/functions@4.1.1 draco3dgltf@1.5.7
// Run npm run build to generate props.glb
import * as T from 'three';
import {Document,NodeIO} from '@gltf-transform/core';
import {KHRDracoMeshCompression} from '@gltf-transform/extensions';
import {draco} from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
const file=fileURLToPath(new URL('../scene/props.glb',import.meta.url));
const {sin,cos,sqrt,pow,PI,min,max,abs,exp}=Math, tau=2*PI;
const color=c=>c?.isColor?c.clone():new T.Color(c), mix=(a,b,t)=>color(a).lerp(color(b),min(1,max(0,t))), shade=(a,v)=>color(a).multiplyScalar(v);
const V=(...a)=>new T.Vector3(...a),tr=(x=0,y=0,z=0,rx=0,ry=0,rz=0)=>new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz)).setPosition(x,y,z);
const meshes={};let mesh,transform=tr();
function start(name,metal,rough){
  mesh=meshes[name]={pos:[],normal:[],rgb:[],idx:[],rough,metal};
}
function include(geo, pigment, matrix){
  if(matrix)geo.applyMatrix4(matrix);
  geo.applyMatrix4(transform);
  const g=geo.attributes, offset=mesh.pos.length/3, p=V();
  if(!g.normal)geo.computeVertexNormals();
  for(let i=0;i<g.position.count;++i){
    p.fromBufferAttribute(g.position,i);
    mesh.pos.push(p.x,p.y,p.z);
    const n=V().fromBufferAttribute(g.normal,i).normalize();
    if(n.lengthSq()<.5)n.set(0,1,0);
    mesh.normal.push(n.x,n.y,n.z);
    const c=typeof pigment==='function'?color(pigment(p,n,i)):color(pigment);
    mesh.rgb.push(...c.toArray().map(val=>min(1,max(0,val))));
  }
  if(geo.index)for(const i of geo.index.array)mesh.idx.push(offset+i);
  else for(let i=0;i<g.position.count;++i)mesh.idx.push(offset+i);
  geo.dispose();
}
function surface(segs,last,fn,matrix=null,flip=false){
  const pos=[],rgb=[],idx=[];
  for(let j=0;j<=last;++j)for(let i=0;i<segs;++i){
    const [x,y,z,c]=fn(tau*i/segs,j/last,j,i);
    pos.push(x,y,z);rgb.push(c);
    if(j){
      const a=i+segs*(j-1),b=(i+1)%segs+segs*(j-1);
      idx.push(a,b,a+segs,b,b+segs,a+segs);
    }
  }
  if(flip)idx.reverse();
  include(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(pos,3)).setIndex(idx), (p,n,i)=>rgb[i],matrix);
}
function profile(rows,segs=36,matrix){
  surface(segs,rows.length-1,(a,f,j)=>{
    const [y,r,c]=rows[j];
    return [sin(a)*r,y,cos(a)*r,typeof c==='function'?c(a,r,j,y):c];
  },matrix);
}
function oval(x,y,z,u,v,w,c,rx=0,ry=0,rz=0,segs=16){
  include(new T.SphereGeometry(1,segs,Math.floor(segs*.6)).scale(u,v,w),c,tr(x,y,z,rx,ry,rz));
}
function ring(x,y,z,R,r,c,rx=0,ry=0,rz=0,segs=26,tube=8){
  include(new T.TorusGeometry(R,r,tube,segs),c,tr(x,y,z,rx,ry,rz));
}
function extrude(s,depth,bevel,c,m,segs=8){
  const g=new T.ExtrudeGeometry(s,{depth,steps:1,bevelSegments:3,bevelSize:bevel,bevelThickness:bevel,curveSegments:segs});
  include(g.translate(0,0,-depth/2),c,m);
}
function cable(points,r,c,seg=22,tub=7){
  include(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(([x,y,z])=>V(x,y,z))),seg,r,tub),c);
}
function fit(keys,depthBias=0){
  const b=new T.Box3(),pt=V();
  for(let k of keys){let p=meshes[k].pos;for(let i=0;i<p.length;i+=3)b.expandByPoint(pt.fromArray(p,i))}
  const dim=b.getSize(V()),mid=b.getCenter(V()),f=.993/max(dim.x,dim.y);
  for(let k of keys){
    let p=meshes[k].pos;
    for(let i=0;i<p.length;i+=3){
      p[i]=(p[i]-mid.x)*f;p[i+1]=(p[i+1]-b.min.y)*f-.5;p[i+2]=(p[i+2]-mid.z)*f+depthBias;
    }
  }
}
// Clay pot: soft rolled lip, amber glaze, soil and raised enamel heart.
function plant(){
  transform=tr(0,0,0,.123);
  start('A',.12,.42);
  const clay=c=>(a,r,j)=>shade(c,1+.067*sin(18*a+8*j)*sin(16*a)+.035*cos(7*a+j));
  profile([
    [-.477,0,0x6a2431],[-.477,.199,0x71262e],[-.474,.226,0x9a3532],[-.46,.245,0xd95139],
    [-.424,.256,clay(0xeb6841)],[-.3,.282,clay(0xf47148)],[-.206,.299,clay(0xd54d38)],
    [-.181,.302,0x8e3031],[-.16,.31,0x8d362c],[-.155,.327,0xd47632],[-.146,.34,0xffbb4a],
    [-.136,.343,0xe88132],[-.068,.35,0xf8a340],[-.052,.348,0xffd66b],
    [-.046,.34,0xffdf7a],[-.044,.32,0xffb03f],[-.049,.307,0xce602a],[-.058,.301,0x71352c],
    [-.067,.296,0x39161e],[-.066,.262,0x6f3a29],[-.049,.175,0x442127],[-.042,.002,0x29121a]
  ],64);
  for(let i=0;i<15;i++){
    let a=i*2.39,r=.217+.044*cos(i*7.7);
    oval(sin(a)*r,-.06,cos(a)*r,.027,.014,.021,i%3?0x733727:0xb16034,0,a,a,7);
  }
  const h=new T.Shape();
  h.moveTo(0,-.077);h.bezierCurveTo(-.035,-.054,-.097,-.012,-.084,.033);
  h.bezierCurveTo(-.074,.08,-.021,.08,0,.038);
  h.bezierCurveTo(.021,.08,.074,.08,.084,.033);
  h.bezierCurveTo(.097,-.012,.035,-.054,0,-.077);
  extrude(h,.019,.02,(p,n)=>mix(0xd15d13,0xffde37,n.z*.75+.3),tr(0,-.309,.294,.206));
  start('Leaves',.015,.335);
  // Rosette leaves arch out from their bases. Axis sections rise towards the tips.
  function leaf(a,dist,high,w,hue){
    const forward=V(sin(a),0,cos(a)),right=V(cos(a),0,-sin(a));
    const axis=forward.clone().multiplyScalar(dist).add(V(0,high,0)).normalize();
    const out=right.clone().cross(axis).normalize();
    surface(16,12,(ph,f)=>{
      let k=.000002+.999996*(1-cos(PI*f))/2;
      const r=w*pow(sin(PI*k),.48)*(1.14-.35*k);
      const rib=cos(ph);
      const p=forward.clone().multiplyScalar(.052+dist*k)
        .addScaledVector(right,sin(ph)*r)
        .addScaledVector(out,r*(.62*rib+.14*pow(max(0,rib),9)))
        .add(V(0,-.026+high*k-.023*sin(k*PI),0));
      const green=mix(0x03332c,hue,pow(k,1.37));
      let c=mix(green,0xdef36e,max(0,k-.69)*1.8+pow(max(0,rib),10)*.13*k);
      c=shade(c,.78+.22*rib+.14*k);
      if(f===1)c=mix(c,0xffcf6e,.43);
      return [p.x,p.y,p.z,c];
    });
  }
  const tones=[0x74d458,0x40b85a,0x88d858,0x44d56d,0x77e46d];
  for(let i=0;i<8;i++)leaf(.44+i*tau/8,.397+.038*cos(i*1.83),.203+.053*sin(2.7*i),.161,tones[i%5]);
  for(let i=0;i<6;i++)leaf(-.215+i*tau/6,.262,.349+.057*sin(2.12*i),.154,tones[(i+2)%5]);
  for(let i=0;i<3;i++)leaf(1.05+i*tau/3,.111,.474+.04*(i===1),.124,tones[(i+2)%5]);
  fit(['A','Leaves']);
}


// Midnight vinyl peeking out of a ivory and teal jacket, with a candy-pink label and eighth note.
function record(){
  transform=tr(.005,.055,.022,-.075,-.145,.021);
  start('B',.24,.31);
  const grooves=(a,r,j)=>{
    const l=pow(abs(cos(a+.79)),15)*.71;
    const c=mix(0x100c27,cos(a)>.1?0x9b89ca:0x5355b7,l);
    return shade(c,j%2?1.02:.82);
  };
  const tracks=[];
  for(let i=0;i<17;i++)tracks.push([.026+(i%2?.0008:0),.426-i*.015,grooves]);
  profile([[-.023,.025,0x151128],[-.023,.43,0x302353],[-.019,.439,0x161533],[.012,.44,0x262144],
    [.021,.438,0x3c2f59],[.026,.432,0xc79dc7],...tracks,
    [.026,.172,0x11102a],[.031,.163,0x82154c],[.033,.159,0xff85c4],
    [.032,.148,0xff3f98],[.033,.047,0xed1c75],[.034,.036,0xff8abb],[.029,.026,0x4c0a3b],
    [.022,.022,0x0d1026],[-.023,.022,0x0d1026]
  ],96,tr(0,0,0,PI/2));
  transform=tr(-.015,-.155,-.045,0,.065,.09);
  function card(y1,y2,d,col,z,bevel=.012){
    const s=new T.Shape();
    s.moveTo(-.455,y1);s.lineTo(.455,y1);s.lineTo(.455,y2);s.lineTo(-.455,y2);s.closePath();
    extrude(s,d,bevel,col,tr(0,0,z));
  }
  card(-.28,.13,.025,0x428893,-.067);
  card(-.293,-.004,.012,(p,n)=>mix(0x55adba,0xfbf3d4,.97+1.06*p.y+n.y*.53),.188);
  card(-.019,-.012,.002,0xfff1ad,.211,.003);
  card(-.248,-.241,.002,0x086474,.212,.002);
  for(let side of [-.456,.456])include(new T.BoxGeometry(.012,.277,.251),0x157188,tr(side,-.146,.058));
  include(new T.BoxGeometry(.916,.014,.251),0x154b69,tr(0,-.285,.058));
  for(let i=-6;i<=6;i++){
    const a=abs(i),h=.012+.067*pow(1-.12*a,.5)*(.5+.5*cos(i*2.37));
    oval(i*.061,-.127,.211,.016,h*1.11,.011,i%2?0x9e2353:0x175772,0,0,0,8);
  }
  transform=tr(.03,.02,.168,0,0,-.076);
  const note=(p,n)=>mix(0xb10f5c,0xff469d,.83+n.y*.37+n.z*.16);
  oval(.186,.202,.013,.087,.07,.044,note,0,0,.38,28);
  cable([[.245,.232,.012],[.248,.327,.012],[.26,.431,.012],[.28,.441,.012],[.365,.402,.012],[.384,.344,.012],[.375,.31,.012]],.029,note,28,12);
  oval(.375,.31,.013,.029,.029,.029,note,0,0,0,10);
  fit(['B']);
}
// Tapered laminated dough. The spine curls towards the viewer as the horns
// approach the board. Overhanging shoulders hide the darker interior folds.
function croissant(){
  start('C',.015,.345);
  transform=tr();
  const spine = (u,ph,r,col)=>{
    const a=1.962*u, sa=sin(a), ca=cos(a), cp=cos(ph), sp=sin(ph);
    const lamb=r*(1+.024*sin(3*ph+a*2)+.014*cos(7*ph+a*3));
    const x=.35*sa+lamb*sa*(.76*cp-.2*sp);
    const height=.167*ca + lamb*cp*(1-.61*sa*sa)+.001*sa;
    const y=height<-.118?-.118+.19*(height+.118):height;
    const z=.195*(1-ca)+.85*lamb*sp+.011*cos(6*u);
    const tint=.96+.06*cos(3*ph+a)+.09*cp+.04*sin(a*22+ph*3);
    return [x,y,z,shade(col,tint)];
  };
  const b=u=>.078+.195*pow(max(0,1-u*u),.88);
  surface(20,33,(ph,k)=>{
    const u=(2*k-1)*.988;
    return spine(u,ph,.64*b(u)*min(1,.01+12*sin(PI*k)),0x71211a);
  });
  const rows=[
    [-1.025,.605,0x621708],[-.985,.72,0x8c2104],[-.925,.80,0xa7370b],
    [-.872,.854,0xbd421a],[-.811,.914,0xf48d39],[-.788,.901,0xc85620],
    [-.704,.934,0xffc573],[-.671,.918,0xe76a29],[-.596,.972,0xffbf74],
    [-.502,.993,0xfa8837],[-.316,1.04,0xe86927],[-.061,1.052,0xce4819],
    [.188,1.036,0xb63215],[.39,1.009,0x90200e],[.52,.98,0xc5401d],
    [.605,.967,0xf67d32],[.655,.935,0xab3112],[.725,.91,0xe8662e],
    [.785,.85,0x982211],[.867,.798,0x741a0c],[.926,.70,0x591205],[1.042,.59,0x42130c]
  ];
  // Five readable, deep folds and two small coiled ends.
  const breaks=[-.942,-.618,-.266,.253,.61,.94];
  for(let j=0;j<5;j++){
    const a=breaks[j],z=breaks[j+1];
    surface(36,rows.length-1,(ph,f,k)=>{
      const [u0,r,col]=rows[k];
      const u1=(a+z)*.5+(z-a)*.5*u0;
      const u=u1+(.05*sin(ph*2+u1*3.1)+.033*sin(ph-1.6)+.035*sin(ph+.5)*u1)*(1-.9*u1*u1);
      const scale=j===2?1.028:j===0||j===4?.949:1;
      return spine(u,ph,b(u)*r*scale,col);
    });
  }
  for(const s of [-1,1]){
    surface(24,20,(ph,f)=>{
      const a=1.55*pow(sin(f*PI*.5),.72);
      const cx=.362-.19*f*f, cy=.032-.14*sin(1.56*f), cz=.145+.14*f;
      const r=.098*pow(sin(PI*(.185+.815*f)),.58)*(1-.42*f)*(1+.067*cos(f*18.6+ph));
      const x=s*cx+cos(ph)*cos(a)*r*s;
      const h=cy+-cos(ph)*sin(a)*r;
      const y=h<-.118?-.118+.19*(h+.118):h;
      const z=cz+sin(ph)*r;
      const hue=mix(0x78190d,0xf78a41,.32+.33*cos(f*20)+.1*sin(ph));
      return [x,y,z,hue];
    },null,s<0);
  }
  fit(['C']);
}// Trefoil key with an ornate bow, gemstone, inset shank and a two-step bit.
function key(){
  start('K',.58,.228);
  transform=tr(0,0,0,.025,-.145,-.701);
  const brass=0xf0a717,gold=0xffcc20,rim=0xffed7e,patina=0x994609;
  for(let i=-1;i<=1;i++){
    const a=i*PI/2;
    const x=.152*sin(a),y=.246+.166*cos(a);
    ring(x,y,0,.135,.062,(p,n)=>mix(brass,rim,.15+.66*abs(n.z)),0,0,0,48,14);
    ring(x,y,.056,.136,.013,gold,0,0,0,48,8);
    ring(x,y,.046,.16,.01,0xffea75,0,0,0,48,8);
  }
  profile([
    [-.666,.003,0x692619],[-.666,.052,0xab591b],[-.675,.058,0xf8a927],[-.671,.066,rim],
    [-.66,.07,gold],[-.52,.07,brass],[-.512,.086,rim],[-.505,.1,gold],
    [-.489,.106,brass],[-.478,.098,gold],[-.472,.075,rim],[-.444,.078,patina],
    [-.443,.076,gold],[-.101,.076,gold],[-.089,.075,patina],[-.081,.089,brass],
    [-.077,.107,rim],[-.053,.124,gold],[-.032,.122,brass],[-.014,.104,gold],
    [-.007,.086,patina],[.008,.109,brass],[.051,.119,rim],[.09,.075,brass],[.24,.058,gold],[.24,.003,brass]
  ],32);
  for(let i=-1;i<=1;i+=2){
    oval(i*.089,.045,.009,.054,.056,.054,gold);
    oval(i*.005,.242,i*.042,.125,.129,.054,brass,0,0,0,20);
    ring(0,.242,.091*i,.092,.019,rim,0,0,0,32,8);
    include(new T.IcosahedronGeometry(.095,0), (p,n)=>mix(0x006eab,0x1adcff,.27+n.y*.57+abs(n.z)*.31),tr(0,.242,.111*i,0,0,.41));
    for(let s=0;s<6;s++)oval(.094*sin(s*PI/3),.242+.094*cos(s*PI/3),.11*i,.018,.018,.019,rim,0,0,0,8);
  }
  ring(0,-.442,.001,.076,.007,rim,PI/2);
  const bit=new T.Shape();
  bit.moveTo(.016,-.657);bit.lineTo(.226,-.657);bit.lineTo(.226,-.614);bit.lineTo(.153,-.614);
  bit.lineTo(.153,-.56);bit.lineTo(.248,-.56);bit.lineTo(.248,-.515);bit.lineTo(.016,-.515);bit.closePath();
  extrude(bit,.054,.012,(p,n)=>mix(brass,gold,.57+n.y*.35),tr());
  fit(['K']);
}
plant();record();croissant();key();

const doc=new Document(), gltfScene=doc.createScene('RooftopKey'),buffer=doc.createBuffer();
for(const [name,obj] of Object.entries(meshes)){
 const acc=(data,type)=>doc.createAccessor().setType(type).setBuffer(buffer).setArray(data);
 const mat=doc.createMaterial(name).setRoughnessFactor(obj.rough).setMetallicFactor(obj.metal);
 const prim=doc.createPrimitive()
   .setAttribute('POSITION',acc(new Float32Array(obj.pos),'VEC3'))
   .setAttribute('NORMAL',acc(new Float32Array(obj.normal),'VEC3'))
   .setAttribute('COLOR_0',acc(new Uint8Array(obj.rgb.map(v=>Math.round(255*v))),'VEC3').setNormalized(true))
   .setIndices(acc(new Uint16Array(obj.idx),'SCALAR')).setMaterial(mat);
 const mesh=doc.createMesh(name).addPrimitive(prim);
 gltfScene.addChild(doc.createNode(name).setMesh(mesh));
 const b=new T.Box3().setFromArray(obj.pos);
 console.log(name,obj.pos.length/3, 'vertices',obj.idx.length/3,'tris',b.min.toArray().map(n=>n.toFixed(2)),b.max.toArray().map(n=>n.toFixed(2)));
}
doc.getRoot().setDefaultScene(gltfScene);
const io=new NodeIO().registerExtensions([KHRDracoMeshCompression]).registerDependencies({
 'draco3d.encoder':await draco3d.createEncoderModule(), 'draco3d.decoder':await draco3d.createDecoderModule()
});
if(process.env.PREVIEW)fs.writeFileSync('geometries.json',JSON.stringify(meshes));
await doc.transform(draco({method:'edgebreaker',quantizePosition:15,quantizeNormal:12,quantizeTexcoord:14,encodeSpeed:4,decodeSpeed:8}));
await io.write(file,doc);
const check=await io.read(file);
for(let node of check.getRoot().listNodes()){
 const prim=node.getMesh().listPrimitives()[0];
 if(!prim.getAttribute('COLOR_0').getNormalized())throw new Error('Unnormalized colors!');
}
console.log('Verified GLB:',fs.statSync(file).size,'bytes');
