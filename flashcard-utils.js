(function (root, factory) {
  const api = factory();

  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.FlashcardUtils = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const CARD_ASPECT_RATIO = 1.4;

  function parseDeck(text) {
    const cards = [];
    const skippedLines = [];
    const lines = String(text || "").replace(/\r/g, "").split("\n");

    lines.forEach((rawLine, index) => {
      const line = rawLine.trim();
      if (!line) return;

      const separator = line.match(/\t|,| {2,}/);
      if (!separator) {
        skippedLines.push(index + 1);
        return;
      }

      const separatorStart = separator.index;
      const front = line.slice(0, separatorStart).trim();
      const back = line
        .slice(separatorStart + separator[0].length)
        .trim();

      if (!front || !back) {
        skippedLines.push(index + 1);
        return;
      }

      cards.push({ front, back });
    });

    return { cards, skippedLines };
  }

  function assertPositiveInteger(value, name) {
    if (!Number.isInteger(value) || value <= 0) {
      throw new RangeError(`${name} must be a positive integer`);
    }
  }

  function createPageSlots(cards, pageIndex, capacity) {
    if (!Array.isArray(cards)) throw new TypeError("cards must be an array");
    if (!Number.isInteger(pageIndex) || pageIndex < 0) {
      throw new RangeError("pageIndex must be a non-negative integer");
    }
    assertPositiveInteger(capacity, "capacity");

    const start = pageIndex * capacity;
    return Array.from({ length: capacity }, (_, slotIndex) => {
      const card = cards[start + slotIndex];
      return card ? { card, number: start + slotIndex + 1 } : null;
    });
  }

  function mirrorSlots(slots, columns = 2) {
    if (!Array.isArray(slots)) throw new TypeError("slots must be an array");
    assertPositiveInteger(columns, "columns");

    const mirrored = [];
    for (let start = 0; start < slots.length; start += columns) {
      const row = slots.slice(start, start + columns);
      mirrored.push(...row.reverse());
    }
    return mirrored;
  }

  function chunk(items, size) {
    if (!Array.isArray(items)) throw new TypeError("items must be an array");
    assertPositiveInteger(size, "size");

    const groups = [];
    for (let start = 0; start < items.length; start += size) {
      groups.push(items.slice(start, start + size));
    }
    return groups;
  }

  function getGridLayout(capacity) {
    assertPositiveInteger(capacity, "capacity");
    const pageWidth = 210;
    const pageHeight = 297;
    const marginX = 10;
    const marginY = 10;
    const gap = 5;
    const availableWidth = pageWidth - marginX * 2;
    const availableHeight = pageHeight - marginY * 2;
    let best = null;

    for (let columns = Math.min(2, capacity); columns <= capacity; columns += 1) {
      const rows = Math.ceil(capacity / columns);
      const maxWidth = (availableWidth - gap * (columns - 1)) / columns;
      const maxHeight = (availableHeight - gap * (rows - 1)) / rows;
      const width = Math.min(maxWidth, maxHeight * CARD_ASPECT_RATIO);

      if (!best || width > best.width) {
        best = { columns, rows, width, height: width / CARD_ASPECT_RATIO };
      }
    }

    return { ...best, pageWidth, pageHeight, marginX, marginY, gap, availableWidth, availableHeight };
  }

  function getGridColumns(capacity) {
    return getGridLayout(capacity).columns;
  }

  function getPageGeometry(capacity) {
    const layout = getGridLayout(capacity);
    const { columns, rows, width, height, marginX, marginY, gap, availableWidth, availableHeight } = layout;
    const gridHeight = rows * height + (rows - 1) * gap;
    const startY = marginY + (availableHeight - gridHeight) / 2;
    const positions = [];

    for (let row = 0; row < rows; row += 1) {
      const itemsInRow = Math.min(columns, capacity - row * columns);
      const rowWidth = itemsInRow * width + (itemsInRow - 1) * gap;
      const startX = marginX + (availableWidth - rowWidth) / 2;

      for (let column = 0; column < itemsInRow; column += 1) {
        positions.push({
          x: startX + column * (width + gap),
          y: startY + row * (height + gap),
          width,
          height,
        });
      }
    }

    return positions;
  }

  function getPrintSummary(cardCount, cardsPerPage) {
    if (!Number.isInteger(cardCount) || cardCount < 0) {
      throw new RangeError("cardCount must be a non-negative integer");
    }
    assertPositiveInteger(cardsPerPage, "cardsPerPage");

    const sheets = Math.ceil(cardCount / cardsPerPage);
    return {
      sheets,
      pages: sheets * 2,
      blankSlots: sheets * cardsPerPage - cardCount,
    };
  }

  function sanitizeFilename(value) {
    const cleaned = String(value || "")
      .trim()
      .replace(/[^a-z0-9-_ ]/gi, "_")
      .replace(/\s+/g, " ")
      .replace(/^[._\s]+|[._\s]+$/g, "");

    return cleaned || "my-flashcards";
  }

  return {
    CARD_ASPECT_RATIO,
    chunk,
    createPageSlots,
    getGridColumns,
    getPageGeometry,
    getPrintSummary,
    mirrorSlots,
    parseDeck,
    sanitizeFilename,
  };
});
