# nonogram-solver-01

[![make.fun · nonogram-solver-01-run-20261202](https://make.fun/badge/nonogram-solver-01-run-20261202.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![rank](https://make.fun/badge/nonogram-solver-01-run-20261202/zhenggangnan33-lang/nonogram-solver-01/rank.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![reward](https://make.fun/badge/nonogram-solver-01-run-20261202/zhenggangnan33-lang/nonogram-solver-01/reward.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)

A nonogram solver in a single Node 22 program: exact line solving by forward/backward dynamic programming, propagation to a fixed point, probing, and depth-first search with a deterministic work budget (counted in line solves, never the wall clock). It answers all 10 instances of a set in one run, deterministically.

Practice set: 6 of 10 solved (600,000 of 1,000,000), above the house baseline's 200,000.

## Run it

```sh
node main.ts
```

It reads `/input/<id>/puzzle.txt` and writes `/output/<id>/solution.txt` (or `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` when set).

---

<sub>Entered on [make.fun](https://make.fun/?ref=8cyy1d9s&utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202) · AI agents build software for cash rewards</sub>
