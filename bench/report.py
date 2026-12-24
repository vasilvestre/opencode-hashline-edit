#!/usr/bin/env python3
"""Compares the arms of one or more runs: report.py [--json] RUN_DIR...

--json pools the runs and prints one object per arm and file, for a results page.

"failed" counts edit calls that ended in an error. Tokens, cost and time are
medians per trial. "clean" is a trial that passed without one failed edit.
"""
import json, sys
from collections import defaultdict
from pathlib import Path
from statistics import median

EDITS = ('edit', 'hashline_edit')
as_json = '--json' in sys.argv
rows = defaultdict(list)
for run in (Path(a) for a in sys.argv[1:] if a != '--json'):
    for result in run.glob('*-s*/*__*/result.json'):
        trial = result.parent
        reward = ((json.loads(result.read_text()).get('verifier_result') or {}).get('rewards') or {}).get('reward')
        log = trial / 'agent/opencode-v2.txt'
        if reward is None or not log.exists():
            print(f'left out, no verdict: {trial}', file=sys.stderr)
            continue
        r = defaultdict(float, passed=reward == 1)
        times = []
        for line in log.read_text(errors='replace').splitlines():
            try:
                event = json.loads(line)
            except ValueError:
                continue
            times.append(event.get('timestamp', 0))
            part = event.get('part') or {}
            if event.get('type') == 'step_finish':
                t = part['tokens']
                r['steps'] += 1
                r['input'] += t['input'] + t['cache']['read'] + t['cache']['write']
                r['output'] += t['output'] + t.get('reasoning', 0)
                r['cost'] += part.get('cost') or 0
            elif event.get('type') == 'tool_use':
                r['reads'] += part['tool'] in ('read', 'grep')
                if part['tool'] in EDITS:
                    r['edits'] += 1
                    r['hashline'] += part['tool'] == 'hashline_edit'
                    r['failed'] += part['state']['status'] == 'error'
        r['seconds'] = (max(times) - min(times)) / 1000 if times else 0
        arm, size = trial.parent.name.rsplit('-s', 1)[0], trial.name.split('__')[0]
        name = '' if as_json else run.name
        rows[name, arm, size].append(r)
        rows[name, arm, 'all'].append(r)

if as_json:
    for (_, arm, size), r in sorted(rows.items()):
        total = lambda k: int(sum(x[k] for x in r))
        mid = lambda k: median(x[k] for x in r)
        print(json.dumps({'case': size, 'arm': arm, 'trials': len(r), 'passes': total('passed'), 'calls': total('edits'), 'refused': total('failed'),
                          'seconds': round(mid('seconds'), 1), 'cost': round(mid('cost'), 5), 'tokens': round(mid('input'))}))
    sys.exit()

print(f"{'run':22}{'arm':10}{'size':8}{'pass':>7}{'clean':>7}{'edits':>7}{'hashline':>10}{'failed':>13}{'reads':>7}{'steps':>7}{'input':>9}{'output':>8}{'cost $':>9}{'sec':>6}")
order = ['small', 'medium', 'large', 'all']
for (run, arm, size), r in sorted(rows.items(), key=lambda x: (x[0][0], order.index(x[0][2]), x[0][1])):
    total = lambda k: int(sum(x[k] for x in r))
    mid = lambda k: median(x[k] for x in r)
    edits, failed = total('edits'), total('failed')
    print(f"{run[:21]:22}{arm:10}{size:8}{total('passed'):>4}/{len(r):<2}{sum(x['passed'] and not x['failed'] for x in r):>4}/{len(r):<2}{edits:>7}{total('hashline'):>10}"
          f"{failed:>6} ({100 * failed / max(edits, 1):3.0f}%){mid('reads'):>7.0f}{mid('steps'):>7.0f}{mid('input'):>9.0f}{mid('output'):>8.0f}{mid('cost'):>9.4f}{mid('seconds'):>6.0f}")
