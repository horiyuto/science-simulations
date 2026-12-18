import { el } from "./ui.js";

const namespace = "http://www.w3.org/1998/Math/MathML";

function node(tag, ...children) {
  const element = document.createElementNS(namespace, tag);
  element.append(...children);
  return element;
}

// 変数は1文字ずつ、関数名と数値はひとまとまり。分数・添字などの範囲は呼び出し側で指定する。
function row(parts) {
  const items = [];
  for (const part of [parts].flat(Infinity)) {
    if (typeof part !== "string") {
      items.push(part);
      continue;
    }
    for (const [token] of part.matchAll(/sin|cos|exp|min|max|\d+(?:\.\d+)?|\S/gu)) {
      const tag = /^\d/.test(token) ? "mn" : /^\p{L}/u.test(token) ? "mi" : "mo";
      items.push(node(tag, token));
    }
  }
  return items.length === 1 ? items[0] : node("mrow", ...items);
}

function expression(tag, args, fallback) {
  if (!globalThis.MathMLElement) return fallback(...args.map(arg => [arg].flat(Infinity).join("")));
  return node(tag, ...args.map(row));
}

export const frac = (a, b) => expression("mfrac", [a, b], (x, y) => `(${x})/(${y})`);
export const root = (...x) => expression("msqrt", [x], a => `√(${a})`);
export const sub = (x, i) => expression("msub", [x, i], (a, b) => `${a}_(${b})`);
export const pow = (x, n) => expression("msup", [x, n], (a, b) => `${a}^(${b})`);
export const indexedPower = (x, i, n) => expression("msubsup", [x, i, n], (a, b, c) => `${a}_(${b})^(${c})`);
export const sum = i => expression("munder", ["∑", i], (_, index) => `∑_(${index}) `);

export function math(...parts) {
  return expression("math", [parts], text => el("span", { className: "math-text", text }));
}

export function equation(...parts) {
  const formula = math(...parts);
  if (globalThis.MathMLElement) formula.setAttribute("display", "block");
  return el("div", { className: "equation" }, [el("div", { className: "formula" }, [formula])]);
}

export const prose = (...parts) => el("p", {}, parts);
