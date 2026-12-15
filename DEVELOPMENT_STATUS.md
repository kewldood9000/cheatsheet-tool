# Development status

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
