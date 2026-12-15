// Shared logical dimensions for the DOM, WebGL camera, hit areas and window lights.
(()=>{
 'use strict';
 const root=document.documentElement,stage=document.getElementById('stage');
 const bar=stage.querySelector('nav'),play=stage.querySelector('.play');
 const hud=play.querySelector('.hud'),buttons=play.querySelector('.controls');
 const limit=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
 const px=(key,value)=>{
  const s=Math.round(value*100)/100+'px';
  if(root.style.getPropertyValue('--'+key)!==s)root.style.setProperty('--'+key,s);
 };
 const set=(name,v)=>{if(root.dataset[name]!==v)root.dataset[name]=v};
 let pending=0,lastViewport='',settled=0;
 function layout(){
  pending=0;
  const viewport=window.visualViewport,actual=viewport&&Math.abs(viewport.scale-1)<.01;
  const style=getComputedStyle(stage);
  const W=Math.round(Math.min(root.clientWidth,actual?viewport.width:innerWidth));
  const shellHeight=parseFloat(style.getPropertyValue('--tg-height'));
  const H=Math.round(Math.min(innerHeight,actual?viewport.height:innerHeight,shellHeight>0?shellHeight:Infinity));
  if(!W||!H)return;
  const t=parseFloat(style.paddingTop)||0,b=parseFloat(style.paddingBottom)||0,
        l=parseFloat(style.paddingLeft)||0,r=parseFloat(style.paddingRight)||0;
  const size=[W,H,t,r,b,l].join('/');
  const w=W-l-r,h=H-t-b;
  if(w<=0||h<=0)return;
  if(size!==lastViewport){
   lastViewport=size;set('sizing','');
   cancelAnimationFrame(settled);
   settled=requestAnimationFrame(()=>{delete root.dataset.sizing});
  }
  // A near-square small window lacks space for two side rails or the desktop toolbar.
  const stacked=w<=h||w<Math.min(h*1.25,624);
  const kind=stacked?'stack':h<520?'compact':'wide';
  const short=kind==='stack'&&h/w<1.43,tablet=kind==='stack'&&w>=640;
  set('frame',kind);set('layout',kind==='stack'?'portrait':kind==='wide'?'desktop':kind);
  set('shape',short?'short':'normal');
  px('vw-game',W);px('vh-game',H);px('game-height',H);
  root.toggleAttribute('data-tablet',tablet);
  const gap=limit(w*.03,10,14);
  let width,height,top,left,logo=0,logoY=0,hudY=0,controlsY=0,navY=0,
      rail=0,navWidth=0,navX=0,navHeight=0,friendHeight=0,navSize=0,actSize=0,stat=0,
      statWidth=0,tabGap=8,split=false;
  if(kind==='stack'){
   // Keep the two pairs of actions in the corners and the score between
   // them. Below 320 px the score shares the title row instead.
   navSize=limit(Math.min(w*.119,h*(tablet?.053:.067)),44,76);
   actSize=limit(Math.min(w*.139,h*(tablet?.064:.078)),44,92);
   stat=Math.max(48,navSize);
   navHeight=stat;
   navWidth=Math.min(w-2*gap,Math.max(580,h*.97));
   navX=(w-navWidth)/2;
   tabGap=limit(w*.022,8,20);
   const middle=navWidth-4*navSize-4*tabGap;
   split=middle<91;
   statWidth=split?Math.min(147,navWidth*.48):Math.min(middle,stat*4.47);
   const snug=split||h<700;
   navY=limit(h*((snug||tablet) ? .012 : .015),6,24);
   const foot=limit(h*(snug?.018:tablet?.02:.024),10,40);
   const bottomGap=limit(h*((snug||tablet) ? .019 : .026),10,32);
   const headerGap=limit(h*.018,split?8:10,24);
   controlsY=h-foot-actSize;
   const free=controlsY-bottomGap-navY-navHeight;
   const desired=Math.min(h*(tablet?.756:.708),(w-2*gap)*1.82);
   if(split){
    navHeight=navSize;
    hudY=navY+navHeight+8;
    logo=Math.min(navWidth-statWidth-8,stat*6);
    logoY=hudY+(stat-logo*180/1124)*.5;
    top=hudY+stat+8;
   }else{
    hudY=navY;
    const budget=free-desired-headerGap*1.55;
    logo=Math.min((w-2*gap)*(tablet?.59:.90),Math.max(0,budget*1124/180));
    if(logo<126)logo=0;
    const logoH=logo*180/1124;
    const space=Math.max(logoH+(logo?headerGap*1.55:8),free-desired);
    top=navY+navHeight+space;
    logoY=navY+navHeight+(space-logoH)*.54;
   }
   height=Math.max(1,Math.floor(controlsY-bottomGap-top));
   width=Math.max(1,Math.floor(Math.min(w-2*gap,height/.82)));
   left=(w-width)/2;
   // Extra portrait height enlarges the character first. Keep the three
   // rooms proportionate to the width of their shelves on long displays.
   const fullness=limit((height/width-.83)/.85,0,1);
   friendHeight=Math.round(height*(.284+.092*fullness));
  }else if(kind==='compact'){
   navSize=limit(h*.135,44,54);
   actSize=limit(h*.185,46,83);
   rail=Math.max(navSize,limit(w*.085,46,84));
   width=Math.max(1,Math.floor(Math.min(w-rail*2-36,h*1.79)));
   height=Math.max(1,Math.floor(Math.min(h*.89,width*.782)));
   navHeight=Math.min(h-8,Math.max(4*navSize+24,height*.94));
   navY=(h-navHeight)/2;
   navWidth=width+2*rail+22;
   navX=(w-navWidth)/2;
   top=(h-height)/2;left=(w-width)/2;
   stat=limit(height*.19,48,76);
   controlsY=navY;hudY=top;
  }else{
   const large=W>1600;
   navSize=limit(h*.069,44,120);
   const side=limit(w*.027,15,h*.09);
   width=Math.floor(Math.min(w-2*side,h*1.64));
   height=Math.floor(Math.min(h*(large?.873:.845),width*.745));
   navWidth=width;navHeight=navSize;
   const space=h-height,head=Math.min(space*.63,Math.max(0,space-16));
   logo=Math.min(width*.425,head*6);
   left=(w-width)/2;navX=left;
   top=space*.757;
   navY=Math.max(3,(top-height*.029-navSize)/2);
   logoY=navY+(navSize-logo*180/1124)*.5;
   stat=limit(height*.13,54,185);actSize=limit(height*.129,50,180);
   hudY=top;controlsY=top+height-actSize;
  }
  root.toggleAttribute('data-split-hud',split);
  root.toggleAttribute('data-mini-hud',kind==='stack'&&statWidth<119);
  for(const [key,value] of Object.entries({
   'stage-x':l+left,'stage-y':t+top,'scene-w':width,'scene-h':height,
   'nav-x':l+navX,'nav-y':t+navY,'nav-width':navWidth,'nav-height':navHeight,'nav-size':navSize,
   'logo-w':logo,'logo-y':logoY-top,'hud-y':hudY-top,'hud-h':stat,'hud-w':statWidth,'tab-gap':tabGap,
   'action-y':controlsY-top,'action-h':actSize,'rail-w':rail,'friend-h':friendHeight
  }))px(key,value);
  if(kind==='wide'){
   // Account for localised labels and long key balances when centring the title.
   const a=bar.firstElementChild.getBoundingClientRect(),z=bar.lastElementChild.getBoundingClientRect();
   const safe=Math.max(0,Math.min(navWidth*.5-a.width,navWidth*.5-z.width)*2-22);
   const fitted=Math.min(safe,logo,(navY+navSize/2-Math.max(2,h*.004))*1124/90);
   px('logo-w',fitted);px('logo-y',navY+(navSize-fitted*180/1124)*.5-top);
  }
  window.dispatchEvent(new Event('rkresize'));
 }
 const schedule=()=>{if(!pending)pending=requestAnimationFrame(layout)};
 function watchDensity(){
  const density=matchMedia('(resolution: '+(devicePixelRatio||1)+'dppx)');
  const change=()=>{
   if(density.removeEventListener)density.removeEventListener('change',change);
   else density.removeListener(change);
   watchDensity();schedule();
  };
  if(density.addEventListener)density.addEventListener('change',change);else density.addListener(change);
 }
 layout();watchDensity();
 for(const type of ['resize','pageshow','orientationchange','rkinsets'])window.addEventListener(type,schedule,{passive:true});
 window.visualViewport?.addEventListener('resize',schedule,{passive:true});
 if(window.ResizeObserver){
  const ro=new ResizeObserver(schedule);
  for(const node of [root,stage,bar.firstElementChild,bar.lastElementChild,hud,buttons])ro.observe(node);
 }
 document.fonts?.ready.then(schedule);
})();
