import test from 'node:test';
import assert from 'node:assert/strict';
import { areNeighbors, collapseBoard, createBoard, findMatches, imagePieces, legalMove, memoryDeck, namedPieces, quizRounds, resolveBoard, shuffle, swapCells } from '../games/engine.js';

function seeded(seed) {
  return () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 2 ** 32; };
}
const pieces = Array.from({ length: 40 }, (_, i) => ({ id: String(i + 1), title: `Piece ${i}`, image: `https://images.example/${i}.jpg`, culture: `Culture ${i % 5}`, country: `Country ${i % 4}` }));

test('shuffling preserves the original data and every entry', () => {
  const result = shuffle(pieces, seeded(2));
  assert.equal(pieces[0].id, '1');
  assert.notDeepEqual(result, pieces);
  assert.deepEqual(new Set(result), new Set(pieces));
});

test('memory decks contain exactly two cards per real object at every difficulty', () => {
  for (const pairs of [6, 10, 15]) {
    const deck = memoryDeck(pieces, pairs, seeded(pairs));
    assert.equal(deck.length, pairs * 2);
    const ids = new Set(deck.map((card) => card.piece.id));
    assert.equal(ids.size, pairs);
    for (const id of ids) assert.equal(deck.filter((card) => card.piece.id === id).length, 2);
    assert.equal(new Set(deck.map((card) => card.key)).size, pairs * 2);
  }
  assert.deepEqual(memoryDeck(pieces.slice(0, 2), 6), []);
});

test('unusable records and duplicate photographs never become ambiguous game tiles', () => {
  const data = [...pieces, { ...pieces[0], id: 'other' }, { id: 'none', title: 'No image' }];
  assert.equal(imagePieces(data).length, 40);
  assert.equal(namedPieces([...pieces, { ...pieces[0], id: 'dup', image: 'https://images.example/another.jpg' }]).length, 40);
});

test('quizzes have four distinct options, one correct answer and no repeated pieces', () => {
  const data = [...pieces, { id: 'unknown', culture: 'Desconocida', country: 'Unknown', image: 'https://images.example/unknown.jpg' }];
  for (const field of ['culture', 'country']) {
    const rounds = quizRounds(data, field, 10, seeded(9));
    assert.equal(rounds.length, 10);
    assert.equal(new Set(rounds.map((round) => round.piece.id)).size, 10);
    for (const round of rounds) {
      assert.equal(new Set(round.options).size, 4);
      assert.equal(round.options.filter((option) => option === round.answer).length, 1);
      assert.equal(round.answer, round.piece[field]);
      assert.notEqual(round.piece.id, 'unknown');
    }
  }
  assert.deepEqual(quizRounds(pieces.map((p) => ({ ...p, culture: 'Maya' })), 'culture'), []);
});

test('neighbor checks reject diagonal cells and wrapping into the next row', () => {
  assert.equal(areNeighbors(0, 1), true);
  assert.equal(areNeighbors(0, 8), true);
  assert.equal(areNeighbors(7, 8), false);
  assert.equal(areNeighbors(0, 9), false);
});

test('horizontal and vertical matches count crossing tiles once and ignore empty cells', () => {
  const board = Array(64).fill(null);
  for (const i of [1, 9, 16, 17, 18]) board[i] = 0;
  assert.deepEqual(new Set(findMatches(board)), new Set([1, 9, 16, 17, 18]));
  assert.deepEqual(findMatches(Array(64).fill(null)), []);
});

test('gravity preserves surviving tile order and fills only cleared cells', () => {
  const board = Array(64).fill(null);
  board[0] = 1; board[16] = 2; board[56] = 3;
  const result = collapseBoard(board, 6, 8, seeded(5));
  assert.deepEqual([result[40], result[48], result[56]], [1, 2, 3]);
  assert.equal(result.length, 64);
  assert.ok(result.every((type) => Number.isInteger(type) && type >= 0 && type < 6));
});

test('100 generated boards and cascades remain complete, stable and playable', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const random = seeded(seed), board = createBoard(6, 8, random);
    assert.equal(board.length, 64);
    assert.equal(findMatches(board).length, 0);
    const move = legalMove(board);
    assert.ok(move);
    const swapped = swapCells(board, ...move);
    assert.ok(findMatches(swapped).length >= 3);
    const result = resolveBoard(swapped, 6, 8, random);
    assert.ok(result.removed >= 3);
    assert.equal(result.board.length, 64);
    assert.equal(findMatches(result.board).length, 0);
    assert.ok(legalMove(result.board));
    assert.ok(result.board.every((type) => Number.isInteger(type) && type >= 0 && type < 6));
    assert.equal(findMatches(board).length, 0, 'The input board is preserved');
  }
});

test('an unhelpful random generator cannot trap board creation or cascades', () => {
  const board = createBoard(6, 8, () => 0);
  assert.equal(findMatches(board).length, 0);
  assert.ok(legalMove(board));
  const result = resolveBoard(Array(64).fill(0), 6, 8, () => 0);
  assert.equal(result.reshuffled, true);
  assert.equal(findMatches(result.board).length, 0);
  assert.ok(legalMove(result.board));
});
