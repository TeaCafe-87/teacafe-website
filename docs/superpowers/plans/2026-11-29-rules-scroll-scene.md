# Rules scroll scene (rules-01) Implementation Plan

> Executed natively in one session (user said "start"; PR at the end).

**Goal:** rules.html becomes the four-chapter ink scroll over the rules-01 film (day/night × desktop/portrait).
**Architecture:** scroll-scene.js drives the film (gains `sources.night` + theme switch); new rules-scene.js projects camera.json hotspots (lanterns, 12 steles) every presented frame and owns lanterns + seal; rules-rubbing.js is the single-stele rubbing dialog; rules-live.js the ambient canvas (cranes, mist, glows, stars).
**Spec:** docs/superpowers/specs/2026-11-29-rules-scroll-scene-design.md, handoff docs/scenes/rules-01/HANDOFF.md.

## Global constraints
- Rule copy verbatim from the handoff appendix (user's Downloads version: no emoji, rule 9 "看到作弊請到Discord中檢舉，查證屬實有獎勵"). `<li><b>標題</b><span>說明</span></li>`, newlines as `<br>`.
- Projection: `x = (u − cx)/w × W + W/2`, `y = (v − cy) × paintingAspect / w × W + H/2`, then object-fit cover (focus .5,.5).
- Steles clickable only when camera layer is "B" and p ∈ [0.62, 0.90]; lanterns when layer "A" and p ∈ [0.22, 0.40].
- localStorage keys `teacafe-rules-sealed`, `teacafe-rules-rubbed`, all access in try/catch. Nothing sent to the backend.
- Stops `0.03,0.315,0.77,1`. Reduced motion / Save-Data / media error → static page with every rule readable.

## Review focus
1. Theme switch mid-scroll keeps position and hotspots (same camera for both themes).
2. No JS: all twelve rules, both lantern texts and the resident text visible.
3. Keyboard: Tab reaches lanterns and steles; Enter opens, Esc closes, focus returns.
4. `#rule-3` on load opens stele 3 after the film is ready (or the static list scrolls to it).
5. Portrait phones (320 px): stele hit areas never overlap; summit copy fits.

## Tasks
1. Engine: `sources.night`, `teacafe-theme` listener + minute re-check, poster swap, `data-scene-theme`. Test: tests/rules-scene.mjs asserts manifest + engine strings.
2. rules.html markup + rules-01.json manifest + rules.css; remove #intro/#features; update tests/home-journey.mjs (rules leaves the shared film).
3. rules-scene.js: projection, lantern dialogs with glow, stele buttons, seal.
4. rules-rubbing.js: zoom snapshot, rice paper, drag-to-ink reveal, prev/next, #rule-n, rubbed marks.
5. rules-live.js: cranes (day), mist bands, lantern/pavilion glow + stars (night), denser mist in the gate transition; ink-fluid hookup.
6. Title font rebuild (EXTRA += 已讀全碑已拓), site-copy-core rules selectors, CI list, docs.
7. Browser verification at 320–1440 px, day/night, keyboard; screenshots; commit; PR.
