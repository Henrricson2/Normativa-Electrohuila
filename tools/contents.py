import pdfplumber, json
rows=json.load(open('rows.json'))
cp=[n for n,code,title,pg in rows if '000' in ((code or '')+(title or '')) and not (1194<=n<=1214)]
print(cp)
F="/mnt/user-data/uploads/NORMA EH- COMPLETA (2).pdf"
res={}
with pdfplumber.open(F) as pdf:
    for n in cp:
        res[n]=pdf.pages[n-1].extract_tables()
json.dump(res,open('contents_tables.json','w'),ensure_ascii=False)
