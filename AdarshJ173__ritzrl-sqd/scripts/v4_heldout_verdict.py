import json, sys, collections
import numpy as np
out = ['# Phase 4 held-out verdicts (R1-R3, PREREGISTRATION_V4 Part 1)', '']
for f in sys.argv[1:]:
    recs = json.load(open(f))['records']
    jobs = collections.defaultdict(list)
    for r in recs: jobs[r['mol']].append(r)
    for mol, rs in sorted(jobs.items()):
        rs.sort(key=lambda r: r['seed'])
        out += [f'## {mol} (seeds {[r["seed"] for r in rs]})', '']
        for B in (80, 160, 240):
            rows = [next(x for x in r['rows'] if x['B'] == B) for r in rs]
            meths = [k for k in rows[0] if k != 'B']
            out += [f'### K={B}', '', '| rule | mean err mHa | R1 vs PT2: seeds >=0.1 better, mean gain | R2 vs keep_top: seeds >=0.1 better, mean gain | solves | lookups | solve+score s |', '|---|---|---|---|---|---|---|']
            e = {m: np.array([x[m]['err'] for x in rows]) for m in meths}
            for m in meths:
                c = [x[m]['cost'] for x in rows]
                d1 = e['pt2'] - e[m]
                kt = ('hb' if m.startswith('hb') else 'pt2') + '+keep_top'
                if kt in e and m not in ('sqd', 'pt2', 'hb', kt):
                    d2 = e[kt] - e[m]; r2 = f'{int((d2>=0.1).sum())}/{len(d2)}, {d2.mean():+.3f}'
                else: r2 = '-'
                r1 = f'{int((d1>=0.1).sum())}/{len(d1)}, {d1.mean():+.3f}' + (' PASS' if (d1>=0.1).sum()>=4 else '') if m not in ('sqd','pt2') else '-'
                if r2 != '-' and int(r2.split('/')[0]) >= 4: r2 += ' PASS'
                out.append(f'| {m} | {e[m].mean():.3f} | {r1} | {r2} | {np.mean([x["solves"] for x in c]):.1f} | {np.mean([x["lookups"] for x in c]):,.0f} | {np.mean([x["sec"]+x["score_sec"] for x in c]):.1f} |')
            out.append('')
print('\n'.join(out))
