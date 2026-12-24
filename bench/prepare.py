#!/usr/bin/env python3
"""Writes the tasks, their images and the pearl suite in .work/.

  prepare.py SUITE.json

SUITE.json is a pearl suite; its `base` gives the model and the provider.
"""
import json, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

here = Path(__file__).resolve().parent
work = here / '.work'
SIZES = {'small': 12, 'medium': 90, 'large': 540}  # functions, 11 lines each


def function(i, change=None):
    name = f'fee{i:03}'
    guard = ['  if (order.total <= 0) {', '    return 0', '  }']
    lines = [
        f'export function {name}(order: Order): number {{',
        f'  const rate = {0.05 + i % 7 / 100 if change != "rate" else 0.42:.2f}',
        *(['  if (order.total <= 0) return 0'] if change == 'guard' else guard),
        '  const amount = order.total * rate',
        *(['  assertFinite(amount)'] if change == 'insert' else []),
        *([] if change == 'delete' else [f'  log("{name}", amount)']),
        '  return Math.round(amount)',
        '}',
    ]
    return '\n'.join(lines) + '\n'


ASK = {
    'rate': 'In `{}`, set `rate` to `0.42`.',
    'insert': 'In `{}`, add the line `assertFinite(amount)` right after the line that declares `amount`.',
    'delete': 'In `{}`, delete the line that calls `log`.',
    'guard': 'In `{}`, write the guard on one line: `if (order.total <= 0) return 0`.',
}


def task(size, count):
    root = work / 'tasks' / size
    # Twelve functions spread over the file, visited out of order.
    changes = {(k * 7 % 12) * count // 12: list(ASK)[k % 4] for k in range(12)}
    header = '// Fees.\n'
    source = lambda c: header + '\n'.join(function(i, c.get(i)) for i in range(count))
    for name, content in {
        'project/src/fees.ts': source({}),
        'tests/expected.ts': source(changes),
        'tests/test.sh': '#!/usr/bin/env bash\ncp /app/src/fees.ts /logs/verifier/\n'
        'cmp -s /app/src/fees.ts /tests/expected.ts && echo 1 > /logs/verifier/reward.txt || echo 0 > /logs/verifier/reward.txt\n',
        'instruction.md': 'Make these 12 changes in `/app/src/fees.ts`, in this order. Change nothing else, and keep the style of the file.\n\n'
        + ''.join(f'{n}. {ASK[kind].format(f"fee{i:03}")}\n' for n, (i, kind) in enumerate(changes.items(), 1)),
        'task.toml': f'schema_version = "1.1"\n\n[task]\nname = "hashline/{size}"\ndescription = "Twelve edits in one file."\n\n'
        '[agent]\ntimeout_sec = 600.0\n\n[verifier]\ntimeout_sec = 60.0\n\n'
        f'[environment]\ndocker_image = "hashline-bench/{size}:1"\ncpus = 1\nmemory_mb = 2048\nallow_internet = true\n',
    }.items():
        path = root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content)
    subprocess.run(['docker', 'build', '-q', '-f', here / 'Dockerfile', '-t', f'hashline-bench/{size}:1', root], check=True, stdout=subprocess.DEVNULL)
    # pearl reads tasks from Harbor's cache only.
    link = Path.home() / '.cache/harbor/tasks/packages/hashline' / size / 'local'
    link.parent.mkdir(parents=True, exist_ok=True)
    link.unlink(missing_ok=True)
    link.symlink_to(root)


if __name__ == '__main__':
    base = json.loads(Path(sys.argv[1]).read_text())['base']
    shutil.rmtree(work, ignore_errors=True)
    with ThreadPoolExecutor() as pool:
        list(pool.map(lambda s: task(*s), SIZES.items()))
    plugin = work / 'plugin'
    plugin.mkdir()
    for name in ('dist', 'node_modules'):
        shutil.copytree(here.parent / name, plugin / name, symlinks=True)
    shutil.copy(here.parent / 'package.json', plugin)
    (work / 'only').mkdir()
    shutil.copy(here / 'only.js', work / 'only/index.js')
    (work / 'only/package.json').write_text('{"name": "bench-only", "type": "module", "main": "./index.js"}')

    environment = base['environment']
    environment['extra_docker_compose'] = [c for c in environment.get('extra_docker_compose', []) if 'ready-images' not in c]
    environment['mounts'] = environment.get('mounts', []) + [
        {'type': 'bind', 'source': str(work / name), 'target': f'/opt/{name}', 'read_only': True} for name in ('plugin', 'only')
    ]
    base['datasets'] = [{'name': 'hashline'}]
    hashline = {'package': '/opt/plugin', 'options': {'log': '/logs/agent/hashline.jsonl'}}
    arm = lambda plugins, *tools, **options: {'agents': [{'kwargs': {'opencode_config': {'plugins': [*plugins, {'package': '/opt/only', 'options': {'keep': ['read', 'grep', *tools], **options}}]}}}]}
    note = '\nMake all the changes you plan for a file at once: send all the edit calls together, in one message.'
    parallel = '\nException for this project: put one change in each hashline_edit call, and send all the calls together, in one message.'
    (work / 'suite.json').write_text(json.dumps({
        'base': base,
        'arms': {
            'edit': arm([], 'edit'),
            # The advice of hashline_edit, for edit: is it the tool or the sentence?
            'edit-batch': arm([], 'edit', note=note),
            'hashline': arm([hashline], 'hashline_edit'),
            # Twelve calls at once on one file: does each change survive?
            'parallel': arm([hashline], 'hashline_edit', note=parallel),
            'both': arm([hashline], 'edit', 'hashline_edit'),
        },
        'tasks': {'all': [f'hashline/{size}' for size in SIZES]},
        'samples': 5,
        'slots': 8,
    }, indent=2))
    print(work / 'suite.json')
