"""Rooftop Key / Plush. Source cage, skin, UV layout and painted atlases.
Run with Python 3.12, Pillow, NumPy. Right handed, Y up, nose on +Z.
Each patch has its own UV border. Boundary copies share smooth normals and weights.
"""
from pathlib import Path
import json,sys,math,os
from math import sin,cos,pi,exp,sqrt,atan2
import numpy as np
from PIL import Image
base=Path(__file__).resolve().parent
dest=base.parent/'scene/plush'
dest.mkdir(parents=True,exist_ok=True)
src=Path(os.environ.get('PLUSH_SRC',str(base.parent.parent/'out')))
src.mkdir(parents=True,exist_ok=True)
variant='older' in sys.argv
joints=json.loads((base/'rig.json').read_text())['joints']
idx={b['name']:i for i,b in enumerate(joints)}
names='blink_L blink_R eyes_happy eyes_sleep eyes_wide brows_curious brows_sad mouth_smile mouth_open_meow'.split()
A=np.array
def sm(t):
 t=min(1,max(0,t));return t*t*(3-2*t)
def V(x,y,z):return np.array([x,y,z],dtype=float)
def box(a,b,c,d):return [a,b,c-a,d-b]
def gauss(x,y=0):return exp(-x*x-y*y)
def side(d):return 'L' if d>0 else 'R'
def mix(a,b,f):return a*(1-f)+b*f
def chain(x,points):
 for (a,c),(b,d) in zip(points,points[1:]):
  if x<=b:
   v=sm((x-a)/(b-a))
   return {c:1-v,d:v}
 return {points[-1][1]:1}
regions={}
def region(name,x0,y0,x1,y1):regions[name]=box(x0,y0,x1,y1);return name
class Model:
 def __init__(self,name,mat):
  self.name=name;self.mat=mat;self.p=[];self.w=[];self.uv=[];self.faces=[];self.m=[];self.area=[]
 def point(self,p,skin,part,u,v,morph=None):
  # UV origin is at top left. Coordinates use the inset edge of each island.
  x,y,w,h=regions[part]
  n=len(self.p);self.p.append(A(p,dtype=float));self.w.append({skin:1} if isinstance(skin,str) else skin)
  self.uv.append(((x+w*u)/1024,(y+h*(1-v))/1024));self.m.append(morph or {});self.area.append(part)
  return n
 def seam(self,i,part,u,v):return self.point(self.p[i],self.w[i],part,u,v,self.m[i])
 def connect(self,r0,r1,reverse=False,omit=None):
  assert len(r0)==len(r1)
  for i in range(len(r0)-1):
   if omit and omit(i):continue
   q=[r0[i],r0[i+1],r1[i+1],r1[i]]
   self.faces.append(q[::-1] if reverse else q)
 def pole(self,r,pt,rev=False):
  for i in range(len(r)-1):
   q=[r[i],r[i+1],pt];self.faces.append(q[::-1] if rev else q)
 def finish(self):
  p=A(self.p);uv=A(self.uv)
  f=A([t for face in self.faces for t in ([face] if len(face)==3 else [face[:3],[face[0],face[2],face[3]]])])
  n=np.zeros_like(p);a,b,c=p[f.T];fn=np.cross(b-a,c-a);length=np.linalg.norm(fn,axis=1)
  if length.min()<1e-10:raise ValueError((self.name,'zero',self.area[f[length.argmin()][0]],f[length.argmin()]))
  # Angle-weighted normals across UV seams
  fn/=length[:,None]
  for i in range(3):
   v1=p[f[:,(i+1)%3]]-p[f[:,i]];v2=p[f[:,(i+2)%3]]-p[f[:,i]]
   w=np.arctan2(length,(v1*v2).sum(1))
   np.add.at(n,f[:,i],fn*w[:,None])
  _,inv=np.unique(p.round(7),axis=0,return_inverse=True);inv=inv.ravel()
  sums=np.zeros_like(n);np.add.at(sums,inv,n);n=sums[inv];nl=np.linalg.norm(n,axis=1)
  assert nl.min()>0,(self.area[nl.argmin()],p[nl.argmin()])
  n/=nl[:,None]
  a,b,c=uv[f.T];det=(b-a)[:,0]*(c-a)[:,1]-(b-a)[:,1]*(c-a)[:,0]
  assert np.min(np.abs(det))>1e-11,(self.area[f[abs(det).argmin(),0]],f[abs(det).argmin()])
  def flat(v):return A(v).round(7).ravel().tolist()
  data={'name':self.name,'material':self.mat,'pos':flat(p),'norm':flat(n),'uv':flat(uv),'faces':self.faces}
  print(self.name,'tris',len(f),'verts',len(p),'welded',len(np.unique(inv)),'limits',p.min(0).round(4),p.max(0).round(4))
  if self is not hat:
   ji=[];jw=[]
   for weights in self.w:
    items=sorted([(idx[k],v) for k,v in weights.items() if v>1e-8],key=lambda x:-x[1],reverse=False)
    assert 0<len(items)<=4
    total=sum(v for _,v in items);items+= [(0,0)]*(4-len(items))
    ji.extend(i for i,w in items);jw.extend(w/total for i,w in items)
   data.update(joints=ji,weights=flat(jw),morph={k:flat([d.get(k,(0,0,0)) for d in self.m]) for k in names if any(k in d for d in self.m)})
  return data
body=Model('Plush_Mesh','Mat_Plush_Body')
eyes=Model('Plush_Eyes','Mat_Plush_Eyes')
hat=Model('Plush_Cap','Mat_Star_Cap')
# Whole animal from haunches to crown. The head, neck and chest are a single
# patch. Front/back limbs, ears and tail grow out of holes in these loops.
profile=A([
 [.012,.124,.118,-.052],[.042,.193,.168,-.056],[.081,.227,.193,-.056],
 [.127,.239,.206,-.052],[.173,.238,.211,-.046],[.216,.221,.209,-.035],
 [.255,.207,.201,-.021],[.298,.196,.187,-.010],[.33,.18,.160,.010],
 [.352,.153,.142,.014],[.366,.154,.146,.017],[.379,.181,.168,.019],
 [.396,.217,.188,.021],[.424,.262,.210,.023],[.457,.301,.229,.024],
 [.493,.333,.243,.025],[.535,.357,.252,.023],[.574,.364,.261,.019],
 [.609,.359,.268,.013],[.646,.35,.272,.008],[.686,.342,.269,.004],
 [.727,.33,.259,.001],[.763,.315,.242,.001],[.797,.294,.223,.002],
 [.831,.261,.201,.004],[.861,.222,.171,.007],[.887,.176,.133,.011],
 [.905,.117,.089,.015],[.915,.06,.049,.015]])
if variant:
 profile[11:,1]*=.93;profile[11:,0]+=(.92-profile[11:,0])*.10
def skull(x,y):
 X=abs(x)
 pad=gauss((X-.061)/.064,(y-.531)/.052)
 return .030*pad+.016*gauss(x/.072,(y-.573)/.091)+.009*gauss(x/.112,(y-.464)/.058)-.009*gauss((X-.143)/.10,(y-.647)/.078)+.006*gauss((X-.245)/.081,(y-.548)/.060)
def face(x,y):
 w,h,c=[np.interp(y,profile[:,0],a) for a in profile[:,1:].T]
 return c+h*sqrt(max(.002,1-(x/w)**2))+skull(x,y)
N=32
def at(a,y,w,h,c):
 x=w*sin(a);z=c+h*cos(a)
 if y>.36:z+=skull(x,y)*sm(cos(a)*3)
 return V(x,y,z)
def trunk(y):
 return chain(y,[(.131,'Pelvis'),(.21,'Spine_01'),(.265,'Spine_02'),(.32,'Chest'),(.365,'Neck'),(.408,'Head')])
# ring index 16 is centre front
region('coat',8,8,568,409)
patches={}
for d in [1,-1]:
 def hole(tag,i0,i1,j0,j1):patches[tag+side(d)]=(16+i0 if d==1 else 16-i1,16+i1 if d==1 else 16-i0,j0,j1)
 hole('sleeve',1,6,4,8);hole('back',7,12,1,5);hole('ear',4,12,22,25)
# Tail is centred on the UV seam at the back.
patches['tail']=(-2,2,2,4)
def omit(i,j):
 return any(j0<=j<j1 and (i0<=i<i1 or i0<=i-N<i1) for i0,i1,j0,j1 in patches.values())
shell=[]
for j,(y,w,h,c) in enumerate(profile):
 r=[]
 for i in range(N+1):
  if any(j0<j<j1 and (i0<i<i1 or i0<i-N<i1) for i0,i1,j0,j1 in patches.values()):
   r.append(-1);continue
  a=2*pi*(i/N-.5)
  p=at(a,y,w,h,c)
  r.append(body.point(p,trunk(y),'coat',i/N,.022+.953*(y/.918)))
 if j:body.connect(shell[-1],r,omit=lambda i:omit(i,j-1))
 shell.append(r)
body.pole(shell[0],body.point(V(0,.008,-.052),'Pelvis','coat',.5,0),True)
body.pole(shell[-1],body.point(V(0,.918,.015),'Head','coat',.5,1))
def rim(name):
 x,X,y,Y=patches[name];out=[]
 for i in range(x,X):out.append(shell[y][i%N])
 for j in range(y,Y):out.append(shell[j][X%N])
 for i in range(X,x,-1):out.append(shell[Y][i%N])
 for j in range(Y,y,-1):out.append(shell[j][x%N])
 assert -1 not in out;return out
def grow(name,patches,weight,cap,phase=0):
 # Match the first muscle band to the corresponding opening in the torso.
 rim0=rim(name);n=len(rim0)
 line=A([patches[0](2*pi*i/n+phase) for i in range(n)])
 ring=A([body.p[i] for i in rim0]);k=min(range(n),key=lambda k:((np.roll(ring,-k,axis=0)-line)**2).sum())
 rim0=rim0[k:]+rim0[:k];first=rim0+[rim0[0]]
 r=[body.seam(v,name,i/n,0) for i,v in enumerate(first)]
 for j,section in enumerate(patches):
  nr=[]
  for i in range(n+1):
   a=2*pi*i/n+phase;pt=section(a);w=weight(j,a,pt)
   nr.append(body.point(pt,w,name,i/n,(j+1)/(len(patches)+1)))
  body.connect(r,nr);r=nr
 body.pole(r,body.point(cap,weight(len(patches),0,cap),name,.5,1))
# Descending limbs. Ankle and toe contours share successive support loops.
for d in [1,-1]:
 s=side(d);dx=0 if d==1 else 195
 for hind in (False,True):
  name=('back' if hind else 'sleeve')+s
  xoff=dx+390*hind
  region(name,8+xoff,426,188+xoff,597)
  sections=[] # (x,y,z,radius,depth,splay)
  if hind:
   params=[(.205,.205,-.066,.066,.095,.047),(.231,.188,-.055,.079,.113,.037),
   (.241,.160,-.044,.083,.117,.023),(.245,.132,-.028,.084,.117,.015),
   (.243,.106,-.008,.080,.105,.008),(.241,.084,.026,.074,.096,0),(.239,.068,.058,.071,.094,0),
   (.24,.053,.078,.074,.096,0),(.24,.036,.087,.073,.09,0),(.24,.020,.087,.066,.083,0),
   (.24,.009,.086,.049,.061,0),(.24,.004,.083,.026,.036,0)]
   parts=[(0,'Hip_'+s),(2.5,'Knee_'+s),(6,'Foot_'+s)]
  else:
   params=[(.137,.283,.106,.084,.068,.039),(.151,.263,.124,.088,.076,.029),
    (.161,.233,.136,.087,.079,.018),(.161,.204,.144,.080,.078,.008),
    (.156,.173,.154,.075,.074,0),(.148,.145,.164,.074,.073,0),
    (.139,.116,.177,.078,.080,0),(.13,.096,.196,.088,.09,0),
    (.128,.076,.209,.096,.101,0),(.127,.054,.215,.099,.105,0),
    (.126,.033,.216,.094,.100,0),(.126,.016,.216,.079,.084,0),
    (.126,.006,.215,.058,.065,0),(.126,.002,.215,.033,.035,0)]
   parts=[(-2,'Chest'),(1.4,'Shoulder_'+s),(4,'Elbow_'+s),(8,'Wrist_'+s)]
  def limb(a,params,foot):
   x,y,z,rx,rz,b=params
   q=-cos(a);r=sin(a)
   split=(gauss((r-.361)/.134)+gauss((r+.361)/.134))*max(q,0)**2*foot
   return V(x*d+rx*r,y+b*(.27*r*d+q)-.0009*split,z+rz*q-.017*split)
  for i,params0 in enumerate(params):sections.append(lambda a,p=params0,v=sm((i-(5 if hind else 6))/3):limb(a,p,v))
  grow(name,sections,lambda j,a,p:chain(j,parts),V(params[-1][0]*d,0,params[-1][2]))
 # Ears with a sculpted canal, wide rolled pinna and a round tip.
 name='ear'+s;region(name,584+(216 if d<0 else 0),209,786+(216 if d<0 else 0),392)
 sections=[]
 for k,(x,y,w,h,c,scoop) in enumerate([
  (.231,.820,.107,.138,-.006,.034),(.236,.844,.123,.122,-.005,.049),
  (.244,.874,.115,.112,.009,.068),(.256,.908,.10,.094,.016,.060),
  (.271,.94,.079,.076,.019,.044),(.287,.967,.057,.056,.013,.026),
  (.294,.986,.039,.038,.016,.011),(.296,.996,.019,.019,.017,.001)]):
  sections.append(lambda a,x=x,y=y,w=w,h=h,c=c,q=scoop:
   V(x*d-w*sin(a),y-.014*w/.1*sin(a)*d,c-h*cos(a)-q*max(0,-cos(a))**6))
 grow(name,sections,lambda j,a,p:chain(j,[(-1.6,'Head'),(1.25,'Ear_'+s+'_01'),(5.5,'Ear_'+s+'_02')]),V(.296*d,1,.017))
# Swept, gently tapering tail with 12 sides.
region('tail',793,410,1016,677)
tp=A([[0,.108,-.226],[-.044,.110,-.282],[-.103,.110,-.292],[-.161,.111,-.281],[-.222,.114,-.254],[-.275,.122,-.211],[-.332,.142,-.165],[-.384,.172,-.138],[-.422,.213,-.119],[-.451,.265,-.108],[-.47,.321,-.098],[-.477,.38,-.093],[-.474,.435,-.09],[-.465,.486,-.083],[-.451,.533,-.08],[-.431,.575,-.076],[-.414,.599,-.075],[-.401,.616,-.074],[-.391,.627,-.073],[-.382,.632,-.073]])
radius=[.062,.058,.06,.064,.065,.066,.068,.070,.072,.073,.073,.072,.070,.068,.065,.06,.053,.042,.026]
def unit(v):return v/np.linalg.norm(v)
sections=[];up=V(0,1,0)
for i in range(1,len(tp)-1):
 t=unit(tp[i+1]-tp[i-1]);cross=unit(np.cross(t,up));up=np.cross(cross,t)
 sections.append(lambda a,c=tp[i],u=up,r=cross,k=radius[i]:c+k*(cos(a)*u+sin(a)*r))
grow('tail',sections,lambda j,a,p:chain(j,[(-1,'Pelvis'),(.1,'Tail_01'),(2.4,'Tail_02'),(5,'Tail_03'),(7,'Tail_04'),(9.6,'Tail_05'),(12,'Tail_06')]),tp[-1])


# Relax only the transition loops at the insets. Match UV boundary twins
# during diffusion, keeping the eyelids, mask, toe pads and floor anchored.
def polish(body):
 for i,part in enumerate(body.area):
  if part.startswith('back') and body.uv[i][1]*1024<sum(regions[part][1::2])-.001:
   x,y,z=body.p[i];dy=max(0,min(1,(.14-y)/.065));dy=dy*dy*(3-2*dy)
   body.p[i]=np.array([x+np.sign(x)*.006*dy,y,z-.019*dy])
 P=np.array(body.p)
 U,inv=np.unique(P.round(7),axis=0,return_inverse=True);inv=inv.ravel()
 edges=np.array([(f[k],f[k-1]) for f in body.faces for k in range(len(f))]);edges=inv[edges]
 A,B=np.unique(np.r_[edges,edges[:,::-1]],axis=0).T
 cnt=np.bincount(A)
 def fall(x,a,b):return min(1,max(0,(b-x)/(b-a)))
 def strength(part,p,uv):
  x,y,z=p; x=abs(x)
  _,offset,_,h=regions[part]
  v=(offset+h-uv[1]*1024)/h
  if part=='coat':
   return max(fall(y,.23,.37)*fall(y,.069,.004),fall(x,.175,.06)*fall(y,.785,.73)*fall(y,.862,.913))
  if part.startswith('ear'):return .83*fall(v,.10,.46)
  if part.startswith('sleeve'):return max(.92*fall(v,.195,.41),.19*fall(v,.50,.71))
  if part.startswith('back'):return max(1.*fall(v,.235,.47),.28*fall(v,.43,.79))
  if part=='tail':return max(.69*fall(v,.09,.26),.24*fall(v,.25,.405))
 strengthMap=np.zeros(len(U))
 np.maximum.at(strengthMap,inv,[strength(*a) for a in zip(body.area,P,body.uv)])
 for _ in range(13):
  U+=.88*strengthMap[:,None]*(np.column_stack([np.bincount(A,weights=U[B,i]) for i in range(3)])/cnt[:,None]-U)
 body.p=list(U[inv])

polish(body)
for i,part in enumerate(body.area):
 x,y,z=body.p[i];s=part[-1]
 if part.startswith('ear'):
  body.w[i]=chain(y,[(.806+.042*sm((.27-abs(x))/.10),'Head'),(.945,'Ear_'+s+'_01'),(.996,'Ear_'+s+'_02')])
  if body.uv[i][1]*1024>391:body.w[i]={'Head':1}
 if part=='tail' and y>.244:
  body.p[i][2]-=.082*sm((y-.244)/.30)
 if part.startswith('sleeve'):
  v=(597-body.uv[i][1]*1024)/171
  if v>.005:
   j=15*v-1
   body.w[i]=chain(j,[(-1.35,'Chest'),(1.2,'Shoulder_'+s),(5.9,'Elbow_'+s),(9.2,'Wrist_'+s)])
# Eyelid rings: a corneal surface narrows into a curved, dark lash line.
def disk(model,part,n,radii,fn):
 center=fn(0,0)
 hub=model.point(*center[:2],part,.5,.5,center[2])
 last=None
 for r in radii:
  row=[]
  for i in range(n):
   t=i*2*pi/n;u=cos(t)*r;v=sin(t)*r
   point,w,m=fn(u,v)
   row.append(model.point(point,w,part,.5+.5*u,.5+.5*v,m))
  row.append(row[0])
  if last:model.connect(last,row,True)
  else:model.pole(row,hub)
  last=row
for d in [1,-1]:
 s=side(d);dx=216 if d<0 else 0
 tag=region('eye'+s,586+dx,8,776+dx,197)
 def iris(u,v):
  r=sqrt(u*u+v*v)
  xmid=d*(.142 if not variant else .137)
  xx=xmid+u*(.105 if not variant else .095)
  cy=.643 if not variant else .66
  y=cy+v*.100+(.010*u*u-.008)*sm(-v*3)+.001*u*d
  z=face(xx,y)+.005+.042*(1-r*r)
  p=V(xx,y,z);w=.91*(1-sm((r-.43)/.56));moves={}
  for k,bend in [('blink_'+s,-.002),('eyes_happy',.028),('eyes_sleep',-.020)]:
   ym=cy+bend*(1-1.42*u*u)-.006+.0055*v
   # Cornea tucks behind the upper edge as the lids meet.
   moves[k]=V(xx,ym,face(xx,ym)+.005+.0045*r**8)-p
  xn=xmid+(xx-xmid)*1.032;yn=cy+(y-cy)*1.079
  moves['eyes_wide']=V(xn,yn,face(xn,yn)+.005+.047*(1-r*r))-p
  return p,{'Head':1-w,'Eye_'+s:w},moves
 disk(eyes,tag,28,[.27,.51,.688,.817,.911,.968,1],iris)
 # Tapered curved brows with expressive inner corners.
 tag=region('brow'+s,282+dx,617,435+dx,665)
 prev=None
 for j in range(4):
  row=[]
  for i in range(13):
   u=i/12;v=j/3;t=2*v-1
   x=d*(.076+.129*u)
   y=.757+.025*sin(pi*(u+.064))+.011*t*(.07+.93*sin(pi*u)**.46)*(1.3-.65*u)
   p=V(x,y,face(x,y)+.005+.004*(1-t*t))
   m={}
   for k,h in [('brows_curious',.012+(.014 if d<0 else .003)*(1-u)),('brows_sad',.028-.046*u-.007*sin(pi*u))]:
    m[k]=V(x,y+h,face(x,y+h)+.005+.004*(1-t*t))-p
   row.append(body.point(p,'Head',tag,u,v,m))
  if prev:body.connect(prev,row,d<0)
  prev=row
 # Curved, tapered cream whiskers, in three slightly different planes.
 for i in range(3):
  r=[]
  tag=region('whisk'+s+str(i),11+75*i,704+(d<0)*24,72+75*i,712+(d<0)*24)
  for sign in [-1,1]:
   row=[]
   for j in range(8):
    u=j/7
    x=.086+(.313-.024*i)*u
    y=.532-.009*i+u*(.041-.040*i)-u*u*(.042+.015*i)
    z=.303-.176*u+.019*sin(pi*u)
    row.append(body.point(V(x*d,y+sign*(.00195-.00165*u),z),'Head',tag,u,(sign+1)/2))
   if r:body.connect(r,row,d<0)
   r=row
region('nose',9,616,93,685)
def nose(u,v):
 x=u*(.039+.015*v);y=.56+.021*v+.006*u*u
 return V(x,y,.314+.019*(1-u*u-v*v)),'Head',{}
disk(body,'nose',18,[.4,.74,.92,1],nose)
region('mouth',109,614,261,688)
def mouth(u,v):
 def lip(w,depth,corner):
  x=w*u;y=.504+v*depth+corner*u*u-.006*(1-u*u)-.010*max(0,v)*(1-abs(u))**4
  return V(x,y,face(x,y)+.006+.002*(1-u*u-v*v))
 p=lip(.066,.019,.012)
 sleep=V(u*.058,.504+.010*u*u+.0031*v,0.)
 # A relaxed closed mouth joins the sleeping eyelids.
 sleep[2]=face(*sleep[:2])+.007
 return p,'Head',{'mouth_smile':lip(.074,.025,.019)-p,'mouth_open_meow':lip(.066,.040,.011)-p,'eyes_sleep':sleep-p}
disk(body,'mouth',20,[.5,.84,1],mouth)
# Ring ribbons and the brass bell. Tapered forelock follows a bent spine.
def surface(model,part,n,steps,fn,bone='Head',rev=False):
 prev=[]
 for j in range(steps+1):
  r=[]
  for i in range(n+1):
   u=i/n;v=j/steps
   p=fn((u-.5)*2*pi,v)
   r.append(model.point(p,bone,part,u,v))
  if prev:model.connect(prev,r,rev)
  prev=r
for i,(d,h) in enumerate([(-1,.935),(1,.932),(0,.961)]):
 name=region('wisp'+str(i),272+73*i,681,328+73*i,749)
 def wisp(a,v):
  r=(.027 if d else .031)*(1-v**1.45)+.001
  x=d*(.061+.042*v*v)+.009*sin(3*v)+r*sin(a)
  z=.084-.024*v+r*cos(a)
  y0=.92125-1.39*x*x-(1.70 if variant else 1.93)*(z-.015)**2
  return V(x,y0+(h-y0)*v+.004*v*sin(pi*v),z)
 surface(body,name,9,6,wisp)
for d in [-1,1]:
 name=region('bow'+side(d),9+136*(d<0),760,128+136*(d<0),865)
 def bow(a,v):
  x=.030+.121*v
  radius=(.017+.050*v)*(.98-.91*sm((v-.78)/.22))
  y=radius*sin(a)
  x+=.003*(1-v)**5
  return V(d*x,.317+.006*v+y,.227-.012*v*v+.031*cos(a)*radius/.05-.020*gauss(y/.012,(v-.33)/.42)*sm(4*cos(a)))
 surface(body,name,12,8,bow,'Chest',d>0)
def bulb(model,part,n,m,loc,sc,bone):
 def profile(a,v):
  b=(v-.5)*3.058
  return A(loc)+V(sc[0]*sin(a)*cos(b),sc[1]*sin(b),sc[2]*cos(a)*cos(b))
 surface(model,part,n,m,profile,bone)
bulb(body,region('knot',282,767,367,847),10,6,(0,.318,.225),(.033,.036,.036),'Chest')
def bell(a,v):
 b=(v-.5)*3.066
 r=.046*cos(b)+.0045*gauss((v-.54)/.033)
 return V(r*sin(a),.235+.046*sin(b)+.001*max(sin(b),0)**6,.224+r*cos(a))
surface(body,region('bell',386,760,551,867),16,12,bell,'Chest')
# Velvet collar fitted behind the butterfly knot
def collar(a,v):
 h=.006*sin(pi*v)
 return V((.206-.021*v+h)*sin(a),.315+.038*v+.007*sin(a)**2,(.179-.017*v+h)*cos(a)+.002+.007*v)
surface(body,region('collar',576,774,995,834),32,5,collar,'Chest')
# The back of the ribbon follows the nape when the kitten settles on the cushion.
for i,part in enumerate(body.area):
 if part=='collar':
  x,y,z=body.p[i]
  w=sm((.170-z)/.29)*(.36+.52*sm((y-.315)/.045))
  body.w[i]={'Neck':w,'Chest':1-w}
# Soft deep teal night-cap, knitted rib, yellow embroidered stars, cream pom.
def slope(a,v):
 r=.141*(1-v**1.9)**1.17+.002
 return V(.044*v*v+r*sin(a),-.023+.155*v-.018*v**3,.006-.032*v+r*cos(a))
surface(hat,region('cap',9,884,451,1015),24,11,slope)
def cuff(a,v):
 r=.146+.009*sin(pi*v)+.0018*cos(16*a)
 return V(r*sin(a),-.027+.044*v,.006+r*cos(a))
surface(hat,region('cuff',470,889,815,961),32,5,cuff)
bulb(hat,region('pompom',835,892,1013,1014),16,10,(.044,.150,-.026),(.035,.036,.035),None)

geo=dict(shapes=names,meshes=[body.finish(),eyes.finish()],accessory=hat.finish())
(base/'geometry.json').write_text(json.dumps(geo,separators=(',',':')))
if 'mesh' in sys.argv:sys.exit(0)


# Analytical hand-painted albedo, curvature, contact shadows and flow-guided pile.
# Generate 2K working maps first, downsample once to WebP. No external bitmaps.
def color(rgb):return np.array([(rgb>>16)&255,(rgb>>8)&255,rgb&255],np.float32)
def clamp(t):return np.clip(t,0,1)
def ease(t):
 t=clamp(t);return t*t*(3-2*t)
def G(x,y=0):return np.exp(-x*x-y*y)
def lerp(a,b,t):
 if type(a)==int:a=color(a)
 if type(b)==int:b=color(b)
 m=clamp(np.asarray(t))[...,None]
 return a+(b-a)*m
def darken(c,f):return c*np.asarray(f)[...,None]
atlas=np.zeros((3,2048,2048,3),np.uint8)
atlas[0]=color(0xdf731f);atlas[1]=[128,128,255];atlas[2]=[255,218,0]
rng=np.random.default_rng(943)
for name,(xx,yy,ww,hh) in regions.items():
 y0=max(0,yy*2-11);y1=min(2048,(yy+hh)*2+11)
 x0=max(0,xx*2-11);x1=min(2048,(xx+ww)*2+11)
 v,u=np.mgrid[y0:y1,x0:x1].astype('f')
 u=clamp((u+.5-xx*2)/(ww*2));v=1-clamp((v+.5-yy*2)/(hh*2))
 a=(u-.5)*(2*pi);q=np.cos(a);s=np.sin(a)
 ao=.97;rough=.86;metal=0;fur=1
 noise=rng.standard_normal(v.shape,dtype='f')
 weave=0
 if name=='coat':
  y=(v-.022)/.953*.918
  w=np.interp(y,profile[:,0],profile[:,1]);x=w*s;X=abs(x)
  # direction changes from parted fringe to cheek whiskers
  lateral=ease((X-.090)/.126)*ease((.79-y)/.14)
  strand=np.sin(87*x-4*np.sin(11*y)+2*np.sin(31*x))+np.sin(156*y+5*np.cos(33*x))
  flicker=.002*strand+.0016*noise
  t=ease((q+.28)/1.23)
  light=.13+.58*t+.26*G((y-.628)/.213)
  c=lerp(0xc64e0e,0xff9932,light)
  c=lerp(c,0xffbe5e,.83*G((X-.146)/.125,(y-.681)/.143)*ease(q*5))
  c=lerp(c,0x9d2f0c,.5*(1-t)*ease((np.cos(y*61+3*s+2*X)-.21)*2.1))
  # Curving cinnamon tiger stripes with fine, broken ends.
  h=clamp((y-.738)/.167)
  for center,radius,lo in [(0,.022,.732),(.047+.05*h,.022,.777),(.113+.042*h,.018,.80)]:
   taper=ease((y-lo+.006)/.106)
   ink=G((X+flicker-center)/(.001+radius*taper))
   c=lerp(c,0x8f290b,ink*taper*1.17)
  for k,ang,wide in [(.59,.34,.026),(.533,.22,.020),(.475,.04,.018)]:
   dy=y-k-ang*(X-.304)+flicker
   strip=G(dy/wide)*ease((X-.203)/.101)
   c=lerp(c,0x9a2b0b,strip*.88)
  c=lerp(c,0xff6244,.85*G((X-.232)/.068,(y-.539)/.029)*t)
  for off in [-1,0,1]:
   c=lerp(c,0xffbe85,.87*G((X-.227-off*.017-(y-.539)*.46)/.0037,(y-.539)/.010)*t)
  # Face blaze, warm muzzle lobes and chest bib
  cusp=.534+.034*G((X-.052)/.075)-.078*ease((X-.086)/.209)
  mask=ease((cusp-y+.009+flicker)*49)*ease((q+.23)*1.6)
  mask*=ease((y-.34)*22)
  bib=ease((.159-.042*ease((y-.13)/.24)+flicker-X)*30)*ease((q-.24)*1.72)*ease((.435-y)*20)
  c=lerp(c,0xffebca,np.maximum(mask,bib))
  c=lerp(c,0xffddb0,.8*G(x/.036,(y-.578)/.057)*t)
  c=lerp(c,0xfff7e1,.98*G((X-.05)/.072,(y-.532)/.057)*t)
  c=lerp(c,0xa8572c,.79*G((y-.53)/.018,x/.0048)*t)
  c=lerp(c,0xd08a56,.33*G((np.hypot((X-.045)*.64,y-.556)-.036)/.006)*G((y-.514)/.013)*t)
  for cx,cy in ((.065,.54),(.083,.531),(.068,.521)):
   c=lerp(c,0xa65126,.64*G((X-cx)/.0035,(y-cy)/.0033)*t)
  # Soft contact and curvature under eyelids, lips, bow and chin.
  rim=((X-.142)/.11)**2+((y-.644)/.108)**2
  shade=.08*G(rim/.86)*ease(q*3)
  shade+=.25*G((X-.267)/.075,(y-.805)/.07)
  shade+=.32*G((y-.363)/.031)+.28*G((y-.309)/.065)*G(x/.163)*t
  shade+=.46*G(x/.083,(y-.501)/.022)*t+.30*G(x/.04,(y-.555)/.018)*t
  shade+=.38*G((X-.095)/.048,(y-.12)/.129)*t+.21*G((y-.039)/.05)
  ao=clamp(1-.77*shade)
  c=darken(c,1-.61*shade)
 elif name.startswith('ear'):
  # The inner pinna has a darker bowl surrounded by a satin rim.
  val=q
  m=ease((val-.439)*5.7)*ease((.85-v+.009*noise)*13)*ease((v-.12)*7)
  c=lerp(0xeb7217,0xffb044,.12+.65*v+.26*val)
  c=lerp(c,lerp(0x9b2c17,0xff9c8a,.05+.81*v+.31*(1-val)),m)
  c=lerp(c,0xffdc92,.55*G((val-.37)/.126)*ease(v*5))
  tufts=ease((.55-v+.052*np.sin(s*36)+.039*np.sin(v*51+70*s))/.14)*G((abs(s)-.64)/.33)*m
  c=lerp(c,0xffddaa,.97*tufts);ao=.91+.08*v
 elif name.startswith(('sleeve','back')):
  rear=name.startswith('back')
  band=np.cos(34*v+1.26*s+3.7*q+.13*noise)
  c=lerp(0xcb460b,0xff9b32,.54-.34*q+.20*v)
  c=lerp(c,0xa1340b,.83*ease((band-.04)*1.33)*ease(v*3))
  c=lerp(c,0xffebc8,ease((v-(.509 if rear else .48)+.019*s+.008*noise)*16))
  ao=.74+.25*ease(v*2.4);ao*=1-.22*ease((v-.79)*8)
  c=darken(c,(.73+.27*ease(v*3))*(1-.19*ease((v-.82)*9)))
  t=(abs(s)-.365)/.056
  c=lerp(c,0xa85824,.55*ease(q)*G(t,(v-.728)/.106))
  # Teddy toe beans painted on the lower pad of each foot.
  pads=G((u-.5)/.126,(v-.944)/.052)
  for uc in [-.19,0,.19]:pads+=G((u-.5-uc)/.064,(v-.887)/.029)
  pads=ease((pads-.34)*5)
  c=lerp(c,0xf2837a,pads);rough=.86-.26*pads
 elif name=='tail':
  bands=np.cos(v*30+1.6*s+.5*q+.086*noise)
  c=lerp(0xcf4804,0xff9b31,.46+.41*v)
  c=lerp(c,0x972e06,.76*ease((bands-.12)*1.6))
  c=lerp(c,0xffedcf,ease((v-.712+.019*s+.007*noise)*22));ao=.72+.27*ease(v*3)
 elif name.startswith('eye'):
  fur=0;rough=.115
  x=2*u-1;y=2*v-1;r=np.hypot(x,y)
  d=1 if name.endswith('L') else -1
  # Small luminous iris striations, limbal ring, violet skylight and two
  # asymmetric corneal reflections. Whites remain visible in the idle gaze.
  X=x+d*.149;Y=y+.083
  R=np.hypot(X,Y);phi=np.arctan2(Y,X)
  c=lerp(0xfff8e9,0x998071,ease((r-.57)/.54))
  groov=.11*np.sin(51*phi+4*R)+.094*np.sin(91*phi-7*R)+.057*noise
  gold=ease((.55-Y)*.79)
  iris=lerp(0x301418,0xff9f22,(gold+.14*G((R-.746)/.09)+groov)*.92)
  iris=lerp(iris,0x3e170f,ease((R-.763)*11))
  c=lerp(c,iris,ease((.843-R)*92))
  pupil=lerp(0x10090a,0x4b2611,ease((-Y-.172)*1.85))
  c=lerp(c,pupil,ease((.605-R)*103))
  c=lerp(c,0x141127,ease((y-.44)/.52)*.65)
  c=lerp(c,0x695a93,.46*ease((.544-np.hypot((x-.19)*.69,(y-.54)*1.3))*6))
  c=lerp(c,0x9490ba,.49*G((x+.49)/.21,(y-.426)/.35))
  c=lerp(c,0x2e1110,ease((r-.929+.047*y)*25))
  c=lerp(c,0xffefc5,.27*G((x+.317)/.237,(y-.440)/.225))
  for px,py,r0,intensity in [(-.308,.437,.149,1),(-.516,.207,.034,.82),(.409,-.425,.065,.55)]:
   c=lerp(c,0xfff7e4,intensity*ease((r0-np.hypot(x-px,y-py))*65+.56))
  px=abs(x-.37);py=abs(y-.286)
  c=lerp(c,0xfffaff,.94*ease((.073-px-15*px*py-.65*py)*131))
  ao=1.
 elif name=='nose':
  fur=0;rough=.59;x=2*u-1;y=2*v-1
  c=lerp(0x962d2e,0xff897f,ease((y+.94)*.59))
  c=lerp(c,0x721a11,G((abs(x)-.593)/.172,(y+.37)/.244))
  c=lerp(c,0xffd1b4,.93*G((x+.264)/.263,(y-.48)/.103))
 elif name=='mouth':
  fur=0;rough=.61;x=2*u-1;y=2*v-1
  c=lerp(0x360e14,0xf1857a,ease((-y-.113-.88*x*x)*11))
  c=lerp(c,0xffefd9,ease((.87-y)*12)*ease((y-.342)*13)*ease((.116-abs(abs(x)-.58)-.140*clamp(.933-y))*68))
  c=lerp(c,0x531d16,ease((x*x+y*y-.766)*7))
 elif name.startswith('brow'):c=lerp(0x74220d,0xab491b,v)
 elif name.startswith('whisk'):c=lerp(0xffda9b,0xfff9e6,u*.4+.52)
 elif name.startswith('wisp'):c=lerp(0xa6370c,0xffb347,.23+.23*q+.53*v+.11*np.sin(7*a))
 elif name=='collar':
  c=lerp(0x003b45,0x008887,.55+.30*np.cos(v*5)+.14*q)
  fur=.34;rough=.64
 elif name.startswith('bow') or name=='knot':
  c=lerp(0x00333d,0x0fc3b2,.28+.53*(1-G(s/.36,(v-.34)/.32))+.14*s)
  rough=.54;fur=.16;weave=.13
 elif name=='bell':
  c=lerp(0x9d4811,0xffcd44,.47+.46*ease(v*1.6))
  m=np.maximum(.12-np.hypot(a*.59,v-.416),np.minimum(.036-abs(a*.59),.411-v))
  c=lerp(c,0x2b1410,ease(m*78))
  fur=0;rough=.247;metal=.78*ease(-m*55)
 elif name=='cap':
  c=lerp(0x0a2850,0x156f85,v+.13*q)
  for k in range(13):
   dx=(u-.048-.075*k)*13;dy=(v-.34-.16*(k%2))*4
   c=lerp(c,0xffdb6b,ease((.278+.093*np.cos(5*np.arctan2(dx,dy))-np.hypot(dx,dy))*31))
  weave=.5
 else:
  c=lerp(0xdc9d51,0xffebc5,.64+.26*np.cos(a*30));weave=.64
 # Soft pile built from layered, directional fibres. +Y tangent-space normals.
 elongated=noise*.35
 for shift in [-4,-3,-2,-1,1,2,3,4]:
  dy=np.roll(noise,shift,0)
  if name=='coat':dy=dy*(1-lateral)+np.roll(noise,shift,1)*lateral
  elongated+=dy*(5-abs(shift))*.069
 grain=elongated*fur+.11*np.sin(a*85+np.sin(v*132)*3)*weave
 # Match pigment across the welded fur islands.
 if name=='coat':
  seam=ease((.30-y)*16)*ease((.16-X)*19)*ease((q-.75)*7)
  c=lerp(c,0xffe5c2,seam)
 if name.startswith(('back','sleeve')):
  onChest=ease((v-.03)*3.2)
  c=lerp(0xe37820,c,onChest)
  c=lerp(c,0xffdeb7,ease((q-.42)*3)*ease((.41-v)*6)*.04)
  ao=1-(1-ao)*ease(v*5)
  if not rear:
   # Soften the bib over the seam by locating the painted shoulder in the
   # sculpted animal. This keeps a continuous cream blaze through the chest.
   pts=A([pt for pt,part in zip(body.p,body.area) if part==name][:-1]).reshape((-1,19,3))
   tx=u*18;ty=clamp(v*15/14)*14
   i=np.minimum(tx.astype(int),17);j=np.minimum(ty.astype(int),13)
   p0=mix(pts[j,i],pts[j,i+1],(tx-i)[...,None])
   p1=mix(pts[j+1,i],pts[j+1,i+1],(tx-i)[...,None])
   X,Y,Z=np.moveaxis(mix(p0,p1,(ty-j)[...,None]),-1,0)
   k=ease((.084-abs(X)+.10*(Y-.14))/.060)*ease((Y-.08)*13)
   c=lerp(c,0xffdfbe,k*.96)
   ao*=1-.26*G((abs(X)-.098)/.055,(Y-.306)/.044)
 if name.startswith('ear'):
  c=lerp(0xf8912a,c,ease((v-.033)*5))
 if name=='coat':
  c=lerp(c,0xf8912a,ease((y-.728)*26)*ease((X-.138)*16)*.57)
  c=lerp(c,0xe37820,ease((.36-y)*30)*ease((.86-q)*2.4)*.78)
  c=lerp(c,0xffe1bf,ease((.082-X)/.062)*ease((y-.09)*12)*ease((.366-y)*18)*t)
 if name.startswith('bow'):
  c=lerp(0x003444,0x0b969b,.08+.92*(1-G(s/.44,(v-.32)/.38))+.15*s)
  c=lerp(c,0x20bbbb,.50*G((s-.54)/.23,(v-.57)/.67))
 c=darken(c,1+.086*grain)
 gy,gx=np.gradient(grain);normal=np.stack([-.136*gx,.136*gy,np.ones_like(gx)],axis=-1)
 normal/=np.linalg.norm(normal,axis=-1,keepdims=True)
 orm=np.zeros_like(c);orm[...,0]=ao;orm[...,1]=rough;orm[...,2]=metal
 atlas[0,y0:y1,x0:x1]=np.clip(c,0,255).round().astype('uint8')
 atlas[1,y0:y1,x0:x1]=np.round(127.5+127.5*normal).astype('uint8')
 atlas[2,y0:y1,x0:x1]=np.round(255*orm).astype('uint8')
for image,name in zip(atlas,['BaseColor','Normal','ORM']):
 texture=Image.fromarray(image);texture.save(src/(name+'.png'),compress_level=2)
 texture.resize((1024,1024),Image.Resampling.LANCZOS).save(dest/(name+'.webp'),quality=93 if name=='BaseColor' else 92,method=5,lossless=name=='ORM')
