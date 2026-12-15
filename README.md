# Cheatsheet Builder

## Windows quick start

Extract the entire folder. Double-click launch.bat or open index.html in current Chrome or Edge. Keep the math folder next to the HTML. No installation, server, AI key or network connection is needed. The editor starts on a blank Letter page or recovers the last local project. Choose New and try Signals, then Apply import, for a quick tour.

## Resizing, page transfers and Auto-Cram

New sheets start with 0.1-inch margins and a 0 px column gap. Saved margins are retained. Check the printable area of your printer before printing. Drag a topic corner to compact its contents until it reaches the smallest measured size that fits. Drag the header toward the top or bottom of the workspace to scroll between pages. Red indicates overflow. Release on a page with room or press Escape to cancel.

Drag a table column boundary directly on the page to redistribute width between neighboring columns. Format → Text and formula sizes lets you edit both groups before a single Apply.

For a fixed page budget, set the target in Page Setup and choose Auto-Cram. It tries tighter spacing and different column counts before reducing type. Check any reduced type size in the review. Locked topics and drawings may prevent a fit. Cancel keeps the original document. Undo reverses the entire operation.

## Layout and editing

Choose Layout → Layout settings for document-wide settings. Choose a preset or set columns, density and gaps independently. Auto columns use the packing mode. Strict keeps a fixed grid, Flexible permits wide content to span columns when enabled. Manual keeps existing topic widths. Internal columns control the contents of each topic. Apply Layout opens a review, then Apply layout commits it. Set as Default applies to new projects in this browser. A preset on append affects incoming topics.

Auto-Fit trims frames. Auto-Pack places content using the layout rules. Auto-Optimize compares a bounded set of candidates, keeping valid results with fewer occupied pages and tighter boxes. Font reduction is optional. The comparison counts occupied pages and estimates free area outside topics. Check for empty placeholder pages before printing. A target does not guarantee a fit.

Select an object to edit local overrides. Apply Changes commits the preview and Reset discards it. Apply before switching selections. Text and canvas dragging are live. Corner handles on images use the original aspect ratio. Edge handles stretch unless the ratio lock is on. Double-click an image for a larger editor.

## From study session to print

1. Choose Page Setup → Page setup. For two double-sided sheets, use four pages and choose duplex printing in the browser. Margins are in inches.
2. Choose Generate AI Prompt, select a source, then enter any Additional Notes. Copy Prompt and Download TXT include the notes.
3. Choose Copy Prompt or Download TXT. Paste the whole prompt in the chosen ChatGPT conversation. Download the resulting .cheatsheet.json. If the chat cannot attach files, copy only the JSON inside its code block.
4. Choose Import Content and review the mode. Replace starts over after confirmation. Append continues below the last occupied area, adding overflow pages when needed. Fill Empty Space searches gaps across existing pages and may reflow incoming boxes. If some cannot fit, confirm extra pages or cancel the entire import. Advanced destinations and revisions remain available.
5. Check the warnings under Document. Click an issue to jump to the object. Fill missing images, correct equations, increase space, add pages or adjust the formatting before printing. Click Whitespace to see unused regions. Blue is outside topics and amber is inside. These estimates include small fragments that may be impossible to combine. Toggle it off with the same button.
6. Save or Ctrl+S writes a portable .project.json. When supported, the browser asks for a location once and writes subsequent saves to that file. Save As chooses another file. Other browsers download a copy. Open restores a project. Autosave uses the current browser profile and file location. It may fail in private browsing or with large images. Keep downloaded backups.
7. Preview opens inside the editor. Scroll through the pages, then click Close or press Escape to resume editing. Enter the visible screen diagonal in inches and the native resolution in pixels. Check the one-inch line with a ruler. If it measures 0.95 inches at 100%, enter 105.26% correction. Recheck when changing monitors. The browser remembers your last settings. Export PDF opens the browser print dialog. Choose Save as PDF, the matching paper and orientation, scale 100%, margins None, headers and footers off and background graphics on. Check the actual PDF. Use actual size and the correct duplex setting when printing. The app cannot detect hardware margins or turn on duplex printing.

## Combining study chats

Project — Blank Chat asks a new project conversation to review available materials. Project — Current Chat focuses on one existing discussion. Standalone Chat uses its conversation and uploads. Generic — Custom Request provides the import contract for your own request. For Update by ID, give the chat the previous import with its topic and element IDs.

Import each file using Append. Existing topics stay fixed. Reused IDs get fresh internal IDs. Repeating a file adds another copy. Use Update by ID for revisions to the original IDs. Choose New document only to replace your current sheet.

New topics that do not fit go on numbered placeholder pages. Long topics can split between elements. The target remains visible in page setup and future prompts. Use Move to to bring topics or elements back, then Remove empty placeholders. All remaining pages print after a warning. Saving retains the target and extra pages. Undo reverses each import.

## Editor shortcuts and layout

Drag either sidebar divider. View > Interface size adjusts controls separately from the document. Ctrl + wheel zooms at the cursor. The left toolbar controls depth, focus and page thumbnails. Click the chevron to expand a branch or its name to select it. Use the search field to jump to matching text. Edit > Find and replace works across unlocked content, including formula source. It is case sensitive.

Ctrl-click topic boxes on a page, then use Insert > Group topics. The Section field also sets membership. A blank name removes membership. Click the section in the navigator to move its boxes as a group. Check Section outline to frame a group or Show section title to prefix a topic heading. Select the group, then use Layout → Pack selected in the right sidebar. Drag one topic to another page or an element to another box. Hold Alt to bypass alignment guides. Ctrl+Arrow moves a tenth of a pixel. Arrange controls stacking order.

Under Import Content choose Selected page or Selected topic to see the destination chooser. Type an existing or new section name to group incoming topics. Project-chat files default to their document or first topic title. Duplicate warnings are advisory. Repeated content is retained.

Double-click a text element or formula for the floating editor. The inspector's visual editor supports Ctrl+B/I/U, strikes, subscript, superscript, highlighting and plain-text paste. Use Ω to search arrows or symbols and ƒx for templates. Use Code to edit text markup. Double-click inline math to edit the expression. Formula fields use LaTeX and a live preview. Expand the editor for more space. Border frames the element. Box equation frames only the expression. Clear a fill with Transparent. A very large formula may still need a wider topic.

Insert > Drawing opens the tool picker. Drag across a page to draw. Drag the middle to move, drag an endpoint to adjust and double-click to edit or remove a drawing. Shift constrains lines to an axis. Use Page Setup > Page numbers for position, style, mirroring, format, placeholders and margins. Preview includes a grayscale switch.

Auto-Pack, Auto-Fit and Auto-Optimize open a side-by-side review. Apply layout commits as one undo step. The boxed percentage uses topic rectangles and can count overlaps twice. Whitespace estimates ink coverage separately and suggests potential moves based on geometry. Always inspect warnings and print a test page before an exam.

## Editing

The editor uses a dark workspace with white printable pages. New projects use 6 pt body text, 6 pt formulas and 8 pt headings. Previously saved projects retain their own settings. To switch an older project to the new defaults, choose Format > Formatting > Standard > Apply style. This resets global styling but preserves individual overrides.

Use File, Edit, Insert, Format and View for commands. Hover over toolbar icons for labels. The zoom percentage button fits the page width. The red trash button is separate from Arrange in the selection inspector.

Click a page or topic in the navigator. Add topic, then choose an element type. Edit the element at right. Use the topic header to drag a whole box. A selected object's lower right handle resizes it. Geometry uses CSS pixels, 96 per inch. Elements are relative to the padded interior below the title. Formatting uses points for fonts and pixels for spacing. A dot indicates an override. Reset overrides restores inheritance. Colors accept hex such as #153c54. Scale is a multiplier. Click the small chevron beside a navigator entry to collapse it.

Preserve leaves children in place. Reflow recomputes the vertical arrangement within the current height. Scale changes unlocked child positions, dimensions and content scale. Repack evaluates columns and refits height. Fit element trims width without adding lines, then measures height. Fit box compacts unlocked content toward the upper left, preserving font sizes and locked positions. Auto-Pack rearranges the chosen scope. Readable, Balanced, Dense, and Maximum Density start at one through four columns and can use wider boxes when needed. Manual retains box widths on explicit packing. Auto-Fit applies the same two-axis fitting to the chosen scope. Tables, graphics and dividers retain their width. Use Auto-Pack to redistribute topics across pages. Locked parents protect their children during packing. Review after changing page size or fonts.

Ctrl-click selects siblings. Ctrl+C and Ctrl+V copy objects inside the editor. Select a destination topic before pasting an element. Ctrl+D duplicates, Delete removes, arrows nudge, Shift+arrows move 10 px, Escape clears selection. Ctrl+S saves, Ctrl+Z undoes, Ctrl+Y or Ctrl+Shift+Z redoes. Text fields retain normal browser shortcuts. Drag blank workspace to pan. Grid snapping uses 8 px. Alt bypasses object snapping.

## Content imports

Use content-import.schema.json and examples/*.cheatsheet.json as references. The generator's Preview Schema and Preview Example show the same format. Version 1.0 uses ordered topics with ordered elements. IDs are optional for a new file, but supply stable unique IDs for updating. IDs must start with a letter and contain at most 100 letters, digits, underscores or hyphens. Missing IDs are generated. Topic preferredPage is one-based and preferredWidth uses pixels. Additional metadata is retained on normal new-topic import. Unsupported types or malformed required fields reject the batch and leave the raw input available. Fix it and preview again.

Use raw LaTeX in latex, double backslashes in JSON, and $...$ for inline math in prose. Use **bold**, *italic* and lines starting with - for bullets. Procedures take an array of steps. Use embedded newlines and indentation for substeps. Definitions, headers and curves use one string per line in the UI. Table rows are JSON arrays of string arrays. Column widths are a JSON array of percentages. Graph points use numeric pairs such as [[0,0],[1,2]]. Clear curves for points alone. Curves use x, pi, explicit multiplication, + - * / ^, parentheses and sin cos tan atan sqrt exp log abs floor ceil. A segment such as x^2;0;3 sets an x interval. Image and diagram imports use embedded base64 data URLs. Upload locally in the inspector to embed assets. The ratio is width divided by height. Crop uses a centered cover fit.

Markdown and TXT use a strict line format. Start each topic with # and a space. Use a bracketed type on its own line. Optional Name and Equation fields require a colon and one space. Procedures use numbered lines. Text, subheading, warning, definition and condition accept ordinary lines. Blank lines are ignored. Use JSON for complex content.

    # Circuit laws
    [FORMULA]
    Name: Ohm's Law
    Equation: V=IR
    [PROCEDURE]
    1. Identify the known quantities.
    2. Solve for the unknown.
    [WARNING]
    Check the current reference direction.

## Project format and development

Native version 1 stores dimensions in inches, margins in top/right/bottom/left order, document styles and pages[]. Each page holds boxes[]. Each box owns elements[]. Geometry, locks and style overrides live on objects, academic fields under element.data and topic hints under box.meta. Assets are inline. The loader checks the numeric version and rejects unknown versions. Future migrations should convert a copy one version at a time before validation.

model.js defines the registry and validators. render.js produces escaped HTML, KaTeX and SVG. layout.js measures, places and audits content. app.js manages state changes, history and interactions. dialogs.js handles prompts and files. samples.js defines the examples. See DEVELOPMENT_STATUS.md for test instructions and limitations.

## Editing elements

Choose Format → Text and formula sizes for document-wide adjustments in points. Text affects all prose and headings. Formulas includes inline math. Use ±0.5, Shift ±1 or Ctrl ±0.1. Reset both fields to zero to return to baseline.

Select a table to edit headers, cells and column percentages. Blank widths are automatic. Scroll the grid horizontally for wide tables. Use Undo to recover removed rows or columns. Select a graph to edit individual points and curves.

Select a formula and choose Edit terms to replace individual symbols or numbers. Use Fraction, Root, Power, Index or Sum to insert expressions at the cursor. The source field supports advanced LaTeX.

## Filling available space

Auto-Cram and Auto-Fill share the same visible text and formula adjustments. Auto-Fill tests larger type, then spacing, inside the page target. Review the comparison before applying. Font adjustments are additive and do not replace baseline styles. The target percentage measures topic rectangles. It cannot guarantee exact coverage. Older saved sizes and object scales form the starting baseline.

## AI editing round trip

1. Save the native project. Export Content → AI Editable Document includes IDs, settings, content, layout and a revision fingerprint. Images use references by default. Embed images to make the document self-contained, or use Full Project Backup to keep an exact native copy.
2. Attach the editable JSON to a study chat. In Generate AI Prompt choose the source and Revise Existing Cheatsheet or Audit Existing Cheatsheet. Put specific instructions in Additional Notes.
3. Import the returned revision into the unchanged original. Inspect each operation, preview the result and apply selected changes. Deletions start unchecked. A stale revision or incorrect document ID requires a fresh export. An edited complete export can also be compared in this way. Omissions never delete objects.
4. Undo reverses a revision in one step. Restore an embedded editable document from Import Content in a blank project. Use File → Open for native backups.

## Grouped layout files (2.0)

Use Import Content for either version. The [engineering example](examples/op-amps.groups.json) is also the example in Generate AI Prompt. [groups.schema.json](groups.schema.json) defines the permitted fields. Choose Export Content → Grouped layout (2.0) for an importable document that preserves object geometry. File → Save remains the way to keep drawings, page numbers, section settings, custom frames and the complete editing state. AI Editable Document and revision patches retain their existing separate formats.

- Root requires schemaVersion "2.0" and groups. Optional document includes title, subject, requestedPages, importMode (new, append or update), width and height in inches, margins [top,right,bottom,left] in inches, style, adjustments and layout. New document applies document settings. Append and Update by ID keep the destination document settings. Page numbers are one-based.
- Each group needs id, title and boxes. Reference, numeric order, preferredPage, layout and divider are optional. The divider has visible, weight (px), color (#RRGGBB), outline, offset (vertical px) and inset (each side in px). The outline is optional and rectangular. The group does not reserve a rectangle. The navigator orders groups by order. Select a group in the navigator to move its boxes together on that page.
- Each box has id, title and elements. Use label for a visible reference such as A2, foundation:true on at most one box per group, and page for page assignment. Boxes may override layout and style. The nesting assigns membership. The foundation title is enlarged. Insert → New topic group starts a group with selected boxes or creates a foundation. Box settings controls membership, label and role. Edit group controls order and boundaries. Use Add sub-box for additional members.
- Each element needs a unique id and a supported type. Supply content fields directly on the element. The schema lists required fields by type. Use role "main" (+1.5 pt unless overridden) or "supporting" for formulas, boxed to frame an equation and style.formula for an explicit baseline. Omit the name to show just the equation. Automatic equation wrapping is disabled. Use aligned LaTeX for intentional lines. Check Validate for overflow before printing. Resize, repack or adjust formula size if unresolved.
- Tables use rows of strings. Omit headers or use [] for a headerless table. Use title for a spanning caption, example for a shared note below and widths for column percentages. Drag dividers to change widths. Automatic packing can try alternate widths for two-column tables without specified percentages. Use style.cell for padding.
- x, y, w, h are CSS pixels at 96 per inch. Boxes use the paper's top-left origin. Elements use the inner content origin below the heading and inside padding. Supply both coordinates for exact placement. Without coordinates the builder looks for a free area. Omitted sizes are measured. Inspect warnings if constraints cannot be satisfied. Manual placement can be enabled in the sidebar. Zoom does not change these numbers.
- manual retains the current geometry during automatic passes. positionLock and sizeLock independently restrict hand edits. Automatic packing conservatively treats either lock as fixed geometry. locked protects the entire object. Use style.align (left, center, right), vertical (top, middle, bottom), style.body, style.formula and style.heading (pt), style.border, style.padding and style.spacing (px). layout.inside chooses automatic (0) or 1–3 internal columns.
- Use stable IDs beginning with a letter, up to 100 letters, digits, hyphens or underscores. Keep IDs independent of labels. For Update by ID supply the enclosing groups and boxes with titles, and complete required fields for changed elements. A new ID adds an object. Omitted objects remain. Reusing an ID under a different parent, duplicating IDs or changing types is rejected. Verify the IDs before applying because a typo in a new ID is indistinguishable from an intentional addition.
- For supplemental imports, incoming box positions and page assignments are recalculated. Existing boxes stay fixed. Conflicting IDs on new objects receive fresh IDs. Use document.importMode "fill" to suggest Fill Empty Space. A "new" hint never forces replacement of a populated sheet.
- Legacy content files keep their topic boxes and elements. Grouped export creates a group for each ungrouped legacy box. Existing native projects remain editable. Cell spanning and merging are not supported.

Run node groups.test.cjs to regenerate the grouped schema and sample, verify round trips, update conflicts, locks, automatic layout, formula overflow and printed output.
