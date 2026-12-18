// つないだ円を値の高さで持ち上げた曲面を、Canvas 2D の平行投影で描く。
import { domainColour } from "./colour.js";
import { groupByPosition, label, outlined, paletteFor, placeLabels } from "./plane.js";

export const SURFACE_QUAD_BUDGET = 800;

const LIGHT = (() => {
  const v = [-0.35, 0.6, -0.72];
  const size = Math.hypot(...v);
  return v.map((component) => component / size);
})();

// 円の数に応じた分割数。1 つの円は最大 7 × 28 個、円が多いときは粗くして
// 全体の四辺形を SURFACE_QUAD_BUDGET 個以内に抑える（スマートフォンでも回転を軽くするため）。
export function meshOptionsFor(diskCount) {
  if (!Number.isInteger(diskCount) || diskCount < 1) throw new RangeError("円の数は1以上の整数で指定してください。");
  const perDisk = SURFACE_QUAD_BUDGET / diskCount;
  const rings = Math.max(3, Math.min(7, Math.floor(Math.sqrt(perDisk / 4))));
  const sectors = Math.max(10, Math.min(28, Math.floor(perDisk / rings)));
  return { rings, sectors, radiusFraction: 0.97 };
}

// 曲面と中心の道を囲む範囲。
export function surfaceBounds(mesh) {
  const bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minH: Infinity, maxH: -Infinity };
  const include = ([x, y, h]) => {
    bounds.minX = Math.min(bounds.minX, x);
    bounds.maxX = Math.max(bounds.maxX, x);
    bounds.minY = Math.min(bounds.minY, y);
    bounds.maxY = Math.max(bounds.maxY, y);
    bounds.minH = Math.min(bounds.minH, h);
    bounds.maxH = Math.max(bounds.maxH, h);
  };
  for (const quad of mesh.quads) quad.corners.forEach(include);
  mesh.path.forEach(include);
  return bounds;
}

// 方位 yaw のまわりに回し、仰角 pitch から見下ろす。戻り値は [右, 上, 奥]（奥が大きいほど遠い）。
export function viewTransform({ yaw, pitch, center, verticalScale }) {
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);
  return ([x, y, h]) => {
    const X = x - center[0];
    const Y = y - center[1];
    const Z = (h - center[2]) * verticalScale;
    const depth = X * sinYaw + Y * cosYaw;
    return [X * cosYaw - Y * sinYaw, depth * sinPitch + Z * cosPitch, depth * cosPitch - Z * sinPitch];
  };
}

export function drawSurface(ctx, { width, height, mesh, yaw, pitch, verticalScale, monochrome = false, branchPoint = null }) {
  const palette = paletteFor(monochrome);
  const bounds = surfaceBounds(mesh);
  const center = [(bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2, (bounds.minH + bounds.maxH) / 2];
  const reach = Math.hypot(
    (bounds.maxX - bounds.minX) / 2,
    (bounds.maxY - bounds.minY) / 2,
    ((bounds.maxH - bounds.minH) / 2) * verticalScale,
  );
  const scale = (0.46 * Math.min(width, height)) / Math.max(reach, 0.5);
  const toView = viewTransform({ yaw, pitch, center, verticalScale });
  const toScreen = (v) => [width / 2 + scale * v[0], height / 2 - scale * v[1]];

  ctx.save();
  ctx.fillStyle = monochrome ? "#f6f8fa" : "#161b22";
  ctx.fillRect(0, 0, width, height);

  // 奥の四辺形から順に塗り、手前の面で奥を隠す（画家のアルゴリズム）。
  const items = mesh.quads.map((quad) => {
    const view = quad.corners.map(toView);
    return { quad, view, depth: (view[0][2] + view[1][2] + view[2][2] + view[3][2]) / 4 };
  });
  items.sort((a, b) => b.depth - a.depth);
  for (const { quad, view } of items) {
    const u = [view[2][0] - view[0][0], view[2][1] - view[0][1], view[2][2] - view[0][2]];
    const w = [view[3][0] - view[1][0], view[3][1] - view[1][1], view[3][2] - view[1][2]];
    const normal = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const size = Math.hypot(...normal);
    const light = size > 0 ? Math.abs(normal[0] * LIGHT[0] + normal[1] * LIGHT[1] + normal[2] * LIGHT[2]) / size : 1;
    const shade = 0.55 + 0.45 * light;
    const base = monochrome ? [232, 232, 232] : domainColour(quad.value.re, quad.value.im) ?? [255, 255, 255];
    const fill = `rgb(${Math.round(base[0] * shade)}, ${Math.round(base[1] * shade)}, ${Math.round(base[2] * shade)})`;
    const screen = view.map(toScreen);
    const cx = (screen[0][0] + screen[1][0] + screen[2][0] + screen[3][0]) / 4;
    const cy = (screen[0][1] + screen[1][1] + screen[2][1] + screen[3][1]) / 4;
    ctx.beginPath();
    screen.forEach(([x, y], i) => {
      // 隣の四辺形とのすき間（背景色の細い線）が見えないよう、重心から外へ 0.6 画素広げて塗る。
      const d = Math.hypot(x - cx, y - cy);
      const grow = d > 0 ? 0.6 / d : 0;
      const px = x + (x - cx) * grow;
      const py = y + (y - cy) * grow;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (monochrome) {
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = "rgba(0, 0, 0, 0.3)";
      ctx.stroke();
    }
    if (quad.rim) {
      // 円の縁を濃い線で描き、重なった「階」の境目を見分けやすくする。
      ctx.beginPath();
      ctx.moveTo(...screen[1]);
      ctx.lineTo(...screen[2]);
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = monochrome ? "rgba(0, 0, 0, 0.75)" : "rgba(13, 17, 23, 0.7)";
      ctx.stroke();
    }
  }

  if (branchPoint) {
    const [bx, by] = toScreen(toView([branchPoint.re, branchPoint.im, bounds.minH]));
    const [tx, ty] = toScreen(toView([branchPoint.re, branchPoint.im, bounds.maxH]));
    outlined(ctx, palette, 1.6, () => {
      ctx.moveTo(bx, by);
      ctx.lineTo(tx, ty);
    }, [7, 5]);
    label(ctx, palette, "分岐点 z = 0 の真上", tx + 6, ty - 8);
  }

  const path = mesh.path.map((point) => toScreen(toView(point)));
  if (path.length > 1) {
    outlined(ctx, palette, 1.6, () => {
      path.forEach(([x, y], index) => {
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
    });
  }
  const place = placeLabels(ctx);
  path.forEach(([x, y], index) => {
    ctx.beginPath();
    ctx.arc(x, y, index === path.length - 1 ? 4.5 : 3, 0, 2 * Math.PI);
    ctx.fillStyle = palette.line;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = palette.halo;
    ctx.stroke();
  });
  for (const { x, y, indices } of groupByPosition(path)) {
    const text = indices.map((index) => String(index + 1)).join("・");
    label(ctx, palette, text, x + 7, place(text, x + 7, y - 10));
  }

  // 向きの目印（Re・Im・高さの正の向き）
  const origin = [48, height - 40];
  const axisView = viewTransform({ yaw, pitch, center: [0, 0, 0], verticalScale: 1 });
  for (const [text, vector] of [["Re", [1, 0, 0]], ["Im", [0, 1, 0]], ["高さ", [0, 0, 1]]]) {
    const [right, up] = axisView(vector);
    const end = [origin[0] + 26 * right, origin[1] - 26 * up];
    outlined(ctx, palette, 1.6, () => {
      ctx.moveTo(...origin);
      ctx.lineTo(...end);
    });
    label(ctx, palette, text, end[0] + 4 * Math.sign(right || 1), end[1] - 6 * Math.sign(up || 1), "center");
  }
  ctx.restore();
}
