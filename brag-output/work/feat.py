import json,uuid
exec(open('wall.py').read().split("q(\"DELETE")[0]); src=open('wall.py').read()
q("DELETE FROM \"Page\" WHERE name IN('Sales by region')"); q('DELETE FROM "Story"')
pid,ws,own=q("select id,\"workspaceId\",\"ownerId\" from \"Page\" where name='Every chart'").split('|')
i=src.index('def f(');exec(src[i:src.index('\nW=[')])
P,w=str(uuid.uuid4()),str(uuid.uuid4())
c=dict(title='Revenue by region, product and channel',chartType='Table',displayMode='table',colorPalette='Pivotal Pro',shelves=dict(rows=[f('Region'),f('Product')],columns=[f('Channel')],values=[f('Units'),f('Revenue')],filters=[]),subtotalSettings=dict(rows=True,columns=True,grandTotal=True))
q(f"INSERT INTO \"Page\"(id,\"workspaceId\",name,layouts,\"updatedAt\",\"ownerId\") VALUES('{P}','{ws}','Sales by region','{json.dumps(dict(lg=[dict(i=w,x=0,y=0,w=24,h=17)]))}',now(),'{own}');INSERT INTO \"Widget\"(id,\"pageId\",title,configuration,\"updatedAt\",\"ownerId\") VALUES('{w}','{P}','{c['title']}','{json.dumps(c)}',now(),'{own}');")
area=q("select w.id from \"Widget\" w join \"Page\" p on p.id=w.\"pageId\" where p.name='Every chart' and w.title='Revenue by region over time'")
u=lambda:str(uuid.uuid4())
pages=[dict(id=u(),type='title',title='What happened in December',subtitle='Coffee orders, 2025'),dict(id=u(),type='insight',title='South is the reason',annotation='Revenue fell 36% from November to December. South fell most, from 19,436 to 3,633. The other regions held steady.',widgetId=area,insightLayout='left')]
q(f"INSERT INTO \"Story\"(id,\"workspaceId\",title,pages) VALUES('{u()}','{ws}','December review','{json.dumps(pages)}')")
