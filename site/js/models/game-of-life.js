export const MAX_ROWS = 40;
export const MAX_COLUMNS = 40;
export const MAX_CELLS = 1600;
export const MAX_GENERATIONS_PER_CALL = 100;

function assertDimensions(rows, columns) {
  if (!Number.isInteger(rows) || rows < 1 || rows > MAX_ROWS) {
    throw new RangeError(`行数は1から${MAX_ROWS}までの整数で指定してください。`);
  }
  if (!Number.isInteger(columns) || columns < 1 || columns > MAX_COLUMNS) {
    throw new RangeError(`列数は1から${MAX_COLUMNS}までの整数で指定してください。`);
  }
  if (rows * columns > MAX_CELLS) {
    throw new RangeError(`盤面は${MAX_CELLS}セル以下にしてください。`);
  }
}

function makeBoard(rows, columns, cells) {
  return Object.freeze({ rows, columns, cells: Object.freeze(cells) });
}

function assertBoard(board) {
  if (board === null || typeof board !== "object") {
    throw new TypeError("盤面は行数・列数・セル配列を持つオブジェクトで指定してください。");
  }
  const { rows, columns, cells } = board;
  assertDimensions(rows, columns);
  if (!Array.isArray(cells) || cells.length !== rows * columns) {
    throw new RangeError("セル配列の長さが盤面の寸法と一致しません。");
  }
  for (const cell of cells) {
    if (cell !== 0 && cell !== 1) {
      throw new RangeError("各セルは0（死亡）または1（生存）で指定してください。");
    }
  }
}

export function createBoard(rows, columns) {
  assertDimensions(rows, columns);
  return makeBoard(rows, columns, Array(rows * columns).fill(0));
}

export function setCell(board, row, column, alive) {
  assertBoard(board);
  if (!Number.isInteger(row) || !Number.isInteger(column)
      || row < 0 || row >= board.rows || column < 0 || column >= board.columns) {
    throw new RangeError("セルの行・列が盤面の範囲外です。");
  }
  if (typeof alive !== "boolean") {
    throw new TypeError("セルの状態はtrue（生存）またはfalse（死亡）で指定してください。");
  }
  const cells = board.cells.slice();
  cells[row * board.columns + column] = Number(alive);
  return makeBoard(board.rows, board.columns, cells);
}

function advance(board) {
  const { rows, columns, cells } = board;
  const next = Array(cells.length).fill(0);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      let neighbors = 0;
      for (let rowOffset = -1; rowOffset <= 1; rowOffset += 1) {
        for (let columnOffset = -1; columnOffset <= 1; columnOffset += 1) {
          if (rowOffset === 0 && columnOffset === 0) continue;
          const neighborRow = row + rowOffset;
          const neighborColumn = column + columnOffset;
          if (neighborRow >= 0 && neighborRow < rows
              && neighborColumn >= 0 && neighborColumn < columns) {
            neighbors += cells[neighborRow * columns + neighborColumn];
          }
        }
      }
      const index = row * columns + column;
      const alive = cells[index] === 1;
      next[index] = alive ? Number(neighbors === 2 || neighbors === 3) : Number(neighbors === 3);
    }
  }
  return makeBoard(rows, columns, next);
}

export function nextGeneration(board) {
  assertBoard(board);
  return advance(board);
}

export function evolve(board, generations = 1) {
  assertBoard(board);
  if (!Number.isInteger(generations) || generations < 0 || generations > MAX_GENERATIONS_PER_CALL) {
    throw new RangeError(`世代数は0から${MAX_GENERATIONS_PER_CALL}までの整数で指定してください。`);
  }
  let current = board;
  for (let generation = 0; generation < generations; generation += 1) {
    current = advance(current);
  }
  return current;
}

export function liveCellCount(board) {
  assertBoard(board);
  return board.cells.reduce((count, cell) => count + cell, 0);
}

export function boardToText(board) {
  assertBoard(board);
  return Array.from({ length: board.rows }, (_, row) => (
    board.cells.slice(row * board.columns, (row + 1) * board.columns).join("")
  )).join("\n");
}
