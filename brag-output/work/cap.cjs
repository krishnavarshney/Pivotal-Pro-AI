const {chromium}=require('playwright');const fs=require('fs');(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:1440,height:810},deviceScaleFactor:2.5});const p=await c.newPage();
fs.rmSync('app',{recursive:true,force:true});fs.mkdirSync('app');const shot=n=>p.screenshot({path:`app/${n}.jpg`,type:'jpeg',quality:95});const pos={};const w=ms=>p.waitForTimeout(ms);
const box=async(n,l)=>{const r=await l.boundingBox();pos[n]=[r.x,r.y,r.width,r.height].map(Math.round)};const park=()=>p.mouse.move(4,700);
await p.goto('http://localhost:3300');await p.getByRole('button',{name:'Create an account'}).click();await p.fill('#name','Demo');await p.fill('#email',`d${process.pid}@example.com`);await p.fill('#password','correct horse battery');await p.getByRole('button',{name:'Create account'}).click();
await p.getByText('Start with some data').waitFor();await park();await w(700);await shot('start');await box('upload',p.getByRole('button',{name:/Upload a file/}).first());
await p.locator('input[type=file]').setInputFiles('coffee-orders.csv');await p.getByText('is ready').waitFor();await p.getByRole('button',{name:'Dismiss'}).first().click();await park();await w(1200);await shot('summary');await box('create',p.getByRole('button',{name:'Create this page'}));
await p.getByRole('button',{name:'Create this page'}).click();await park();await w(2000);await shot('page');
pos.canvas=await p.locator('canvas').evaluateAll(a=>a.map(x=>{const r=x.getBoundingClientRect();return[r.x,r.y,r.width,r.height].map(Math.round)}));
await w(1500);require('child_process').execSync('psql -q "$DB" -f cross.sql');await p.reload();await p.getByText('coffee-orders').first().waitFor();await w(1500);
if(!(await p.getByText('Units by Region').count())){await p.getByRole('button',{name:'coffee-orders',exact:true}).first().click();}await park();await w(2000);
await p.mouse.click(1000,534);await w(300);await park();await w(1500);await shot('filtered');console.log((await p.locator('main').innerText()).slice(0,300));
await p.getByRole('button',{name:'Find what changed'}).first().click();await park();await w(1500);await shot('found');await box('first',p.locator('h3,h4').filter({hasText:/fell|rose/}).first());
fs.writeFileSync('app/pos.json',JSON.stringify(pos));console.log(JSON.stringify(pos));console.log((await p.locator('main').innerText()).slice(0,700));await b.close()})().catch(e=>{console.error(e);process.exit(1)})
