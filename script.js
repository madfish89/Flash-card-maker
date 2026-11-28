"use strict";

const STORAGE_KEY = "flashcard-studio-v2";
const PREVIEW_LIMIT = 60;
const DEFAULT_INPUT = '';
const EXAMPLE_INPUT = "6 x 7, 42";

const DEFAULT_SETTINGS = Object.freeze({
  cardsPerPage: 8,
  theme: "paper",
  accent: "#fffff",
  fontFamily: "helvetica",
  textSize: 24,
  showDeckLabel: true,
  showNumbers: true,
  showSideLabels: false,
  cutGuides: true,
});

const THEMES = Object.freeze({
  paper: {
    background: "#fffefb",
    ink: "#18221c",
    muted: "#69726b",
    guide: "#b9beb7",
  },
  midnight: {
    background: "#18263d",
    ink: "#f7f8fc",
    muted: "#bdc7d9",
    guide: "#71809a",
  },
  botanical: {
    background: "#eaf4e9",
    ink: "#24422e",
    muted: "#65796a",
    guide: "#9fb2a2",
  },
  candy: {
    background: "#fff0f5",
    ink: "#55233a",
    muted: "#936d7c",
    guide: "#d5adb9",
  },
});

let selectedTheme = DEFAULT_SETTINGS.theme;
let currentDoc = null;
let pdfDirty = false;
let previewSide = "front";
let previewSheetIndex = 0;

const byId = (id) => document.getElementById(id);
const clamp = (min, value, max) => Math.min(max, Math.max(min, value));
const millimetersToCqw = (millimeters) => (millimeters * 100) / 210;
const pointsToCqw = (points) => (points * 0.352778 * 100) / 210;

function loadSavedState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return saved && typeof saved === "object" ? saved : null;
  } catch (_error) {
    return null;
  }
}

function restoreWorkspace() {
  const saved = loadSavedState();
  const settings = saved?.settings || {};

  byId("input").value = typeof saved?.input === "string" ? saved.input : DEFAULT_INPUT;
  byId("deck-label").value = typeof saved?.label === "string" ? saved.label : "Study deck";
  byId("pdf-filename").value = typeof saved?.filename === "string" ? saved.filename : "";

  const savedCapacity = Number(settings.cardsPerPage);
  byId("cards-per-page").value =
    Number.isInteger(savedCapacity) && savedCapacity >= 4 && savedCapacity <= 20 && savedCapacity % 2 === 0
      ? String(savedCapacity)
      : String(DEFAULT_SETTINGS.cardsPerPage);

  selectedTheme = Object.hasOwn(THEMES, settings.theme) ? settings.theme : DEFAULT_SETTINGS.theme;
  byId("accent-color").value = /^#[0-9a-f]{6}$/i.test(settings.accent)
    ? settings.accent
    : DEFAULT_SETTINGS.accent;
  byId("font-family").value = ["helvetica", "times", "courier"].includes(settings.fontFamily)
    ? settings.fontFamily
    : DEFAULT_SETTINGS.fontFamily;
  const savedTextSize = Number(settings.textSize);
  byId("text-size").value = String(
    Number.isInteger(savedTextSize) && savedTextSize >= 14 && savedTextSize <= 40
      ? savedTextSize
      : DEFAULT_SETTINGS.textSize,
  );
  byId("show-deck-label").checked = typeof settings.showDeckLabel === "boolean"
    ? settings.showDeckLabel
    : DEFAULT_SETTINGS.showDeckLabel;
  byId("show-numbers").checked = typeof settings.showNumbers === "boolean"
    ? settings.showNumbers
    : DEFAULT_SETTINGS.showNumbers;
  byId("show-side-labels").checked = typeof settings.showSideLabels === "boolean"
    ? settings.showSideLabels
    : DEFAULT_SETTINGS.showSideLabels;
  byId("cut-guides").checked = typeof settings.cutGuides === "boolean"
    ? settings.cutGuides
    : DEFAULT_SETTINGS.cutGuides;
}

function getSettings() {
  return {
    cardsPerPage: Number.parseInt(byId("cards-per-page").value, 10),
    theme: selectedTheme,
    accent: byId("accent-color").value,
    fontFamily: byId("font-family").value,
    textSize: Number.parseInt(byId("text-size").value, 10),
    showDeckLabel: byId("show-deck-label").checked,
    showNumbers: byId("show-numbers").checked,
    showSideLabels: byId("show-side-labels").checked,
    cutGuides: byId("cut-guides").checked,
  };
}

function saveWorkspace() {
  const saveState = byId("save-state");
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        input: byId("input").value,
        label: byId("deck-label").value,
        filename: byId("pdf-filename").value,
        settings: getSettings(),
      }),
    );
    if (saveState) {
      saveState.innerHTML = '<span class="save-dot" aria-hidden="true"></span>Saved in this browser';
    }
  } catch (_error) {
    if (saveState) saveState.textContent = "Local save unavailable";
  }
}

function setStatus(message, type = "") {
  const status = byId("status");
  status.textContent = message;
  status.className = `status${type ? ` ${type}` : ""}`;
}

function invalidatePDF() {
  if (currentDoc) pdfDirty = true;
  currentDoc = null;
  byId("print-btn").disabled = true;
  byId("download-btn").disabled = true;

  if (pdfDirty) {
    setStatus("Applying your changes…", "warning");
  } else {
    setStatus("");
  }
}

function updatePDF() {
  const { cards } = window.FlashcardUtils.parseDeck(byId("input").value);

  if (!cards.length) {
    currentDoc = null;
    byId("print-btn").disabled = true;
    byId("download-btn").disabled = true;
    setStatus("");
    return;
  }

  createPDF();
}

function paintRange(slider) {
  const progress = ((Number(slider.value) - Number(slider.min)) / (Number(slider.max) - Number(slider.min))) * 100;
  slider.style.setProperty("--range-progress", `${progress}%`);
}

function updateRange() {
  const slider = byId("cards-per-page");
  const textSize = byId("text-size");
  paintRange(slider);
  paintRange(textSize);

  byId("cards-value").value = slider.value;
  byId("cards-value").textContent = slider.value;
  byId("text-size-value").value = `${textSize.value} pt`;
  byId("text-size-value").textContent = `${textSize.value} pt`;

  const card = getPageGeometry(Number(slider.value))[0];
  byId("card-dimensions").textContent = `${Math.round(card.width)} × ${Math.round(card.height)} mm`;
}

function updateThemeControls() {
  document.documentElement.style.setProperty("--accent", getSettings().accent);
  byId("accent-value").textContent = getSettings().accent.toUpperCase();

  document.querySelectorAll(".theme-option").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.theme === selectedTheme));
  });
}

function updateDeckLabelVisibility() {
  const field = byId("deck-label-field");
  const showLabel = byId("show-deck-label").checked;
  field.hidden = !showLabel;
  field.parentElement.classList.toggle("label-disabled", !showLabel);
}

function updateSummary(cards, skippedLines) {
  const settings = getSettings();
  const summary = window.FlashcardUtils.getPrintSummary(cards.length, settings.cardsPerPage);

  byId("card-count").textContent = String(cards.length);
  byId("card-count-inline").textContent = `${cards.length} ${cards.length === 1 ? "card" : "cards"}`;
  byId("sheet-count").textContent = String(summary.sheets);
  byId("pdf-page-count").textContent = String(summary.pages);
  byId("blank-summary").textContent = summary.blankSlots
    ? `${summary.blankSlots} blank ${summary.blankSlots === 1 ? "slot" : "slots"} reserved`
    : "No blank slots";

  const feedback = byId("parse-feedback");
  feedback.classList.toggle("warning", skippedLines.length > 0);
  if (skippedLines.length) {
    const shownLines = skippedLines.slice(0, 5).join(", ");
    const more = skippedLines.length > 5 ? "…" : "";
    feedback.textContent = `${skippedLines.length} incomplete ${skippedLines.length === 1 ? "line" : "lines"} skipped: ${shownLines}${more}`;
  } else if (cards.length) {
    feedback.textContent = "All complete lines are ready to print.";
  } else {
    feedback.textContent = "Each line becomes one card.";
  }
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function createCardFace(side, text, number, settings) {
  const theme = THEMES[settings.theme];
  const face = makeElement("span", `card-face card-${side}`);
  face.style.setProperty("--card-bg", theme.background);
  face.style.setProperty("--card-ink", theme.ink);
  face.style.setProperty("--card-muted", theme.muted);
  face.style.setProperty("--card-accent", settings.accent);

  const topLine = makeElement("span", "card-topline");
  const label = settings.showDeckLabel ? byId("deck-label").value.trim() : "";
  topLine.append(
    makeElement("span", "card-label", label),
    makeElement("span", "card-number", settings.showNumbers ? `#${String(number).padStart(2, "0")}` : ""),
  );

  const body = makeElement("span", "preview-card-text", text);
  body.style.fontSize = `${settings.textSize}px`;

  const bottomLine = makeElement("span", "card-bottomline");
  if (settings.showSideLabels) {
    bottomLine.append(makeElement("span", "", side.toUpperCase()));
  }

  face.append(topLine, body, bottomLine);
  return face;
}

function setCardFlipped(card, flipped) {
  const number = card.dataset.number;
  const front = card.dataset.front;
  const back = card.dataset.back;
  card.classList.toggle("flipped", flipped);
  card.setAttribute("aria-pressed", String(flipped));
  card.setAttribute(
    "aria-label",
    `Card ${number}, ${flipped ? `back: ${back}` : `front: ${front}`}. Activate to see ${flipped ? "front" : "back"}.`,
  );
}

function createPreviewCard(pair, index, settings) {
  const card = makeElement("button", "flip-card");
  card.type = "button";
  card.dataset.number = String(index + 1);
  card.dataset.front = pair.front;
  card.dataset.back = pair.back;
  card.style.height = `${clamp(178, 370 - (settings.cardsPerPage - 4) * 12, 370)}px`;

  const inner = makeElement("span", "flip-card-inner");
  inner.append(
    createCardFace("front", pair.front, index + 1, settings),
    createCardFace("back", pair.back, index + 1, settings),
  );
  card.append(inner);
  setCardFlipped(card, false);
  card.addEventListener("click", () => setCardFlipped(card, !card.classList.contains("flipped")));
  return card;
}

function fitPreviewText(card, preferredSize) {
  card.querySelectorAll(".preview-card-text").forEach((body) => {
    let size = preferredSize;
    body.style.fontSize = `${size}px`;
    while (body.scrollHeight > body.clientHeight + 1 && size > 12) {
      size -= 1;
      body.style.fontSize = `${size}px`;
    }
  });
}

function renderPreview(cards) {
  const grid = byId("preview-grid");
  const settings = getSettings();
  grid.replaceChildren();

  if (!cards.length) {
    const empty = makeElement("div", "empty-preview");
    const content = makeElement("div");
    content.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM5 7H3v12a2 2 0 0 0 2 2M9 9h6M9 13h4"/></svg>';
    content.append(makeElement("p", "", "Add a front and back above to see your first card here."));
    empty.append(content);
    grid.append(empty);
    byId("flip-all").disabled = true;
    return;
  }

  const fragment = document.createDocumentFragment();
  cards.slice(0, PREVIEW_LIMIT).forEach((pair, index) => {
    fragment.append(createPreviewCard(pair, index, settings));
  });
  grid.append(fragment);
  grid.querySelectorAll(".flip-card").forEach((card) => fitPreviewText(card, settings.textSize));
  byId("flip-all").disabled = false;
  byId("flip-all").textContent = "Flip all cards";

  if (cards.length > PREVIEW_LIMIT) {
    const note = makeElement(
      "div",
      "empty-preview",
      `Previewing the first ${PREVIEW_LIMIT} cards. All ${cards.length} cards will be included in the PDF.`,
    );
    grid.append(note);
  }
}

function fitPagePreviewText(body, preferredSize) {
  let size = preferredSize;
  body.style.fontSize = `${size}px`;
  body.style.fontSize = `${size}cqw`;
  while (body.scrollHeight > body.clientHeight + 0.5 && size > 0.4) {
    size = Math.max(0.4, size - 0.05);
    body.style.fontSize = `${size}cqw`;
  }
}

function renderPagePreview(cards) {
  const canvas = byId("page-preview-canvas");
  const sheetSelect = byId("preview-sheet");
  const settings = getSettings();
  const summary = window.FlashcardUtils.getPrintSummary(cards.length, settings.cardsPerPage);
  const hasCards = cards.length > 0;

  previewSheetIndex = clamp(0, previewSheetIndex, Math.max(0, summary.sheets - 1));
  byId("preview-front").setAttribute("aria-pressed", String(previewSide === "front"));
  byId("preview-back").setAttribute("aria-pressed", String(previewSide === "back"));
  byId("preview-front").disabled = !hasCards;
  byId("preview-back").disabled = !hasCards;
  sheetSelect.disabled = !hasCards;

  if (sheetSelect.options.length !== summary.sheets) {
    sheetSelect.replaceChildren();
    for (let index = 0; index < summary.sheets; index += 1) {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = `Sheet ${index + 1} of ${summary.sheets}`;
      sheetSelect.append(option);
    }
  }
  sheetSelect.value = hasCards ? String(previewSheetIndex) : "";

  canvas.replaceChildren();
  canvas.classList.toggle("is-empty", !hasCards);

  if (!hasCards) {
    byId("preview-page-info").textContent = "No PDF pages";
    canvas.append(makeElement("div", "page-preview-empty", "Add cards to see a full A4 page."));
    canvas.setAttribute("aria-label", "Empty A4 page preview");
    return;
  }

  const pdfPage = previewSheetIndex * 2 + (previewSide === "back" ? 2 : 1);
  byId("preview-page-info").textContent = `PDF page ${pdfPage} of ${summary.pages}`;
  canvas.setAttribute("aria-label", `A4 ${previewSide} page preview for sheet ${previewSheetIndex + 1}`);

  const frontSlots = window.FlashcardUtils.createPageSlots(cards, previewSheetIndex, settings.cardsPerPage);
  const slots = previewSide === "back" ? window.FlashcardUtils.mirrorSlots(frontSlots, 2) : frontSlots;
  const positions = getPageGeometry(settings.cardsPerPage);
  const theme = THEMES[settings.theme];
  const fragment = document.createDocumentFragment();
  const label = settings.showDeckLabel ? byId("deck-label").value.trim() : "";
  const fontFamilies = {
    helvetica: "Helvetica, Arial, sans-serif",
    times: '"Times New Roman", Times, serif',
    courier: '"Courier New", Courier, monospace',
  };

  slots.forEach((slot, index) => {
    const position = positions[index];
    const cell = makeElement("div", `page-preview-card${slot ? "" : " is-blank"}`);
    Object.assign(cell.style, {
      left: `${(position.x / 210) * 100}%`,
      top: `${(position.y / 297) * 100}%`,
      width: `${(position.width / 210) * 100}%`,
      height: `${(position.height / 297) * 100}%`,
      borderWidth: `max(0.35px, ${millimetersToCqw(0.2)}cqw)`,
    });

    if (!settings.cutGuides) cell.style.border = "none";
    if (!slot) {
      fragment.append(cell);
      return;
    }

    const horizontalPadding = Math.min(5, position.width * 0.08);
    cell.style.padding = `${millimetersToCqw(4)}cqw ${millimetersToCqw(horizontalPadding)}cqw ${millimetersToCqw(2.5)}cqw`;
    cell.style.background = theme.background;
    cell.style.borderColor = theme.guide;
    cell.style.color = theme.ink;

    const header = makeElement("div", "page-card-header");
    const labelSize = pointsToCqw(clamp(6, position.height * 0.16, 9));
    header.style.fontSize = `${labelSize}cqw`;

    const deckLabel = makeElement("span", "page-card-deck", label);
    deckLabel.style.color = settings.accent;
    const number = makeElement(
      "span",
      "page-card-number",
      settings.showNumbers ? `#${slot.number}` : "",
    );
    number.style.color = theme.muted;
    header.append(deckLabel, number);

    const body = makeElement("div", "page-card-body", slot.card[previewSide]);
    body.style.fontFamily = fontFamilies[settings.fontFamily];
    body.dataset.preferredSize = String(pointsToCqw(settings.textSize));

    cell.append(header, body);
    if (settings.showSideLabels) {
      const sideLabel = makeElement("div", "page-card-side", previewSide.toUpperCase());
      sideLabel.style.fontSize = `${pointsToCqw(clamp(5, position.height * 0.1, 7))}cqw`;
      sideLabel.style.color = theme.muted;
      cell.append(sideLabel);
    }

    fragment.append(cell);
  });

  canvas.append(fragment);
  canvas.querySelectorAll(".page-card-body").forEach((body) => {
    fitPagePreviewText(body, Number(body.dataset.preferredSize));
  });
}

function refreshPagePreview() {
  const { cards } = window.FlashcardUtils.parseDeck(byId("input").value);
  renderPagePreview(cards);
}

function updateWorkspace() {
  const { cards, skippedLines } = window.FlashcardUtils.parseDeck(byId("input").value);
  updateRange();
  updateThemeControls();
  updateDeckLabelVisibility();
  updateSummary(cards, skippedLines);
  renderPreview(cards);
  renderPagePreview(cards);
  saveWorkspace();
  updatePDF();
}

function handleWorkspaceEdit() {
  invalidatePDF();
  updateWorkspace();
}

function loadSample() {
  const existing = byId("input").value.trim();
  if (existing && existing !== EXAMPLE_INPUT && !window.confirm("Replace your current cards with the sample deck?")) {
    return;
  }

  byId("input").value = EXAMPLE_INPUT;
  byId("deck-label").value = "Biology · Unit 1";
  byId("pdf-filename").value = "biology-unit-1";
  handleWorkspaceEdit();
  byId("input").focus();
}

function clearAll() {
  if (byId("input").value.trim() && !window.confirm("Clear all cards from the editor?")) return;
  byId("input").value = "";
  handleWorkspaceEdit();
  byId("input").focus();
}

function resetStyle() {
  selectedTheme = DEFAULT_SETTINGS.theme;
  byId("cards-per-page").value = String(DEFAULT_SETTINGS.cardsPerPage);
  byId("accent-color").value = DEFAULT_SETTINGS.accent;
  byId("font-family").value = DEFAULT_SETTINGS.fontFamily;
  byId("text-size").value = String(DEFAULT_SETTINGS.textSize);
  byId("show-deck-label").checked = DEFAULT_SETTINGS.showDeckLabel;
  byId("show-numbers").checked = DEFAULT_SETTINGS.showNumbers;
  byId("show-side-labels").checked = DEFAULT_SETTINGS.showSideLabels;
  byId("cut-guides").checked = DEFAULT_SETTINGS.cutGuides;
  handleWorkspaceEdit();
}

function hexToRgb(hex) {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) return [0, 0, 0];
  const value = Number.parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function fitSingleLine(doc, text, maxWidth) {
  let fitted = String(text || "");
  if (doc.getTextWidth(fitted) <= maxWidth) return fitted;

  while (fitted.length > 1 && doc.getTextWidth(`${fitted}...`) > maxWidth) {
    fitted = fitted.slice(0, -1);
  }
  return `${fitted.trimEnd()}...`;
}

function fitCardText(doc, text, maxWidth, availableHeight, preferredSize) {
  let fontSize = preferredSize;
  let lines = [];
  let lineHeight = 0;
  while (fontSize >= 7) {
    doc.setFontSize(fontSize);
    lines = doc.splitTextToSize(text, maxWidth);
    lineHeight = fontSize * 0.352778 * 1.14;
    if (lines.length * lineHeight <= availableHeight) break;
    fontSize -= 0.5;
  }

  fontSize = Math.max(7, fontSize);
  doc.setFontSize(fontSize);
  lineHeight = fontSize * 0.352778 * 1.14;
  lines = doc.splitTextToSize(text, maxWidth);

  let shortened = false;
  const maxLines = Math.max(1, Math.floor(availableHeight / lineHeight));
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    lines[lines.length - 1] = fitSingleLine(doc, `${lines[lines.length - 1]}...`, maxWidth);
    shortened = true;
  }

  return { lines, lineHeight, fontSize, shortened };
}

function drawCard(doc, slot, position, side, settings) {
  const { x, y, width, height } = position;
  const theme = THEMES[settings.theme];
  const accent = hexToRgb(settings.accent);

  doc.setFillColor(...hexToRgb(slot ? theme.background : "#ffffff"));

  if (slot || settings.cutGuides) {
    if (settings.cutGuides) {
      doc.setDrawColor(...hexToRgb(slot ? theme.guide : "#c5c9c3"));
      doc.setLineWidth(0.2);
      if (!slot && typeof doc.setLineDashPattern === "function") {
        doc.setLineDashPattern([1.5, 1.5], 0);
      }
      doc.rect(x, y, width, height, "FD");
      if (typeof doc.setLineDashPattern === "function") doc.setLineDashPattern([], 0);
    } else if (slot) {
      doc.rect(x, y, width, height, "F");
    }
  }

  if (!slot) return false;

  const horizontalPadding = Math.min(5, width * 0.08);
  const labelFontSize = clamp(6, height * 0.16, 9);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(labelFontSize);
  doc.setTextColor(...accent);

  const label = settings.showDeckLabel ? byId("deck-label").value.trim() : "";
  const numberText = settings.showNumbers ? `#${slot.number}` : "";
  const numberWidth = numberText ? doc.getTextWidth(numberText) + 3 : 0;

  if (label) {
    doc.text(fitSingleLine(doc, label, width - horizontalPadding * 2 - numberWidth), x + horizontalPadding, y + 6);
  }

  if (numberText) {
    doc.setTextColor(...hexToRgb(theme.muted));
    doc.text(numberText, x + width - horizontalPadding, y + 6, { align: "right" });
  }

  const bodyTop = 7.5;
  const bodyBottom = height - 5;
  const availableHeight = Math.max(4, bodyBottom - bodyTop);
  doc.setFont(settings.fontFamily, "bold");
  const fitted = fitCardText(
    doc,
    slot.card[side],
    width - horizontalPadding * 2,
    availableHeight,
    settings.textSize,
  );

  doc.setFont(settings.fontFamily, "bold");
  doc.setFontSize(fitted.fontSize);
  doc.setTextColor(...hexToRgb(theme.ink));
  const totalHeight = fitted.lines.length * fitted.lineHeight;
  const firstBaseline = y + bodyTop + Math.max(0, (availableHeight - totalHeight) / 2) + fitted.fontSize * 0.352778;

  fitted.lines.forEach((line, index) => {
    doc.text(line, x + width / 2, firstBaseline + index * fitted.lineHeight, { align: "center" });
  });

  if (settings.showSideLabels) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(clamp(5, height * 0.1, 7));
    doc.setTextColor(...hexToRgb(theme.muted));
    doc.text(side.toUpperCase(), x + horizontalPadding, y + height - 2.5);
  }

  return fitted.shortened;
}

function getPageGeometry(cardsPerPage) {
  const columns = 2;
  const rows = cardsPerPage / columns;
  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 10;
  const marginY = 10;
  const gap = 5;
  const width = (pageWidth - marginX * 2 - gap * (columns - 1)) / columns;
  const height = (pageHeight - marginY * 2 - gap * (rows - 1)) / rows;

  return Array.from({ length: cardsPerPage }, (_, index) => ({
    x: marginX + (index % columns) * (width + gap),
    y: marginY + Math.floor(index / columns) * (height + gap),
    width,
    height,
  }));
}

function addFlashcardPage(doc, slots, side, settings) {
  doc.addPage();
  const positions = getPageGeometry(settings.cardsPerPage);
  let shortenedCards = 0;

  slots.forEach((slot, index) => {
    if (drawCard(doc, slot, positions[index], side, settings)) shortenedCards += 1;
  });

  return shortenedCards;
}

function createPDF() {
  const { cards } = window.FlashcardUtils.parseDeck(byId("input").value);
  if (!cards.length) {
    currentDoc = null;
    byId("print-btn").disabled = true;
    byId("download-btn").disabled = true;
    setStatus("Add at least one complete front/back pair first.", "error");
    byId("input").focus();
    return;
  }

  if (!window.jspdf?.jsPDF) {
    currentDoc = null;
    byId("print-btn").disabled = true;
    byId("download-btn").disabled = true;
    setStatus("The PDF library did not load. Check your connection, then reload this page.", "error");
    return;
  }

  try {
    const settings = getSettings();
    const summary = window.FlashcardUtils.getPrintSummary(cards.length, settings.cardsPerPage);
    const doc = new window.jspdf.jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const filename = window.FlashcardUtils.sanitizeFilename(byId("pdf-filename").value);

    doc.deletePage(1);
    doc.setProperties({
      title: (settings.showDeckLabel ? byId("deck-label").value.trim() : "") || filename,
      subject: `${cards.length} double-sided flashcards`,
      creator: "Flashcard Studio",
    });

    let shortenedCards = 0;
    for (let pageIndex = 0; pageIndex < summary.sheets; pageIndex += 1) {
      const frontSlots = window.FlashcardUtils.createPageSlots(cards, pageIndex, settings.cardsPerPage);
      const backSlots = window.FlashcardUtils.mirrorSlots(frontSlots, 2);
      shortenedCards += addFlashcardPage(doc, frontSlots, "front", settings);
      addFlashcardPage(doc, backSlots, "back", settings);
    }

    currentDoc = doc;
    pdfDirty = false;
    byId("print-btn").disabled = false;
    byId("download-btn").disabled = false;

    if (shortenedCards) {
      setStatus(
        `PDF ready, but ${shortenedCards} long ${shortenedCards === 1 ? "card was" : "cards were"} shortened. Choose fewer cards per page for more room.`,
        "warning",
      );
    } else {
      setStatus(
        `Ready: ${summary.pages} PDF pages on ${summary.sheets} ${summary.sheets === 1 ? "sheet" : "sheets"}. Print double-sided · flip on long edge.`,
        "success",
      );
    }
  } catch (error) {
    currentDoc = null;
    byId("print-btn").disabled = true;
    byId("download-btn").disabled = true;
    setStatus(`Could not create the PDF: ${error.message}`, "error");
  }
}

function printPDF() {
  if (!currentDoc) createPDF();
  if (!currentDoc) return;

  const printDoc = currentDoc;
  printDoc.autoPrint();
  const printUrl = printDoc.output("bloburl");
  const printWindow = window.open(printUrl, "_blank");

  // Keep a clean document for downloading; only the print copy auto-opens a dialog.
  createPDF();

  if (!printWindow) {
    setStatus("Your browser blocked the print window. Allow pop-ups or use Download PDF.", "error");
  } else {
    setStatus("Print window opened. Print at 100% and flip on long edge.", "success");
  }

  window.setTimeout(() => URL.revokeObjectURL(printUrl), 60000);
}

function downloadPDF() {
  if (!currentDoc) createPDF();
  if (!currentDoc) return;

  const filename = window.FlashcardUtils.sanitizeFilename(byId("pdf-filename").value);
  currentDoc.save(`${filename}.pdf`);
  setStatus(`Downloaded ${filename}.pdf · Print at 100% and flip on long edge.`, "success");
}

function flipAllCards() {
  const cards = Array.from(document.querySelectorAll(".flip-card"));
  const shouldFlip = cards.some((card) => !card.classList.contains("flipped"));
  cards.forEach((card) => setCardFlipped(card, shouldFlip));
  byId("flip-all").textContent = shouldFlip ? "Show all fronts" : "Flip all cards";
}

function bindEvents() {
  ["input", "deck-label", "pdf-filename", "cards-per-page", "accent-color", "text-size"].forEach((id) => {
    byId(id).addEventListener("input", handleWorkspaceEdit);
  });
  ["font-family", "show-deck-label", "show-numbers", "show-side-labels", "cut-guides"].forEach((id) => {
    byId(id).addEventListener("change", handleWorkspaceEdit);
  });

  document.querySelectorAll(".theme-option").forEach((button) => {
    button.addEventListener("click", () => {
      selectedTheme = button.dataset.theme;
      handleWorkspaceEdit();
    });
  });

  byId("preview-front").addEventListener("click", () => {
    previewSide = "front";
    refreshPagePreview();
  });
  byId("preview-back").addEventListener("click", () => {
    previewSide = "back";
    refreshPagePreview();
  });
  byId("preview-sheet").addEventListener("change", (event) => {
    previewSheetIndex = Number.parseInt(event.target.value, 10) || 0;
    refreshPagePreview();
  });

  byId("print-btn").addEventListener("click", printPDF);
  byId("download-btn").addEventListener("click", downloadPDF);
  byId("load-sample").addEventListener("click", loadSample);
  byId("clear-all").addEventListener("click", clearAll);
  byId("reset-style").addEventListener("click", resetStyle);
  byId("flip-all").addEventListener("click", flipAllCards);
}

function init() {
  if (!window.FlashcardUtils) {
    setStatus("The card utilities did not load. Reload the page to try again.", "error");
    byId("print-btn").disabled = true;
    byId("download-btn").disabled = true;
    return;
  }

  restoreWorkspace();
  bindEvents();
  updateWorkspace();
}

document.addEventListener("DOMContentLoaded", init);
