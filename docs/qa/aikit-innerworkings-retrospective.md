# AIKit inner workings — retrospective from the continuous audit (waves 1–12)

Date: 2026-11-30. Scope: `projects/MemoryReconstruction`, observed while running twelve waves of four parallel subagents and landing each wave as a gate-verified commit. No docs connector was available in this session, so this report is a local Markdown file.

## 1. What AIKit actually does in this workspace

- **Governance layer.** `AGENTS.md` (Tier 1) is generated from `GUIDELINES.md`. Principles 000–019 bind everything; conflicts follow R6 order. The `aikit` skill supplies the runbook and command matrix.
- **Change tracking.** `disruption_recovery.py --track` classifies edits as A (none), B (docs/comments), C (everything else). Each commit carries a checkpoint on the same task ledger (`proper-game-audit`) with a Phase 2 plan (`--why --benefits --risks --mitigation`) and a Phase 4 result (`--checklists passed`), plus `disruption-recovery --validate-commit`. Milestones were counted `[252/252]` … `[262/262]`.
- **Knowledge base.** `.aikit/codebase_map.md`, `.aikit/decisions.md` (monotonic ADR register), `.aikit/guidelines.md`, and `README.md` are synchronized by `update-kb`. `check` runs `update-kb --check` as the `guidelines` gate.
- **Eight gates.** `hygiene`, `guidelines`, `secrets`, `test`, `lint`, `typecheck`, `build`, `mechanics`. `check --allow-dirty` gives a gates-only verdict on the working copy; `check --strict` verifies the committed tree and delivery readiness. `--wait` controls how long a gate may run.
- **UI contract.** `ui begin --since HEAD`, `ui allow-test`, `ui allow-cross`, `ui verify --json`, `ui finish --reviewed`. It enforces a 12-file diff budget and protected paths, and runs the fast proof. If the budget is exceeded, the working pattern was: commit first, then `ui begin` / `verify` / `finish --no-change --reason`.
- **Git discipline.** Conventional commit messages, explicit file-by-file staging (never `git add .`), pre-commit triad of tests/gates/diff, and no pushes. Every gate run ended with `8/8 gates passed` before a commit.
- **Art pipeline.** `scripts/generate_art_assets.py` regenerates the sprite sheets and data JSON; `scripts/audit_art_pass.py` verifies all 114 assets were brightened. Pixel guards use `tests/helpers/png-alpha.ts` (`frameAlpha`, `maskIoU`).
- **Subagent sweeps.** Four read-only `explore` agents per wave (items, UI, art, sim/data), each given the growing exclusion list. Findings became failing-first guards, then bounded fixes, then gates, then a conventional commit.

## 2. Strengths

1. **The gate set catches real regressions.** Nearly every wave had a legacy guard that failed after a fix (e.g. reduced-motion cascade assumptions, `confirmButton` call-site counts, `startExpedition(depth, seed)`, keyguide regex). Nothing could be committed until those were reconciled.
2. **`--strict` verifies the commit, not just the tree.** It repeatedly caught delivery-readiness issues (untracked guard files, UI task state) that `--allow-dirty` accepts by design.
3. **Failing-first guards are enforceable evidence.** Each wave's `tests/waveN-report-fixes.test.ts` was shown failing before the edit and passing after; this prevented speculative fixes.
4. **The ledger/checkpoint workflow survives long sessions.** Twelve waves, 48 subagent sweeps, and dozens of commits kept a single coherent task history with explicit risk/mitigation notes.
5. **Exclusion lists prevent duplicate work.** Agents repeatedly confirmed a candidate was already fixed, which kept later waves focused on genuinely new defects.
6. **Explicit staging and conventional commits make the history bisectable.** Each wave is one atomic commit with a clear message and a small, reviewable diff (except regenerated art waves).
7. **The knowledge-base gate is strict about structure.** It caught a heading-level skip in `.aikit/decisions.md` that a human had missed for months.
8. **The UI contract forces a review step.** Even when the diff budget required a retroactive review, a review still had to happen and be recorded.

## 3. Gaps, bugs and friction encountered

### Tooling / workflow

- **Concurrent gate runs are unsafe.** Starting `check` while another `check` was running produced `skipped: the cheap 'guidelines' gate failed first` and misleading failures in `test`, `lint`, `typecheck`, `build`, `mechanics`. Gates must be serialized.
- **Strict check is sensitive to concurrent UI commits.** Running `check --strict` while a `ui commit` was in flight failed with a 'verified working copy' message; rerunning sequentially passed 8/8.
- **A foreign binary change tightened a gate.** The workspace had modified `rust/prebuilt/win32-x64/aikit.exe` and `knowledge_ast.rs`; the new structural check flagged `decisions.md:9 heading-level-skip 1 -> 3`. Fixed by inserting `## Register` above the first ADR. This is a project-side workaround for a tool-side policy change.
- **UI diff budget of 12 files is too small for art waves.** Waves 2, 6 and 11 exceeded it and needed commit-then-retro-review instead of pre-commit verification. The workflow works, but the guarantee is weaker.
- **`ui allow-cross` does not cover protected test paths.** Existing test files modified by a new wave need `ui allow-test` with a reason; the first attempt failed before the correct subcommand was used.
- **`ui finish` semantics are easy to get wrong.** It needs `--reviewed`; with committed changes it also needs `--no-change --reason`. The error text does not make the committed-change path obvious.
- **Reports inbox overflows.** Every gate emitted `Reports inbox: ~1000 file(s), cap 20 (over its 20-file cap)`. There is no automatic compaction in this flow.
- **No jsdom dependency.** A behaviour test using `// @vitest-environment jsdom` failed with `Cannot find package 'jsdom'`. DOM behaviour guards had to be rewritten as source-text checks, which weakens confidence in UI lifecycle claims.
- **Dev server watches AIKit internals.** The Vite process eventually crashed with `EBUSY ... watch '.aikit/ui_task.json.bak'`. The watcher should ignore `.aikit/**` and `*.bak` files.
- **Stale/partial failure logs.** `last-failure/test.log` sometimes contained only `skipped: ...`; diagnosing required reading `guidelines.log` and re-running with `--all-gates` or sequentially.
- **`update-kb` must be rerun after every source change.** Forgetting it makes the `guidelines` gate fail; this is easy to miss in a long wave.

### Discipline / process

- **Several defects were regressions from earlier fixes in this same session.** Wave 7's Controls edit accidentally deleted the movement/aim/bolt rows (fixed in wave 8). Wave 8's merchant pre-roll advanced the seeded RNG on refusal (fixed in wave 9's sibling). Wave 10's notice was destroyed by the `render()` that followed it (fixed in wave 11). Wave 11's notice then leaked to every later screen (fixed in wave 12). Root cause: partial text replacement without reading a wide enough context, plus guards that only checked the new call existed rather than the full lifecycle.
- **Guards themselves needed iteration.** Static slices matched an earlier token with the same name; hue assertions forgot circular distance; a regex assumed a one-line array that Prettier wrapped; a test used an invented date key that `dailyBounty()` rejects. Each needed a correction before it was a trustworthy guard.
- **The exclusion list became a very long prompt string.** It is passed verbatim to four agents each wave. It should live in a file that agents read, with only a short pointer in the prompt.
- **One wave's item agent found nothing.** That is a valid result, but the workflow currently assumes every agent returns 1–2 defects; 'no new defect' should be an accepted first-class outcome.
- **Browser capture remained unavailable.** Earlier `Browser engine failed to start` errors meant no screenshot evidence; all evidence came from tests, source slices, and pixel helpers.

## 4. Fixes made and verification evidence

- Twelve consecutive commits: `6224554`, `24b26dc`, `841c178`, `52517ad`, `456a3e3`, `599cf38`, `f461700`, `ad86c6c`, `8f9b5f4`, `0b47a37`, `7ad2ca5`, `9357f4d` (plus review commits `0d6af49`, `ada64e9`, `c848166`).
- Roughly 86 bounded fixes with failing-first guards across item graphics, Sanctuary/HUD screens, actor/mob/boss art, and sim/data wiring.
- Every wave ended with `aikit check --allow-dirty` → 8/8, UI contract → `findings: []`, and `aikit check --strict --wait 180` → 8/8 gates passed on committed HEAD.
- Art regeneration repeatedly passed `114/114 assets brightened`; the Void Walker and the two eye-motif sheets were regenerated as needed.
- Project-side AIKit fixes this session: added `## Register` to `.aikit/decisions.md`; kept `.aikit/codebase_map.md` fresh; recorded UI reviews in `.aikit/ui_history.json`.

## 5. Recommendations

1. Add a gate-run lock and make `check` wait for or refuse concurrent checks with a clear message; never emit `skipped` failures for unrelated gates.
2. Make `check --strict` output machine-readable JSON (gate name, status, evidence path) so an agent can act on it without scraping logs.
3. Add `--allow-budget N --reason` to the UI contract for legitimate art/regeneration waves, with the reason recorded in `ui_history.json`, instead of forcing a retroactive review.
4. Ignore `.aikit/**` and `*.bak` in the Vite watcher; this alone would have prevented the dev-server crash.
5. Provide `jsdom` (or a tiny DOM shim) as a declared dev dependency so UI lifecycle guards can be behavioural rather than source-text-only.
6. Auto-compact the reports inbox above its cap, or make the cap warning actionable (point to the compaction command).
7. Store the audit exclusion list in a project file (e.g. `.aikit/audit_exclusions.md`) and give agents the path; stop embedding thousands of words in every prompt.
8. Add a post-edit diff-analysis gate that flags suspicious deletions in edited regions (line-count drop, removed rows), which would have caught the wave-7 Controls regression before commit.
9. Treat 'no new defect found' as a normal agent result; do not require a finding from every sweep.
10. Record an ADR when a fix causes a regression, naming the guard that would have caught it, so the lifecycle lesson is durable.

## 6. Bottom line

AIKit's strength is its enforcement: the eight gates, the strict committed-tree check, the ledger/checkpoint ceremony and the UI contract make it very hard to land unverified work. Its weaknesses are operational rather than conceptual — concurrency handling, an undersized UI budget for art waves, missing DOM test infrastructure, noisy report inboxes, and watchers that touch governance internals. The continuous-wave workflow itself worked: twelve waves produced gate-verified, bisectable progress, and the few regressions were caught by the next wave and fixed with their own guards.
