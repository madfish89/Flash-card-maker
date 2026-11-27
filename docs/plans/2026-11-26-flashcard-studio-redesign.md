# Flashcard Studio Redesign Implementation Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** Rebuild the flashcard maker with a polished responsive interface, customizable print styling, deck labels on every card, and reliable double-sided output for any card count.

**Architecture:** Keep the project as a dependency-light static site. Put parsing and page-slot logic in a standalone browser/Node utility module so the duplex edge cases can be tested without a browser. Keep UI rendering and jsPDF generation in `script.js`, and replace the Tailwind dependency with project-owned CSS.

**Tech Stack:** Semantic HTML, modern CSS, vanilla JavaScript, jsPDF 2.5.1, Node's built-in test runner.

---

### Task 1: Specify and test parsing and duplex slot layout

**Objective:** Make malformed-input handling and odd-card mirroring deterministic before connecting the UI.

**Files:**
- Create: `flashcard-utils.js`
- Create: `tests/flashcard-utils.test.js`

**Steps:**
1. Write failing Node tests for comma, tab, and multi-space separators; skipped lines; filename cleanup; fixed-size padded page slots; and back-side row reversal.
2. Run `node --test tests/flashcard-utils.test.js`; expect module-not-found failure.
3. Implement a UMD-style `FlashcardUtils` module with `parseDeck`, `createPageSlots`, `mirrorSlots`, `chunk`, and `sanitizeFilename` exports.
4. Verify that `[1, 2, 3]` in four slots produces fronts `[1, 2, 3, null]` and backs `[2, 1, null, 3]`, so card 3 moves right and its blank moves left.
5. Run the tests; expect all to pass.

### Task 2: Rebuild the editor and customization interface

**Objective:** Replace the existing page with a responsive studio-style editor and accessible live previews.

**Files:**
- Modify: `index.html`
- Replace: `styles.css`
- Modify: `script.js`

**Steps:**
1. Build semantic sections for card entry, deck label and filename, live card-size and text-size sliders, theme presets, accent picker, PDF font, card numbers, and cut guides.
2. Add clear print instructions, card/sheet/blank-slot counts, invalid-line feedback, sample/clear actions, and generate/download states.
3. Style the page with custom responsive CSS, visible keyboard focus, reduced-motion support, and dark/light print-theme previews.
4. Render preview cards with DOM methods rather than interpolating user text into HTML; make each card a keyboard-accessible flip button.
5. Save input and settings locally, invalidate stale PDFs after edits, and handle unavailable jsPDF with an inline error.

### Task 3: Generate labeled, customizable, duplex-safe PDFs

**Objective:** Apply all settings to front and back pages while preserving alignment on incomplete sheets.

**Files:**
- Modify: `script.js`

**Steps:**
1. Use fixed A4 geometry with two columns, safe margins, and even page capacities from 4 through 20.
2. Pad every front sheet to capacity before mirroring each back row; never compact away empty slots.
3. Draw every grid position on both sides, including blank slots, while placing text only in occupied slots.
4. Print the deck label and optional global card number on both sides; add side markers and theme/accent styling.
5. Fit text with wrapping and bounded font shrinking, then report the actual PDF page count and physical sheet count.

### Task 4: Verify in a real browser and inspect generated output

**Objective:** Exercise the finished app rather than relying only on static checks.

**Files:**
- Test: `tests/flashcard-utils.test.js`
- Verify: all application files

**Steps:**
1. Run `node --check` on JavaScript files and `node --test tests/flashcard-utils.test.js`.
2. Serve the directory locally and open it in a real browser.
3. Enter an odd number of cards, change the label/theme/accent, generate a PDF, and verify the enabled download workflow and preview counts.
4. Inspect the generated PDF's page count and text order, including the final odd-card back slot.
5. Check responsive layout and browser console errors.

### Task 5: Document and review

**Objective:** Make the new controls and printing behavior clear and leave a clean reviewed diff.

**Files:**
- Modify: `README.md`

**Steps:**
1. Document every customization, the label behavior, local persistence, and odd-card handling.
2. State the required duplex setting: flip on long edge at 100% / actual size.
3. Review `git diff`, confirm no unrelated files changed, and report the verified results without committing unless requested.
