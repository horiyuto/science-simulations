// 複素平面の図に、軸・円・中心の道・特異点・十字・色相環を重ねて描く（Canvas 2D）。
import { phaseColour } from "./colour.js";

const TWO_PI = 2 * Math.PI;

export function paletteFor(monochrome) {
  return monochrome
    ? { line: "#111111", halo: "rgba(255, 255, 255, 0.92)", text: "#111111", axis: "rgba(0, 0, 0, 0.55)" }
    : { line: "#ffffff", halo: "rgba(0, 0, 0, 0.78)", text: "#ffffff", axis: "rgba(255, 255, 255, 0.5)" };
}

// 背景の色によらず見えるよう、縁取りの太線を引いてから本線を引く。
export function outlined(ctx, palette, width, buildPath, dash = []) {
  ctx.setLineDash(dash);
  for (const [lineWidth, colour] of [[width + 2.4, palette.halo], [width, palette.line]]) {
    ctx.beginPath();
    buildPath();
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = colour;
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

const LABEL_FONT = "600 12px system-ui, sans-serif";

export function label(ctx, palette, text, x, y, align = "left") {
  ctx.font = LABEL_FONT;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 3;
  ctx.strokeStyle = palette.halo;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = palette.text;
  ctx.fillText(text, x, y);
}

// 左寄せの番号の文字どうしが重ならないよう、重なるときは下へずらして置く。
export function placeLabels(ctx) {
  const placed = [];
  return (text, x, y) => {
    ctx.font = LABEL_FONT;
    const width = ctx.measureText(text).width;
    let next = y;
    const overlaps = ([px, py, pw]) => x < px + pw + 4 && px < x + width + 4 && Math.abs(py - next) < 13;
    while (placed.some(overlaps)) next += 13;
    placed.push([x, next, width]);
    return next;
  };
}

// 画面上でほぼ同じ位置（tolerance 画素以内）にある点の番号をまとめる。戻り値は [{ x, y, indices }]。
export function groupByPosition(points, tolerance = 2) {
  const groups = [];
  points.forEach(([x, y], index) => {
    const group = groups.find((g) => Math.abs(g.x - x) <= tolerance && Math.abs(g.y - y) <= tolerance);
    if (group) group.indices.push(index);
    else groups.push({ x, y, indices: [index] });
  });
  return groups;
}

const signed = (value) => String(value).replace("-", "−");

function drawAxes(ctx, mapping, palette, span) {
  const [ox, oy] = mapping.toPixel(0, 0);
  const showReal = oy >= 0 && oy <= mapping.height - 1;
  const showImaginary = ox >= 0 && ox <= mapping.width - 1;
  ctx.lineWidth = 1;
  ctx.strokeStyle = palette.axis;
  ctx.beginPath();
  if (showReal) {
    ctx.moveTo(0, oy);
    ctx.lineTo(mapping.width, oy);
  }
  if (showImaginary) {
    ctx.moveTo(ox, 0);
    ctx.lineTo(ox, mapping.height);
  }
  ctx.stroke();
  const step = span <= 6 ? 1 : span <= 12 ? 2 : 5;
  const topLeft = mapping.toComplex(0, 0);
  const bottomRight = mapping.toComplex(mapping.width - 1, mapping.height - 1);
  ctx.globalAlpha = 0.85;
  if (showReal) {
    for (let n = Math.ceil(topLeft.re / step) * step; n <= bottomRight.re; n += step) {
      if (n === 0) continue;
      const [x] = mapping.toPixel(n, 0);
      label(ctx, palette, signed(n), x, oy + 11, "center");
    }
  }
  if (showImaginary) {
    for (let n = Math.ceil(bottomRight.im / step) * step; n <= topLeft.im; n += step) {
      if (n === 0) continue;
      const [, y] = mapping.toPixel(0, n);
      label(ctx, palette, `${n === 1 ? "" : n === -1 ? "−" : signed(n)}i`, ox + 5, y);
    }
  }
  ctx.globalAlpha = 1;
}

function drawWheel(ctx, cx, cy, radius) {
  ctx.fillStyle = "rgba(13, 17, 23, 0.75)";
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 16, 0, TWO_PI);
  ctx.fill();
  const steps = 72;
  for (let i = 0; i < steps; i += 1) {
    const from = (i / steps) * TWO_PI;
    const to = ((i + 1) / steps) * TWO_PI;
    const [r, g, b] = phaseColour((from + to) / 2, 0.92);
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    // Canvas の角度は時計回りなので、偏角 θ は −θ の向きに描く。
    ctx.arc(cx, cy, radius, -to - 0.01, -from);
    ctx.closePath();
    ctx.fill();
  }
  ctx.font = "700 11px system-ui, sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const [text, x, y] of [["1", cx + radius + 8, cy], ["i", cx, cy - radius - 8], ["−1", cx - radius - 9, cy], ["−i", cx, cy + radius + 8]]) {
    ctx.fillText(text, x, y);
  }
}

// scene: mapping（planeMapping の結果）、span、germs（円）、singularities（label 付き）、
// cursor と cursorOk（新しい中心にできるか）、monochrome、mismatchCount（斜線の説明を出すか）。
export function drawOverlay(ctx, {
  mapping, span, germs, singularities, cursor = null, cursorOk = false, monochrome = false, mismatchCount = 0,
}) {
  const palette = paletteFor(monochrome);
  const toPixel = (point) => mapping.toPixel(point.re, point.im);
  ctx.save();
  drawAxes(ctx, mapping, palette, span);

  germs.forEach((germ, index) => {
    const [x, y] = toPixel(germ.center);
    const latest = index === germs.length - 1;
    outlined(
      ctx, palette, latest ? 2.6 : 1.2,
      () => ctx.ellipse(x, y, germ.radius * mapping.scaleX, germ.radius * mapping.scaleY, 0, 0, TWO_PI),
      latest ? [] : [6, 4],
    );
  });
  if (germs.length > 1) {
    outlined(ctx, palette, 1.4, () => {
      germs.forEach((germ, index) => {
        const [x, y] = toPixel(germ.center);
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
    });
  }
  const place = placeLabels(ctx);
  germs.forEach((germ, index) => {
    const [x, y] = toPixel(germ.center);
    ctx.beginPath();
    ctx.arc(x, y, index === germs.length - 1 ? 4.5 : 3, 0, TWO_PI);
    ctx.fillStyle = palette.line;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = palette.halo;
    ctx.stroke();
  });
  for (const { x, y, indices } of groupByPosition(germs.map((germ) => toPixel(germ.center)))) {
    const text = indices.map((index) => (index === 0 ? "1（出発点）" : String(index + 1))).join("・");
    label(ctx, palette, text, x + 7, place(text, x + 7, y - 10));
  }

  for (const point of singularities) {
    const [x, y] = toPixel(point);
    outlined(ctx, palette, 2.4, () => {
      ctx.moveTo(x - 6, y - 6);
      ctx.lineTo(x + 6, y + 6);
      ctx.moveTo(x + 6, y - 6);
      ctx.lineTo(x - 6, y + 6);
    });
    label(ctx, palette, point.label, x + 9, y + 13);
  }

  if (cursor) {
    const [x, y] = toPixel(cursor);
    outlined(ctx, palette, 1.8, () => {
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        ctx.moveTo(x + 4 * dx, y + 4 * dy);
        ctx.lineTo(x + 12 * dx, y + 12 * dy);
      }
    });
    if (cursorOk) {
      outlined(ctx, palette, 1.8, () => ctx.arc(x, y, 6.5, 0, TWO_PI));
    } else {
      outlined(ctx, palette, 1.6, () => {
        ctx.moveTo(x - 3.5, y - 3.5);
        ctx.lineTo(x + 3.5, y + 3.5);
        ctx.moveTo(x + 3.5, y - 3.5);
        ctx.lineTo(x - 3.5, y + 3.5);
      });
    }
  }

  if (mismatchCount > 0) label(ctx, palette, "斜線：重なった円で値が食い違う部分", 8, 14);
  if (!monochrome) drawWheel(ctx, mapping.width - 44, mapping.height - 44, 21);
  ctx.restore();
}
