// No libraries. Everything that moves is worked out from the scroll position, so it also runs backwards.
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),part=(p,a,b)=>cl((p-a)/(b-a)),mix=(a,b,k)=>a+(b-a)*k,smooth=k=>k*k*(3-2*k),io=k=>k<.5?4*k**3:1-(2-2*k)**3/2;
let W,H;

// ---------- headings rise word by word ----------
for(const h of $$('.split')){const words=h.textContent.split(' ');h.setAttribute('aria-label',h.textContent);h.setAttribute('role','heading');h.setAttribute('aria-level','2');
  h.innerHTML=words.map((w,i)=>`<span class="w" aria-hidden="true"><b style="--i:${i}">${w}</b></span>`).join(' ')}
const see=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('on');see.unobserve(e.target)}}),{rootMargin:'0px 0px -14% 0px'});
$$('.split,.rise').forEach(e=>see.observe(e));

// ---------- the sentence lights up word by word ----------
const S=$('#sentence');S.setAttribute('aria-label',S.textContent);S.setAttribute('role','paragraph');
{const wrap=(t,c)=>t.trim().split(/\s+/).map(w=>`<i aria-hidden="true"${c?' class="hl"':''}>${w} </i>`).join('');S.innerHTML=[...S.childNodes].map(n=>wrap(n.textContent,n.nodeName==='MARK')).join('')}
const words=[...S.children];

// ---------- 2,528 rows on a canvas ----------
const cv=$('#rows'),g=cv.getContext('2d'),chs=$$('.ch').map(e=>({e,a:+e.dataset.from,b:+e.dataset.to}));
const MON='JFMAMJJASOND',REG=['South','North','West','East'];let R=[],geo=null,px=0,py=0,tx=0,ty=0;
const hash=i=>{const x=Math.sin(i*127.1+11.7)*43758.5453;return x-Math.floor(x)};
function layout(){ // where each row lies on the sheet, in its month, and in South only
  const phone=W<800,l=W*(phone?.05:.045),w=W-2*l,cw=w/12,bw=cw*.8,base=H*(phone?.86:.9),room=H*(phone?.44:.47),top=Array(12).fill(0),sTop=Array(12).fill(0);
  const cols=phone?9:18,per=Math.ceil(R.length/cols),pw=W*(phone?2.3:1.55),ph=H*2.1,x0=W/2-pw/2,cW=pw/cols,rH=ph/per,k1=room/46786,k2=room/21054;
  geo={l,cw,bw,base,k1,k2};
  for(const i of [...R.keys()].sort((a,b)=>(R[a].s===0)-(R[b].s===0)||R[a].s-R[b].s)){const r=R[i],c=i%cols,v=r.v;
    r.A=[x0+(c+.5)*cW,H/2-ph/2+(Math.floor(i/cols)+.5)*rH,cW*(.3+.55*Math.sqrt(v/1400)),rH*.52];
    r.B=[l+(r.m+.5)*cw,base-(top[r.m]+v/2)*k1,bw,v*k1+.35];top[r.m]+=v;
    if(r.s===0){r.C=[r.B[0],base-(sTop[r.m]+v/2)*k2,bw,v*k2+.35];sTop[r.m]+=v}else r.C=[r.B[0],r.B[1]+H*.55,bw,r.B[3]]}
  geo.top=top;geo.sTop=sTop}
const rgb=c=>c.match(/\w\w/g).map(h=>parseInt(h,16)),CR=rgb('f3efe4'),RE=rgb('ff5a3c'),YE=rgb('ffd65a'),GR=rgb('0f6b4f'),IN=rgb('0d1a15'),blend=(a,b,k)=>`rgb(${a.map((x,i)=>Math.round(mix(x,b[i],k)))})`;
const stick=$('#story .stick');
function rows(p,now){
  if(still)p=p<.12?0:p<.45?.35:p<.7?.57:1;
  for(const c of chs){const i=c.a<0?1:part(p,c.a,c.a+.05),o=c.b>1?1:1-part(p,c.b-.045,c.b),v=Math.min(i,o);c.e.style.visibility=v>.01?'visible':'hidden';c.e.style.opacity=v;c.e.style.transform=still?'none':`translateY(${(1-smooth(i))*70-(1-smooth(o))*110}px)`}
  if(!geo)return;
  const night=part(p,.42,.5);stick.style.backgroundColor=blend(GR,IN,night);
  const dpr=Math.min(devicePixelRatio||1,2);g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);
  const T=1-io(part(p,.05,.3)),idle=still?0:T,A=(-.42+tx*.09)*T,B=(1.02+ty*.06)*T,ca=Math.cos(A),sa=Math.sin(A),cb=Math.cos(B),sb=Math.sin(B),F=Math.max(W,H)*.95,cx=W/2,cy=H/2,drop=H*(W<800?.36:.3)*T,slide=idle*((now*.012)%1e6);
  const red=part(p,.43,.47),yel=part(p,.64,.7),paths=new Map();
  for(let i=0;i<R.length;i++){const r=R[i],d=r.h,f=io(part(p,.07+d*.13,.21+d*.13)),q=r.s?io(part(p,.62+d*.05,.74+d*.05)):io(part(p,.66+d*.04,.76+d*.04));
    let a,b,k;if(q>0){a=r.B;b=r.C;k=q}else{a=r.A;b=r.B;k=f}
    if(q===1&&r.s)continue;
    const fly=Math.sin(Math.PI*f)*(q>0?0:1),x=mix(a[0],b[0],k),y=mix(a[1],b[1],k)+(k<1&&q===0?Math.sin(now*.0006+i)*3*idle:0),z=fly*(120+d*420),w=mix(a[2],b[2],k)/2,h=mix(a[3],b[3],k)/2,sp=fly*(d-.5)*5,cs=Math.cos(sp),sn=Math.sin(sp);
    let s0=0;const pt=[];for(const[u,v]of[[-w,-h],[w,-h],[w,h],[-w,h]]){const X=x+u*cs-v*sn-cx,Y=y+u*sn+v*cs-cy,x1=X*ca-Y*sa,y1=X*sa+Y*ca,y2=y1*cb-z*sb,dep=-y1*sb-z*cb,s=F/Math.max(F*.12,F+dep);s0+=s;pt.push(cx+x1*s,cy+y2*s+drop)}
    if(pt[1]<-60&&pt[5]<-60||pt[1]>H+60&&pt[5]>H+60)continue;
    const col=r.m===11&&red>0?blend(r.s===0&&yel>0?CR:CR,RE,red):r.s===0&&yel>0?blend(CR,YE,yel):'rgb(243,239,228)',al=Math.round(cl(T*(s0/4-.42)*1.5+(1-T))*(r.s?1-q:1)*10)/10;
    if(al<=0)continue;const key=col+al;let P=paths.get(key);if(!P)paths.set(key,P={col,al,d:new Path2D()});P.d.moveTo(pt[0],pt[1]);P.d.lineTo(pt[2],pt[3]);P.d.lineTo(pt[4],pt[5]);P.d.lineTo(pt[6],pt[7]);P.d.closePath()}
  for(const P of paths.values()){g.globalAlpha=P.al;g.fillStyle=P.col;g.fill(P.d)}
  const lab=part(p,.29,.34);if(lab>0){const fs=cl(geo.cw*.24,11,24);g.fillStyle='rgb(243,239,228)';g.textAlign='center';g.font=`700 ${fs}px Archivo`;g.globalAlpha=lab;for(let m=0;m<12;m++)g.fillText(MON[m],geo.l+(m+.5)*geo.cw,geo.base+fs*1.5);
    const tag=(m,v,y,a,c)=>{g.globalAlpha=a;g.fillStyle=c;g.font=`800 ${cl(geo.cw*.27,11,30)}px Archivo`;g.textAlign=m===11&&W<800?'right':m===10&&W<800?'right':'center';g.fillText(v.toLocaleString('en-US'),geo.l+(m+.5)*geo.cw+(W<800?geo.bw/2:0),y-10)};
    const a1=part(p,.46,.5)*(1-part(p,.61,.64)),a2=part(p,.77,.81);if(a1>0){tag(10,42190,geo.base-42190*geo.k1,a1,'#f3efe4');tag(11,26905,geo.base-26905*geo.k1,a1,'#ff6a50')}if(a2>0){tag(10,19436,geo.base-19436*geo.k2,a2,'#ffd65a');tag(11,3633,geo.base-3633*geo.k2,a2,'#ff6a50')}}
  g.globalAlpha=1}
if(!still)addEventListener('pointermove',e=>{px=e.clientX/W-.5;py=e.clientY/H-.5},{passive:true});

// ---------- twelve real charts in space ----------
const space=$('#space');for(let i=1;i<=12;i++){const m=new Image();m.src=`img/c${i}.webp`;m.alt='';m.loading='lazy';space.append(m)}
const tiles=[...space.children].map((e,i)=>({e,x:(i%2?1:-1)*(.62+hash(i+3)*.75),y:[-.55,.5,.15,-.35,.6,-.6,.3,-.1][i%8]*1.25,z:-i*400-150,r:(hash(i+9)-.5)*26}));
function fly(p){ // first past the camera, then each one lands in its place
  if(still)p=1;const cam=part(p,0,.62)*5400,phone=W<800,tw=phone?W*.72:Math.min(W*.46,620),cols=phone?3:4,sc=phone?.4:Math.min(.5,W*.2/tw),gx=tw*sc*1.08,gy=tw*.704*sc*1.09,rows=12/cols,land=p>=.62;
  tiles.forEach((t,i)=>{let a,m;if(!land){const z=t.z+cam;a=z>640?0:part(z,-3600,-1900)*(1-part(z,420,640));m=`translate3d(${t.x*W*.55}px,${t.y*H*.6}px,${Math.min(z,640)}px) rotateY(${t.r}deg) rotateX(${t.r*-.4}deg)`}
    else{const k=1-(1-part(p,.62+i*.011,.76+i*.011))**3;a=k*(1-.62*part(p,.88,.95));m=`translate3d(${(i%cols-(cols-1)/2)*gx}px,${(Math.floor(i/cols)-(rows-1)/2)*gy+(1-k)*H*.5}px,${(1-k)*300}px) rotateX(${(1-k)*-50}deg) scale(${sc})`}
    t.e.style.opacity=a;t.e.style.transform=m});
  const c=$('.count');c.style.zIndex=land&&p>.8?2:0;c.style.opacity=land?Math.max(1-part(p,.62,.67),part(p,.87,.94)):1;c.style.transform=`scale(${land?1:mix(.82,1,p/.62)})`;$('#n').textContent=still?15:Math.max(1,Math.round(15*part(p,.02,.58)))}

// ---------- the scroll, eased a little ----------
const secs=[{e:$('#story'),pin:1,f:rows},{e:$('#say'),f:p=>{const n=words.length,k=part(p,.14,.48)*(n+6);words.forEach((w,i)=>{const a=cl((k-i)/4);w.style.opacity=still?1:.16+.84*a;if(w.classList.contains('hl')){const h=still?1:cl((part(p,.32,.54)*18-(i-n+10)));w.style.setProperty('--k',h*100+'%');w.style.setProperty('--hc',h>.5?'#0d1a15':'#f3efe4')}})}},
 {e:$('#tilt'),f:p=>{if(still)return;const k=smooth(part(p,.1,.58));$('.floor img').style.transform=`rotateX(${mix(48,0,k)}deg) scale(${mix(.8,1,k)}) translateY(${mix(60,0,k)}px)`}},
 {e:$('#fly'),pin:1,f:fly},
 {e:$('#film'),f:p=>{if(still)return;const k=smooth(part(p,.12,.56));$('.frame').style.transform=`scale(${mix(.52,1,k)}) rotate(${mix(-5,0,k)}deg)`;$('.frame video').style.borderRadius=mix(40,0,k)+'px'}},
 {e:$('#foot'),f:p=>{if(still)return;const k=part(p,.05,.5);$$('.giant span').forEach((s,i)=>s.style.transform=`translateY(${(1-smooth(k))*(i?95:50)}%)`)}}].map(s=>({...s,p:null}));
const cards=$$('.stack article').map(e=>({e,h:e.querySelector('h3'),i:e.querySelector('img')})),stack=$('#stack'),drift=$$('[data-drift]');
let tops=[];
function measure(){W=document.documentElement.clientWidth;H=innerHeight;const y=scrollY,box=e=>{const r=e.getBoundingClientRect();return[r.top+y,r.height]};
  const d=Math.min(devicePixelRatio||1,2),cw=stick.clientWidth,ch=stick.clientHeight;H=ch;cv.width=cw*d;cv.height=ch*d;W=cw;
  for(const s of secs)[s.top,s.h]=box(s.e);stack.y=box(stack)[0]+stack.firstElementChild.offsetHeight;drift.forEach(e=>{e.style.transform='';e.y=box(e)[0]+e.offsetHeight/2});if(R.length)layout();secs.forEach(s=>s.p=null)}
let last=0,sy=scrollY,lastS=-1;
function tick(now){const dt=Math.min(50,now-last);last=now;const k=still?1:1-Math.exp(-dt/85);sy=Math.abs(scrollY-sy)<.3||Math.abs(scrollY-sy)>H*3?scrollY:mix(sy,scrollY,k);tx=mix(tx,px,.05);ty=mix(ty,py,.05);
  for(const s of secs){if(sy+H<s.top-200||sy>s.top+s.h+200){if(s.p!==null&&s.p>=0&&s.p<=1){}continue}
    const p=s.pin?cl((sy-s.top)/(s.h-H)):cl((sy+H-s.top)/(s.h+H));if(p!==s.p||s.f===rows&&!still&&p<.3){s.p=p;s.f(p,now)}}
  if(sy!==lastS&&!still){cards.forEach((c,i)=>{const q=(sy-stack.y)/H-i;if(q<-1.1||q>1.1)return; // -1 enters, 0 fills the screen, 1 is covered
      c.h.style.transform=`translateX(${q*-9}vw)`;c.i.style.transform=q<0?`translateY(${-q*34}vh) rotate(${q*-7}deg)`:`translateY(${q*-6}vh)`;if(i<cards.length-1&&q>0)c.e.style.filter=`brightness(${1-.45*cl(q)})`;else c.e.style.filter=''});
    drift.forEach(e=>e.style.transform=`translateY(${(sy+H/2-e.y)/H*+e.dataset.drift}px)`)}
  lastS=sy;requestAnimationFrame(tick)}

// ---------- the demo: same rules as the app ----------
const F={month:null,region:null,product:null,channel:null},KEY={month:'m',region:'region',product:'product',channel:'channel'},NAMES=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],nf=n=>Math.round(n).toLocaleString('en-US');
const label=(d,v)=>d==='month'?NAMES[v]:v,bars={};
function sums(){const dims=Object.keys(F),out=Object.fromEntries(dims.map(d=>[d,{}]));let rev=0,un=0,nov=0,dec=0;
  for(const r of R){const miss=dims.filter(d=>F[d]!==null&&r[KEY[d]]!==F[d]);if(!miss.length){rev+=r.v;un+=r.u}if(!miss.length||miss.length===1&&miss[0]==='month'){if(r.m===10)nov+=r.v;if(r.m===11)dec+=r.v}
    for(const d of dims)if(!miss.length||miss.length===1&&miss[0]===d)out[d][r[KEY[d]]]=(out[d][r[KEY[d]]]||0)+r.v}
  return{out,rev,un,nov,dec}}
let shown=[0,0],roll=0;
function draw(){const{out,rev,un,nov,dec}=sums();
  for(const d in F){const max=Math.max(1,...Object.values(out[d]));for(const[v,b]of bars[d]){const n=out[d][v]||0,on=F[d]===v;b.style.setProperty('--v',n/max);b.classList.toggle('off',F[d]!==null&&!on);b.setAttribute('aria-pressed',on);b.setAttribute('aria-label',`${label(d,v)}, revenue ${nf(n)}`);b.querySelector('s').textContent=nf(n)}}
  const on=Object.keys(F).filter(d=>F[d]!==null).map(d=>label(d,F[d]));$('#filters').textContent=on.length?on.join(' and '):'All orders';$('#reset').disabled=!on.length;
  const c=nov?Math.round((dec/nov-1)*1000)/10:null;$('#chg').textContent=c===null?'':`${c>0?'Up':'Down'} ${Math.abs(c)}% from November to December`;
  $('#live').textContent=`${on.length?on.join(' and '):'All orders'}: revenue ${nf(rev)}, units ${nf(un)}`;
  const from=[...shown],to=[rev,un],t0=performance.now(),id=++roll;(function step(t){if(id!==roll)return;const k=still?1:1-(1-cl((t-t0)/500))**3;shown=from.map((a,i)=>mix(a,to[i],k));$('#total').textContent=nf(shown[0]);$('#units').textContent=nf(shown[1]);if(k<1)requestAnimationFrame(step)})(t0)}
function demo(){for(const d in F){const vals=d==='month'?[...Array(12).keys()]:[...new Set(R.map(r=>r[KEY[d]]))],tot=v=>R.reduce((a,r)=>a+(r[KEY[d]]===v?r.v:0),0);if(d!=='month')vals.sort((a,b)=>tot(b)-tot(a));
    bars[d]=vals.map(v=>{const b=document.createElement('button');b.type='button';b.className='bar';b.innerHTML=`<span class="t"><u></u></span><b>${label(d,v)}</b><s></s>`;b.onclick=()=>{F[d]=F[d]===v?null:v;draw()};$('#d-'+d).append(b);return[v,b]})}
  $('#reset').onclick=()=>{for(const d in F)F[d]=null;draw();bars.region[0][1].focus()};draw()}

// ---------- film and copy ----------
const vid=$('#video');$('#play').onclick=()=>{vid.controls=true;vid.play();$('.frame').classList.add('playing');vid.focus()};
$('#copy').onclick=async e=>{let ok=true;try{await navigator.clipboard.writeText($('#cmd').textContent)}catch{ok=false;getSelection().selectAllChildren($('#cmd'))}e.target.textContent=ok?'Copied':'Selected, now copy it';setTimeout(()=>e.target.textContent='Copy',2200)};

measure();new ResizeObserver(measure).observe(document.body);addEventListener('resize',measure);requestAnimationFrame(tick);
fetch('coffee-orders.csv').then(r=>r.text()).then(t=>{R=t.trim().split(/\r?\n/).slice(1).map((l,i)=>{const[d,region,product,channel,u,v]=l.split(',');return{m:+d.slice(5,7)-1,region,product,channel,u:+u,v:+v,s:REG.indexOf(region),h:hash(i)}});layout();secs[0].p=null;demo()});
