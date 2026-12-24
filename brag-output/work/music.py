import numpy as np,wave
SR=48000;DUR=41.0;N=int(SR*DUR);B=.5;rng=np.random.default_rng(3)
f=lambda m:440*2**((m-69)/12)
bus={k:np.zeros((N,2)) for k in('pad','plk','bas','drm','fx')}
def add(k,t,x,g=1,pan=0):
    i=int(round(t*SR));
    if i<0 or i>=N:return
    x=x[:N-i];a=(pan+1)*np.pi/4
    bus[k][i:i+len(x),0]+=x*g*np.cos(a)*1.41;bus[k][i:i+len(x),1]+=x*g*np.sin(a)*1.41
def T(d):return np.arange(int(d*SR))/SR
def tone(m,d,harm,dec,att=.004):
    t=T(d);x=sum(a*np.sin(2*np.pi*f(m)*n*t)*np.exp(-t*dec*(1+.5*(n-1))) for n,a in harm);x*=np.minimum(1,t/att);x*=np.minimum(1,(d-t)/.02);return x
def noise(d,lo,hi):
    n=int(d*SR);X=np.fft.rfft(rng.standard_normal(n));q=np.fft.rfftfreq(n,1/SR);X*=np.exp(-(np.maximum(0,lo-q)/(lo*.3+1))**2)*np.exp(-(np.maximum(0,q-hi)/(hi*.3))**2);x=np.fft.irfft(X,n);return x/np.abs(x).max()
CH=[(45,[57,60,64,67,71]),(41,[57,60,64,65,69]),(48,[55,60,64,67,74]),(43,[55,59,62,67,69])]
bars=21
for b in range(bars):
    t0=b*2.;r,c=CH[b%4]
    if b>=19:r,c=48,[55,60,64,67,74]
    if b==18:r,c=48,[55,60,64,67,74]
    d=2.5;t=T(d)
    lvl=.6 if b<3 else .85 if b in(7,8,9) else 1
    for i,m in enumerate(c):
        x=0
        for det in(-.06,.06):
            ph=rng.random()*6.28;x=x+sum(np.sin(2*np.pi*f(m+det)*n*t+ph*n)/n**1.9 for n in range(1,7))
        env=np.minimum(1,t/.35)*np.minimum(1,(d-t)/.5);add('pad',t0,x*env,.032*lvl,(i-2)*.35)
    # bass
    if 3<=b<18:
        pat=[(0,.7),(1.5,.4),(2.5,.4),(3,.6)] if b not in(7,8,9) else [(0,1.7)]
        for p,l in pat:add('bas',t0+p*B,tone(r-12+(12 if p==2.5 else 0),l+.1,[(1,1),(2,.45),(3,.18)],2.2,.006),.26)
    elif b>=18 and b==18:add('bas',t0,tone(36,2.5,[(1,1),(2,.4),(3,.15)],1,.006),.3)
    # pluck arpeggio, the melody motif
    if b>=1 and b<18:
        seq=[0,2,4,3,1,4,2,3]
        for s in range(8):
            if b<3 and s%2:continue
            if b in(7,8,9) and s%2:continue
            m=c[seq[s]]+12;x=tone(m,.7,[(1,1),(2,.35),(3,.12),(4,.05)],7)
            g=.075*(1.15 if s%4==0 else .85);add('plk',t0+s*.25,x,g,.45*(-1)**s);add('plk',t0+s*.25+.375,x,g*.33,-.6*(-1)**s)
    # drums
    if 3<=b<18 and b not in(7,8,9):
        for q in range(4):
            t=T(.32);k=np.sin(2*np.pi*(47*t+ (105/28)*(1-np.exp(-28*t))))*np.exp(-t*11)*np.minimum(1,t/.001);k*=np.minimum(1,(.32-t)/.02);add('drm',t0+q*B,k,.42)
            t=T(.05);h=noise(.05,7500,15000)*np.exp(-t*80);add('drm',t0+q*B+.25,h,.075,.25)
            for z in(.125,.375):add('drm',t0+q*B+z,h,.03,-.3)
            if q%2:
                t=T(.22);cl=noise(.22,1100,5200)*np.exp(-t*22);add('drm',t0+q*B,cl,.13)
    elif b in(7,8,9):
        for q in range(4):
            t=T(.05);add('drm',t0+q*B+.25,noise(.05,7500,15000)*np.exp(-t*80),.05,.25)
# final hit and short tag melody on the chord
t=T(3);add('drm',36,np.sin(2*np.pi*(45*t+3*(1-np.exp(-20*t))))*np.exp(-t*4),.5)
for i,m in enumerate([72,76,79,84]):add('plk',36+i*.25,tone(m,2.4,[(1,1),(2,.3),(3,.1)],1.9),.12,(i-1.5)*.3)
# effects, on the grid, in key
def riser(a,b,g):
    d=b-a;t=T(d);x=noise(d,500,6000)*(t/d)**2.2;add('fx',a,x,g)
def whoosh(c,g=.1):
    d=.7;t=T(d);x=noise(d,350,3200)*np.exp(-((t-.32)/.13)**2)
    i=np.linspace(-.9,.9,len(x))*-1;a=(i+1)*np.pi/4;s=int((c-.27)*SR);bus['fx'][s:s+len(x)]+=np.stack([x*np.cos(a),x*np.sin(a)],1)*g*1.41
def click(t0):
    t=T(.03);add('fx',t0,noise(.03,1800,7000)*np.exp(-t*220),.22);add('fx',t0,tone(76,.12,[(1,1)],30),.08)
seqn=lambda t0,st,ns,g=.06,dc=10:[add('fx',t0+i*st,tone(n,.45,[(1,1),(2,.25)],dc),g,(-1)**i*.45) for i,n in enumerate(ns)]
def thump(t0,g=.3):
    t=T(.5);add('drm',t0,np.sin(2*np.pi*(44*t+3.2*(1-np.exp(-26*t))))*np.exp(-t*7),g)
def tick(t0,g=.1):
    t=T(.025);add('fx',t0,noise(.025,1500,6500)*np.exp(-t*240),g,rng.random()*.4-.2)
for i in range(25):tick(.35+i*1.35/25,.07+.05*rng.random())
riser(1.2,2.5,.06);thump(2.5,.45);click(2.5)
seqn(2.75,.125,[60,64,67,69,72,74,76,79,81,84,86,88],.05,13)
whoosh(5.6,.08);thump(6.0,.2);seqn(6.0,.125,[72,76,79,84,88],.05)
for t0,ns in((9,[69,76,81]),(10,[72,76,84]),(11,[74,79,86]),(12,[76,81,88])):whoosh(t0+.05,.07);seqn(t0+.4,.05,ns,.06,8)
whoosh(13.1,.07);thump(14,.4);seqn(14.25,.0833,[81,79,76,72,69,64],.07,9)
thump(16,.2);seqn(17,.0833,[76,74,72,69,67,64,60,57],.08,8);thump(17.7,.45)
riser(18.4,20,.08);whoosh(19.3,.07);click(20);thump(20,.3)
seqn(20.05,.0833,[76,79,84],.07);whoosh(21.2,.09);seqn(21.5,.25,[72,76,79,84],.06)
whoosh(23.7,.08);click(24.5);seqn(24.6,.0625,[72,74,76,79,81],.055)
whoosh(26.2,.07);seqn(26.5,.0625,[79,76,74,72],.06);thump(26.5,.2)
whoosh(28.1,.07);seqn(29,.0833,[72,74,76,79,81,84,86,88],.04,12);seqn(29.6,.25,[69,76,81],.06,7)
whoosh(31.2,.07);seqn(32,.25,[72,76,79,84,88],.07,6)
whoosh(33.7,.09);whoosh(34.7,.06);riser(34.6,36,.08)
# sidechain
t=np.arange(N)/SR;duck=np.ones(N);on=((t>=6)&(t<14))|((t>=20)&(t<36));duck[on]=1-.42*np.exp(-((t[on]%B))*9)
bus['pad']*=duck[:,None];bus['bas']*=(.35+.65*duck)[:,None]
dry=sum(bus.values());send=bus['pad']*.45+bus['plk']*.6+bus['fx']*.45+bus['drm']*.05
L=int(2.2*SR);ti=np.arange(L)/SR;M=1<<int(np.ceil(np.log2(N+L)));wet=np.zeros((N,2))
for ch in(0,1):
    ir=rng.standard_normal(L)*np.exp(-ti*3.1);X=np.fft.rfft(ir);q=np.fft.rfftfreq(L,1/SR);ir=np.fft.irfft(X*np.exp(-(q/5200)**2)*(1-np.exp(-(q/250)**2)),L);ir/=np.sqrt((ir**2).sum())
    wet[:,ch]=np.fft.irfft(np.fft.rfft(send[:,ch],M)*np.fft.rfft(ir,M),M)[:N]
x=dry+wet*.42;x-=x.mean(0);x=np.tanh(x*1.5/np.percentile(np.abs(x),99.9)*.62)
x*=np.minimum(1,t/.02)[:,None]*np.clip((DUR-t)/1.3,0,1)[:,None]**1.3;x*=.84/np.abs(x).max()
w=wave.open('music.wav','wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((x*32767).astype('<i2').tobytes())
r=lambda a,b:20*np.log10(np.sqrt((x[int(a*SR):int(b*SR)]**2).mean()))
print([(a,round(r(a,a+2),1)) for a in range(0,41,2)])
