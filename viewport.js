// Adaptive composition in CSS pixels. The game logic and both renderers
// read the same live controls instead of inferring a device from its UA.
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
 let pending=0,lastViewport="",settled=0;
 function layout(){
  pending=0;
  const viewport=window.visualViewport,actual=viewport&&Math.abs(viewport.scale-1)<.01;
  const W=Math.round(Math.min(root.clientWidth,actual?viewport.width:innerWidth));
  const H=Math.round(Math.min(innerHeight,actual?viewport.height:innerHeight));
  if(!W||!H)return;
  const style=getComputedStyle(stage);
  const t=parseFloat(style.paddingTop)||0,b=parseFloat(style.paddingBottom)||0,
        l=parseFloat(style.paddingLeft)||0,r=parseFloat(style.paddingRight)||0;
  const size=[W,H,t,r,b,l].join('/');
  if(size!==lastViewport){
   lastViewport=size;set('sizing','');
   cancelAnimationFrame(settled);
   settled=requestAnimationFrame(()=>{delete root.dataset.sizing});
  }
  const w=W-l-r,h=H-t-b;
  const kind=W>H&&H<520?'compact':W<=H?'stack':'wide';
  set('frame',kind);set('layout',kind==='stack'?'portrait':kind==='wide'?'desktop':kind);
  set('shape',kind==='stack'&&h/w<1.43?'short':'normal');
  px('vw-game',W);px('vh-game',H);px('game-height',H);
  const tablet=kind==='stack'&&w>=640;
  root.toggleAttribute('data-tablet',tablet);
  const gap=limit(w*.03,10,14);
  let width,height,top,left,head=0,logo=0,logoY=0,hudY=0,controlsY=0,navY=0,
      rail=0,navWidth=0,navX=0,navHeight=0,friendHeight=0,navSize=0,actSize=0,stat=0;
  if(kind==='stack'){
   const short=root.dataset.shape==='short';
   const topGap=limit(h*(tablet?.012:.018),7,25),foot=limit(h*(tablet?.02:.03),13,42);
   navSize=limit(w*.114,44,66);
   actSize=limit(w*.142,46,80);stat=limit(w*.114,48,68);
   if(tablet||short){
    navSize=limit(h*.053,44,76);actSize=limit(h*.064,48,96);stat=limit(h*.055,48,78);
   }
   navWidth=tablet?Math.min(w-2*gap,Math.max(610,h*.91)):Math.min(w-2*gap,Math.max(570,h*.84));
   navY=topGap;navHeight=navSize;
   const free=h-topGap-foot-stat-navHeight-actSize;
   width=Math.floor(Math.min(w-2*gap,(free-25)/(tablet||short?.83:1.01)));
   const pocket=Math.min(1,Math.max(0,(free/width-.98)/.52));
   logo=short||tablet?0:Math.min(width*(.68+.27*pocket),Math.max(0,(free-width*.90-25)*6.23));
   const logoH=logo*180/1124;
   const available=free-logoH;
   const minGap=tablet?Math.max(22,h*.032):short?22:Math.max(30,width*.072);
   const wanted=tablet?Math.min(width*1.27,h*.805):width*(.94+pocket*.27);
   height=Math.floor(Math.min(available-minGap,wanted));
   friendHeight=Math.round(height*(.296+.044*pocket));
   const reserve=available-height;
   logoY=navY+navHeight+(short?0:reserve*.27);
   hudY=logoY+logoH+Math.max(8.5,reserve*(short?.27:.20));
   top=hudY+stat+reserve*(short?.28:.22);
   controlsY=top+height+reserve*(short?.45:.31);
   left=(w-width)/2;navX=(w-navWidth)/2;
  }else if(kind==='compact'){
   navSize=limit(h*.135,44,54);
   actSize=limit(h*.185,46,83);
   rail=Math.max(navSize,limit(w*.085,46,84));
   width=Math.floor(Math.min(w-rail*2-36,h*1.79));
   height=Math.floor(Math.min(h*.89,width*.782));
   navHeight=Math.min(h-8,Math.max(5*navSize+32,height*.94));
   navY=(h-navHeight)/2;
   navWidth=width+2*rail+22;
   navX=(w-navWidth)/2;
   top=(h-height)/2;left=(w-width)/2;
   stat=limit(height*.19,48,76);
   controlsY=navY+navSize+8;
   hudY=top;
  }else{
   const large=W>1600;
   navSize=limit(h*.069,44,120);
   const side=limit(w*.027,15,h*.09);
   width=Math.floor(Math.min(w-2*side,h*1.64));
   height=Math.floor(Math.min(h*(large?.873:.845),width*.721));
   // The title occupies only the gap between the two button groups.
   navWidth=width;navHeight=navSize;
   const space=h-height,allowance=Math.max(0,space-16);
   head=Math.min(space*.63,allowance);
   logo=Math.min(width*.425,head*6);
   left=(w-width)/2;navX=left;
   top=space*.757;
   navY=Math.max(3,(top-height*.029-navSize)/2);
   logoY=navY+(navSize-logo*180/1124)*.5;
   stat=limit(height*.13,54,185);actSize=limit(height*.129,50,180);
   hudY=top;controlsY=top+height-actSize;
  }
  for(const [key,value] of Object.entries({
   'stage-x':l+left,'stage-y':t+top,'scene-w':width,'scene-h':height,
   'nav-x':l+navX,'nav-y':t+navY,'nav-width':navWidth,'nav-height':navHeight,'nav-size':navSize,
   'logo-w':logo,'logo-y':logoY-top,'hud-y':hudY-top,'hud-h':stat,
   'action-y':controlsY-top,'action-h':actSize,'rail-w':rail,'friend-h':friendHeight
  }))px(key,value);
  // Reserve the actual space used by localized labels, including uncommon
  // fonts and the larger key balance after many daily challenges.
  if(kind==='wide'||tablet){
   if(tablet)logo=navSize*6.5;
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
 for(const type of ['resize','pageshow','orientationchange'])window.addEventListener(type,schedule,{passive:true});
 window.visualViewport?.addEventListener('resize',schedule,{passive:true});
 if(window.ResizeObserver){
  const ro=new ResizeObserver(schedule);
  for(const node of [root,stage,bar.firstElementChild,bar.lastElementChild,hud,buttons])ro.observe(node);
 }
 document.fonts?.ready.then(schedule);
})();
