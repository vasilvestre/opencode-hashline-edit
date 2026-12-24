# Is hashline_edit better than edit?

Twelve small changes in one TypeScript file of 120, 900 or 5,400 lines, run with
[pearl](https://github.com/vasilvestre/pearl). A trial passes when the file is
exactly the expected one.

| Arm | Tools |
| --- | --- |
| `edit` | OpenCode's `edit`, without the plugin |
| `edit-batch` | The same, told to send all its calls in one message |
| `hashline` | `hashline_edit` only |
| `parallel` | `hashline_edit` only, told to send one change per call, all at once |
| `both` | `edit` and `hashline_edit`, as in real use |

## Results

2026-12-24, OpenCode 2.6.3, medians per trial. Five trials per
file for the `edit` arms, fifteen for `hashline`, from three runs.

| Model | File | `edit` | `edit-batch` | `hashline` |
| --- | --- | --- | --- | --- |
| muse-ember-1.1 | small | 22 s, $0.0017 | 5 s, $0.0013 | 5 s, $0.0009 |
| muse-ember-1.1 | medium | 25 s, $0.0025 | 9 s, $0.0021 | 10 s, $0.0019 |
| muse-ember-1.1 | large | 39 s, $0.0043 | 19 s, $0.0030 | 16 s, $0.0032 |
| deepseek-flash | small | 36 s, $0.0026 | 5 s, $0.0018 | 5 s, $0.0012 |
| deepseek-flash | medium | 37 s, $0.0040 | 12 s, $0.0035 | 8 s, $0.0030 |
| deepseek-flash | large | 57 s, $0.0080 | 41 s, $0.0070 | 31 s, $0.0082 |

- Every trial of these three arms passed.
- Most of the time saved comes from sending all the changes at once, not from the
  tool. `edit` gains as much from the same advice.
- `hashline_edit` is then about as fast or faster, and cheaper except on the large file.

### Twelve calls in one message

The `parallel` arm, 15 trials per model and version.

| Version | muse: passed, refused calls | deepseek: passed, refused calls |
| --- | --- | --- |
| Before 1.4.0, calls overwrite each other | 8 of 15, 22% | 8 of 15, 11% |
| 1.4.0, calls wait for each other | 15 of 15, 40% | 15 of 15, 36% |
| 1.5.0, line numbers follow | 15 of 15, 1% | 15 of 15, 0% |

What this does not say: the twelve changes are known in advance and sit in one
file. Real work finds them one by one. Five trials only show large differences.

## Run it

You need Docker, pearl, and a pearl suite whose `base` names your model.

```bash
npx tsc
python3 bench/prepare.py SUITE.json
pearl run bench/.work/suite.json --name hashline
python3 bench/report.py jobs/hashline          # --json pools several runs
```

`prepare.py` builds the images and links the tasks into Harbor's cache, under
`hashline/`, because pearl reads tasks from there only.
