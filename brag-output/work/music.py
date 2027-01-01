import numpy as np,wave
SR=48000;DUR=61.0;N=int(SR*DUR);B=.5;rng=np.random.default_rng(3)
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
S=lambda t:'warm' if t<4 else 'dread' if t<7 else 'void' if t<10.5 else 'light' if t<16 else 'full' if t<21.5 else 'void' if t<23.5 else 'full' if t<40 else 'air' if t<43 else 'full' if t<50.5 else 'air' if t<53 else 'warm' if t<56 else 'full' if t<59 else 'end'
def kick(t0,g=.42):
    t=T(.32);k=np.sin(2*np.pi*(47*t+(105/28)*(1-np.exp(-28*t))))*np.exp(-t*11)*np.minimum(1,t/.001);k*=np.minimum(1,(.32-t)/.02);add('drm',t0,k,g)
def hat(t0,g):
    t=T(.05);add('drm',t0,noise(.05,7500,15000)*np.exp(-t*80),g,.25)
def clap(t0,g=.13):
    t=T(.22);add('drm',t0,noise(.22,1100,5200)*np.exp(-t*22),g)
def boom(t0,g=.7,d=2.6):
    t=T(d);add('drm',t0,np.sin(2*np.pi*(31*t+6*(1-np.exp(-14*t))))*np.exp(-t*1.9)*np.minimum(1,(d-t)/.1),g);add('fx',t0,noise(.9,120,2400)*np.exp(-T(.9)*6),g*.42)
def braam(t0,root,g=.11,d=1.9):
    t=T(d);x=0
    for det in(-.12,0,.11,12.05,7.02):
        for n in range(1,12):x=x+np.sin(2*np.pi*f(root+det)*n*t+n*det*9)/n**1.05*np.minimum(1,np.exp(-(n-1)*t*1.3)*1.6)*(.5 if det>1 else 1)
    add('fx',t0,np.tanh(x*.7)*np.minimum(1,t/.012)*np.exp(-t*1.7)*np.minimum(1,(d-t)/.2),g)
def riser(a,b,g):
    d=b-a;t=T(d);add('fx',a,noise(d,500,6500)*(t/d)**2.4,g);add('fx',a,np.sin(2*np.pi*np.cumsum(110*2**(2*(t/d)**1.6))/SR)*(t/d)**2,g*.35)
def whoosh(c,g=.1):
    d=.7;t=T(d);x=noise(d,350,3400)*np.exp(-((t-.32)/.12)**2);a=(1-2*t/d+1)*np.pi/4;s=int((c-.27)*SR);bus['fx'][s:s+len(x)]+=np.stack([x*np.cos(a),x*np.sin(a)],1)*g*1.41
def click(t0):
    t=T(.03);add('fx',t0,noise(.03,1800,7000)*np.exp(-t*220),.24)
def run(t0,st,ns,g=.06,dc=10):
    for i,n in enumerate(ns):add('fx',t0+i*st,tone(n,.45,[(1,1),(2,.25)],dc),g,(-1)**i*.45)
for b in range(31):
    t0=b*2.;r,c=CH[b%4]
    if b>=28:r,c=CH[2]
    s=S(t0+.01);d=2.5;t=T(d)
    lv={'warm':.9,'dread':.5,'void':0,'light':.8,'full':1,'air':1.1,'end':1}[s]
    if t0 in(6,8):lv=0
    for i,mm in enumerate(c):
        x=0
        for det in(-.06,.06):
            ph=rng.random()*6.28;x=x+sum(np.sin(2*np.pi*f(mm+det)*n*t+ph*n)/n**(1.75 if s=='full' else 2.1) for n in range(1,8))
        add('pad',t0,x*np.minimum(1,t/.3)*np.minimum(1,(d-t)/.5),.032*lv,(i-2)*.35)
    for q in range(16):
        u=t0+q*.125;s=S(u+.001);beat=q%4==0
        if s in('light','full') :
            if beat:kick(u,.44 if s=='full' else .3)
            if q%4==2:hat(u,.08)
            elif s=='full' and q%2:hat(u,.035)
            if s=='full' and q%8==4:clap(u,.15)
            if s=='full' and q in(0,3,6,10,12,14):add('bas',u,tone(r-12+(12 if q in(6,14) else 0),.3,[(1,1),(2,.5),(3,.25),(4,.1)],4,.005),.27)
            elif s=='light' and q in(0,6,10):add('bas',u,tone(r-12,.5,[(1,1),(2,.4)],2.5,.006),.22)
        if s in('light','full','air') and q%2==0:
            mm=c[[0,2,4,3,1,4,2,3][q//2]]+12;x=tone(mm,.7,[(1,1),(2,.35),(3,.12)],7);add('plk',u,x,.075,.45*(-1)**(q//2));add('plk',u+.375,x,.025,-.6*(-1)**(q//2))
        if s=='warm' and q in(0,3,6,10):add('plk',u,tone(c[[2,4,3,1][(0,3,6,10).index(q)]]+12,1.8,[(1,1),(2,.3),(3,.08)],2.3),.12,(-1)**q*.25)
# dread: a heartbeat that speeds up
for u in(4,4.25,5,5.25,5.75,6,6.25,6.5):
    t=T(.35);add('drm',u,np.sin(2*np.pi*(41*t+1.6*(1-np.exp(-24*t))))*np.exp(-t*9),.5)
t=T(3);add('pad',4,sum(np.sin(2*np.pi*f(33+k)*t) for k in(0,.09,7.04))*np.minimum(1,t/1.5),.07)
riser(4.6,6.95,.13);boom(7,.95,1.6);braam(7,33,.13,1.45)
for i,u in enumerate((8.5,8.75,9,9.25)):boom(u,.42,.5);braam(u,[33,36,33,40][i],.07,.24)
boom(9.5,.6,1);braam(9.5,33,.1,1);riser(9.7,10.5,.1);whoosh(10.5,.1)
click(11.65);run(11.7,.0625,[72,76,79,84],.05);click(12.35);whoosh(12.5,.09);run(13,.125,[72,74,76,79,81,84,88,91],.045)
whoosh(15.2,.08);riser(15,16,.09);click(16);boom(16,.5,1.2);whoosh(17,.09);click(18);run(18.03,.0833,[76,79,84],.07)
whoosh(19.05,.1);run(19.6,.125,[72,76,79,84,88],.06)
boom(21.5,.85,1.6);braam(21.5,33,.13,1.0);run(22.4,.05,[79,76,74,72,69,67,64,62,60,57,55],.05,14);boom(23,.5,.5);riser(22.6,23.5,.09)
for u in(23.5,27,30,32,34,36,38,40):whoosh(u+.05,.11);boom(u,.3,.8)
boom(32.5,.5,.8);click(32.5)
# the note is typed, the tiles turn, three views land, the link arrives, the lights go out
click(24.1);click(24.6)
for i in range(14):click(24.95+i*.055)
click(25.75);run(26.2,.0625,[72,76,79,84],.06)
for i in range(16):add('fx',28.05+i*.06,tone(57+[0,3,5,7,10][i%5]+12*(i//5),.25,[(1,1),(2,.2)],14),.05,(-1)**i*.5)
run(28.9,.0625,[76,81,84,88],.06)
for i in range(3):whoosh(44.65+i*.5,.11);boom(44.85+i*.5,.32,.6);run(44.85+i*.5,.05,[69+i*3,76+i*3],.06)
whoosh(47.05,.1);click(47.75);boom(48.6,.4,.9);run(48.65,.0833,[76,79,84,88],.07)
whoosh(50.55,.08);click(51.5);boom(51.5,.7,2.2);braam(51.5,33,.07,1.5)
for i in range(13):add('fx',34.1+i*.045,tone(60+[0,3,5,7,10][i%5]+12*(i//5),.2,[(1,1)],18),.05,(-1)**i*.5)
run(36.7,.125,[69,72,76,79,81,84,88],.055,7)
riser(41.5,43,.12);boom(43,.8,1.8);braam(43,36,.1,1.4);run(43,.04,[60,64,67,72,76,79,84,88],.05,8)
riser(54.8,56,.08);boom(56,.85,2.6);braam(56,36,.08,1.8);boom(59,.5,1.9)
for i,mm in enumerate([72,76,79,84]):add('plk',59+i*.125,tone(mm,1.8,[(1,1),(2,.3),(3,.1)],1.9),.12,(i-1.5)*.3)
# sidechain
t=np.arange(N)/SR;duck=np.ones(N);on=((t>=16)&(t<21.5))|((t>=23.5)&(t<40))|((t>=43)&(t<50.5))|((t>=56)&(t<59));duck[on]=1-.42*np.exp(-((t[on]%B))*9)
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
print([(a,float(round(r(a,a+2),1))) for a in range(0,61,2)])
