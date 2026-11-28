// 原点を中心とする平行投影。物理座標は変更せず、履歴の範囲に合わせて縮尺を選ぶ。
export function orbitView(canvas, getTrail) {
  const ctx = canvas.getContext("2d");
  const defaultYaw = 0.3, defaultPitch = 0.75;
  let yaw = defaultYaw, pitch = defaultPitch, drag;
  function draw() {
    if (!ctx) return;
    const trail = getTrail();
    const w = canvas.width, h = canvas.height;
    const extent = Math.max(1.5, ...trail.flatMap(frame => frame.map(r => Math.hypot(...r))));
    const scale = 0.41 * h / extent;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    function project([x, y, z]) {
      const depth = x * sy + y * cy;
      return [w / 2 + scale * (x * cy - y * sy), h / 2 - scale * (depth * sp + z * cp), depth * cp - z * sp];
    }
    ctx.fillStyle = "#101d30";
    ctx.fillRect(0, 0, w, h);
    ctx.font = "18px system-ui";
    for (const [k, label] of ["x", "y", "z"].entries()) {
      const axis = [0, 0, 0];
      axis[k] = extent;
      const [x, y] = project(axis);
      ctx.strokeStyle = "#74899f";
      ctx.beginPath(); ctx.moveTo(w / 2, h / 2); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = "#dce8f3"; ctx.fillText(label, x + 3, y);
    }
    const colors = ["#6bcfff", "#ffba76", "#aadf95"];
    const points = trail.at(-1).map((r, i) => ({ p: project(r), i }));
    for (const { i } of points) {
      ctx.strokeStyle = colors[i];
      ctx.beginPath();
      for (const [t, frame] of trail.entries()) {
        const [x, y] = project(frame[i]);
        if (t === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (const { p: [x, y], i } of points.sort((a, b) => b.p[2] - a.p[2])) {
      ctx.fillStyle = colors[i];
      ctx.beginPath(); ctx.arc(x, y, 6, 0, 2 * Math.PI); ctx.fill();
      ctx.fillText(String(i + 1), x + 9, y - 5);
    }
  }
  function reset() { yaw = defaultYaw; pitch = defaultPitch; draw(); }
  function rotate(dx, dy) {
    yaw += dx;
    pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, pitch + dy));
    draw();
  }
  canvas.addEventListener("keydown", event => {
    const delta = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }[event.key];
    if (delta) { event.preventDefault(); rotate(...delta); }
    else if (event.key === "Home") { event.preventDefault(); reset(); }
  });
  canvas.addEventListener("pointerdown", e => {
    if (drag || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = e;
  });
  canvas.addEventListener("pointermove", e => {
    if (drag?.pointerId !== e.pointerId) return;
    rotate((e.clientX - drag.clientX) / 100, (drag.clientY - e.clientY) / 100);
    drag = e;
  });
  canvas.addEventListener("lostpointercapture", () => { drag = null; });
  return { draw, reset, available: Boolean(ctx) };
}
