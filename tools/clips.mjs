// Baked pose library for Plush. Distances are in sitting-height units,
// Euler art controls in degrees, output local quaternions in glTF XYZW.
import {Vector3 as V, Quaternion as Q, Euler} from 'three';

export const fps=30;
export const events={
  victory_catch_key:[{frame:12,name:'launch'},{frame:21,name:'catch'},{frame:30,name:'land'}],
  react_order_done:[{frame:12,name:'joy'}],
  rooftop_interact:[{frame:18,name:'meow'}],
  react_undo_fail:[{frame:15,name:'sigh'}]
};
const morphNames=['blink_L','blink_R','eyes_happy','eyes_sleep','eyes_wide',
                  'brows_curious','brows_sad','mouth_smile','mouth_open_meow'];
const rad=Math.PI/180, tau=2*Math.PI, {sin,cos,min,max,sqrt}=Math;
const sides=[['L',1],['R',-1]];
const clamp=x=>max(0,min(1,x));
const euler=(x=0,y=0,z=0)=>new Q().setFromEuler(new Euler(x*rad,y*rad,z*rad,'YXZ'));
const vec=a=>new V().fromArray(a);
const minus=(a,b)=>a.clone().sub(b);
const orient=(base,aim)=>new Q().setFromUnitVectors(base.clone().normalize(),aim.clone().normalize());
const identity=new Q();

// Cubic Bezier with level endpoint handles. Keys are [frame, value,
// optional derivative/frame]. At an in-between key, opposing slopes ease to
// rest, continuous strokes get monotone tangents (no unintended overshoot).
function curve(f,...k){
  if(f<=k[0][0])return k[0][1];
  const j=k.findIndex(([at])=>at>f);
  if(j<0)return k.at(-1)[1];
  function slope(i){
    if(k[i][2]!=null)return k[i][2];
    if(!i||i===k.length-1)return 0;
    const a=(k[i][1]-k[i-1][1])/(k[i][0]-k[i-1][0]);
    const b=(k[i+1][1]-k[i][1])/(k[i+1][0]-k[i][0]);
    return a*b<=0?0:2*a*b/(a+b);
  }
  const [x,a]=k[j-1], [y,b]=k[j], d=y-x, t=(f-x)/d, r=1-t;
  return r*r*r*a + 3*r*r*t*(a+d*slope(j-1)/3)
         +3*r*t*t*(b-d*slope(j)/3) + t*t*t*b;
}
const ease=(t,a,b)=>curve(t,[a,0],[b,1]);
const blink=(f,at,d=1)=>curve((f-at)/d,[-2.5,0],[-.25,1],[.45,1],[3.2,0]);

// Write individual pose channels into a sparse set of tracks. Rest values
// are inserted for missing frames, never borrowed from the previous pose.
function bake(joints,name,frames,loop,paint){
  const map=Object.fromEntries(joints.map(b=>[b.name,b]));
  const rest={},offset={};
  for(const {name,parent,p} of joints){
    rest[name]=vec(p);
    offset[name]=parent?minus(rest[name],rest[parent]):rest[name].clone();
  }
  const tracks=new Map();
  for(let frame=0;frame<=frames;frame++){
    const f=loop&&frame===frames?0:frame, phase=tau*f/frames;
    const saved=new Set();
    function store(node,path,values){
      if(path!=='weights'&&!map[node])throw Error('Unknown node '+node);
      const id=node+'/'+path;
      const base=path==='rotation'?[0,0,0,1]:path==='scale'?[1,1,1]:
        path==='translation'?offset[node].toArray():morphNames.map(()=>0);
      if(!tracks.has(id)){
        if(values.every((v,i)=>Math.abs(v-base[i])<1e-10))return;
        tracks.set(id,{node,path,base,values:Array.from({length:frame},()=>base).flat()});
      }
      const a=tracks.get(id).values;
      if(saved.has(id))a.length-=values.length;
      if(path==='rotation'&&a.length>=4&&values.reduce((acc,v,i)=>acc+v*a[a.length-4+i],0)<0){
        values=values.map(v=>-v);
      }
      if(values.some(v=>!Number.isFinite(v)))throw Error(id+' frame '+f+' is not finite');
      a.push(...values);
      saved.add(id);
    }
    const pose={
      f,phase,rest,offset,map,
      quat:(node,q)=>store(node,'rotation',q.clone().normalize().toArray()),
      rot:(node,...angles)=>store(node,'rotation',euler(...angles).toArray()),
      scale:(node,x,y,z)=>store(node,'scale',[x,y,z]),
      shift:(node,x,y,z)=>store(node,'translation',offset[node].clone().add(new V(x,y,z)).toArray()),
      morph:values=>store('Plush_Mesh','weights',morphNames.map(k=>clamp(values[k]??0))),
    };
    paint(pose);
    for(const [id,track] of tracks)if(!saved.has(id))track.values.push(...track.base);
  }
  return {name,duration:frames/fps,loop,events:events[name]||[],
          tracks:[...tracks.values()].map(({node,path,values})=>({node,path,values}))};
}


// Travel from the base of the tail to the tip. Work in absolute segment
// angles, then subtract the preceding segment so angles never accumulate.
function wave(p,turn){
  let prev=identity;
  for(let i=0;i<6;i++){
    const q=euler(...turn(i,i/5));
    p.quat('Tail_0'+(i+1),prev.clone().invert().multiply(q));
    prev=q;
  }
}
function breathe(p,b){
  // Squash has its origin under the feet. The head rides the rib cage.
  p.scale('Root',1-.0035*b,1+.009*b,1+.005*b);
  p.scale('Chest',1+.015*b,1+.009*b,1+.023*b);
  p.shift('Neck',0,.0025*b,.0018*b);
}
function ear(p,side,x,y,z,tipX,tipZ){
  const d=side==='L'?1:-1;
  p.rot('Ear_'+side+'_01',x,y*d,z*d);
  p.rot('Ear_'+side+'_02',tipX,0,tipZ*d);
}

// Two-bone anatomical IK in chest space. The pole starts at the bind
// elbow, then sweeps outward and down as each paw turns toward the key.
function arm(p,side,target,wrist,bend){
  const d=side==='L'?1:-1;
  const S='Shoulder_'+side,E='Elbow_'+side,W='Wrist_'+side;
  const from=p.rest[S], upper=p.offset[E],lower=p.offset[W];
  const a=upper.length(),b=lower.length();
  const delta=minus(target,from);
  const D=max(Math.abs(a-b)+1e-4,min(delta.length(),a+b-1e-4));
  const axis=delta.normalize();
  const along=(a*a-b*b+D*D)/(2*D);
  const reach=axis.clone().multiplyScalar(D);
  const atRest=minus(p.rest[W],from).normalize();
  const pole=upper.clone().addScaledVector(atRest,-atRest.dot(upper)).normalize();
  pole.lerp(new V(d*.56,-.83,-.12),bend);
  pole.addScaledVector(axis,-pole.dot(axis)).normalize();
  const elbow=axis.clone().multiplyScalar(along).addScaledVector(pole,sqrt(max(0,a*a-along*along)));
  const q=orient(upper,elbow);
  const r=orient(lower,minus(reach,elbow));
  p.quat(S,q);
  p.quat(E,q.clone().invert().multiply(r));
  p.quat(W,r.clone().invert().multiply(wrist));
}

function idle(p){
  const {phase:t,f}=p;
  const air=sin(2*t)*.72+.18*(1-cos(2*t));
  breathe(p,air);
  p.rot('Neck',.68*sin(2*t),1.65*sin(t),-.53*(1-cos(t)));
  p.rot('Head',-1.15*sin(2*t-.32)-1.15*sin(.32),.77*sin(t),-.66*sin(2*t));
  wave(p,(i,k)=>{
    const lag=.91*i;
    const turn=sin(2*t-lag)+sin(lag);
    const flick=(1-cos(t))*.5*sin(3*t-lag);
    return [(1+4*k)*turn,(1.4+5*k)*sin(t), (.38+5.2*k*k)*turn+4*k*k*flick+2*k*k*(1-cos(t))];
  });
  const flick=t=>curve(t,[70,0],[75,1],[80,-.52],[86,.16],[92,0]);
  ear(p,'L',-6*flick(f),5*flick(f),-8*flick(f),-8*flick(f-2),-7*flick(f-2));
  p.morph({blink_L:blink(f,42)+blink(f,126,.86),blink_R:blink(f,42.3)+blink(f,126.2,.86),
    brows_curious:.13*(1-cos(t)),mouth_smile:.05*(1-cos(t))});
}

// The key stays just in front of the pads. Socket and wrist targets use
// the same chest coordinates during both the flight and the held pose.
function grip(p,amount,height,forward,spread,rotation){
  for(const [side,d] of sides){
    const target=new V(d*spread,height,forward);
    arm(p,side,target,euler(-rotation, -d*14*amount, -d*19*amount),amount);
  }
  const rest=p.rest.Socket_Key_Paws;
  p.shift('Socket_Key_Paws',0,height-.066+.013*amount,forward-.198+.014*amount);
}
function catchKey(p){
  const f=p.f, c=(...keys)=>curve(f,...keys);
  const brace=c([0,0],[5,.16],[9,1],[15,-.2],[24,0],[30,.24],[33,.84],[39,-.18],[45,0]);
  const stretch=c([9,0],[13,1],[17,.82],[23,.07],[28,.32],[31,0]);
  const air=c([11,0],[12,.008,.019],[15,.059,.011],[21,.09],[26,.061,-.012],[29,.015,-.017],[30,0]);
  const forward=c([6,0],[10,-.008],[21,.05],[29,.036],[33,.021],[43,-.007],[53,0]);
  p.shift('Root',0,air,forward);
  const squash=.067*brace-.041*stretch;
  p.scale('Root',1+.42*squash,1-squash,1+.48*squash);
  p.rot('Spine_02',3*brace-2.7*stretch,0,0);
  p.rot('Neck',c([0,0],[8,3],[17,-4],[24,-2],[34,4],[42,-3],[50,-1],[57,1],[66,0]),0,0);
  p.rot('Head',c([0,0],[6,-4],[10,-2],[18,-8],[23,1],[34,5],[41,-4],[51,1],[59,-1],[66,0]),
    c([0,0],[9,6],[16,2],[22,0]),c([0,0],[9,-2],[17,2],[22,0],[40,5],[52,4],[66,0]));
  const flick=t=>curve(t,[0,0],[8,.35],[14,-1],[22,.61],[27,.15],[33,-.8],[40,.25],[47,0]);
  for(const [s,d] of sides){
    const t=f-(s==='R'?1:0);
    ear(p,s,12*flick(t),-5*flick(t),11*flick(t),13*flick(t-2),5*flick(t-2));
    const fold=c([12,0],[19,1],[23,.89],[30,0]);
    p.rot('Hip_'+s,-9*fold,0,3*d*fold);
    p.rot('Knee_'+s,-11*fold,0,0);
    p.rot('Foot_'+s,16*fold,0,-2*d*fold);
  }
  const amount=c([9,0],[17,.95],[21,1],[54,1],[66,0]);
  const height=c([0,.066],[10,.066],[15,.138],[19,.282],[21,.315],[23,.306],[30,.251],
                 [34,.184],[39,.223],[46,.193],[54,.193],[61,.101],[66,.066]);
  const z=c([0,.198],[10,.198],[15,.252],[18,.307],[21,.327],[24,.309],[31,.287],[35,.288],
            [40,.302],[46,.295],[54,.295],[60,.244],[66,.198]);
  const spacing=c([0,.128],[9,.128],[16,.198],[18,.183],[21,.115],[25,.121],[32,.116],[46,.116],
                  [54,.116],[60,.139],[66,.128]);
  const wrist=c([9,0],[18,69],[21,53],[34,44],[40,55],[46,49],[54,49],[66,0]);
  grip(p,amount,height,z,spacing,wrist);
  wave(p,(i,k)=>{
    const t=f-i*1.25;
    const lag=curve(t,[0,0],[8,.48],[15,-1],[24,.65],[32,-.6],[40,.43],[51,-.24],[59,0]);
    return [lag*k*9,lag*(2+7*k),lag*(.72+8*k*k)];
  });
  const joy=c([21,0],[27,.98],[34,1],[42,.98],[54,.98],[63,0]);
  p.morph({eyes_wide:c([0,0],[9,.74],[16,1],[21,.75],[24,0])*(1-joy),
    eyes_happy:joy,mouth_smile:c([12,0],[25,1],[54,.82],[66,0]),
    mouth_open_meow:c([7,0],[15,.83],[22,.59],[27,1],[36,.16],[43,0]),
    brows_curious:c([0,0],[8,.7],[19,.97],[26,.36],[40,.13],[60,0])});
}


// Fast eyes, then the neck, then the tips of the ears. The second glance is
// shorter and travels in the opposite direction.
function lookAround(p){
  const f=p.f;
  const gaze=t=>curve(t,[0,0],[8,.76],[14,1],[31,.83],[40,-.84],[48,-.76],[59,-.68],[66,0]);
  const cock=curve(f,[0,0],[19,-1],[29,-.9],[43,.48],[53,.4],[66,0]);
  breathe(p,.45*sin(p.phase));
  p.rot('Neck',-1.5*gaze(f-5),5*gaze(f-5),3* cock);
  p.rot('Head',-3*gaze(f-3),12*gaze(f-3),8* cock);
  for(const [s,d] of sides){
    const lead=max(0,d*gaze(f-2));
    const dip=blink(f,36);
    p.rot('Eye_'+s,-1.1*gaze(f)*(1-dip),2.8*gaze(f)*(1-dip),0);
    ear(p,s,-5*lead,8*lead,6*lead,4*max(0,d*gaze(f-5)),3*max(0,d*gaze(f-5)));
  }
  p.morph({blink_L:blink(f,36),blink_R:blink(f,36.25),brows_curious:.77*Math.abs(gaze(f))});
}

function groom(p){
  const f=p.f;
  const lift=curve(f,[2,0],[11,.06],[23,.67],[32,1],[51,1],[59,.91],[69,.55],[80,0]);
  const lap=t=>curve(t,[25,0],[32,1],[37,.1],[44,1],[50,0],[57,.85],[62,0]);
  const lick=lap(f), settle=lap(f-1);
  const lean=curve(f,[0,0],[13,.89],[28,1],[59,.96],[78,-.12],[89,0]);
  const nuzzle=lift*(.56+.44*lick);
  p.rot('Neck',6*nuzzle,3.5*lift,4*lean);
  p.rot('Head',9*nuzzle,9*lift,5*lean);
  p.shift('Neck',-.01*lean,-.008*lift,.002*lift);
  const move=(...k)=>curve(f,...k);
  const target=new V(
    move([1,.128],[14,.194],[24,.161],[33,.121],[57,.124],[68,.164],[80,.128]),
    move([3,.066],[13,.124],[23,.316],[32,.354],[56,.354],[69,.251],[80,.066])-.013*settle,
    move([2,.198],[16,.278],[23,.292],[32,.331],[53,.33],[67,.305],[80,.198]));
  arm(p,'L',target,euler(-55*lift-5*lick,-21*lift,-26*lift),lift);
  const perk=t=>curve(t,[46,0],[51,-1],[55,.27],[62,0]);
  ear(p,'R',3*perk(f),8*perk(f),10*perk(f),2*perk(f-2),8*perk(f-2));
  const eyes=curve(f,[10,0],[30,1],[41,1],[51,1],[58,.65],[69,0]);
  p.morph({eyes_happy:eyes,mouth_smile:.6*lift,mouth_open_meow:.78*lap(f+1.2)});
  wave(p,(i,k)=>[0,4*gaze(i),k*gaze(i)*(5+4*k)]);
  function gaze(i){return curve(f-i*1.2,[2,0],[21,.6],[47,-.88],[68,.42],[83,0]);}
}

function floorLook(p,dir){
  const f=p.f;
  const aim=t=>curve(t,[0,0],[9,1],[14,.94],[21,.965],[29,0]);
  const q=aim(f),y=dir*q;
  p.rot('Neck',-2.5*y,1*q,0);
  p.rot('Head',-5.2*y,2.5*q,-1.9*q);
  for(const [s] of sides){
    p.rot('Eye_'+s,-y,q,0);
    ear(p,s,-3*q,1.6*q,4.5*y+2*q,1.4*aim(f-1),dir*2.1*aim(f-1));
  }
  p.morph({brows_curious:(dir>0?.57:.24)*q,eyes_wide:.15*q});
}

function order(p){
  const f=p.f;
  const recoil=t=>curve(t,[0,0],[5,.34],[10,-.82],[15,.81],[20,-.24],[26,.07],[30,0]);
  const q=recoil(f), peak=curve(f,[0,0],[7,.18],[12,1],[18,.98],[27,0]);
  p.scale('Root',1+.012*q,1-.037*q,1+.014*q);
  p.rot('Neck',2*q,0,0);
  p.rot('Head',5.6*recoil(f-1),-2.4*peak,4.2*peak);
  for(const [s] of sides){
    ear(p,s,-4*peak,4*peak,9*peak,3.4*recoil(f-3),4.8*recoil(f-3));
  }
  wave(p,(i,k)=>{
    const wag=curve(f-.9*i,[0,0],[6,.56],[12,-1],[18,.41],[23,-.14],[28,0]);
    return [k*9*wag,12*k*wag, (1.1+12*k*k)*wag];
  });
  p.morph({eyes_happy:peak,brows_curious:.45*peak,mouth_smile:peak,
           mouth_open_meow:curve(f,[6,0],[12,.86],[17,.23],[24,0])});
}

function tense(p){
  const t=p.phase, alert=curve(p.f,[0,0],[10,.95],[31,.77],[39,.82],[48,1],[60,.87],[72,0]);
  p.rot('Neck',3.8*alert+.6*sin(t*3),0,0);
  p.shift('Neck',0,-.011*alert,.023*alert);
  p.rot('Head',-5.7*alert+.9*sin(t*3),3*alert,1.5*sin(t*2));
  p.scale('Chest',1+.014*sin(t*3),1+.012*sin(t*3),1+.019*sin(t*3));
  for(const [s,d] of sides){
    ear(p,s,6*alert,-6*alert,-11*alert,3*alert,-4*alert+2*sin(t*4)*d);
  }
  wave(p,(i,k)=>{
    const tap=sin(6*t-i*.92)+sin(i*.92), beat=sin(3*t);
    return [4*k*k*tap,2*k*beat,12*(k**4)*tap+2.2*k*beat];
  });
  p.morph({eyes_wide:alert,brows_curious:.32*alert,mouth_open_meow:.32*alert});
}

function undo(p){
  const f=p.f;
  const sink=t=>curve(t,[0,0],[7,-.09],[15,.91],[20,1],[26,.85],[36,0]);
  const away=t=>curve(t,[0,0],[6,.75],[13,1],[24,.88],[34,-.09],[39,0]);
  const b=sink(f),q=away(f);
  p.scale('Root',1+.018*b,1-.055*b,1+.008*b);
  p.rot('Neck',4*b,-4*away(f-3),2*q);
  p.rot('Head',9*sink(f-2),-10*away(f-3),5*q);
  const blink=curve(f,[7,0],[15,.91],[18,.81],[23,.2],[29,0]);
  for(const [s] of sides){
    p.rot('Eye_'+s,1.7*q*(1-blink),-2.9*q*(1-blink),0);
    ear(p,s,-12*b,-7*b,-19*b,-4*sink(f-2),-10*sink(f-2));
  }
  wave(p,(i,k)=>[0,-6*k*sink(f-i),5.7*k*sink(f-i)]);
  p.morph({brows_sad:max(0,b),blink_L:blink,blink_R:blink,mouth_open_meow:curve(f,[9,0],[15,.54],[22,0])});
}

function hint(p){
  const f=p.f;
  const spot=t=>curve(t,[0,0],[7,1],[13,.82],[21,.86],[26,.27],[31,0]);
  const perk=t=>curve(t,[0,0],[8,1],[14,.73],[21,.8],[30,0]);
  const q=spot(f),tilt=curve(f,[0,0],[4,-.08],[11,1],[16,.84],[22,.8],[30,-.04],[33,0]);
  p.rot('Head',-4.8*q,5*q,-11.7*tilt);
  p.rot('Neck',-1.8*q,1.9*q,-2.2*tilt);
  p.shift('Neck',.006*tilt,.013*perk(f),.009*q);
  for(const [s,d] of sides){
    const e=perk(f+d-1);
    ear(p,s,-8*e,5*e,9*e,3.5*perk(f-3),5*perk(f-3));
  }
  p.morph({brows_curious:q,eyes_wide:.62*q,mouth_smile:.74*perk(f),
           mouth_open_meow:curve(f,[3,0],[10,.48],[19,0])});
}

function hold(p){
  const t=p.phase,b=sin(t)+.18*sin(2*t),s=sin(t*2);
  breathe(p,.82*b);
  p.rot('Neck',-.7*b,0,.9*s);
  p.rot('Head',-1+1.8*b,1.6*s,4+2*s);
  grip(p,1,.193+.003*b,.295+.003*b,.116,49+1.2*b);
  wave(p,(i,k)=>{
    const c=sin(2*t-.74*i);
    return [5*k*c,6*k*s,(.59+7*k*k)*c];
  });
  p.morph({eyes_happy:1,mouth_smile:.89+.08*s});
}

function interact(p){
  const f=p.f;
  const cheek=t=>curve(t,[0,0],[7,-.08],[17,1],[25,.88],[33,.95],[42,.4],[51,0]);
  const q=cheek(f),purr=sin(tau*f*6/30)*max(0,q);
  p.rot('Neck',-4*q-.33*purr,-3*q,3*q);
  p.rot('Head',-8*q+.45*purr,-7*q,9*cheek(f-2)+.24*purr);
  p.shift('Neck',-.008*q,.014*q+.0017*purr,.018*q);
  const hello=curve(f,[0,0],[7,.14],[16,1],[34,1],[46,.08],[50,0]);
  const sweep=curve(f,[4,0],[15,.8],[21,-.81],[27,1],[33,-.68],[41,.37],[50,0]);
  arm(p,'L',new V(.128+.111*hello+.019*sweep,.066+.195*hello+.008*sweep,
                   .198+.065*hello-.011*sweep),
      euler(-69*hello,9*hello,14*hello+19*sweep),hello);
  const flick=t=>curve(t,[11,0],[16,-1],[22,.5],[27,0]);
  ear(p,'L',6*flick(f),5*flick(f),5*flick(f),8*flick(f-2),4*flick(f-2));
  p.morph({eyes_happy:curve(f,[8,0],[17,1],[31,.97],[43,.52],[49,0]),mouth_smile:max(0,q),
    mouth_open_meow:curve(f,[9,0],[18,1],[26,.31],[37,0])});
  wave(p,(i,k)=>{
    const wag=curve(f-1.1*i,[0,0],[11,.49],[23,-1],[36,.59],[48,0]);
    return [0,k*9*wag,(.8+11*k*k)*wag];
  });
}


// Fold into the cushion with the cheek resting on a paw. Tail bends from
// the rump around the near shoulder; the tip still moves while asleep.
function sleep(p){
  const t=p.phase,b=sin(t)+.24*sin(2*t);
  const twitch=curve(p.f,[96,0],[99,1],[104,-.51],[112,0]);
  const pelvis=euler(0,43,0);p.quat('Pelvis',pelvis);
  p.shift('Root',-.173,0,-.015);

  // Resting on one flank, head nested in the crook of both forelegs.
  // Author in body space. The exposed transforms remain bone-local.
  const point=(name,from,at,oldQ,q)=>{
    const u=minus(at,from).applyQuaternion(oldQ.clone().invert()).sub(p.offset[name]);
    p.shift(name,...u.toArray());
    p.quat(name,oldQ.clone().invert().multiply(q));
  };
  const sp1=new V(-.173,.146,-.078).add(p.offset.Spine_01.clone().applyQuaternion(pelvis));
  const chest=new V(-.068,.271,.032),neck=new V(-.019,.307,.081),head=new V(.097,.393,.195);
  const qa=euler(9,34,-9),qc=euler(3,21,-10),qd=euler(10,13,-18);
  const qe=euler(8+.74*b,-9,-14+.42*b);
  p.quat('Spine_01',pelvis.clone().invert().multiply(qa));
  const upper=sp1.clone().add(minus(p.rest.Chest,p.rest.Spine_01).applyQuaternion(qa));
  const adj=minus(chest,upper).applyQuaternion(qa.clone().invert());
  p.shift('Chest',...adj.toArray());
  p.quat('Chest',qa.clone().invert().multiply(qc));
  point('Neck',chest,neck,qc,qd);
  point('Head',neck,head,qd,qe);
  p.scale('Root',1+.004*b,1+.021*b,1+.009*b);
  ear(p,'R',-9-6*twitch,3,-13-4*twitch,-6*twitch,-8*twitch);
  p.rot('Ear_L_01',-7,2,-8);
  p.morph({eyes_sleep:1});
  const tucked=(side,wrist,rot)=>{
    const inv=qc.clone().invert();
    arm(p,side,minus(wrist,chest).applyQuaternion(inv).add(p.rest.Chest),inv.multiply(rot),.43);
  };
  tucked('L',new V(.192,.065,.255),euler(-4,24,8));
  tucked('R',new V(-.049,.068,.261),euler(-4,20,-8));
  let parent=pelvis;
  const path=[[-.87,.021,.49],[-.63,.028,.78],[.11,.06,.99],[.69,.025,.73],
              [.93,.03,.37],[.97,.06+.09*sin(2*t)+.097*twitch,.243]];
  for(let i=0;i<path.length;i++){
    const bind=p.offset['Tail_0'+(i+2)]||new V(.076,.145,.009);
    const q=orient(bind,vec(path[i]));
    p.quat('Tail_0'+(i+1),parent.clone().invert().multiply(q));
    parent=q;
  }
}
export function makeClips(joints){
  return [
    bake(joints,'idle_balcony',150,true,idle),
    bake(joints,'idle_look_around',72,false,lookAround),
    bake(joints,'idle_groom_stretch',90,false,groom),
    bake(joints,'look_floor_up',30,true,p=>floorLook(p,1)),
    bake(joints,'look_floor_down',30,true,p=>floorLook(p,-1)),
    bake(joints,'react_order_done',33,false,order),
    bake(joints,'state_tense',72,true,tense),
    bake(joints,'react_undo_fail',42,false,undo),
    bake(joints,'react_hint',33,false,hint),
    bake(joints,'victory_catch_key',66,false,catchKey),
    bake(joints,'victory_hold_loop',108,true,hold),
    bake(joints,'rooftop_sleep',174,true,sleep),
    bake(joints,'rooftop_interact',54,false,interact)
  ];
}
