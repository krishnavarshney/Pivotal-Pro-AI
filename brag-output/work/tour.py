# Puts the walkthrough together: the camera eases in on each logged click and back out, with a line of text below.
#   python3 tour.py plan | when filter | still 3,20.5 | video [workers]
import cv2,json,math,sys,os,subprocess,numpy as np
from functools import lru_cache
from PIL import Image,ImageDraw,ImageFont
cv2.setNumThreads(1)
W,H,FPS=1920,1080,30
CREAM,INK,BLUE,AMBER,YELLOW,NIGHT=(244,239,228),(11,16,38),(36,80,230),(242,96,12),(255,214,90),(14,24,74)
PARTS=[('Start',BLUE,YELLOW,['start','sources']),('Explore',AMBER,CREAM,['filter','explain','found']),('Build',NIGHT,YELLOW,['build','charts','pivot','note']),
 ('Clean up',BLUE,CREAM,['rows','map','formula','join']),('Look ahead',AMBER,INK,['predict','story']),('Keep & share',NIGHT,YELLOW,['views','share','phone','update','home','help','dark','backup'])]
CARD,OPEN,END,SWAP=38,96,120,14
clamp=lambda x,a=0.,b=1.:max(a,min(b,x));io=lambda x:(lambda x:4*x**3 if x<.5 else 1-(-2*x+2)**3/2)(clamp(x));expo=lambda x:1-2**(-10*clamp(x)) if x<1 else 1;mix=lambda a,b,k:a+(b-a)*k
@lru_cache(None)
def font(px,wd=112,wt=700):
    f=ImageFont.truetype('fonts/archivo-latin-standard-normal.woff2',px);f.set_variation_by_axes([wt,wd]);return f
@lru_cache(64)
def text(s,px,color,wd=112,wt=700):
    f=font(px,wd,wt);a,b,c,d=f.getbbox(s);im=Image.new('RGBA',(c+8,int(px*1.3)),color+(0,));ImageDraw.Draw(im).text((0,int(px*.08)),s,font=f,fill=color+(255,));return np.asarray(im).astype(np.float32)
def put(dst,im,x,y,op=1.,top=None,bot=None):
    """Draws a picture with its transparency. top and bot cut it off, for letters that rise out of a line."""
    x,y=int(round(x)),int(round(y));h,w=im.shape[:2];x0,y0,x1,y1=max(0,x),max(0,y,top or 0),min(W,x+w),min(H,y+h,bot or H)
    if x1<=x0 or y1<=y0 or op<=0:return
    s=im[y0-y:y1-y,x0-x:x1-x];a=s[...,3:]/255*op;d=dst[y0:y1,x0:x1];d[...]=d*(1-a)+s[...,:3]*a
@lru_cache(None)
def ground(c):
    y,x=np.mgrid[0:H,0:W].astype(np.float32);r=np.sqrt(((x-W*.28)/W)**2+((y-H*.2)/H)**2);k=np.clip(1.12-r*.62,.5,1.12)[...,None];n=np.random.default_rng(1).normal(0,1.1,(H,W,1));return np.clip(np.array(c,np.float32)*k+n,0,255).astype(np.float32)
# ---------- the camera ----------
class Clip:
    def __init__(s,name):
        s.name=name;m=json.load(open(f'tour/{name}/mark.json'));s.n=m['n'];s.vw,s.vh=m['vp']['width'],m['vp']['height'];s.says=m['says'];s.clicks=m['clicks'];wide=(s.vw/2,s.vh/2,1.)
        ev=[('click',c['f'],c) for c in m['clicks']]+[('cam',c['f'],c) for c in m['cams']];ev.sort(key=lambda e:e[1]);mv=[];last=0
        def move(a,b,t):
            nonlocal last
            a=max(a,last);b=max(b,a+10);mv.append((a,b,t));last=b
        for i,(kind,f,c) in enumerate(ev):
            z=c.get('z',1.9);t=s.hold((c.get('cx',c['x']),c.get('cy',c['y']),z)) if z>1 else wide
            if kind=='cam':move(f,f+24,t);continue
            move(f-20,f-3,t);out=f+c.get('hold',12)
            nxt=ev[i+1] if i+1<len(ev) else None;start=(nxt[1]-20 if nxt[0]=='click' else nxt[1]) if nxt else s.n+99
            if z>1 and start>out+22:last=max(last,out);move(out,out+26,wide)
        s.mv=mv;s.wide=wide
    def hold(s,t):
        x,y,z=t;w,h=s.vw/z/2,s.vh/z/2;return(clamp(x,w,s.vw-w),clamp(y,h,s.vh-h),z)
    def cam(s,f):
        c=s.wide
        for a,b,t in s.mv:
            if f<=a:break
            k=io((f-a)/(b-a));c=(mix(c[0],t[0],k),mix(c[1],t[1],k),math.exp(mix(math.log(c[2]),math.log(t[2]),k)))
        return s.hold(c) if c[2]>1 else s.wide
    def say(s,f):
        cur=None
        for q in s.says:
            if f>=q['f']:cur=q
        return cur
@lru_cache(6)
def shot(name,i):
    im=cv2.imread(f'tour/{name}/{i:04d}.jpg');assert im is not None,(name,i);return cv2.cvtColor(im,cv2.COLOR_BGR2RGB)
@lru_cache(8)
def mask(w,h,r):
    im=Image.new('L',(w*3,h*3),0);ImageDraw.Draw(im).rounded_rectangle((0,0,w*3-1,h*3-1),r*3,fill=255);return np.asarray(im.resize((w,h),Image.LANCZOS)).astype(np.float32)[...,None]/255
@lru_cache(2)
def shadow(w,h):
    m=np.zeros((H//4,W//4),np.float32);x=(W-w)//8;y=(28+14)//4;m[y:y+h//4,x:x+w//4]=1;return cv2.resize(cv2.GaussianBlur(m,(0,0),11),(W,H))[...,None]*.42
FW,FH=1656,932;FX,FY=(W-FW)//2,26
def window(c,f):
    """The app in its frame, as the camera sees it."""
    f=int(clamp(f,0,c.n-1));im=shot(c.name,f);x,y,z=c.cam(f);s=im.shape[1]/c.vw;k=FW*2/(c.vw/z*s)
    M=np.array([[k,0,FW-x*s*k],[0,k,FH-y*s*k]],np.float32);o=cv2.warpAffine(im,M,(FW*2,FH*2),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE);o=cv2.resize(o,(FW,FH),interpolation=cv2.INTER_AREA)
    for q in c.clicks:
        t=(f-q['f']+3)/14
        if 0<=t<1:
            e=1-(1-t)**3;p=((FW/2+(q['x']-x)*k*s/2)*16,(FH/2+(q['y']-y)*k*s/2)*16);v=o.copy();cv2.circle(v,(int(p[0]),int(p[1])),int((10+52*e)*16),AMBER,int(2+8*(1-t)),cv2.LINE_AA,4);o=cv2.addWeighted(v,(1-t)*.9,o,1-(1-t)*.9,0)
    return o.astype(np.float32)
def frame_of(c,f,dst,dx=0,dy=0):
    if c.name=='phone':return phone(c,f,dst,dx,dy)
    sh=shadow(FW,FH)
    if dx or dy:sh=cv2.warpAffine(sh,np.float32([[1,0,dx],[0,1,dy]]),(W,H))[...,None]
    dst*=1-sh;o=window(c,f);a=mask(FW,FH,16);X,Y=FX+int(dx),FY+int(dy);x0,x1,y0,y1=max(0,X),min(W,X+FW),max(0,Y),min(H,Y+FH)
    if x1>x0 and y1>y0:
        q=a[y0-Y:y1-Y,x0-X:x1-X];d=dst[y0:y1,x0:x1];d[...]=d*(1-q)+o[y0-Y:y1-Y,x0-X:x1-X]*q
def phone(c,f,dst,dx,dy):
    f=int(clamp(f,0,c.n-1));im=shot(c.name,f);h=884;w=int(h*c.vw/c.vh);o=cv2.resize(im,(w,h),interpolation=cv2.INTER_AREA).astype(np.float32);X,Y=1290+int(dx),52+int(dy)
    for q,m,p in((np.full((h+28,w+28,3),16,np.float32),mask(w+28,h+28,56),14),(o,mask(w,h,44),0)):
        a=np.dstack([q,m*255]);put(dst,a,X-p,Y-p)
    for i,(t,col) in enumerate((('They need',CREAM),('no account.',YELLOW))):put(dst,text(t,150,col,118,850),120+dx,300+i*160+dy)
def caption(c,f,dst,color,dx=0):
    q=c.say(f)
    if not q:return
    l=f-q['f'];nx=min([r['f'] for r in c.says if r['f']>q['f']]+[10**6])-f;im=text(q['t'],52,color,112,680);k=expo(l/16);o=clamp((6-nx)/6)
    put(dst,im,FX+6+dx,976+(1-k)*72-o*72,1,970,1050)
def big(s,px,col,x,y,l,dst,width=None,stag=1.6,out=0,wd=120):
    """Letters that rise one after another."""
    f=font(px,wd,880)
    if width:px=int(px*width/f.getlength(s));f=font(px,wd,880)
    h=int(px*1.12)
    for i,ch in enumerate(s):
        k=expo((l-i*stag)/18);im=text(ch,px,col,wd,880)
        if ch!=' ':put(dst,im,x+f.getlength(s[:i+1])-f.getlength(ch),y+(1-k)*h-out*h*(1+i*.04),1,int(y-px*.04),int(y+h))
    return px
# ---------- the timeline ----------
T=[('open',0,OPEN,None)];n=OPEN
for pi,(name,bg,fg,clips) in enumerate(PARTS):
    T.append(('card',n,n+CARD,pi));n+=CARD
    for ci,cn in enumerate(clips):
        if not os.path.exists(f'tour/{cn}/mark.json'):print('missing',cn,file=sys.stderr);continue
        c=Clip(cn);T.append(('clip',n,n+c.n,(pi,c)));n+=c.n
T.append(('end',n,n+END,None));TOTAL=n+END
def draw(i):
    j=next(j for j,s in enumerate(T) if i<s[2]);kind,a,b,o=T[j];l=i-a
    if kind=='open':
        d=ground(INK).copy();big('See it',300,CREAM,90,150,l-4,d,1100);big('at work.',300,YELLOW,90,470,l-14,d,1740);k=expo((l-34)/20);put(d,text('Pivotal Pro AI, from a spreadsheet to a shared page',54,CREAM,108,560),98,880+(1-k)*80,1,872,960);return d
    if kind=='end':
        d=ground(BLUE).copy();big('Pivotal',330,CREAM,80,90,l,d,1760);big('Pro AI',330,YELLOW,80,480,l-8,d,1760);k=expo((l-26)/20);put(d,text('Your spreadsheet, explained.',56,CREAM,108,600),90,940+(1-k)*80,1,930,1030);put(d,text('Free for personal use',42,CREAM,108,560),1370,950+(1-k)*80,1,930,1030);return d*clamp((END-l)/14)
    if kind=='card':
        name,bg,fg,_=PARTS[o];d=ground(bg).copy()
        if l<12:
            p=draw(a-1);k=io(l/12);e=int(W*(1-k)*1.12);y=np.arange(H)[:,None];m=(np.arange(W)[None]<e-(H-y)*.12)[...,None];d=np.where(m,p,d)
        big(name,520,fg,80,300,l-6,d,1760);return d
    pi,c=o;name,bg,fg,_=PARTS[pi];prev=T[j-1];d=ground(bg).copy()
    if prev[0]=='clip' and l<SWAP:
        k=io((l+1)/SWAP);q=prev[3][1];frame_of(q,q.n-1,d,-k*W);frame_of(c,l,d,(1-k)*W)
    elif prev[0]=='card' and l<SWAP+4:
        k=expo((l+1)/(SWAP+4));nm=PARTS[pi];big(nm[0],520,nm[2],80,300,99,d,1760,out=0);frame_of(c,l,d,0,(1-k)*1010)
        if l>10:d=d
    else:frame_of(c,l,d)
    if prev[0]=='card' or l>=SWAP:caption(c,l,d,CREAM)
    # How far along the walkthrough is
    d[H-6:H,:int(W*i/TOTAL)]=fg if fg!=INK else CREAM
    return d
def work(a,b,out):
    p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-preset','medium','-crf','20','-pix_fmt','yuv420p',out],stdin=subprocess.PIPE)
    for i in range(a,b):p.stdin.write(np.clip(draw(i),0,255).astype(np.uint8).tobytes())
    p.stdin.close();p.wait()
if __name__=='__main__':
    m=sys.argv[1]
    if m=='plan':
        for k,a,b,o in T:print(k,round(a/FPS,1),round(b/FPS,1),o[1].name if k=='clip' else PARTS[o][0] if k=='card' else '')
        ev=dict(total=TOTAL/FPS,cards=[a/FPS for k,a,b,o in T if k=='card'],end=T[-1][1]/FPS,clicks=[(a+q['f'])/FPS for k,a,b,o in T if k=='clip' for q in o[1].clicks],swaps=[a/FPS for j,(k,a,b,o) in enumerate(T) if k=='clip' and T[j-1][0]=='clip'],parts=[PARTS[o][0] for k,a,b,o in T if k=='card']);json.dump(ev,open('tour.json','w'))
    elif m=='when':print(*[f'{a/FPS:.2f}-{b/FPS:.2f}' for k,a,b,o in T if k=='clip' and o[1].name==sys.argv[2]])
    elif m=='still':
        os.makedirs('ts',exist_ok=True)
        for t in sys.argv[2].split(','):Image.fromarray(np.clip(draw(int(float(t)*FPS)),0,255).astype(np.uint8)).save(f'ts/{float(t):06.1f}.jpg',quality=90)
    elif m=='video':
        import multiprocessing as mp;k=int(sys.argv[2]);e=[TOTAL*i//k for i in range(k+1)];ps=[mp.Process(target=work,args=(e[i],e[i+1],f'tv{i}.mp4')) for i in range(k)];[p.start() for p in ps];[p.join() for p in ps];assert all(p.exitcode==0 for p in ps)
        open('tv.txt','w').write(''.join(f"file 'tv{i}.mp4'\n" for i in range(k)));subprocess.run(['ffmpeg','-y','-loglevel','error','-f','concat','-i','tv.txt','-c','copy','tour-silent.mp4'],check=True);print('done',TOTAL)
