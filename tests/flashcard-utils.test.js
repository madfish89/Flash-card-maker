const test = require("node:test");
const assert = require("node:assert/strict");

const {
  chunk,
  createPageSlots,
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
        const backs = mirrorSlots(fronts);
        assert.equal(backs.length, capacity);

        fronts.forEach((slot, index) => {
          const mirroredIndex = index % 2 === 0 ? index + 1 : index - 1;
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
