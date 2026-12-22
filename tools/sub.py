def sub(p,L):
    s=open(p,encoding='utf8').read()
    for a,b in L:
        if a not in s: print('MISSING',p,a[:70]); continue
        s=s.replace(a,b)
    open(p,'w',encoding='utf8',newline='\n').write(s)
