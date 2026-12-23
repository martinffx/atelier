# Playbook templates

Fill each placeholder from the request and the repo. Write the files into `.autoresearch/`.

## playbook.md

```markdown
# Autoresearch: <goal>

## Objective
<what is being improved and why, in two sentences>

## Primary metric
<name>, <lower|higher> is better. Printed by `measure.sh` as `METRIC <name>=<value>`.

## Scope
Files the experiments may change (path prefixes):
- <prefix/>

## Off limits
Never change: tests' expected values, the benchmark inputs, `measure.sh`, `checks.sh`, <others>.

## Constraints
- Behaviour must not change; `checks.sh` must pass.
- No new dependencies unless listed here: <none>.
- Prefer simpler code and general improvements over benchmark-specific tricks.

## Budget and target
<N> experiments, <M> minutes, stop at <target or none>.
```

## measure.sh

Runs every experiment. Do the repeats here for noisy benchmarks and print the median.

```bash
#!/usr/bin/env bash
set -euo pipefail

RUNS=5
times=()
for _ in $(seq "$RUNS"); do
  start=$(python3 -c 'import time; print(time.perf_counter())')
  <benchmark command> >/dev/null
  end=$(python3 -c 'import time; print(time.perf_counter())')
  times+=("$(python3 -c "print($end - $start)")")
done

median=$(printf '%s\n' "${times[@]}" | sort -n | awk '{a[NR]=$1} END {print a[int((NR+1)/2)]}')
echo "METRIC runtime_s=$median"
```

## checks.sh (optional)

Correctness gate; a non-zero exit makes the experiment `checks_failed`. Keep it fast.

```bash
#!/usr/bin/env bash
set -euo pipefail

<test command>
<typecheck or lint command>
```

## ideas.md

```markdown
# Ideas

## Backlog
- <idea>

## Tried
- run <n> <keep|discard|...>: <hypothesis> (<delta_pct>%). Learned: <one line>

## Dead ends
- <approach>: <why it cannot work here>
```
