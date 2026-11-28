import { createBoard, liveCellCount, nextGeneration, setCell, boardToText } from "../../models/game-of-life.js";

export const BOARD_ROWS = 20;
export const BOARD_COLUMNS = 20;

const PATTERNS = Object.freeze({
  block: Object.freeze({
    rows: 2,
    columns: 2,
    cells: Object.freeze([[0, 0], [0, 1], [1, 0], [1, 1]]),
  }),
  blinker: Object.freeze({
    rows: 3,
    columns: 1,
    cells: Object.freeze([[0, 0], [1, 0], [2, 0]]),
  }),
  glider: Object.freeze({
    rows: 3,
    columns: 3,
    cells: Object.freeze([[0, 1], [1, 2], [2, 0], [2, 1], [2, 2]]),
  }),
});

export function createGameState(rows = BOARD_ROWS, columns = BOARD_COLUMNS) {
  let board = createBoard(rows, columns);
  let generation = 0;
  return {
    get board() { return board; },
    get generation() { return generation; },
    get livingCells() { return liveCellCount(board); },
    get binaryText() { return boardToText(board); },
    clear() {
      board = createBoard(rows, columns);
      generation = 0;
      return board;
    },
    toggle(row, column) {
      board = setCell(board, row, column, board.cells[row * columns + column] !== 1);
      return board;
    },
    loadPattern(name) {
      if (!Object.hasOwn(PATTERNS, name)) throw new RangeError(`不明なパターンです: ${name}`);
      const pattern = PATTERNS[name];
      if (rows < pattern.rows || columns < pattern.columns) {
        throw new RangeError("この盤面にはパターンを配置できません。");
      }
      let next = createBoard(rows, columns);
      const top = Math.floor((rows - pattern.rows) / 2);
      const left = Math.floor((columns - pattern.columns) / 2);
      for (const [row, column] of pattern.cells) {
        next = setCell(next, top + row, left + column, true);
      }
      board = next;
      generation = 0;
      return board;
    },
    step() {
      board = nextGeneration(board);
      generation += 1;
      return board;
    },
  };
}
