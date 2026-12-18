import { cohort, embryo, foldingChain, growingChain, population } from "../models/biology.js";
import { synthesis } from "../models/protein-synthesis.js";
import { moleculeMovie, particleView } from "./protein-movie.js";

const { sin, cos, PI } = Math;
const turn = 2 * PI;
const part = (t, start, end) => Math.max(0, Math.min(1, (t - start) / (end - start)));

export function biologyMovie(ctx) {
  const scene = particleView(ctx);
  const protein = moleculeMovie(ctx);
  const model = synthesis("normal");
  return (topic, t, yaw, pitch) => {
    const { id } = topic;
    if (id === "translation" || id === "transcription") {
      const phase = id === "translation" ? "翻訳" : "転写";
      const start = model.steps.findIndex(step => step.phase === phase);
      const end = id === "translation" ? model.steps.length - 1 : model.steps.findLastIndex(step => step.phase === phase);
      const time = start + t * (end - start);
      protein(model, model.steps[Math.floor(time)], time % 1, time, yaw, pitch);
      return;
    }
    const orbit = id === "fold" ? 1.2 * part(t, 0.86, 1) : 0;
    const { dot, cluster, finish } = scene(t * 10, yaw + 0.13 * sin(turn * t) + orbit, pitch + 0.08);
    function strand(a, b, color, r = 5, steps = 24) {
      for (let j = 0; j <= steps; j++) {
        const u = j / steps;
        dot(...a.map((v, k) => v + u * (b[k] - v)), r, color);
      }
    }
    function ring(x, y, z, rx, ry, color, size = 6) {
      const n = rx < 25 ? 20 : 100;
      for (let i = 0; i < n; i++) {
        const a = turn * i / n;
        dot(x + rx * cos(a), y + ry * sin(a), z + 8 * sin(3 * a), size, color);
      }
    }
    function cell(x, y, z, r, color) {
      ring(x, y, z, r, r * 0.94, color, r * 0.065);
      cluster(x, y, z - r * 0.26, r * 0.47, r * 0.44, r * 0.39, 100, "violet", "mauve", r * 0.108);
      for (let i = 0; i < 72; i++) {
        const a = turn * i / 72;
        dot(x + r * cos(a) * 0.72, y + r * sin(a) * 0.68, z + r * 0.2 * sin(a * 5 + t * 4), r * 0.044, color);
      }
    }
    function membrane(gap) {
      for (let i = -18; i <= 18; i++) {
        const x = 18 * i;
        if (Math.abs(x) < gap || (id === "respiration" && Math.abs(x + 180) < 44)) continue;
        for (const sign of [-1, 1]) {
          const y = 8 * sin(i / 4 + t * 4);
          dot(x, y + sign * 39, 0, 11, "ice");
          for (const dx of [-4, 4]) strand([x + dx, y + 30 * sign, 0], [x + dx + 3, y + 5 * sign, 0], "blue", 4, 5);
        }
      }
    }
    function plant(x, base, z, h, color) {
      const lean = id === "plant" ? 124 * t : 0;
      for (let i = 0; i <= 24; i++) {
        const u = i / 24;
        const cx = x + lean * u * u, y = base - h * u;
        dot(cx, y, z, 4 + h / 52, id === "plant" ? "pine" : "wood");
        if (i > 8 && i % 4 === 0) {
          const side = i % 8 ? 1 : -1;
          for (let j = 0; j < 12; j++) {
            const v = j / 12;
            dot(cx + side * v * h * 0.24, y - h * 0.1 * sin(2 * v), z + j, 2 + h * 0.044 * sin(PI * v), color);
          }
        }
      }
    }
    function tree(x, z, h) {
      const base = 100 + z * 0.2;
      strand([x, base, z], [x, base - h, z], "wood", 3 + h / 52);
      cluster(x, base - h, z, h * 0.34, h * 0.4, h * 0.31, 92, "pine", "leaf", 2 + h * 0.074);
    }
    function fish(x, y, z, a, color) {
      for (let i = -5; i <= 5; i++) {
        dot(x + i * 4 * cos(a), y + i * 4 * sin(a), z, 4 + 6 * cos(i * 0.3), color);
      }
      for (const sign of [-1, 1]) {
        strand([x - 17 * cos(a), y - 17 * sin(a), z],
          [x - 28 * cos(a) + sign * 9 * sin(a), y - 28 * sin(a) - sign * 9 * cos(a), z], color, 4, 6);
      }
      dot(x + 12 * cos(a), y + 12 * sin(a), z + 7, 3, "pearl");
    }

    switch (id) {
      case "cells":
        cell(-165, -5, 0, 143, "blue");
        ring(155, 0, 0, 131, 76, "mint");
        for (let i = 0; i < 160; i++) {
          dot(155 + 87 * sin(i / 25), 34 * cos(i / 7 + t * 3), 26 * cos(i / 14), 5, "violet");
          dot(284 + i / 2, 22 * sin(i / 20 + 9 * t), 0, 3, "mint");
        }
        break;
      case "atp": {
        const work = part(t, 0.35, 0.9);
        cluster(-210, 0, 0, 74, 44, 40, 150, "blue", "ice", 10);
        for (let i = 0; i < 3; i++) dot(-124 + i * 51, i === 2 ? -126 * work : 0, 0, 26, "gold");
        cluster(118, 42, -15, 103, 68, 75, 280, "violet", "mauve", 12);
        cluster(85 + 101 * work, -47, 15, 70, 63, 69, 200, "mauve", "violet", 10);
        break;
      }
      case "replication":
      case "mutation":
      case "switch":
        for (let i = 0; i <= 128; i++) {
          const x = 5 * i - 320;
          const split = id === "replication" ? part(t * 1.2 - i / 128, 0, 0.2) : 1;
          const a = i * 0.19;
          for (const side of [-1, 1]) {
            const y = id === "switch" ? 20 : side * 85 * split;
            const changed = id === "mutation" && side === 1 && i === 64;
            const dy = 32 * cos(a), z = 32 * sin(a);
            dot(x, y + side * dy, side * z, 7, side < 0 ? "blue" : "mint");
            if (id === "mutation") dot(x, y - side * dy, -side * z, 7, side < 0 ? "mint" : "blue");
            if (id === "replication" && split > 0) dot(x, y - side * dy, -side * z, 7 * split, "gold");
            if (i % 4 === 0 && (side === 1 || split === 1)) {
              strand([x, y + dy, z], [x, y - dy, -z], changed ? "red" : "ice", changed ? 4 + t * 9 : 4, 9);
            }
          }
        }
        if (id === "switch") {
          cluster(-105, -152 + 113 * part(t, 0, 0.43), 21, 56, 44, 55, 140, "gold", "pearl", 9);
          cluster(57, 0, -17, 76, 79, 63, 260, "violet", "mauve", 10);
          for (let i = 0; i < 60 * part(t, 0.4, 1); i++) dot(49 + 3 * i, 31 + 1.7 * i + 17 * sin(i / 7), 51, 7, "mint");
        }
        break;
      case "nerve":
        cell(-226, 0, 0, 72, "violet");
        for (let i = 0; i < 105; i++) {
          const x = -159 + i * 4, y = 36 * sin(i / 16);
          dot(x, y, 0, 10, Math.abs(i - t * 104) < 7 ? "gold" : "blue");
          if (i % 16 < 11) ring(x, y, 0, 4, 20, "ice", 2);
        }
        for (let j = -2; j <= 2; j++) strand([257, 8, 0], [324, 62 * j, 17 * j], "blue", 6);
        break;
      case "glucose":
      case "membrane":
      case "respiration": {
        const pump = id === "respiration", sugar = id === "glucose";
        const offset = sugar ? 101 * (1 - part(t, 0, 0.4)) : 0;
        membrane(48 * (1 - offset / 101));
        if (pump) {
          for (const s of [-1, 1]) cluster(-180 + 33 * s, 0, 0, 29, 62, 35, 100, "blue", "ice", 9);
        }
        for (const s of [-1, 1]) cluster(s * 39, offset, 0, 29, 67, 45, 145, "violet", "mauve", 9);
        if (sugar) cluster(-181, -147 + 78 * part(t, 0, 0.3), 0, 33, 26, 24, 65, "mint", "blue", 7);
        for (let i = 0; i < 10; i++) {
          const u = part(t, (pump || sugar ? 0.4 : 0) + i * 0.035, 0.68 + i * 0.035);
          const rise = part(t, i * 0.016, 0.24 + i * 0.016);
          const y = pump ? 1 - 2 * rise + 2 * u : 2 * u - 1;
          const spread = (i - 4.5) * 33 * Math.max(0, Math.abs(y) - 0.68) / 0.32;
          const x = pump ? -180 + 180 * part(t, 0.37, 0.41 + i * 0.03) : 0;
          dot(x + spread, y * (118 + 19 * sin(i * 5)), 14 * sin(i), 10, "gold");
        }
        if (pump) {
          cluster(0, 80, 0, 66, 31, 45, 160, "leaf", "mint", 9);
          for (let j = 0; j < 3; j++) dot(125 + 25 * j, 122, 0, 13 * part(t, 0.6, 1), "pearl");
        }
        break;
      }
      case "defense":
      case "symbiosis": {
        const digest = id === "defense" ? part(t, 0.7, 1) : 0;
        const reach = part(t, 0, 0.7);
        cell(-90 + 88 * reach, 0, 0, 155, "blue");
        const x = 202 - 116 * reach;
        ring(x, 0, 32, 51 * reach, 50 * reach, "mint", 5 * reach);
        cluster(x, 0, 32, 45, 29, 23, 100, "coral", "pearl", 8 * (1 - digest));
        if (id === "symbiosis") {
          for (let i = 0; i <= 72; i++) {
            const a = turn * i / 72;
            dot(x + 29 * cos(a), 13 * sin(a), 60, 3, "ice");
          }
        }
        break;
      }
      case "succession":
      case "recovery":
      case "habitat":
        for (let i = 0; i < 20; i++) {
          const x = -270 + (i % 10) * 60, z = i < 10 ? -69 : 65;
          const center = Math.abs(x) < 75;
          if (center && id === "habitat") continue;
          let growth = 1;
          if (id === "succession") growth = 0.06 + 0.94 * part(t, 0.025 * (i % 10), 1);
          if (id === "recovery" && center) growth = t < 0.36 ? 1 - 0.95 * part(t, 0.1, 0.36) : 0.05 + (t - 0.36);
          if (id === "succession" && t < 0.8) {
            plant(x + 22, 100 + z * 0.2, z, 48 * part(t, 0, 0.22) * part(t, 0.8, 0.35), "leaf");
          }
          tree(x, z, (134 + 49 * sin(i * 7) - z * 0.4) * growth);
        }
        if (id === "habitat") {
          for (const x of [-45, 45]) strand([x, 133, 160], [x, 65, -160], "ice", 5, 48);
          strand([-109, 66, 0], [-109 + 218 * part(t, 0, 0.5), 66, 0], "leaf", 15);
          dot(-107 + 214 * part(t, 0.5, 1), 39, 0, 14, "gold");
        }
        break;
      case "web":
        for (const x of [-180, 0, 180]) {
          plant(x, 140, 0, 56, "leaf");
          for (const s of [-1, 1]) {
            if (x * s < 0) continue;
            strand([x, 83, 0], [s * 103, 0, 0], "blue", 3);
            const u = Math.min(1, 2 * t);
            dot(x * (1 - u) + s * 103 * u, 83 * (1 - u), 14, 8, "gold");
          }
        }
        for (const s of [-1, 1]) {
          fish(s * 103, 0, 0, 0, "mint");
          strand([s * 103, 0, 0], [0, -121, 0], "blue", 3);
          if (t > 0.5) dot(s * 103 * (2 - 2 * t), -121 * (2 * t - 1), 14, 8, "gold");
        }
        fish(0, -121, 0, 0, "coral");
        break;
      case "crossing":
        for (let i = 0; i < 96; i++) {
          const x = i * 6 - 285;
          for (const side of [-1, 1]) {
            const exchange = part(t, 0, 0.5) * part(i, 39, 56);
            const separate = part(t, 0.5, 1);
            const color = side > 0 ? "coral" : "blue";
            dot(x, side * 95, 0, 13, color);
            const swapped = t >= 0.5 && i >= 48;
            const arm = swapped ? -side : side;
            const y = arm * 40 * (1 - 2 * exchange) * (1 - separate) + side * 40 * separate;
            dot(x, y, arm * 18 * sin(exchange * PI) * (1 - separate), 13, arm > 0 ? "coral" : "blue");
          }
        }
        break;
      case "population":
      case "selection": {
        const n = id === "selection" ? 32 : population(t);
        const { round } = cohort(t);
        for (let i = 0; i < n; i++) {
          const x = ((i * 5) % 8 - 3.5) * 72, y = (Math.floor(i / 8) - (id === "selection" ? 1.5 : 2.5)) * 54;
          const spike = id === "selection" && i >= round;
          dot(x, y, 0, 20, spike ? "coral" : "mint");
          if (spike) for (let j = 0; j < 6; j++) dot(x + 20 * cos(j * PI / 3), y + 20 * sin(j * PI / 3), 0, 6, "coral");
        }
        break;
      }
      case "tree":
      case "human": {
        const human = id === "human";
        const branches = [
          [[0, 136, 0], [0, 65, 0]], [[0, 65, 0], [-217, -150, 0]],
          [[0, 65, 0], [119, -49, 0]], [[119, -49, 0], [35, human ? -109 : -150, 0]],
          [[119, -49, 0], [236, -150, 0]],
        ];
        for (const [a, b] of branches) {
          const u = part(136 - 286 * t, a[1], b[1]);
          if (u > 0) strand(a, a.map((v, k) => v + (b[k] - v) * u), "mint", 6, 48);
          if (u === 1) dot(...b, 15, b[1] === -109 ? "coral" : "gold");
        }
        break;
      }
      case "fold": {
        const { count, folding } = growingChain(t);
        const scale = 0.8 + 2.5 * folding ** 4;
        const points = foldingChain(folding).slice(0, count);
        const anchor = (240 - points.at(-1)[0] * scale) * (1 - folding);
        if (folding < 0.4) {
          const offset = 240 + 425 * part(folding, 0, 0.4);
          cluster(offset, 6, -54, 112, 86, 75, 340, "violet", "mauve", 10);
          cluster(offset, 111, -40, 93, 33, 48, 180, "violet", "ice", 9);
          strand([offset - 166, 71, 7], [offset + 175, 71, 7], "mint", 7, 60);
          strand([offset, 58, 12], [offset, 3, 12], "blue", 10);
        }
        points.forEach(([x, y, z], i) => {
          const cx = anchor + x * scale;
          dot(cx, y * scale, z * scale + 22, 7 * scale, i % 5 ? "gold" : "coral");
          dot(cx, (y + 8 * cos(i)) * scale, (z + 8 * sin(i)) * scale + 22, 4 * scale, "pearl");
        });
        break;
      }
      case "light":
        membrane(100);
        for (let i = 0; i < 12; i++) {
          const a = i * turn / 12;
          cluster(88 * cos(a), 53 * sin(a), 0, 24, 30, 21, 42, "leaf", "pine", 8);
        }
        cluster(0, 122, 0, 34, 22, 16, 64, "violet", "mauve", 8);
        if (t <= 0.54) dot(-221 * (1 - t / 0.54), -168 * (1 - t / 0.54), 32, 18, "gold");
        dot(0, 123 * part(t, 0.54, 1), 30, 13, "ice");
        break;
      case "development":
      case "reporter": {
        const { cells, radius } = embryo(id === "reporter" ? 1 : t);
        for (let i = 0; i < cells; i++) {
          const x = cells < 2 ? 0 : i % 2 ? radius : -radius;
          const y = cells < 4 ? 0 : i & 2 ? radius : -radius;
          const z = cells < 8 ? 0 : i & 4 ? radius : -radius;
          const active = i % 2 === 0 && (id === "reporter" || t > 0.8);
          cell(x, y, z, radius, active ? "mint" : "ice");
          if (active) dot(x, y, z + radius * 0.55, radius * (id === "reporter" ? t : 0.5), "mint");
        }
        break;
      }
      case "synapse":
        for (const side of [-1, 1]) {
          ring(0, side * 157, 0, 224, 98, "blue");
          for (let i = -3; i <= 3; i++) {
            const x = i * 41;
            if (side < 0) ring(x, -102 + 28 * part(t, 0, 0.28), 0, 18, 18, "ice", 3);
            else cluster(x, 63 + 4 * i * i, 0, 16, 23, 12, 32, "violet", "mauve", 6);
            const u = part(t, 0.26 + 0.05 * sin(i), 0.86);
            dot(x + side * (6 + 8 * sin(7 * u)), -110 + u * (159 + 4 * i * i), 16, 6, "gold");
          }
        }
        break;
      case "school":
        for (let i = 0; i < 24; i++) {
          const u = part(t, 0.08 * (5 - i % 6), 0.58 + 0.08 * (5 - i % 6));
          fish(-261 + (i % 6) * 78 + 97 * t, -58 + Math.floor(i / 6) * 54 - 94 * u, 30 * sin(i), -1.2 * u, "ice");
        }
        break;
      case "plant":
      case "competition":
        plant(-75, 132, 0, 156 + 85 * t, "leaf");
        if (id === "competition") plant(-8, 132, 24, 135, "pine");
        for (let i = 0; i < 4; i++) {
          const x = id === "plant" ? 289 : -146 + i * 47;
          strand([x, -187 + (id === "plant" ? i * 39 : 0), 0], [id === "plant" ? 85 : x, -90 + i * 19, 0], "gold", 4);
        }
        break;
      case "carbon": {
        const route = [[0, -138, 0], [-170, 23, 0], [170, 23, 0], [0, -138, 0]];
        for (const dx of [-32, 32]) dot(dx, -138, 0, 16, "coral");
        dot(0, -138, 0, 16, "ice");
        plant(-170, 136, 0, 129, "leaf");
        fish(170, 23, 0, 0, "mint");
        for (let i = 0; i < 3; i++) strand(route[i], route[i + 1], "blue", 3, 60);
        const k = Math.min(2, Math.floor(3 * t));
        const [x, y] = route[k].map((v, i) => v + (route[k + 1][i] - v) * (3 * t - k));
        dot(x, y, 32, 17, "gold");
        break;
      }
      default: throw new Error(`未登録の観察例：${id}`);
    }
    finish("立体観察", topic.title);
  };
}
