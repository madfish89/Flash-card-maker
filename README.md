# Flashcard Studio

A static browser app that turns front/back text pairs into customized, double-sided A4 flashcard PDFs. No build step or account is needed.

## Open the app

Open `index.html` in a modern browser, or serve this folder locally:

```sh
python3 -m http.server 8765
```

Then visit `http://localhost:8765`.

An internet connection is required to load jsPDF from its CDN. The optional Google Fonts fall back to system fonts if unavailable. Card content and settings stay in the browser; nothing is uploaded.

When deploying changed assets to GitHub Pages, bump the `v` query value on `styles.css`, `font-data.js`, `flashcard-utils.js`, and `script.js` in `index.html`. This prevents an old cached script from being paired with new HTML.

## Enter cards

Enter one card per line, with the front first. Separate the front and back using any of these:

```text
6 x 7, 42
```

- A comma, a tab, or two or more spaces are valid separators.
- Blank lines are ignored.
- Incomplete lines are skipped and reported below the editor.
- The preview shows the first 60 cards; the PDF includes every valid card.

## Customize the deck

- **Deck label:** Enabled by default. Turn off the toggle to hide the input and omit the label from previews and PDFs. The saved text returns when you turn it back on.
- **PDF filename:** A safe `.pdf` filename is created automatically.
- **Cards per page:** Choose 4–20 cards in steps of two. The grid uses adaptive columns and centered incomplete rows while every card keeps the same 7:5 width-to-height ratio. The control shows the printed dimensions in millimeters.
- **Text size:** Drag the 8–72 pt slider and watch the preview update live. This is the preferred PDF size; long text automatically shrinks to fit. Extremely long text is shortened only as a last resort and produces a warning.
- **Cards:** Always white with black text, labels, numbers, and cutting guides. There are no card themes or accent colors.
- **PDF font:** Helvetica, Times, Courier, Roboto, Open Sans, or Lora. Roboto, Open Sans, and Lora are embedded locally in the preview and PDF; their OFL licenses are included in `assets/fonts`.
- **Card numbers:** Optionally print the deck-wide card number on both sides.
- **Front / back labels:** Off by default. Enable the toggle to print `FRONT` or `BACK` on each card.
- **Cutting guides:** Show solid card borders and dashed borders around unused slots.
- **Full-page preview:** Below the editor, view a large scaled A4 sheet in its own panel. Switch between its front and mirrored back, or select another sheet in a multi-sheet deck.

The editor, deck details, and settings are saved in browser local storage. **Reset** restores the print styling without deleting cards. **Clear** removes the cards after confirmation.

## Odd card counts and duplex alignment

Each sheet always keeps its full grid of positions. Empty positions are padded before the back page is created, so an odd final card cannot shift the other backs out of place.

For three cards on a four-card sheet:

```text
Front PDF page              Back PDF page
[ Front 1 ] [ Front 2 ]     [ Back 2 ] [ Back 1 ]
[ Front 3 ] [ Blank     ]     [ Blank  ] [ Back 3 ]
```

Only the positions are mirrored; the text itself remains readable. The same rule applies to every incomplete row and every final sheet.

## Print correctly

1. Check the card preview, full-page preview, and print summary.
2. The PDF is rebuilt automatically after every content or style edit. Choose **Print PDF** to open an auto-print copy, or **Download PDF** to save a normal copy. If the print tab is blocked, allow pop-ups for the app and try again.
3. Print double-sided with **Flip on long edge** / **long-edge binding**.
4. Use **Actual size / 100%**, not “Fit to page,” to preserve alignment.
5. Cut along the guides. Blank slots on an incomplete sheet are intentional.

Fronts are written to odd PDF pages and backs to even PDF pages. Two PDF pages make one physical double-sided sheet.

## Tests

Run the parser, filename, page-count, and duplex-slot tests with Node:

```sh
node --test tests/flashcard-utils.test.js
```

The slot test covers every deck size from 1–43 cards at every supported page capacity, including occupied and blank positions. Geometry tests verify the fixed 7:5 card ratio, centered incomplete rows, page bounds, and mirrored duplex positions.
