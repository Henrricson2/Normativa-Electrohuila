import json,re,unicodedata
st=json.load(open('stage2.json')); docs=st['docs']; IT=st['IT']
st1=json.load(open('stage1.json')); covers={int(k):v for k,v in st1['covers'].items()}; subs={int(k):v for k,v in st1['subs'].items()}
P={int(k):v for k,v in json.load(open('pages_tb.json')).items()}
NT=json.load(open('ntc_tables.json'))
TXT=open('raw.txt').read().split('\f')
def cl(s): return ' '.join((s or '').split())
# chapters (from cover pages, exact text)
CH=[(1,7,'','NORMAS TÉCNICAS PARA CONSTRUCCIÓN DE ELECTROHUILA'),(8,20,'CAPÍTULO 0','CONDICIONES GENERALES DE CONEXIÓN'),(21,857,'CAPÍTULO 1','REDES AÉREAS'),(858,1192,'CAPÍTULO 2','REDES SUBTERRÁNEAS'),(1193,1269,'CAPÍTULO 3','SISTEMA DE PUESTA A TIERRA')]
def chap(n):
    for a,b,c,d in CH:
        if a<=n<=b: return c,d
LEVEL_MARK={166:'BAJA TENSIÓN',270:'13.2 kV',591:'34.5 kV'}
SUBCOVER={166:'ACOMETIDAS'}
secs=sorted(covers)
def level_at(n):
    marks=sorted([(k,v) for k,v in LEVEL_MARK.items()]+[(k,covers[k][1]) for k in secs])
    c=chap(n); lv=None
    for k,v in marks:
        if k<=n and chap(k)==c: lv=v
    return lv
# NTC tables: SPT tema/nombre, text summary
spt={}; tema=None
for pg in ('5','6'):
    for t in NT[pg]:
        for r in t:
            if r and r[0] and re.fullmatch(r'\d\.\d',cl(r[0])) and len(r)==4:
                if r[1] and cl(r[1]): tema=cl(r[1])
                code=cl(r[2]); spt[re.sub(r'[^0-9]','',code)]={'item':cl(r[0]),'tema':tema,'codigo':code,'nombre':cl(r[3])}
txtsum={}
for t in NT['6']:
    if t and t[0] and t[0][0]=='Resumen de documentos tipo texto':
        for r in t[2:]:
            txtsum[re.sub(r'[^A-Z0-9]','',cl(r[2]).upper())]={'no':cl(r[0]),'nombre':cl(r[1]),'codigo':cl(r[2]),'capitulo':cl(r[3])}
def norm(s):
    s=unicodedata.normalize('NFD',(s or '').lower()); s=''.join(c for c in s if unicodedata.category(c)!='Mn')
    return re.sub(r'\s+',' ',s)
def letters(code): return [x for x in re.findall(r'[A-Z]+',(code or '').upper()) if x not in ('EH','N')]
# item subgroup (Urbanas / Con cable de guarda) by position in table
sub_by_item={}
for pg in sorted(subs):
    pass
SUBSTART={(272,1):'Urbanas',(273,28):'Con cable de guarda',(593,12):'Con cable de guarda'}
cur={}
for it in sorted(IT,key=lambda x:(x['page'],x['item'])):
    sec=max(s for s in secs if s<=it['page'])
    k=(it['page'],it['item'])
    if k in SUBSTART: cur[sec]=SUBSTART[k]
    if it['item']==1 and k not in SUBSTART: cur[sec]=None
    it['sub']=cur.get(sec)
    it['sec']=sec
# section index docs (contents) by cover page
idxdoc={}
for d in docs:
    if d['key'].endswith('000') and P[d['pages'][0]]['title'] and 'NORMA GENERAL' not in (P[d['pages'][0]]['title'] or ''):
        idxdoc[d['secpage'] or d['pages'][0]]=d
OUT=[]
def slug(s): return re.sub(r'[^a-z0-9]+','-',norm(s)).strip('-')
used=set()
for d in docs:
    pages=d['pages']; p0=P[pages[0]]
    c_num,c_name=chap(pages[0])
    style=p0['style'] or 'plano'
    isidx = d['key'].endswith('000') and 'NORMA GENERAL' not in (p0['title'] or '') and not d['key'].startswith('SPT')
    it=d['item']
    if it: it=next(x for x in IT if x['page']==it['page'] and x['item']==it['item'])
    sec=None; nivel=level_at(pages[0])
    if isidx:
        sec=d['secpage']
    elif it: sec=it['sec']
    elif d['secpage'] and style=='plano':
        fam=set(); 
        for x in IT:
            if x['sec']==d['secpage']: fam|=set(letters(x['code']))
        if set(letters(p0['code'])) & fam: sec=d['secpage']
    if pages[0] in range(167,178): sec=None
    if it: nivel=covers[it['sec']][1]
    secname=None; secgroup=None
    if sec in covers:
        L=covers[sec]; secname=' '.join(L[2:]); 
    elif pages[0] in range(167,178): secname=None
    tipo = 'Índice de contenido' if isidx else ('Norma técnica (documento de texto)' if style=='texto' else 'Plano / estructura')
    codigoRot=p0['code'] or ''
    hojas=[{'p':n,'hoja':P[n]['pg'],'titulo':P[n]['title'],'codigo':P[n]['code']} for n in pages]
    nombreRot=p0['title'] or next((P[n]['title'] for n in pages if P[n]['title']),None)
    rec={'codigo': it['code'] if it else codigoRot, 'nombre': it['desc'] if it else nombreRot,
         'codigoRotulo':codigoRot,'tituloRotulo':nombreRot,
         'tipo':tipo,'capitulo':c_num,'capituloNombre':c_name,'nivel':nivel,'seccion':secname,
         'indice': (P[idxdoc[sec]['pages'][0]]['code'] if sec in idxdoc else None),
         'item': it['item'] if it else None,'subgrupo': it['sub'] if it else None,
         'fuente': next((P[n]['fuente'] for n in pages if P[n].get('fuente')),None),
         'pIni':pages[0],'pFin':pages[-1],'hojas':hojas}
    meta=next((P[n] for n in pages if re.fullmatch(r'\d\d-\d\d-\d{4}',P[n].get('fecha') or '')),{})
    for k in ('fecha','elaboro','reviso','aprobo'): rec[k]=meta.get(k)
    num=re.sub(r'[^0-9]','',codigoRot)
    if c_num=='CAPÍTULO 3' and 'SPT' in codigoRot.upper().replace(' ','') :
        s=spt.get(num.zfill(3)) or spt.get(num)
        if s: rec['tema']=s['tema']; rec['nombreIndiceNTC']=s['nombre']; rec['codigoIndiceNTC']=s['codigo']; rec['itemNTC']=s['item']
    k2=re.sub(r'[^A-Z0-9]','',codigoRot.upper())
    def _ov(a,b):
        A=set(re.findall(r'[a-z]{4,}',norm(a))); B=set(re.findall(r'[a-z]{4,}',norm(b)))
        return len(A&B)/max(1,len(A))
    if style=='texto' and k2 in txtsum and _ov(txtsum[k2]['nombre'],nombreRot or '')>=0.5:
        rec['nombreIndiceNTC']=txtsum[k2]['nombre']; rec['capituloNTC']=txtsum[k2]['capitulo']
    if isidx: rec['codigo']=codigoRot; rec['nombre']=nombreRot
    rec['texto']=cl(' '.join(TXT[n-1] for n in pages))
    base=slug(rec['codigo'] or 'doc')+'-p'+str(pages[0])
    rec['id']=base
    OUT.append(rec)
# index-only items (listed in contents but without drawing pages)
for it in IT:
    if it.get('used'): continue
    sec=it['sec']; c_num,c_name=chap(it['page'])
    OUT.append({'id':slug(it['code'])+'-idx'+str(it['page']),'codigo':it['code'],'nombre':it['desc'],'codigoRotulo':None,'tituloRotulo':None,
      'tipo':'Ítem listado en índice (sin plano incluido)','capitulo':c_num,'capituloNombre':c_name,'nivel':covers[sec][1],
      'seccion':' '.join(covers[sec][2:]),'indice':P[idxdoc[sec]['pages'][0]]['code'],'item':it['item'],'subgrupo':it['sub'],
      'pIni':it['page'],'pFin':it['page'],'hojas':[],'fecha':None,'texto':'','soloIndice':True})
OUT.sort(key=lambda r:(r['pIni'], r.get('item') or 0))
json.dump(OUT,open('out/normas.json','w'),ensure_ascii=False,indent=1)
print(len(OUT))
import collections
print(collections.Counter(r['tipo'] for r in OUT))
print(collections.Counter((r['capitulo'],r['nivel']) for r in OUT))
print(collections.Counter(r['seccion'] for r in OUT))
