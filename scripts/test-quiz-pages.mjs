import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const read = file => readFileSync(new URL("../sites/" + file, import.meta.url), "utf8");

test("each hiragana prompt has one correct answer and four distinct readings", () => {
  const document = {
    getElementById: () => ({ addEventListener() {} }),
    querySelectorAll: () => [],
    addEventListener() {},
  };
  const { hiragana, choicesFor, readings } = runInNewContext(
    read("hiragana/quizLoader.js") + "\n({ hiragana, choicesFor, readings })", { document, Math: { floor: Math.floor, random: () => 0.9999 } },
  );
  assert.equal(Object.keys(hiragana).length, 109);
  assert.equal(new Set(readings).size, readings.length);
  // Put overlapping readings first, with the shuffle fixed to preserve order.
  readings.unshift("ji", "ji, dji, jyi", "zu", "dzu, zu");
  for (const [symbol, answer] of Object.entries(hiragana)) {
    const choices = choicesFor(symbol);
    assert.equal(choices.length, 4);
    assert.equal(choices.filter(value => value === answer).length, 1, symbol);
    const aliases = choices.flatMap(choice => choice.split(", "));
    assert.equal(new Set(aliases).size, aliases.length, symbol);
  }
});

test("flashcards cycle through questions and answers in both directions", () => {
  const deck = ["q1", "a1", "q2", "a2"];
  for (const [i, card] of deck.entries()) {
    const html = read("flashcards/" + card + ".html");
    assert.ok(html.includes(`rel="prev" href="./${deck.at(i - 1)}.html"`));
    assert.ok(html.includes(`rel="next" href="./${deck[(i + 1) % deck.length]}.html"`));
  }
});
