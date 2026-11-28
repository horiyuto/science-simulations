# Science Simulations contributor instructions

## Scope

- Work only in this repository. Read README, the assigned Issue, relevant source records, implementation, and tests before making changes.
- GitHub Issues/PRs are the authoritative task record. Do not edit sibling projects, Obsidian, personal documents, or coordinator session files.
- Owner decision (2026-11-28): remove school-level catalogue entries and lessons (elementary to upper secondary), rather than freezing them. Keep university examples and visually rich university-and-beyond topics registered in the `advanced` stage of `curriculum/catalogue.json`. Do not restore school-level lessons without a new owner decision.
- Work on one bounded Issue and one PR at a time. Do not create further Issues, agents, schedules, deployments, or persistent services. The coordinator handles sequencing and merges.
- Write learner-facing text and PR descriptions in clear Japanese.

## Curriculum and source evidence

- School curriculum source records in `curriculum/sources.json` remain historical evidence, not active catalogue entries. Prerequisite links cover only the retained map; removing a school-level link does not mean that its knowledge is unnecessary.
- University subjects are institution-specific examples, not a universal compulsory curriculum. Include the institution and distinguish undergraduate and graduate material.
- `advanced` units are editorial themes named by academic field (for example dynamical systems or quantum mechanics). They are not mapped to a specific university syllabus and carry no `institution`. Keep `no_source` until a reference is actually recorded in `curriculum/sources.json`; state the model equations, parameters, and assumptions in the lesson instead of implying a verified syllabus or reference.
- Keep official curriculum facts separate from proposed prerequisite graphs, lesson groupings, simulation ideas, and editorial explanations.
- Record source URL, publisher, document edition when known, exact section/page/course identifier, reading scope, and verifier. A linked document is not a read document; an index is not a syllabus.
- The coordinator's supplied findings in `curriculum\sources.json` may be cited as supplied evidence. Do not claim to have fetched or checked a source yourself unless you did.
- Mark inaccessible, missing, partially read, and unchecked sources explicitly. Never fabricate course numbers, page numbers, grade placement, or source access.
- Do not substitute search summaries for primary evidence, bypass access controls, or reproduce full PDFs, textbooks, existing simulations, third-party lesson prose, images, or videos.
- Coverage, source verification, implementation, scientific review, browser verification, and demonstrated learning effectiveness are different states. Do not conflate them.

## Implementation

- Prefer static HTML/CSS/JavaScript, ES modules, and native SVG/Canvas/WebGL/MathML where appropriate. Keep the site free of runtime third-party services and libraries. Build 3D views with Canvas 2D projection or native WebGL, not three.js or similar libraries, unless the owner approves a library after a license review.
- For 3D and other heavy visualisations, provide pointer and keyboard view controls with a reset; a clear message or fallback when a required browser feature such as WebGL is unavailable; and textual/numeric summaries of what the picture shows. Bound grid sizes, iteration counts, body/point counts, and per-frame work so the page stays responsive on a phone, and stop animation loops while paused or hidden.
- Keep model code deterministic. Stochastic models use an explicit seeded pseudo-random generator, not `Math.random`, so results can be reproduced and tested.
- Use a small data-driven lesson catalogue and shared navigation/controls. Do not build a general-purpose simulation engine or plugin framework before a concrete need exists.
- Isolate deterministic calculation/model functions from rendering and UI state. Use explicit units, validated finite inputs, and clear errors.
- Handle zero denominators, singularities, empty states, invalid routes, extreme valid parameters, and non-finite results. Do not silently clamp scientific results or return plausible-looking substitutes.
- Explain model assumptions, display scaling, omitted effects, valid ranges, and numerical limitations alongside the lesson. A 2D slice of a 3D field is not 2D electrostatics.
- Use bounded data and calculation work. For animation, provide play/pause/reset and bounded time steps; do not equate display-frame counts with physical time.
- Associate every control with a visible label and keyboard support. Provide textual/numeric alternatives to diagrams, readable focus styles, adequate contrast, narrow-screen layouts, and reduced-motion behavior.
- Do not auto-save learner data, transmit input, place it in URLs, add accounts, analytics, advertising, AI APIs, external fonts, or CDNs.
- Retain existing behaviour and integrate prior work. Only mark lessons as implemented when their registered route/renderer exists and is tested; planned catalogue items must not open broken or fake simulations.

## Verification

- Prefer Node's built-in test runner for pure models and catalogue integrity. Add tests for the exact required invariants, expected results, and invalid inputs.
- Use an existing package manifest and commands once present. No dependency installation is needed for this documentation bootstrap. Do not install tools until there is a concrete implementation need and manifest change or a missing-dependency failure.
- Check unique IDs, source references, prerequisite references/cycles, and consistency between catalogue status and runnable lessons.
- Mathematical and scientific tests need meaningful independent expectations, not only snapshots or self-comparison.
- For numerical simulations, test against known exact values, conserved quantities with stated tolerances, symmetries, known patterns, or convergence as the step size shrinks. Keep per-point formulas in pure JavaScript functions so they can be tested; if a WebGL shader repeats a formula, test the JavaScript reference and compare sample points where practical.
- State exactly which browser, viewport, input method, and accessibility behaviour were actually exercised. DOM stubs and unit tests are not real-browser or learner testing.
- Do not weaken tests, skip failures to claim success, create fake browser evidence, or change security/permission/trust settings to make a task pass.
- Do not use the owner's visible Edge/KiCad windows. Any unavailable browser verification remains explicitly pending.
- Stop temporary preview/test servers after verification. Do not leave a service running without an explicit need and permission.

## Delivery and boundaries

- Commit/push only the assigned working branch. Never directly push main, merge your PR, use administrative overrides, or change protections.
- The PR must describe the change, actual commands/results, source reading, known limitations, and unmet acceptance conditions in Japanese.
- Only the bounded implementation Issue may be a closing reference. Do not close the parent milestone while other prototypes or acceptance work remain.
- Propose at most three concrete follow-ups with dependencies; do not execute or assign them yourself.
- Owner decision (2026-11-28): this repository is public, and `.github/workflows/pages.yml` deploys `site/` from `main` to GitHub Pages after tests and catalogue checks pass. Do not change Pages, deployment, Actions permissions, repository visibility, or protections, and do not add other hosting, persistent access, purchases, contracts, external messaging, hardware operation, or real chemical experiments without a new owner decision.
- Everything here is publicly visible. Never commit or post personal email addresses, credentials, tokens, or private business information in files, commit messages, Issues, or PRs.
- The repository is unlicensed with all rights reserved. Do not add a license or import third-party assets without an applicable approval and license review.
