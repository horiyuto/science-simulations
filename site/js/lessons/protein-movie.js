import { translationPose } from "./protein-scene.js";

const { sin, cos, PI } = Math;

export function bindRotation(canvas, rotate, resetView) {
  let drag;
  canvas.addEventListener("keydown", event => {
    if (canvas.tabIndex < 0) return;
    const delta = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[event.key];
    if (delta) { event.preventDefault(); rotate(...delta); }
    else if (event.key === "Home") { event.preventDefault(); resetView(); }
  });
  canvas.addEventListener("pointerdown", event => {
    if (canvas.tabIndex < 0 || drag || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    drag = event;
  });
  canvas.addEventListener("pointermove", event => {
    if (canvas.tabIndex < 0 || drag?.pointerId !== event.pointerId) return;
    rotate((event.clientX - drag.clientX) / 150, (drag.clientY - event.clientY) / 150);
    drag = event;
  });
  canvas.addEventListener("lostpointercapture", () => { drag = null; });
}
const palette = {
  blue: "#65baff", ice: "#b5eeff", mauve: "#e598e8", violet: "#a588fc",
  coral: "#ff896d", mint: "#4ef1c1", gold: "#ffbb3f", pearl: "#ffebad",
  leaf: "#9ccd54", pine: "#35b885", wood: "#cd9564", red: "#ff5e75",
};

// 光源を左上に固定した粒を色ごとに一度だけ描き、奥から重ねる。
function sphere(color) {
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = 64;
  const ctx = sprite.getContext("2d");
  const light = ctx.createRadialGradient(22, 18, 1, 32, 32, 31);
  for (const [offset, value] of [[0, "#fff"], [0.42, color], [0.91, "#242649"], [1, color]]) {
    light.addColorStop(offset, value);
  }
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(32, 32, 31, 0, 2 * PI);
  ctx.fill();
  return sprite;
}

// 形状の凹凸と背景用。コマ送りで同じ場所に戻れるように固定する。
function texture() {
  let seed = 71;
  return Float32Array.from({ length: 4096 }, () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  });
}

export function particleView(ctx) {
  const sprites = Object.fromEntries(Object.entries(palette).map(([key, color]) => [key, sphere(color)]));
  const noise = texture();
  const sky = ctx.createRadialGradient(274, 160, 10, 360, 230, 445);
  sky.addColorStop(0, "#304366");
  sky.addColorStop(0.6, "#121e3d");
  sky.addColorStop(1, "#03091a");

  return function scene(time, angle, elevation) {
    const particles = [];
    const cy = cos(angle), sy = sin(angle), cp = cos(elevation), sp = sin(elevation);
    ctx.setTransform(ctx.canvas.width / 720, 0, 0, ctx.canvas.height / 460, 0, 0);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 720, 460);
    for (let i = 0; i < 180; i++) {
      const x = noise[i] * 760 - 20 + 13 * sin(time * 0.32 + i);
      const y = noise[i + 200] * 486 - 13 + 12 * cos(time * 0.26 + i);
      const r = i % 9 ? 1.5 : 9;
      ctx.globalAlpha = i % 9 ? 0.32 : 0.06;
      ctx.drawImage(sprites.ice, x, y, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    function dot(x, y, z, radius, color) {
      const depth = z * cy - x * sy;
      const d = depth * cp + y * sp;
      const scale = 880 / (970 - d);
      particles.push({ x: 360 + (x * cy + z * sy) * scale, y: 230 + (y * cp - depth * sp) * scale,
        d, r: radius * scale, color });
    }
    function cluster(x, y, z, a, b, c, n, color, accent, radius) {
      for (let i = 0; i < n; i++) {
        const u = 2 * (i + 0.5) / n - 1;
        const theta = i * 2.4;
        const size = 0.73 + 0.3 * noise[i] + 0.08 * sin(theta * 4 + u * 7);
        const v = Math.sqrt(1 - u * u) * size;
        dot(x + a * v * cos(theta), y + b * u * size, z + c * v * sin(theta),
          radius * (0.68 + noise[i + 720] * 0.65), i % 5 ? color : accent);
      }
    }
    function finish(phase, title, count = 0) {
      particles.sort((a, b) => a.d - b.d);
      for (const { x, y, d, r, color } of particles) {
        ctx.globalAlpha = Math.min(1, Math.max(0.26, 0.9 + d / 400));
        ctx.drawImage(sprites[color], x - r, y - r, 2 * r, 2 * r);
      }
      ctx.globalAlpha = 1;
      const fade = ctx.createLinearGradient(0, 354, 0, 460);
      fade.addColorStop(0, "#060c1b00");
      fade.addColorStop(1, "#060c1bf5");
      ctx.fillStyle = fade;
      ctx.fillRect(0, 354, 720, 106);
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillStyle = "#8ef3dc";
      ctx.font = "bold 21px system-ui, sans-serif";
      ctx.fillText(phase, 24, 422, 103);
      ctx.fillStyle = "white";
      ctx.font = "bold 26px system-ui, sans-serif";
      ctx.fillText(title, 136, 422, count ? 435 : 555);
      if (count) {
        ctx.fillStyle = "#ffda80";
        ctx.fillText(`鎖  ${count} 個`, 586, 422);
      }
    }
    return { dot, cluster, finish, noise };
  };
}

export function moleculeMovie(ctx) {
  const scene = particleView(ctx);
  return function render(model, step, f, time, yaw, pitch) {
    const { event, index, phase } = step;
    const t = event === "open" ? 1 : f * f * (3 - 2 * f);
    const angle = yaw + (phase === "核内" ? -0.26 + t * 0.95
      : phase === "核外輸送" ? 0.57 + 0.08 * sin(time) : 0.22 * sin(time * 0.32));
    const elevation = pitch + (phase === "核内" ? 0.49 - 0.75 * t : 0.09 * cos(time * 0.41));
    const { dot, cluster, finish, noise } = scene(time, angle, elevation);
    function dna(wound) {
      const limit = 5.2 - 1.1 * t;
      function axis(s) {
        if (!wound) return [s * 65, -20 + 24 * sin(s * 0.73), 23 * cos(s)];
        const u = Math.max(-limit, Math.min(limit, s));
        const tail = s - u;
        return [-130 * sin(u) + 103 * tail, -13 * u - 25 * tail, 130 * cos(u) + 32 * Math.abs(tail)];
      }
      // 二重らせんの軸の接線に直交する面で、2本の鎖を半回転ずらす。
      for (let i = 0; i <= 360; i++) {
        const s = (i - 180) * 0.04 - (wound ? 0 : (index + (event === "copy" ? f : 0)) * 0.28);
        const [x, y, z] = axis(s);
        const [a, b, c] = axis(s + 0.001);
        const dx = a - x, dy = b - y, dz = c - z;
        const h = Math.hypot(dx, dz), length = Math.hypot(dx, dy, dz);
        const theta = i * (wound ? 0.255 : 0.126) + 0.12 * sin(time);
        const open = wound ? 0 : Math.exp(-((x / 85) ** 2));
        const r = wound ? 19 : 32;
        const v = r * cos(theta), w = r * sin(theta) * (1 - open);
        const rx = (dz * w - dx * dy * v / length) / h;
        const ry = h * v / length * (1 - open) + open * 77;
        const rz = (-dx * w - dz * dy * v / length) / h;
        for (const sign of [-1, 1]) {
          dot(x + sign * rx, y + sign * ry, z + sign * rz, wound ? 5 : 7, sign > 0 ? "blue" : "ice");
          if (i % 3 === 0) {
            dot(x + sign * rx, y + sign * ry - 4, z + sign * rz + 4, 4, "coral");
            for (let j = 1; j <= 3; j++) {
              const k = sign * (1 - j * (1 - open) / 3.5);
              dot(x + rx * k, y + ry * k, z + rz * k, wound ? 3 : 4, sign > 0 ? "ice" : "pearl");
            }
          }
        }
      }
    }
    function transcribe() {
      dna(false);
      const amount = index + (event === "copy" ? f : 0);
      cluster(-18, -29, -60, 135, 125, 95, 640, "violet", "mauve", 12);
      cluster(76, -52, 19, 57, 72, 57, 200, "mauve", "violet", 10);
      for (let i = 0; i < amount * 16; i++) {
        const u = i / 96;
        dot(-10 - u * 311, 46 + 90 * sin(u * 2.8) + 14 * sin(i * 0.19 + time) + (event === "copied" ? t * 40 : 0),
          56 + 24 * cos(i * 0.16), i % 5 ? 7 : 10, "mint");
      }
    }
    function transport() {
      const travel = event === "export" ? t : 1;
      for (let i = 0; i < 8; i++) {
        const a = i * PI / 4;
        cluster(0, 109 * sin(a), 109 * cos(a), 53, 44, 44, 110, "violet", "mauve", 10);
      }
      for (let i = 0; i < 650; i++) {
        const a = i * 2.4, r = 150 + 230 * noise[i];
        if (r * cos(a) < 70) dot((i % 2 ? 31 : -31) + 6 * sin(a * 5), r * sin(a), r * cos(a), 11, "blue");
      }
      for (let i = 0; i < 95; i++) {
        const x = -350 + 444 * travel + i * 2.7;
        const radius = 8 + 0.15 * Math.abs(x);
        dot(x, radius * sin(i * 0.13 + time), radius * cos(i * 0.16), 8, "mint");
      }
    }
    function translation() {
      const { release, assembling, exit, p, px, x, y, approach, factor, points } =
        translationPose(step, f, model.chain.length);
      const rise = 216 * assembling;
      cluster(-42 - 90 * release, -17 - rise, -92, 196, 126, 126, 690, "violet", "mauve", 12);
      cluster(106 - 90 * release, 2 - rise, -50, 104, 88, 102, 350, "mauve", "violet", 10);
      cluster(-24, 137 + release * 40, -15, 188, 54, 91, 450, "violet", "ice", 10);
      for (let i = 0; i <= 180; i++) {
        const bx = px - 360 - 120 * p + (i - 15) * 4;
        dot(bx, 83 + 7 * sin(i * 0.42) + 0.00035 * bx * bx, 63 + 8 * cos(i * 0.42), 9, "mint");
      }
      function carrier(cx, cy, scale) {
        if (scale <= 0) return;
        for (let i = 0; i < 45; i++) {
          const elbow = Math.min(i / 30, (44 - i) / 14);
          for (const side of [-1, 1]) {
            dot(cx - 360 + 41 * elbow + side * 11 * cos(i * 0.34), cy - 222 - i * 2.45,
              66 + 25 * elbow + side * 12 * sin(i * 0.34), 8 * scale, "blue");
          }
        }
      }
      carrier(px, 285, 1 - release);
      if (event === "init") dot(px - 360, -68, 84, 24, "gold");
      if (event === "exit") carrier(180 - 83 * exit, 285 - 48 * exit, 1 - exit);
      if (factor) {
        if (approach > 0 && release < 1) cluster(x - 360, y - 267, 65, 29, 51, 22, 120, "coral", "pearl", 9 * approach * (1 - release));
      } else {
        carrier(x, y, approach);
        if (event !== "bond" && approach > 0) dot(x - 360, y - 353, 84, 24 * approach, "gold");
      }
      points.forEach(([cx, cy], i) => {
        const [nx, ny] = points[i + 1] ?? points[i];
        for (let j = 1; j <= 4 && i + 1 < points.length; j++) {
          dot(cx - 360 + (nx - cx) * j / 5, cy - 213 - 18 * release + (ny - cy) * j / 5, 76, 8, "pearl");
        }
        dot(cx - 360, cy - 213 - 18 * release, 84, 24, "gold");
      });
    }
    if (phase === "核内") {
      for (let i = 0; i < 8; i++) {
        const a = (i % 4) * PI / 2 + (i < 4 ? 0 : 0.66);
        cluster(49 * cos(a), i < 4 ? -28 : 28, 49 * sin(a), 59, 44, 58, 172, "mauve", "violet", 8);
      }
      dna(true);
    } else if (phase === "転写") transcribe();
    else if (phase === "核外輸送") transport();
    else translation();
    finish(phase, step.title, step.count);
  };
}
