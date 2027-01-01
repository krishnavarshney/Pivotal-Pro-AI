# The pictures of the website, made from the README screenshots. python3 pictures.py <folder with c1.png ... c12.png> [docs/images] [site/img]
import sys;from PIL import Image
T=sys.argv[1];D=(sys.argv[2:3] or ['../../docs/images'])[0];S=(sys.argv[3:4] or ['../../site/img'])[0]
def save(a,b,w):
    i=Image.open(a).convert('RGB');i.resize((w,round(i.height*w/i.width)),Image.LANCZOS).save(f'{S}/{b}.webp',quality=82,method=6)
for n in('dashboard','pivot','join','map-values','predict','story'):save(f'{D}/{n}.png',n,1800)
save(f'{D}/shared-phone.png','phone',780)
for n in range(1,13):
    i=Image.open(f'{T}/c{n}.png').convert('RGB');m=6;i.crop((m,m,i.width-m,i.height-m)).resize((875,613),Image.LANCZOS).save(f'{S}/c{n}.webp',quality=82,method=6)
