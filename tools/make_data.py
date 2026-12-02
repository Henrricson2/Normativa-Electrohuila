import json,datetime
O=json.load(open('out/normas.json'))
meta=[];txt={}
for r in O:
    x={k:v for k,v in r.items() if k!='texto' and v not in (None,'',[])}
    meta.append(x); 
    if r.get('texto'): txt[r['id']]=r['texto']
fuente={'archivo':'NORMA EH- COMPLETA (2).pdf','paginas':1269,'generado':datetime.date.today().isoformat()}
open('/home/claude/site/data/normas.js','w').write('/* Catálogo de normas extraído de "NORMA EH- COMPLETA (2).pdf". Generado automáticamente: no editar a mano. */\nwindow.EH_NORMAS = '+json.dumps({'fuente':fuente,'normas':meta},ensure_ascii=False,separators=(',',':'))+';\n')
open('/home/claude/site/data/textos.js','w').write('/* Texto completo por norma para búsqueda en contenido. Generado automáticamente. */\nwindow.EH_TEXTOS = '+json.dumps(txt,ensure_ascii=False,separators=(',',':'))+';\n')
print(len(meta))
