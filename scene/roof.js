// A 10 × 5.62 tabletop set. All positions are in world units, Y up, eye on +Z.
// Static parts share materials and are baked into a single geometry per finish.
import * as T from './three.js';
import {RoundedBoxGeometry} from './three.js';
import {mergeGeometries} from './three.js';

export function createRoof(createCat,foley=()=>{}) {
 const group=new T.Group(),pi=Math.PI,TAU=2*pi,S=Math.sin,C=Math.cos;
 const V=(...xyz)=>new T.Vector3(...xyz),vy=V(0,1,0);
 let seed=3412;const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(n,b));
 const place=(g,item,x=0,y=0,z=0)=>{g.add(item);item.position.set(x,y,z);return item};
 const layer=(x=0,y=0,z=0,g=group)=>place(g,new T.Group(),x,y,z);
 const lit=(metalness,roughness,extras={})=>new T.MeshStandardMaterial({vertexColors:true,metalness,roughness,...extras});
 const matt=lit(.025,.69),metal=lit(.81,.25),enamel=lit(.16,.29),soft=lit(0,.96);
 const flame=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
 const glass=lit(.27,.12,{transparent:true,opacity:.32,depthWrite:false});
 const gold=0xf5b858,pale=0xffdb87,bronze=0xad5424,blue=0x21818b,mid=0x184356,ebony=0x311f32;
 const sphere=new T.SphereGeometry(1,36,18),bud=new T.SphereGeometry(1,18,11),
       pebble=new T.SphereGeometry(1,9,7);
 const orb=r=>r>.27?sphere:r>.12?bud:pebble;
 function add(g,geo,col,m=matt,x=0,y=0,z=0) {
  const mesh=place(g,new T.Mesh(geo,m),x,y,z);
  mesh.userData.tint=new T.Color(col);
  return mesh;
 }
 function ell(g,x,y,z,w,h,d,col,m=matt,geo=orb(Math.max(w,h,d))){
  const a=add(g,geo,col,m,x,y,z);a.scale.set(w,h,d);return a;
 }
 function plank(g,x,y,z,w,h,d,r,col,m=matt){
  return add(g,new RoundedBoxGeometry(w,h,d,r>.05?2:1,r),col,m,x,y,z);
 }
 function stem(g,a,b,r,c,m=metal,tip=r,sides=Math.max(r,tip)>.12?24:r<.032?8:14){
  const v=V(...a),d=V(...b).sub(v),l=d.length();
  const axis=add(g,new T.CylinderGeometry(tip,r,l,sides),c,m,...v.addScaledVector(d,.5).toArray());
  axis.quaternion.setFromUnitVectors(vy,d.normalize());return axis;
 }
 function cord(g,points,r,c,m=matt,steps=22){
  return add(g,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>V(...p))),steps,r,6,false),c,m);
 }
 function loop(g,x,y,z,r,thick,c,m=metal){
  return add(g,new T.TorusGeometry(r,thick,9,r>.8?96:60),c,m,x,y,z);
 }
 function bake(g){
  const groups=new Map();
  for(const node of g.children.slice()){
   if(!node.isMesh||!node.userData.tint)continue;
   const mat=node.material;
   if(!groups.has(mat))groups.set(mat,[]);
   // Preserve shared vertices and discard unused UVs before concatenating.
   // Only bevelled planks arrive without an index.
   const geo=node.geometry.clone();
   if(!geo.index){
    const index=new Uint16Array(geo.attributes.position.count);
    for(let i=0;i<index.length;i++)index[i]=i;
    geo.setIndex(new T.BufferAttribute(index,1));
   }
   if(!mat.map)geo.deleteAttribute('uv');
   node.updateMatrix();geo.applyMatrix4(node.matrix);
   const v=geo.attributes.position,n=v.count,data=new Float32Array(n*3);
   for(let i=0;i<n;i++)node.userData.tint.toArray(data,i*3);
   geo.setAttribute('color',new T.BufferAttribute(data,3));
   groups.get(mat).push(geo);
   g.remove(node);
  }
  for(const [mat,parts] of groups){
   const geo=mergeGeometries(parts,false);
   g.add(new T.Mesh(geo,mat));
   for(const p of parts)p.dispose();
  }
  return g;
 }
 // Far plane: the same painted skyline as the game, with a soft lens and moving curtains of aurora.
 const city=new T.TextureLoader().load('assets/sky-pot.webp?v=24',()=>window.diorama?.roof?.());city.colorSpace=T.SRGBColorSpace;
 const sky=new T.ShaderMaterial({toneMapped:false,depthWrite:false,
  uniforms:{city:{value:city},season:{value:0},sec:{value:0}},
  vertexShader:'varying vec2 tex; void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:String.raw`
  uniform sampler2D city;uniform float sec;uniform int season;varying vec2 tex;
  void main(){
   // Fit the exact 1672 × 941 source into the 2048 × 1024 guttered atlas.
   // Lighting and aurora use scene UVs, not padded texture coordinates.
   vec2 uv=tex,atlas=vec2(2048.,1024.),coverage=vec2(1672.,941.)/atlas;
   vec2 cityUV=vec2(188.,42.)/atlas+uv*coverage,ofs=vec2(.0013,.0022)*coverage;
   vec3 col=.36*texture2D(city,cityUV).rgb+.16*(texture2D(city,cityUV+ofs).rgb+texture2D(city,cityUV-ofs).rgb+texture2D(city,cityUV+vec2(-ofs.x,ofs.y)).rgb+texture2D(city,cityUV+vec2(ofs.x,-ofs.y)).rgb);
   float lum=dot(col,vec3(.2126,.7152,.0722));
   // Window glass catches the last light against the far silhouettes.
   float pane=smoothstep(.19,.62,lum)*smoothstep(.0,.28,col.r-col.b)*(1.-smoothstep(.35,.52,uv.y));
   float house=dot(floor(uv*vec2(65.,35.)),vec2(321.4,79.7));
   col*=vec3(.83,.82,.94)+pane*(.4+.54*sin(sec*.93+house));
   if(season==1){
    float sky=clamp(uv.y*1.72-.33,0.,1.);
    float sun=length((uv-vec2(.335,.575))*vec2(1.78,1.));
    col=mix(col*vec3(1.8,.89,.53),mix(vec3(.94,.28,.086),vec3(.54,.137,.24),sky)*(.59+lum),.5*sky);
    col+=vec3(.86,.47,.12)*exp(-sun*4.9)+vec3(1.,.98,.68)*(1.-smoothstep(.043,.047,sun));
   }
   if(season==2) col=mix(col*vec3(.62,.85,1.),vec3(.49,.69,.94),.08+.22*lum);
   if(season==3){
    col*=vec3(.38,.57,.72);
    float x=uv.x, ridge=.67+.066*sin(13.*x+sin(sec*.18))+.045*cos(x*21.-sec*.23);
    float y=uv.y-ridge;
    float wisp=.7+.12*sin(x*173.+sec*.25)+.12*sin(x*81.+sin(sec*.6))+.07*cos(x*310.+sec*.8);
    vec3 silk=mix(vec3(.035,.9,.51),vec3(.16,.27,.68),smoothstep(.0,.23,y));
    col+=silk*wisp*exp(-abs(y)*8.8)*smoothstep(-.072,.009,y);
    col+=vec3(.015,.19,.16)*exp(-abs(y-.15)*4.3);
   }
   if(season==4){
    // The downpour belongs to the distant skyline. Keep the guests,
    // telescope and cat in the dry, in front of the streaks.
    col*=vec3(.51,.78,1.13);
    col+=vec3(.04,.155,.245)*smoothstep(.42,1.,uv.y);
    for(int i=0;i<2;i++){
     float depth=float(i);
     vec2 lane=vec2((uv.x-.088*uv.y)*(86.+depth*47.),uv.y*(2.25+depth));
     float seed=fract(sin(floor(lane.x)*83.9+depth*211.5)*184.2);
     lane.y+=sec*(1.34+seed*.47)+seed*73.;
     float dx=abs(fract(lane.x)-.5);
     float aa=max(.052,fwidth(lane.x)*.64);
     float tail=fract(lane.y);
     float rain=(1.-smoothstep(.0,aa,dx))*smoothstep(.0,.022,tail)*(1.-smoothstep(.022,.206,tail));
     col+=vec3(.28,.48,.61)*rain*(.18+.54*seed);
    }
   }
   if(season==5){
    // Plum twilight, distant pinpricks of light and two quiet shooting stars.
    vec2 space=vec2(1.78*uv.x,uv.y);
    float above=smoothstep(.41,.72,uv.y);
    vec3 dusk=mix(vec3(.72,.168,.093),vec3(.053,.036,.235),smoothstep(.39,.87,uv.y));
    col=mix(col*vec3(1.09,.69,.98),dusk*(.73+lum),above*.92);
    float silk=uv.y-.56-.36*uv.x-.043*sin(uv.x*12.+sec*.09);
    col+=exp(-85.*silk*silk)*vec3(.17,.084,.28)*smoothstep(.26,.72,uv.y);
    vec2 grid=space*21.;
    vec2 cell=floor(grid);
    vec2 rnd=fract(sin(vec2(dot(cell,vec2(18.53,54.02)),dot(cell,vec2(46.43,28.96))))*1352.);
    float d=length(fract(grid)-.15-.7*rnd);
    float sz=.016+.043*pow(rnd.x,4.);
    float spot=1.-smoothstep(.0,sz+max(.018,fwidth(grid.x)),d);
    col+=vec3(.91,.81,1.)*above*spot*(.77+.22*sin(sec*1.76+39.*rnd.y));
    for(int i=0;i<2;i++){
     float k=float(i),u=fract(.112*sec+k*.5+.12)*4.25;
     vec2 v=space-vec2(1.79-.86*u-.59*k,.94-.4*u+.114*k);
     float streak=abs(v.y-.465*v.x);
     float w=1.-smoothstep(.0,.0051,streak);
     float head=1.-smoothstep(.0,.017,length(v));
     float tail=w*smoothstep(-.007,.012,v.x)*(1.-smoothstep(.0,.217,v.x));
     col+=vec3(.89,.56,.29)*(head+tail)*sin(3.14159*clamp(u,0.,1.));
    }
   }
   if(season==6){
    // The morning breaks in the east. Keep the silhouette of the painted
    // roofs and let the light reach the top of the city before the street.
    float horizon=smoothstep(.415,.66,uv.y);
    vec3 peach=mix(vec3(1.,.536,.286),vec3(.78,.332,.446),smoothstep(.526,.797,uv.y));
    vec3 morning=mix(peach,vec3(.184,.369,.734),smoothstep(.696,.987,uv.y));
    vec2 disk=(uv-vec2(.742,.631))*vec2(1.78,1.);
    float radius=length(disk);
    col=col*vec3(1.6,1.04,.768)+vec3(.078,.041,.086);
    col=mix(col,morning*(.94+.53*lum),.896*horizon);
    col+=vec3(.82,.489,.156)*exp(-radius*7.49);
    col+=vec3(.49,.405,.381)*(1.-smoothstep(.043,.047,radius));
   }
   col*=1.-.84*dot(uv-.5,uv-.5);gl_FragColor=vec4(col,1.);
   #include <colorspace_fragment>
   // Half a display code of spatial dither prevents posterisation. No time
   // component: the grain stays still even while the framing changes.
   float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
   gl_FragColor.rgb+=(grain-.5)/255.;
  }`});
 const horizon=place(group,new T.Mesh(new T.PlaneGeometry(17.04,9.58),sky),0,0,-6.7);
 horizon.renderOrder=-5;
 // Radial bakes for contact shadows, reflections in the floor and local bulb halos.
 function radial(){
  const cn=document.createElement('canvas');cn.width=cn.height=512;
  const c=cn.getContext('2d'),r=c.createRadialGradient(256,256,0,256,256,256);
  for(const [k,a] of [[0,1],[.14,.86],[.34,.52],[.66,.14],[1,0]])r.addColorStop(k,'rgba(255,255,255,'+a+')');
  c.fillStyle=r;c.fillRect(0,0,512,512);
  const mask=new T.CanvasTexture(cn);mask.colorSpace=T.NoColorSpace;return mask;
 }
 const blur=radial(),shade=new T.MeshBasicMaterial({color:0x240d28,transparent:true,map:blur,opacity:.95,depthWrite:false});
 // Project all contact patches in one draw, using the same dimensions
 // as the physical bedding, tripod, and paws. All layers share the tabletop.
 const matrix=new T.Matrix4(),shadows=place(group,new T.InstancedMesh(new T.PlaneGeometry(1,1),shade,7));
 shadows.instanceMatrix.setUsage(T.DynamicDrawUsage);shadows.frustumCulled=false;
 function shadow(x,y,z,w,d,angle=0){
  const c=C(angle),s=S(angle);
  matrix.set(w*c,-d*s,0,x, 0,0,1,y, -w*s,-d*c,0,z, 0,0,0,1);
  shadows.setMatrixAt(shadows.count++,matrix);
 }
 const warmGlow=new T.SpriteMaterial({map:blur,color:0xff9b32,transparent:true,blending:T.AdditiveBlending,opacity:.61,depthWrite:false});
 function glow(g,x,y,z,size){const a=place(g,new T.Sprite(warmGlow),x,y,z);a.scale.setScalar(size);return a}
 const fixed=layer();
 // Walnut floor, alternating grain directions and brass-headed nails.
 const floor=-2.09;
 for(let i=0;i<8;i++){
  const z=-2.45+i*.79;
  plank(fixed,0,floor-.13,z,12.4,.26,.778,.053,[0x9b543c,0x965039,0xb16344][i%3]);
  for(let j=0;j<4;j++){
   const off=z-.33+j*.17;
   cord(fixed,Array.from({length:9},(_,k)=>[k*1.5-6,floor,off+random()*.095]),.006,0x86422e,matt,18);
  }
  for(const s of [-1,1])ell(fixed,s*3.4,floor+.003,z,.046,.014,.046,bronze,metal);
 }
 const railY=-1.05,rz=-2.03;
 plank(fixed,0,railY-.095,rz,12.25,.19,.54,.076,0xac5834);
 plank(fixed,0,railY-.237,rz,12.25,.106,.47,.046,0x703529);
 plank(fixed,0,railY-.143,rz+.275,12.25,.028,.028,.013,gold,metal);
 for(let i=-13;i<=13;i++){
  const x=i*.46;
  stem(fixed,[x,floor,rz],[x,railY-.17,rz],.061,mid,metal,.052,9);
  ell(fixed,x,railY-.44,rz,.083,.086,.083,bronze,metal);
 }
 for(const s of [-1,1]){
  const x=5.12*s;
  plank(fixed,x,-1.47,rz,.41,1.28,.6,.07,0x703c31);
  plank(fixed,x,-.92,rz,.56,.19,.69,.055,0xb76e47);
  stem(fixed,[x,-.85,rz],[x,2.95,rz],.071,mid);
  for(const y of [-.7,-.53,1.82,1.91,2.83])stem(fixed,[x,y,rz],[x,y+.055,rz],.098,gold);
 }
 // Garden lantern.
 const lantern=layer(-4.67,railY,rz+.14);
 for(const y of [.04,.21,1.04]){
  const r=y===.04?.47:.36;
  stem(lantern,[0,y,0],[0,y+.078,0],r,y===.21?gold:mid,metal,r*.94,6);
 }
 stem(lantern,[0,.24,0],[0,1.09,0],.28,0xffd686,glass,.34,6);
 stem(lantern,[0,1.09,0],[0,1.43,0],.48,mid,metal,.11,6);
 stem(lantern,[0,1.12,0],[0,1.16,0],.46,gold,metal,.415,6);
 ell(lantern,0,1.47,0,.1,.116,.1,gold,metal);
 for(let i=0;i<6;i++)stem(lantern,[.3*S(i*pi/3),.19,.3*C(i*pi/3)],[.36*S(i*pi/3),1.08,.36*C(i*pi/3)],.026,bronze);
 ell(lantern,0,.66,0,.19,.375,.19,0xffefb5,flame);
 glow(lantern,0,.72,.397,1.88);
 bake(lantern);bake(fixed);
 const lamp=place(group,new T.PointLight(0xffaf50,4,8,2),-4.1,.38,-.88);

 const cat=createCat(),friend=createCat(true);
 group.add(cat.group,friend.group);
 cat.group.scale.setScalar(3.25);friend.group.scale.setScalar(1.76);
 friend.group.position.set(-2.79,floor+.007,.05);friend.group.rotation.y=.27;

 // Recolour only the two ribbon islands and the knot in the 1024² atlas.
 // The per-actor material keeps the balcony, sleeping guest and bell intact.
 const sapphire={value:0};
 cat.group.traverse(mesh=>{
  if(!mesh.isSkinnedMesh||mesh.material.name!=='Mat_Plush_Body')return;
  const material=mesh.material,coat=material.onBeforeCompile;
  const program=material.customProgramCacheKey()+'-sapphire';
  material.customProgramCacheKey=()=>program;
  material.onBeforeCompile=(shader,renderer)=>{
   coat(shader,renderer);
   shader.uniforms.rkSapphire=sapphire;
   shader.fragmentShader='uniform float rkSapphire;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    #ifdef USE_MAP
     vec2 texelPos=vMapUv*1024.;
     if(rkSapphire>.5 && texelPos.x<371. && texelPos.y>756. && texelPos.y<869.){
      float sheen=diffuseColor.g;
      diffuseColor.rgb=vec3(.01,.018,.095)+sheen*vec3(.052,.48,1.96);
     }
    #endif
   `);
  };
 });
 const brooch=layer(0,-.006,.051,cat.sockets.neck);
 ell(brooch,0,0,-.005,.036,.038,.013,gold,metal,bud);
 const gem=add(brooch,new T.IcosahedronGeometry(1,0),0x2083ff,enamel,0,0,.007);
 gem.scale.set(.031,.033,.017);
 gem.rotation.z=.25;
 ell(brooch,-.011,.012,.022,.007,.006,.003,0xdcffff,flame);
 bake(brooch);
 brooch.visible=false;

 // Tufted pillow. Vertex displacement shapes scallops around the cat and a sunk seat.
 const bed=layer(0,floor,0),rim=layer(0,floor,0),quilt=layer(0,floor,0);
 const puff=new T.SphereGeometry(1,104,24),vert=puff.attributes.position;
 for(let i=0;i<vert.count;i++){
  const x=vert.getX(i),z=vert.getZ(i),radius=Math.hypot(x,z),theta=Math.atan2(z,x);
  const scallop=.06*S(theta*13)*radius**5+.028*S(theta*22+.6)*radius;
  vert.setXYZ(i,x*(1+.045*S(theta*13)),vert.getY(i)+scallop-.58*(1-radius**2),z);
 }
 puff.computeVertexNormals();
 ell(bed,0,.305,0,2.14,.44,1.49,0x368f88,soft,puff);
 for(const [g,y,wx,wz,r,c] of [[bed,.29,2.15,1.5,.029,pale],[rim,.13,2.25,1.59,.118,0xaa5430],[rim,.31,2.31,1.64,.089,0xc17b35],[rim,.44,2.31,1.65,.046,pale]]){
  const ring=loop(g,0,y,0,1,r/2,c,g===bed?metal:matt);ring.rotation.x=pi/2;ring.scale.set(wx,wz,2);
 }
 const wicker=new T.SphereGeometry(1,12,8);
 for(let i=0;i<66;i++){
  const a=i/66*TAU;
  ell(rim,2.282*S(a),.24,1.635*C(a),.12,.195,.057,i%2?0xa6522c:0xd68143,matt,wicker).rotation.set(0,a,-.31);
 }
 function textile(){
  const bitmap=document.createElement('canvas');bitmap.width=bitmap.height=512;
  const c=bitmap.getContext('2d');c.setTransform(4,0,0,4,0,0);c.fillStyle='#be3835';c.fillRect(0,0,128,128);
  for(let k=0;k<2;k++){
   c.translate(0,128*k);c.rotate(-k*pi*.5);
   for(const [y,h,color] of [[0,40,'#3f17389c'],[62,4,'#ffb747dc'],[53,2,'#fef5b0d1'],[75,2,'#fef5b0d1'],[12,3,'#fe927e']]){
    c.fillStyle=color;c.fillRect(0,y,128,h);
   }
   for(let i=1;i<128;i+=3){c.fillStyle=i%2?'#ffffff1d':'#3c114735';c.fillRect(0,i,128,1)}
  }
  const m=new T.CanvasTexture(bitmap);m.colorSpace=T.SRGBColorSpace;m.wrapS=m.wrapT=T.RepeatWrapping;m.repeat.set(5,3);return m;
 }
 const mat=new T.MeshStandardMaterial({roughness:.98,map:textile(),side:T.DoubleSide});
 const cloth=new T.PlaneGeometry(1,1,56,47);
 function fold(u,v){
  const x=-1.21+u*2.54+.35*v,z=-.41+v*2.37+.043*S(u*5),r=Math.hypot(x/2.31,z/1.65);
  const tuck=clamp((r-1.026)*7.3);
  const y=.631+.037*S(31*u+v*2)+.025*S(13*u+v*3)-.58*tuck-.047*S(v*13)*tuck;
  return [x,Math.max(.052,y),z];
 }
 const attr=cloth.attributes.position;
 for(let i=0;i<attr.count;i++)attr.setXYZ(i,...fold(cloth.attributes.uv.getX(i),1-cloth.attributes.uv.getY(i)));
 // Lay warp threads by surface distance so the plaid retains its scale down the rim.
 for(let i=57;i<attr.count;i++){
  const dx=attr.getX(i)-attr.getX(i-57),dy=attr.getY(i)-attr.getY(i-57),dz=attr.getZ(i)-attr.getZ(i-57);
  const v=cloth.attributes.uv;
  v.setY(i,v.getY(i-57)+Math.hypot(dx,dy,dz)/2.62);
 }
 cloth.computeVertexNormals();place(quilt,new T.Mesh(cloth,mat));
 for(let k=0;k<27;k++){
  const [x,y,z]=fold(k/26,1);stem(quilt,[x,y,z],[x+.04,.031,z+.14],.021,pale,matt,.036,7);
 }
 for(const g of [bed,rim,quilt])bake(g);
 // Tripod with brass adjusters, a flared refractor and a doublet objective.
 const scope=layer(3.02,0,.03),tube=layer(0,.098,0,scope),trim=layer(0,0,0,tube),optic=layer(0,0,0,tube);
 const legs=[[-.84,floor,.74],[.21,floor,-.86],[.82,floor,.61]];
 for(const p of legs){
  const [x,y,z]=p,b=[x*.62,y*.62,z*.62];
  stem(scope,p,[0,-.05,0],.065,mid,enamel,.087);
  stem(scope,b,[0,-.12,0],.086,0x793621,matt,.101);
  stem(scope,b,[x*.68,y*.68,z*.68],.101,gold);
  stem(scope,[x*.78,y*.78,z*.78],[0,-1.47,0],.028,bronze);
  ell(scope,x,y+.05,z,.12,.08,.107,gold,metal);
 }
 stem(scope,[0,-1.87,0],[0,.12,0],.044,bronze);
 stem(scope,[0,-.39,0],[0,.24,0],.15,mid,metal);
 for(const y of [-1.52,-.42,-.22,.19])stem(scope,[0,y,0],[0,y+.07,0],.188,gold);
 ell(scope,0,-.06,.22,.11,.11,.12,gold,metal);

 tube.quaternion.setFromUnitVectors(vy,V(.8,.52,.56).normalize());
 function barrel(g,a,b,r,c,m=metal,d=r){
  return stem(g,[0,a,0],[0,b,0],r,c,m,d,r>.35?56:36);
 }
 barrel(tube,-1.42,-.63,.151,bronze,metal,.206);
 barrel(tube,-1.55,-1.32,.224,ebony,enamel);
 barrel(tube,-1.37,-1.29,.223,pale);
 barrel(tube,-.94,.97,.262,blue,enamel,.414);
 barrel(tube,.919,1.14,.453,mid,metal,.471);
 barrel(tube,1.146,1.18,.426,0x184887,enamel);
 for(const [a,b,r] of [[-.94,-.83,.288],[-.08,.04,.366],[.86,.97,.454],[1.14,1.19,.47]])barrel(tube,a,b,r,gold);
 for(const [a,b,r] of [[-.77,-.72,.298],[-.54,-.48,.326],[-.34,-.31,.329],[.65,.72,.413],[.76,.81,.418],[1.0,1.11,.48]])barrel(trim,a,b,r,pale);
 for(let i=0;i<12;i++){
  const a=i/12*TAU;
  ell(trim,.383*C(a),.34,.383*S(a),.035,.04,.036,gold,metal);
 }
 barrel(optic,1.165,1.196,.416,pale);
 ell(optic,0,1.198,0,.381,.13,.382,0x1bbac8,enamel);
 ell(optic,0,1.243,0,.345,.116,.346,0x2a5c9e,enamel);
 ell(optic,-.13,1.36,.097,.083,.01,.054,0xf5ffff,flame);
 stem(optic,[0,.04,-.384],[0,.56,-.39],.085,gold);
 for(const g of [scope,tube,trim,optic])bake(g);

 // A chain of bulbs follows two separate ropes, leaving the cat's head clear.
 const cordage=layer(0,0,-1.56),bulbs=[];
 const chain=(u,right)=>{
  const y=right?3.5-.47*u-1.08*4*u*(1-u):1.81+1.71*u-.832*4*u*(1-u);
  return [right?-.06+u*5.14:-5.08+u*5.06,y,0];
 };
 for(const sign of [-1,1]){
  const y=sign>0?3.03:1.81;
  stem(cordage,[5.12*sign,y,rz+1.56],[sign*5.08,y,0],.042,bronze);
  ell(cordage,5.08*sign,y,0,.074,.074,.074,pale,metal);
 }
 for(const right of [false,true]){
  cord(cordage,Array.from({length:13},(_,i)=>chain(i/12,right)),.026,ebony,matt,42);
  for(let i=1;i<=8;i++){
   const [x,y]=chain(i/9,right),h=(i%2?.13:.2),d=.047;
   stem(cordage,[x,y,0],[x,y-h,0],.017,mid);
   stem(cordage,[x,y-h,0],[x,y-h-.087,0],.062,bronze);
   ell(cordage,x,y-h-.174,d,.088,.127,.089,i%2?0xffebae:0xfffdda,flame);
   bulbs.push([x,y-h-.174,d+.09]);
  }
 }
 bake(cordage);
 const halo=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
  map:blur,color:0xff9b32,transparent:true,blending:T.AdditiveBlending,opacity:.61,depthWrite:false
 }),bulbs.length);
 halo.instanceMatrix.setUsage(T.DynamicDrawUsage);
 halo.frustumCulled=false;cordage.add(halo);
 // The near perch sits above the second cat, suspended from the lighting cable.
 const swing=layer(0,0,0,cordage);
 for (const x of [-3.23,-2.43]){
  const y=chain((x+5.08)/5.06,false)[1];
  stem(swing,[x,y,0],[x,.42,0],.014,bronze);
  ell(swing,x,.42,0,.086,.084,.085,gold,metal);
 }
 stem(swing,[-3.29,.42,0],[-2.37,.42,0],.05,0xb26032,matt);
 bake(swing);
 // Birds are articulated at the ankles and shoulders.
 function tit(sign){
  const root=layer(),body=layer(0,.218,0,root);
  for(const x of [-.088,.083]){
   stem(root,[x,.025,0],[x,.15,0],.02,bronze);
   stem(root,[x,.025,0],[x-sign*.024,.026,.13],.023,bronze);
  }
  ell(body,.255*sign,0,-.14,.245,.07,.092,mid,enamel).rotation.z=.34*sign;
  ell(body,0,.09,0,.252,.225,.21,0xffbb33);
  ell(body,-.076*sign,.278,.037,.24,.221,.208,0x257ac0);
  ell(body,-.129*sign,.252,.081,.192,.15,.181,0xffebbd);
  ell(body,-.157*sign,.295,.242,.051,.056,.046,ebony,enamel);
  ell(body,-.166*sign,.31,.283,.015,.017,.016,0xffffff,enamel);
  stem(body,[-.27*sign,.237,.108],[-.407*sign,.203,.15],.067,0xdf7222,matt,.006,8);
  const wing=layer(.005,.15,.147,body);
  ell(wing,.118*sign,-.036,0,.219,.119,.078,0x184879).rotation.z=.27*sign;
  ell(wing,.161*sign,-.043,.05,.106,.022,.03,0x9fe0ff).rotation.z=.46*sign;
  for(const g of [wing,body,root])bake(g);
  return {root,body,wing,sign,flight:-99,spot:0,perchedAt:-1};
 }
 const birds=[tit(-1),tit(1)];
 const moth=layer(),wings=[];
 for(const sign of [-1,1]){
  const wing=layer(0,0,0,moth);wings.push(wing);
  ell(wing,.135*sign,.053,0,.159,.092,.032,0xf7a247,flame).rotation.z=sign*.51;
  ell(wing,.091*sign,-.073,0,.091,.068,.025,0xffe083,flame);
  ell(wing,.201*sign,.082,.022,.058,.04,.014,0xfff2ae,flame);
  bake(wing);
 }
 ell(moth,0,.02,0,.024,.094,.035,0x662220);glow(moth,0,0,-.07,1.11);bake(moth);
 // Collectibles are layered over the painted moon and above the roof.
 const wreath=layer(-3.85,1.985,-.32),kite=layer(2.09,1.36,-1),crown=layer();
 loop(wreath,0,0,0,.448,.025,pale);
 for(let i=0;i<20;i++){
  const a=i*TAU/20,r=.475+.038*(i%2);
  ell(wreath,r*S(a),r*C(a),0,.05,.112,.027,i%3?pale:gold,metal).rotation.z=1.07-a;
 }
 const sail=new T.BufferGeometry();
 sail.setAttribute('position',new T.Float32BufferAttribute([-.43,0,0,0,.36,0,.39,0,0,0,-.66,0,0,0,.08],3));
 sail.setIndex([0,4,1,1,4,2,2,4,3,3,4,0]);sail.computeVertexNormals();
 const sash=sail.toNonIndexed(),vtx=sash.getAttribute('position');
 const palette=[];
 for(let i=0;i<vtx.count;i++){palette.push(...new T.Color(Math.floor(i/3)%2?0xfe8076:pale).toArray())}
 sash.setAttribute('color',new T.Float32BufferAttribute(palette,3));place(kite,new T.Mesh(sash,matt));
 cord(kite,[[0,-.63,.025],[-.235,-.9,0],[-.078,-1.175,0],[-.21,-1.4,0]],.018,pale);
 for(const [x,y] of [[-.19,-.82],[-.151,-1.1],[-.141,-1.32]])for(const s of [-1,1])
  stem(kite,[x,y,0],[x+.148*s,y+.04*s,0],.006,0xff7350,matt,.078,4);
 stem(crown,[0,-.11,0],[0,.04,0],.481,gold,metal,.498,40);
 for(let i=0;i<9;i++){
  const a=i*TAU/9,h=i%3?.19:.28,x=S(a),z=C(a);
  stem(crown,[x*.432,0,z*.432],[x*.539,h,z*.539],.19,gold,metal,.015,4);
  ell(crown,x*.539,h,z*.539,.044,.048,.045,pale,metal);
 }
 ell(crown,0,.033,.495,.117,.127,.043,0x198fae,enamel);
 for(const g of [kite,wreath,crown])bake(g);
 // The socket tracks head roll and stays on the skull when the cat curls up.
 cat.sockets.head.add(crown);
 crown.position.set(0,.012,0);crown.rotation.z=-.085;crown.scale.setScalar(.228);
 // Snow caps have only two colours. One indexed geometry, 45 transforms.
 const caps=place(group,new T.InstancedMesh(new T.SphereGeometry(1,20,11),
  new T.MeshStandardMaterial({roughness:.96}),45));
 const pearl=new T.Color(0xeaf4ff),ice=new T.Color(0xf5ffff);
 for(let i=0;i<45;i++){
  if(i<43)matrix.makeScale(.37,.09+random()*.075,.302).setPosition((i-21)*.28,railY+.015,rz);
  else matrix.makeScale(.354,.108,.352).setPosition(i===43?-5.12:5.12,-.791,rz);
  caps.setMatrixAt(i,matrix);caps.setColorAt(i,i<43?pearl:ice);
 }
 const count=140,flakeData=new Float32Array(count*3);
 for(let i=0;i<flakeData.length;i++)flakeData[i]=random();
 const flakesGeo=new T.BufferGeometry();flakesGeo.setAttribute('position',new T.BufferAttribute(flakeData,3));
 const flakeMat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{sec:{value:0}},
 vertexShader:'uniform float sec; void main(){vec3 p=position;p.x=(p.x-.5)*16.+.48*sin(sec*.93+p.y*8.);p.y=8.*(fract(p.y-sec*(.063+.08*p.z))-.5);p.z=mix(-4.,2.,p.z);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);gl_PointSize=1.3+3.1*position.z;}',
 fragmentShader:'void main(){float a=1.-smoothstep(.07,.5,length(gl_PointCoord-.5));gl_FragColor=vec4(1.,.98,1.,a*.84);}'});
 const snow=place(group,new T.Points(flakesGeo,flakeMat));snow.frustumCulled=false;
 // Non-shop rewards share the same material atlas and work with any sky.
 // The brass stand is anchored to the existing corner of the railing.
 const nova=layer(-4.67,railY,rz+.14);
 stem(nova,[0,.04,0],[0,.17,0],.47,mid,metal,.43,10);
 stem(nova,[0,.17,0],[0,.27,0],.39,pale,metal,.34,10);
 ell(nova,0,.71,0,.405,.503,.405,0x80fff5,flame);
 for(let j=0;j<8;j++){
  const x=C(j*TAU/8),z=S(j*TAU/8);
  cord(nova,[[x*.302,.226,z*.302],[x*.404,.635,z*.404],[x*.359,.963,z*.359],[x*.23,1.133,z*.23]],.025,bronze,metal,12);
 }
 for(const y of [.30,1.08])stem(nova,[0,y,0],[0,y+.064,0],.366,gold,metal,.366,16);
 stem(nova,[0,1.1,0],[0,1.42,0],.473,blue,metal,.076,8);
 ell(nova,0,1.42,0,.09,.08,.09,gold,metal);loop(nova,0,1.565,0,.118,.028,pale);
 for(const a of [0,pi/2])ell(nova,0,.7,.421,.06,.229,.028,0xfff695,flame).rotation.z=a;
 const shine=place(nova,new T.Sprite(new T.SpriteMaterial({
  map:blur,color:0x7ceae8,transparent:true,blending:T.AdditiveBlending,opacity:.57,depthWrite:false
 })),0,.66,.5);
 shine.scale.setScalar(1.96);bake(nova);

 // A weekly crescent, a suspended chain and a small guiding star.
 const moon=layer(-1.04,2.92,-.5);
 stem(moon,[0,0,0],[0,-.526,0],.012,pale,metal);
 for(let i=0;i<5;i++)ell(moon,0,-.061-i*.10,0,.033,.044,.033,i%2?gold:pale,metal);
 const crescent=new T.Shape();
 crescent.moveTo(.068,.34);
 crescent.bezierCurveTo(-.494,.369,-.456,-.408,.039,-.354);
 crescent.bezierCurveTo(.17,-.34,.263,-.266,.319,-.157);
 crescent.bezierCurveTo(-.043,-.30,-.208,.174,.068,.34);
 const face=new T.ExtrudeGeometry(crescent,{depth:.036,bevelThickness:.025,bevelSize:.021,bevelSegments:3,curveSegments:22});
 add(moon,face,0xffda69,flame,0,-.846,0).rotation.z=.19;
 for(const a of [0,pi/2])ell(moon,.154,-.791,.058,.032,.147,.03,0xfff8db,flame).rotation.z=a;
 loop(moon,0,-.495,0,.052,.016,gold);bake(moon);

 // The referral guest has a rounded, layered mantle rather than hard spikes.
 const hedgehog=layer(3.53,floor+.013,.98),snout=layer(0,.34,0,hedgehog),eyes=layer(-.14,.067,.329,snout);
 for(const x of [-.297,.23])ell(hedgehog,x,.074,.127,.153,.096,.163,0xe48755);
 ell(snout,.061,.089,-.069,.503,.41,.36,0x653338);
 for(let i=0;i<15;i++){
  const a=-.62+3.89*i/14,x=.48*C(a),y=.392*S(a);
  const quill=ell(snout,.071+x,.075+y,-.063,.083,.146,.136,i%2?0x763638:0x915243);
  quill.rotation.z=a-1.17;
  ell(snout,.066+.77*x,.053+.78*y,.166,.073,.108,.122,i%2?0xa85743:0x67323b).rotation.z=a-1.32;
 }
 for(const x of [-.41,.129])ell(snout,x,.228,.199,.115,.123,.097,0xf59760);
 ell(snout,-.143,.003,.15,.383,.3,.263,0xffd79c);
 ell(snout,-.226,-.066,.346,.26,.152,.195,0xffecba);
 ell(snout,-.367,-.036,.476,.088,.075,.08,ebony);
 for(const x of [-.136,.125]){
  ell(eyes,x,0,.067,.049,.063,.044,ebony);
  ell(eyes,x-.017,.015,.103,.016,.02,.013,0xffffff);
 }
 ell(snout,.151,-.098,.329,.057,.038,.038,0xfc8e74);
 for(const g of [hedgehog,snout,eyes])bake(g);

 // A visitor in seasonal plumage. The palette rotates every month in UTC,
 // even when the roof is reopened without a reload.
 const club=layer(-1.864,.656,-1.26),visitor=layer(0,.295,.037,club),plume=layer(.108,-.047,.124,visitor);
 loop(club,0,.354,0,.392,.023,gold);
 stem(club,[0,.73,0],[0,2.75,0],.012,pale);
 stem(club,[-.25,.04,0],[.25,.04,0],.034,gold);
 for(const x of [-.086,.086])stem(club,[x,.042,.016],[x,.138,.016],.021,bronze);
 ell(visitor,0,0,0,.226,.207,.18,0xffc973);
 ell(visitor,-.025,.158,0,.217,.215,.19,0x822861);
 ell(visitor,-.058,.147,.062,.192,.16,.169,0xffebb9);
 stem(visitor,[-.171,.303,0],[-.221,.449,0],.083,0xff946a,matt,.012,12);
 stem(visitor,[.099,.309,0],[.163,.437,0],.083,0xff946a,matt,.012,12);
 for(const x of [-.149,.035]){
  ell(visitor,x,.158,.218,.052,.061,.05,ebony);
  ell(visitor,x-.018,.181,.264,.013,.014,.013,0xffffff);
 }
 stem(visitor,[-.057,.096,.209],[-.065,.053,.313],.049,0xdf6421,matt,.01,8);
 ell(plume,.023,.036,.014,.137,.21,.051,0xffffff).rotation.z=.58;
 bake(club);bake(visitor);bake(plume);
 const feathers=plume.children[0].material=matt.clone();
 const plumage=[0xa15cc7,0xc4406a,0x33b689,0x6583cc,0x9b62d8,0x058888,0xdd5724,0xf0805e,0xbd353e,0x9c6c36,0x68609a,0xcf2a70];
 let month=-1,nextMonth=0,hedgeAt=-99,owlAt=-99,lanternAt=-99;

 // The brass slide telescopes upward. The eyepiece tracks the free cornea
 // in world space; this also works when the kitten is sitting on a quilt.
 const slide=layer(0,.08,0,scope);
 stem(slide,[0,0,0],[0,1,0],.087,pale,metal,.087,20);
 stem(slide,[0,.88,0],[0,.965,0],.122,bronze,metal,.122,20);
 bake(slide);
 const eye=cat.group.getObjectByName('Eye_R');
 const focusEye=V(),sightLine=V(),neutral=new T.Euler(),aim=new T.Quaternion(),baseAim=new T.Quaternion();
 const ease=u=>{u=clamp(u);return u*u*(3-2*u)};
 let looking=false,stillScope=false;

 let clock=0,fly=-99,scopeAt=-99,still=false,mothNear=false;
 function greet(who=cat){
  // Let the optics fold away even on a tap halfway through the approach.
  const age=clock-scopeAt;
  if(age<3.71)scopeAt=clock-4.65+.94*clamp((age-.31)/1.03);
  stillScope=false;
  if(!still)who.react('rooftop_interact');else foley('pet');
 }
 function callGuest(bit,automatic=false) {
  if(bit===8||bit===1){const b=birds[bit===8?1:0];if(!b.root.visible)return false;if(!automatic)greet();if(still||clock-b.flight>.5){b.flight=clock;b.spot=1-b.spot}return true}
  if(bit===16&&moth.visible){greet();fly=clock;mothNear=!mothNear;return true}return false;
 }
 // The pointer is on the projection plane at z=0. Use the last rendered
 // transform so hotspots also follow the parallax angle and a moving perch.
 const focus=V();
 function tap(x,y,eyeZ=10.49){
  const hit=(object,r,dy=0)=>{
   focus.setFromMatrixPosition(object.matrixWorld);
   const k=eyeZ/(eyeZ-focus.z);
   return Math.hypot(x-k*focus.x,y-k*(focus.y+dy))<r;
  };
  if(hedgehog.visible&&hit(hedgehog,.807,.44)){
   hedgeAt=clock;foley('pet');return true;
  }
  if(club.visible&&hit(club,.464,.35)){
   owlAt=clock;foley('joy');return true;
  }
  if(nova.visible&&hit(nova,.545,.716)){
   lanternAt=clock;foley('key');return true;
  }
  if(moth.visible&&hit(moth,.72))return callGuest(16);
  for(const [i,b] of birds.entries())if(b.root.visible&&hit(b.root,.47,.31))return callGuest(i?8:1);
  if(scope.visible&&Math.abs(x-3)<1.54&&y<1.75){
   if(still)stillScope=!stillScope;
   else if(!looking){
    scopeAt=clock;
    cat.react('idle_balcony');
   }
   foley('hint');return true;
  }
  if(hit(cat.group,1.88,1.48)){greet();return true}
  if(friend.group.visible&&hit(friend.group,1,.89)){greet(friend);return true}
  return false;
 }
 const pose={sightX:0,sightY:0,neckX:0,neckY:0};
 const catState={mode:'roof',dt:0,reduced:false,pose},
       friendState={mode:'roof',dt:0,reduced:false,pose:{sightX:.46,sightY:-.36,neckX:.29,neckY:-.22}};
 let shadowKey=-1;
 function update({time,dt,meta,reduced,low}){
  const [a,b,c]=meta.built,extra=meta.extras||0,party=meta.party;
  const granted=(meta.sky!==6||party?.dawn===true)&&(meta.sky!==5||party?.club)&&(meta.sky!==4||party?.rain);
  const s=granted?meta.sky||0:0;
  brooch.visible=party?.charm===true;
  sapphire.value=brooch.visible?1:0;
  clock=time;still=!!reduced;swing.visible=c>=2;
  const t=reduced?0:time;
  nova.visible=!!party?.lamp;lantern.visible=!nova.visible;
  hedgehog.visible=!!party?.referral;club.visible=!!party?.club;moon.visible=!!party?.event;
  if(nova.visible)shine.material.opacity=.53+.075*C(t*2.9)+(reduced?0:.32*Math.exp(-3*(clock-lanternAt)));
  if(moon.visible)moon.rotation.z=.04*S(t*1.31);
  if(hedgehog.visible){
   const age=reduced?99:Math.max(0,clock-hedgeAt),hop=S(pi*clamp(age*2.26));
   const sniff=S(t*4.79)+.22*C(t*9.3);
   hedgehog.position.y=floor+.013+hop*.24;
   snout.position.y=.34+.02*sniff;
   snout.rotation.z=.042*sniff+.218*S(age*16)*Math.exp(-age*2.7);
   eyes.scale.y=reduced?1:1-.961*Math.max(0,1-Math.abs((t+2.4)%4.12-.11)*9);
  }
  if(club.visible){
   if(time>=nextMonth||month<0){
    month=new Date().getUTCMonth();nextMonth=time+60;
    feathers.color.set(plumage[month]);
   }
   const flutter=reduced?0:S(pi*clamp((clock-owlAt)*1.47));
   visitor.position.y=.295+.012*S(2.3*t)+.21*flutter;
   visitor.rotation.z=.096*S(t*1.93)+.24*flutter;
   plume.rotation.y=.31+.065*C(t*2)+flutter*(.62+.49*S(t*35));
  }
  bed.visible=a>=1;rim.visible=a>=2;quilt.visible=a>=3;
  scope.visible=b>0;trim.visible=b>1;optic.visible=b>2;
  cordage.visible=c>=1;friend.group.visible=c>=3;
  wreath.visible=meta.longest>=7;kite.visible=meta.longest>=14;crown.visible=meta.longest>=30;
  sky.uniforms.season.value=s;sky.uniforms.sec.value=t;
  caps.visible=snow.visible=s===2;flakeMat.uniforms.sec.value=t;
  flakesGeo.setDrawRange(0,low?70:count);
  lamp.color.set(s===6?0xffbb8b:s===1?0xff7c37:s===3||nova.visible?0x84f9fb:s===4?0x8fbfff:s===5?0xf5bde9:0xffad48);
  lamp.position.set(s===6?4.68:s===1?-4.6:c?-1.35:-4.19,s===6?2.16:s===1?1.66:c?2.16:.34,s===6?2.28:s===1?2.74:c?1:.92);
  lamp.intensity=(s===6?16:s===1?15:c?6.85:5)+.07*S(2*t);
  const base=(a===3?.637:a?.52:.02);
  if(reduced||!scope.visible)scopeAt=-99;
  if(!reduced||!scope.visible)stillScope=false;
  const ds=stillScope?2:Math.max(0,clock-scopeAt);
  looking=ds<4.68;
  const watch=ease((ds-.31)/1.03)*ease((4.65-ds)/.94);
  const rise=ease((ds-.09)/1.24)*ease((4.64-ds)/1.02);
  cat.group.position.set(.10+watch*.632,floor+base+.079*S(watch*pi),.13-watch*.04);
  cat.group.rotation.y=watch*1.549;
  const key=a+4*(b+4*(c+4*s))+(hedgehog.visible?4096:0)+watch*.5;
  if(shadowKey!==key){
   shadows.count=0;
   shadow(s===1?1.18:.09,floor+.015,-.29,5.32*(s===1?1.55:1),3.98,s===1?.37:0);
   if(friend.group.visible)shadow(-2.82,floor+.016,.1,2.46,2.34);
   if(scope.visible)shadow(scope.position.x,floor+.015,-.06,2.24,2.54);
   if(hedgehog.visible)shadow(3.53,floor+.016,.98,1.42,1.64);
   if(a)shadow(0,floor+base+.048,.49,3.93,2.93);
   const pawsY=floor+(a?base+.027:0)+.014;
   const turn=cat.group.rotation.y,sin=S(turn),cos=C(turn);
   const x=cat.group.position.x+.74*sin,z=cat.group.position.z+.74*cos;
   shadow(x-.39*cos,pawsY,z+.39*sin,.94,1.16,turn);
   shadow(x+.44*cos,pawsY,z-.44*sin,.94,1.16,turn);
   shadows.instanceMatrix.needsUpdate=true;shadowKey=key;
  }
  pose.attentive=looking;
  pose.sightX=.39*S(t*.92)*(1-watch)+.97*watch;
  pose.sightY=.25*C(t*.73)*(1-watch)-.93*watch;
  pose.neckX=.2*S(t*.92)*(1-watch)+.78*watch;
  pose.neckY=.21*C(t*.73)*(1-watch)-.89*watch;
  pose.telescope=watch;
  catState.mode=a&&!looking?'sleep':'roof';catState.dt=friendState.dt=dt;catState.reduced=friendState.reduced=reduced;
  cat.update(catState);
  if(friend.group.visible)friend.update(friendState);
  baseAim.setFromEuler(neutral.set(.74,0,-.836+.105*S(ds*7)*Math.exp(-1.85*ds)));
  tube.quaternion.copy(baseAim);
  tube.position.y=.098;slide.visible=rise>0;
  if(slide.visible){
   eye.getWorldPosition(focusEye);group.worldToLocal(focusEye);
   // Centre the optics above the tripod with a slight upward tilt.
   const lift=focusEye.y+.402+.037*S(2*t);
   tube.position.y+=(lift-.098)*rise;
   slide.scale.y=Math.max(.002,tube.position.y-.077);
   sightLine.set(scope.position.x,lift,scope.position.z).sub(focusEye).normalize();
   aim.setFromUnitVectors(vy,sightLine);
   tube.quaternion.slerp(aim,watch);
  }
  kite.rotation.z=-.12+.09*S(.98*t);kite.position.y=1.18+.1*C(t);
  for(let i=0;i<birds.length;i++){
   const b=birds[i];
   b.root.visible=i?!!(extra&8):c>=2;
   if(!b.root.visible)continue;
   if(b.perchedAt<0)b.perchedAt=t;
   if(!reduced&&t-b.perchedAt>11.2+3.1*i&&t-b.flight>10){
    callGuest(i?8:1,true);
    b.perchedAt=t;
   }
   const side=b.sign,phase=t-b.flight;
   const auto=(t+i*3.5)%9, hopping=auto<.65;
   const bounce=reduced?0:phase>=0&&phase<1?S(pi*phase):hopping?.25*S(auto/.65*pi):0;
   const onScope=i&&scope.visible;
   const x0=i?4.5:2.83,x1=i?(onScope?3.08:3.43):4.67;
   const railHeight=railY+(s===2?.106:0);
   const y0=i?railHeight:.465,y1=i?(onScope?tube.position.y+.47:railHeight):railY+1.57;
   const z0=i?rz+.22:-1.56,z1=onScope?.14:rz+.14;
   let u=b.spot;
   if(!reduced&&phase<1&&phase>=0){const k=.5-.5*C(pi*phase);u=b.spot?k:1-k}
   b.root.position.set(side*(x0+(x1-x0)*u),y0+(y1-y0)*u+bounce*(i?1.15:.66),z0+(z1-z0)*u+.24*bounce);
   b.root.rotation.y=-side*.31;
   b.body.rotation.z=side*(.04+.164*Math.pow(.5+.5*S(t*2.14+i),6));b.wing.rotation.z=side*bounce*(.95+.82*S(34*t));
  }
  moth.visible=!!(extra&16);
  if(moth.visible){
   const f=t-fly,loft=reduced?(mothNear?.5:0):clamp(S(clamp(f/2)*pi));
   moth.position.set(-3.54+.26*S(2*t)+1.5*loft,.12+.31*S(3*t)+.64*loft,-.22+.26*S(t));
   moth.rotation.z=.33*S(t*3);
   wings[1].rotation.y=.49+.74*S(t*19);wings[0].rotation.y=-wings[1].rotation.y;
  }
  if(cordage.visible){
   for(let i=0;i<bulbs.length;i++){
    const [x,y,z]=bulbs[i],k=(low?.71:.88)+.16*S(t*2.2+i*.42);
    halo.setMatrixAt(i,matrix.makeScale(k,k,k).setPosition(x,y,z));
   }
   halo.instanceMatrix.needsUpdate=true;
  }
 }
 return {group,update,tap,callGuest,get motion(){return looking?'rooftop_scope':cat.motion}};
}
