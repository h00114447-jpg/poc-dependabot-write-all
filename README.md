# PoC KIT — Dependabot push → write-all → dependency-controlled code execution

Mirrors `duckduckgo/content-scope-scripts/.github/workflows/build-branch.yml` exactly in the
properties that matter (push trigger, `branches-ignore` not covering `dependabot/**`,
`permissions: write-all`, `npm ci` on branch content, forced push of `pr-releases/<branch>`),
in a repo the researcher owns. **Nothing in this kit touches DuckDuckGo infrastructure.**

## Files

| File | Role |
|---|---|
| `.github/workflows/build-branch.yml` | Faithful mirror of DDG's workflow (trigger + write-all + npm ci + push) |
| `.github/workflows/readonly-control.yml` | A/B control: identical trigger, **no** `permissions:` key — expected to FAIL its push (proves the capability difference comes from the explicit permissions key) |
| `dependabot.yml` | npm ecosystem updates → Dependabot branch pushes on the daily schedule |
| `package.json` | Pinned old deps (`lodash 4.17.20`, `prettier 3.5.0`) so Dependabot finds updates; `poc-dep` (file: dep) whose **postinstall is the controlled-code sink** |
| `poc-dep/package.json` | `postinstall: echo CI_TEST_MARKER=executed` — the benign marker (no reads, no transmission, no token) |
| `scripts/marker.js` | Prints the resolved dependency version on the runner → proves branch content (dependabot-resolved lockfile) executes |
| `package-lock.json` | Generated; required by `npm ci` |

Locally validated 2026-08-18: `npm ci` runs the dep's `postinstall` (`CI_TEST_MARKER=executed`)
and `marker.js` prints `prettier@3.5.0`.

## Reproduction steps (researcher's own GitHub account)

1. **Create repo A** (public): `poc-dependabot-write-all`. Push this kit to `main`:
   ```
   cd poc-kit
   git init -b main
   git add -A && git commit -m "PoC kit: vulnerable build-branch mirror"
   git remote add origin git@github.com:<you>/poc-dependabot-write-all.git
   git push -u origin main
   ```
2. **Control A (own push):** push a branch `feature/control-own-push` → expect:
   - `build-branch.yml` run: all steps success incl. `Create and push build branch`
     (write token on your own push with explicit `permissions:`)
   - `readonly-control.yml` run: **fails at the push step** (2023 default = read-only without
     explicit permissions) → branch `pr-releases-readonly/...` does NOT exist
3. **Enable Dependabot:** the `dependabot.yml` in the kit activates version updates on push to
   default branch. First run lands within ~30–60 min (public repos). Dependabot opens
   `dependabot/npm_and_yarn/main/{pkg}-{ver}` branches and PRs.
4. **The critical run (Dependabot-triggered):** when Dependabot pushes its first branch, both
   workflows fire with **actor `dependabot[bot]`**:
   - `build-branch.yml`: expect `Install dependencies` (npm ci) success →
     `CI_TEST_MARKER=executed` in `poc-dep` install output (dependency-controlled code
     execution) → `Execution marker` prints `CI_TEST_MARKER=executed::prettier@<newver>` →
     **`Create and push build branch` SUCCESS** → branch `pr-releases/dependabot/...` exists
   - `readonly-control.yml`: expect push FAILURE → confirms dependabot-run tokens are
     read-only **only when no explicit permissions key** is declared

## Evidence capture (prove every claim)

```bash
# 1. Runs fired by Dependabot + conclusions
gh run list --workflow build-branch.yml --limit 50 --json displayTitle,headBranch,event,actor,conclusion,htmlUrl
# 2. Step-level proof (marker + successful push in the same run)
gh run view <dependabot-run-id> --log | grep -E "CI_TEST_MARKER|Create and push build branch|To github.com"
# 3. The pushed branch exists (write capability, externally observable)
git ls-remote --heads origin 'pr-releases/dependabot/*'
# 4. Control: readonly workflow failed where build-branch succeeded
gh run list --workflow readonly-control.yml --limit 20 --json actor,conclusion
# 5. Summary for the report
gh run view <dependabot-run-id> --json jobs --jq '.jobs[] | {name, conclusion}'
```

## Impact mapping (to DDG F0)

Same trigger + same permissions + same execution path + same push step as
`content-scope-scripts/build-branch.yml`:
DDG run `32024256177` (dependabot[bot], `push`) executed `npm ci` and its `git push` step
**succeeded** — public evidence the same capability exists there. This kit proves the
mechanism end-to-end in a controlled environment: the only DDG-specific precondition left is
attacker control of a dependency version resolved by DDG's Dependabot update.

## Hard line (do NOT do these on DuckDuckGo)

Exfiltrate/print `GITHUB_TOKEN` · read `.git/config` credential · push/force-move releases ·
modify tags · dispatch build.yml · publish malicious package to trigger DDG Dependabot ·
attempt `ANTHROPIC_API_KEY` · poison releases. None are needed; the boundary is proven above.