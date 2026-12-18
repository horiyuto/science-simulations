import { el } from "../../ui.js";
import { equation, math, prose, sub } from "../../math.js";

export function createGameLayout(container, rows, columns) {
  const section = el("section", { className: "game-of-life", "aria-labelledby": "gol-controls-title" });
  section.append(
    el("h2", { id: "gol-controls-title", text: "ライフゲームを操作する" }),
    el("p", {
      text: "セルはクリック、または矢印キーで移動してSpace・Enterで切り替えます。1世代ずつ進めるか再生でき、初期表示では再生しません。狭い画面では盤面を横にスクロールできます。",
    }),
    el("p", { className: "gol-rule", text: "規則 B3/S23：周りの8セルのうち、生きたセルが3個なら次の世代で生存、2個なら今の状態を保ち、それ以外は死亡です。上下左右と斜めを数え、盤外は死亡として扱います。" }),
    prose("生きた近傍の数を ", math("N"), "、第 ", math("t"), " 世代の状態を ", math(sub("s", "t")), "（生存は1、死亡は0）とします。次の世代で生きている条件は、次のようにも書けます。"),
    equation(sub("s", "t + 1"), " = 1 ⇔ N = 3 ∨ (N = 2 ∧ ", sub("s", "t"), " = 1)"),
  );

  const patternGroup = el("fieldset", { className: "gol-patterns" }, [
    el("legend", { text: "例を配置" }),
  ]);
  const patternButtons = {};
  for (const [name, text] of [["block", "ブロック"], ["blinker", "ブリンカー"], ["glider", "グライダー"]]) {
    const button = el("button", { type: "button", text: `${text}を配置` });
    patternGroup.append(button);
    patternButtons[name] = button;
  }

  const stepButton = el("button", { type: "button", className: "button-primary", text: "1世代進める" });
  const playButton = el("button", { type: "button", className: "button-primary", text: "再生" });
  const pauseButton = el("button", { type: "button", text: "停止", disabled: "disabled" });
  const resetButton = el("button", { type: "button", text: "初期化（全セルを消す）" });
  const actions = el("div", { className: "gol-actions", "aria-label": "再生操作" }, [
    stepButton,
    playButton,
    pauseButton,
    resetButton,
  ]);

  const readout = el("p", { className: "gol-readout", role: "status", "aria-live": "polite", "aria-atomic": "true" });
  const playbackStatus = el("p", { className: "gol-playback-status", role: "status" });
  const motionNote = el("p", { className: "gol-motion-note" });
  const board = el("div", {
    className: "gol-board",
    role: "grid",
    "aria-label": `${rows}行${columns}列の盤面。矢印キーでセルを移動し、SpaceまたはEnterで切り替えます。`,
    "aria-rowcount": String(rows),
    "aria-colcount": String(columns),
  });
  const cells = [];
  for (let rowIndex = 0; rowIndex < rows; rowIndex += 1) {
    const row = el("div", { className: "gol-row", role: "row", "aria-rowindex": String(rowIndex + 1) });
    for (let columnIndex = 0; columnIndex < columns; columnIndex += 1) {
      const index = rowIndex * columns + columnIndex;
      const cell = el("div", { role: "gridcell", "aria-colindex": String(columnIndex + 1) });
      const button = el("button", {
        type: "button",
        className: "gol-cell",
        "aria-label": `行${rowIndex + 1}、列${columnIndex + 1}：死亡`,
        "aria-pressed": "false",
        tabindex: index === 0 ? "0" : "-1",
        text: "·",
      });
      cell.append(button);
      row.append(cell);
      cells.push(button);
    }
    board.append(row);
  }

  const numericView = el("details", { className: "gol-numeric-view" }, [
    el("summary", { text: "盤面を数字で確認する" }),
    el("p", { text: "各行の1は生存、0は死亡を表します。" }),
  ]);
  const binaryBoard = el("pre", {
    role: "region",
    "aria-label": "各行のセル状態。1は生存、0は死亡",
    tabindex: "0",
  });
  numericView.append(binaryBoard);

  const scroll = el("div", { className: "gol-board-scroll", tabindex: "0", "aria-label": "盤面のスクロール領域" }, [board]);
  const controls = el("div", { className: "panel gol-panel" }, [
    patternGroup,
    actions,
    readout,
    playbackStatus,
    motionNote,
    scroll,
    numericView,
    el("p", {
      className: "gol-timing-note",
      text: "再生は約0.7秒ごとに1世代進む表示です。実際の時間や生物の生命活動を表すものではありません。",
    }),
  ]);
  section.append(controls);
  container.append(section);

  return {
    cells,
    patternButtons,
    stepButton,
    playButton,
    pauseButton,
    resetButton,
    readout,
    playbackStatus,
    motionNote,
    binaryBoard,
  };
}
