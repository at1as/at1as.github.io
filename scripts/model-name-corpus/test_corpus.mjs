import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { defaultGroup, prepareCorpus, quizSettings, quizUrl, roundSize, selectRankingRound, selectRound } from '../../sites/model-names/corpus.mjs';

function readCorpus() {
  return ['questions', 'featured_questions', 'starter_round', 'ladders', 'rankings'].map(name =>
    JSON.parse(readFileSync(new URL(`../../sites/model-names/data/${name}.json`, import.meta.url), 'utf8')));
}

const corpus = prepareCorpus(...readCorpus());

test('score links restore every category and mode, including All categories', () => {
  const base = 'https://example.com/sites/model-names/';
  for (const group of [...corpus.groups, '']) {
    for (const mode of ['pairs', 'ranking']) {
      const url = quizUrl(base, group, mode);
      assert.deepEqual(quizSettings(url, corpus.groups), { group, mode });
      assert.equal(quizUrl(url, defaultGroup, 'pairs').href, base);
    }
  }
  assert.deepEqual(quizSettings(new URL('?category=unknown&mode=invalid', base), corpus.groups),
    { group: defaultGroup, mode: 'pairs' });
  assert.deepEqual(quizSettings(new URL('?mode=ranking', base), corpus.groups),
    { group: defaultGroup, mode: 'ranking' });
});

test('the first round is a reproducible six-question sample across the starter groups', () => {
  const initial = selectRound(corpus, '', new Set(), 0);
  assert.equal(initial.length, roundSize);
  assert.equal(initial[0].id, [...corpus.starterIds][0]);
  assert.deepEqual(initial, selectRound(corpus, '', new Set(), 0));
  assert.ok(initial.every(question => corpus.starterIds.has(question.id)));
  const starterGroups = new Set(corpus.all.filter(question => corpus.starterIds.has(question.id)).map(question => question.group));
  assert.equal(new Set(initial.map(question => question.group)).size, Math.min(roundSize, starterGroups.size));
  assert.equal(new Set(initial.map(question => question.brand)).size, roundSize);
});

test('AI Model Naming opens with the curated six and has fresh questions on replay', () => {
  assert.equal(defaultGroup, 'AI Model Naming');
  assert.ok(corpus.all.every(q => q.category === 'ai' ? q.namingContext.trim() : q.namingContext === ''));
  const round = selectRound(corpus, defaultGroup, new Set(), 0);
  assert.equal(round.length, roundSize);
  assert.deepEqual(round.map(question => question.id), [...corpus.aiStarterIds]);
  assert.ok(round.every(question => question.category === 'ai'));
  const seen = new Set(round.map(question => question.id));
  const replay = selectRound(corpus, defaultGroup, seen, 1);
  assert.equal(replay.length, roundSize);
  assert.ok(replay.every(question => !seen.has(question.id)));
});

test('every group can be exhausted without repeated questions or ladders within a round', () => {
  for (const group of ['', ...corpus.groups]) {
    const expected = corpus.all.filter(question => !group || question.group === group);
    const seen = new Set();
    for (let number = 0; number < expected.length; number++) {
      const round = selectRound(corpus, group, seen, number);
      if (!round.length) break;
      assert.ok(round.length <= roundSize, group);
      const correctOnLeft = round.filter(question => question.options[0] === question.answer).length;
      assert.ok(Math.abs(correctOnLeft - (round.length - correctOnLeft)) <= 1, group);
      assert.equal(new Set(round.map(question => question.ladderId)).size, round.length, group);
      if (group === 'Institutions') assert.ok(round.length <= 3);
      for (const question of round) {
        assert.ok(!group || question.group === group);
        assert.ok(!seen.has(question.id), question.id);
        seen.add(question.id);
      }
    }
    assert.deepEqual(seen, new Set(expected.map(question => question.id)));
  }
});

test('duplicate IDs are rejected independently of the featured question count', () => {
  const data = readCorpus();
  const { questions } = data[0];
  questions.push(questions.find(q => !q.featured));
  assert.throws(() => prepareCorpus(...data), /duplicate question IDs/);
});

test('the browser rejects invalid answers, mismatched citations and unreviewed questions', () => {
  for (const corrupt of [
    questions => { questions[0].answer = questions[0].higher_than; },
    questions => { questions[0].source_urls = ['https://example.com/']; },
    questions => { questions[0].review_status = 'boundary'; }
  ]) {
    const data = readCorpus();
    corrupt(data[0].questions);
    assert.throws(() => prepareCorpus(...data), /Invalid quiz corpus/);
  }
});

test('even matching citations must use HTTPS without credentials', () => {
  for (const source of ['http://example.com/', 'https://user@example.com/', 'https://:pass@example.com/']) {
    const data = readCorpus();
    const ladder = data[3].ladders[0];
    ladder.source_urls = [source];
    for (const q of [...data[0].questions, ...data[1].questions]) {
      if (q.ladder_id === ladder.id) q.source_urls = [source];
    }
    assert.throws(() => prepareCorpus(...data), /Invalid quiz corpus/, source);
  }
});

test('the starter pool needs six distinct ladders, even with six featured questions', () => {
  const data = readCorpus();
  const featured = data[1].questions;
  const byLadder = new Map(featured.map(q => [q.ladder_id, q.id]));
  const extra = featured.find(q => byLadder.get(q.ladder_id) !== q.id);
  const sibling = byLadder.get(extra.ladder_id);
  byLadder.delete(extra.ladder_id);
  const others = [...byLadder.values()].slice(0, roundSize - 2);
  for (const ids of [[], [extra.id, sibling, ...others]]) {
    data[2].question_ids = ids;
    assert.throws(() => prepareCorpus(...data), /starter IDs/);
  }
});

test('ranking invites use only unseen lineups, even after a mixed or abandoned round', () => {
  const opening = selectRound(corpus, defaultGroup, new Set(), 0);
  const shown = new Set(opening.map(q => q.ladderId));
  const first = selectRankingRound(corpus, defaultGroup, shown, 0);
  assert.ok(first.length > 0);
  assert.deepEqual(first, selectRankingRound(corpus, defaultGroup, shown, 0));
  assert.ok(first.every(q => q.group === defaultGroup && !shown.has(q.ladderId)));
  // Only the displayed ranking counts as seen when a player switches categories.
  shown.add(first[0].ladderId);
  const remaining = new Set(corpus.rankings.filter(q => !shown.has(q.ladderId)).map(q => q.ladderId));
  for (let round = 1; remaining.size; round++) {
    const fresh = selectRankingRound(corpus, '', shown, round);
    assert.ok(fresh.length > 0 && fresh.length <= roundSize);
    for (const q of fresh) {
      assert.ok(remaining.delete(q.ladderId), q.id);
      shown.add(q.ladderId);
      assert.equal(q.options.length, 3);
      assert.deepEqual(new Set(q.options), new Set(q.order));
      assert.notDeepEqual(q.options, q.order);
    }
  }
  assert.deepEqual(selectRankingRound(corpus, '', shown, 12), []);
});

test('unfinished rankings resume in order without repeating a checked lineup or spoiling fresh invites', () => {
  const group = 'Lifestyle';
  const shown = new Set();
  const [question] = selectRankingRound(corpus, group, shown, 0);
  const order = [...question.options].reverse();
  const drafts = new Map([[question.ladderId, order]]);
  shown.add(question.ladderId);
  assert.deepEqual(selectRankingRound(corpus, group, shown, 1), []);
  const eligible = new Set(corpus.rankings.filter(q => q.group === 'Technology' && !shown.has(q.ladderId)).map(q => q.id));
  assert.ok(eligible.size > 0);
  const technology = selectRankingRound(corpus, 'Technology', shown, 1, drafts);
  assert.equal(technology.length, Math.min(roundSize, eligible.size));
  for (const q of technology) {
    assert.equal(q.group, 'Technology');
    assert.ok(eligible.delete(q.id), q.id);
  }
  for (const category of [group, '']) {
    const round = selectRankingRound(corpus, category, shown, 2, drafts);
    assert.equal(round[0].id, question.id);
    assert.deepEqual(round[0].options, order);
    assert.equal(new Set(round.map(q => q.id)).size, round.length);
  }
  drafts.delete(question.ladderId);
  assert.deepEqual(selectRankingRound(corpus, group, shown, 3, drafts), []);
});

test('every ranking has three distinct tiers in documented order and a reviewed source', () => {
  const [, , , { ladders }, prompts] = readCorpus();
  assert.deepEqual(corpus.rankings.map(q => q.ladderId), prompts.map(p => p.ladder));
  for (const [index, prompt] of prompts.entries()) {
    const q = corpus.rankings[index];
    const ladder = ladders.find(l => l.id === prompt.ladder);
    const tiers = new Map(ladder.low_to_high.map(n => [n.label, n.tier]));
    const expected = [...(prompt.names ?? tiers.keys())].sort((a, b) => tiers.get(b) - tiers.get(a));
    assert.equal(q.id, `rank-${prompt.ladder}`);
    assert.equal(q.ask, prompt.ask);
    assert.deepEqual(q.order, expected, q.id);
    assert.equal(q.source, ladder.source_urls[0]);
    assert.equal(new Set(q.order).size, 3);
  }
  assert.ok(corpus.groups.every(group => corpus.rankings.some(q => q.group === group)));
});

test('rankings reject unknown or repeated tiers, missing ladders and empty prompts', () => {
  const data = readCorpus();
  const ladder = data[3].ladders.find(l => l.id === data[4][0].ladder);
  const [a, b] = ladder.low_to_high.map(node => node.label);
  for (const invalid of [{ names: [a, b, 'unknown'] }, { names: [a, b, a] }, { ladder: 'nonexistent' }, { ask: '' }]) {
    const edited = structuredClone(data);
    Object.assign(edited[4][0], invalid);
    assert.throws(() => prepareCorpus(...edited), /Invalid quiz corpus/);
  }
});
