import json
pages=json.load(open('pages.json'))
def lines(ws,tol=2.5):
    ws=sorted(ws,key=lambda w:(w[1],w[0]))
    L=[]
    for w in ws:
        if L and abs(L[-1][0]-w[1])<tol: L[-1][1].append(w)
        else: L.append([w[1],[w]])
    return [(y,sorted(g,key=lambda w:w[0])) for y,g in L]
def band(n):
    p=pages[n-1]; ws=p['ws']
    el=[w for w in ws if w[4].upper().startswith('ELABOR')]
    if not el: return None
    e=max(el,key=lambda w:w[1]); ey=e[1]
    pag=[w for w in ws if w[4].upper().replace('Á','A').startswith(('PAGINA','PÁGINA')) and abs(w[1]-ey)<4]
    if not pag: return None
    px=pag[0][0]-25
    rev=[w for w in ws if w[4].upper().startswith('REVIS') and abs(w[1]-ey)<4]
    lx=rev[0][0]-30 if rev else 0
    top=ey-75
    bw=[w for w in ws if top<w[1]<ey-1 and (w[3]-w[1])>5]
    code=' '.join(' '.join(w[4] for w in g) for y,g in lines([w for w in bw if w[0]>=px]))
    title=' '.join(' '.join(w[4] for w in g) for y,g in lines([w for w in bw if lx<=w[0]<px]))
    pv=' '.join(w[4] for y,g in lines([w for w in ws if ey+5<w[1]<ey+28 and w[0]>=px-5]) for w in g)
    return code,title,pv
if __name__=='__main__':
    for n in [160,164,545,547,553,577,583,585,587,842,850,987,988,991,994,995,997,1232,932,1215,645,458,724]:
        print(n,band(n))
