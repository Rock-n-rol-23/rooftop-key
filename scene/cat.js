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
        float sheen=(fibre-.5)*.37 + (tuft-.5)*.12;
        float edge=rim*rim*(.34+1.24*max(0.,normal.y+.18*normal.x));
        // Warm back-light through the fringe, and a cool, softer fill below.
        float key=clamp(dot(normal,vec3(-.57,.82,.16)),0.,1.);
        outgoingLight*=mix(vec3(1.),vec3(.69,.57,.51)+vec3(.48,.46,.43)*key,fuzz);
        outgoingLight+=fuzz*vec3(.57,.32,.11)*pow(rim,3.8)*(.74+key);
        outgoingLight*=1.+fuzz*(sheen-.066);
        outgoingLight+=fuzz*(.029*diffuseColor.rgb+edge*(vec3(.69,.30,.095)+diffuseColor.rgb*.34))*(1.+sheen);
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
     float aa=clamp(.56*max(fwidth(q.x),fwidth(q.y)),.005,.087);
     float ar=sqrt(max(0.,1.-q.x*q.x));
     float lidCenter=(.246*delight-.266*sleep)*(1.-1.49*q.x*q.x);
     float shut=clamp(closed,0.,1.);
     // A slightly lifted inner corner and a fine lower lid. Neither scales the iris.
     float hi=mix(ar,lidCenter+.057*ar,shut);
     float lo=mix(-ar*(.934+.047*q.x*local.z),lidCenter-.057*ar,shut);
     float gap=min(hi-q.y,q.y-lo);
     if(gap<0.)discard;
     float upper=smoothstep(-.72,.74,q.y);
     float edge=min(1.-length(q),gap);
     float liner=mix(.023,.063,upper);
     float inside=smoothstep(liner-.65*aa,liner+.028+aa,edge)*(1.-smoothstep(.80,.96,shut));
     vec3 line=mix(vec3(.135,.045,.029),vec3(.044,.014,.011),upper);
     line=mix(line,vec3(.056,.018,.012),shut);

     // The limbus, iris and pupil turn together. Highlights stay on the cornea.
     vec2 center=vec2(.197*gaze.x-.084*local.z,-.103-.143*gaze.y);
     vec2 p=q-center;
     float r=length(p);
     float theta=atan(p.y,p.x+.00001);
     float strands=.11*sin(39.*theta+10.*r)+.054*sin(71.*theta-17.*r)+.078*sin(96.*theta+13.*r);
     strands*=1.-smoothstep(.015,.053,aa);
     float lit=smoothstep(-.50,.79,-p.y-.093*p.x);
     float band=1.-smoothstep(.02,.155,abs(r-.733));
     vec3 dark=mix(vec3(.074,.029,.018),vec3(.031,.057,.058),smoky);
     vec3 amber=mix(vec3(1.12,.333,.032),vec3(.20,.64,.445),smoky);
     vec3 iris=mix(dark,amber,lit*(.64+.36*band));
     iris*=1.+strands;
     iris+=band*lit*lit*mix(vec3(.25,.155,.018),vec3(.167,.144,.078),smoky);
     iris*=1.-.52*smoothstep(.789,.876,r);
     float lower=smoothstep(.091,.653,-p.y+.15*p.x);
     vec3 pupil=mix(vec3(.012,.008,.007),vec3(.079,.039,.025),lower*lower);
     pupil=mix(pupil,pupil.bgr,smoky*.63);
     vec3 white=mix(vec3(1.17,1.008,.879),vec3(.52,.38,.38),smoothstep(.47,1.03,length(q)));
     float penumbra=1.-smoothstep(.04,.44,hi-q.y);
     white*=1.-penumbra*vec3(.54,.56,.47);
     vec3 col=mix(white,mix(vec3(.081,.022,.012),vec3(.025,.056,.055),smoky),disc(p,.865,aa+.011));
     col=mix(col,iris,disc(p,.835,aa+.014));
     col=mix(col,pupil,disc(p,.575+delight*.029,aa+.006));
     col*=1.-.25*penumbra;

     // Broad, curved blue-violet skylight and a small reflection of the warm roof lamp.
     vec2 h=q-.25*center;
     float sky=disc((h-vec2(.175,.433))*vec2(.71,1.21),.55,.37);
     float sweep=disc((h-vec2(-.411,.436))*vec2(.89,1.07),.36,.21);
     vec3 tint=mix(vec3(.04,.068,.168),vec3(.074,.069,.153),smoothstep(-.9,.8,h.x));
     col+=(sky*tint+sweep*vec3(.107,.111,.154))*(1.-smoothstep(.685,.979,length(q)));
     vec2 light=h-vec2(-.326,.416);
     col+=vec3(.245,.144,.065)*disc(light,.188,.186);
     col=mix(col,vec3(1.66,1.49,1.291),disc(light,.157,aa+.012));
     col+=vec3(.41,.305,.20)*disc(light+vec2(.227,.23),.038,aa+.012);
     col+=vec3(.36,.245,.173)*disc(h-vec2(.424,-.401),.069,aa+.018);
     vec2 star=abs((h-vec2(.409,.253))*vec2(1.28,1.));
     col+=vec3(.547,.49,.43)*(1.-smoothstep(.027-aa,.094+aa,star.x+star.y+33.*star.x*star.y));
     gl_FragColor=vec4(mix(line,col,inside),1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }
    `
 });
 const e=pack();
 for(const side of [-1,1]){
  e.ball([side*.144,.005,.222],[.104,.097,.050],0xffffff,matte,44,(x,y,z)=>[x,y,z-side*x*.65]);
 }
 const o=e.mesh(mat,head,'Eyes');
 const g=o.geometry,ns=g.getAttribute('normal'),ps=g.getAttribute('position');
 for(let i=0;i<ps.count;i++){
   const x=ps.getX(i),y=ps.getY(i);
   ns.setXYZ(i,(x-Math.sign(x)*.144)/.104,(y-.005)/.097,1);
 }
 return (x,y,blink,joy,nap)=>{
  gaze.value.set(x,y);closed.value=max(blink,joy,nap);delight.value=joy;sleep.value=nap;
 };
}

export function createCat(gray=false){
 const group=new T.Group(),head=new T.Group();
 group.name=gray?'Дымок':'Плюш';head.name='Tilt';group.add(head);
 const coat=velvet(),m=pack(),body=pack(),chin=pack(),eyebrows=pack(),bell=pack();
 const orange=gray?0x8c88a5:0xe4650b,ginger=gray?0x53546b:0xa83608;
 const honey=gray?0xc1bdd0:0xffad43, stripe=gray?0x343646:0x902b07,inner=gray?0xffc7ce:0xf68175;
 const white=gray?0xfff8fb:0xffecd0,ivory=gray?0xcccbdd:0xedb97d;
 const gem=gray?0x982945:0x009591, nose=0xf27667;
 const rand=sampler(8192);
 const baseX=.052;
 const oval=(x,y=0)=>exp(-(x*x+y*y));
 const stroke=(x,w)=>1-smooth(abs(x)/w);
 const tabby=(u,v,x,y,z)=>{
  const X=abs(x),Y=y/.26;
  const variation=.017*sin(105*x+8*sin(y*13))+.014*cos(231*y-26*X);
  const c=tint(orange,honey,.02+.53*smooth(z/.24)+.17*Y+variation);
  if(y>.05){
   // Three curved, tapered cinnamon stripes on the forehead.
   const h=sat((y-.042)/.164);
   const k=.061+.075*h-.018*sin(h*3);
   const dark=max(stroke(X,.012+.030*h),stroke(X-k,.011+.031*h)*.93);
   c.lerp(C(stripe),dark*smooth(h*2.35)*.97);
  }
  if(X>.16){
   const f=smooth((X-.175)/.142);
   const d=min(abs(y-.067+(.35-X)*.47),abs(y+.009+(.35-X)*.31),abs(y+.098+(.35-X)*.14));
   c.lerp(C(stripe),.96*f*stroke(d,.012+.025*f));
  }
  const blush=oval((X-.249)/.075,(y+.084)/.032)*smooth(z/.12);
  c.lerp(C(0xff6742),.73*blush);
  const bib=-.078-.083*smooth(X/.28)+.0027*sin(46*x);
  c.lerp(tint(white,ivory,.13+.24*abs(x)),smooth(.5+(bib-y)*35));
  if(z>.01)c.lerp(C(white),.55*stroke(X,.045)*smooth((.04-y)*10));
  const lids=exp(-pow(((X-.145)/.121)**2+((y-.008)/.108)**2,2));
  const lip=oval(X/.117,(y+.124)/.039);
  const cheeks=oval((X-.056)/.089,(y+.096)/.063);
  const brow=oval((X-.131)/.079,(y-.116)/.024);
  const ear=oval((X-.243)/.077,(y-.146)/.092);
  return c.multiplyScalar((1-.22*smooth((-y-.146)*8))*
   (1-(.52*lids+.33*lip+.18*cheeks+.20*brow)*smooth(z/.105)-.32*ear));
 };
 // A continuous cranium, broad through the cheekbones, tapered gently into
 // a round lower jaw. A little extra depth supports the smile.
 const shape=(x,y,z)=>{
   const w=1.01-.073*y+.055*exp(-((y+.39)**2)/.14);
   const snout=oval(x/.46,(y+.65)/.29)*smooth(z*3);
   return [x*w,y-.021*snout,z*(1-.065*y)+.139*snout];
 };
 m.ball([0,0,0],[.345,.276,.247],tabby,plush,112,shape);
 // Small articulated lower jaw. The white muzzle stays attached to the nose
 // as the jaw opens. Corners of the smile rise into the whisker pads.
 chin.ball([0,-.013,.003],[.079,.047,.016],0x380d17,matte,28,
  (x,y,z)=>[x*(1+.18*y),y+.39*x*x,z-.58*x*x]);
 chin.ball([0,-.041,.017],[.040,.015,.006],0xf68075,skin,22,
  (x,y,z)=>[x,y+.24*x*x,z-.48*x*x]);
 chin.ball([-.008,-.037,.022],[.012,.003,.0015],0xffbdb0,skin,9);
 for(const d of [-1,1]){
  chin.ball([d*.042,-.014,.020],[.008,.012,.007],0xfffaeb,skin,12,(x,y,z)=>[x*(1+.54*y),y,z]);
  m.ball([d*.049,-.094,.257],[.070,.040,.034],(u,v,x,y,z)=>
   tint(white,ivory,.40*smooth((-y-.087)/.037)).multiplyScalar(1-.17*oval((x-.009*d)/.028,(y+.072)/.018)),
   plush,32,(x,y,z)=>[x,y+.12*d*x,z-.30*d*x]);
  for(const [x,y,z] of [[.067,-.084,.289],[.086,-.091,.281],[.067,-.101,.287]]){
   m.ball([d*x,y,z],[.0032,.0032,.0023],0xd79871,matte,9);
  }
  for(const [i,h] of [-.038,-.095,-.175].entries()){
   m.curve([[.079*d,-.089-.008*i,.293],[.175*d,-.077-.016*i,.249],
    [.294*d,h*.58-.013*i-.021,.224],[d*(.425-.028*i),h-.022*i,.175]],
    f=>.00175*(1-f*.85),0xfff4df,plush,13,5);
  }
  eyebrows.curve([[.074*d,.12,.221],[.123*d,.136,.203],[.172*d,.135,.178],[.215*d,.116,.151]],
   v=>.0128*pow(sin(Math.PI*v),.58)*(1.36-.89*v),gray?0x41384d:0x9b3d16,plush,16,8);
  for(let i=0;i<3;i++){
   const h=-.080-i*.002;
   m.curve([[d*(.227+i*.017),h,.197-i*.012],[d*(.238+i*.017),h-.011,.186-i*.012]],v=>.0026*sin(v*Math.PI),0xffb38c,plush,5,5);
  }
  // Wisps follow the cheek from the temple to the fluffy white chin.
  for(let j=0;j<125;j++){
   const h=-.945+j*.011+rand()*.010;
   const [q,y,z]=shape(sqrt(1-h*h),h,0);
   const x=d*(.345*q-.004),k=y*.276;
   const edge=.38+.74*oval((h+.406)/.36);
   const w=(.0013+.004*rand())*edge,l=(.005+.013*rand())*edge;
   const c=tabby(0,0,x,k,.017).lerp(C(h<-.6?white:honey),.18*rand());
   m.curve([[x-d*.008,k-.002,.024],[x,k,.014],[x+d*l,k+.015*edge*(rand()+h+.10),.004]],
    v=>w*(1-v*v),c,plush,3,4);
  }
 }
 m.ball([0,-.066,.288],[.037,.020,.019],(u,v,x,y)=>tint(0xcc4141,0xff9080,.1+smooth((y+.09)*25)),skin,26,
  (x,y,z)=>[x*(1+.43*y),y+.13*x*x,z]);
 for(const d of [-1,1])m.ball([.018*d,-.073,.302],[.006,.0044,.0032],0x943236,matte,10);
 m.ball([-.012,-.058,.304],[.011,.0023,.0021],0xffc8b7,skin,12);
 const curls=[
   [[-.007,.192,.044],[-.018,.233,.056],[-.038,.266,.045],[-.066,.279,.032],[-.097,.268,.024]],
   [[.019,.194,.039],[.049,.239,.062],[.079,.268,.047],[.116,.284,.033],[.146,.278,.006]],
   [[-.012,.193,.036],[-.004,.247,.067],[.021,.285,.056],[.024,.315,.036],[.006,.351,.023]]
 ];
 for(const [n,p] of curls.entries()){
   const k=[.045,.049,.059][n];
   const shade=(u,v)=>tint(ginger,honey,.13+.67*v+.18*cos(TAU*u));
   m.curve(p,v=>k*(1-v*v)**1.39,shade,plush,21,15);
   for(let j=0;j<6;j++){
     const off=(j-2.5)*.014;
     m.curve(p.map(([x,y,z],i)=>[x+off*(1-i*.17),y+.003*j,z+.024*(1-i*.19)]),
       v=>.012*pow(1-v*v,1.66),shade,plush,14,6);
   }
 }
 m.curve([[.009,.212,.074],[.031,.252,.10],[.040,.226,.129],[.022,.195,.161],[-.014,.166,.197]],
  v=>.033*(1-v*v)**1.34,(u,v)=>tint(ginger,honey,.26+.47*v+.17*cos(TAU*u)),plush,17,14);
 m.mesh(coat,head,'Cheeks');
 const mouth=chin.mesh(coat,head,'Smile'),brow=eyebrows.mesh(coat,head,'Brow'),gaze=eyesOf(head,gray);
 const ears=[],arms=[];
 for(const d of [-1,1]){
   const e=pack();
   const contour=(u,v)=>{
     const a=TAU*(u-.5),f=cos(a),r=sqrt(1-v)*(1.15-.445*v)*(.53+.47*smooth(v*2.8));
     const root=smooth(v*2.7),x=sin(a)*.157*r,z=f*.118*r;
     const scoop=max(0,f)**2*root*smooth((1-v)*6)*.059;
     return [d*(.025*root+.024*v-.007)+x,.323*v-.087,z-scoop+.056*v-.043*(1-root)];
   };
   const pad=(u,v)=>{
     const f=cos(TAU*(u-.5));
     const mask=smooth((f-.54)*7)*smooth((.924-v)*15)*smooth((v-.14)*7);
     const peach=tint(gray?0x75374c:0x8e2a20,inner,sat(.01+v*.49+.63*(1-f)));
     return tint(tint(orange,honey,v*.74),peach,mask);
   };
   e.grid(56,38,contour,pad);
   for(let j=0;j<54;j++){
    const u=.5+d*(.19+.055*rand()),v=.31+rand()*.64;
    const [x,y,z]=contour(u,v);
    const w=.001+.0025*rand(),k=.004+.012*rand();
    e.curve([[x-.012*d,y-.009,z-.01],[x,y,z],[x+k*d*(.53-v+.22*rand()),y+k,z-.003]],
      v=>w*(1-v*v),pad(u,v),plush,4,4);
   }
   for(let j=0;j<17;j++){
    const x=-d*(.042-.004*j),end=.109+rand()*.046-.003*j;
    e.curve([[x,.028,.064],[x+.014*d,.082,.084],[x+d*(.040+.0016*j),end,.069]],
     v=>.004*pow(1-v*v,1.3),j%3===0?white:ivory,plush,8,6);
   }
   const ear=e.mesh(coat,head,'Ear');ear.position.set(d*.23,.119,-.024);ears.push(ear);

   // Upper arm, curved foreleg and sock are one continuous piece. A blended
   // elbow stays inside the shoulder while the wrist reaches for the key.
   const a=pack(),pads=pack(),rows=30,cols=26;
   a.curve([[-.060*d,.31,-.215],[.014*d,.226,-.151],[.038*d,.166,-.089],
     [.013*d,.096,-.027],[.001*d,.04,-.003],[0,-.013,.002]],
    v=>(.079+.030*(1-smooth(v*1.41))+.013*smooth((v-.70)*4))*sqrt(sat((1-v)*4.7)),
    (u,v,x,y,z)=>{
      const band=cos(31*v+1.35*sin(6.283*u)+3.6*x*d);
      const c=tint(orange,honey,.02+.40*smooth((z+.141)*9));
      c.lerp(C(ginger),smooth((band-.16)*1.62)*.91);
      const sock=smooth((v-.645+.022*sin(20*u))*9);
      return c.lerp(C(white),sock).multiplyScalar((.21+.79*smooth((v-.19)*2.67))*(1-.29*oval((x+.05*d)/.048,(y-.227)/.105)));
    },plush,rows,cols);
   const mitten=(u,v,x,y,z)=>{
    const cleft=oval((abs(x)-.025)/.006,(y+.031)/.046)*smooth((z-.054)*22);
    return tint(white,ivory,.55*smooth((.035-z)*17))
     .multiplyScalar((.64+.36*smooth((y+.062)*17))*(1-.38*cleft));
   };
   // The three toes grow out of the padded foot. The pads are only exposed
   // when the cat turns its paw towards the player.
   a.ball([0,.007,0],[.099,.071,.099],mitten,plush,26,(x,y,z)=>[x,y<0?y*(1-.15*y*y):y,z]);
   for(const j of [-1,0,1]){
    a.ball([.052*j,-.011,.051-.012*j*j],[.045,.054-.005*j*j,.063],mitten,plush,21,
     (x,y,z)=>[x+.033*j*z,y,z-.13*j*x]);
    pads.ball([.052*j,-.060+.005*j*j,.051-.009*j*j],[.019,.011,.021],0xfc9688,skin,14);
   }
   pads.ball([0,-.047,-.008],[.039,.014,.038],nose,skin,16);
   const paw=a.mesh(coat,group,'Paw'),pos=paw.geometry.attributes.position;
   const n=(cols+1)*(rows+1),weight=new Float32Array(n);
   for(let i=0;i<n;i++)weight[i]=1-smooth((Math.floor(i/(cols+1))/rows-.06)*1.18);
   pos.setUsage(T.DynamicDrawUsage);
   paw.frustumCulled=false;
   // Rest rotation is part of the bind pose. An arm must come back to
   // exactly the same shape after a wave, including the shoulder.
   const neutral=new T.Matrix4().makeRotationFromEuler(new T.Euler(.14,0,d*.012,'ZXY'));
   neutral.setPosition(baseX+d*.129,-.426,.193);
   arms.push({paw,pads:pads.mesh(coat,paw,'Beans'),pos,weight,neutral,bind:pos.array.slice(0,n*3),last:false});
 }
 // Pear-shaped body, round haunches, tucked hind feet and a lighter chest.
 // Its base stays planted when the chest rises. The head casts a soft occlusion
 // gradient, with deeper amber in the fold under the chin.
 const haunch=pack(),ribbon=pack();
 body.ball([0,-.258,-.042],[.243,.228,.226],(u,v,x,y,z)=>{
   const blaze=.165+.032*smooth((-y-.10)*5)+.013*sin(24*y+2.25*x);
   const patch=tint(orange,white,smooth((blaze-abs(x))/.047)*smooth((z+.11)*7));
   const shade=(.36+.64*smooth((-y-.135)*8))*(1-.42*oval(x/.093,(y+.273)/.08)-.31*oval((abs(x)-.104)/.05,(y+.345)/.139));
   return patch.multiplyScalar(shade*(1-.21*smooth((-y-.38)*11)));
 },plush,46,(x,y,z)=>[x*(.96-.19*y),y,z*(.94-.12*y)]);
 for(const d of [-1,1]){
  const hind=(u,v,x,y,z)=>{
   const band=cos(y*53+10*x*d-9*z);
   const c=tint(ginger,honey,.27+.47*smooth((z+.14)*7));
   c.lerp(C(stripe),.66*smooth((band-.18)*1.43));
   return c.multiplyScalar(.56+.42*smooth((abs(x)-.152)*7)-.13*smooth((-y-.391)*18));
  };
  haunch.ball([d*.199,-.345,-.062],[.125,.134,.15],hind,plush,32,
   (x,y,z)=>[x+.11*y*d,y,z]);
  const heel=(u,v,x,y,z)=>tint(white,ivory,.11+.56*smooth((.09-z)*8)).multiplyScalar(.64+.30*smooth((abs(x)-.19)*10));
  haunch.ball([d*.231,-.423,.04],[.084,.055,.086],heel,plush,25);
  for(let i=-1;i<=1;i++)haunch.ball([d*(.236+.032*i),-.438,.094-.009*i*i],[.031,.037,.042],heel,plush,16);
  // A shaped silk bow with a folded seam and a narrow collar behind it.
  ribbon.curve([[0,0,.082],[d*.081,.002,.058],[d*.171,.021,-.006],[d*.191,.034,-.088]],
    v=>.023-.006*v,gem,silk,14,9);
  ribbon.ball([d*.087,0,.126],[.076,.058,.048],(u,v,x,y,z)=>
   tint(gem,0x042234,.92*oval((abs(x)-.070)/.050,y/.012)).multiplyScalar(.82+.21*smooth((y+.041)*16)),silk,28,
   (x,y,z)=>[x,y*(.78+.54*d*x),z-.31*d*x+.22*y*y-.33*exp(-(y*y)/.084)]);
 }
 ribbon.ball([0,0,.161],[.031,.037,.031],gem,silk,24);
 const torso=body.mesh(coat,group,'Chest'),bow=ribbon.mesh(coat,group,'Bow');
 haunch.mesh(coat,group,'Haunches').position.x=baseX;
 bell.ball([0,-.001,0],[.009,.017,.009],0xffcc3e,gold,12);
 bell.ball([0,-.049,.004],[.044,.044,.044],0xeea432,gold,32);
 bell.grid(30,8,(u,v)=>{const a=TAU*u,b=TAU*v,k=.044+.0034*cos(b);
   return [k*sin(a),-.048+.0037*sin(b),.004+k*cos(a)]},0xffbd5a,gold);
 bell.ball([0,-.064,.046],[.0085,.0085,.003],0x3e170d,matte,10);
 bell.curve([[0,-.064,.047],[0,-.076,.04],[0,-.092,.014]],.0026,0x34140b,matte,10,5);
 const chime=bell.mesh(coat,group,'Bell');
 // The tail grows from the rump. Its tip bends out from behind the cheek.
 const tailBatch=pack();
 tailBatch.curve([[.054,-.394,-.161],[-.182,-.419,-.144],[-.344,-.379,-.103],[-.419,-.274,-.102],
  [-.447,-.165,-.103],[-.447,-.075,-.118],[-.434,.010,-.134],[-.410,.076,-.15],[-.392,.139,-.165]],
    f=>(.058+.020*f+.004*sin(3*f))*sqrt(1-sat((f-.72)/.28)**2),
    (u,v,x,y,z)=>tint(tint(orange,ginger,smooth((sin(v*TAU*5.6+5*z)-.08)*2.3)),white,smooth((v-.721)*16))
     .multiplyScalar(.71+.31*smooth((v-.15)*2)),
    plush,76,22);
 const tail=tailBatch.mesh(coat,group,'Tail'),tp=tail.geometry.attributes.position,restPos=tp.array.slice();
 tp.setUsage(T.DynamicDrawUsage);tail.frustumCulled=false;
 const tailPhase=new Float32Array(tp.count*3);
 for(let i=0;i<tp.count;i++){
   const k=i*3,w=smooth((restPos[k+1]+.406)/.51);
   tailPhase.set([w,cos(2.4*w),sin(2.4*w)],k);
 }
 let bellA=0,bellV=0,tailA=0,tailV=0;
 const inv=new T.Matrix4(),v=new T.Vector3();
 function update(pose={}){
  const {t=0,dt=0,sightX=0,sightY=0,neckX=0,neckY=0,tilt=0,pleased=0,point=0,win=0,play=0,bat=0,jump=0,wind=0,land=0,blink=0,breath=0,m=12,r=12,flickTime=-10,earSide='L',anticipate=0,focus=-10,rest=0,wave=0,catchKey=0}=pose;
  const joy=max(pleased,win),roll=-tilt*Math.PI/180,up=.047*jump-.015*(land+wind)+.005*breath;
  const h=min(dt,.05);
  head.position.set(baseX+.014*neckX,.119+up-.030*rest-.017*neckY,.006);
  head.rotation.set(.122*neckY+.11*rest-.044*pleased,.225*neckX,roll+.05*rest,'YXZ');
  head.scale.set(1+.015*land,1-.033*land+.016*jump,1);
  torso.position.set(baseX+.006*neckX,.43*up,0);
  torso.scale.y=1+.016*breath+.054*jump;
  bow.position.set(baseX+.007*neckX,-.195+.68*up-.018*rest-.007*neckY,.062);
  bow.rotation.z=roll*.24;
  gaze(sightX,sightY,blink,joy,rest);
  mouth.position.set(0,-.112-.013*rest,.253+.001*rest);
  mouth.scale.y=max(.055,.91+.22*pulse(m,.26)+.16*pulse(m-.26,.43)+.19*joy-.85*rest+.022*breath*(1-rest));
  brow.position.y=.008*joy+.010*pulse(t-focus,.78)+.004*anticipate-.01*rest;
  for(let i=0;i<2;i++){
    const d=i*2-1;
    const flick=(earSide===(i?'R':'L'))?(pulse(t-flickTime,.19)-.48*pulse(t-flickTime-.17,.25)):0;
    ears[i].rotation.z=-d*(.21*flick+.036*sin(2.4*t+d)+.102*pleased-.058*win+.19*rest-.093*anticipate);
    ears[i].rotation.y=.067*flick+.035*neckX;
    const effort=i?max(point*.60,bat,pleased*.63,wave,catchKey):play*.50;
    const lift=effort*.211+.062*jump+.021*win;
    const {paw,pads,pos,weight,neutral,bind}=arms[i];
    pads.visible=effort+.27*win>.14;
    const x=baseX+d*.129;
    paw.position.set(x+d*(.104*effort+.021*jump),-.426+lift-.003*land,.193+.055*effort);
    paw.rotation.set(.14-1.56*effort-.41*win,0,d*(.012+effort*(.32+.25*sin(14*t))+.13*jump),'ZXY');
    if(lift>1e-5){
      paw.updateMatrix();inv.copy(paw.matrix).invert();
      for(let j=0;j<weight.length;j++){
        v.fromArray(bind,3*j).applyMatrix4(neutral);
        v.y+=.63*up;
        v.applyMatrix4(inv);
        for(let l=0;l<3;l++){
          const k=3*j+l;
          pos.array[k]=bind[k]+(v.getComponent(l)-bind[k])*weight[j];
        }
      }
      pos.needsUpdate=true;
    }else if(arms[i].last){
      pos.array.set(bind);pos.needsUpdate=true;
    }
    arms[i].last=lift>1e-5;
  }
  const impulse=roll*.6+.22*point*sin(15*r)+.24*jump+.061*sin(t*2.35);
  if(h>0){
    bellV=(bellV+(impulse-bellA)*168*h)*exp(-7.3*h);bellA+=h*bellV;
    const want=(.12*sin(2.17*t)+.079*sin(3.92*t)+.34*joy+.21*bat)*(1-.73*rest);
    tailV=(tailV+(want-tailA)*63*h)*exp(-5.3*h);tailA+=tailV*h;
  }
  chime.position.set(bow.position.x,-.224+.68*up-.016*rest-.007*neckY,.231);chime.rotation.z=bellA;
  const sway=sin(2.22*t),lag=cos(2.22*t);
  for(let i=0;i<tp.count;i++){
    const p0=3*i,p1=p0+1,p2=p0+2,w=tailPhase[p0];
    const bend=.080*(sway*tailPhase[p1]-lag*tailPhase[p2])*(1-.75*rest)+tailA*(.44+w*.56);
    tp.array[p0]=restPos[p0]+bend*w*.18;
    tp.array[p1]=restPos[p1]+bend*w*.23+.45*w*up;
    tp.array[p2]=restPos[p2]+bend*w*.095;
  }
  tp.needsUpdate=true;
 }
 update();
 return {group,update,palm:arms[1].paw};
}
