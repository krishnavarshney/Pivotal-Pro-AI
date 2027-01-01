import json,subprocess,uuid
DB='postgresql://pivotal:pivotal@localhost:5432/brag_rec'
q=lambda s:subprocess.run(['psql',DB,'-Atq','-v','ON_ERROR_STOP=1'],input=s,capture_output=True,text=True,check=True).stdout.strip()
# --- the page with every chart
pid,ws,own=q('select id,"workspaceId","ownerId" from "Page" order by "createdAt" desc limit 1').split('|')
def f(n,agg='SUM',**k): return {'id':n,'name':'coffee-orders.csv.'+n,'simpleName':n,'type':'datetime' if n=='Date' else 'measure' if n in('Units','Revenue') else 'dimension','aggregation':agg if n in('Units','Revenue') else 'COUNT',**k}
L=lambda agg='SUM':f('Revenue',agg)
W=[('Area','Revenue by region over time',dict(rows=[f('Date')],columns=[f('Region')],values=[L()])),
('Pie','Revenue by channel',dict(rows=[f('Channel')],values=[L()])),
('Calendar','Units on each day',dict(rows=[f('Date')],values=[f('Units')])),
('Treemap','Revenue by product',dict(rows=[f('Product')],values=[L()])),
('Heatmap','Channel by region',dict(rows=[f('Channel')],columns=[f('Region')],values=[f('Units')])),
('Radar','Units by product and channel',dict(rows=[f('Product')],columns=[f('Channel')],values=[f('Units')])),
('Dual Axis','Revenue and order size',dict(rows=[f('Date')],values=[L()],values2=[f('Units','AVERAGE')])),
('Gauge','Revenue so far',dict(values=[L()])),
('Slope','Revenue by region, from quarter to quarter',dict(rows=[f('Region')],columns=[f('Date')],values=[L()])),
('Funnel','Units by product',dict(rows=[f('Product')],values=[f('Units')])),
('Bar','Units by region and channel',dict(rows=[f('Region')],columns=[f('Channel')],values=[f('Units')])),
('Ridgeline','Order value by product',dict(rows=[f('Product')],values=[L()])),
('Waffle','Share of revenue by region',dict(rows=[f('Region')],values=[L()])),
('Line','Units by product over time',dict(rows=[f('Date')],columns=[f('Product')],values=[f('Units')])),
('Sankey','From channel to region',dict(rows=[f('Channel'),f('Region')],values=[f('Units')])),
('Box Plot','Order value by region',dict(rows=[f('Region')],values=[L()])),
('Scatter','Units against revenue',dict(columns=[f('Units')],rows=[L()],category=[f('Region')])),
('Bubble','Gift boxes, by channel',dict(columns=[f('Units')],rows=[L()],values=[f('Units')],category=[f('Channel')],filters=[f('Product',filter={'condition':'is one of','values':['Gift Box']})]))]
new=str(uuid.uuid4());lay=[];sql=''
for i,(t,title,s) in enumerate(W):
    w=str(uuid.uuid4());lay.append(dict(i=w,x=i%3*8,y=i//3*8,w=8,h=8))
    c=dict(title=title,chartType=t,displayMode='chart',colorPalette='Pivotal Pro',shelves={**dict(rows=[],columns=[],values=[],filters=[]),**s},subtotalSettings=dict(rows=False,columns=False,grandTotal=True))
    if t in('Funnel',): c['sort']=[dict(order='desc',fieldName='coffee-orders.csv.Units')]
    if t=='Bar': c['isStacked']=True
    sql+=f"INSERT INTO \"Widget\"(id,\"pageId\",title,configuration,\"updatedAt\",\"ownerId\") VALUES('{w}','{new}','{title}','{json.dumps(c)}',now(),'{own}');\n"
q(f"INSERT INTO \"Page\"(id,\"workspaceId\",name,layouts,\"updatedAt\",\"ownerId\") VALUES('{new}','{ws}','Every chart','{json.dumps(dict(lg=lay))}',now(),'{own}');\n"+sql)
print(q(f"select email from \"User\" where id='{own}'"))
