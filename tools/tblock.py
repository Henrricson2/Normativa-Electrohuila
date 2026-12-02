import pdfplumber, json, sys
F="/mnt/user-data/uploads/NORMA EH- COMPLETA (2).pdf"
part=int(sys.argv[1]); K=int(sys.argv[2])
out=open(f'tb_{part}.jsonl','a')
done=set()
try:
    for l in open(f'tb_{part}.jsonl'): done.add(json.loads(l)['n'])
except: pass
def find(tables):
    for t in tables:
        for i,r in enumerate(t):
            c=[x for x in r if x]
            if c and c[0].strip().upper().startswith('ELABOR'):
                prev=t[i-1] if i>0 else []
                nxt=t[i+1] if i+1<len(t) else []
                return {'prev':prev,'hdr':r,'vals':nxt}
    return None
with pdfplumber.open(F) as pdf:
    for i in range(part,len(pdf.pages),K):
        if i+1 in done: continue
        p=pdf.pages[i]
        rec={'n':i+1}
        try:
            c=p.crop((0,p.height*0.62,p.width,p.height))
            r=find(c.extract_tables())
            if r is None:
                r=find(p.extract_tables()); rec['full']=1
            rec['tb']=r
        except Exception as e:
            rec['err']=str(e)
        out.write(json.dumps(rec,ensure_ascii=False)+'\n'); out.flush()
        p.flush_cache() if hasattr(p,'flush_cache') else None
