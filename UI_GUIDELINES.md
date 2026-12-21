# Cheatsheet Builder interface guidelines

The page is the primary working surface. Keep document identity, save state, current selection and the effect of the next action easy to find. These conventions guide migration. Existing controls keep their behavior until their replacements pass review.

## Screen and paper

Use ui-foundations.css for screen chrome. Apply the classes to individual controls and dedicated chrome containers. Never put them on body, main, the paper, measurement trees, thumbnail or preview clones. Keep CSS for paper, KaTeX, print and generated @page rules independent. The interface scale --ui belongs on body. It must never multiply page geometry or document point sizes. Keep all calculations in the renderer's existing units and let zoom manage the viewport.

## Tokens and components

| Role | Convention |
|---|---|
| Structure | --ui-bg canvas, --ui-panel panel, --ui-raised action, --ui-field input. Use --ui-line for separators and --ui-edge for interactive borders. |
| Color | --ui-text and --ui-muted on dark surfaces. Use --ui-accent with --ui-on-accent for the primary action. Use --ui-selected with a visible mark. Keep --ui-focus distinct from selection. |
| Type | Segoe UI with system fallback. At 100% use 12px for help and status, 13px for content and controls, 15px for sections and 18px for dialog titles. Use 400 for body and 600 for emphasis. |
| Rhythm | --ui-unit starts at 4px. Use one unit for label separation, --ui-gap for related controls and --ui-pad for sections. Use --ui-radius on controls and double it on surfaces. Reserve --ui-shadow for floating surfaces. |
| Actions | Use native buttons with ui-button. Add ui-primary for one main action per surface, ui-danger for a destructive action or ui-icon for a square icon. Use ui-group for related actions. Target height is 32px at 100% with a 28px floor. Provide extra space for touch. |
| Icons | Extend toolbar.js toolIcon with 24-unit stroke SVGs using currentColor. Hide decorative SVGs from assistive technology. Give the button an accessible name and a keyboard and pointer hint. |
| Inputs | Use ui-field with a visible label, ui-input on input, select or textarea and ui-help on the description. Connect descriptions and errors with aria-describedby. Use ui-check with a native checkbox, optionally role=switch for an immediate on/off preference. |
| States | Use :disabled for unavailable actions, aria-pressed for toggles and aria-expanded for disclosures. Block activation in code for aria-disabled and busy actions. Use aria-invalid on the input and ui-status with data-state success, warning or error. Include text and recovery steps. Show a progress message with aria-busy while work is pending. |
| Surfaces | Use ui-panel with ui-heading, ui-menu for popups and ui-tooltip for short hints. Use ui-dialog with ui-dialog-head, ui-dialog-body and ui-dialog-foot in order. These classes provide presentation only. Hosts own keyboard, focus and command handling. |

### Example

```html
<div class="ui-field">
  <label for="topic-name">Topic name</label>
  <input class="ui-input" id="topic-name" aria-describedby="topic-help">
  <small class="ui-help" id="topic-help">Shown in the outline and on the page.</small>
</div>
```

## Placement and responsive behavior

- Keep a stable identity row. Place title and save feedback together, undo and redo close by, then Project, Import, Export and Generate AI Prompt. Keep file actions grouped on the right at desktop widths.
- Keep Edit, Review and View on the identity row with the history controls. Use a second row with the scope selector, Insert, contextual typography and layout, automatic commands and zoom. Keep the same order when folding groups into named disclosures. Keep the current scope and an obvious route to every command. Move whole groups based on measured available width including scale, locale and long names. Never wrap unrelated actions into a third row.
- Keep the left outline for search, navigation, thumbnails and issues. Keep the inspector for content, structural edits and deletion at its end. Put formatting above the canvas. Use one command handler for toolbar, shortcuts and contextual entry points.
- At 1280px and above start with a 240px outline and 308px inspector. Respect user resizing. Keep a working center of at least 520px when docked. At 1040–1279px compact headings and menus first. At 800–1039px dock at most one panel. Below 800px use dismissible panels over the canvas, one at a time. Collapse sooner if the center would be squeezed. Keep the canvas scrollable both ways and each panel independently scrollable.
- Persist user preferences separately from automatic collapse. Provide named keyboard-operated separators with arrow steps, visible focus and a reset. On close return focus to the opener. Never change zoom or selection simply because a panel was hidden.
- Put persistent save and problem feedback where it stays visible, with a concise live announcement for meaningful changes. Avoid announcing every keystroke. Use status text or icons with labels alongside color.

## Interaction contract

1. Resolve document, page, box, nested box and element by stable ID each time a command runs. Name the scope. Preserve multi-selection and mixed values. Hide irrelevant fields. Explain blocked actions and respect locks. Never fall back to document-wide application when a local target vanishes.
2. Keep typing, caret ranges and selection across toolbar focus. Preserve existing live edits, review/apply transactions and cancel behavior. Keep draft state out of the saved document. Test Undo as one operation where appropriate.
3. In AI tools keep browsing history, highlighted row and committed target separate. Resolve double-click before committing a pointer selection. Provide explicit keyboard controls to browse and select. Review the current target independently from breadcrumbs. Revalidate permissions, identifiers and options on any selection, task or document change.
4. Use normal disclosure buttons and Tab order for ordinary lists of commands. If using ARIA menu semantics implement the full keyboard pattern. Support Escape, outside dismissal and restoration of focus. Attach hints to dynamic controls too. Align to the trigger, flip at viewport edges and dismiss on Escape. Never rely on a tooltip alone.
5. Give each dialog a labelled heading. Focus the first meaningful input or review heading. Use showModal for blocking tasks and retain nonmodal AI interaction. Keep help beside its field and numeric inputs sized for their ranges. Use one scrollable body between title and actions. Start at 36em, reduce for single settings and increase --ui-dialog-width for side-by-side work. Stack columns when fields cannot fit. Allow full dialog scrolling in short windows.
6. Place Cancel and a specific commit verb at the end. Preserve existing safeguards on close, Escape, replacement and unsaved data. Separate destructive actions. Show validation at source and focus the first invalid field. Keep disabled, loading, empty and failed states understandable without color. Target 4.5:1 body text contrast and 3:1 control and focus contrast. Test keyboard-only operation, magnification and forced colors.

## Dialog and editor implementation

The AI target explorer (`ai-explorer.js`) indexes native document, page, box and element IDs. Within the same page, a group's foundation contains its related sub-boxes in the browsing hierarchy; this relationship does not expand the scope of a box or change native geometry. Cross-page members remain under their actual page. Do not invent deeper box nesting that the model cannot represent. Folder rows precede elements, and search results identify the containing path and ordinal. Keep the selected target card outside the folder list. A container's first pointer click waits briefly for the double-click event; Space is the immediate keyboard selection and Enter opens containers. Back, Up, breadcrumbs, search and locate actions never commit a target. Cancel pending clicks on navigation, replacement, revision changes and selection refresh. Preserve harmless source, detail and inclusion preferences when compatible; reset target-dependent instructions, destinations and permissions. Revision changes invalidate existing prompt actions and require an explicit refresh or selection. A selected foundation still authorizes only its native elements, not related sub-boxes. Run `node ai-explorer.test.cjs` and `node ai.test.cjs` for hierarchy and scoped-import regression checks.

Use show(title, html) for blocking settings. Register the final command for a new settings window in dialogActions in surfaces.js. The shared frame moves the existing button to the footer, retaining its data-cmd. Keep primary, alternate and dismissal actions in that order of importance. Use a specific verb for the primary action and clarify when it opens a preview. Use only trusted titles or escape dynamic text. The shared host is reused, so scope event bindings to current nodes and release temporary state on close.

Use dialogFrame for custom or nonmodal paths. Keep the AI generator nonmodal, with its title and close action available while scrolling. Schema and example windows are separate blocking references. The calibrated preview owns a separate header and isolated page subtree. Keep generated document content out of the form component observer. fitDialogPages preserves each review clone’s original paper dimensions when a dialog or viewport shrinks.

For the expanded image editor, move the existing staged controls and pending action bar into the dialog body and footer rather than recreating inputs. Focus the width field after moving the panel. Keep Cancel enabled even when no changes are pending, and keep Apply Changes disabled until the preview is valid. Cancel, Escape and close discard the preview; Apply records a single undo transaction. Follow the same pattern for any future expanded staged editor.

Keep labels connected to fields via a wrapping label or matching for and id. Add accessible names to contenteditable regions, search controls, matrix cells, and symbol actions. Put a short hint under its control and link with aria-describedby where needed. Dynamic option visibility should retain the underlying value and avoid changing authorization. Use horizontal scrolling inside wide data grids only. Reuse an editor node when expanding it to preserve selection, undo and input listeners.

Run node surfaces.test.cjs to check responsive forms, accessible names, drawing options, resolution inputs, revision preview sizing and the complete editor set. Include a representative state for each new window in visual.test.cjs.

## Stability and checks

Extend the closest group using existing primitives and command dispatch. Record each new command's scope, availability, destination, shortcut, label, focus return and undo behavior. Change established placement only for a functional requirement or demonstrated usability issue. Remove migrated selectors only after checking dynamic creation, saved projects, print, preview and all call sites.

Use Node, Playwright and installed Chrome from the app root. Run functional suites in a disposable copy because sample-generating tests write files. For the visual check extract the reference folder from the phase package and keep it separate from output.

```powershell
$env:OUTDIR = Join-Path $env:TEMP 'builder-review'
$env:UI_BASELINE = (Resolve-Path '.\builder-visual').Path
node visual.test.cjs
```

With UI_BASELINE unset the test captures a candidate only. Use a new OUTDIR each time. The script creates builder-visual under it. Compare on the same Chrome build, fonts, OS and scale. The inventory checks names, counts, detected visible controls, geometry, clipping and reference hashes. Closed disclosures are excluded; visible unnamed controls, clipped button labels and horizontal surface overflow fail the test. At most 64 pixels per screenshot may vary by up to two channel levels for edge rounding. Set UI_EXACT=1 for byte equality. Inspect the rounding log and visually review each changed region. Control labels are DOM observations, not a full accessibility audit.

For intended changes, retain the old reference, update selectors for changed workflows, review paired images including narrow sizes and confirm command parity. Review print and PDF independently. After approval replace the reference PNGs and inventory together and rerun the comparison. Never accept a new reference merely to make a test pass. Keep personal documents and generated screenshots outside the published application.

The Phase 5 release reference contains 91 states. The new expanded-image states cover pending and mobile actions. Run all 19 functional *.test.cjs suites (excluding visual.test.cjs and release.test.cjs) and test.cjs, then visual.test.cjs. To check backward compatibility set RELEASE_BASE_APP to the previous extracted application root and run node release.test.cjs. It compares all seven bundled interchange/native projects, including page counts, element styles and text, PDF dimensions and extracted glyph positioning. It does not prove physical print output or arbitrary user-document compatibility.
