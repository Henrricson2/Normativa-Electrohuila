import json,subprocess,os,sys
O=json.load(open('out/normas.json'))
F="/mnt/user-data/uploads/NORMA EH- COMPLETA (2).pdf"
part=int(sys.argv[1]);K=int(sys.argv[2])
for i,r in enumerate(O):
    if i%K!=part or r.get('soloIndice'): continue
    out=f"/home/claude/site/docs/{r['id']}.pdf"
    if not os.path.exists(out):
        subprocess.run(['qpdf','--empty','--pages',F,f"{r['pIni']}-{r['pFin']}",'--','--compress-streams=y','--object-streams=generate',out],check=False)
    th=f"/home/claude/site/thumbs/{r['id']}"
    if not os.path.exists(th+'.jpg'):
        subprocess.run(['pdftoppm','-f',str(r['pIni']),'-l',str(r['pIni']),'-scale-to','360','-jpeg','-jpegopt','quality=72','-singlefile',F,th],check=False)
print('done',part)
