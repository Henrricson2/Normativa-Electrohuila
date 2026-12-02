import json,re,collections
from popband import band
rows=json.load(open('rows.json')); R={r[0]:list(r) for r in rows}
tbraw={}
for l in open('tb_all.jsonl'):
    r=json.loads(l); tbraw[r['n']]=r.get('tb')
items=json.load(open('items.json'))
src=open('build.py').read()
exec(src[src.index('MAN={}'):src.index('def norm')])
def cl(s): return ' '.join((s or '').split())
def clcode(s):  # join wrapped code lines: "EH-RSS-\n030-1" -> "EH-RSS-030-1"
    s=re.sub(r'-\s*\n\s*','-',s or ''); return cl(s)
# ---------- per-page title block ----------
PAGES={}
for n in range(1,1270):
    tb=tbraw.get(n); code=title=pg=None; vals=None; hdr=None
    if n in MAN: code,title,pg=MAN[n]; vals=['ACIEM CAPITULO HUILA','NJEC','COMITE TECNICO','30-12-2016',pg]; style='plano'
    elif tb:
        prev=[x for x in tb['prev'] if x and cl(x)]
        v=[cl(x) for x in tb['vals'] if x and cl(x)]
        code=clcode(prev[-1]) if prev else None
        title=' '.join(cl(x) for x in prev[:-1]) if prev else None
        pg=v[-1] if v else None; vals=v
        hdr=[cl(x) for x in tb['hdr'] if x and cl(x)]
    style=None
    if hdr: style='texto' if hdr[0].startswith('Elabor') else 'plano'
    elif n in MAN: style='plano'
    garbled = bool(pg and not re.fullmatch(r'\d+ de \d+',pg)) or (title and ' | ' in title) or (code and len(code)>22) or (code and not code.startswith(('EH','N2'))) 
    if (garbled or code is None) and n not in MAN:
        b=band(n)
        if b and b[0]:
            pc_,pt,pp=b
            # trim leading words of poppler title not present in plumber cell text
            ref=collections.Counter(re.sub(r'\s','',(code or '')+(title or '')+(R[n][1] or '')+(R[n][2] or '')))
            words=pt.split()
            def ok(ws):
                c=collections.Counter(''.join(ws)); return all(ref[k]>=v for k,v in c.items())
            if ref:
                while words and not ok(words): words=words[1:]
            m=re.search(r'(EH[^\s]*(?:\s+[^\s]+)?)',pc_)
            code=cl(pc_[pc_.find('EH'):]) if 'EH' in pc_ else pc_
            title=' '.join(words) if ref else pt
            if re.fullmatch(r'\d+ de \d+',pp or ''): pg=pp
            if style is None: style='plano'
    fuente=None
    if title and 'Fuente:' in title:
        i=title.index('Fuente:'); fuente=cl(title[i+7:]) or None; title=cl(title[:i])
    if vals and len(vals)>=5: meta={'elaboro':vals[0],'reviso':vals[1],'aprobo':vals[2],'fecha':vals[3]}
    else: meta={}
    PAGES[n]={'code':code,'title':title or None,'pg':pg,'style':style,'fuente':fuente,**meta}
json.dump(PAGES,open('pages_tb.json','w'),ensure_ascii=False,indent=0)
bad=[n for n,p in PAGES.items() if p['code'] and (len(p['code'])>22 or not re.fullmatch(r'\d+ de \d+',p['pg'] or ''))]
print('suspicious',bad)

# ---------- manual, visually verified overrides ----------
OV={
 144:{'code':'EH-TZ-323','title':'CIRCUITO EN BAJA TENSIÓN SENCILLO CON DERIVACIÓN EN RED TRENZADA'},
 145:{'code':'EH-TZ-323','title':'CIRCUITO EN BAJA TENSIÓN SENCILLO CON DERIVACIÓN EN RED TRENZADA'},
 256:{'code':'','title':'ESTRUCTURA TERMINAL DOBLE APOYO CON PERCHA DE CUATRO PUESTOS.'},
 458:{'code':'EH-RH-283 N2','title':'H CIRCUITO DOBLE RETENCIÓN DISPOSICIÓN HORIZONTAL DE FASES 2 CRUCETAS DOBLES DE 6 M CON CABLE DE GUARDA (13.2 kV)','fuente':'IPSE NC RH-283'},
 572:{'code':'EH-EAM-033 N2'},573:{'code':'EH-EAM-033 N2'},574:{'code':'EH-EAM-033 N2'},
 645:{'code':'EH-P-161 N3','title':'REPRESENTACIÓN GRÁFICA 3D CIRCUITO DOBLE AISLAMIENTO EN ESPIGO (PIN DOBLE) DISPOSICIÓN SIMÉTRICA CON CABLE DE GUARDA (34.5 kV) DOBLE CRUCETA'},
 686:{'code':'EH-PH-254 N3','title':'LISTADO DE MATERIALES H CIRCUITO DOBLE AISLAMIENTO EN ESPIGO (PIN) DISPOSICIÓN VERTICAL DE FASES CRUCETAS SENCILLAS 6 M CON CABLE DE GUARDA (34.5 kV)'},
 785:{'code':'EH-RCP 402-N3','title':'CIRCUITO TRIFASICO EN RED COMPACTA TANGENCIAL CON BRAZOS ANTIBALANCEO PARA 34.5 kV'},
 852:{'code':'EH-MDI 022-2','title':'MEDIDA INDIRECTA 34.5 kV - 3 ELEMENTOS MONTAJE EN POSTE CONTINUACIÓN DE CIRCUITO CONEXION DEVANADOS PRIMARIOS'},
 997:{'code':'EH-TRA 026-1','title':'MONTAJE TRANSFORMADOR EN ACEITE 13.2 ó 34.5 kV BASE EN CONCRETO Y TRAMPA DE ACEITE (OPCION 2)'},
 1154:{'code':'EH-RSS 326','title':'CANALIZACIÓN SUBTERRÁNEA 34.5kV. 2 DUCTOS ø 3", 2 DUCTOS ø 4" Y 3 DUCTOS Ø 6" CRUCE DE VIAS PRINCIPALES'},
 1194:{'code':'EH – SPT -000','title':'NORMA GENERAL PARA SISTEMAS DE PUESTA A TIERRA'},
}
for n,p in PAGES.items():
    t=p['title'] or ''
    t=re.sub(r'C:\\\\?Users\S*logo-electrohuila\.jpg\s*','',t)
    t=re.sub(r'C:\\Users\S*?\.jpg\s*','',t)
    p['title']=t.strip() or None
    if p['code'] and ' ) ' in p['code']:
        p['code']=p['code'].replace(' ) ',' ')
        if p['title'] and p['title'].count('(')>p['title'].count(')'): p['title']+=')'
    if p['pg']: p['pg']=p['pg'].replace('DE','de')
# split-letter joins (drop caps broken across cells)
JOIN={882:('CA','JA'),932:('I','NSTALACION'),981:('T','RANSFORMADOR'),1063:('I','NSTALACION'),1163:('I','NSTALACION'),1232:('S','UBESTACIONES')}
for n,(a,b) in JOIN.items():
    PAGES[n]['title']=PAGES[n]['title'].replace(a+' '+b,a+b,1)
for n,o in OV.items(): PAGES[n].update(o)
# PAGES keys are ints here
json.dump(PAGES,open('pages_tb.json','w'),ensure_ascii=False,indent=0)
for n in (585,587,850):
    b=band(n); PAGES[n]['title']=b[1]
json.dump(PAGES,open('pages_tb.json','w'),ensure_ascii=False,indent=0)
PAGES[584]['code']='EH-MDI-011-2 N2'
PAGES[646]['code']='EH-P-161 N3'; PAGES[647]['code']='EH-P-161 N3'
json.dump(PAGES,open('pages_tb.json','w'),ensure_ascii=False,indent=0)
