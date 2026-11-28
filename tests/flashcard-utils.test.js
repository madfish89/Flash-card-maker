const test = require("node:test");
const assert = require("node:assert/strict");

const {
  CARD_ASPECT_RATIO,
  chunk,
  createPageSlots,
  getGridColumns,
  getPageGeometry,
  getPrintSummary,
  mirrorSlots,
  parseDeck,
  sanitizeFilename,
} = require("../flashcard-utils.js");

test("parseDeck accepts commas, tabs, and repeated spaces", () => {
  const result = parseDeck(
    "six, 7\nhello\tworld\nterm    definition\n comma , with spaces \n",
  );

  assert.deepEqual(result.cards, [
    { front: "six", back: "7" },
    { front: "hello", back: "world" },
    { front: "term", back: "definition" },
    { front: "comma", back: "with spaces" },
  ]);
  assert.deepEqual(result.skippedLines, []);
});

test("parseDeck reports malformed lines without dropping valid cards", () => {
  const result = parseDeck("valid, card\nmissing separator\n, missing front\nvalid  two\n");

  assert.deepEqual(result.cards, [
    { front: "valid", back: "card" },
    { front: "valid", back: "two" },
  ]);
  assert.deepEqual(result.skippedLines, [2, 3]);
});

test("parseDeck handles CRLF and empty input", () => {
  assert.deepEqual(parseDeck("one, two\r\nthree\tfour\r\n").cards, [
    { front: "one", back: "two" },
    { front: "three", back: "four" },
  ]);
  assert.deepEqual(parseDeck(" \n\n"), { cards: [], skippedLines: [] });
});

test("createPageSlots pads the final page and keeps global card numbers", () => {
  const cards = [1, 2, 3, 4, 5].map((value) => ({ front: `F${value}`, back: `B${value}` }));
  const slots = createPageSlots(cards, 1, 4);

  assert.equal(slots.length, 4);
  assert.equal(slots[0].number, 5);
  assert.equal(slots[0].card.front, "F5");
  assert.deepEqual(slots.slice(1), [null, null, null]);
});

test("mirrorSlots reverses each row after padding an odd final row", () => {
  const cards = [1, 2, 3].map((value) => ({ front: `F${value}`, back: `B${value}` }));
  const fronts = createPageSlots(cards, 0, 4);
  const backs = mirrorSlots(fronts);

  assert.deepEqual(
    backs.map((slot) => (slot ? slot.number : null)),
    [2, 1, null, 3],
  );
  assert.equal(fronts[2].number, 3, "mirroring must not mutate front slots");
});

test("mirrorSlots handles one card and complete sheets", () => {
  const one = createPageSlots([{ front: "A", back: "1" }], 0, 4);
  assert.deepEqual(mirrorSlots(one).map((slot) => (slot ? slot.number : null)), [null, 1, null, null]);

  const four = createPageSlots([1, 2, 3, 4].map((n) => ({ front: `${n}`, back: `${n}` })), 0, 4);
  assert.deepEqual(mirrorSlots(four).map((slot) => slot.number), [2, 1, 4, 3]);
});

test("every occupied and blank slot maps to its mirrored column for odd and even decks", () => {
  for (const capacity of [4, 6, 8, 10, 12, 14, 16, 18, 20]) {
    for (let count = 1; count <= 43; count += 1) {
      const cards = Array.from({ length: count }, (_, index) => ({ front: `F${index}`, back: `B${index}` }));
      for (let pageIndex = 0; pageIndex < Math.ceil(count / capacity); pageIndex += 1) {
        const fronts = createPageSlots(cards, pageIndex, capacity);
        const columns = getGridColumns(capacity);
        const backs = mirrorSlots(fronts, columns);
        assert.equal(backs.length, capacity);

        fronts.forEach((slot, index) => {
          const rowStart = Math.floor(index / columns) * columns;
          const rowLength = Math.min(columns, capacity - rowStart);
          const mirroredIndex = rowStart + rowLength - 1 - (index - rowStart);
          assert.strictEqual(
            backs[mirroredIndex],
            slot,
            `card count ${count}, capacity ${capacity}, page ${pageIndex}, slot ${index}`,
          );
        });
      }
    }
  }
});

test("mirrorSlots preserves partial rows in adaptive grids", () => {
  const slots = [1, 2, 3, 4, 5].map((number) => ({ number }));
  assert.deepEqual(mirrorSlots(slots, 3).map((slot) => slot.number), [3, 2, 1, 5, 4]);
});

test("every capacity keeps the same card ratio and centered mirrored rows", () => {
  for (const capacity of [4, 6, 8, 10, 12, 14, 16, 18, 20]) {
    const positions = getPageGeometry(capacity);
    const columns = getGridColumns(capacity);
    assert.equal(positions.length, capacity);

    positions.forEach((position) => {
      assert.ok(Math.abs(position.width / position.height - CARD_ASPECT_RATIO) < 1e-9);
      assert.ok(position.x >= 10 && position.x + position.width <= 200);
      assert.ok(position.y >= 10 && position.y + position.height <= 287);
    });

    for (let rowStart = 0; rowStart < capacity; rowStart += columns) {
      const row = positions.slice(rowStart, rowStart + columns);
      const leftMargin = row[0].x - 10;
      const rightMargin = 200 - (row.at(-1).x + row.at(-1).width);
      assert.ok(Math.abs(leftMargin - rightMargin) < 1e-9);

      row.forEach((position, column) => {
        const mirrored = row[row.length - 1 - column];
        assert.ok(Math.abs(position.x + mirrored.x + position.width - 210) < 1e-9);
      });
    }
  }
});

test("chunk retains incomplete final groups", () => {
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
});

test("getPrintSummary counts physical sheets and unused slots", () => {
  assert.deepEqual(getPrintSummary(7, 4), {
    sheets: 2,
    pages: 4,
    blankSlots: 1,
  });
  assert.deepEqual(getPrintSummary(0, 10), { sheets: 0, pages: 0, blankSlots: 0 });
});

test("sanitizeFilename creates a safe non-empty PDF name", () => {
  assert.equal(sanitizeFilename(" Biology: Unit 1 "), "Biology_ Unit 1");
  assert.equal(sanitizeFilename("***"), "my-flashcards");
  assert.equal(sanitizeFilename("already-safe_2"), "already-safe_2");
});
