# Changelog

All notable changes to SkillBench will be documented in this file. The project follows [Semantic Versioning](https://semver.org/).

## Unreleased

## 1.1.0 — 2026-10-31

### Improved

- Exact repeated paragraphs are detected throughout long instruction files, including beyond the 500-paragraph fuzzy-comparison budget. Near-duplicate checks remain bounded.
- Repository scans limit concurrent instruction-file reads and count per-file findings in one pass. The 120-file guard also checks that finding totals agree.
- CI, package-integrity checks, and the labeled rule benchmark continue to cover Node.js 20 and 22, Windows, and macOS.
- Scheduled Dependabot version-update pull requests are disabled; dependency upgrades now follow manual release review.
- The publish workflow can release a validated version bump from `main`, verify the npm registry and installed CLI, then create a tag and GitHub Release pointing at that exact commit. Tag-triggered runs remain idempotent.

### Fixed

- Update Zod and the locked brace-expansion dependencies to patched versions to resolve production dependency denial-of-service advisories.

## 1.0.0 — 2026-08-12

### Added

- The `Publish` workflow adds a read-only Node.js 24 release preflight plus guarded npm publication with provenance, registry metadata verification, 1.0 bootstrap support, version-tag validation, and GitHub release creation only after package publication succeeds.
- The `Package Integrity` workflow validates the real npm tarball as an installed consumer package on Node.js 20, Node.js 22, and Windows, including package-root ESM imports, published TypeScript declarations, the installed CLI, package contents, and a real scan.
- `pnpm run audit:prod` makes known high or critical production-dependency advisories an explicit release blocker without blanket ignores or automatic audit fixes.
- `docs/PERFORMANCE.md` and the `Performance Guard` workflow define a deterministic 120-file repository-scale baseline with auditable elapsed-time and RSS regression ceilings for the 1.0 release track.
- `docs/API.md` defines the package-root TypeScript compatibility contract, including supported runtime exports, public types, safe-fix semantics, benchmark behavior, and post-1.0 SemVer expectations.
- Exact runtime-export tests and a compile-time public-type contract now make accidental root API additions/removals fail CI.
- `skillbench benchmark <manifest>` measures case-by-rule precision, recall, built-in-rule coverage, false positives, and false negatives from a labeled YAML corpus.
- The maintained repository corpus combines six full-stack fixtures with deterministic generated threshold fixtures: 17 labeled cases cover all 24 built-in rules at strict 100% precision, 100% recall, and 100% rule-coverage thresholds.
- Generated benchmark inputs are reproducible and isolated from local SkillBench configuration; expected rule labels remain human-authored and are never regenerated from analyzer output.
- The rule benchmark is available through the public TypeScript API and runs against both source and built CLI paths in verification.
- `docs/1.0-RELEASE-CRITERIA.md` defines auditable blockers for deterministic rule quality, CLI/API stability, safe writes, schema compatibility, packaging, security, performance, and release execution.
- `skillbench fix --write` can apply a deliberately narrow class of deterministic safe fixes while the default fix mode remains read-only.
- The initial safe writer removes only exact duplicated plain-prose paragraphs reported by `SB003`; structural Markdown, code, near-duplicates, and ambiguous findings remain review-only.
- `skillbench fix --backup` creates non-overwriting `.skillbench.bak` copies before modified files are written.
- Safe fix plans carry source hashes and reject stale writes when a file changes after planning.
- Public `planSafeFixes` and `applyFixPlan` APIs support audited integrations and custom tooling.

### Changed

- `pnpm release:check` now includes full deterministic verification, production dependency audit, real installed-tarball smoke testing, and package dry-run validation before publication.
- Built CLI verification exercises the documented production command surface after every build, including Unicode and spaced paths, CRLF input, `--output`, `--no-color`, JSON stdout purity, safe fixes, regression exits, initialization, badges, and the labeled rule benchmark.
- Chinese and English READMEs document the safe-write behavior, 24/24 rule benchmark gate, public API contract, release process, and stable 1.x compatibility promise.
- The packaged file allowlist includes `docs/API.md` so npm consumers receive the supported API contract.
- Source verification and pre-publication checks fail when the repository rule corpus misses any declared precision, recall, or coverage threshold.
- Benchmark machine reports keep manifest-relative portable paths rather than runner-specific absolute working-directory paths.
- Built CLI smoke tests regenerate and rerun the full labeled benchmark on Node.js and both supported desktop runner platforms.
- Safe-fix writes are staged into same-directory temporary files and committed with rename-based replacement instead of direct truncating writes.
- Safe-fix apply revalidates all planned sources before commit, preflights every backup destination, preserves permission bits, and attempts rollback if a later file replacement fails.
- Temporary safe-fix files are cleaned after successful writes and on recoverable failures; recovery backups are retained when rollback cannot complete.
- CI smoke-tests the built `dist/cli.js` executable on Node.js 20, Node.js 22, macOS, and Windows.
- Publishable package metadata includes README-linked documentation and SVG assets.
- Release verification includes a dry-run package check and pre-publish quality gates.
- GitHub Actions dependencies are pinned to immutable full commit SHAs, and checkout credentials are not persisted after repository setup.
- Repository CI uses `actions/checkout` 7.0.1 and `actions/setup-node` 7.0.0 while continuing to test the supported Node.js 20 and 22 runtimes.
- Dependabot checks npm/pnpm and GitHub Actions dependencies weekly and explicitly defers runtime dependency majors that require dropping Node.js 20 support.
- Superseded CI runs for the same pull request or branch are cancelled automatically.
- Copy-paste GitHub Actions examples use immutable Action references and a version-pinned SkillBench invocation.
- Maintainer release preparation is documented in `RELEASING.md`, with `pnpm release:check` as the complete local release gate.
- Automated tests keep package, runtime, README, demo, changelog, and canonical repository release metadata aligned.

### Fixed

- `skillbench init <directory>` creates missing nested directories, including paths with Unicode characters and spaces, before writing `.skillbench.yml`.
- The README copy-paste source CI examples invoke the required `scan` subcommand instead of passing the target directly to the command root.
- Stable issue fingerprints no longer change when a rule severity is overridden by configuration.
- SARIF artifact URIs encode reserved filename characters such as `#` and `?` as path data.
- The terminal demo and installation documentation now match the public 1.0 command surface.
- The SARIF workflow example no longer tries to install an unavailable package during the pre-1.0 development phase.

## 0.2.0 — 2026-08-11

### Added

- SARIF 2.1.0 reporter with rule metadata, source locations, remediation text, and deterministic fingerprints.
- GitHub Actions annotation reporter for native error, warning, and notice annotations.
- `skillbench compare` / `skillbench diff` regression analysis for score, token, issue, and compatibility changes.
- `skillbench rules [ruleId]` for machine-readable rule discovery and human-readable rule explanations.
- `--output <path>` support for analysis and comparison reports.
- Public reporter and comparison APIs for integrations.

### Changed

- Repository metadata now points to the canonical `EpochTX/skillbench` repository.
- CI now includes an explicit TypeScript typecheck step.
- Documentation includes SARIF, GitHub annotations, and regression-comparison workflows.

## 0.1.0 — 2026-08-11

### Added

- Static analysis for Agent Skills and five coding-agent instruction formats.
- Twenty-four deterministic instruction, safety, efficiency, portability, and maintainability rules.
- Explainable weighted scoring with diminishing deductions for repeated findings.
- Token, duplication, compatibility, security, suggestion, JSON, CI, and badge output.
- Cross-platform Node.js 20+ CLI with directory discovery and YAML configuration.
