import { GRID, interiorNodes, modeValue } from "./membrane-model.js";

// モードを変えたときだけ空間部分を標本化する。各フレームで描くのは GRID² 枚。
export function makeSurface(m, n) {
  const rows = Array.from({ length: GRID + 1 }, (_, j) =>
    Array.from({ length: GRID + 1 }, (_, i) => modeValue(m, n, i / GRID, j / GRID)));
  const xNodes = interiorNodes(m);
  const yNodes = interiorNodes(n);

  return function draw(ctx, amplitude, yaw, tilt) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const project = (x, y, z) => [
      320 + 280 * ((x - 0.5) * cos - (y - 0.5) * sin),
      192 + 280 * (((x - 0.5) * sin + (y - 0.5) * cos) * Math.sin(tilt) - 0.22 * z * Math.cos(tilt)),
    ];
    ctx.clearRect(0, 0, 640, 384);
    const points = rows.map((row, j) => row.map((z, i) => project(i / GRID, j / GRID, z * amplitude)));
    ctx.lineWidth = 0.65;
    ctx.strokeStyle = "#426482";
    // 奥から手前へ格子をたどり、手前の斜面で奥の面を隠す。
    for (let b = 0; b < GRID; b++) for (let a = 0; a < GRID; a++) {
      const i = sin >= 0 ? a : GRID - 1 - a;
      const j = cos >= 0 ? b : GRID - 1 - b;
      const height = amplitude * (rows[j][i] + rows[j + 1][i + 1]) / 2;
      ctx.fillStyle = `hsl(${height >= 0 ? 202 : 29} 70% ${89 - 39 * Math.abs(height)}%)`;
      ctx.beginPath();
      ctx.moveTo(...points[j][i]);
      ctx.lineTo(...points[j][i + 1]);
      ctx.lineTo(...points[j + 1][i + 1]);
      ctx.lineTo(...points[j + 1][i]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    const line = (x, y, u, v) => {
      ctx.beginPath();
      ctx.moveTo(...project(x, y, 0));
      ctx.lineTo(...project(u, v, 0));
      ctx.stroke();
    };
    ctx.strokeStyle = "#142f48";
    ctx.lineWidth = 2.5;
    for (const edge of [0, 1]) {
      line(edge, 0, edge, 1);
      line(0, edge, 1, edge);
    }
    ctx.setLineDash([6, 4]);
    for (const x of xNodes) line(x, 0, x, 1);
    for (const y of yNodes) line(0, y, 1, y);
    ctx.setLineDash([]);
    ctx.font = "bold 18px system-ui";
    ctx.fillStyle = "#142f48";
    for (const [label, x, y] of [["O", 0, 0], ["x", 1, 0], ["y", 0, 1]]) {
      ctx.fillText(label, ...project(x * 1.08 - 0.04, y * 1.08 - 0.04, 0));
    }
  };
}
