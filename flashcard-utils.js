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
      while (row.length < columns) row.push(null);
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
    chunk,
    createPageSlots,
    getPrintSummary,
    mirrorSlots,
    parseDeck,
    sanitizeFilename,
  };
});
