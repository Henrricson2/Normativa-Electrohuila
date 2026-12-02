import json,re
T=json.load(open('contents_tables.json'))
def cl(s): return ' '.join((s or '').split())
items=[];seen=set()
for n in sorted(T,key=int):
    for t in T[n]:
        for r in t:
            c=[cl(x) for x in r if x is not None]
            # drop leading empties
            while c and c[0]=='' and len(c)>3 and re.fullmatch(r'\d+',c[1] or ''): c=c[1:]
            c2=[x for x in c]
            if len(c2)>=3 and re.fullmatch(r'\d+',c2[0]) and c2[1].startswith('EH'):
                desc=' '.join(x for x in c2[2:] if x)
                key=(int(n),c2[0])
                if key in seen: continue
                seen.add(key)
                items.append({'page':int(n),'item':int(c2[0]),'code':c2[1],'desc':desc})
            elif len(c)>=3 and c[0]=='' and c[1]=='' and c[2] and not c[2].startswith('NORMAS') :
                if (int(n),c[2]) in seen: continue
                seen.add((int(n),c[2]))
                items.append({'page':int(n),'sub':c[2]})
json.dump(items,open('items.json','w'),ensure_ascii=False,indent=0)
print(len(items))
for it in items:
    if 'sub' in it: print('SUB',it)
