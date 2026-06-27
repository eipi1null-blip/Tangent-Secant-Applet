const canvas = document.getElementById("graph");
const ctx = canvas.getContext("2d");
const adjustCurve = document.getElementById("adjustCurve");
const movePoint = document.getElementById("movePoint");
const adjustSecant = document.getElementById("adjustSecant");
const tangentSlopeReadout = document.getElementById("tangentSlope");
const secantSlopeReadout = document.getElementById("secantSlope");

const view = { xmin: -1, xmax: 5, ymin: -0.5, ymax: 2.5 };
const defaultControlPoints = [
  { x: -0.55, y: 2.7 },
  { x: 0.55, y: 0.45 },
  { x: 1.95, y: 0.95 },
  { x: 3.35, y: 1.78 },
  { x: 4.75, y: -0.45 }
];

let controlPoints = defaultControlPoints.map((point) => ({ ...point }));
let coefficients = fitPolynomial(controlPoints);
let tangentX = 0.55;
let secantX = 1.55;
let activeDrag = null;

const hitRadii = {
  curve: 42,
  tangent: 54,
  secant: 50
};

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(rect.width * ratio));
  canvas.height = Math.max(1, Math.round(rect.height * ratio));
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  draw();
}

function width() {
  return canvas.getBoundingClientRect().width;
}

function height() {
  return canvas.getBoundingClientRect().height;
}

function xToPixel(x) {
  return ((x - view.xmin) / (view.xmax - view.xmin)) * width();
}

function yToPixel(y) {
  return ((view.ymax - y) / (view.ymax - view.ymin)) * height();
}

function pixelToX(px) {
  return view.xmin + (px / width()) * (view.xmax - view.xmin);
}

function pixelToY(py) {
  return view.ymax - (py / height()) * (view.ymax - view.ymin);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function solveLinearSystem(matrix, vector) {
  const n = vector.length;
  const augmented = matrix.map((row, i) => [...row, vector[i]]);

  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < n; row += 1) {
      if (Math.abs(augmented[row][col]) > Math.abs(augmented[pivot][col])) {
        pivot = row;
      }
    }
    [augmented[col], augmented[pivot]] = [augmented[pivot], augmented[col]];

    const pivotValue = Math.abs(augmented[col][col]) < 1e-10 ? 1e-10 : augmented[col][col];
    for (let k = col; k <= n; k += 1) augmented[col][k] /= pivotValue;

    for (let row = 0; row < n; row += 1) {
      if (row === col) continue;
      const factor = augmented[row][col];
      for (let k = col; k <= n; k += 1) augmented[row][k] -= factor * augmented[col][k];
    }
  }

  return augmented.map((row) => row[n]);
}

function fitPolynomial(points) {
  const degree = Math.min(4, points.length - 1);
  const size = degree + 1;
  const matrix = Array.from({ length: size }, () => Array(size).fill(0));
  const vector = Array(size).fill(0);

  for (const point of points) {
    const powers = Array.from({ length: size * 2 }, (_, power) => point.x ** power);
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        matrix[row][col] += powers[row + col];
      }
      vector[row] += point.y * powers[row];
    }
  }

  return solveLinearSystem(matrix, vector);
}

function f(x) {
  return coefficients.reduce((sum, coef, power) => sum + coef * x ** power, 0);
}

function derivative(x) {
  return coefficients.reduce((sum, coef, power) => {
    return power === 0 ? sum : sum + power * coef * x ** (power - 1);
  }, 0);
}

function formatNumber(value) {
  const rounded = Number(value.toFixed(5));
  return String(rounded).replace("-", "−");
}

function drawAxes() {
  const zeroX = xToPixel(0);
  const zeroY = yToPixel(0);

  ctx.strokeStyle = "#303238";
  ctx.fillStyle = "#303238";
  ctx.lineWidth = 4;

  ctx.beginPath();
  ctx.moveTo(0, zeroY);
  ctx.lineTo(width() - 8, zeroY);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(width() - 38, zeroY - 10);
  ctx.lineTo(width() - 8, zeroY);
  ctx.lineTo(width() - 38, zeroY + 10);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(zeroX, height());
  ctx.lineTo(zeroX, 8);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(zeroX - 10, 42);
  ctx.lineTo(zeroX, 8);
  ctx.lineTo(zeroX + 10, 42);
  ctx.closePath();
  ctx.fill();

  ctx.font = "700 34px Georgia, serif";
  ctx.fillText("x", width() - 46, zeroY - 12);
  ctx.fillText("y", zeroX + 16, 54);

  ctx.font = "700 24px Georgia, serif";
  ctx.fillText("0", zeroX - 30, zeroY + 32);

  for (let x = 1; x <= 4; x += 1) {
    const px = xToPixel(x);
    ctx.beginPath();
    ctx.moveTo(px, zeroY - 7);
    ctx.lineTo(px, zeroY + 7);
    ctx.stroke();
    ctx.fillText(String(x), px - 8, zeroY + 32);
  }

  for (let y = 1; y <= 2; y += 1) {
    const py = yToPixel(y);
    ctx.beginPath();
    ctx.moveTo(zeroX - 7, py);
    ctx.lineTo(zeroX + 7, py);
    ctx.stroke();
    ctx.fillText(String(y), zeroX - 30, py + 8);
  }
}

function drawCurve() {
  ctx.strokeStyle = "#5f78b9";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();

  for (let px = 0; px <= width(); px += 2) {
    const x = pixelToX(px);
    const py = yToPixel(f(x));
    if (px === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }

  ctx.stroke();
}

function drawInfiniteLine(point, slope, color, widthPx = 4) {
  const x1 = view.xmin;
  const x2 = view.xmax;
  const y1 = point.y + slope * (x1 - point.x);
  const y2 = point.y + slope * (x2 - point.x);

  ctx.strokeStyle = color;
  ctx.lineWidth = widthPx;
  ctx.beginPath();
  ctx.moveTo(xToPixel(x1), yToPixel(y1));
  ctx.lineTo(xToPixel(x2), yToPixel(y2));
  ctx.stroke();
}

function drawTriangle(p, q) {
  const corner = { x: q.x, y: p.y };
  ctx.fillStyle = "rgba(199, 61, 112, 0.12)";
  ctx.strokeStyle = "#d15883";
  ctx.lineWidth = 3;

  ctx.beginPath();
  ctx.moveTo(xToPixel(p.x), yToPixel(p.y));
  ctx.lineTo(xToPixel(corner.x), yToPixel(corner.y));
  ctx.lineTo(xToPixel(q.x), yToPixel(q.y));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawPoint(point, radius = 13) {
  const px = xToPixel(point.x);
  const py = yToPixel(point.y);
  ctx.beginPath();
  ctx.arc(px, py, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#f2344b";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#111111";
  ctx.stroke();
}

function drawActiveHalo(point) {
  ctx.beginPath();
  ctx.arc(xToPixel(point.x), yToPixel(point.y), 31, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(242, 52, 75, 0.22)";
  ctx.fill();
  ctx.strokeStyle = "rgba(242, 52, 75, 0.55)";
  ctx.lineWidth = 3;
  ctx.stroke();
}

function drawControlPoints() {
  if (!adjustCurve.checked) return;
  for (const point of controlPoints) {
    drawPoint(point, 9);
  }
}

function drawGeometry() {
  const p = { x: tangentX, y: f(tangentX) };
  const tangentSlope = derivative(tangentX);
  drawInfiniteLine(p, tangentSlope, "rgba(48, 50, 56, 0.55)", 3);

  if (adjustSecant.checked) {
    const q = { x: secantX, y: f(secantX) };
    const secantSlope = Math.abs(q.x - p.x) < 1e-8
      ? tangentSlope
      : (q.y - p.y) / (q.x - p.x);
    drawTriangle(p, q);
    drawInfiniteLine(p, secantSlope, "#c73d70", 4);
    drawPoint(q, 11);
    secantSlopeReadout.textContent = formatNumber(secantSlope);
  } else {
    secantSlopeReadout.textContent = "—";
  }

  drawActiveHalo(p);
  drawPoint(p, 13);
  tangentSlopeReadout.textContent = formatNumber(tangentSlope);
}

function draw() {
  ctx.clearRect(0, 0, width(), height());
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width(), height());
  drawAxes();
  drawCurve();
  drawGeometry();
  drawControlPoints();
}

function pointerPosition(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    px: event.clientX - rect.left,
    py: event.clientY - rect.top
  };
}

function distanceToPoint(px, py, point) {
  return Math.hypot(px - xToPixel(point.x), py - yToPixel(point.y));
}

function hitTest(px, py) {
  if (adjustCurve.checked) {
    for (let i = controlPoints.length - 1; i >= 0; i -= 1) {
      if (distanceToPoint(px, py, controlPoints[i]) <= hitRadii.curve) {
        return { type: "curve", index: i };
      }
    }
  }

  if (movePoint.checked && distanceToPoint(px, py, { x: tangentX, y: f(tangentX) }) <= hitRadii.tangent) {
    return { type: "tangent" };
  }

  if (adjustSecant.checked && distanceToPoint(px, py, { x: secantX, y: f(secantX) }) <= hitRadii.secant) {
    return { type: "secant" };
  }

  const nearCurveX = clamp(pixelToX(px), view.xmin + 0.05, view.xmax - 0.05);
  const nearCurveDistance = Math.abs(yToPixel(f(nearCurveX)) - py);
  if (nearCurveDistance <= 46) {
    if (adjustSecant.checked) return { type: "secant" };
    if (movePoint.checked) return { type: "tangent" };
  }

  return null;
}

canvas.addEventListener("pointerdown", (event) => {
  const { px, py } = pointerPosition(event);
  activeDrag = hitTest(px, py);
  if (activeDrag) {
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("dragging");
  }
});

canvas.addEventListener("pointermove", (event) => {
  if (!activeDrag) return;
  const { px, py } = pointerPosition(event);

  if (activeDrag.type === "curve") {
    controlPoints[activeDrag.index] = {
      x: clamp(pixelToX(px), view.xmin, view.xmax),
      y: clamp(pixelToY(py), view.ymin, view.ymax)
    };
    coefficients = fitPolynomial(controlPoints);
  }

  if (activeDrag.type === "tangent") {
    tangentX = clamp(pixelToX(px), view.xmin + 0.05, view.xmax - 0.05);
  }

  if (activeDrag.type === "secant") {
    secantX = clamp(pixelToX(px), view.xmin + 0.05, view.xmax - 0.05);
  }

  draw();
});

function endDrag() {
  activeDrag = null;
  canvas.classList.remove("dragging");
}

canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);

[adjustCurve, movePoint, adjustSecant].forEach((input) => {
  input.addEventListener("change", draw);
});

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
