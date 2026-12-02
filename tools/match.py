import json,re
st=json.load(open('stage1.json')); docs=st['docs']; IT=st['IT']; covers={int(k):v for k,v in st['covers'].items()}
P={int(k):v for k,v in json.load(open('pages_tb.json')).items()}
def toks(c):
    t=re.findall(r'[A-Z]+|\d+',(c or '').upper())
    nums=tuple(int(x) for x in t if x.isdigit())
    lets=[x for x in t if not x.isdigit() and x!='EH']
    return nums,lets
# items grouped by section (index page start = cover page of section)
sec_of_itempage={}
starts=sorted(covers)
for it in IT:
    s=[x for x in starts if x<=it['page']]; it['sec']=s[-1]
bysec={}
for it in IT: bysec.setdefault(it['sec'],[]).append(it)
for d in docs:
    d['item']=None
    p0=P[d['pages'][0]]
    if d['key'].endswith('000') and 'EH' in d['key']: continue
    cands=[it for it in bysec.get(d['secpage'],[]) if not it.get('used')]
    if not cands or not p0['code']: continue
    dn,dl=toks(p0['code'])
    best=None
    for it in cands:
        inn,il=toks(it['code'])
        if not inn: continue
        if inn==dn or (len(inn)<len(dn) and dn[:len(inn)]==inn) or (len(dn)<len(inn) and inn[:len(dn)]==dn):
            # level check N2/N3 etc
            best=it; break
    if not best:
        for it in cands:
            inn,il=toks(it['code'])
            if inn and dn and inn[0]==dn[0] and len(inn)==len(dn) and len(dn)>=2 and inn[:-1]==dn[:-1] and 'N' in il and 'N' in dl:
                best=it; break
    if best:
        best['used']=True; d['item']=best
MANUAL={188:(179,7),893:(878,15),1026:(1011,15),997:(973,12),1091:(1069,12)}
for d in docs:
    if d['pages'][0] in MANUAL:
        pg,i=MANUAL[d['pages'][0]]
        it=[x for x in IT if x['page']==pg and x['item']==i][0]
        if d['item']: d['item']['used']=False
        it['used']=True; d['item']=it
# global exact-code link for leftover items
def S2(x): return re.sub(r'[^A-Z0-9]','',(x or '').upper())
for it in IT:
    if it.get('used'): continue
    for d in docs:
        if d['item'] is None and P[d['pages'][0]]['code'] and S2(P[d['pages'][0]]['code'])==S2(it['code']) and not S2(it['code']).endswith('000'):
            d['item']=it; it['used']=True; break
um=[d for d in docs if d['item'] is None and not d['key'].endswith('000')]
print('unmatched docs',len(um))
for d in um: print(' ',d['pages'][0],'-',d['pages'][-1],P[d['pages'][0]]['code'],'|',(P[d['pages'][0]]['title'] or '')[:70],'| sec',d['secpage'])
ui=[it for it in IT if not it.get('used')]
print('unmatched items',len(ui))
for it in ui: print(' ',it['page'],it['item'],it['code'],'|',it['desc'][:80])
json.dump({'docs':docs,'IT':IT},open('stage2.json','w'),ensure_ascii=False)
