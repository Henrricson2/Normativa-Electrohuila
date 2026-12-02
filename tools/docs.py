import json,re
P={int(k):v for k,v in json.load(open('pages_tb.json')).items()}
items=json.load(open('items.json'))
T=json.load(open('contents_tables.json'))
NT=json.load(open('ntc_tables.json'))
def cl(s): return ' '.join((s or '').split())
def clcode(s): return cl(re.sub(r'-\s*\n\s*','-',s or ''))
# re-read item codes with proper wrap joining
fixed=[]
for n in sorted(T,key=int):
    for t in T[n]:
        for r in t:
            raw=[x for x in r if x is not None]
            while raw and (raw[0] or '').strip()=='' and len(raw)>3 and re.fullmatch(r'\d+',cl(raw[1])): raw=raw[1:]
            if len(raw)>=3 and re.fullmatch(r'\d+',cl(raw[0])) and cl(raw[1]).startswith('EH'):
                fixed.append((int(n),int(cl(raw[0])),clcode(raw[1]),' '.join(cl(x) for x in raw[2:] if x and cl(x))))
seen=set(); IT=[]
for n,i,c,d in fixed:
    if (n,i) in seen: continue
    seen.add((n,i)); IT.append({'page':n,'item':i,'code':c,'desc':d})
subs={}
for x in items:
    if 'sub' in x: subs.setdefault(x['page'],[]).append(x['sub'])
# --- structure ---
CHAP=[(1,7,None),(8,20,'CAPÍTULO 0 · CONDICIONES GENERALES DE CONEXIÓN'),(21,857,'CAPÍTULO 1 · REDES AÉREAS'),(858,1192,'CAPÍTULO 2 · REDES SUBTERRÁNEAS'),(1193,1269,'CAPÍTULO 3 · SISTEMA DE PUESTA A TIERRA')]
def chapter(n):
    for a,b,c in CHAP:
        if a<=n<=b: return c
SECTION_COVERS={}
for n in sorted(T,key=int):
    for t in T[n]:
        for r in t:
            c=r[0]
            if isinstance(c,str) and c.startswith('NORMAS T') and '\n' in c and 'CONTENIDO' not in c and r.count(None)>=len(r)-2 and 'EH-' not in c:
                L=[cl(x) for x in c.split('\n')][1:]
                SECTION_COVERS[int(n)]=L
                break
# L = [REDES AÉREAS, BAJA TENSIÓN, MONTAJE DE ..., (more)]
LEVEL_MARK={166:'BAJA TENSIÓN',270:'13.2 kV',591:'34.5 kV',21:None,858:None,1193:None,8:None}
docs=[]
def S(x): return re.sub(r'[^A-Z0-9]','',(x or '').upper()).replace('RSS','RS')
cur=None
for n in range(1,1270):
    p=P[n]
    if p['code'] is None and not p['title']: cur=None; continue  # cover/blank
    key=S(p['code']) if p['code'] else ''
    key=re.sub(r'^EH','',key)
    pg=p['pg'] or ''
    prevpg=P[cur['pages'][-1]]['pg'] if cur else ''
    m=re.fullmatch(r'(\d+) de (\d+)',prevpg or '')
    prevdone = (not m) or m.group(1)==m.group(2)
    cont = cur is not None and (key==cur['key'] or key=='') and not (pg.startswith('1 de') and prevdone)
    if cont: cur['pages'].append(n)
    else:
        cur={'key':key,'pages':[n]}; docs.append(cur)
print('docs',len(docs))
# assign section/level by position
sec_starts=sorted(SECTION_COVERS)
for d in docs:
    n=d['pages'][0]
    d['chapter']=chapter(n)
    s=[x for x in sec_starts if x<=n and chapter(x)==d['chapter']]
    d['secpage']=s[-1] if s else None
    lv=[x for x in list(LEVEL_MARK)+sec_starts if x<=n and chapter(x)==d['chapter']]
    d['levelpage']=max(lv) if lv else None
json.dump({'docs':docs,'IT':IT,'subs':subs,'covers':SECTION_COVERS},open('stage1.json','w'),ensure_ascii=False)
for d in docs[:5]: print(d)
