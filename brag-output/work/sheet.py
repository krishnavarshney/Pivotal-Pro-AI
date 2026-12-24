import sys
from PIL import Image
fs=sys.argv[3:];n=int(sys.argv[2]);w=1920//n;h=w*9//16;S=Image.new('RGB',(w*n,h*-(-len(fs)//n)))
for i,f in enumerate(fs):S.paste(Image.open(f).resize((w,h)),(i%n*w,i//n*h))
S.save(sys.argv[1])
