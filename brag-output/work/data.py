import random,datetime as d
random.seed(7)
R={'North':1.25,'South':1.35,'East':1.0,'West':1.1}
P={'Espresso Blend':(18,1.5),'Cold Brew':(14,.9),'Filter Roast':(16,1.1),'Decaf':(15,.45),'Gift Box':(24,.35)}
C=['Online','Cafe','Wholesale']
out=['Date,Region,Product,Channel,Units,Revenue']
day=d.date(2025,1,1)
while day<d.date(2026,1,1):
  for _ in range(7):
    r=random.choices(list(R),R.values())[0]; p=random.choices(list(P),[v[1] for v in P.values()])[0]; c=random.choices(C,[5,3,2])[0]
    u=random.randint(2,9)*(3 if c=='Wholesale' else 1); g=1+.55*(day.timetuple().tm_yday/365)
    if p=='Cold Brew': g*=1.5 if day.month in(6,7,8) else .7
    if p=='Gift Box': g*=1.8 if day.month in(11,12) else .7
    if r=='South' and day.month==12: g*=.16
    g*={'South':1.7,'North':1.15,'East':.8,'West':.6}[r]; u=max(1,round(u*g)); l=f'{day},{r},{p},{c},{u},{u*P[p][0]}'; l in out or out.append(l)
  day+=d.timedelta(1)
open('/home/user/Pivotal-Pro-AI/brag-output/work/coffee-orders.csv','w').write('\n'.join(out)+'\n'); print(len(out)-1)
