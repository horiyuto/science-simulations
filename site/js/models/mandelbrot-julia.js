export const MAX_ITERATIONS = 500;
export const MAX_PIXELS = 160_000;
export const MAX_DIMENSION = 800;

function finite(value, name) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new TypeError(`${name} は有限の数値で指定してください。`);
  }
}

function positiveInteger(value, name, maximum) {
  if (!Number.isInteger(value) || value < 1 || value > maximum) {
    throw new RangeError(`${name} は1以上${maximum}以下の整数で指定してください。`);
  }
}

function validateParameters({ kind, real, imag, cReal, cImag, maxIterations }) {
  if (kind !== "mandelbrot" && kind !== "julia") {
    throw new TypeError("kind は mandelbrot または julia で指定してください。");
  }
  finite(real, "real");
  finite(imag, "imag");
  finite(cReal, "cReal");
  finite(cImag, "cImag");
  positiveInteger(maxIterations, "maxIterations", MAX_ITERATIONS);
}

function escapedAt(real, imag, kind, cReal, cImag, maxIterations) {
  if (kind === "julia" && real * real + imag * imag > 4) return { escaped: true, iterations: 0 };
  let zReal = kind === "mandelbrot" ? 0 : real;
  let zImag = kind === "mandelbrot" ? 0 : imag;
  const parameterReal = kind === "mandelbrot" ? real : cReal;
  const parameterImag = kind === "mandelbrot" ? imag : cImag;

  for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
    const nextReal = zReal * zReal - zImag * zImag + parameterReal;
    zImag = 2 * zReal * zImag + parameterImag;
    zReal = nextReal;
    if (zReal * zReal + zImag * zImag > 4) return { escaped: true, iterations: iteration };
  }
  return { escaped: false, iterations: maxIterations };
}

export function escapeIterations(parameters) {
  validateParameters(parameters);
  return escapedAt(
    parameters.real,
    parameters.imag,
    parameters.kind,
    parameters.cReal,
    parameters.cImag,
    parameters.maxIterations,
  );
}

export function computeEscapeRows(parameters) {
  const {
    kind, width, height, centerReal, centerImag, span,
    cReal, cImag, maxIterations, startRow = 0, endRow = height,
  } = parameters;
  if (kind !== "mandelbrot" && kind !== "julia") {
    throw new TypeError("kind は mandelbrot または julia で指定してください。");
  }
  positiveInteger(width, "width", MAX_DIMENSION);
  positiveInteger(height, "height", MAX_DIMENSION);
  if (width * height > MAX_PIXELS) throw new RangeError(`描画ピクセル数は${MAX_PIXELS}以下にしてください。`);
  finite(centerReal, "centerReal");
  finite(centerImag, "centerImag");
  finite(span, "span");
  if (span <= 0) throw new RangeError("span は0より大きい有限値で指定してください。");
  finite(cReal, "cReal");
  finite(cImag, "cImag");
  positiveInteger(maxIterations, "maxIterations", MAX_ITERATIONS);
  if (!Number.isInteger(startRow) || !Number.isInteger(endRow) || startRow < 0 || endRow > height || startRow >= endRow) {
    throw new RangeError("startRow と endRow は空でない有効な行範囲で指定してください。");
  }

  const values = new Uint16Array(width * (endRow - startRow));
  const horizontalSpan = span * width / height;
  if (!Number.isFinite(horizontalSpan)) throw new RangeError("指定した表示範囲は計算できません。");
  for (let y = startRow; y < endRow; y += 1) {
    const verticalPosition = height === 1 ? 0.5 : y / (height - 1);
    const imag = centerImag + (0.5 - verticalPosition) * span;
    for (let x = 0; x < width; x += 1) {
      const horizontalPosition = width === 1 ? 0.5 : x / (width - 1);
      const real = centerReal + (horizontalPosition - 0.5) * horizontalSpan;
      if (!Number.isFinite(real) || !Number.isFinite(imag)) throw new RangeError("指定した表示座標は計算できません。");
      const result = escapedAt(real, imag, kind, cReal, cImag, maxIterations);
      values[(y - startRow) * width + x] = result.escaped ? result.iterations : maxIterations + 1;
    }
  }
  return values;
}
