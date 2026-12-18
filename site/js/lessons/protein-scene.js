const ice = "#e4f5ff", mint = "#62f3d2", gold = "#ffcf70", pink = "#ffa897";
const colors = { A: "#88ebd5", U: "#ffc583", T: "#ffacba", G: "#a5c8ff", C: "#e3baff" };
const ease = t => t * t * (3 - 2 * t);

// 両表示で同じ時刻のP部位・A部位と鎖の受け渡しを描く。座標は模式図上の値。
export function translationPose({ event, index, count }, fraction, length) {
  const t = ease(fraction);
  const shifted = event === "shift";
  const stopping = event === "stop" || event === "released";
  const release = event === "released" ? 1 : event === "stop" ? t : 0;
  const move = event === "bond" ? t : 0;
  const assembling = event === "init" ? 1 - t : 0;
  const entering = shifted || event === "start" || event === "init" || event === "exit";
  const p = entering ? index : index - 1;
  const px = 300 - 120 * move;
  const approach = event === "init" || event === "exit" ? 0 : entering ? t : 1;
  const x = px + 120 + 161 * (1 - approach), y = 285 - 68 * (1 - approach);
  const factor = stopping || (entering && p + 1 === length);
  const transfer = event === "arrival" ? t : event === "bond" ? 1 : 0;
  const points = Array.from({ length: count }, (_, i) => {
    const stretch = count - 1 - i + (event === "arrival" ? transfer : 0);
    return [
      px + transfer * 120 - stretch * 48 + release * 140,
      145 - 32 * Math.sin(stretch * 1.2) - 10 * stretch - 49 * release,
    ];
  });
  const exit = event === "exit" ? t : 0;
  return { stopping, release, assembling, exit, move, p, px, x, y, approach, factor, points };
}

export function drawScene(ctx, model, step, fraction) {
  const { dna, rna, chain } = model;
  const { phase, event, index, count } = step;
  const progress = ease(fraction);
  ctx.setTransform(ctx.canvas.width / 720, 0, 0, ctx.canvas.height / 460, 0, 0);
  ctx.lineCap = ctx.lineJoin = "round";

  function shade(x, y, radius, light, dark) {
    const fill = ctx.createRadialGradient(x, y, 0, x, y, radius);
    fill.addColorStop(0, light);
    fill.addColorStop(1, dark);
    return fill;
  }
  function paint(fill, stroke, width) {
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }
  function oval(x, y, rx, ry, fill, stroke, width = 2) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
    paint(fill, stroke, width);
  }
  function line(points, stroke, width = 2) {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    paint(null, stroke, width);
  }
  function label(text, x, y, color = ice, size = 21, align = "center") {
    ctx.fillStyle = color;
    ctx.font = `bold ${size}px system-ui, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
  }
  function tile(base, x, y, active = false) {
    ctx.beginPath();
    ctx.roundRect(x - 14, y - 19, 28, 38, 7);
    paint(active ? colors[base] : "#102a43", colors[base], 1.5);
    label(base, x, y, active ? "#09243d" : colors[base], 24);
  }
  function helix(x, y, length, amplitude) {
    const point = (i, side) => [x + i, y + side * amplitude * Math.sin(i / 33)];
    for (let i = 0; i < length; i += 10) line([point(i, 1), point(i, -1)], "#72bdf792", 4);
    for (const side of [1, -1]) {
      line(Array.from({ length: length / 2 + 1 }, (_, j) => point(j * 2, side)),
        side === 1 ? "#69d9ff" : "#a4a4ff", 8);
    }
  }
  function nucleus() {
    label("ヌクレオソーム", 360, 38, ice, 27);
    const gap = 95 + 80 * (event === "open" ? 1 : progress);
    helix(20, 215, 340 - gap, 28);
    helix(360 + gap, 215, 340 - gap, 28);
    oval(360, 215, 100, 100, shade(327, 164, 150, "#dbadff", "#584591"), "#bda4ff");
    for (const dy of [-32, 32]) oval(360, 215 + dy, gap, 58, null, "#69d9ff", 9);
    label("ヒストン", 360, 215);
    label("DNAの巻きつきがゆるむ", 360, 398, "#9cdfff", 25);
  }
  function transcription() {
    const copied = index * 3 + (event === "copy" ? 3 * fraction : 0);
    const x = 88 + 32 * copied;
    helix(72, 94, 576, 35);
    line([[72, 137], [72, 181]], "#79a9d2");
    line([[648, 137], [648, 181]], "#79a9d2");
    label("DNA", 360, 32, "#9cdfff", 24);
    label("鋳型鎖   3′ → 5′", 360, 163);
    if (event === "copy") {
      oval(x, 252, 60, 76, shade(x - 22, 202, 119, "#bda4ffc9", "#6552bf66"), "#cbb6ff", 3);
      oval(x, 252, 53, 72, null, "#e4dfff6b");
      const anchor = Math.min(590, Math.max(130, x));
      line([[x, 340], [anchor, 371]], "#cbb6ff");
      label("RNAポリメラーゼ", anchor, 392, "#e1d5ff", 22);
    }
    line([[72, 210], [648, 210]], "#779aca", 6);
    if (copied > 0) line([[72, 298], [x - 16, 298]], mint, 6);
    const bases = rna.join("");
    [...dna.join("")].forEach((base, i) => {
      const bx = 88 + 32 * i;
      tile(base, bx, 210, i === Math.floor(copied));
      if (i >= copied) return;
      const t = ease(Math.min(1, copied - i));
      if (event === "copy" && copied - i < 3) line([[bx, 234], [bx, 271]], "#98ebd8", 2);
      tile(bases[i], bx, 298 + (1 - t) * 62, true);
    });
    label("3′", 43, 210);
    label("5′", 677, 210);
    if (copied > 0) label("5′", 43, 298, mint);
    if (event === "copied") label("3′", 677, 298, mint);
    label("RNA   5′ → 3′", 360, 435, mint, 24);
  }
  function transport() {
    const t = event === "export" ? progress : 1;
    oval(100, 230, 263, 316, shade(110, 210, 270, "#22547d", "#183559"), "#7fb9ed", 5);
    oval(100, 230, 248, 301, null, "#7fb9ed", 3);
    label("核", 151, 52, ice, 28);
    label("細胞質", 548, 52, ice, 28);
    helix(36, 129, 234, 31);
    label("DNA", 142, 190, "#9cdfff");
    oval(353, 260, 33, 47, "#0b263e");
    for (const y of [210, 310]) {
      oval(353, y, 37, 16, "#4d80b5", "#b8e4ff", 3);
    }
    label("核膜孔", 355, 359);
    const strand = Array.from({ length: 18 }, (_, i) => {
      const x = 67 + t * 403 + i * 10;
      return [x, 260 + Math.sin(i / 2 + t * 6) * Math.min(24, Math.abs(x - 353) / 4)];
    });
    line(strand, mint, 6);
    for (const [x, y] of strand) oval(x, y, 5, 5, mint);
    label("mRNA", 152 + t * 403, 324, mint, 24);
    oval(557, 154, 68, 37, shade(535, 129, 85, "#bda6ff", "#4d448c"), "#b8a1f4");
    oval(556, 203, 55, 14, "#7464ae", "#c4acff");
    label("リボソーム", 555, 98, "#ded3ff");
    label("核内  →  細胞質", 360, 423, mint, 24);
  }
  function ribosome(release, assembling) {
    ctx.save();
    ctx.translate(-75 * release, -145 * assembling);
    ctx.globalAlpha = 1 - 0.7 * assembling;
    ctx.beginPath();
    ctx.moveTo(201, 291);
    ctx.bezierCurveTo(141, 250, 178, 153, 243, 158);
    ctx.bezierCurveTo(270, 89, 367, 106, 394, 133);
    ctx.bezierCurveTo(492, 97, 578, 201, 520, 280);
    ctx.bezierCurveTo(490, 311, 248, 285, 201, 291);
    paint(shade(320, 95, 216, "#9685ee", "#3e337b"), "#c0abff", 3);
    oval(283, 203, 88, 62, "#49378c55", "#b7a2ff55");
    oval(433, 203, 73, 72, "#39267144", "#b7a2ff55");
    ctx.restore();
    oval(320, 359 + 17 * release, 205, 35, shade(350, 342, 150, "#9984ed", "#48388a"), "#c0abff", 3);
    if (!release) {
      label("E", 180, 364, ice, 24);
      label("P", 300, 368, ice, 24);
      label("A", 420, 368, ice, 24);
    }
    label("リボソーム", 611, 38, "#dacdff", 21);
    line([[568, 57], [506 - 75 * release, 163 - 145 * assembling]], "#ccb9ff");
  }
  function carrier(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(-6, -117);
    ctx.lineTo(-6, -79);
    ctx.bezierCurveTo(-59, -112, -52, -37, -10, -60);
    ctx.lineTo(-10, -24);
    ctx.bezierCurveTo(-36, 6, 36, 6, 10, -24);
    ctx.lineTo(10, -60);
    ctx.bezierCurveTo(54, -37, 53, -111, 7, -79);
    ctx.lineTo(7, -117);
    paint("#103a51", mint, 7);
    for (const dx of [-16, 0, 16]) line([[dx, -5], [dx, 4]], mint, 5);
    ctx.restore();
  }
  function peptide(points, offset = 0) {
    if (points.length > 1) line(points, "#ffe4aa", 8);
    points.forEach(([x, y], i) => {
      oval(x, y, 23, 23, shade(x - 8, y - 12, 35, "#fff7c1", "#ffac40"), "#ffdf81");
      label(chain[i + offset][0], x, y, "#3d2305", 19);
    });
  }
  function translation() {
    const { stopping, release, assembling, exit, p, px, x, y, approach, factor, points } =
      translationPose(step, fraction, chain.length);
    ribosome(release, assembling);
    const left = px - 120 * p;
    line([[left - 54, 319], [left + 654, 319]], mint, 6);
    rna.forEach((codon, i) => {
      const x = left + i * 120;
      const active = i === (event === "shift" ? index + 1 : index);
      if (active) {
        ctx.beginPath();
        ctx.roundRect(x - 53, 293, 106, 52, 12);
        paint("#143951", stopping ? pink : gold, 3);
      }
      [...codon].forEach((base, j) => tile(base, x + (j - 1) * 33, 319, active));
    });
    label("mRNA   5′ → 3′", 360, 435, mint, 22);
    label("鎖の長さ", 26, 32, gold, 22, "left");
    label(event === "init" ? "開始前" : `${count} 個`, 26, 64, ice, 25, "left");
    if (!stopping && event !== "exit") {
      label("tRNA", 91, 210, mint, 23);
      line([[126, 211], [px - 45, 211]], mint);
    }
    ctx.save();
    ctx.globalAlpha = 1 - release;
    carrier(px, 285);
    if (event === "init") peptide([[px, 145]]);
    if (event === "exit") {
      ctx.globalAlpha = 1 - exit;
      carrier(180 - 83 * exit, 285 - 48 * exit);
    }
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = approach * (1 - release);
    if (factor) {
      oval(x, y - 53, 33, 60, shade(x - 12, y - 86, 92, "#ffd4b3", "#ca526d"), pink, 3);
      label("終結因子", x, y - 133, pink);
    } else {
      carrier(x, y);
      if (event !== "bond") peptide([[x, y - 140]], p + 1);
    }
    ctx.restore();
    peptide(points);
  }

  ctx.fillStyle = shade(376, 255, 465, "#18405c", "#070f26");
  ctx.fillRect(0, 0, 720, 460);
  for (let i = 0; i < 95; i++) {
    oval((i * 257) % 720, (i * i * 23) % 460, 1 + i % 4, 1 + i % 4, "#9ce7ff17");
  }
  if (phase === "核内") nucleus();
  else if (phase === "転写") transcription();
  else if (phase === "核外輸送") transport();
  else translation();
}
