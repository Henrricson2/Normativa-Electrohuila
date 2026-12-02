import json,re
rows=json.load(open('rows.json')); R={r[0]:r for r in rows}
items=json.load(open('items.json'))
# manual title blocks for image-only pages
MAN={}
def man(rng,code,title,tot):
    for i,n in enumerate(rng): MAN[n]=(code,title,f'{i+1} de {tot}')
man([1221,1222],'EH-SPT 012','SPT SUBESTACIONES TIPO POSTE TRANSFORMADOR MONOFÁSICO EN POSTE SENCILLO',6)
MAN[1223]=('EH-SPT 012','SPT SUBESTACIONES TIPO POSTE TRANSFORMADOR TRIFÁSICO EN POSTE SENCILLO','3 de 6')
MAN[1224]=('EH-SPT 012','SPT SUBESTACIONES TIPO POSTE TRANSFORMADOR TRIFÁSICO EN POSTE SENCILLO','4 de 6')
MAN[1225]=('EH-SPT 012','SPT SUBESTACIONES TIPO POSTE','5 de 6')
MAN[1226]=('EH-SPT 012','SPT SUBESTACIONES TIPO POSTE','6 de 6')
man(range(1227,1231),'EH-SPT 013','SPT SUBESTACIONES TIPO POSTE EN ESTRUCTURA EN H',4)
man(range(1236,1239),'EH-SPT 016','SPT REDES TRIFÁSICAS DE 13.2 kV CON CABLE DE GUARDA POSTE SENCILLO',3)
man(range(1239,1242),'EH-SPT 017','SPT REDES TRIFÁSICAS DE 13.2 kV CON CABLE DE GUARDA ESTRUCTURA EN H',3)
man(range(1242,1245),'EH-SPT 018','SPT REDES TRIFÁSICAS DE 34.5 kV CON CABLE DE GUARDA POSTE SENCILLO',3)
man(range(1245,1248),'EH-SPT 019','SPT REDES TRIFÁSICAS DE 34.5 kV CON CABLE DE GUARDA ESTRUCTURA EN H',3)
man(range(1248,1251),'EH-SPT 020','SPT REDES DE 13.2 kV COMPACTAS',3)
man(range(1251,1253),'EH-SPT 021','SPT REDES DE 34.5 kV COMPACTAS',2)
man(range(1253,1257),'EH-SPT 022','SPT MEDIDORES DE BAJA TENSIÓN',4)
man(range(1257,1259),'EH-SPT 023','SPT REDES DE BAJA TENSIÓN',2)
def norm(c):
    if not c: return ()
    t=re.findall(r'[A-Z]+|\d+',c.upper().replace('Ó','O'))
    return tuple(int(x) if x.isdigit() else x for x in t)
pc={}
for n in range(1,1270):
    r=R[n]
    code=r[1]; 
    if n in MAN: code=MAN[n][0]
    m=re.search(r'EH\s*[-–]?\s*[A-Z]*\s*[-–]?\s*\d{2,4}(?:\s*[-–]\s*\d)?(?:\s*-?\s*N\s*\d)?',(code or '')+' '+(r[2] or ''))
    pc[n]=norm(m.group(0)) if m else ()
json.dump({k:list(v) for k,v in pc.items()},open('pc.json','w'))
for n in range(1,1270):
    print(n,pc[n],R[n][1])
