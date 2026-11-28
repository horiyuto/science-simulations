import { createGameLayout } from "./layout.js";
import { BOARD_COLUMNS, BOARD_ROWS, createGameState } from "./state.js";

export const notes = Object.freeze({
  limits: Object.freeze([
    "盤面は20行×20列の有限格子です。盤外のセルは常に死亡として扱い、反対側とはつながりません。",
    "各世代は全セルを同時に更新します。規則は決定的で、乱数や外部ライブラリを使いません。",
    "再生速度は表示上の間隔であり、実時間や現実の生物の増減を表しません。",
    "このモデルはセル・オートマトンの例で、実際の生命現象の予測には使えません。",
  ]),
});

const TICK_MS = 700;

export function mount(container) {
  const state = createGameState();
  const ui = createGameLayout(container, BOARD_ROWS, BOARD_COLUMNS);
  let activeIndex = 0;
  let timer = null;
  let playing = false;

  const reducedMotion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  ui.motionNote.textContent = reducedMotion
    ? "動きを減らす設定が有効です。自動再生はせず、再生ボタンを押したときだけ動きます。"
    : "自動再生は行いません。再生ボタンを押すと動き始めます。";

  function render() {
    state.board.cells.forEach((alive, index) => {
      const row = Math.floor(index / BOARD_COLUMNS);
      const column = index % BOARD_COLUMNS;
      const cell = ui.cells[index];
      cell.className = alive === 1 ? "gol-cell is-alive" : "gol-cell";
      cell.textContent = alive === 1 ? "●" : "·";
      cell.setAttribute("aria-label", `行${row + 1}、列${column + 1}：${alive === 1 ? "生存" : "死亡"}`);
      cell.setAttribute("aria-pressed", String(alive === 1));
      cell.setAttribute("tabindex", index === activeIndex ? "0" : "-1");
    });
    ui.readout.textContent = `世代 ${state.generation} ／ 生存セル ${state.livingCells}`;
    ui.binaryBoard.textContent = state.binaryText;
  }

  function pause(message = "停止中です。") {
    playing = false;
    if (timer !== null) clearTimeout(timer);
    timer = null;
    ui.playButton.disabled = false;
    ui.pauseButton.disabled = true;
    ui.playbackStatus.textContent = message;
  }

  function scheduleTick() {
    if (!playing) return;
    if (document.hidden) {
      pause("ページが非表示になったため停止しました。");
      return;
    }
    timer = setTimeout(() => {
      timer = null;
      if (!playing) return;
      state.step();
      render();
      scheduleTick();
    }, TICK_MS);
  }

  function stopBeforeEdit() {
    if (playing) pause("編集のため停止しました。");
  }

  ui.cells.forEach((cell, index) => {
    cell.addEventListener("click", () => {
      stopBeforeEdit();
      activeIndex = index;
      state.toggle(Math.floor(index / BOARD_COLUMNS), index % BOARD_COLUMNS);
      render();
    });
    cell.addEventListener("keydown", (event) => {
      const row = Math.floor(index / BOARD_COLUMNS);
      const column = index % BOARD_COLUMNS;
      const destinations = {
        ArrowUp: row > 0 ? index - BOARD_COLUMNS : index,
        ArrowDown: row < BOARD_ROWS - 1 ? index + BOARD_COLUMNS : index,
        ArrowLeft: column > 0 ? index - 1 : index,
        ArrowRight: column < BOARD_COLUMNS - 1 ? index + 1 : index,
      };
      if (!(event.key in destinations)) return;
      event.preventDefault();
      activeIndex = destinations[event.key];
      render();
      ui.cells[activeIndex].focus();
    });
  });

  for (const [name, button] of Object.entries(ui.patternButtons)) {
    button.addEventListener("click", () => {
      pause("例を配置しました。");
      state.loadPattern(name);
      activeIndex = 0;
      render();
    });
  }

  ui.stepButton.addEventListener("click", () => {
    pause("1世代進めました。");
    state.step();
    render();
  });
  ui.playButton.addEventListener("click", () => {
    if (playing) return;
    playing = true;
    ui.playButton.disabled = true;
    ui.pauseButton.disabled = false;
    ui.playbackStatus.textContent = "再生中です。";
    scheduleTick();
  });
  ui.pauseButton.addEventListener("click", () => pause());
  ui.resetButton.addEventListener("click", () => {
    pause("盤面を初期化しました。");
    state.clear();
    activeIndex = 0;
    render();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && playing) pause("ページが非表示になったため停止しました。");
  });

  render();
}
