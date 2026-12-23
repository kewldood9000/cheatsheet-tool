# Development status

## Automatic layout overhaul

Follow [AUTO_LAYOUT_OVERHAUL.md](AUTO_LAYOUT_OVERHAUL.md), the single five-phase implementation roadmap. All five phases are complete: shared geometry, renderer measurement, space accounting, scope/lock contracts and drawing-safe automatic proposals; whole-layout Auto-Pack consolidation; selective physical point fitting in Auto-Cram; and measured, selective readable-content growth in Auto-Fill. The 72-topic regression now packs from 24/24/24 to 60/12/0; the bundled 32-topic fixture packs from 8/8/8/8 to 24/8/0/0 without changing allocation or point sizes. Cram first tries original-size reflow, then independently reduces eligible text/headings and formulas. The minimum-size blocker fits one page by reducing an oversized equation 2.1 pt without reducing 6 pt text; the bundled 32-topic fixture fits one page at original type sizes. Fill now distinguishes rendered content coverage from blank frames, removes the large-sheet growth shortcut, compares selective growth/reflow and respects caps, locks and allocation. The reproduced 71-topic fixture grows +2.0 pt instead of +0.3 pt; a full but nearly empty frame no longer falsely satisfies the goal. Phase 5 is complete: Auto-Fit, contextual/group Pack, overflow correction, supplemental imports and post-revision reflow now use compatible measured layout and scope contracts. On the paired 96-topic benchmark Pack dropped from 859 to 244 ms, Cram from 1,676 to 433 ms, and Fill from 14,703 to 4,607 ms, with no tested quality regression. All 26 functional suites, 93 visual states and seven exact renderer/PDF compatibility fixtures passed. All five automatic layout overhaul phases are complete locally; no live deployment was performed. Run `node layout-core.test.cjs`, `node auto-pack.test.cjs`, `node auto-cram.test.cjs`, `node auto-fill.test.cjs`, `node auto-integration.test.cjs` and `node auto-performance.test.cjs` in addition to the existing functional suites. The older status notes below describe previous releases, including superseded limitations.

For interface changes, follow [UI_GUIDELINES.md](UI_GUIDELINES.md) and its visual regression instructions. Phase 2 uses workspace.js and workspace.css for responsive commands, panel state and navigation. Run node workspace.test.cjs for command reachability, interface scaling, dock controls and document identity. Use node scope.test.cjs for contextual editing and node visual.test.cjs for the current screenshot inventory. Keep Phase 1 references separate from the redesigned workspace.

## Interface Phase 3

surfaces.js and surfaces.css provide shared window frames and form controls. Use node surfaces.test.cjs for dialog and inspector checks. The AI generator remains nonmodal. Keep the original, Phase 2 and Phase 3 references available for review.

## Interface Phase 4

ai-explorer.js implements stable-ID folder navigation, breadcrumbs, document-wide search, explicit target selection, keyboard access and renderer synchronization. ai.js still owns contextual task forms and request generation; scoped.js and document schemas are unchanged. Run node ai-explorer.test.cjs, node ai.test.cjs and node visual.test.cjs (89-state candidate gallery). Native groups support a foundation and related boxes, not arbitrarily nested boxes. Related same-page boxes appear within their foundation for browsing only; cross-page members remain under their respective pages. Changed revisions invalidate active prompts until a target is refreshed or explicitly reselected. Phase 5 owns final visual approval and integrated release regression testing.

## Layout release

### UI finalization release (Phase 5)

All five UI phases are implemented. The Phase 5 audit standardized the expanded image editor's action footer and keyboard focus, removed obsolete toolbar and prompt selectors, and made the visual check fail for horizontal overflow, clipped buttons and detected unnamed visible controls. No document schema, layout algorithm or renderer changes were needed.

The final offline Chrome 159.0.8154.110 checks passed all 20 original functional suites, 91 visual states and seven prior JSON fixture comparisons (13 pages, 83 topics, 438 elements). The renderer text and inline styles and PDF text coordinates/dimensions match Phase 4 for all seven fixtures. The 89 shared visual states were compared with Phase 4; the intentional expanded-image change was reviewed alongside two new states, and every other state matched within edge-rounding tolerance. A separate final visual run matched the new reference. Review the archive's verification results and builder-visual references; keep these folders out of deployed site assets. No live deployment has been made. User visual acceptance, non-Chrome browsers, assistive technology, native touch/picker behavior, real AI responses and physical printing remain separate checks.

Use node version.test.cjs for the four prompt sources, layout review, strict columns, image dragging and selection previews. Optionally pass a .cheatsheet.json path as the first argument. Run the three existing suites too. Use an existing OUTDIR for test artifacts. The examples regenerated by test.cjs are sample content only.

settings.js defines global controls and presets. inspector.js handles local preview and image manipulation. The optimizer compares a finite set of candidates. It cannot guarantee a target page count. Local preview resets on selection changes. Manual editing and content entry remain live. Browser-specific printing, physical printer margins and AI responses are outside the automated checks.


## Studio update

Run node studio.test.cjs alongside node test.cjs. Chrome tests cover visual formatting, borders, formula boxing, drawing, numbering, progressive expansion, search, selected-page import, duplicate warnings, section assignment, preview grayscale, cross-page moves, floating editing, downloaded JSON and simulated file-handle reuse. Browser file picker permission prompts and physical printing have not been tested. Visual review covered 1366 × 768, 1920 × 1080 and 2560 × 1440. PDF inspection covered Letter dimensions, a divider, numbering and equation boxing.

studio.js manages selection tools, navigation, packing comparisons, project saving and import helpers. writing.js handles formatting, templates and visual editing. paper.js handles drawings and folios. Native v1 optional fields include section, sectionTitle, outline, frame, boxed, ink and numbers. Visual text stores a restricted set of inline tags in square brackets. Prefer the updated app to edit these files.

Sections are page-local named groups. The optional title uses a topic header. Layout grouping uses bounding rectangles, so unusual shapes can leave gaps. Manual drawing overlays do not constrain packing. Section boundaries and drawings should be checked visually after layout changes. Rich editing covers prose and line-based lists. Tables and graph data retain structured fields. Inline styles are limited to supported tags. Duplicate checks compare normalized text, steps and formula source, not mathematical equivalence. The usage indicator tracks box area. Whitespace suggestions do not evaluate relevance.

## Actual-size preview and topic imports

Chrome tests checked Letter dimensions in screen pixels at 27 inches and 2560 by 1440, scale correction, live preview updates, table color and guide removal. Physical size requires a ruler check. Preview uses the shared in-app dialog. It retains calibration and closes with Escape or Close.

Two prompt scopes share a schema. Append preserves existing geometry. Native targetPages is optional. Later pages are placeholders. Tests appended the 32-topic sample twice, checked 64 boxes, undid an import and preserved the one-page target. A long 30-element topic split with no layout warnings. No external AI chat was run.

## Editor revision

Dark workspace, document menus, grouped icon toolbar and separate red Delete control. Auto-Fit measures text at narrower widths and compresses gaps on both axes. It retains fixed-width media and locked frames. New projects default to 6 pt text and math with 8 pt headings. Tests cover menu opening, deletion and undo, two-axis fitting, line-height preservation and locks. Regenerated all example projects using these defaults.

## Implemented and checked

Local classic scripts support file URLs without a server. The authoritative project is a plain object. Undo stores up to 55 snapshots. A shared registry supplies the inspector, prompt, schema export and importer. KaTeX 0.16.45 and fonts are bundled. Imported text is escaped. SVG files are displayed as images. Graph expressions use a restricted parser. The application has no network API.

Run node test.cjs with Node, Playwright and Chrome installed. Set OUTDIR to an existing writable directory for the PDF and screenshot artifacts. The tests regenerate the three pairs of example files and content-import.schema.json. The shipped application needs none of those development tools.

Chrome tests ran in an offline browser context. They covered parsing, invalid imports, geometry, lock preservation, warnings, heatmap calculation, native JSON round trips, image recovery, file import and undo, project reopening, formula editing, dragging and resizing, four resize modes and prompt TXT download. The four-page example had 32 topics, 192 elements, eight topics per page and zero reported layout issues. Earlier overload testing produced explicit overlaps without dropping objects.

Chrome printed the circuit, signals, four-page final and modified-margin cases to actual PDFs. Inspection with PyMuPDF confirmed 612 × 792 pt pages, page counts 1/1/4/1 and selectable text. Raster inspection of the signals and final examples covered equation, table and graph layout. The first text moved from about 29.7 to 54.9 pt from the left when the margin doubled from 0.35 to 0.70 inches with a different zoom. No editing controls appeared. A physical printer, A4/custom PDF dimensions, other browsers, clipboard permissions and a live external ChatGPT study session remain unverified.

## Limitations and further work

- Packing uses measured one- and two-column candidates, wider fallbacks and greedy page alternatives. It does not guarantee optimality. Topic order can change. Preferred page and topic width are hints. Priority, semantic links, strict grouping and per-element layout hints have no dedicated optimizer. Individual oversized elements require manual editing. Explicit repacks or in-place updates may still create overlaps. Resolve warnings before printing.
- Whitespace uses a cell map of text ranges, equation bounds and entire graphics. It does not examine individual pixels inside graphics or classify every cause of whitespace. Estimates are sensitive to cell size. Internal utilization is aggregated by page. No ruler or proportional suggestion panel yet.
- Procedures use plain indented substeps. Graphing is a restricted scalar expression and point plotter. Discontinuities may need explicit segments. No interactive graph drawing, per-point labels, freeform cropping or circuit designer. Table rows use JSON editing. Captions and text wrap within the chosen width.
- Print layout is shared with the editor. Browser font metrics, very large expressions and printer drivers may cause differences. Validation is geometric and cannot guarantee readability of every glyph. Review final PDFs manually. Changing a print boundary can invalidate a locked position. The application warns rather than moving locked content.
- Autosave is limited by localStorage capacity. Large projects can slow down full redraws and snapshots. Save and Save As use browser file handles when supported, with a download fallback. Inline text editing is optimized, but major changes still redraw pages. Single-object transfers support drag and the Move to menu. Alignment covers centers and edges. Overlap approval is per object.
- JSON Schema describes the interchange structure. Runtime checks additionally validate IDs, asset URLs and content. Metadata outside supported fields may have no visual effect. Native project validation is implemented in code. External assistant output quality depends on that conversation. The sample exam is synthetic engineering practice material, not a course-specific answer key.
