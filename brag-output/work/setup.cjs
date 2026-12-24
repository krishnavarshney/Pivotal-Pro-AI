// Fills the demo workspace once and keeps the sign-in for the recordings
const {chromium}=require('playwright');const {execFileSync}=require('child_process');const os=process.env.STATE;(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:1440,height:810}});const p=await c.newPage();
await p.goto('http://localhost:3300');await p.getByRole('button',{name:'Create an account'}).click();await p.fill('#name','Demo');await p.fill('#email','r'+Date.now()+'@example.com');await p.fill('#password','a long password');await p.getByRole('button',{name:'Create account'}).click();
await p.locator('input[type=file]').setInputFiles('coffee-orders.csv');await p.getByRole('button',{name:'Create this page'}).click();await p.waitForTimeout(3500);
execFileSync('psql',['postgresql://pivotal:pivotal@localhost:5432/brag_rec','-qc',`update "Widget" set configuration=configuration||'{"chartType":"Bar"}' where configuration->>'chartType'='Line'`]);
console.log(execFileSync('python3',['wall.py']).toString().length,execFileSync('python3',['feat.py']).toString());await c.storageState({path:os});await b.close()})().catch(e=>{console.error(e);process.exit(1)})
