# Working on MemoryLab

Before editing, read this file, ROADMAP.md, docs/ARCHITECTURE.md, docs/SIMULATION_MODEL.md, relevant decisions, docs/TESTING.md and docs/PROGRESS.md. Inspect Git status and existing code. Identify dependencies and affected modules, then record a scoped plan. Implement only the explicitly authorized milestone. Stop after reporting it and wait for authorization, even when the next step is obvious.

## Responsibilities

Use independent agents when useful, with disjoint file ownership. Otherwise perform these reviews in sequence. Report only work actually done.

- Architecture owns module boundaries, public contracts, dependency direction, extension review and decisions.
- Simulation Engine owns validated configurations, operations, domain state and deterministic execution.
- Hardware Correctness checks address math, cache semantics, latency and simplifications against hand traces.
- Frontend owns responsive interaction, accessibility and visualization derived solely from engine output.
- Testing and QA independently checks criteria, invalid inputs, boundaries, invariants and regressions.
- Documentation keeps decisions, simulation model, roadmap and progress consistent.
- Integration and Review checks dependencies, quality, build and acceptance across modules.

## Rules

Keep src/core headless and instance-local. Use pure transformations, explicit collaborators and composition. Avoid speculative abstractions. Never hardcode hardware dimensions, policies, topology, traces, outcomes or statistics. Validate replaceable documented defaults and presets through the same path as custom input. Reject unsupported cases with field-specific diagnostics. Preserve exact address arithmetic and separate simulated time from host timing. Never infer hardware behavior in React.

Use strict TypeScript, PascalCase component files and types, camelCase functions and variables, kebab-case other modules, and adjacent *.test.ts or *.test.tsx suites. Justify new dependencies, prefer built-ins, review lockfile diffs and commit the lockfile with manifest changes. Keep runtime dependencies minimal.

Add independent normal, boundary and invalid tests for every feature. Reproduce bugs before fixing. Never weaken a correct expectation to pass. Run npm run verify and cover relevant UI flows in headless tests. Review architecture and hardware accuracy, update affected guides and decisions, then record checks, limitations, blockers and alternatives in progress and update roadmap status last. Done requires all acceptance criteria, passing tests, types, lint, formatting and production build, current documentation, preserved boundaries and no unrelated edits or future features. Report actual results and outstanding risks.

Preserve user changes. No destructive Git commands, nested repositories, secrets, generated builds in Git, pushes or deployments without explicit permission.

## Permanent verification rules

The user owns all manual browser testing. These rules override any earlier requirement for agent-led browser or visual verification in the project guides and milestone plans. Apply them to every agent.

- Do not use the in-app browser, automate a browser, interact with a UI manually, capture or analyze screenshots, or perform visual desktop or mobile verification.
- Use targeted headless unit, integration and regression tests during development. Run the complete automated verification suite at the end, including type checking, linting, formatting checks and the production build.
- Supply exact launch commands and a concise manual checklist with expected results. Distinguish automated results from user acceptance. When manual checks remain, mark implementation complete pending user acceptance, stop and wait for feedback.
