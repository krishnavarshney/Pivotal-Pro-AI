// The whole film is a function of time. 120 beats a minute: a beat is 0.5 s.
const CUT={foot1:0,foot2:2,hall:4,crash:7,why:8.5,drop:10.5,page:12.5,click:15,hit:16,hit2:18,found:19,south:21.5,note:23.5,rows:27,pivot:30,join:32,map:34,fore:36,pres:38,wall:40,views:44.5,share:47,dark:50.5,know:53,end:56},DUR=61,FPS=30;
const C={cream:'#f3efe4',ink:'#0b1026',blue:'#2450e6',red:'#e2452b',amber:'#f2600c',yellow:'#ffd65a',sky:'#9db4ff'};
const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),P=(t,a,b)=>cl((t-a)/(b-a)),mix=(a,b,k)=>a+(b-a)*k;
const out=k=>1-(1-k)**4,inn=k=>k**4,io=k=>k<.5?8*k**4:1-(-2*k+2)**4/2,expo=k=>k>=1?1:1-2**(-10*k),back=k=>1+2.2*(k-1)**3+1.2*(k-1)**2;
const hash=i=>{const x=Math.sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x)};const V=(x,y,z)=>new THREE.Vector3(x,y,z);
// keyframes: [[t,value,ease]...], value a number or a list
const key=(t,ks)=>{if(t<=ks[0][0])return ks[0][1];for(let i=1;i<ks.length;i++)if(t<ks[i][0]){const k=(ks[i][2]||io)(P(t,ks[i-1][0],ks[i][0])),a=ks[i-1][1],b=ks[i][1];return Array.isArray(a)?a.map((v,j)=>mix(v,b[j],k)):mix(a,b,k)}return ks[ks.length-1][1]};
const $=id=>document.getElementById(id);
// ---------- text ----------
const shots=[];const shot=(a,b,o)=>{for(const n of['bg','fg']){const d=o['$'+n]=document.createElement('div');d.className='s';$(n).appendChild(d)}Object.assign(o,{t0:a,t1:b});o.make?.(o);shots.push(o);return o};
const type=(p,s,x,y,px,css='')=>{const e=document.createElement('div');e.className='t';e.style.cssText=`left:${x}px;top:${y}px;font-size:${px}px;${css}`;e.L=[...s].map(c=>{const i=document.createElement('i');i.textContent=c===' '?'\u00a0':c;e.appendChild(i);return i});p.appendChild(e);return e};
const sub=(p,h,x,y,px,css='')=>{const e=document.createElement('div');e.className='sub';e.style.cssText=`left:${x}px;top:${y}px;font-size:${px}px;${css}`;e.innerHTML=h;p.appendChild(e);return e};
const box=(p,css)=>{const e=document.createElement('div');e.style.cssText='position:absolute;'+css;p.appendChild(e);return e};
const FIT=[];const fit=(e,w,px)=>{FIT.push([e,w,px]);wd(e,w);return e};const doFit=()=>{for(const s of document.querySelectorAll('.s'))s.style.display='block';for(const[e,w,px]of FIT){wd(e,w);e.style.fontSize='100px';const o=e.style.transform;e.style.transform='none';const q=e.getBoundingClientRect().width;e.style.transform=o;e.style.fontSize=100*px/q+'px'}};
const wd=(e,w)=>e.style.fontStretch=w.toFixed(2)+'%';
const rise=(e,t,a,b,st=.03,d=.55)=>{e.classList.add('m');e.L.forEach((l,i)=>{const k=expo(P(t,a+i*st,a+i*st+d)),o=inn(P(t,b+i*st*.4,b+i*st*.4+.25));l.style.transform=`translateY(${(1-k)*115-o*115}%)`});e.style.visibility=t<a||t>b+.6?'hidden':'visible'};
// ---------- recordings ----------
const cache=new Map();async function img(u){if(!cache.has(u)){if(cache.size>16)cache.delete(cache.keys().next().value);const i=new Image();i.src=u;await i.decode().catch(()=>{throw Error('missing '+u)});cache.set(u,i)}return cache.get(u)}
const rec=(c,n)=>img(`rec/${c}/${String(Math.round(n)).padStart(4,'0')}.jpg`),foot=(c,n)=>img(`foot/${c}/${String(Math.round(n)).padStart(3,'0')}.jpg`);
// ---------- 3D ----------
const R=new THREE.WebGLRenderer({canvas:$('gl'),alpha:true,antialias:false,preserveDrawingBuffer:true,premultipliedAlpha:true});R.setSize(1920,1080,false);R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFShadowMap;R.setClearColor(0,0);R.toneMapping=THREE.NoToneMapping;
const S=new THREE.Scene(),cam=new THREE.PerspectiveCamera(30,16/9,.05,200);
const HF={type:THREE.HalfFloatType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter};const RT=new THREE.WebGLRenderTarget(1920,1080,HF),AC=new THREE.WebGLRenderTarget(1920,1080,{...HF,type:THREE.FloatType,depthBuffer:false});
const quad=(frag,u,o)=>{const s=new THREE.Scene(),m=new THREE.ShaderMaterial({uniforms:u,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 v;'+frag,depthTest:false,depthWrite:false,toneMapped:false,...o});const q=new THREE.Mesh(new THREE.PlaneGeometry(2,2),m);q.frustumCulled=false;s.add(q);s.u=u;return s};
const OC=new THREE.Camera();
const addQ=quad('uniform sampler2D a;uniform float w;void main(){gl_FragColor=texture2D(a,v)*w;}',{a:{value:RT.texture},w:{value:1}},{blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneFactor,transparent:true});
const outQ=quad(`uniform sampler2D a;uniform float film;vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}vec3 enc(vec3 c){return mix(c*12.92,1.055*pow(max(c,vec3(0)),vec3(1./2.4))-.055,step(.0031308,c));}
void main(){vec4 c=texture2D(a,v);vec3 rgb=c.a>.0001?c.rgb/c.a:vec3(0);rgb=mix(clamp(rgb,0.,1.),aces(rgb),film);gl_FragColor=vec4(enc(rgb)*c.a,c.a);}`,{a:{value:AC.texture},film:{value:0}},{blending:THREE.NoBlending});
const pm=new THREE.PMREMGenerator(R);const ENV=pm.fromScene(new THREE.RoomEnvironment(),.04).texture;
const G={};const group=n=>{const g=G[n]=new THREE.Group();g.visible=false;S.add(g);return g};
// A screen that floats: the recording on the front, a thin body, a soft shadow
const tex=()=>{const t=new THREE.Texture();t.colorSpace=THREE.SRGBColorSpace;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.anisotropy=4;return t};const TX=tex(),WX=tex();
const rr=(w,h,r)=>{const s=new THREE.Shape(),x=-w/2,y=-h/2;s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.absarc(x+w-r,y+r,r,-Math.PI/2,0);s.lineTo(x+w,y+h-r);s.absarc(x+w-r,y+h-r,r,0,Math.PI/2);s.lineTo(x+r,y+h);s.absarc(x+r,y+h-r,r,Math.PI/2,Math.PI);s.lineTo(x,y+r);s.absarc(x+r,y+r,r,Math.PI,1.5*Math.PI);return s};
const plate=(w,h,r,u=[0,0,1,1],map=TX)=>{const g=new THREE.ShapeGeometry(rr(w,h,r),10),p=g.attributes.position,q=g.attributes.uv;for(let i=0;i<p.count;i++)q.setXY(i,mix(u[0],u[2],p.getX(i)/w+.5),mix(u[1],u[3],p.getY(i)/h+.5));return new THREE.Mesh(g,new THREE.MeshBasicMaterial({map,toneMapped:false,side:THREE.FrontSide}))};
const shadeTex=(()=>{const c=document.createElement('canvas');c.width=512;c.height=320;const g=c.getContext('2d');g.filter='blur(34px)';g.fillStyle='#000';g.beginPath();g.roundRect(90,80,332,160,20);g.fill();return new THREE.CanvasTexture(c)})();
const shadow=(w,h,o=.5)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w*512/332,h*320/160),new THREE.MeshBasicMaterial({map:shadeTex,transparent:true,opacity:o,depthWrite:false,color:0x050a1c}));m.renderOrder=-1;return m};
const body=(w,h,r,d=.12,c=0xdfe3ec)=>{const g=new THREE.ExtrudeGeometry(rr(w+.06,h+.06,r+.03),{depth:d,bevelEnabled:true,bevelSize:.02,bevelThickness:.02,bevelSegments:3});const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:c,roughness:.35,metalness:.5,envMap:ENV,envMapIntensity:.9}));m.position.z=-d-.03;return m};
{const g=group('screen');const f=plate(8,4.5,.14);g.add(body(8,4.5,.14),f);const sh=shadow(8,4.5,.55);sh.position.set(.3,-.7,-1.6);g.add(sh);G.face=f;G.sh=sh}
{const g=group('halves');for(const s of[-1,1]){const h=new THREE.Group(),f=plate(4,4.5,.1,s<0?[0,0,.5,1]:[.5,0,1,1]);h.add(body(4,4.5,.1),f);const sh=shadow(4,4.5,.45);sh.position.set(.2,-.6,-1.2);h.add(sh);g.add(h)}}
{const g=group('tiles');const nx=8,ny=5;for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const w=8/nx,h=4.5/ny,m=plate(w+.002,h+.002,.001,[.058+.884*x/nx,.076+.85*y/ny,.058+.884*(x+1)/nx,.076+.85*(y+1)/ny]);const b=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:0x2450e6}));b.rotation.y=Math.PI;const t=new THREE.Group();t.add(m,b);t.position.set(-4+w*(x+.5),-2.25+h*(y+.5),0);t.k=(x+(ny-1-y))/(nx+ny);g.add(t)}}
{const g=group('wall');for(let i=0;i<18;i++){const x=[280,742,1204][i%3],y=118+320*Math.floor(i/3),c=new THREE.Group(),f=plate(3.6,2.48,.1,[(x-1)/1680,1-(y+311)/2080,(x+453)/1680,1-(y-1)/2080],WX);const sh=shadow(3.6,2.48,.4);sh.position.set(.15,-.35,-.7);c.add(body(3.6,2.48,.1,.06),f,sh);g.add(c)}}
// A table that turns tile by tile: the old one on the back, the new one on the front
const TB=tex(),PX=tex(),VX=[tex(),tex(),tex()];
{const g=group('flip'),nx=12,ny=6,u=[.4695,.325,1,.921],W=8,H=5.06;for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const w=W/nx,h=H/ny,q=(a,b)=>[mix(u[0],u[2],a/nx),mix(u[1],u[3],b/ny)],[a0,b0]=q(x,y),[a1,b1]=q(x+1,y+1),m=plate(w+.002,h+.002,.001,[a0,b0,a1,b1]),b=plate(w+.002,h+.002,.001,[a0,b0,a1,b1],TB);b.rotation.y=Math.PI;const t=new THREE.Group();t.add(m,b);t.position.set(-W/2+w*(x+.5),-H/2+h*(y+.5),0);t.k=(x/nx+(ny-1-y)/ny)/2;g.add(t)}const sh=shadow(8,5,.45);sh.position.set(.2,-.6,-1.4);g.add(sh);G.fsh=sh}
{const g=group('deck');for(let i=0;i<3;i++){const c=new THREE.Group(),sh=shadow(8,4.5,.5);sh.position.set(.2,-.5,-.35);c.add(body(8,4.5,.14,.05),plate(8,4.5,.14,[0,0,1,1],VX[i]),sh);g.add(c)}}
{const g=group('phone');const sh=shadow(2,4.2,.6);sh.position.set(.25,-.5,-.9);g.add(body(2,4.26,.26,.16,0x10131c),plate(1.9,1.9*844/390,.2,[0,0,1,1],PX),sh)}
// The hall: one tower a month, height is the real revenue
const REV=[26486,26659,34115,27403,31709,40135,43236,46786,41199,36816,42190,26905],MON='JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' '),HS=1/7000,BX=i=>(i-5.5)*2.1;
{const g=group('hall');const env=pm.fromScene(new THREE.RoomEnvironment(),.04).texture;
 const mk=(c,e=.0)=>new THREE.MeshPhysicalMaterial({color:c,roughness:.38,metalness:.05,clearcoat:.6,clearcoatRoughness:.3,envMap:env,envMapIntensity:.14,emissive:c,emissiveIntensity:e});
 const mat=mk(0x1f4be0,.05),red=mk(0xe03a20,.25);G.bars=REV.map((v,i)=>{const m=new THREE.Mesh(new THREE.RoundedBoxGeometry(1.35,1,1.35,3,.03),i===11?red:mat);m.castShadow=m.receiveShadow=true;const r=new THREE.Mesh(m.geometry,m.material);g.add(m,r);return[m,r]});G.redMat=red;
 const fl=new THREE.Mesh(new THREE.PlaneGeometry(120,46),new THREE.MeshStandardMaterial({color:0x14100c,roughness:.6,transparent:true,opacity:.86,envMap:env,envMapIntensity:.06}));fl.rotation.x=-Math.PI/2;fl.receiveShadow=true;g.add(fl);
 const L=new THREE.DirectionalLight(0xffdcb0,3.4);L.position.set(-14,17,12);L.target.position.set(2,0,0);L.castShadow=true;L.shadow.mapSize.set(2048,2048);Object.assign(L.shadow.camera,{left:-20,right:20,top:16,bottom:-10,near:1,far:60});L.shadow.bias=-.0004;L.shadow.normalBias=.03;g.add(L,L.target);
 const w=new THREE.PointLight(0xff8a3c,160,40,1.6);w.position.set(-6,7,-10);const w2=new THREE.PointLight(0xffb070,220,46,1.6);w2.position.set(10,9,-10.5);g.add(w,w2);G.hot=new THREE.PointLight(0xff3a1c,0,22,1.7);G.hot.position.set(BX(11)+.6,2,3);g.add(G.hot);
 MON.forEach((s,i)=>{const c=document.createElement('canvas');c.width=256;c.height=128;const q=c.getContext('2d');q.font='900 104px A';q.textAlign='center';q.fillStyle=i===11?'#ff5a3c':'#f3e4cc';q.fillText(s,128,102);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const m=new THREE.Mesh(new THREE.PlaneGeometry(1.7,.85),new THREE.MeshBasicMaterial({map:t,transparent:true,opacity:.92}));m.rotation.x=-Math.PI/2;m.position.set(BX(i),.02,1.75);g.add(m);(G.mon??=[]).push(m)});
 const n=500,pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3));const pt=document.createElement('canvas');pt.width=pt.height=64;const q=pt.getContext('2d'),gr=q.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(1,'rgba(255,255,255,0)');q.fillStyle=gr;q.fillRect(0,0,64,64);G.dust=new THREE.Points(pg,new THREE.PointsMaterial({size:.16,map:new THREE.CanvasTexture(pt),color:0xffc9a0,transparent:true,opacity:.5,depthWrite:false,blending:THREE.AdditiveBlending}));G.dust.frustumCulled=false;g.add(G.dust)}
const decH=t=>{const k=P(t,CUT.crash-.32,CUT.crash);return mix(REV[10]*HS*1.02,REV[11]*HS,k**2.6)};
function hall(t){G.bars.forEach(([m,r],i)=>{const u=out(P(t,CUT.hall-.4+i*.05,CUT.hall+.9+i*.09)),h=(i===11?decH(t):REV[i]*HS)*Math.max(.01,u);m.scale.y=h;m.position.set(BX(i),h/2,0);r.scale.y=h;r.position.set(BX(i),-h/2-.005,0)});
 const hot=P(t,CUT.crash-.3,CUT.crash);G.redMat.color.set(0x1f4be0).lerp(new THREE.Color(0xe03a20),hot);G.redMat.emissive.copy(G.redMat.color);G.redMat.emissiveIntensity=.03+hot*.5;G.hot.intensity=hot*170;
 const a=G.dust.geometry.attributes.position,d=t-CUT.crash;for(let i=0;i<a.count;i++){if(i<260){const s=Math.max(0,d),an=hash(i)*6.283,v=(1+hash(i+9)*5)*(1-Math.exp(-2.6*s))/2.6*1.6;a.setXYZ(i,d<0?999:BX(11)+Math.cos(an)*(.7+v),d<0?-99:.05+hash(i+4)*2.4*(1-Math.exp(-2*s))*(1-hash(i+2)*.6),Math.sin(an)*(.7+v))}else a.setXYZ(i,(hash(i)-.5)*30+Math.sin(t*.3+i)*.3,hash(i+1)*9,(hash(i+2)-.5)*14+t*.12)}a.needsUpdate=true}
const shake=(t,at,amp,d=.5)=>{const k=t-at;if(k<0||k>d)return[0,0];const e=amp*(1-k/d)**2;return[Math.sin(k*71)*e,Math.cos(k*93)*e]};
// camera: position, target, lens, focus point, aperture
function look(p,q,fov,ap,foc,roll=0){cam.position.set(...p);cam.up.set(Math.sin(roll),Math.cos(roll),0);cam.lookAt(...q);cam.fov=fov;cam.ap=ap;cam.foc=foc?V(...foc):V(...q);cam.updateProjectionMatrix();cam.updateMatrixWorld()}
const disc=(i,n)=>{const r=Math.sqrt((i+.5)/n),a=i*2.39996;return[r*Math.cos(a),r*Math.sin(a)]};
function draw3D(t,s,n){for(const g of['screen','halves','tiles','wall','hall','flip','deck','phone'])G[g].visible=s.use?.includes(g)??false;R.setRenderTarget(AC);R.clear();const film=s.film?1:0;
 for(let i=0;i<n;i++){const tt=t+(n>1?((i+.5)/n-.5)*(1/FPS)*.55:0);s.gl(tt,tt-s.t0);const[dx,dy]=disc(i,n),[jx,jy]=[(i+.5)/n-.5,hash(i*7+1)-.5];const x=V(1,0,0).applyQuaternion(cam.quaternion),y=V(0,1,0).applyQuaternion(cam.quaternion),z=V(0,0,-1).applyQuaternion(cam.quaternion);
  const F=cam.foc.clone().sub(cam.position).dot(z),c=cam.position.clone().addScaledVector(z,F);cam.position.addScaledVector(x,dx*cam.ap).addScaledVector(y,dy*cam.ap);cam.up.copy(y);cam.lookAt(c);cam.setViewOffset(1920,1080,jx,jy,1920,1080);cam.updateMatrixWorld();
  R.setRenderTarget(RT);R.clear();R.render(S,cam);R.setRenderTarget(AC);R.autoClear=false;addQ.u.w.value=1/n;R.render(addQ,OC);R.autoClear=true;cam.clearViewOffset()}
 R.setRenderTarget(null);outQ.u.film.value=film;R.render(outQ,OC)}
// A texture keeps the size of its first picture, so another size needs a new one
const setTex=(T,i)=>{if(T.image!==i){const q=i.width+'x'+i.height;if(T.q!==q){T.dispose();T.q=q}T.image=i;T.needsUpdate=true}};
