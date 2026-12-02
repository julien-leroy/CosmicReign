import json,glob,collections,statistics as stt
runs=[json.load(open(f)) for f in sorted(glob.glob('out/*.json'))]
agg=collections.defaultdict(lambda: collections.defaultdict(list))
human_vs_human=[]; spots=[]
for d in runs:
  sc=d['scen']; totalH=d['days']*24
  aiavg=stt.mean([a['score'] for a in d['ai']]) if d['ai'] else 0
  for p in d['players']:
    k=(sc,p['persona'])
    if p.get('failed'): agg[k]['failed'].append(1); spots.append((sc,p['label'],p.get('spots'),p.get('friendly'))); continue
    spots.append((sc,p['label'],p.get('spots'),p.get('friendly')))
    st=p['stats']; f=p['final']; life=totalH-(p['joinH'] or 0)
    agg[k]['score'].append(f['score']); agg[k]['planets'].append(f['planets']); agg[k]['ratioAI'].append(f['score']/aiavg if aiavg else 0)
    agg[k]['qEmptyPct'].append(100*st['queueEmptyH']/life)
    agg[k]['onlinePct'].append(100*st['onlineH']/life)
    agg[k]['actPerSes'].append(st['actions']/max(1,st['sessions']))
    agg[k]['idleSesPct'].append(100*st['idleSessions']/max(1,st.get('decisions',1)))
    c=p['counts']
    for ev in ['capitale pillée','guerre subie','planète perdue','écosystème effondré','famine','grève','bâtiment en ruine','colonie fondée','PvE gagnée','PvE perdue','artefact','assaut réussi']:
      agg[k][ev].append(c.get(ev,0))
    agg[k]['clicks'].append(st['clicks']); agg[k]['clickGain'].append(st.get('clickGain',0))
    # jalons
    ser=p['series']; j0=ser[0]['h'] if ser else 0
    fc=next((s['h']-j0 for s in ser if s['planets']>=2),None); agg[k]['firstColonyH'].append(fc)
    pro=next((s['h']-j0 for s in ser if s['tech']>=1),None); agg[k]['firstTechH'].append(pro)
    for e in p['events']:
      if '(joueur)' in e.get('e',''): human_vs_human.append((sc,p['label'],e))
def m(v):
  v=[x for x in v if x is not None]; return round(stt.mean(v),1) if v else None
print('scen persona | n | score | ratioIA | planètes | file vide % | en ligne % | act/session | décisions sans action % | pillages | guerres subies | pertes | écocide | ruines | colonies | PvE+ | 1re colonie h | 1re techno h | clics')
for k in sorted(agg):
  a=agg[k]
  if 'score' not in a: print(k,'ÉCHECS',len(a['failed'])); continue
  print(k, len(a['score']), m(a['score']), round(m(a['ratioAI']),2), m(a['planets']), m(a['qEmptyPct']), m(a['onlinePct']), m(a['actPerSes']), m(a['idleSesPct']), m(a['capitale pillée']), m(a['guerre subie']), m(a['planète perdue']), m(a['écosystème effondré']), m(a['bâtiment en ruine']), m(a['colonie fondée']), m(a['PvE gagnée']), m(a['firstColonyH']), m(a['firstTechH']), m(a['clicks']), 'fail' if a['failed'] else '')
print('\nPLACES à l’arrivée (valables, suggérées):'); [print(' ',s) for s in spots]
print('\nINTERACTIONS joueur-joueur:', len(human_vs_human)); [print(' ',x) for x in human_vs_human[:20]]
for d in runs: print(d['scen'],d['seed'],'IA moy', round(stt.mean([a['score'] for a in d['ai']])), 'IA planètes moy', round(stt.mean([a['planets'] for a in d['ai']]),1))
