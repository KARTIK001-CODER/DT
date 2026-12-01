# Movie Discovery App — CI Pipeline (Day 7)

This project implements a **Movie Discovery** core module (filters, watchlists, and recommendation ranking) paired with a **GitHub Actions CI workflow** that installs dependencies, runs ESLint, and executes unit tests on every `push` and `pull_request` to `main`.

## Project Structure

- `.github/workflows/ci.yml` — GitHub Actions CI pipeline (`Movie Discovery CI`).
- `src/movieDiscovery.js` — Core logic:
  - `filterMovies(movies, filters)` — Filters by genre, minimum rating, release year range, and title query.
  - `Watchlist` — Adds/removes movies with duplicate prevention and catalog validation.
  - `rankRecommendations(movies, preferences)` — Scores and ranks movies by preferred genres, rating, and recency while excluding already-watchlisted movies.
- `src/sampleCatalog.js` — Sample movie catalog used by tests.
- `test/movieDiscovery.test.js` — Passing unit test suite (`8` tests across `3` suites).
- `test/failing-scenario.demo.js` — Standalone failing-test demonstration simulating a bad PR.
- `eslint.config.js` — ESLint v9 flat configuration (`no-unused-vars`, `eqeqeq`, `no-var`, `prefer-const`).

## How the CI Pipeline Blocks Bad Changes

1. **Automatic triggers**: The workflow in `.github/workflows/ci.yml` runs on every `push` to `main` and every `pull_request` targeting `main`.
2. **Clean environment**: GitHub Actions provisions a fresh `ubuntu-latest` runner with Node.js `22`, checks out the commit, and runs `npm install`.
3. **Static gate (`npm run lint`)**: ESLint checks `src` and `test`. Syntax errors, unused variables, loose equality (`==`), or `var` declarations fail immediately with a non-zero exit code, stopping the job before tests even run.
4. **Behavioral gate (`npm test`)**: `node --test test/*.test.js` verifies filtering, watchlist invariants, and recommendation ranking. If any assertion fails, `node --test` exits with code `1`, marking the `lint-and-test` job as **failed**.
5. **Merge protection**: With GitHub branch protection enabled on `main` (requiring the `Lint and Test Movie Discovery App` status check to pass), GitHub blocks the **Merge pull request** button until the author pushes a fix and the workflow turns green.

## Failing-Test Scenario (One Failure Case)

**Scenario**: A developer opens a pull request that accidentally inverts the sort order in `rankRecommendations` (ranking the lowest-scored movie first instead of highest-scored).

In `test/failing-scenario.demo.js`, `buggyRankRecommendations` reverses the ranked list and asserts that `"Dune: Part Two"` (`m2`, rating `8.6`, Sci-Fi) is ranked `#1` for a Sci-Fi preference. Instead, `"Spy Kids: Armageddon"` (`m5`, rating `4.3`, Action/Comedy) appears at index `0`.

Running `npm run test:fail-demo` fails with exit code `1`:

```text
AssertionError [ERR_ASSERTION]: Expected 'Dune: Part Two' (m2) to be ranked #1 for Sci-Fi preference

'm5' !== 'm2'
```

In CI, this non-zero exit code fails the `Run unit tests` step, reports a red check on the pull request, and prevents the broken ranking logic from reaching `main`.

## Assumptions

- **Node.js runtime**: Targets Node.js `22` (uses built-in `node:test` and `node:assert/strict` with zero external test framework dependencies).
- **Dependency installation (`npm install` vs `npm ci`)**: The repository root `.gitignore` ignores `package-lock.json`. Because `npm ci` fails if `package-lock.json` is not committed, the workflow uses `npm install`. If `package-lock.json` is committed in a standalone repository, `npm ci` with `cache: "npm"` should be used for deterministic installs.
- **Workflow path placement**: The workflow is placed at `Day 7/.github/workflows/ci.yml` to keep all deliverables inside `Day 7`. GitHub Actions only discovers workflows in `.github/workflows/` at the **repository root**; if `Day 7` is kept inside a monorepo, copy `ci.yml` to the root `.github/workflows/ci.yml` and add `defaults.run.working-directory: "Day 7"`.
- **Branch protection**: Blocking PR merges requires configuring GitHub branch protection rules on `main` to require the `Lint and Test Movie Discovery App` status check.

## How the Result Was Tested

Verified locally in `Day 7` using Node.js `v22.20.0` and npm `10.9.3`:

1. **Install dependencies**:
   ```powershell
   npm install
   ```
   Result: Exit code `0`, `added 86 packages`, `0 vulnerabilities`.

2. **Run linter and unit tests**:
   ```powershell
   npm run lint
   npm test
   ```
   Result: `npm run lint` exited with code `0` (no lint errors). `npm test` exited with code `0` (`tests 8`, `suites 3`, `pass 8`, `fail 0`).

3. **Run failing-test scenario**:
   ```powershell
   npm run test:fail-demo
   ```
   Result: Exited with code `1` (`tests 1`, `pass 0`, `fail 1`, `ERR_ASSERTION: 'm5' !== 'm2'`), confirming the test suite catches and blocks the ranking regression.
