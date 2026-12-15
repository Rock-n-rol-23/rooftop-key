// Decorations for the existing illustrated terrace, including browsers without WebGL.
// Use the terrace's own SVG and gradient definitions. Its visibility follows .roof-gl.
(() => {
 'use strict';
 const feathers=['#a15cc7','#c4406a','#33b689','#6583cc','#9b62d8','#058888',
                 '#dd5724','#f0805e','#bd353e','#9c6c36','#68609a','#cf2a70'];
 const repeat=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
 const motion=`<style>
 @keyframes rkDrops {to{transform:translate(-32px,320px)}}
 @keyframes rkStar {0%,80%{opacity:0;transform:translate(82px,-30px)}85%{opacity:1}100%{opacity:0;transform:translate(-110px,40px)}}
 @keyframes rkNose {0%,84%,100%{transform:rotate(0)}90%,98%{transform:rotate(7deg)}}
 @keyframes rkSwing {to{transform:rotate(-6deg)}}
 @media(prefers-reduced-motion:no-preference) {
  .rk-drops{animation:rkDrops 1.1s linear infinite}
  .rk-star{animation:rkStar 7.2s linear infinite;opacity:0}
  .rk-nose{animation:rkNose 4s ease-in-out infinite}
  .rk-swing{animation:rkSwing 2.6s ease-in-out infinite alternate}
 }
 .roof-gl .ter-roof [data-rk-bonus]{display:none}
 </style>`;
 function sky(rain){
  // Cut around the head, ears and shoulders in assets/roof.webp.
  const edge=`<clipPath id="rk-outside"><path d="M0 0H1000V402H753Q720 310 639 333L618 307Q680 265 633 204Q677 148 650 142L617 140Q615 52 581 56Q548 62 520 93L490 66L455 116Q393 39 356 102L349 202Q315 236 371 300L348 398H0Z"/></clipPath>`;
  const mist=`<linearGradient id="rk-rain-haze" x2="0" y2="1">
    <stop stop-color="${rain?'#1a5683':'#302060'}" stop-opacity=".74"/>
    <stop offset=".56" stop-color="${rain?'#2368ad':'#d7508c'}" stop-opacity=".49"/>
    <stop offset="1" stop-color="#134c8f" stop-opacity="0"/>
   </linearGradient>`;
  const drops=rain?repeat(2,n=>{
   const lines=repeat(58,i=>'M'+((i*347+71*n)%1110)+' '+((i*211+89*n)%320)+'l-3 30');
   return `<g stroke="#b8ebff" stroke-width="${1.5+n}" opacity="${.57-.24*n}" class="rk-drops" style="animation-duration:${1.11-.4*n}s">
     <path d="${lines}" transform="translate(32 -320)"/>
     <path d="${lines}"/><path d="${lines}" transform="translate(-32 320)"/>
    </g>`;
  }):repeat(42,i=>`<circle fill="#fffdd6" cx="${(553*i)%1000}" cy="${(137*i)%210}" r="${1.05+i%3*.55}"/>`)
   +[268,736].map((x,i)=>`<g transform="translate(${x} ${54+63*i})">
     <g class="rk-star" style="animation-delay:-${1.7+i*3}s"><path d="M0 2L150 -56L0 -2" fill="#ffefca"/>
      <circle r="31" fill="url(#ter-halo)"/><use href="#ter-star"/></g></g>`).join('');
  return `<defs>${edge}${mist}</defs><g clip-path="url(#rk-outside)"><rect width="1000" height="402" fill="url(#rk-rain-haze)"/>${drops}</g>`;
 }
 const moon=`<g transform="translate(749 0)" stroke-linecap="round">
   <g class="rk-swing">
    <path d="M0 0V42" stroke="#ffe8a6" stroke-width="3" stroke-dasharray="1 6"/>
    <circle cy="53" r="63" fill="url(#ter-halo)"/>
    <path d="M0 30A22 22 0 1 0 23 65A28 28 0 1 1 0 30" fill="url(#ter-gold)" stroke="#fff9c3" stroke-width="2"/>
    <use href="#ter-star" x="6" y="47"/>
   </g></g>`;
 const lamp=`<g transform="translate(146 505)" stroke-width="3" stroke="#422037">
   <defs><radialGradient id="rk-mint"><stop stop-color="#fffce4"/><stop offset=".33" stop-color="#b1fff1"/><stop offset="1" stop-color="#29f3e3" stop-opacity="0"/></radialGradient></defs>
   <ellipse rx="71" ry="25" stroke="none" fill="url(#ter-shade)"/>
   <circle r="15" cy="-156" fill="none" stroke="url(#ter-brass)" stroke-width="5"/>
   <path d="M-35 -97L-30 -21H30L35 -97Z" fill="url(#ter-glass)"/>
   <circle cy="-61" r="99" stroke="none" fill="url(#rk-mint)" class="ter-flick"/>
   <path d="M-35 -105L-29 -17M-17 -105L-12 -17M35 -105L29 -17M17 -105L12 -17" stroke="url(#ter-gold)" stroke-width="6"/>
   <path d="M-47 -101L0 -147L47 -101V-93H-47Z" fill="url(#ter-teal)"/>
   <path d="M-45 -94H45M-32 -18H32L46 -6Q0 9 -46 -6L-32 -18" fill="url(#ter-gold)" stroke="url(#ter-brass)" stroke-width="8"/>
   <use href="#ter-star" y="-59" stroke="none"/>
   <circle cy="-143" r="7" fill="url(#ter-gold)"/>
  </g>`;
 const hedgehog=`<g transform="translate(849 501)" stroke-width="3" stroke-linejoin="round" stroke="#3c1837">
   <ellipse rx="99" ry="24" fill="url(#ter-shade)" stroke="none"/>
   <path d="M-40 -12Q-72 -36 -57 -66L-68 -75L-47 -81L-54 -102L-30 -99L-26 -116L-6 -106L4 -125L24 -110L40 -119L46 -101L69 -101L64 -81L84 -78L74 -59L90 -49L77 -34L86 -19L63 -13Q40 14 -40 -12" fill="url(#ter-basket)"/>
   <path d="M-24 -88l9 8M3 -98l2 11M30 -94l-4 9M51 -79l-7 7M63 -61l-9 6M66 -38l-9 3M24 -70l-5 7M38 -50l-6 6M-41 -82l8 5" stroke="#ffc079" stroke-linecap="round" stroke-width="5"/>
   <ellipse cx="21" cy="-10" rx="16" ry="11" fill="url(#ter-cheek)"/>
   <ellipse cx="-31" cy="-10" rx="14" ry="11" fill="url(#ter-cheek)"/>
   <g class="rk-nose">
    <path d="M-80 -41C-57 -45 -59 -80 -30 -77C9 -78 44 -44 17 -24Q-38 5 -80 -41" fill="url(#ter-cheek)"/>
    <circle cx="5" cy="-65" r="14" fill="url(#ter-cheek)"/><circle cx="5" cy="-65" r="7" stroke="none" fill="#dd7e68"/>
    <ellipse cx="-17" cy="-34" rx="10" ry="5" stroke="none" fill="#f39073"/>
    <circle cx="-33" cy="-50" r="9" fill="#241433"/>
    <ellipse cx="-79" cy="-41" rx="10" ry="8" fill="#34132d"/>
    <circle cx="-36" cy="-53" r="3.3" stroke="none" fill="#fffbe0"/><ellipse cx="-82" cy="-44" rx="4" ry="2" stroke="none" fill="white"/>
    <path d="M-64 -30q10 5 15 -4" stroke-linecap="round" fill="none"/>
   </g></g>`;
 const owl=month=>`<g transform="translate(262 0)" stroke-linecap="round" stroke="#28183f" stroke-width="3">
   <g class="rk-swing">
    <path d="M-49 0V217H49V0" stroke="#ffcf83" stroke-width="3" fill="none"/>
    <path d="M-57 216H57" stroke="#6c322a" stroke-width="10"/><path d="M-57 213H57" stroke="#f3b060" stroke-width="4"/>
    <g transform="translate(0 172)">
     <ellipse rx="33" ry="43" fill="url(#ter-fur)"/>
     <ellipse cy="9" rx="24" ry="29" fill="url(#ter-cheek)"/>
     ${[-1,1].map(d=>`<g transform="scale(${d} 1)">
       <path d="M29 0Q55 12 32 34Q16 20 29 0" fill="${feathers[month]}"/>
       <ellipse cx="14" cy="39" rx="9" ry="6" fill="url(#ter-gold)"/>
      </g>`).join('')}
     <g class="ter-tilt">
      <path d="M-34 -23L-36 -52L-16 -43Q0 -49 16 -43L36 -52L34 -23C51 18 -51 18 -34 -23" fill="url(#ter-fur)"/>
      ${[-15,15].map(x=>`<g transform="translate(${x} -20)">
        <circle r="17" fill="url(#ter-cheek)" stroke-width="1"/><circle r="12" fill="url(#ter-gold)" stroke="none"/>
        <circle r="8" fill="#1b1237"/><circle cx="-3" cy="-3" r="3.2" stroke="none" fill="white"/>
       </g>`).join('')}
      <path d="M-7 -7Q0 -13 7 -7L0 3Z" fill="url(#ter-gold)" stroke-width="1"/>
     </g>
    </g>
   </g></g>`;
 const sunrise=`<defs>
    <linearGradient id="rk-peach" x2="0" y2="1">
     <stop stop-color="#859deb"/><stop offset=".36" stop-color="#ffadab"/>
     <stop offset=".62" stop-color="#ffc991"/><stop offset="1" stop-color="#c96583" stop-opacity="0"/>
    </linearGradient>
   </defs>
   <path d="M0 0H1000V360H749Q720 301 643 330L625 307Q678 266 643 204Q677 148 650 142L617 140Q615 52 581 56Q548 62 520 93L490 66L455 116Q393 39 356 102L349 202Q315 236 371 300L340 360H0Z" fill="url(#rk-peach)" opacity=".87"/>
   <circle cx="761" cy="146" r="111" fill="url(#ter-halo)"/>
   <circle cx="761" cy="146" r="26" fill="#fff8dd"/>`;
 const brooch=`<g transform="translate(506 301)">
  <defs><linearGradient id="rk-silk" x2=".25" y2="1">
    <stop stop-color="#8eeaff"/><stop offset=".27" stop-color="#2481f0"/>
    <stop offset=".51" stop-color="#0c2277"/><stop offset=".66" stop-color="#2f5fe2"/>
    <stop offset="1" stop-color="#0d1957"/>
   </linearGradient></defs>
  ${[-1,1].map(x=>`<g transform="scale(${x} 1)">
    <path d="M1 -7Q49 -29 55 -18Q62 0 54 19Q49 23 1 6Z" fill="url(#rk-silk)" stroke="#0f2756" stroke-width="2"/>
    <path d="M11 -2Q34 -14 48 -11Q35 -12 11 -2M17 3Q36 8 48 5" stroke="#bfeaff" stroke-width="1.4" fill="none"/>
   </g>`).join('')}
  <circle r="15.8" fill="url(#ter-brass)" stroke="#552238" stroke-width="1.5"/>
  <path d="M0 -13L10 -9L13 0L8 10L-4 13L-13 5L-11 -7Z" fill="url(#rk-silk)"/>
  <path d="M0 -13L4 -5L-5 1L-10 -7Z" fill="#60eaff"/><path d="M4 -5L13 0L8 10Z" fill="#18adff"/>
  <circle cx="-5" cy="-7" r="3.7" fill="white"/>
 </g>`;

 window.roofBonus=(scene,meta)=>{
  const svg=scene.querySelector(':scope > svg');
  if(!svg)return;
  const p=meta.party||{};
  const rain=meta.sky===4&&p.rain,stars=meta.sky===5&&p.club,month=new Date().getUTCMonth();
  const dawn=meta.sky===6&&p.dawn===true,charm=p.charm===true;
  const active=[rain,stars,p.lamp,p.event,p.referral,p.club,dawn,charm].map(Boolean);
  const signature=active.map(Number).join('')+'-'+month;
  const last=svg.querySelector('[data-rk-bonus]');
  if(last?.getAttribute('data-rk-bonus')===signature)return;
  last?.remove();
  if(!active.some(Boolean))return;
  const art=[motion,dawn&&sunrise,charm&&brooch,(rain||stars)&&sky(rain),p.event&&moon,p.club&&owl(month),p.lamp&&lamp,p.referral&&hedgehog];
  svg.insertAdjacentHTML('beforeend','<g pointer-events="none" data-rk-bonus="'+signature+'">'+art.filter(Boolean).join('')+'</g>');
 };
})();
