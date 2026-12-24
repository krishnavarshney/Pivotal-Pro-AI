# Turns still photos into camera moves: a hand-placed depth map gives parallax, 10 sub-frames give motion blur, steam is drawn on top.
# python3 photo.py a|b|c   writes foot/<slot>/000.jpg ...
import cv2,numpy as np,os,sys
W,H,N=1920,1080,10
cv2.setNumThreads(1)
def load(n):
    i=cv2.imread(f'photo/{n}.jpg').astype(np.float32)/255;h,w=i.shape[:2]
    y,x=np.mgrid[0:h,0:w].astype(np.float32);return i,x/w,y/h
ell=lambda x,y,cx,cy,rx,ry,s=.25:np.clip((1+s-np.sqrt(((x-cx)/rx)**2+((y-cy)/ry)**2))/s,0,1)
soft=lambda d,k:cv2.GaussianBlur(d,(0,0),k)
D={'grinder':lambda x,y:soft(.15+.55*y+.4*(x<.2)*(y<.75),70),
   'cup':lambda x,y:soft(np.maximum(y*.45,np.maximum(ell(x,y,.39,.6,.31,.33)*.6,ell(x,y,.40,.42,.22,.30)*.95)),40),
   'beans':lambda x,y:soft((y**1.4),30),
   'heart':lambda x,y:soft(np.maximum(y*.3,np.maximum(ell(x,y,.52,.8,.45,.3)*.55,ell(x,y,.52,.45,.27,.36)*.95)),40)}
GX,GY=np.meshgrid(np.linspace(-.5,.5,W,dtype=np.float32),np.linspace(-.5,.5,H,dtype=np.float32))
def view(img,dep,cx,cy,w,rot,px,py,zoom):
    """window centred at cx,cy (0..1) and w wide; near things (depth 1) move by px,py and grow by zoom"""
    ih,iw=img.shape[:2];c,s=np.cos(rot),np.sin(rot);X=GX*w*iw;Y=GY*w*iw*H/W
    x0=cx*iw+c*X-s*Y;y0=cy*ih+s*X+c*Y
    x0,y0=x0.astype(np.float32),y0.astype(np.float32);d=cv2.remap(dep.astype(np.float32),x0,y0,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)-.4
    x=x0-d*(px*iw+(x0-cx*iw)*zoom);y=y0-d*(py*iw+(y0-cy*ih)*zoom)
    return cv2.remap(img,x.astype(np.float32),y.astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT)
rng=np.random.default_rng(4)
def R(m,x,y):return cv2.remap(m,x.astype(np.float32),y.astype(np.float32),cv2.INTER_LINEAR)
def noise(n):
    o=np.zeros((540,960),np.float32)
    for k,a in((5,1),(10,.55),(22,.3)):o+=a*cv2.resize(rng.random((k*2,k)).astype(np.float32),(960,540),interpolation=cv2.INTER_CUBIC)
    return (o-o.min())/(o.max()-o.min())
NS=[noise(i) for i in range(3)]
def steam(f,cx,cy,rx,h,t,a):
    """rising steam above cx,cy in screen pixels"""
    y,x=np.mgrid[0:540,0:960].astype(np.float32);x*=2;y*=2
    up=np.clip((cy-y)/h,0,1);wx=(R(NS[0],(x*.35)%959,(y*.4+t*130)%539)-.5)*260*up
    n=R(NS[1],((x+wx)*.55)%959,(y*.22+t*95)%539)*R(NS[2],((x+wx)*.4+200)%959,(y*.3+t*150)%539)
    m=np.exp(-((x+wx*.6-cx)/(rx*(1+up*.5)))**2)*np.clip((cy-y)/70,0,1)*(1-up)**1.2
    m=cv2.resize(soft(np.clip(n*3.4-.45,0,1)*m,5),(W,H))[...,None]*a
    return 1-(1-f)*(1-m*np.array([.86,.95,1.],np.float32))
io=lambda x:x*x*(3-2*x);mix=lambda a,b,k:a+(b-a)*k
S={}
def shot(n):
    if n not in S:i,x,y=load(n);S[n]=(i,D[n](x,y))
    return S[n]
def a(t):   # 0-1 s the grinder, whip, 1-2 s the cup
    w=max(0,(t-.86)/.14) if t<1 else -max(0,1-(t-1)/.2)
    if t<1:return view(*shot('grinder'),.46+.55*w**3,.5+.0*t,mix(.80,.66,t),mix(-.03,.02,t),mix(-.05,.05,t),.0,mix(0,.18,t))
    k=t-1;f=view(*shot('cup'),.45+.32*abs(w)**3,.47,mix(.78,.70,k),mix(.035,-.005,k),mix(.05,-.04,k),.0,mix(0,.2,k))
    return f
def b(t):   # travel over the beans
    k=t/2;return view(*shot('beans'),mix(.40,.60,k),mix(.56,.44,k),mix(.50,.66,io(k)),mix(-.10,.05,k),mix(.05,-.05,k),mix(.04,-.03,k),mix(.2,0,k))
def c(t):   # slow push into the heart
    k=t/3;return view(*shot('heart'),mix(.40,.42,k),mix(.44,.41,k),mix(.80,.70,k),mix(.02,-.015,k),mix(.035,-.035,k),mix(.01,-.01,k),mix(0,.16,k))
fn,n={'a':(a,60),'b':(b,60),'c':(c,90)}[sys.argv[1]];one=sys.argv[2:]
os.makedirs(f'foot/{sys.argv[1]}',exist_ok=True)
for i in (map(int,one) if one else range(n)):
    t=i/30;M=60 if sys.argv[1]=='a' and 25<=i<36 else N
    f=sum(fn(min((i+.5*j/M)/30,(n-.01)/30) if not(sys.argv[1]=='a' and i==29) else min((i+.5*j/M)/30,.999))**2.2 for j in range(M))/M;f=f**(1/2.2)
    if sys.argv[1]=='a' and t>=1:f=steam(f,820,430,230,430,t,.9)
    if sys.argv[1]=='c':f=steam(f,1290,560,330,560,t+3,1.)
    cv2.imwrite(f'foot/{sys.argv[1]}/{i:03}.jpg',np.clip(f*255,0,255).astype(np.uint8),[1,95])
