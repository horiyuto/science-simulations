import test from "node:test";
import assert from "node:assert/strict";
import {
  boardToText,
  createBoard,
  evolve,
  liveCellCount,
  MAX_GENERATIONS_PER_CALL,
  nextGeneration,
  setCell,
} from "../site/js/models/game-of-life.js";
import { createGameState } from "../site/js/lessons/game-of-life/state.js";

function boardWith(rows, columns, positions) {
  return positions.reduce((board, [row, column]) => setCell(board, row, column, true), createBoard(rows, columns));
}

function livePositions(board) {
  const positions = [];
  board.cells.forEach((alive, index) => {
    if (alive === 1) positions.push([Math.floor(index / board.columns), index % board.columns]);
  });
  return positions;
}

test("ブロックは不変で、空盤は空のまま", () => {
  const block = boardWith(8, 8, [[3, 3], [3, 4], [4, 3], [4, 4]]);
  assert.deepEqual(nextGeneration(block).cells, block.cells);
  assert.equal(liveCellCount(nextGeneration(createBoard(8, 8))), 0);
});

test("ブリンカーは2世代で元の形に戻る", () => {
  const blinker = boardWith(7, 7, [[3, 2], [3, 3], [3, 4]]);
  const one = nextGeneration(blinker);
  assert.deepEqual(livePositions(one), [[2, 3], [3, 3], [4, 3]]);
  assert.deepEqual(evolve(blinker, 2).cells, blinker.cells);
});

test("盤端に触れないグライダーは4世代後に右下へ1セル移動する", () => {
  const offset = 8;
  const pattern = [[0, 1], [1, 2], [2, 0], [2, 1], [2, 2]];
  const glider = boardWith(20, 20, pattern.map(([row, column]) => [row + offset, column + offset]));
  const afterFour = evolve(glider, 4);
  assert.deepEqual(livePositions(afterFour), pattern.map(([row, column]) => [row + offset + 1, column + offset + 1]));
});

test("盤外は死亡として扱い、反対側へ折り返さない", () => {
  const edge = boardWith(6, 6, [[0, 0], [0, 1], [0, 2]]);
  const next = nextGeneration(edge);
  assert.deepEqual(livePositions(next), [[0, 1], [1, 1]]);
  assert.match(boardToText(next), /^010000\n010000/);
});

test("モデルは入力盤面を変更せず、状態を読み取り用テキストにできる", () => {
  const board = boardWith(3, 4, [[1, 2]]);
  const updated = setCell(board, 0, 0, true);
  assert.deepEqual(livePositions(board), [[1, 2]]);
  assert.deepEqual(livePositions(updated), [[0, 0], [1, 2]]);
  assert.equal(boardToText(updated), "1000\n0010\n0000");
  assert.ok(Object.isFrozen(updated) && Object.isFrozen(updated.cells));
});

test("盤面・セル・世代数の不正入力を拒否する", () => {
  assert.throws(() => createBoard(0, 3), RangeError);
  assert.throws(() => createBoard(41, 1), RangeError);
  assert.throws(() => createBoard(1, 41), RangeError);
  assert.throws(() => createBoard(40, 40 + 1), RangeError);
  const board = createBoard(3, 3);
  assert.throws(() => setCell(board, -1, 0, true), RangeError);
  assert.throws(() => setCell(board, 0, 3, true), RangeError);
  assert.throws(() => setCell(board, 0, 0, 1), TypeError);
  assert.throws(() => nextGeneration({ rows: 2, columns: 2, cells: [0] }), RangeError);
  assert.throws(() => nextGeneration({ rows: 1, columns: 1, cells: [2] }), RangeError);
  assert.throws(() => evolve(board, -1), RangeError);
  assert.throws(() => evolve(board, 1.5), RangeError);
  assert.throws(() => evolve(board, MAX_GENERATIONS_PER_CALL + 1), RangeError);
});

test("欠けたセルや未定義のセルを全モデル操作で拒否する", () => {
  for (const cells of [Array(4), [1, , 0, 1], [0, undefined, 0, 1]]) {
    const board = { rows: 2, columns: 2, cells };
    for (const read of [nextGeneration, evolve, liveCellCount, boardToText]) {
      assert.throws(() => read(board), { name: "RangeError", message: /各セルは0/ });
    }
    assert.throws(() => setCell(board, 0, 0, true), { name: "RangeError", message: /各セルは0/ });
  }
});

test("状態操作は既知パターンを初期化し、世代数とセル数を一貫させる", () => {
  const state = createGameState();
  state.loadPattern("block");
  assert.equal(state.livingCells, 4);
  state.step();
  assert.equal(state.generation, 1);
  assert.equal(state.livingCells, 4);
  state.clear();
  assert.equal(state.generation, 0);
  assert.equal(state.livingCells, 0);
  assert.throws(() => state.loadPattern("unknown"), RangeError);
});

test("継承されたプロパティ名をパターンとして受け入れず、盤面を維持する", () => {
  const state = createGameState();
  state.loadPattern("block");
  state.step();
  const before = state.board;
  for (const name of ["toString", "constructor", "__proto__"]) {
    assert.throws(() => state.loadPattern(name), { name: "RangeError", message: /不明なパターン/ });
    assert.equal(state.board, before);
    assert.equal(state.generation, 1);
  }
});
