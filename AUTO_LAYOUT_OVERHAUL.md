# Automatic layout overhaul

This is the single implementation roadmap for the automatic layout overhaul following the UI finalization release. Complete and verify one phase before beginning the next. The native project format and established UI remain compatible unless a later phase explicitly requires a change.

## Purpose and acceptance criteria

| Command | Intended outcome | Must not do |
| --- | --- | --- |
| Auto-Pack | Recover space by tightening and repositioning elements and topics, then consolidate content onto as few existing pages as practical. | Shrink printed text or math; separate related topics unnecessarily; lose content. |
| Auto-Cram | Fit the requested page allocation, first by reflow and spacing and then by the least necessary selective reduction of printed text/math. | Drop topics, violate the minimum type size, or delete protected pages and drawings. |
| Auto-Fill | Make a valid, already allocated sheet more readable by growing printed content and using genuinely available space. | Add filler content, violate the allocation or type-growth limits, or report success based solely on a large empty frame. |
| Auto-Fit and related tools | Fit content safely inside the selected bounds, with the command's documented scope. | Change unrelated content or undo another tool's intended result. |

All tools must respect hierarchy, locks, explicit manual geometry, document/page bounds, configured columns and clearances, reserved folios, foreground drawings, scope and content identity. Manual overlap permission is not permission for automated placement to create collisions. Candidates must be previewable, reversible, validated before application and rejected if the source changed while the preview was open. An unsuccessful search must not mutate the document. Use measured renderer geometry rather than fixed character-width estimates. Group and page preferences should guide otherwise valid alternatives; they do not override hard constraints.

## Baseline findings

The pre-overhaul audit found that the existing toolbar handlers share a width/column candidate generator but optimize different goals only partially. Large documents take a shortcut rather than pursuing better geometry; the search often accepts the first valid arrangement. Representative cases identified in the audit:

- A 72-topic, three-page Pack fixture could be consolidated much further (a feasible 70/2/0 arrangement was found), but the existing Pack kept content spread across the pages.
- Cram's uniform size reduction can be blocked by one naturally small element at the minimum even when reducing a different element would fit the page target.
- A 71-topic Fill fixture stopped at +0.3 pt with approximately 27% utilization despite remaining space. A large nearly empty frame was mistaken for complete utilization.
- Foreground drawings could be covered by Pack without a collision warning.

These cases are regression targets, not claims that Phase 1 fixes all command objectives.

## Phase 1 — Shared constraints, measurement and collisions — COMPLETE

- Added `layout-core.js`, the reusable geometry, measurement, space-accounting and proposal-contract foundation.
- Use common rectangle intersection, bounds, clearance and placement checks for automated candidates. Reserve foreground drawing envelopes and folios outside reserved margins; preserve all drawings. Behind-topic drawings explicitly permit overlap.
- Count the clipped union of occupied rectangles once, calculate unblocked area and expose the largest free axis-aligned rectangle. Keep frame coverage separate from rendered content footprint. The latter uses browser text-range, formula, image and plot bounds clipped to their containers, not literal ink pixels.
- Centralize candidate measurement, reuse identical measurements within each search, and invalidate by content, width, styles, font adjustments, formula boxing, frames and table widths. Batch measurement work for the existing cancellable search.
- Index native hierarchy and effective styles by stable ID; distinguish geometry permissions from scope and formatting permissions. Validate document/page identity, protected content, unrelated order, parent relationships, locks, manual geometry, typography preservation for Pack, and requested page allocation for Cram. An element-scoped change is permitted without authorizing its topic shell or siblings.
- Validate actual automatic proposals with the renderer and the contract before applying. Reject stale proposals by source identity and revision. Update review metrics to account for actual allocated page area, union coverage and reserved obstacles.
- Integrate shared geometry/measurement with the existing manual-sizing and placement helpers without changing the native format or replacing the existing optimization objectives.

### Phase 1 verification

- `node layout-core.test.cjs`: 80 seeded geometry cases compared with an exhaustive grid oracle; measurement-cache invalidation; scope and lock protection; safe drawing placement and undo; distinction between frame and rendered-content coverage; stale-preview rejection.
- Offline Chrome: all 20 original functional suites and the new foundation suite passed. Two original element-scope suites initially exposed an overly strict parent-object comparison; fixed it, added an explicit regression test and reran both suites successfully.
- `node visual.test.cjs`: all 91 visual states captured without detected overflow, clipping or unnamed visible controls; comparison against the UI Phase 5 reference showed only small rendering-rounding differences (at most 52 pixels and at most two intensity levels per changed image).
- `node release.test.cjs` with the UI Phase 5 baseline: seven bundled fixture comparisons, 13 pages, 83 topics and 438 elements; unchanged renderer text and inline styles, PDF text and text geometry.

Known limits: drawing envelopes are deliberately conservative; exact free-rectangle calculation applies to rectangular obstacles; measured content footprint approximates occupied visual regions, not individual glyph pixels. Phase 1 retains the existing conservative anchored-topic policy and existing bounded candidate search. Fill's old stopping criterion, Pack's large-document shortcut, Cram's uniform-reduction ceiling and custom table-width protection are still assigned to later phases. No live deployment was performed for this phase.

## Phase 2 - Auto-Pack objective and redistribution - COMPLETE

- Optimize lexicographically for feasible, content-safe layouts, fewer occupied pages/overflow topics, reduced fragmented whitespace, compact topic geometry, related-group adjacency and stable reading order; preserve allocated page count and all effective type sizes.
- Explore width/column choices, recursively reflow children, shrink outer frames to measured content and use alternate placements rather than retaining an inferior in-place solution simply because it is valid. Respect explicit table widths and fixed media/geometry.
- Remove blanket large-sheet behavior that skips useful candidates. Bound search effort and retain the best valid result, not just the first valid result. Keep foundation/related topics together where feasible, respect preferred pages and prevent invalid page transfers.
- Reproduce the 72-topic baseline and demonstrate materially improved consolidation without font reduction, content loss or collisions; include locked, grouped, strict-column and narrow-equation cases.

### Implementation

- `auto-pack.js` replaces the toolbar Pack search with complete-layout candidate evaluation. The score prioritizes topics within the requested allocation, fewer occupied pages, group integrity, preferred pages, consecutive/earlier occupied pages, reusable contiguous free area and compact frames, then reading order and movement. Page preferences are soft; fixed geometry and compatible page settings are hard constraints.
- Compare a legal existing arrangement, tighter in-place shapes, ten complementary horizontal/vertical redistribution passes, and up to two leading-page-prefix passes. The latter compare allocations of the same occupied-page count while preserving page preferences where feasible. All passes retain the best complete feasible geometry; no topic-count cutoff disables redistribution. Each placement uses both left and right blocker edges, measured width/column variants and configured gaps. Large searches yield between jobs for cancellation.
- Reflow children before shrinking topic frames, using internal column layouts with full-width fallback for wide equations, subheadings, dividers and tables. Preserve authored table column percentages, media widths/ratios and existing media frame height (height may expand when required to avoid clipping); preserve topic widths in Manual mode. Group foundations are allocated before related members where feasible. A group that cannot fit together can be split rather than dropping content; such splits are penalized.
- Preserve physical typography, native content, allocated page count, unrelated selection scopes, protected drawings and locked/manual geometry. Report occupied-page consolidation in the review without automatically deleting empty pages. Cram's page-removal and typography objectives and Fill's stopping/expansion objectives remain unchanged for Phases 3 and 4.

### Phase 2 verification

| Fixture | Phase 1 topic distribution after Pack | Phase 2 topic distribution after Pack | Result |
| --- | --- | --- | --- |
| Recreated 72-topic strict two-column large-document regression (three allocated pages, two-page target) | 24 / 24 / 24 | 60 / 12 / 0 | Overflow emptied, no font changes or collisions; allocation unchanged |
| Bundled 32-topic, 192-element engineering final (four allocated pages) | 8 / 8 / 8 / 8 | 24 / 8 / 0 / 0 | Two occupied pages; total boxed area 69% before Pack, 32% after Phase 1 Pack, 26% after Phase 2 Pack |

- `node auto-pack.test.cjs`: compare the same reproducible large fixture with `PACK_BASE_APP` set to Phase 1; assert content and printed-type identity, allocated/target page preservation, cancellation, undo/redo, repeat convergence, the bundled example's leading two pages, scoped isolation, media and explicit table widths, strict wide-equation fallback, Manual widths and atomic infeasible failure.
- All 22 functional suites passed (20 original plus both overhaul-specific suites). After adding the consecutive-prefix pass, reran Pack, drawing/geometry, scope, version and Pack-Cram-Fill workflow tests successfully. The workflow printed two pages retaining all 32 headings.
- Seven fixture comparisons retained exact renderer/PDF text and geometry (13 pages, 83 topics, 438 elements). All 91 visual states passed standalone structural checks on offline Chrome 159.0.8154.113. Review-layout proposal image and metrics changed as intended. Two expanded image dialog captures differed from the Phase 1 reference by only 27 pixels each, visually reviewed with no visible layout regression; the previous strict pixel comparison rejects those small rendering differences. Other states matched within the existing rounding tolerance.

Known limits: finite greedy passes do not prove a globally minimum page count or optimal whitespace. Consolidation takes priority over exact existing positions and may override preferred pages when needed; related groups split only when useful to satisfy stronger constraints. A topic with pinned children stays anchored conservatively. Manual-mode topic widths and preserved media dimensions limit feasible shapes. The additional candidate search can take longer than Phase 1; systematic performance optimization belongs to Phase 5. No live deployment was performed.

## Phase 3 - Auto-Cram selective type fitting - COMPLETE

- Use the improved Pack/reflow engine before shrinking. Target the requested page count and compare alternative arrangements.
- Find the least necessary physical point reduction by eligible text/math category and by topic/element pressure; honor explicit overrides, independent size limits, role bonuses, scaling and frozen/locked content. A minimum-size element must not stop other eligible content from shrinking.
- Produce accurate before/after size modifiers and minimum-size reporting. When a fit is infeasible, explain the binding constraint and retain the source. Never silently drop content or pages containing protected content.
- Reproduce the minimum-size blocker fixture; test independently reducible math/text, strict columns, large formulas and feasible/infeasible page targets.

### Implementation

- `auto-cram.js` uses measured Pack candidates and complete-layout scoring against the requested leading page allocation. Try rearrangement at the current type sizes first, then tighter spacing, and only then point reduction. Remove only unprotected excess pages after a valid fit; an empty trailing page may be removed without moving content. A locked or drawing-protected excess page prevents the proposal.
- Calculate separate physical reduction limits from rendered text, heading and formula channels, including role bonuses, explicit/inherited styles, scale and frozen adjustments. Unused font fields and uncaptioned images no longer impose a false minimum. A minimum-size or frozen element does not stop eligible neighbors from shrinking. Compare both-category, text-only and formula-only searches, then restore reductions selectively by pressured topic and element where possible. Verify actual rendered channel sizes against the plan and minimum before applying.
- Add independent text/heading and formula reduction controls under Fit limits, disabled when Allow smaller type is off. Keep Cram settings independent of Fill. For document-wide reductions, use the median eligible reduction as the baseline modifier for each category when applicable, with compensating local overrides to preserve actual planned sizes. Keep global modifiers unchanged for local scope or where an unfrozen protected channel prevents a global change. Review reports the actual reduction and modifiers, including local-only changes. Native project format remains compatible.
- Preserve pinned, frozen and otherwise protected content, explicit table widths and media dimensions. Scope element/topic Cram to its original bounds; allow measured reflow of page/document scope. Unsuccessful candidates and cancelled previews leave the document unchanged. Medium and large Cram searches yield for cancellation.

### Phase 3 verification

| Fixture | Before | Phase 3 result |
| --- | --- | --- |
| Strict-column minimum-size blocker, two allocated pages, one-page target | Phase 2 could not fit at the 6 pt minimum; oversized equation rendered at 10.275 pt | One page; equation 8.175 pt (-2.1 pt), 6 pt text and frozen type unchanged; formula modifier +0.5 to -1.6 pt |
| Bundled engineering final, 32 topics and 192 elements | Four allocated pages; original Cram regression expected failure at 6 pt | One page through measured reflow and tighter spacing, without any type reduction |
| Combined-capacity fixture, nine topics on three pages | Neither text-only nor formula-only reduction can safely meet one page | Both reductions enabled fit one page; pinned topic retained byte-for-byte |

- `node auto-cram.test.cjs`: independently selectable text/formula limits, measured KaTeX size, modifier agreement in toolbar and typography dialog, scope isolation, preserved frozen/pinned content, strict columns, locked/empty trailing pages, native round trip, Undo/Redo, cancellation and atomic infeasible cases. Set `CRAM_BASE_APP` to Phase 2 to compare the original minimum-size failure.
- All 23 functional suites passed (20 original plus three overhaul-specific suites). Updated the old bundled-example Cram regression to assert the newly feasible original-size result; actual selective reduction and modifier changes are now exercised by dedicated constrained fixtures. The final minimum-limit clamp and additional browser/cancellation assertions also passed the dedicated Cram suite. Pack-Cram-Fill workflow still printed two pages with all 32 headings.
- Seven bundled fixture comparisons retained exact renderer and PDF text/geometry (13 pages, 83 topics, 438 elements). All 91 visual states passed standalone structural checks; the new Fit limits controls were visually reviewed. Against the Phase 2 screenshot reference, the only changes outside Fit limits above the rounding tolerance were 27 pixels each in two expanded-image states (the same small raster variance observed in Phase 2).

Known limits: the bounded candidate search seeks low total physical reduction but cannot prove a globally minimal solution. Per-category baseline modifiers may differ from individual reductions when compensated by local styles, and remain unchanged for local-only or mixed protected scope. Conservative anchoring, fixed geometry and strict columns may still prevent a feasible fit. Search cost is addressed in Phase 5. Auto-Fill's expansion objective remains unchanged until Phase 4. No live deployment was performed.

## Phase 4 - Auto-Fill readable-space optimization - COMPLETE

- Distinguish true content coverage, frame slack and external free regions. Use the shared free-space measures and reflow engine to recover and redistribute available space.
- Compare progressive growth candidates per type/category/topic, rather than accepting the first small increase. Improve readability and spacing while preserving page allocation, valid geometry, group relations, minimum sizes and the user-selected growth cap.
- Handle locked topics and asymmetric capacity; stop when no meaningful safe improvement remains or the requested utilization/growth limit is reached. Report actual changes and remaining usable space rather than false success.
- Reproduce the 71-topic early-stop and nearly empty full-frame fixtures; test Fill after Cram, selected scope, type toggles and already-full layouts.

### Implementation

- `auto-fill.js` replaces the old first-success Fill path, including the 70-topic growth shortcut and the frame-area early stop. Measure text-range, equation and media bounds on the affected allocated pages. Evaluate complete successful candidate layouts offscreen with the same renderer; frame area and padding cannot satisfy the printed-content goal. Report actual printed coverage, blank area within frames and remaining external free area.
- Compute independent physical point growth limits for headings, body and math from their actual rendered sizes, scale and the document baseline plus the selected boost. Preserve existing larger overrides, disabled channels and frozen type; never reduce a printed size. Keep role allowances stable across selective Cram/Fill. Use representative document modifiers when all native records permit the change, and exact local style compensation for asymmetric growth or protected scopes. Local selections do not change the global modifiers.
- Try the complete enabled growth cap, refine the candidate in tenth-point steps, then try unaffected pressure topics, independent categories and bounded topic/element batches. Respect strict and manual widths, explicit table column percentages, media dimensions, drawings, reserved folios and the existing page allocation. Recover space through current-position reflow, same-page redistribution and alternate measured whole-layout placements; never split a previously co-located logical group across additional pages. Restore configured element spacing when safe without sacrificing winning point growth.
- Stop at a measured printed coverage goal, the chosen growth limits, or the best safely measured candidate from the bounded search. Report the reason and actual category growth rather than claiming that all available space was used. Reject out-of-allocation content and preserve the original on failure, cancellation or stale preview. Medium and large previews yield for cancellation; unchanged allocations and native formats remain compatible.
- The Fill settings label explicitly describes printed-content coverage. Fill review adds printed-content and blank-within-frame metrics for the affected pages, with desktop/narrow before-after previews. Older frame-area metrics remain available as separate quantities.

### Phase 4 verification

| Recreated regression fixture | Phase 3 behavior | Phase 4 result |
| --- | --- | --- |
| 71 short reference topics, three allocated pages, +2 pt cap | Stopped at +0.3 pt; printed coverage 4.9% to 5.4% | Full +2.0 pt; printed coverage 4.9% to 8.2%, all topics and pages retained |
| Sparse single frame covering 100% of the usable page | Incorrectly reported utilization target already reached at 1.3% printed coverage | +2.0 pt, printed coverage 2.2%; frame reflowed to 5.2% of usable page, preserving its content |
| Same sparse fixture with 2% printed coverage goal | Frame area would falsely stop search | +1.9 pt, 2.18% real coverage; subsequent preview at the goal is a no-op |
| Strict-width equation plus two independently growable channels and a pinned topic | One tight equation can prevent uniform expansion | Wide equation 6 to 6.2 pt; other scaled formula and body text 6 to 8 pt; pinned topic preserved byte-for-byte |

- `node auto-fill.test.cjs` uses `FILL_BASE_APP` optionally to compare the same reproducible early-stop and false-full fixtures with Phase 3. Also checks renderer-measured scaled formula sizes, target stopping, repeat convergence, scope isolation, growth cap, typographic locks, source identity, cancellation, Undo/Redo, native round trip, explicit table/media dimensions, drawings and allocation failure.
- All 24 functional suites passed (20 original plus four overhaul-specific suites). Pack-Cram-Fill workflow retained all 32 headings in its two-page PDF; boxed area increased from 51% after Cram to 74% after Fill (72% in Phase 3). The separate one-page Cram/Fill sequence achieved visible modifiers of text +0.2 pt and math +1.1 pt without changing the page allocation.
- The previous regression fixture is recreated with short labeled topics (not a personal cheatsheet); percentages in the audit and recreated fixture can differ because of the topic geometry and the separate printed-coverage metric.
- Seven bundled fixtures retained exact renderer and PDF text/geometry (13 pages, 83 topics, 438 elements). All 93 visual states passed structural checks (91 original and two new Fill review states); the desktop and narrow Fill comparisons were visually reviewed. Among the 91 shared screenshots, only the intended Fill settings label changed above rounding tolerance.

Known limits: the coverage estimate is the clipped union of rendered text/math/media bounding rectangles, not a literal ink-pixel density. Graphics may retain their authored size while their labels/captions grow. At the selected baseline-relative point cap, a sparse sheet can legitimately retain a lot of free space. Candidate plans and tenth-point refinement are finite, not proof of globally maximal growth or exact coverage; fixed objects, locked groups and authored dimensions can restrict geometry. If mixed local/protected content prevents a uniform adjustment, exact sizes appear as local styles instead of a single global delta. Comprehensive optimization, command integration and deployment are reserved for Phase 5 and a separate publish request.

## Phase 5 — Integration, performance and release regression — COMPLETE

- Align Auto-Fit, scoped/group repack, overflow correction, import Fill Empty Space and related operations with the shared semantics and solver where appropriate. Preserve their distinct purposes and manual editing behaviors.
- Measure performance on small, medium and large realistic documents; bound candidate work, improve cache efficiency, verify cancellation and compare quality against baseline. Do not sacrifice correctness merely for faster execution.
- Test command sequences (Pack → Cram → Fill; repeated tools; Undo/Redo), imports and saved projects, locks/drawings, multi-page/column settings, review previews and PDF output. Document remaining solver limits and verify shipped examples.
- Run all functional suites, visual states and fixture/PDF compatibility checks before publishing a release. Deployment requires a separate user request.

### Implementation

- Auto-Fit (Tighten boxes) now uses a measured, geometry-only optimizer in auto-fit.js. It compacts the chosen scope without moving topic anchors, transferring pages, increasing dimensions or changing physical point sizes. It retains authored media sizes and table widths; an anchored child can prevent compaction of its enclosing topic. Contextual Fit element / Fit box / Repack box, scoped and group Pack commands now use the shared contract and atomic transaction path. Pack and Fit are deliberately distinct.
- All automatic proposals are checked against the source, not merely the selected objects: they may not introduce new layout warnings elsewhere. The preview checks source identity and rejects a stale proposal. Existing warnings that cannot be safely repaired remain visible. Scoped AI changes and revision reflow use the shared measured solver, keeping unrelated content fixed; Optimize affected pages uses the scoped Pack search.
- Supplemental Append and Fill Empty Space search with actual destination styles, manual/strict column rules, foreground drawing and folio reservations, and fixed existing content. Incoming objects alone may reflow. Extra pages in Fill require confirmation. Existing records are verified unchanged and unsafe proposals are rejected atomically. Replace and direct manual editing retain their original behavior.
- Fix all overflow uses measured reflow, physical point floors with additive document offsets, preserved explicit media/column dimensions, and shared obstacle checks. It can enlarge an unlocked parent of a pinned child only when the child's printed position stays fixed; it never modifies the pinned child. The repair transaction may succeed partially without concealing remaining protected or impossible overflow.
- Measurement keys use effective rendered styles; width-independent markup can be reused while each requested width is still measured. Page compatibility, obstacle gaps and scored free regions are cached during search. Candidate measurement and packing batches yield periodically for cancellation, including large element-heavy sheets. The final validation still uses the actual renderer.

### Phase 5 benchmark

Median search time in milliseconds, three runs per fixture, offline Chrome, same native engineering content and requested allocation. Source documents contain 8, 32 and 96 topics (48, 192 and 576 elements). Cram starts from the original document, Fill starts from the valid Cram result. The 8-topic Cram is an already-satisfied target. This measures search, not UI animation, opening or PDF printing.

| Topics / elements | Pack Phase 4 → 5 | Cram Phase 4 → 5 | Fill Phase 4 → 5 |
| --- | --- | --- | --- |
| 8 / 48 | 95.3 → 52.6 | 0.3 → 0.3 | 107.7 → 70.6 |
| 32 / 192 | 284.7 → 192.7 | 549.6 → 380.1 | 4,909.6 → 3,234.8 |
| 96 / 576 | 859.0 → 244.2 | 1,675.5 → 433.4 | 14,703.1 → 4,606.8 |

Pack did not regress used pages or boxed area; Cram and Fill did not regress aggregate physical points per category, and Fill did not regress printed coverage. Content identity, page targets and final renderer validation passed all comparisons. The 96-topic Fill reused 19,434 measured-width markup instances and reduced fresh typesetting from 79,680 to 3,671. Re-run node auto-performance.test.cjs with AUTO_BASE_APP pointing to a Phase 4 copy and AUTO_BENCH_REPEATS=3 for the paired estimate. Timing depends on device, browser and content; repeated synthetic engineering content benefits from caching.

### Phase 5 release checks

- All 26 functional suites passed (20 original and six overhaul-specific), including Pack-Cram-Fill workflows, repeat convergence, saved-project round trips, scope, locks, drawing behavior, cancellation, and undo/redo.
- New auto-integration.test.cjs verifies scoped Fit and Pack, exact printed point sizes, authored media and table widths, protected objects, repeat convergence, undo/redo, measurement parity, strict destination import with foreground/behind drawings, and physical overflow floors including infeasibility.
- Seven native and imported fixture comparisons passed exact renderer and PDF text/geometry parity (13 pages, 83 topics, 438 elements) against Phase 4. All 93 screenshot states passed the structural checks. The independent screenshot diff found only the intended revision-reflow preview change above rounding tolerance; it was visually checked against Phase 4.

Remaining limitations: the solver compares finite candidates rather than guaranteeing an optimal global arrangement, and point limits, fixed widths, locked objects, drawings and strict grids can prevent further improvement. The printed-content coverage measure is bounding-rectangle coverage, not actual black ink. The unchanged native formats do not represent arbitrary nested topic hierarchies. Tests were performed with bundled/recreated documents and offline Chrome, not all browsers, individual personal sheets, actual printer hardware or live AI responses. No deployment is included in this phase.
