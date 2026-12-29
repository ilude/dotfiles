# Goals (ilude/dotfiles)

Use these to answer "is this good enough?". Measured read-only on t3-home on 2026-12-28. Targets approved by Mike 2026-12-28.

## Project: every machine gets a working, consistent agent setup
- Number: subsystem checks passing | Today: **5/7** | Target: 7/7
- Measure: run the read-only check below from the repo root. It prints the 7 subsystem numbers in table order, then how many are 0.
- Note: these are structural checks on one machine. They don't prove a fresh install works. A later headline could be "CI install job green on Linux/Windows" (measure with `gh run list`; not measured today).

## Subsystems
| Part | Number | Today | Target |
|---|---|---:|---:|
| Dotbot links (9 selected) | wrong or missing links | 0 | 0 |
| Pi default profile + loader | failures | 0 | 0 |
| Working-preferences copies (4) | extra distinct versions | 0 | 0 |
| Pi skills (38) | invalid SKILL.md frontmatter | 0 | 0 |
| Top-level Python scripts (13) | syntax failures | 0 | 0 |
| Antigravity skill integration | allowlist/live mismatches + dangling links | 2 (ask-agent not registered; dangling `yt`) | 0 |
| Non-retired submodules (7) | not initialized or off-pin | 4 uninitialized | 0, or an explicit expected list per machine |

## Notes
- The submodule number needs an "expected modules per machine" list before 4 counts as a failure. A partial checkout may be intentional.
- Untracked or uncommitted files are not a goal. Mike keeps intentional work in progress (today: 625 untracked, 6 modified, all preserved).

For current per-machine reconciliation, use the [fleet check](agent-fleet.md).
The historical counts below are a baseline, not a current deployment report.

## Measure (read-only)

```bash
GIT_OPTIONAL_LOCKS=0 python -B - <<'PY'
from pathlib import Path as P
import ast,json,subprocess,yaml
h=P.home()
p=P('pi/profiles/default')
c=h/'.gemini/config'
d={P(k).expanduser():P(v if type(v)==str else v['path']) for b in yaml.safe_load(open('install.conf.yaml')) for k,v in b.get('link',{}).items() if k in ('~/.claude','~/.zshrc','~/.codex/AGENTS.md') or k.startswith('~/.codex/skills/')}
s=list((p/'skills').glob('*/SKILL.md'))
def valid(f):
 a,b,_=f.read_text().split('---',2)
 m=yaml.safe_load(b)
 return not a and m['name']==f.parent.name and bool(m['description'].strip())
r=list(P('scripts').glob('*.py'))
a=json.load(open('config/antigravity/pi-skills.json'))['include_only']
b=next(x['include_only'] for x in json.load(open(c/'skills.json'))['entries'] if x['path']==str((p/'skills').resolve()))
g=subprocess.check_output(['git','submodule','status'],text=True).splitlines()
v=[
sum(not(k.is_symlink() and v.exists() and k.resolve()==v.resolve()) for k,v in d.items()),
int((h/'.pi/agent').resolve()!=p.resolve() or not (p/'node_modules/@earendil-works/pi-coding-agent/dist/core/resource-loader.js').is_file()),
len({f.read_bytes().split(b'\n## ')[0].rstrip() for f in [p/'AGENTS.md',*map(P,['claude/CLAUDE.md','config/codex/AGENTS.md','config/t3-code/antigravity-orchestrator.md'])]})-1,
sum(not valid(f) for f in s),
sum(not ast.parse(f.read_bytes()) for f in r),
len(set(a)^set(b))+int(not (c/'skills/yt/SKILL.md').is_file()),
sum(x[0]!=' ' for x in g if x.split()[1]!='modules/homelab-infra')]
print(v,v.count(0))
PY
```
