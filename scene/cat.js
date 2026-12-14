import * as T from './three.js';

// Model units: 1 across, Y up. One indexed mesh per rigid part, with a shared
// surface attribute for soft pile, roughness and metalness at each vertex.
const TAU=Math.PI*2,{sin,cos,abs,exp,pow,max,min,sqrt}=Math;
const sat=x=>min(1,max(0,x)), smooth=x=>(x=sat(x))*x*(3-2*x);
const pulse=(x,d)=>x>0&&x<d?sin(Math.PI*x/d)**2:0;
function sampler(seed) {
 return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
const C=x=>x?.isColor?x:new T.Color(x);
const tint=(a,b,u)=>C(a).clone().lerp(C(b),sat(u));
const plush=[1,.94,0],skin=[.08,.56,0],matte=[0,.79,0],gold=[0,.27,.68],silk=[.24,.47,.03];
function pack(){
 const pos=[],rgb=[],idx=[],surface=[];
 function grid(cols,rows,sample,color,finish=plush){
   const first=pos.length/3, base=typeof color==='function'?null:C(color);
   for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
     const u=i/cols,v=j/rows,p=sample(u,v),c=base||C(color(u,v,...p));
     pos.push(p[0],p[1],p[2]); rgb.push(c.r,c.g,c.b);surface.push(...finish);
     if(i&&j){
       const d=first+j*(cols+1)+i,a=d-cols-2;
       idx.push(a,a+1,d,a,d,d-1);
     }
   }
 }
 function ball(center,size,col,fin=plush,n=16,bend=null){
  grid(n,Math.max(7,Math.round(n*.6)),(u,v)=>{
   const a=TAU*(u-.5),b=Math.PI*(v-.5);
   let x=sin(a)*cos(b),y=sin(b),z=cos(a)*cos(b);
   if(bend)[x,y,z]=bend(x,y,z);
   return [center[0]+size[0]*x,center[1]+size[1]*y,center[2]+size[2]*z];
  },col,fin)
 }
 function curve(points,width,col,fin=plush,rows=10,cols=7,depth=1){
  const c=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  let a=new T.Vector3(0,0,1),b,f,r,pt;
  grid(cols,rows,(u,v)=>{
   if(!u){
    pt=c.getPoint(v); f=c.getTangent(v);
    if(abs(a.dot(f))>.97)a.set(0,1,0);
    b=new T.Vector3().crossVectors(f,a).normalize();
    a.crossVectors(b,f).normalize();r=typeof width==='function'?width(v):width;
   }
   const k=r*cos(TAU*u)*depth,l=r*sin(TAU*u);
   return [pt.x+k*a.x+l*b.x,pt.y+k*a.y+l*b.y,pt.z+k*a.z+l*b.z];
  },col,fin)
 }
 function mesh(material,parent,name){
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
   g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
   g.setAttribute('surface',new T.Float32BufferAttribute(surface,3));
   g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();
   const obj=new T.Mesh(g,material);obj.name=name;parent.add(obj);return obj;
 }
 return {grid,ball,curve,mesh};
}

// A tile of fine, staggered tufts, with the grain along the U direction.
// Mipmaps filter it down to soft glints at phone scale.
function pileMap(){
 const w=256,tex=new Uint8Array(w*w),rand=sampler(74765);
 for(let i=0;i<tex.length;i++)tex[i]=rand()*256;
 const rows=new Uint8Array(w*w);
 for(let j=0;j<w;j++)for(let i=0;i<w;i++){
   let f=0,k=i+j*w;
   for(let p=-5;p<=5;p++) f+=(tex[(p+i&255)+j*w]-127)*(6-abs(p));
   rows[k]=max(0,min(255,127+f/12));
 }
 const map=new T.DataTexture(rows,w,w,T.RedFormat);
 map.wrapS=map.wrapT=T.RepeatWrapping;
 map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
 map.generateMipmaps=true;map.needsUpdate=true;
 return map;
}
function velvet(){
 const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:0,envMapIntensity:.74});
 const pile=pileMap();
 m.addEventListener('dispose',()=>pile.dispose());
 m.onBeforeCompile=s=>{
   s.uniforms.plushPile={value:pile};
   const shared='varying vec3 vSurface, vLocal;\n';
   s.vertexShader=shared+'attribute vec3 surface;\n'+s.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\n vSurface=surface; vLocal=position;');
   s.fragmentShader=shared+'uniform sampler2D plushPile;\n'+s.fragmentShader
    .replace('#include <roughnessmap_fragment>','float roughnessFactor = vSurface.y;')
    .replace('#include <metalnessmap_fragment>','float metalnessFactor = vSurface.z;')
    .replace('#include <opaque_fragment>',`
      float rim=1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0);
      float fuzz=vSurface.x;
      if (fuzz > .01) {
        vec2 p = vLocal.xy + vec2(0., .045);
        float side = smoothstep(.3,.83,abs(p.x)/(length(p)+.003));
        vec2 grain = vec2(p.x, p.y - .15*p.x*p.x + .008*sin(41.*p.x));
        vec2 crown = vec2(p.y, p.x*(1.-.88*p.y) + .008*sin(23.*p.y));
        vec2 layer = .27*vLocal.zz;
        float fibre = mix(texture2D(plushPile,crown+layer).r,
                          texture2D(plushPile,grain+layer).r,side);
        float tuft=texture2D(plushPile,grain*.45+layer).r;
        float sheen=(fibre-.5)*.51 + (tuft-.5)*.21;
        float edge=rim*rim*(.45+.7*max(0.,normal.y));
        outgoingLight*=1.+fuzz*(sheen-.066);
        outgoingLight+=fuzz*(.042*diffuseColor.rgb+edge*(vec3(.69,.30,.095)+diffuseColor.rgb*.34))*(1.+sheen);
      }
      #include <opaque_fragment>`);
 };
 return m;
}

// The pupil, limbal ring and catchlights are drawn on a curved cornea.
// Lids cut a pair of opposed arcs, so blinking never squashes the pupil.
function eyesOf(head,gray){
 const gaze={value:new T.Vector2()},closed={value:0},delight={value:0},sleep={value:0};
 const mat=new T.ShaderMaterial({
  uniforms:{gaze,closed,delight,sleep,smoky:{value:gray?1:0}},
  vertexShader:`
    varying vec3 local;
    void main(){
      local=normal;
      local.z=sign(position.x);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragmentShader:`
    varying vec3 local;
    uniform vec2 gaze;
    uniform float closed,delight,sleep,smoky;
    float disc(vec2 p,float r,float a){return 1.-smoothstep(r-a,r+a,length(p));}
    void main(){
     vec2 q=local.xy;
     float aa=clamp(fwidth(q.x)*.69,.008,.075);
     float ar=sqrt(max(.0,1.-q.x*q.x));
     float lidCenter=(.27*delight-.29*sleep)*(1.-1.42*q.x*q.x);
     float hi=mix(ar,lidCenter+.069*ar,closed);
     float lo=mix(-ar,lidCenter-.069*ar,closed);
     if(q.y>hi||q.y<lo)discard;
     float cut=smoothstep(.031,.085+aa,min(hi-q.y,q.y-lo));
     float inside=(1.-smoothstep(.88,.96,length(q)))*cut;
     vec3 line=vec3(.059,.012,.007);
     vec2 p=q-vec2(gaze.x*.207-local.z*.089,-gaze.y*.169+.007);
     float r=length(p);
     float theta=atan(p.y,p.x);
     float fibre=sin(theta*99.+r*7.)*.16+sin(theta*67.-r*17.)*.085;
     float ring=smoothstep(.03,.85,-p.y+.15)*(.92+fibre);
     vec3 brown=mix(vec3(.085,.021,.009),vec3(1.,.352,.036),ring);
     vec3 green=mix(vec3(.005,.042,.062),vec3(.05,.87,.82),ring);
     vec3 iris=mix(brown,green,smoky);
     vec3 pupil=mix(vec3(.006,.0028,.006),vec3(.059,.021,.011),smoothstep(.22,.63,-p.y));
     vec3 col=mix(vec3(1.,.93,.79),vec3(.58,.42,.33),smoothstep(-.2,.9,q.y));
     col=mix(col,line,disc(p,.857,aa));
     col=mix(col,iris,disc(p,.81,aa));
     col=mix(col,pupil,disc(p,.626,aa));
     col+=vec3(.075,.124,.23)*smoothstep(.075,.28,q.y)*(1.-smoothstep(.63,.9,length(q)));
     col+=vec3(.57,.60,.83)*.39*disc(q-vec2(-.37,.46),.32,.19);
     col=mix(col,vec3(1.71,1.7,1.61),disc(p-vec2(-.36,.391),.18,aa*.8));
     col+=vec3(1.32,1.16,.83)*disc(p-vec2(.356,-.46),.076,aa);
     vec2 star=abs(p-vec2(.36,.245));
     col+=vec3(.9,.91,1.)*(1.-smoothstep(.275,.45,sqrt(star.x)+sqrt(star.y)));
     gl_FragColor=vec4(mix(line,col,inside*(1.-smoothstep(.85,.96,closed))),1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`
 });
 const e=pack();
 for(const side of [-1,1]){
  e.ball([side*.144,.026,.213],[.105,.097,.053],0xffffff,matte,36,(x,y,z)=>[x,y,z-side*x*.71]);
 }
 const o=e.mesh(mat,head,'Eyes');
 const g=o.geometry,ns=g.getAttribute('normal'),ps=g.getAttribute('position');
 for(let i=0;i<ps.count;i++){
   const x=ps.getX(i),y=ps.getY(i);
   ns.setXYZ(i,(x-Math.sign(x)*.144)/.105,(y-.026)/.097,1);
 }
 return (x,y,blink,joy,nap)=>{
  gaze.value.set(x,y);closed.value=max(blink,joy,nap);delight.value=joy;sleep.value=nap;
 };
}

export function createCat(gray=false){
 const group=new T.Group(),head=new T.Group();
 group.name=gray?'Дымок':'Плюш';head.name='Tilt';group.add(head);
 const coat=velvet(),m=pack(),body=pack(),chin=pack(),eyebrows=pack(),bell=pack();
 const orange=gray?0x85829d:0xed721b,ginger=gray?0x52506e:0xc64b14;
 const honey=gray?0xc2bed1:0xffad43, stripe=gray?0x37334d:0x8c3210,inner=gray?0xf9bdc6:0xff9e8a;
 const white=gray?0xfff8fb:0xffedcc,ivory=gray?0xd4d3e2:0xf5c487;
 const gem=gray?0xac3860:0x008990, nose=0xf27a72;
 const rand=sampler(8192);
 const tabby=(u,v,x,y,z)=>{
  const X=abs(x),Y=y/.28;
  let c=tint(orange,honey,.06+.57*smooth(z/.24)+.19*Y);
  if(y>.085){
   // fanning, tapered tabby markings
   const h=sat((y-.086)/.18),a=smooth(h*4),k=.073+.049*h;
   const dark=max(smooth(1.7-abs(X)/(.009+.021*h)),smooth(1.35-abs(X-k)/(.008+.022*h))*.88);
   c.lerp(C(stripe),dark*a*.95);
  }
  if(X>.16){
   const f=smooth((X-.16)/.14);
   const d=min(abs(y-.074+(.33-X)*.42),abs(y+.014+(.33-X)*.33),abs(y+.101+(.34-X)*.22));
   c.lerp(C(stripe),.91*f*smooth(1.6-d/(.012+.012*f)));
  }
  const blush=exp(-(((X-.244)/.06)**2+((y+.064)/.027)**2))*smooth(z/.12);
  c.lerp(C(0xff6859),.77*blush);
  const bib=-.048-.062*smooth(X/.23)+.004*sin(46*x);
  c.lerp(tint(white,ivory,.13+.24*abs(x)),smooth(.5+(bib-y)*38));
  if(z>.01)c.lerp(C(white),.76*smooth(1-X/.05)*smooth((.074-y)*10));
  const lid=exp(-((((X-.145)/.121)**2+((y-.028)/.108)**2)**2));
  const lip=exp(-((X/.113)**2+((y+.094)/.048)**2));
  c.multiplyScalar((1+.23*smooth((-y-.157)*9))*(1-(.31*lid+.39*lip)*smooth(z/.105)));
  return c;
 };
 const shape=(x,y,z)=>{
   const w=1.002-.052*y+.093*exp(-((y+.318)**2)/.071);
   const bib=exp(-((x/.56)**2+((y+.755)/.285)**2))*smooth(z*3);
   const jaw=smooth((-y-.43)*1.76);
   return [x*w,y-.042*bib-.091*jaw,z*(1-.05*y)+.112*bib+.21*jaw];
 };
 m.ball([0,0,0],[.345,.27,.24],tabby,plush,96,shape);
 // Mouth is supported by the rounded lower portion of the head itself.
 chin.ball([0,-.024,.003],[.094,.06,.021],0x380d1e,matte,28,
  (x,y,z)=>[x*(.96+.16*y),y+.32*x*x,z-.44*x*x]);
 chin.ball([0,-.056,.017],[.054,.022,.008],0xf76f77,skin,18,
  (x,y,z)=>[x,y+.17*x*x,z-.31*x*x]);
 for(const d of [-1,1]){
  chin.ball([d*.049,-.024,.029],[.01,.018,.01],0xfffaeb,skin,12,(x,y,z)=>[x*(1+.59*y),y,z]);
  m.ball([d*.05,-.054,.248],[.077,.046,.043],(u,v,x,y)=>tint(white,ivory,.52*smooth((-y-.06)/.042)),plush,28,(x,y,z)=>[x,y+.14*d*x,z-.24*d*x]);
  for(const [x,y] of [[.072,-.048],[.096,-.058],[.071,-.069]]){
   m.ball([d*x,y,.29-(x-.062)*.25],[.0036,.0036,.0021],0xdeab89,matte,8)
  }
  for(const [i,h] of [-.024,-.079,-.148].entries()){
   m.curve([[.091*d,-.063-.011*i,.285],[.181*d,-.068-.02*i,.234],[.305*d,h*.67-.015*i-.02,.204],[d*(.425-.026*i),h-.022*i,.176]],
    f=>.00265*(1-f*.94),0xfff1d9,plush,10,5);
  }
  eyebrows.curve([[.077*d,.133,.206],[.132*d,.152,.181],[.174*d,.153,.151],[.216*d,.133,.13]],
   v=>.0128*pow(sin(Math.PI*v),.58)*(1.32-.75*v),stripe,plush,14,7);
  for(let i=0;i<3;i++){
   const h=-.058-i*.003;
   m.curve([[d*(.226+i*.016),h,.204-i*.011],[d*(.237+i*.016),h-.012,.193-i*.011]],v=>.0035*sin(v*Math.PI),0xffb396,plush,4,5)
  }
  // A soft cheek fringe following the same cross-section as the main coat.
  for(let j=0;j<69;j++){
   const h=-.739+j*.014+rand()*.015;
   const [q,y,z]=shape(sqrt(1-h*h),h,0);
   const x=d*(.345*q-.005),k=y*.27;
   const edge=.37+.63*smooth((h+.665)*4);
   const w=(.004+.009*rand())*edge,l=(.004+.01*rand())*edge;
   const c=tabby(0,0,x,k,.002);
   m.curve([[x-d*.014,k-.002,.029],[x,k,.012],[x+d*l,k+.018*edge*(.25+rand()+h),.01]],
    v=>w*(1-v*v),c,plush,4,4);
  }
 }
 m.ball([0,-.02,.29],[.044,.023,.023],nose,skin,24,(x,y,z)=>[x*(1+.36*y),y+.12*x*x,z]);
 for(const d of [-1,1])m.ball([.021*d,-.027,.307],[.007,.004,.003],0xb44445,matte,9);
 m.ball([-.012,-.009,.308],[.013,.0034,.0032],0xffd5bd,skin,9);
 // The lock curls up and away from the head, with a second layer sweeping back down.
 const curls=[
   [[-.024,.209,.017],[-.046,.261,.033],[-.071,.292,.034],[-.113,.311,.027],[-.147,.306,.009]],
   [[.044,.218,.019],[.065,.271,.027],[.09,.314,.03],[.123,.337,.022],[.167,.332,.006]],
   [[-.009,.206,.025],[.004,.279,.059],[.016,.335,.044],[.011,.362,.024],[-.022,.395,-.001]]
 ];
 for(const [n,p] of curls.entries()){
   const k=[.049,.056,.069][n];
   const shade=(u,v)=>tint(ginger,honey,.06+.71*v+.15*cos(TAU*u));
   m.curve(p,v=>k*(1-v*v)**1.39,shade,plush,21,15);
   for(let j=0;j<4;j++){
     const off=(j-1.5)*.021;
     m.curve(p.map(([x,y,z],i)=>[x+off*(1-i*.17),y+.005*j,z+.024*(1-i*.19)]),
       v=>.019*pow(1-v*v,1.66),shade,plush,14,6);
   }
 }
 m.curve([[.008,.245,.052],[.023,.298,.092],[.038,.271,.128],[.021,.236,.153],[-.022,.182,.183]],v=>.036*(1-v*v)**1.36,
 (u,v)=>tint(ginger,honey,.28+.44*v+.15*cos(TAU*u)),plush,18,14);
 m.mesh(coat,head,'Cheeks');
 const mouth=chin.mesh(coat,head,'Smile'),brow=eyebrows.mesh(coat,head,'Brow'),gaze=eyesOf(head,gray);
 const ears=[],arms=[];
 for(const d of [-1,1]){
   const e=pack();
   const contour=(u,v)=>{
     const a=TAU*(u-.5),f=cos(a),r=sqrt(1-v)*(1.077-.451*v)*(.36+.64*smooth(v*2.7));
     const root=smooth(v*2.7),x=sin(a)*.161*r,z=f*.082*r;
     const scoop=max(0,f)**4*root*smooth((1-v)*9)*.053;
     return [d*(.014*root+.067*v*v-.007)+x,.331*v-.073,z-scoop+.013*v-.043*(1-root)];
   };
   const pad=(u,v)=>{
     const f=cos(TAU*(u-.5));
     const mask=smooth((f-.54)*8)*smooth((.917-v)*15)*smooth((v-.142)*7);
     const peach=tint(0x9d3540,inner,sat(.02+v*1.03+.29*(1-f)));
     return tint(tint(orange,honey,v*.74),peach,mask);
   };
   e.grid(48,27,contour,pad);
   for(let j=0;j<45;j++){
    const u=.5+d*(.19+.055*rand()),v=.32+rand()*.64;
    const [x,y,z]=contour(u,v);
    const w=.001+.0035*rand(),k=.004+.012*rand();
    e.curve([[x-.012*d,y-.009,z-.01],[x,y,z],[x+k*d*(.58-v+.22*rand()),y+k,z-.003]],
      v=>w*(1-v*v),pad(u,v),plush,4,4);
   }
   for(let j=0;j<3;j++){
    const x=-d*(.032-.014*j);
    e.curve([[x,.038,.058],[x+.019*d,.068,.071],[x+d*(.045+.015*j),.123-.021*j,.052]],
     v=>.022*(1-v*v),j===1?white:ivory,plush,8,7);
   }
   const ear=e.mesh(coat,head,'Ear');ear.position.set(d*.222,.116,-.015);ears.push(ear);
   const a=pack();
   // Shoulder at rest inside the body, ending inside the white mitten.
   const rows=22,cols=18;
   a.curve([[-.074*d,.187,-.281],[-.009*d,.137,-.166],[.009*d,.073,-.082],[.002*d,.034,-.047],[0,-.018,.009]],
    v=>(.091+.009*sin(v*5.2))*sqrt(sat((1-v)*3.2)),(u,v,x,y,z)=>{
      const band=sin(25*v+4*z+4*d*x);
      const shade=tint(orange,ginger,smooth((band-.1)*1.61));
      return shade.lerp(C(white),smooth((v-.73)*8)).multiplyScalar(.59+.41*smooth((v-.12)*1.6));
    },plush,rows,cols);
   a.ball([0,.009,0],[.109,.079,.093],(u,v,x,y,z)=>tint(white,ivory,.38*smooth((.03-z)*24)),plush,24);
   for(const j of [-1,0,1]){
     a.ball([.059*j,-.013,.037-.011*j*j],[.048,.061,.061],white,plush,16);
     a.ball([.058*j,-.066,.045-.009*j*j],[.023,.012,.024],nose,skin,12);
   }
   a.ball([0,-.068,-.014],[.046,.009,.038],nose,skin,14);
   const paw=a.mesh(coat,group,'Paw'),pos=paw.geometry.attributes.position;
   const n=(cols+1)*(rows+1),weight=new Float32Array(n);
   for(let i=0;i<n;i++)weight[i]=1-smooth(Math.floor(i/(cols+1))/rows);
   pos.setUsage(T.DynamicDrawUsage);
   paw.frustumCulled=false;
   arms.push({paw,pos,weight,bind:pos.array.slice(0,n*3),last:0});
 }
 body.ball([0,-.266,-.039],[.295,.175,.193],(u,v,x,y,z)=>{
   const patch=tint(orange,white,smooth((.184-abs(x))/.059)*smooth(z/.08));
   return patch.multiplyScalar(.46+.49*smooth((-y-.157)*9));
 },plush,36,(x,y,z)=>[x*(1-.09*y),y,z]);
 for(const d of [-1,1]){
  body.ball([d*.093,-.239,.202],[.09,.067,.053],(u,v,x,y)=>tint(gem,0x042e3b,.59*exp(-((y+.239)**2)/.00024)),silk,22,
   (x,y,z)=>[x,y*(.84+.55*d*x),z-.29*d*x+.22*y*y-.33*exp(-(y*y)/.084)]);
 }
 body.ball([0,-.239,.246],[.044,.05,.043],gem,silk,20);
 const torso=body.mesh(coat,group,'Chest & ribbon');
 bell.ball([0,0,0],[.013,.022,.011],0xffcc3e,gold,10);
 bell.ball([0,-.048,.004],[.049,.048,.048],0xf1ad35,gold,24);
 bell.grid(24,7,(u,v)=>{const a=TAU*u,b=TAU*v,k=.049+.004*cos(b);
   return [k*sin(a),-.048+.004*sin(b),.004+k*cos(a)]},0xf7bc5b,gold);
 bell.ball([0,-.066,.049],[.009,.009,.003],0x471711,matte,9);
 bell.curve([[0,-.063,.05],[0,-.077,.044],[0,-.095,.019]],.0025,0x471711,matte,10,5);
 const chime=bell.mesh(coat,group,'Bell');chime.scale.setScalar(1.23);
 const tailBatch=pack();
 tailBatch.curve([[.091,-.32,-.113],[-.183,-.345,-.116],[-.356,-.322,-.106],[-.426,-.21,-.104],[-.415,-.114,-.115],[-.34,-.03,-.12],[-.331,.072,-.119]],
    f=>.067*(.92+.19*f)*sqrt(sat((1-f)*10)),
    (u,v)=>tint(tint(orange,ginger,.88*smooth((sin(v*TAU*5.16)-.09)*3)),white,smooth((v-.747)*20)),
    plush,55,14);
 const tail=tailBatch.mesh(coat,group,'Tail'),tp=tail.geometry.attributes.position,restPos=tp.array.slice();
 tp.setUsage(T.DynamicDrawUsage);tail.frustumCulled=false;
 const tailPhase=new Float32Array(tp.count*3);
 for(let i=0;i<tp.count;i++){
   const k=i*3,w=smooth((restPos[k+1]+.35)/.42);
   tailPhase.set([w,cos(2.4*w),sin(2.4*w)],k);
 }
 let bellA=0,bellV=0,tailA=0,tailV=0;
 const inv=new T.Matrix4(),v=new T.Vector3();
 function update(pose={}){
  const {t=0,dt=0,sightX=0,sightY=0,neckX=0,neckY=0,tilt=0,pleased=0,point=0,win=0,play=0,bat=0,jump=0,wind=0,land=0,blink=0,breath=0,m=12,r=12,flickTime=-10,earSide='L',anticipate=0,focus=-10,rest=0,wave=0}=pose;
  const joy=max(pleased,win),roll=-tilt*Math.PI/180,up=.048*jump-.013*(land+wind)+.004*breath;
  const h=min(dt,.05);
  head.position.set(.043+.012*neckX,.054+up-.025*rest-.017*neckY,.002);
  head.rotation.set(.113*neckY+.08*rest-.05*pleased,.202*neckX,roll+.05*rest,'YXZ');
  head.scale.set(1+.013*land,1-.033*land+.016*jump,1);
  torso.position.set(.043,.58*up-.002*breath,0);
  torso.scale.y=1+.016*breath-.036*jump;
  gaze(sightX,sightY,blink,joy,rest);
  mouth.position.set(0,-.074-.019*rest,.24+.005*rest);
  mouth.scale.y=max(.06,.92+.25*pulse(m,.26)+.17*pulse(m-.26,.43)+.19*joy-.86*rest+.02*breath*(1-rest));
  brow.position.y=.008*joy+.014*pulse(t-focus,.78)+.004*anticipate-.01*rest;
  for(let i=0;i<2;i++){
    const d=i*2-1;
    const flick=(earSide===(i?'R':'L'))?(pulse(t-flickTime,.19)-.48*pulse(t-flickTime-.17,.25)):0;
    ears[i].rotation.z=-d*(.253*flick+.036*sin(2.4*t+d)+.102*pleased-.058*win+.19*rest-.093*anticipate);
    ears[i].rotation.y=.067*flick+.035*neckX;
    const effort=i?max(point*.56,bat,pleased*.56,wave):play*.44;
    const lift=effort*.152+.047*jump+.026*win;
    const {paw,pos,weight,bind}=arms[i];
    paw.position.set(.043+d*(.19+.078*effort+.014*jump),-.364+lift-.003*land,.193+.055*effort);
    paw.rotation.set(.094-1.42*effort-.41*win,0,d*(.04+effort*(.32+.25*sin(14*t))+.13*jump),'ZXY');
    // Linear blend of the elbow and mitten anchors keeps the shoulder
    // attached throughout a wave, even as the paw turns its pads outward.
    if(lift>1e-5||arms[i].last){
      paw.updateMatrix();inv.copy(paw.matrix).invert();
      for(let j=0;j<weight.length;j++){
        v.fromArray(bind,3*j);
        v.x+=.043+d*.19;v.y+=-.364+.42*up;v.z+=.193;
        v.applyMatrix4(inv);
        for(let l=0;l<3;l++){
          const k=3*j+l;
          pos.array[k]=bind[k]+(v.getComponent(l)-bind[k])*weight[j];
        }
      }
      pos.needsUpdate=true;
    }
    arms[i].last=lift>1e-5;
  }
  const impulse=roll*.6+.22*point*sin(15*r)+.24*jump+.061*sin(t*2.35);
  if(h>0){
    bellV=(bellV+(impulse-bellA)*168*h)*exp(-7.3*h);bellA+=h*bellV;
    const want=(.12*sin(2.17*t)+.079*sin(3.92*t)+.34*joy+.21*bat)*(1-.73*rest);
    tailV=(tailV+(want-tailA)*63*h)*exp(-5.3*h);tailA+=tailV*h;
  }
  chime.position.set(.043+.004*neckX,-.272+.61*up,.26);chime.rotation.z=bellA;
  const sway=sin(2.22*t),lag=cos(2.22*t);
  for(let i=0;i<tp.count;i++){
    const p0=3*i,p1=p0+1,p2=p0+2,w=tailPhase[p0];
    const bend=.069*(sway*tailPhase[p1]-lag*tailPhase[p2])*(1-.75*rest)+tailA*(.44+w*.56);
    tp.array[p0]=restPos[p0]+bend*w*.23;
    tp.array[p1]=restPos[p1]+bend*w*.116+.44*w*up;
    tp.array[p2]=restPos[p2]+bend*w*.091;
  }
  tp.needsUpdate=true;
 }
 update();
 return {group,update};
}
