// DRY=12 tries a clip quickly: one frame in twelve, into dry/.
// Records the real app as frames: its clock and its animations are stepped 1/30 s per frame. A drawn cursor follows the real mouse.
const {chromium}=require('playwright');const fs=require('fs');
exports.URL='http://localhost:3300';
// Chooses from a dropdown inside `root`: the browser's own <select>, or a button with role=combobox that opens a list. `name` is its label, or leave it out for the first one.
// Something to press by its exact name: a button, a line of a menu, a part of a switch or a tab
exports.press=(root,name)=>['menuitem','menuitemradio','menuitemcheckbox','radio','tab'].reduce((l,r)=>l.or(root.getByRole(r,{name,exact:true})),root.getByRole('button',{name,exact:true})).first();
exports.choose=async(root,label,name)=>{const p=root.page?.()??root,q='select:not([aria-hidden=true]),[role=combobox]',list=p.locator('[role=option]'),box=(name?root.getByLabel(name).and(p.locator(q)):root.locator(q)).first();await box.waitFor();
 if(await box.evaluate(e=>e.tagName==='SELECT'))return box.selectOption({label});
 await box.click();await list.and(p.getByRole('option',{name:label,exact:true})).first().click();await list.first().waitFor({state:'detached'}).catch(()=>{})};
exports.open=async(dir,{state,vp={width:1440,height:810},dpr=1.6,isMobile=false,quality=92,browser,cursor:hasCursor=true}={})=>{
 if(process.env.DRY)dir='dry/'+dir;fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
 const b=browser||await chromium.launch(),c=await b.newContext({viewport:vp,deviceScaleFactor:dpr,isMobile,hasTouch:isMobile,acceptDownloads:true,...(state?{storageState:state}:{})});
 const p=await c.newPage();p.setDefaultTimeout(9000);await p.clock.install();
 const k={p,b,c,mark:{},clicks:[],cams:[],says:[],cur:[vp.width-60,vp.height-40],n:0,press:0};const w=k.w=ms=>p.waitForTimeout(ms);
 const draw=()=>hasCursor&&p.evaluate(([x,y,s])=>{let e=document.getElementById('__c');if(!e){e=document.createElement('div');e.id='__c';e.style.cssText='position:fixed;z-index:2147483647;pointer-events:none;left:0;top:0;transform-origin:0 0;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35));view-transition-name:cursor';e.innerHTML='<svg width="30" height="34" viewBox="0 0 15 21"><path d="M1 1v17l4-3.6 2.8 6.2 2.8-1.2-2.7-6 5.3-.4z" fill="#111" stroke="#fff" stroke-width="1.2"/></svg>';document.body.appendChild(e)}e.style.transform=`translate(${x}px,${y}px) scale(${s})`},[...k.cur,1-k.press*.18]);
 k.start=async()=>{await p.clock.pauseAt(await p.evaluate(()=>Date.now()+400))};
 // No address is shown, not even the made-up one of the test account
 const frame=k.frame=async()=>{await p.clock.runFor(k.n%3?33:34);await p.evaluate(()=>{for(const a of document.getAnimations()){if(a.__t===undefined){a.__t=0;a.pause()}a.__t+=33.33;const end=a.effect?.getComputedTiming().endTime??0;if(a.__t>=end&&end!==Infinity)try{a.finish()}catch{}else a.currentTime=a.__t}});await draw();await p.evaluate(()=>{for(const e of document.querySelectorAll('p,span,div,input'))if(!e.children.length&&(e.value??e.textContent).includes?.('@example.com'))e.style.visibility='hidden'});const n=k.n++;if(!process.env.DRY||n%process.env.DRY===0)await p.screenshot({path:`${dir}/${String(n).padStart(4,'0')}.jpg`,type:'jpeg',quality})};
 k.hold=async f=>{for(let i=0;i<f;i++)await frame()};
 k.go=async(x,y,f=16)=>{const[a,d]=k.cur;for(let i=1;i<=f;i++){const q=i/f,e=q<.5?4*q**3:1-(-2*q+2)**3/2;k.cur=[a+(x-a)*e,d+(y-d)*e-Math.sin(e*Math.PI)*24];await p.mouse.move(...k.cur);await frame()}};
 // Waits until what opens stands still, so the cursor meets the middle of it
 k.mid=async l=>{await l.waitFor();for(let i=0;i<12&&await l.evaluate(e=>{for(;e;e=e.parentElement)if(e.getAnimations().some(a=>a instanceof CSSAnimation&&a.playState!=='finished'&&a.effect?.getComputedTiming().endTime!==Infinity))return true});i++)await frame();const r=await l.boundingBox();return[r.x+r.width/2,r.y+r.height/2]};
 k.click=async(l,f=14,o={})=>{const q=Array.isArray(l)?l:await k.mid(l);await k.go(...q,f);k.press=1;await frame();k.clicks.push({f:k.n,x:q[0],y:q[1],...o});await p.mouse.down({button:o.button});await frame();await p.mouse.up({button:o.button});k.press=0;const m=k.n;await w(150);return m};
 k.type=async(s,every=2)=>{for(const ch of s){await p.keyboard.type(ch);await k.hold(every)}};
 // Lets lazy code and workers finish without showing the wait
 k.until=async(l,max=60)=>{for(let i=0;i<max&&!(await l.count());i++){await p.clock.runFor(50);await w(60)}await l.first().waitFor()};
 // For the walkthrough: what the camera looks at (z 1 = the whole window), and the line of text below it
 k.look=(x,y,z=1.9)=>k.cams.push({f:k.n,x,y,z});k.wide=()=>k.cams.push({f:k.n,x:vp.width/2,y:vp.height/2,z:1});k.say=t=>k.says.push({f:k.n,t});
 k.B=x=>exports.press(p,x);
 k.page=async x=>{await k.B(x).click();await p.mouse.move(...k.cur);await w(2500)};
 k.end=async()=>{fs.writeFileSync(`${dir}/mark.json`,JSON.stringify({n:k.n,mark:k.mark,clicks:k.clicks,cams:k.cams,says:k.says,vp}));await c.close();if(!browser)await b.close()};
 return k};
