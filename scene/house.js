/* Cutaway. Origin is the centre of the middle shelf; one storey is one unit.
   The wall atlas carries the painted bounce light. AO and lamp pools are baked
   into vertex colours; moving accents use masks instead of extra shadow maps. */
import * as T from './three.js';
import { mergeGeometries } from './three.js';
import { RoundedBoxGeometry } from './three.js';

const PI = Math.PI, {sin,cos,exp,pow,min,max} = Math;
const v = (x,y,z)=>new T.Vector3(x,y,z);
const color = c=>new T.Color(c);
const smooth = x=>{x=max(0,min(1,x));return x*x*(3-2*x)};
const rect = (w,h,d,x,y,z,r=0)=> (r ? new RoundedBoxGeometry(w,h,d,r>=.02?2:1,r) :
 new T.BoxGeometry(w,h,d)).translate(x,y,z);
const globe = (x,y,z,w,h=w,d=w)=>new T.SphereGeometry(1,w<.016?7:w<.032?10:w<.05?14:20,w<.016?4:w<.032?6:w<.05?8:12).scale(w,h,d).translate(x,y,z);
const shaft = (x,y,z,r,h,rt=r)=>new T.CylinderGeometry(rt,r,h,max(rt,r)<.028?10:max(rt,r)<.044?14:20).translate(x,y,z);
function wire(points,r,steps=16,sides=r<.011?5:8){
 const p=points.map(a=>v(...a));
 const line=p.length===2?new T.LineCurve3(...p):new T.CatmullRomCurve3(p);
 return new T.TubeGeometry(line,p.length===2?1:steps,r,sides,false);
}
function face(w,h,x,y,z){return new T.PlaneGeometry(w,h).translate(x,y,z)}
function meshBatch(parent){
 const sets=new Map();
 function add(material,g,c=0xffffff){
  if(!g.attributes.color){
   const f=new Float32Array(g.attributes.position.count*3),clr=color(c);
   for(let i=0;i<f.length;i+=3)clr.toArray(f,i);
   g.setAttribute('color',new T.BufferAttribute(f,3));
  }
  if(!sets.has(material))sets.set(material,[]);
  // Keep indexed vertices through batching so adjacent faces share GPU work.
  if(!g.index){
   const index=new Uint16Array(g.attributes.position.count);
   for(let i=0;i<index.length;i++)index[i]=i;
   g.setIndex(new T.BufferAttribute(index,1));
  }
  sets.get(material).push(g);
 }
 add.flush=()=>{
  sets.forEach((batch,m)=>{
   const node=new T.Mesh(batch.length===1?batch[0]:mergeGeometries(batch),m);
   node.name=m.name;
   parent.add(node);
  });
  sets.clear();
 };
 return add;
}
function texture(w,h,paint,repeat=false){
 const data=new Uint8Array(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const rgb=paint((x+.5)/w,(y+.5)/h);
  const i=4*(y*w+x);
  for(let ch=0;ch<4;ch++)data[i+ch]=Math.round(max(0,min(255,rgb[ch]??255)));
 }
 const tex=new T.DataTexture(data,w,h);
 tex.colorSpace=T.SRGBColorSpace;
 if(repeat)tex.wrapS=tex.wrapT=T.RepeatWrapping;
 tex.magFilter=T.LinearFilter;
 tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;
 tex.needsUpdate=true;
 return tex;
}
// Keep the grain out of the startup path — it is encoded once alongside
// the room atlas. Read these images lazily, including on replay in 2D mode.
function artwork(stem,tiled=false){
 if(typeof document==='undefined')return null;
 const map=new T.TextureLoader().load('assets/'+stem+'.webp?v=23',()=>window.diorama?.refresh?.());
 map.colorSpace=T.SRGBColorSpace;
 if(tiled)map.wrapS=map.wrapT=T.RepeatWrapping;
 return map;
}
function surface(nx,ny,sample){
 const g=new T.PlaneGeometry(1,1,nx,ny),pos=g.attributes.position,uv=g.attributes.uv;
 const tint=new T.BufferAttribute(new Float32Array(pos.count*3),3);
 for(let i=0;i<pos.count;i++){
  const [x,y,z,c,u,b]=sample(uv.getX(i),uv.getY(i));
  pos.setXYZ(i,x,y,z);uv.setXY(i,u,b);tint.setXYZ(i,c.r,c.g,c.b);
 }
 g.setAttribute('color',tint);
 g.computeVertexNormals();
 return g;
}
// Radius, front lip, shadow reveal, deck. Top runs back in Z for real parallax.
function ledge(w,base,offset,depth=.48){
 const profile=[[.012,-.122,.19],[.075,-.12,.34],[.099,-.105,.48],
  [.103,-.097,.61],[.091,-.086,.4],[.095,-.08,.56],[.112,-.073,.82],
  [.121,-.06,.92],[.122,-.028,1.02],[.116,-.014,1.25],
  [.098,-.003,1.34],[.071,0,1.03],[-.09,0,1],[-.26,.032,.8],[-depth,.065,.37]];
 return surface(24,profile.length-1,(u,t)=>{
  const i=Math.round(t*(profile.length-1)),[z,h,f]=profile[i];
  const d=min(u,1-u),ao=.64+.36*smooth(d/.053);
  const glow=exp(-pow((d-.11)/.099,2));
  const c=color(0xffe6c6).multiplyScalar(f*ao);
  c.r*=1.08+glow*.84;c.g*=1+glow*.72;c.b*=.98+glow*.18;
  return [(u-.5)*w,base+h,z,c,u*3.1+offset,.69*t+.5*offset];
 });
}
function wall(row){
 const k=1-row;
 return surface(30,8,(u,t)=>{
  const d=min(u,1-u);
  const ao=(.52+.48*smooth(d/.09))*(.32+.68*smooth(min(t,1-t)/.16));
  const pool=exp(-pow((d-.07)/.123,2)-pow((t-.702)/.26,2));
  const c=color(0xfff2ee).multiplyScalar(ao*.95);
  c.r+=pool*2.7;c.g+=pool*1.6;c.b+=pool*.36;
  // Source offset 0.125 × 1254 − 115 px after cropping. Each strip
  // keeps the exact source texel pitch and a gutter for trilinear sampling.
  const U=(41.75+940.5*u)/1024,V=1-(2+row*340+334.4-326.04*t)/1024;
  return [(u-.5)*3.2,k-.425+t*.96,-.48,c,U,V];
 });
}
function material(name,opts,basic=false){
 const Mat=basic?T.MeshBasicMaterial:T.MeshStandardMaterial;
 const mat=new Mat({vertexColors:true,...opts});
 mat.name=name;
 return mat;
}

// The GLB contains only indexed geometry and baked vertex light. No texture
// URLs are resolved by GLTFLoader. Palette and interactive rig stay identical
// for packed and procedurally constructed houses.
function restoreBatches(source,groups,materials){
 if(!source?.traverse)return false;
 const parents=new Map(groups.map(g=>[g.name,g]));
 const finishes=new Map(materials.map(m=>[m.name,m]));
 const parts=[],keys=new Set();
 source.traverse(node=>{
  if(!node.isMesh)return;
  const {housePart,finish,gain}=node.userData;
  const parent=parents.get(housePart),mat=finishes.get(finish),g=node.geometry;
  const id=housePart+' / '+finish;
  if(!parent||!mat||!g?.attributes.position||!g.attributes.color||
     !g.attributes.normal||(mat.map&&!g.attributes.uv)||
     !Number.isFinite(gain)||gain<1||gain>4||keys.has(id))return;
  keys.add(id);
  parts.push({parent,mat,g,gain});
 });
 // A truncated or mismatched asset falls back before adding any meshes.
 if(parts.length!==25)return false;
 for(const {parent,mat,g,gain} of parts){
  const finish=gain===1?mat:mat.clone();
  if(gain!==1)finish.color.multiplyScalar(gain);
  const piece=new T.Mesh(g,finish);
  piece.name=mat.name;parent.add(piece);
 }
 return true;
}

export function createHouse(source){
 const group=new T.Group();
 group.name='Mansard · three rooms';
 const child=(par,name)=>{
  const node=new T.Group();node.name=name;par.add(node);return node;
 };
 const home=child(group,'Oak rooms'),tower=child(group,'Lift well'),
       car=child(tower,'Brass car'),pair=child(car,'Second berth'),
       light=child(car,'Filament');
 const wood=material('Quarter-sawn oak',{map:artwork('oak',true),roughness:.56,metalness:.055,envMapIntensity:.22});
 const bronze=material('Antique brass',{roughness:.29,metalness:.72,envMapIntensity:1.04,emissive:0x341506});
 const dark=material('Burnished hardware',{metalness:.33,roughness:.6,envMapIntensity:.38});
 const painted=material('Carved oak shadow',{roughness:.74,metalness:.02,envMapIntensity:.17});
 const emit=material('Warm enamel',{toneMapped:false},true);
 const glass=material('Glass: window reflections',{roughness:.14,metalness:.07,envMapIntensity:1.1,
  transparent:true,depthWrite:false,opacity:.2,side:T.DoubleSide,forceSinglePass:true});
 const atlas=artwork('walls-pot');
 const tapestry=material('Wallpaper · baked bounce light',{map:atlas,toneMapped:false},true);
 const mask=texture(128,128,(u,t)=>{
  const r=Math.hypot(u-.5,t-.5)*2;
  const a=pow(max(0,1-r),2);
  return [255,163+67*a,53+83*pow(a,2),255*a];
 });
 function halo(name,intensity){
  return material(name,{map:mask,opacity:intensity,blending:T.AdditiveBlending,transparent:true,
    depthWrite:false,toneMapped:false},true);
 }
 const flare=halo('Lift lamp pool',.72);
 // All room halos use one batch. Choose the storey per vertex, so
 // recovering from a lock or finishing one room cannot brighten its neighbours.
 const sconces=halo('Sconce pools',1),lamps=new Float32Array(3).fill(.57);
 sconces.customProgramCacheKey=()=> 'rk-sconces-v23';
 sconces.onBeforeCompile=shader=>{
  shader.uniforms.roomLamp={value:lamps};
  shader.vertexShader='uniform vec3 roomLamp; varying float lampAlpha;\n'+shader.vertexShader.replace(
   '#include <begin_vertex>', '#include <begin_vertex>\n lampAlpha = roomLamp[int(clamp(floor(1.57-position.y),0.,2.))];');
  shader.fragmentShader='varying float lampAlpha;\n'+shader.fragmentShader.replace(
   '#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= lampAlpha;');
 };
 const point=new T.PointLight(0xffad59,.12,1.17,1.84);
 point.name='Warm filament';point.position.set(0,-.116,.07);light.add(point);
 light.position.set(0,.342,.085);

 if(!restoreBatches(source?.scene??source, [home,tower,car,pair,light],
     [wood,bronze,dark,painted,emit,glass,tapestry,flare,sconces])){
  const room=meshBatch(home),well=meshBatch(tower),lift=meshBatch(car),
       both=meshBatch(pair),bulb=meshBatch(light);
  const gold=0xffce70,copper=0xc07b36,pale=0xffe295,
        iron=0x452833,walnut=0x6e301d,umber=0x351724;


  // Deep reveals, oak trim, carved scrolls and a shaded, fluted glass lamp.
  for(let i=0;i<3;i++){
   const y=1-i;
   room(tapestry,wall(i));
   room(wood,ledge(3.2,y-.38,i*.47));
   room(dark,rect(3.18,.026,.55,0,y+.483,-.22,.007),umber);
   room(wood,rect(3.2,.072,.10,0,y+.48,.027,.014),0xae795e);
   room(bronze,rect(3.16,.009,.012,0,y-.45,.119),copper);
   room(bronze,rect(3.18,.009,.009,0,y+.444,.077),copper);
   room(dark,rect(3.19,.068,.035,0,y-.29,-.463,.008),walnut);
   room(wood,rect(3.1,.022,.03,0,y-.253,-.44,.008),0xca875d);
   // Fine brass marquetry around the shelf medallion.
   room(bronze,globe(0,y-.414,.126,.024,.021,.009),gold);
   for(const s of [-1,1]){
    const edge=1.558*s,x=1.365*s;
    room(wood,rect(.081,.886,.535,edge,y+.043,-.208,.013),0x9b6246);
    room(wood,rect(.091,.85,.063,edge,y+.036,.055,.022),0xeac098);
    room(bronze,rect(.009,.823,.008,edge-.024*s,y+.026,.088),copper);
    room(bronze,rect(.074,.023,.085,edge,y+.391,.063,.008),copper);
    room(bronze,rect(.084,.023,.085,edge,y-.334,.063,.008),gold);
    room(wood,rect(.108,.065,.114,edge,y-.369,.059,.009),0xe5b286);
    room(bronze,wire([[.032*s,y-.413,.125],[.083*s,y-.428,.126],[.149*s,y-.409,.125],[.227*s,y-.421,.126]],.005,11,5),gold);
    room(bronze,wire([[1.533*s,y+.228,.06],[1.495*s,y+.33,.059],[1.40*s,y+.409,.06],[1.27*s,y+.451,.059]],.019),copper);
    room(bronze,wire([[1.516*s,y+.16,.049],[1.465*s,y+.334,.046],[1.30*s,y+.43,.046],[1.199*s,y+.425,.045],[1.168*s,y+.39,.042],[1.193*s,y+.375,.04]],.009),gold);
    room(bronze,globe(1.194*s,y+.378,.046,.023,.024,.018),gold);
    room(bronze,globe(1.55*s,y-.423,.119,.036,.031,.011),gold);
    // Four brass leaves around a turned boss, and two narrow flutes
    // along each stile are visible even when the lift is in the top berth.
    room(dark,rect(.018,.58,.007,edge+.004*s,y,.089,.003),0x642616);
    for(const a of [-1,1]){
     room(bronze,wire([[edge+.012*s,y+.26*a,.093],[edge+.012*s,y+.11*a,.093]],.004),gold);
     room(bronze,globe(edge+.012*s,y+.082*a,.093,.011,.036,.012),copper);
     room(bronze,globe(edge+.012*s,y+.264*a,.096,.011),gold);
    }
    room(bronze,globe(edge+.012*s,y,.092,.03,.046,.017),copper);
    room(emit,globe(edge+.012*s,y+.009,.106,.011,.015,.006),0xffcf61);
    room(wood,rect(.156,.068,.107,1.496*s,y+.41,-.007,.014),0xb6764d);
    room(bronze,wire([[1.506*s,y+.256,.047],[1.475*s,y+.36,.052],[1.392*s,y+.427,.052]],.009,11),gold);
    room(bronze,globe(1.471*s,y+.379,.049,.044,.036,.026),copper);
    room(bronze,globe(1.469*s,y+.391,.067,.017,.013,.012),pale);
    const h=y+.209;
    // Curling wall bracket reaches forward below the spandrel.
    room(dark,wire([[1.526*s,h+.022,-.078],[1.47*s,h+.111,-.093],[1.414*s,h+.134,-.093],[x,h+.115,-.09],[x,h+.074,-.09]],.018,15),0x864517);
    room(bronze,wire([[1.526*s,h+.026,-.058],[1.47*s,h+.111,-.073],[1.414*s,h+.134,-.073],[x,h+.115,-.07],[x,h+.073,-.07]],.008,13),gold);
    room(bronze,globe(1.49*s,h+.074,-.071,.02),gold);
    room(bronze,shaft(x,h-.069,-.09,.062,.025,.048),copper);
    room(bronze,shaft(x,h+.061,-.09,.047,.032,.02),gold);
    room(bronze,globe(x,h+.084,-.09,.022),gold);
    room(emit,globe(x,h-.006,-.09,.054,.072,.049),0xffedac);
    room(emit,globe(x,h-.013,-.047,.031,.05,.024),0xfffee1);
    room(bronze,shaft(x,h-.061,-.09,.061,.009,.066),gold);
    for(const a of [-1,1]) room(bronze,wire([[x+a*.034,h+.045,-.065],
     [x+a*.054,h+.011,-.06],[x+a*.058,h-.047,-.061],[x+a*.053,h-.06,-.062]],.0055,6),gold);
    room(sconces,face(.665,.683,x,h,-.022),0xffdda3);
    room(sconces,face(1.1,1.08,x-.04*s,h-.078,-.414),0xff8a35);
    room(sconces,face(.45,.061,x*.918,y-.397,.129),0xffba39);
    // A scattering of ivy leaves climbs one jamb in each room.
    if((i===1?1:-1)===s){
     const sprig=[[1.27*s,.47],[1.188*s,.44],[1.14*s,.407],[1.102*s,.33],[1.074*s,.28]];
     room(painted,wire(sprig.map(([a,b])=>[a,y+b,.009]),.006,9),0x836637);
     for(let k=0;k<4;k++){
      const [a,b]=sprig[k+1],dir=k%2?-1:1;
      const leaf=globe(0,0,0,.026-k*.002,.055-k*.006,.015).rotateZ(.69*dir).translate(a+.024*dir,y+b-.021,.022);
      room(painted,leaf,k%2?0x659356:0x9eae50);
     }
    }
   }
  }
  // Recessed shaft boards, twined hoist ropes, steel stops and running rails.
  well(dark,rect(1.035,3,.093,0,0,-.389),0x1e1322);
  // End stops close the deep well even with the off-axis parallax camera.
  // All four sides reach from the backboard to the front of the rail.
  for(const s of [-1,1]){
   well(wood,rect(1.012,.077,.496,0,s*1.462,-.17,.01),0xd18d67);
   well(bronze,rect(.955,.019,.02,0,s*1.436,.078,.005),copper);
   well(dark,rect(.925,.014,.235,0,s*1.392,-.188),0x562927);
   for(const a of [-1,1]){
    const x=a*.214,h=s*1.438;
    well(dark,globe(x,h,.046,.069,.056,.053),0x361731);
    well(bronze,globe(x,h,.076,.05,.05,.028),copper);
    well(dark,globe(x,h,.094,.035,.035,.017),0x55202b);
    well(bronze,globe(x,h,.104,.016),pale);
    well(bronze,shaft(x,s*1.352,-.133,.027,.093,.019),copper);
    well(bronze,shaft(x,s*1.31,-.133,.029,.017,.025),gold);
   }
   well(dark,rect(.086,3,.515,s*.46,0,-.195,.006),0x562336);
  }
  for(let i=0;i<17;i++){
   const y=(8-i)*.177;
   well(wood,rect(.94,.172,.051,0,y,-.315,.012),i%2?0x712e34:0x86524b);
   well(dark,rect(.93,.014,.028,0,y+.076,-.286),iron);
  }
  for(let i=-1;i<=1;i++){
   // Service plates in the three stops with recessed, pressed bosses.
   well(dark,rect(.203,.2,.03,0,i,-.263,.043),0x371e21);
   well(bronze,globe(0,i,-.246,.077,.077,.026),0xb67c48);
   for(const side of [-1,1]){
    well(bronze,globe(.079*side,i+.072*side,-.245,.011),gold);
    well(dark,rect(.225,.062,.047,.326*side,i,-.248,.012),0x59302c);
    well(bronze,rect(.22,.011,.014,.326*side,i+.027,-.22),0xb16532);
   }
   well(dark,globe(0,i,-.221,.056,.056,.023),0x3e2430);
   well(bronze,globe(-.01,i+.018,-.203,.027,.019,.009),0x996547);
  }
  for(const s of [-1,1]){
   const x=s*.48,rope=s*.214;
   well(bronze,rect(.037,2.966,.052,x-.011*s,0,.065,.01),0xd8ad68);
   well(emit,rect(.005,2.966,.006,x-.017*s,0,.091),0xffd77e);
   well(wood,rect(.063,3,.405,x,0,-.093,.012),0x90554c);
   well(bronze,rect(.032,3,.07,x,0,.046,.009),0xd58435);
   well(bronze,shaft(x-.024*s,0,-.09,.023,3),gold);
   well(dark,shaft(rope,0,-.134,.014,3),0x77412e);
   // The rope's highlights follow the actual wrap of the wire.
   const winding=Array.from({length:281},(_,i)=>{
    const a=i/280;
    return [rope+.011*cos(70*PI*a),3*a-1.5,-.134+.011*sin(70*PI*a)];
   });
   well(bronze,wire(winding,.005,280,4),gold);
   for(let i=0;i<=6;i++){
    const y=i*.49-1.47;
    well(bronze,rect(.05,.037,.089,x,y,.048,.009),copper);
    well(bronze,globe(x,y,.096,.018),pale);
   }
  }
  // Double-skinned enamel niche, mirrored strip and a folding diagonal grille.
  lift(dark,rect(.84,.725,.097,0,-.023,-.113,.037),0x572a2b);
  lift(bronze,rect(.824,.68,.014,0,-.014,-.057,.006),0xb36523);
  lift(emit,face(.78,.667,0,-.04,-.043),0xaf5b21);
  lift(flare,face(1.08,.97,0,.055,-.033),0xffbc47);
  for(let i=0;i<6;i++){
   const x0=-.39+i*.13,x1=x0+.13;
   for(let k=0;k<2;k++){
    const a=k?x0:x1,b=k?x1:x0;
    lift(bronze,wire([[a,-.356,-.026],[b,.282,-.026]],.008),0xd58b3c);
   }
   lift(dark,globe(x0+.065,-.037,-.014,.014,.014,.007),0x794025);
  }
  lift(bronze,rect(.984,.062,.366,0,-.421,.002,.023),gold);
  lift(dark,rect(.94,.034,.331,0,-.461,.008,.014),0x622930);
  lift(bronze,rect(.95,.021,.073,0,-.457,.148,.009),0x9c4920);
  lift(emit,rect(.915,.008,.008,0,-.404,.184),0xffd47b);
  for(const s of [-1,1]){
   const x=s*.414;
   lift(glass,rect(.018,.697,.234,x,-.035,.051,.007),0x9fc6dc);
   lift(glass,rect(.079,.657,.006,x*.889,-.036,.141),0xf5ebd6);
   lift(bronze,shaft(x,-.034,.112,.025,.712),gold);
   lift(bronze,shaft(x*.89,-.035,-.011,.036,.688),copper);
   lift(emit,shaft(x-.006,-.035,.135,.0035,.67),0xffecaa);
   for(const h of [-.322,.251]){
    lift(bronze,shaft(x,h,.113,.046,.093,.039),copper);
    for(const a of [-.047,.044])lift(bronze,shaft(x,h+a,.111,.048,.013),gold);
    lift(bronze,globe(x,h,.153,.015),pale);
   }
   lift(bronze,globe(s*.39,-.426,.182,.02,.02,.009),0x985520);
  }


  // Ribbed brass canopy. A rolled edge catches the rim light along its crown.
  const hood=new T.Shape();
  hood.moveTo(-.47,.246);hood.bezierCurveTo(-.355,.477,.355,.477,.47,.246);
  hood.lineTo(.413,.237);hood.bezierCurveTo(.271,.372,-.271,.372,-.413,.237);
  hood.closePath();
  const dome=new T.ExtrudeGeometry(hood,{depth:.257,curveSegments:36,bevelEnabled:true,
   bevelSegments:2,steps:1,bevelThickness:.009,bevelSize:.011});
  lift(bronze,dome.translate(0,0,-.116),0xdda044);
  const arc=[[-.468,.259,.149],[-.335,.363,.149],[-.17,.411,.149],[0,.43,.149],
   [.17,.411,.149],[.335,.363,.149],[.468,.259,.149]];
  lift(bronze,wire(arc,.016,40),pale);
  lift(bronze,wire(arc.map(([x,y,z])=>[x*.91,.08+.63*y,z]),.011,32),gold);
  for(let i=-5;i<=5;i++){
   const t=i/5;
   lift(bronze,globe(t*.4,.382-t*t*.111,.154,.011),gold);
  }
  lift(bronze,globe(0,.405,.148,.061,.061,.029),gold);
  lift(dark,globe(0,.405,.165,.045,.045,.028),iron);
  lift(emit,globe(0,.41,.185,.021,.022,.012),0xffcf5a);
  lift(bronze,wire([[-.193,.385,-.077],[-.17,.44,-.06],[0,.433,-.047],[.17,.44,-.06],[.193,.385,-.077]],.023,16),copper);

  // The short filament is suspended on its own pivot, separate from the car.
  bulb(dark,shaft(0,-.029,0,.023,.052),iron);
  bulb(bronze,shaft(0,-.06,0,.075,.037,.026),gold);
  bulb(glass,globe(0,-.102,0,.063,.071,.061),0xffb345);
  bulb(emit,globe(0,-.089,0,.035,.038,.038),0xffef99);
  bulb(emit,wire([[-.022,-.078,.031],[-.015,-.115,.031],[0,-.089,.032],[.016,-.115,.031],[.022,-.078,.031]],.004,8),0xffffdf);
  bulb(flare,face(.62,.54,0,-.107,.041),0xffe6a8);


  // Split car. The mint sill and gold right arrow stay visible below the props.
  both(bronze,shaft(0,-.095,.108,.011,.573),gold);
  both(bronze,shaft(0,-.347,.108,.027,.073,.017),gold);
  both(bronze,globe(0,.187,.109,.016),pale);
  both(glass,rect(.009,.588,.11,0,-.088,.057),0xc2dcdf);
  both(dark,rect(.433,.063,.014,.219,-.421,.194,.006),0x164945);
  both(emit,rect(.214,.014,.008,.155,-.42,.206,.003),0x9ffff6);
  for(const dir of [-1,1]){
   both(emit,wire([[.297,-.422+.02*dir,.204],[.365,-.422,.204]],.009),0xffeb88);
   both(bronze,wire([[.243,-.385,.106+.04*dir],[.344,-.385,.106]],.007),pale);
  }
  for(const batch of [room,well,lift,both,bulb])batch.flush();
 }

 function layout({shaft,rooms}){
  tower.position.x=shaft.x;tower.scale.x=shaft.w;
  home.position.x=rooms.x;home.scale.x=rooms.w/3.2;
 }
 let pendulum=0,speed=0,previousY=0,lastImpact=0;
 function update({time=0,dt=0,carY=0,double=false,done=[],flash=[],impact=0,reduced=false,low=false}){
  const bump=reduced?0:impact;
  car.position.y=carY-.019*bump;
  pair.visible=double;
  const h=min(.035,max(0,dt));
  if(!reduced){
   const impulse=3*(bump-lastImpact)+2.6*(carY-previousY);
   speed+=max(-1.9,min(1.9,impulse));
   speed+=(-174*pendulum-10.5*speed)*h;
   pendulum=max(-.24,min(.24,pendulum+speed*h));
  }else{
   pendulum=0;speed=0;
  }
  light.rotation.z=pendulum;
  previousY=carY;lastImpact=bump;
  const flame=reduced?0:sin(time*2.7)*.018+sin(time*5.7)*.012;
  point.intensity=(low ? .092 : .111)+flame*.27+.058*bump;
  flare.opacity=.72+flame+.25*bump;
  for(let i=0;i<3;i++){
   const target=.56+(done[i] ? .43 : 0);
   const boost=reduced?0:min(1,flash[i]||0);
   const breathing=reduced?0:sin(time*1.52+2.4*i)*.044;
   lamps[i]+=((target+boost*.68+breathing)-lamps[i])*(reduced||!h?1:1-exp(-h*12));
  }
 }
 return {group,layout,update};
}
