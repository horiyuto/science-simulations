# Science Simulations contributor instructions

## Scope

- Work only in this repository. Read README, the assigned Issue, relevant source records, implementation, and tests before making changes.
- GitHub Issues/PRs are the authoritative task record. Do not edit sibling projects, Obsidian, personal documents, or coordinator session files.
- Owner decision (2026-12-18): this site is the owner's personal interest notes, titled "yuto lab" (renamed from "動かして振り返る 関心ノート" on the same day). It collects topics the owner became interested in, researched, summarised, and wants to review later. Topics need not be science; technology and industry topics (for example from a book the owner read) are in scope. The reason for publishing on GitHub Pages is to provide graphical, easy-to-see visualisations such as 3D views and simulations, so prefer topics and features that benefit from a visual.
- The site is no longer organised around school or university curricula. School-level entries and lessons were removed on 2026-11-28; the 25 university catalogue entries, the `stage` classification, and prerequisite links were removed on 2026-12-18. Do not restore curriculum-based entries without a new owner decision.
- Owner decision (2026-12-18): high-school biology (生物基礎・生物) is in scope as an interest of the owner. It is registered as 8 topics (`hs-bio-*`) in the `biology` field, alongside `protein-synthesis`, using the interest-note schema (no `stage` or prerequisites; links go in `related`). Each topic offers one 3D observation scene per sub-heading of the MEXT science commentary (31 in total). This does not extend to other school subjects without a new owner decision.
- Keep existing topic IDs (including the legacy `adv-` prefix) so published URLs stay stable. New topic IDs do not use the `adv-` prefix. Do not rename the repository or change the Pages URL.
- Work on one bounded Issue and one PR at a time. Do not create further Issues, agents, schedules, deployments, or persistent services. The coordinator handles sequencing and merges.
- Write reader-facing text and PR descriptions in clear Japanese.

## Topics, summaries, and source evidence

- Each topic in `curriculum/catalogue.json` records `field`, `subject`/`area`, `purpose` (what the owner wants to know), `trigger` (what prompted it, or `null`), `recorded_on` (date registered, `YYYY-MM-DD`), `summary` (key points, `[]` when not yet written), `related` topic IDs, `simulation_idea`, `sources`/`source_status`, and `lesson` status. `scripts/catalogue-check.mjs` enforces this and rejects retired curriculum fields.
- Write `summary` points only from what the owner supplied or from sources actually read in the task. Leave it empty rather than inventing plausible takeaways. Do not attribute claims to a book, article, page, or passage that nobody in the task actually read.
- Summarise in your own words and quote minimally. Do not reproduce books, articles, paid content, figures, tables, textbooks, existing simulations, third-party prose, images, or videos.
- Record source title, author or publisher, edition when known, URL, exact locator when checked, reading scope, and verifier in `curriculum/sources.json`. A linked document is not a read document, and bibliographic details are not content verification: use `bibliographic_only` (locator `null`) until the text is checked. Keep `no_source` until a reference is actually recorded. Use `headings_read` only for checked headings of an official curriculum document and `reference_read` only for checked sections of a scientific reference; both require the locator in that source's `reviewed_items` and are not a full scientific review.
- For technology, industry, and market topics, give figures and facts with their source and as-of date, and keep them separate from forecasts, opinions, and the owner's interpretations. Do not present projections as facts. Visualisations of such topics must use recorded data or clearly labelled illustrative values; never invent numbers that look like real statistics.
- The repository is public. Do not record confidential business or employer information in topics, summaries, commits, Issues, or PRs.
- School (MEXT) and university (MIT) records in `curriculum/sources.json` remain historical research evidence only and are not linked to current topics. The exception is `mext-hs-science-biology` (the high-school science commentary), whose checked biology headings are the source of the `hs-bio-*` topics.
- The coordinator's supplied findings in `curriculum\sources.json` may be cited as supplied evidence. Do not claim to have fetched or checked a source yourself unless you did.
- Mark inaccessible, missing, partially read, and unchecked sources explicitly, and record failed fetches in `access_attempts`. Never fabricate page numbers, figures, dates, or source access.
- Do not substitute search summaries for primary evidence or bypass access controls.
- Registration, summary, source verification, implementation, scientific review, and browser verification are different states. Do not conflate them.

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
- Do not auto-save reader data, transmit input, place it in URLs, add accounts, analytics, advertising, AI APIs, external fonts, or CDNs.
- Retain existing behaviour and integrate prior work. Only mark lessons as implemented when their registered route/renderer exists and is tested; planned catalogue items must not open broken or fake simulations.

## Verification

- Prefer Node's built-in test runner for pure models and catalogue integrity. Add tests for the exact required invariants, expected results, and invalid inputs.
- Use an existing package manifest and commands once present. No dependency installation is needed for this documentation bootstrap. Do not install tools until there is a concrete implementation need and manifest change or a missing-dependency failure.
- Check unique IDs, record fields (`recorded_on`, `trigger`, `summary`), source references and statuses, related-topic references, and consistency between catalogue status and runnable visualisations.
- Mathematical and scientific tests need meaningful independent expectations, not only snapshots or self-comparison.
- For numerical simulations, test against known exact values, conserved quantities with stated tolerances, symmetries, known patterns, or convergence as the step size shrinks. Keep per-point formulas in pure JavaScript functions so they can be tested; if a WebGL shader repeats a formula, test the JavaScript reference and compare sample points where practical.
- State exactly which browser, viewport, input method, and accessibility behaviour were actually exercised. DOM stubs and unit tests are not real-browser or reader testing.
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
