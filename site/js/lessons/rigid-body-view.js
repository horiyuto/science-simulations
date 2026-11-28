// 空間座標をカメラ座標に回し、奥行き順に面を描く平行投影。WebGL は使わない。
export function drawBox(ctx, axes, lengths, yaw, pitch) {
  const { width, height } = ctx.canvas;
  const scale = height * 0.34 / (Math.max(...lengths) / 2);
  const project = ([x, y, z]) => {
    const side = x*Math.cos(yaw) - y*Math.sin(yaw);
    const depth = x*Math.sin(yaw) + y*Math.cos(yaw);
    return [side, -depth*Math.sin(pitch) - z*Math.cos(pitch), -depth*Math.cos(pitch) + z*Math.sin(pitch)];
  };
  const body = axes.map(project);
  const point = (a, origin = [width/2, height/2], unit = scale) =>
    [origin[0] + unit*a[0], origin[1] + unit*a[1]];
  const corners = Array.from({ length: 8 }, (_, mask) => [0, 1, 2].map(k =>
    body.reduce((v, e, n) => v + ((mask & (1 << n)) ? 1 : -1)*e[k]*lengths[n]/2, 0)));
  const faces = [
    [[0, 2, 6, 4], "#5681a7"], [[1, 3, 7, 5], "#f2ae54"],
    [[0, 1, 5, 4], "#95b8d5"], [[2, 3, 7, 6], "#a3d8d1"],
    [[0, 1, 3, 2], "#698eae"], [[4, 5, 7, 6], "#d2e8fa"],
  ].map(([indices, color]) => ({ indices, color, depth: indices.reduce((v, i) => v + corners[i][2], 0) }));
  ctx.clearRect(0, 0, width, height);
  ctx.lineWidth = 2;
  for (const { indices, color } of faces.sort((a, b) => a.depth - b.depth)) {
    ctx.beginPath();
    indices.forEach((i, n) => {
      const [x, y] = point(corners[i]);
      if (n === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = "#294965";
    ctx.stroke();
  }
  function triad(vectors, origin, size, labels) {
    ctx.font = "bold 18px system-ui";
    vectors.forEach((v, n) => {
      const [x, y] = point(v, origin, size);
      ctx.strokeStyle = ctx.fillStyle = "#182f47";
      ctx.beginPath();
      ctx.moveTo(...origin);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.fillText(labels[n], x + 3, y - 2);
    });
  }
  triad(body, [width/2, height/2], height*0.40, ["e₁", "e₂", "e₃"]);
  triad([[1,0,0], [0,1,0], [0,0,1]].map(project), [56, height-56], 36, ["X", "Y", "Z"]);
}
