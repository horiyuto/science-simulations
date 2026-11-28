// z=20 を図の中心に置く。視点・縮尺は表示だけに使い、積分には戻さない。
export function drawOrbit(canvas, samples, yaw, pitch, radius) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = canvas;
  const scale = (height / 2 - 25) / radius;
  const rad = Math.PI / 180;
  const c = Math.cos(yaw * rad), s = Math.sin(yaw * rad);
  const cp = Math.cos(pitch * rad), sp = Math.sin(pitch * rad);
  function project([x, y, z]) {
    return [width / 2 + scale * (x * c - y * s),
      height / 2 - scale * ((z - 20) * cp + (x * s + y * c) * sp)];
  }
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = ctx.fillStyle = "#576574";
  ctx.font = "16px system-ui";
  ctx.lineWidth = 1;
  for (const [label, end] of [["x", [20, 0, 0]], ["y", [0, 20, 0]], ["z", [0, 0, 40]]]) {
    const tip = project(end);
    ctx.beginPath();
    ctx.moveTo(...project([0, 0, 0]));
    ctx.lineTo(...tip);
    ctx.stroke();
    ctx.fillText(label, tip[0] + 3, tip[1]);
  }
  for (const key of ["a", "b"]) {
    ctx.strokeStyle = ctx.fillStyle = key === "a" ? "#0969a8" : "#9c4217";
    ctx.lineWidth = 1.8;
    ctx.setLineDash(key === "a" ? [] : [5, 5]);
    ctx.beginPath();
    ctx.moveTo(...project(samples[0][key]));
    for (const sample of samples) ctx.lineTo(...project(sample[key]));
    ctx.stroke();
    ctx.setLineDash([]);
    const [u, v] = project(samples.at(-1)[key]);
    if (key === "a") {
      ctx.beginPath();
      ctx.arc(u, v, 4, 0, 2 * Math.PI);
      ctx.fill();
    } else {
      ctx.strokeRect(u - 5, v - 5, 10, 10);
    }
  }
}

export function drawDistance(canvas, samples, steps, dt, maxDistance) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = canvas;
  const left = 60, right = width - 18, bottom = height - 27;
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = ctx.fillStyle = "#576574";
  ctx.lineWidth = 1;
  ctx.font = "15px system-ui";
  ctx.beginPath();
  ctx.moveTo(left, 15);
  ctx.lineTo(left, bottom);
  ctx.lineTo(right, bottom);
  ctx.stroke();
  ctx.fillText(maxDistance.toPrecision(2), 3, 21);
  ctx.fillText("0", left - 12, bottom + 15);
  ctx.textAlign = "right";
  ctx.fillText(`t = ${(steps * dt).toFixed(3)}`, right, bottom + 20);
  ctx.textAlign = "left";
  ctx.strokeStyle = "#0969a8";
  ctx.lineWidth = 2;
  ctx.beginPath();
  samples.forEach(({ distance }, i) => {
    const x = left + (right - left) * i / steps;
    const y = bottom - (bottom - 15) * distance / maxDistance;
    if (!i) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}
