import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calculator,
  LineChart,
  Pencil,
  Eye,
  EyeOff,
  PlusCircle,
  Eraser,
  Undo2,
  Trash2,
} from 'lucide-react';
import type { ExamPart } from '../types';
import MathText from './MathText';

interface Props {
  value: string;
  onChange: (next: string) => void;
  part: ExamPart;
}

interface SnippetButton {
  label: string;
  title: string;
  tex: string;
  cursorOffset: number;
}

const SNIPPETS: SnippetButton[] = [
  { label: 'a/b', title: 'Bråk', tex: '\\dfrac{}{}', cursorOffset: 7 },
  { label: '∫ₐᵇ', title: 'Bestämd integral', tex: '\\int_{}^{} \\,dx', cursorOffset: 6 },
  { label: '[F]ₐᵇ', title: 'Primitiv funktion med gränser', tex: '\\Big[ \\Big]_{}^{}', cursorOffset: 5 },
  { label: '√x', title: 'Kvadratrot', tex: '\\sqrt{}', cursorOffset: 6 },
  { label: 'xⁿ', title: 'Exponent / potens', tex: '^{}', cursorOffset: 2 },
  { label: "f'(x)", title: 'Derivata', tex: "f'(x) = ", cursorOffset: 8 },
  { label: 'π', title: 'Pi', tex: '\\pi', cursorOffset: 3 },
  { label: '·', title: 'Multiplikationstecken', tex: '\\cdot', cursorOffset: 5 },
  { label: '≈', title: 'Ungefär lika med', tex: '\\approx', cursorOffset: 7 },
  { label: 'eˣ', title: 'Exponentialfunktion', tex: 'e^{}', cursorOffset: 3 },
  { label: 'ln(x)', title: 'Naturlig logaritm', tex: '\\ln()', cursorOffset: 4 },
  { label: 'sin', title: 'Sinus', tex: '\\sin()', cursorOffset: 5 },
  { label: 'cos', title: 'Cosinus', tex: '\\cos()', cursorOffset: 5 },
  { label: 'tan', title: 'Tangens', tex: '\\tan()', cursorOffset: 5 },
];

function countUnescaped(str: string, token: string): number {
  let count = 0;
  let i = 0;
  while (i < str.length) {
    if (str[i] === '\\') {
      i += 2;
      continue;
    }
    if (str.startsWith(token, i)) {
      count++;
      i += token.length;
      continue;
    }
    i++;
  }
  return count;
}

function isInsideMathMode(text: string, cursorPos: number): boolean {
  const before = text.slice(0, cursorPos);
  if (countUnescaped(before, '$$') % 2 === 1) {
    return true;
  }
  const lineStart = before.lastIndexOf('\n') + 1;
  const lineBefore = before.slice(lineStart);
  return countUnescaped(lineBefore, '$') % 2 === 1;
}

// --- Ritblock (vektorstreck + separat bläcklager) ---
interface Stroke {
  points: { x: number; y: number }[];
  color: string;
  width: number;
  isEraser: boolean;
}

type SketchGuide = 'blank' | 'axes' | 'unit-circle';

const PEN_COLORS = [
  { label: 'Svart', value: '#1e293b' },
  { label: 'Blå', value: '#4f46e5' },
  { label: 'Röd', value: '#dc2626' },
  { label: 'Grön', value: '#059669' },
];

const CANVAS_W = 640;
const CANVAS_H = 320;

function drawGuideBackground(ctx: CanvasRenderingContext2D, guide: SketchGuide) {
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  if (guide === 'blank') {
    ctx.restore();
    return;
  }

  const cx = CANVAS_W / 2;
  const cy = CANVAS_H / 2;

  if (guide === 'axes') {
    const step = 20;
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 1;
    for (let x = cx % step; x < CANVAS_W; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, CANVAS_H);
      ctx.stroke();
    }
    for (let y = cy % step; y < CANVAS_H; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(CANVAS_W, y);
      ctx.stroke();
    }

    ctx.strokeStyle = '#94a3b8';
    ctx.fillStyle = '#94a3b8';
    ctx.lineWidth = 1.5;

    // x-axel
    ctx.beginPath();
    ctx.moveTo(16, cy);
    ctx.lineTo(CANVAS_W - 16, cy);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(CANVAS_W - 12, cy);
    ctx.lineTo(CANVAS_W - 20, cy - 4);
    ctx.lineTo(CANVAS_W - 20, cy + 4);
    ctx.closePath();
    ctx.fill();

    // y-axel
    ctx.beginPath();
    ctx.moveTo(cx, CANVAS_H - 14);
    ctx.lineTo(cx, 14);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, 10);
    ctx.lineTo(cx - 4, 18);
    ctx.lineTo(cx + 4, 18);
    ctx.closePath();
    ctx.fill();

    ctx.font = 'italic 13px sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.fillText('x', CANVAS_W - 18, cy - 8);
    ctx.fillText('y', cx + 9, 18);
  }

  if (guide === 'unit-circle') {
    const r = 115;

    // Diskreta stödlinjer för kvadranter
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - r, cy - r, r * 2, r * 2);

    // Axlar med pilspetsar
    ctx.strokeStyle = '#94a3b8';
    ctx.fillStyle = '#94a3b8';
    ctx.lineWidth = 1.4;

    ctx.beginPath();
    ctx.moveTo(cx - r - 38, cy);
    ctx.lineTo(cx + r + 38, cy);
    ctx.moveTo(cx, cy + r + 28);
    ctx.lineTo(cx, cy - r - 28);
    ctx.stroke();

    // Pilar
    ctx.beginPath();
    ctx.moveTo(cx + r + 42, cy);
    ctx.lineTo(cx + r + 34, cy - 4);
    ctx.lineTo(cx + r + 34, cy + 4);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx, cy - r - 32);
    ctx.lineTo(cx - 4, cy - r - 24);
    ctx.lineTo(cx + 4, cy - r - 24);
    ctx.closePath();
    ctx.fill();

    // Enhetscirkeln
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Graderingar 1 och -1
    ctx.fillStyle = '#64748b';
    ctx.font = '12px sans-serif';
    ctx.fillText('1', cx + r + 6, cy + 14);
    ctx.fillText('-1', cx - r - 18, cy + 14);
    ctx.fillText('1', cx + 7, cy - r - 5);
    ctx.fillText('-1', cx + 7, cy + r + 14);
  }

  ctx.restore();
}

function renderStrokesToCanvas(
  mainCanvas: HTMLCanvasElement,
  inkCanvas: HTMLCanvasElement,
  strokes: Stroke[],
  activeStroke: Stroke | null,
  guide: SketchGuide
) {
  const mainCtx = mainCanvas.getContext('2d');
  const inkCtx = inkCanvas.getContext('2d');
  if (!mainCtx || !inkCtx) return;

  inkCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  const all = activeStroke ? [...strokes, activeStroke] : strokes;

  for (const stroke of all) {
    if (stroke.points.length === 0) continue;
    inkCtx.save();
    inkCtx.lineCap = 'round';
    inkCtx.lineJoin = 'round';
    inkCtx.lineWidth = stroke.width;

    if (stroke.isEraser) {
      inkCtx.globalCompositeOperation = 'destination-out';
      inkCtx.strokeStyle = 'rgba(0,0,0,1)';
      inkCtx.fillStyle = 'rgba(0,0,0,1)';
    } else {
      inkCtx.globalCompositeOperation = 'source-over';
      inkCtx.strokeStyle = stroke.color;
      inkCtx.fillStyle = stroke.color;
    }

    if (stroke.points.length === 1) {
      inkCtx.beginPath();
      inkCtx.arc(stroke.points[0].x, stroke.points[0].y, stroke.width / 2, 0, Math.PI * 2);
      inkCtx.fill();
    } else {
      inkCtx.beginPath();
      inkCtx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length; i++) {
        inkCtx.lineTo(stroke.points[i].x, stroke.points[i].y);
      }
      inkCtx.stroke();
    }
    inkCtx.restore();
  }

  drawGuideBackground(mainCtx, guide);
  mainCtx.drawImage(inkCanvas, 0, 0);
}

// --- Säker matematisk uttryckstolk (utan eval) ---
type Token =
  | { type: 'num'; value: number }
  | { type: 'id'; value: string }
  | { type: 'op'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' };

const FUNCTIONS = new Set([
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'sqrt',
  'ln',
  'log',
  'abs',
  'exp',
]);

function tokenize(expr: string): Token[] {
  const clean = expr
    .replace(/,/g, '.')
    .replace(/·/g, '*')
    .replace(/−/g, '-')
    .replace(/°/g, '')
    .replace(/\s+/g, '');

  const raw: Token[] = [];
  let i = 0;

  while (i < clean.length) {
    const ch = clean[i];

    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < clean.length && /[0-9.]/.test(clean[i])) {
        numStr += clean[i++];
      }
      const val = Number(numStr);
      if (Number.isNaN(val)) throw new Error('Ogiltigt tal');
      raw.push({ type: 'num', value: val });
      continue;
    }

    if (/[a-zA-Z]/.test(ch)) {
      let id = '';
      while (i < clean.length && /[a-zA-Z]/.test(clean[i])) {
        id += clean[i++];
      }
      raw.push({ type: 'id', value: id.toLowerCase() });
      continue;
    }

    if ('+-*/^'.includes(ch)) {
      raw.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    if (ch === '(') {
      raw.push({ type: 'lparen' });
      i++;
      continue;
    }

    if (ch === ')') {
      raw.push({ type: 'rparen' });
      i++;
      continue;
    }

    throw new Error(`Okänt tecken: ${ch}`);
  }

  // Implicit multiplikation, t.ex. 2x -> 2*x, 2pi -> 2*pi, (x+1)(x-1) -> (x+1)*(x-1)
  const tokens: Token[] = [];
  for (let j = 0; j < raw.length; j++) {
    const curr = raw[j];
    tokens.push(curr);
    const next = raw[j + 1];
    if (!next) continue;

    const currCanEndValue =
      curr.type === 'num' ||
      curr.type === 'rparen' ||
      (curr.type === 'id' && !FUNCTIONS.has(curr.value));

    const nextStartsValue = next.type === 'id' || next.type === 'lparen';

    if (currCanEndValue && nextStartsValue) {
      tokens.push({ type: 'op', value: '*' });
    }
  }

  return tokens;
}

function evaluateMath(expr: string, xVal = 0, angleMode: 'RAD' | 'DEG' = 'RAD'): number {
  if (!expr.trim()) return Number.NaN;
  const tokens = tokenize(expr);
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpression(): number {
    let left = parseTerm();
    while (peek()?.type === 'op' && (peek() as { value: string }).value.match(/[+-]/)) {
      const op = (consume() as { value: string }).value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseUnary();
    while (peek()?.type === 'op' && (peek() as { value: string }).value.match(/[*/]/)) {
      const op = (consume() as { value: string }).value;
      const right = parseUnary();
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parseUnary(): number {
    if (peek()?.type === 'op' && (peek() as { value: string }).value === '-') {
      consume();
      return -parseUnary();
    }
    if (peek()?.type === 'op' && (peek() as { value: string }).value === '+') {
      consume();
      return parseUnary();
    }
    return parsePower();
  }

  function parsePower(): number {
    const base = parsePrimary();
    if (peek()?.type === 'op' && (peek() as { value: string }).value === '^') {
      consume();
      const exp = parseUnary();
      return Math.pow(base, exp);
    }
    return base;
  }

  function applyFunc(name: string, arg: number): number {
    const toRad = (v: number) => (angleMode === 'DEG' ? (v * Math.PI) / 180 : v);
    const fromRad = (v: number) => (angleMode === 'DEG' ? (v * 180) / Math.PI : v);

    switch (name) {
      case 'sin': {
        const res = Math.sin(toRad(arg));
        return Math.abs(res) < 1e-12 ? 0 : res;
      }
      case 'cos': {
        const res = Math.cos(toRad(arg));
        return Math.abs(res) < 1e-12 ? 0 : res;
      }
      case 'tan': {
        const rad = toRad(arg);
        if (Math.abs(Math.cos(rad)) < 1e-12) return Number.NaN;
        const res = Math.tan(rad);
        return Math.abs(res) < 1e-12 ? 0 : res;
      }
      case 'asin':
        return fromRad(Math.asin(arg));
      case 'acos':
        return fromRad(Math.acos(arg));
      case 'atan':
        return fromRad(Math.atan(arg));
      case 'sqrt':
        return Math.sqrt(arg);
      case 'ln':
        return Math.log(arg);
      case 'log':
        return Math.log10(arg);
      case 'abs':
        return Math.abs(arg);
      case 'exp':
        return Math.exp(arg);
      default:
        throw new Error(`Okänd funktion: ${name}`);
    }
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) throw new Error('Oväntat slut');

    if (tok.type === 'num') {
      consume();
      return tok.value;
    }

    if (tok.type === 'id') {
      consume();
      if (tok.value === 'x') return xVal;
      if (tok.value === 'pi') return Math.PI;
      if (tok.value === 'e') return Math.E;
      if (FUNCTIONS.has(tok.value)) {
        if (peek()?.type !== 'lparen') {
          throw new Error(`Saknar parentes efter ${tok.value}`);
        }
        consume();
        const arg = parseExpression();
        if (peek()?.type !== 'rparen') {
          throw new Error('Saknar slutparentes');
        }
        consume();
        return applyFunc(tok.value, arg);
      }
      throw new Error(`Okänd variabel: ${tok.value}`);
    }

    if (tok.type === 'lparen') {
      consume();
      const val = parseExpression();
      if (peek()?.type !== 'rparen') throw new Error('Saknar slutparentes');
      consume();
      return val;
    }

    throw new Error('Syntaxfel');
  }

  const result = parseExpression();
  if (pos < tokens.length) throw new Error('Oväntade tecken i uttrycket');
  return result;
}

function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return 'Odefinierat';
  if (Math.abs(n) < 1e-12) return '0';
  return Number(n.toPrecision(8)).toString().replace('.', ',');
}

function computeNiceTicks(min: number, max: number, maxTicks = 8): { ticks: number[]; step: number } {
  const span = max - min;
  if (!Number.isFinite(span) || span <= 0) return { ticks: [], step: 1 };

  const roughStep = span / Math.max(2, maxTicks - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const residual = roughStep / mag;

  let niceMultiplier = 1;
  if (residual > 5) niceMultiplier = 10;
  else if (residual > 2) niceMultiplier = 5;
  else if (residual > 1) niceMultiplier = 2;

  const step = niceMultiplier * mag;
  const first = Math.ceil(min / step - 1e-9) * step;
  const ticks: number[] = [];

  for (let val = first; val <= max + step * 1e-9; val += step) {
    const clean = Math.abs(val) < step * 1e-9 ? 0 : Number(val.toPrecision(10));
    ticks.push(clean);
  }

  return { ticks, step };
}

function formatTickLabel(val: number, step: number): string {
  if (Math.abs(val) < 1e-12) return '0';
  const decimals = step < 1 ? Math.min(4, Math.ceil(-Math.log10(step))) : 0;
  const rounded = Number(val.toFixed(decimals));
  return rounded.toString().replace('.', ',');
}

function simpsonIntegral(expr: string, a: number, b: number, angleMode: 'RAD' | 'DEG'): number {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return Number.NaN;
  const n = 200;
  const h = (b - a) / n;
  let sum = evaluateMath(expr, a, angleMode) + evaluateMath(expr, b, angleMode);

  for (let i = 1; i < n; i++) {
    const x = a + i * h;
    const fx = evaluateMath(expr, x, angleMode);
    if (!Number.isFinite(fx)) return Number.NaN;
    sum += (i % 2 === 0 ? 2 : 4) * fx;
  }
  return (h / 3) * sum;
}

export default function MathScratchpad({ value, onChange, part }: Props) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [showPreview, setShowPreview] = useState(true);
  const [activeTool, setActiveTool] = useState<'none' | 'calc' | 'graph' | 'sketch'>('none');
  const [angleMode, setAngleMode] = useState<'RAD' | 'DEG'>('RAD');

  // Funktionsräknare
  const [calcExpr, setCalcExpr] = useState('');

  // Grafritare & integral
  const [fxExpr, setFxExpr] = useState('x^2 - 2');
  const [gxExpr, setGxExpr] = useState('');
  const [xMinStr, setXMinStr] = useState('-4');
  const [xMaxStr, setXMaxStr] = useState('4');
  const [intAStr, setIntAStr] = useState('0');
  const [intBStr, setIntBStr] = useState('2');

  // Ritblock
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [activeStroke, setActiveStroke] = useState<Stroke | null>(null);
  const [penColor, setPenColor] = useState(PEN_COLORS[0].value);
  const [isEraser, setIsEraser] = useState(false);
  const [sketchGuide, setSketchGuide] = useState<SketchGuide>('axes');

  const isDigitalAllowed = /(?:delprov|del)\s*c\b|^c$/i.test(part.trim());
  const effectiveTool =
    !isDigitalAllowed && (activeTool === 'calc' || activeTool === 'graph')
      ? 'none'
      : activeTool;

  useEffect(() => {
    if (effectiveTool === 'sketch' && canvasRef.current) {
      if (!inkCanvasRef.current) {
        const offscreen = document.createElement('canvas');
        offscreen.width = CANVAS_W;
        offscreen.height = CANVAS_H;
        inkCanvasRef.current = offscreen;
      }
      renderStrokesToCanvas(
        canvasRef.current,
        inkCanvasRef.current,
        strokes,
        activeStroke,
        sketchGuide
      );
    }
  }, [effectiveTool, strokes, activeStroke, sketchGuide]);

  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = CANVAS_W / rect.width;
    const scaleY = CANVAS_H / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasCoords(e);
    setActiveStroke({
      points: [pt],
      color: penColor,
      width: isEraser ? 18 : 2.4,
      isEraser,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeStroke) return;
    const pt = getCanvasCoords(e);
    setActiveStroke((prev) =>
      prev ? { ...prev, points: [...prev.points, pt] } : null
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeStroke) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setStrokes((prev) => [...prev, activeStroke]);
    setActiveStroke(null);
  };

  const insertLatex = (rawTex: string, cursorOffset: number) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(value ? `${value} $${rawTex}$` : `$${rawTex}$`);
      return;
    }

    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end);
    const insideMath = isInsideMathMode(value, start);

    let body = rawTex;
    let nextCursorInBody = cursorOffset;

    if (selected) {
      if (rawTex === '^{}') {
        body = `${selected}^{}`;
        nextCursorInBody = selected.length + 2;
      } else if (rawTex.includes('{}')) {
        const idx = rawTex.indexOf('{}');
        body = rawTex.slice(0, idx + 1) + selected + rawTex.slice(idx + 1);
        nextCursorInBody = idx + 1 + selected.length;
      } else if (rawTex.includes('()')) {
        const idx = rawTex.indexOf('()');
        body = rawTex.slice(0, idx + 1) + selected + rawTex.slice(idx + 1);
        nextCursorInBody = idx + 1 + selected.length;
      }
    }

    const before = value.slice(0, start);
    const needsLeadingSpace =
      insideMath && body.startsWith('\\') && /\\[a-zA-Z]+$/.test(before);
    const prefixSpace = needsLeadingSpace ? ' ' : '';

    const insertion = insideMath ? `${prefixSpace}${body}` : `$${body}$`;
    const cursorPos =
      start + (insideMath ? prefixSpace.length + nextCursorInBody : 1 + nextCursorInBody);

    const nextValue = before + insertion + value.slice(end);
    onChange(nextValue);

    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const calcResult = useMemo(() => {
    if (!calcExpr.trim()) return null;
    try {
      const res = evaluateMath(calcExpr, 0, angleMode);
      return { ok: true as const, text: formatNumber(res) };
    } catch {
      return { ok: false as const, text: 'Kontrollera uttrycket' };
    }
  }, [calcExpr, angleMode]);

  const integralResult = useMemo(() => {
    if (!fxExpr.trim()) return null;
    try {
      const a = evaluateMath(intAStr, 0, angleMode);
      const b = evaluateMath(intBStr, 0, angleMode);
      const res = simpsonIntegral(fxExpr, a, b, angleMode);
      return Number.isFinite(res) ? formatNumber(res) : 'Ej definierad';
    } catch {
      return 'Ogiltigt uttryck';
    }
  }, [fxExpr, intAStr, intBStr, angleMode]);

  const graphData = useMemo(() => {
    let xMin = -4;
    let xMax = 4;
    try {
      const parsedMin = evaluateMath(xMinStr, 0, angleMode);
      const parsedMax = evaluateMath(xMaxStr, 0, angleMode);
      if (Number.isFinite(parsedMin) && Number.isFinite(parsedMax) && parsedMax > parsedMin) {
        xMin = parsedMin;
        xMax = parsedMax;
      }
    } catch {
      // Behåll standardintervall
    }

    const samples = 160;
    const fPts: { x: number; y: number }[] = [];
    const gPts: { x: number; y: number }[] = [];
    const allY: number[] = [];

    for (let i = 0; i <= samples; i++) {
      const x = xMin + ((xMax - xMin) * i) / samples;
      if (fxExpr.trim()) {
        try {
          const y = evaluateMath(fxExpr, x, angleMode);
          if (Number.isFinite(y) && Math.abs(y) < 1e5) {
            fPts.push({ x, y });
            allY.push(y);
          } else {
            fPts.push({ x, y: Number.NaN });
          }
        } catch {
          // Ignorera vid syntaxfel under inmatning
        }
      }
      if (gxExpr.trim()) {
        try {
          const y = evaluateMath(gxExpr, x, angleMode);
          if (Number.isFinite(y) && Math.abs(y) < 1e5) {
            gPts.push({ x, y });
            allY.push(y);
          } else {
            gPts.push({ x, y: Number.NaN });
          }
        } catch {
          // Ignorera vid syntaxfel under inmatning
        }
      }
    }

    let yMin = allY.length ? Math.min(...allY, 0) : -4;
    let yMax = allY.length ? Math.max(...allY, 0) : 4;
    if (yMax - yMin < 1e-6) {
      yMin -= 2;
      yMax += 2;
    } else {
      const pad = (yMax - yMin) * 0.12;
      yMin -= pad;
      yMax += pad;
    }

    const W = 460;
    const H = 250;
    const padL = 36;
    const padR = 20;
    const padT = 18;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const toPx = (x: number, y: number) => ({
      px: padL + ((x - xMin) / (xMax - xMin)) * plotW,
      py: padT + plotH - ((y - yMin) / (yMax - yMin)) * plotH,
    });

    const buildPath = (pts: { x: number; y: number }[]) => {
      let d = '';
      let penDown = false;
      for (const p of pts) {
        if (!Number.isFinite(p.y)) {
          penDown = false;
          continue;
        }
        const { px, py } = toPx(p.x, p.y);
        d += `${penDown ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)} `;
        penDown = true;
      }
      return d.trim();
    };

    const origin = toPx(0, 0);
    const yAxisX = Math.min(Math.max(origin.px, padL), W - padR);
    const xAxisY = Math.min(Math.max(origin.py, padT), H - padB);

    const xTickInfo = computeNiceTicks(xMin, xMax, 8);
    const yTickInfo = computeNiceTicks(yMin, yMax, 6);

    const xTicks = xTickInfo.ticks.map((val) => ({
      val,
      label: formatTickLabel(val, xTickInfo.step),
      px: toPx(val, 0).px,
    }));

    const yTicks = yTickInfo.ticks.map((val) => ({
      val,
      label: formatTickLabel(val, yTickInfo.step),
      py: toPx(0, val).py,
    }));

    return {
      W,
      H,
      padL,
      padR,
      padT,
      padB,
      yAxisX,
      xAxisY,
      xTicks,
      yTicks,
      hasOriginInView: xMin <= 0 && xMax >= 0 && yMin <= 0 && yMax >= 0,
      fPath: buildPath(fPts),
      gPath: buildPath(gPts),
    };
  }, [fxExpr, gxExpr, xMinStr, xMaxStr, angleMode]);

  const AngleModeToggle = () => (
    <div
      role="group"
      aria-label="Vinkelenhet"
      className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px]"
    >
      <button
        type="button"
        onClick={() => setAngleMode('RAD')}
        className={`rounded-md px-2 py-0.5 font-semibold transition ${
          angleMode === 'RAD'
            ? 'bg-indigo-600 text-white shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        Radianer (RAD)
      </button>
      <button
        type="button"
        onClick={() => setAngleMode('DEG')}
        className={`rounded-md px-2 py-0.5 font-semibold transition ${
          angleMode === 'DEG'
            ? 'bg-indigo-600 text-white shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        Grader (DEG)
      </button>
    </div>
  );

  return (
    <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50/90 p-3">
      {/* Verktygsrad för mattesymboler & hjälpmedel */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {SNIPPETS.map((btn) => (
            <button
              key={btn.label}
              type="button"
              title={btn.title}
              onClick={() => insertLatex(btn.tex, btn.cursorOffset)}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs font-medium text-slate-700 shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!isDigitalAllowed && (
            <span
              title="Digitala verktyg är inte tillåtna på detta delprov"
              className="rounded-lg border border-slate-200 bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-500"
            >
              Utan räknare
            </span>
          )}

          <button
            type="button"
            onClick={() => setActiveTool(effectiveTool === 'sketch' ? 'none' : 'sketch')}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              effectiveTool === 'sketch'
                ? 'border-indigo-300 bg-indigo-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Skiss</span>
            {strokes.length > 0 && effectiveTool !== 'sketch' && (
              <span className="ml-0.5 inline-block h-2 w-2 rounded-full bg-indigo-500" />
            )}
          </button>

          {isDigitalAllowed && (
            <>
              <button
                type="button"
                onClick={() => setActiveTool(effectiveTool === 'calc' ? 'none' : 'calc')}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  effectiveTool === 'calc'
                    ? 'border-indigo-300 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Calculator className="h-3.5 w-3.5" />
                <span>Räknare</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTool(effectiveTool === 'graph' ? 'none' : 'graph')}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  effectiveTool === 'graph'
                    ? 'border-indigo-300 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <LineChart className="h-3.5 w-3.5" />
                <span>Grafritare</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setShowPreview(!showPreview)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            {showPreview ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span>{showPreview ? 'Dölj vy' : 'Visa mattevy'}</span>
          </button>

          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              title="Rensa text i kladdblock"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
            >
              <Eraser className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Ritblock för enkla skisser */}
      {effectiveTool === 'sketch' && (
        <div className="mb-2.5 rounded-lg border border-indigo-200 bg-white p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {PEN_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.label}
                  onClick={() => {
                    setPenColor(c.value);
                    setIsEraser(false);
                  }}
                  className={`h-6 w-6 rounded-full border-2 transition ${
                    !isEraser && penColor === c.value
                      ? 'scale-110 border-slate-900'
                      : 'border-white shadow-sm'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}

              <button
                type="button"
                onClick={() => setIsEraser(!isEraser)}
                className={`ml-1 inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition ${
                  isEraser
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Eraser className="h-3.5 w-3.5" />
                <span>Sudd</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                {(
                  [
                    { id: 'blank', label: 'Tom' },
                    { id: 'axes', label: 'Koordinatsystem' },
                    { id: 'unit-circle', label: 'Enhetscirkel' },
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSketchGuide(g.id)}
                    className={`rounded-md px-2 py-0.5 font-medium transition ${
                      sketchGuide === g.id
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                disabled={strokes.length === 0}
                title="Ångra senaste streck"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>Ångra</span>
              </button>

              <button
                type="button"
                onClick={() => setStrokes([])}
                disabled={strokes.length === 0}
                title="Rensa hela skissen"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Rensa</span>
              </button>
            </div>
          </div>

          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-full cursor-crosshair touch-none rounded-lg border border-slate-200 bg-white"
          />
        </div>
      )}

      {/* Funktionsräknare */}
      {effectiveTool === 'calc' && (
        <div className="mb-2.5 rounded-lg border border-indigo-200 bg-white p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">
              Funktionsräknare
            </span>
            <AngleModeToggle />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={calcExpr}
              onChange={(e) => setCalcExpr(e.target.value)}
              placeholder="t.ex. 2500 * 1,04^5 eller sin(30)"
              className="min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
            {calcResult && (
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-lg px-2.5 py-1.5 font-mono text-xs font-bold ${
                    calcResult.ok
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  = {calcResult.text}
                </span>
                {calcResult.ok && (
                  <button
                    type="button"
                    onClick={() => insertLatex(calcResult.text, calcResult.text.length)}
                    title="Infoga resultat i uträkningen"
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                    <span>Infoga</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Grafritare & integralberäknare */}
      {effectiveTool === 'graph' && (
        <div className="mb-2.5 rounded-lg border border-indigo-200 bg-white p-3">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">
              Grafritare & integralberäkning
            </span>
            <AngleModeToggle />
          </div>

          <div className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-0.5 block text-[11px] font-semibold text-indigo-700">
                f(x) =
              </label>
              <input
                type="text"
                value={fxExpr}
                onChange={(e) => setFxExpr(e.target.value)}
                placeholder="t.ex. x^2 - 2"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-0.5 block text-[11px] font-semibold text-emerald-700">
                g(x) = (valfri)
              </label>
              <input
                type="text"
                value={gxExpr}
                onChange={(e) => setGxExpr(e.target.value)}
                placeholder="t.ex. x + 1"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 font-mono text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-0.5 block text-[11px] font-semibold text-slate-600">
                x-min
              </label>
              <input
                type="text"
                value={xMinStr}
                onChange={(e) => setXMinStr(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-0.5 block text-[11px] font-semibold text-slate-600">
                x-max
              </label>
              <input
                type="text"
                value={xMaxStr}
                onChange={(e) => setXMaxStr(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <svg
            viewBox={`0 0 ${graphData.W} ${graphData.H}`}
            className="w-full rounded-lg border border-slate-200 bg-white"
          >
            {/* Rutnät */}
            {graphData.xTicks.map((t) => (
              <line
                key={`gx-${t.val}`}
                x1={t.px}
                y1={graphData.padT}
                x2={t.px}
                y2={graphData.H - graphData.padB}
                stroke="#f1f5f9"
                strokeWidth="1"
              />
            ))}
            {graphData.yTicks.map((t) => (
              <line
                key={`gy-${t.val}`}
                x1={graphData.padL}
                y1={t.py}
                x2={graphData.W - graphData.padR}
                y2={t.py}
                stroke="#f1f5f9"
                strokeWidth="1"
              />
            ))}

            {/* Koordinataxlar */}
            <line
              x1={graphData.padL}
              y1={graphData.xAxisY}
              x2={graphData.W - graphData.padR}
              y2={graphData.xAxisY}
              stroke="#94a3b8"
              strokeWidth="1.5"
            />
            <line
              x1={graphData.yAxisX}
              y1={graphData.padT}
              x2={graphData.yAxisX}
              y2={graphData.H - graphData.padB}
              stroke="#94a3b8"
              strokeWidth="1.5"
            />

            {/* Graderingar på x-axeln */}
            {graphData.xTicks.map((t) => {
              if (graphData.hasOriginInView && Math.abs(t.val) < 1e-12) return null;
              return (
                <g key={`xt-${t.val}`}>
                  <line
                    x1={t.px}
                    y1={graphData.xAxisY - 3}
                    x2={t.px}
                    y2={graphData.xAxisY + 3}
                    stroke="#64748b"
                    strokeWidth="1"
                  />
                  <text
                    x={t.px}
                    y={Math.min(graphData.xAxisY + 14, graphData.H - 6)}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#64748b"
                  >
                    {t.label}
                  </text>
                </g>
              );
            })}

            {/* Graderingar på y-axeln */}
            {graphData.yTicks.map((t) => {
              if (graphData.hasOriginInView && Math.abs(t.val) < 1e-12) return null;
              return (
                <g key={`yt-${t.val}`}>
                  <line
                    x1={graphData.yAxisX - 3}
                    y1={t.py}
                    x2={graphData.yAxisX + 3}
                    y2={t.py}
                    stroke="#64748b"
                    strokeWidth="1"
                  />
                  <text
                    x={Math.max(graphData.yAxisX - 6, 4)}
                    y={t.py + 3.5}
                    textAnchor={graphData.yAxisX <= graphData.padL + 6 ? 'start' : 'end'}
                    fontSize="10"
                    fill="#64748b"
                  >
                    {t.label}
                  </text>
                </g>
              );
            })}

            {/* Grafer */}
            {graphData.fPath && (
              <path
                d={graphData.fPath}
                fill="none"
                stroke="#4f46e5"
                strokeWidth="2.2"
              />
            )}
            {graphData.gPath && (
              <path
                d={graphData.gPath}
                fill="none"
                stroke="#059669"
                strokeWidth="2.2"
              />
            )}
          </svg>

          {/* Bestämd integral för f(x) */}
          <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5 text-xs">
            <span className="font-semibold text-slate-700">
              Bestämd integral ∫ f(x) dx från
            </span>
            <input
              type="text"
              value={intAStr}
              onChange={(e) => setIntAStr(e.target.value)}
              aria-label="Nedre integrationsgräns"
              className="w-16 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
            <span className="text-slate-500">till</span>
            <input
              type="text"
              value={intBStr}
              onChange={(e) => setIntBStr(e.target.value)}
              aria-label="Övre integrationsgräns"
              className="w-16 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
            {integralResult && (
              <>
                <span className="rounded-lg bg-indigo-50 px-2.5 py-1 font-mono font-bold text-indigo-800">
                  ≈ {integralResult}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    insertLatex(`\\approx ${integralResult}`, integralResult.length + 8)
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>Infoga</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Textruta för uträkning */}
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={4}
        placeholder="Skriv din lösning här... Använd knapparna ovan eller $...$ för matematik."
        className="w-full rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
      />

      {/* Förhandsvisning av matematik */}
      {showPreview && value.trim() && (
        <div className="mt-2 rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-800">
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Förhandsvisning
          </div>
          <MathText text={value} />
        </div>
      )}
    </div>
  );
}