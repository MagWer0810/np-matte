import { useMemo } from 'react';

export interface GraphFunctionSpec {
  id?: string;
  fn: string;
  label?: string;
  color?: string;
  dashed?: boolean;
  domain?: [number, number];
}

export interface GraphShadedSpec {
  upper: string | number;
  lower?: string | number;
  from: number;
  to: number;
  color?: string;
  label?: string;
  showBounds?: boolean;
}

export interface GraphPointSpec {
  x: number;
  y: number;
  label?: string;
  open?: boolean;
  color?: string;
}

export interface GraphSegmentSpec {
  from: [number, number];
  to: [number, number];
  color?: string;
  dashed?: boolean;
  label?: string;
}

export interface GraphFigureSpec {
  type: 'graph';
  xMin?: number;
  xMax?: number;
  yMin?: number;
  yMax?: number;
  xStep?: number;
  yStep?: number;
  piTicks?: boolean;
  xLabel?: string;
  yLabel?: string;
  functions?: GraphFunctionSpec[];
  shaded?: GraphShadedSpec[];
  points?: GraphPointSpec[];
  segments?: GraphSegmentSpec[];
  caption?: string;
}

export interface TriangleAngleSpec {
  vertex: 'A' | 'B' | 'C';
  label?: string;
  right?: boolean;
  color?: string;
}

export interface TriangleFigureSpec {
  type: 'triangle';
  /** Sidlängder [a, b, c] där a är motstående sida till A, b till B, c till C */
  sides?: [number, number, number];
  /** Två sidor och mellanliggande vinkel i grader (SAS) */
  sas?: { b: number; c: number; angleA: number };
  /** Explicita 2D-koordinater [[xA, yA], [xB, yB], [xC, yC]] */
  vertices?: [[number, number], [number, number], [number, number]];
  vertexLabels?: { A?: string; B?: string; C?: string };
  sideLabels?: { a?: string; b?: string; c?: string };
  /** Antal likhetsstreck på respektive sida (t.ex. { b: 1, c: 1 } för likbent) */
  sideTicks?: { a?: number; b?: number; c?: number };
  angles?: TriangleAngleSpec[];
  altitude?: { label?: string };
  caption?: string;
}

export interface UnitCircleFigureSpec {
  type: 'unit-circle';
  angleDeg: number;
  angleLabel?: string;
  pointLabel?: string;
  showProjections?: boolean;
  caption?: string;
}

export type FigureSpec =
  | GraphFigureSpec
  | TriangleFigureSpec
  | UnitCircleFigureSpec;

const DEFAULT_COLORS = [
  '#2563eb', // blå
  '#dc2626', // röd
  '#059669', // smaragd
  '#7c3aed', // lila
  '#d97706', // bärnsten
];

const HALO_STYLE = {
  paintOrder: 'stroke' as const,
  stroke: '#ffffff',
  strokeWidth: 3.5,
  strokeLinejoin: 'round' as const,
};

/**
 * Normaliserar både nyare och äldre/alternativa AI-JSON-format till FigureSpec.
 */
function normalizeFigureSpec(raw: unknown): FigureSpec | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawType =
    typeof obj.type === 'string' ? obj.type.trim().toLowerCase() : '';

  if (rawType === 'unit-circle' || rawType === 'unit_circle') {
    const angleDeg = Number(obj.angleDeg ?? obj.angle ?? 0);
    const angleLabel =
      typeof obj.angleLabel === 'string'
        ? obj.angleLabel
        : typeof obj.label === 'string'
          ? obj.label
          : undefined;
    const pointLabel =
      typeof obj.pointLabel === 'string' ? obj.pointLabel : undefined;
    const showProjections =
      typeof obj.showProjections === 'boolean'
        ? obj.showProjections
        : undefined;
    const caption = typeof obj.caption === 'string' ? obj.caption : undefined;

    return {
      type: 'unit-circle',
      angleDeg: Number.isFinite(angleDeg) ? angleDeg : 0,
      ...(angleLabel !== undefined ? { angleLabel } : {}),
      ...(pointLabel !== undefined ? { pointLabel } : {}),
      ...(showProjections !== undefined ? { showProjections } : {}),
      ...(caption !== undefined ? { caption } : {}),
    };
  }

  if (rawType === 'graph') {
    const functions: GraphFunctionSpec[] = [];
    const rawFnList = Array.isArray(obj.functions)
      ? obj.functions
      : Array.isArray(obj.curves)
        ? obj.curves
        : null;

    if (rawFnList) {
      for (const item of rawFnList) {
        if (typeof item === 'string' && item.trim()) {
          functions.push({ fn: item.trim() });
        } else if (item && typeof item === 'object') {
          const fObj = item as Record<string, unknown>;
          const fnExpr =
            typeof fObj.fn === 'string'
              ? fObj.fn
              : typeof fObj.expr === 'string'
                ? fObj.expr
                : typeof fObj.formula === 'string'
                  ? fObj.formula
                  : typeof fObj.expression === 'string'
                    ? fObj.expression
                    : '';
          if (fnExpr.trim()) {
            functions.push({
              ...(typeof fObj.id === 'string' ? { id: fObj.id } : {}),
              fn: fnExpr.trim(),
              ...(typeof fObj.label === 'string' && fObj.label.trim()
                ? { label: fObj.label.trim() }
                : {}),
              ...(typeof fObj.color === 'string' ? { color: fObj.color } : {}),
              ...(typeof fObj.dashed === 'boolean'
                ? { dashed: fObj.dashed }
                : {}),
              ...(Array.isArray(fObj.domain) && fObj.domain.length === 2
                ? {
                    domain: [
                      Number(fObj.domain[0]),
                      Number(fObj.domain[1]),
                    ] as [number, number],
                  }
                : {}),
            });
          }
        }
      }
    }

    // Bakåtkompatibilitet: "fn" / "function" / "fn2" på rotnivå
    if (functions.length === 0) {
      const legacyFn =
        typeof obj.fn === 'string'
          ? obj.fn
          : typeof obj.function === 'string'
            ? obj.function
            : typeof obj.expr === 'string'
              ? obj.expr
              : typeof obj.formula === 'string'
                ? obj.formula
                : '';
      if (legacyFn.trim()) {
        functions.push({
          fn: legacyFn.trim(),
          ...(typeof obj.label === 'string' && obj.label.trim()
            ? { label: obj.label.trim() }
            : {}),
          ...(typeof obj.color === 'string' ? { color: obj.color } : {}),
          ...(typeof obj.dashed === 'boolean' ? { dashed: obj.dashed } : {}),
          ...(Array.isArray(obj.domain) && obj.domain.length === 2
            ? {
                domain: [Number(obj.domain[0]), Number(obj.domain[1])] as [
                  number,
                  number,
                ],
              }
            : {}),
        });
      }

      if (typeof obj.fn2 === 'string' && obj.fn2.trim()) {
        functions.push({
          fn: obj.fn2.trim(),
          ...(typeof obj.label2 === 'string' && obj.label2.trim()
            ? { label: obj.label2.trim() }
            : {}),
          ...(typeof obj.color2 === 'string' ? { color: obj.color2 } : {}),
          ...(typeof obj.dashed2 === 'boolean'
            ? { dashed: obj.dashed2 }
            : {}),
        });
      }

      if (typeof obj.fn3 === 'string' && obj.fn3.trim()) {
        functions.push({
          fn: obj.fn3.trim(),
          ...(typeof obj.label3 === 'string' && obj.label3.trim()
            ? { label: obj.label3.trim() }
            : {}),
          ...(typeof obj.color3 === 'string' ? { color: obj.color3 } : {}),
        });
      }
    }

    const shaded: GraphShadedSpec[] = [];
    if (Array.isArray(obj.shaded)) {
      for (const item of obj.shaded) {
        if (item && typeof item === 'object') {
          const sObj = item as Record<string, unknown>;
          const fromNum = Number(sObj.from);
          const toNum = Number(sObj.to);
          if (Number.isFinite(fromNum) && Number.isFinite(toNum)) {
            shaded.push({
              upper:
                typeof sObj.upper === 'string' || typeof sObj.upper === 'number'
                  ? sObj.upper
                  : typeof sObj.fn === 'string'
                    ? sObj.fn
                    : (functions[0]?.fn ?? '0'),
              lower:
                typeof sObj.lower === 'string' || typeof sObj.lower === 'number'
                  ? sObj.lower
                  : '0',
              from: fromNum,
              to: toNum,
              ...(typeof sObj.color === 'string' ? { color: sObj.color } : {}),
              ...(typeof sObj.label === 'string' ? { label: sObj.label } : {}),
              ...(typeof sObj.showBounds === 'boolean'
                ? { showBounds: sObj.showBounds }
                : {}),
            });
          }
        }
      }
    }

    // Bakåtkompatibilitet: "shadeFrom" & "shadeTo" eller "shade": { from, to }
    if (shaded.length === 0) {
      if (obj.shadeFrom !== undefined && obj.shadeTo !== undefined) {
        const fromNum = Number(obj.shadeFrom);
        const toNum = Number(obj.shadeTo);
        if (Number.isFinite(fromNum) && Number.isFinite(toNum)) {
          const upper =
            typeof obj.shadeUpper === 'string' ||
            typeof obj.shadeUpper === 'number'
              ? obj.shadeUpper
              : (functions[0]?.fn ?? '0');
          const lower =
            typeof obj.shadeLower === 'string' ||
            typeof obj.shadeLower === 'number'
              ? obj.shadeLower
              : (functions[1]?.fn ?? '0');
          shaded.push({
            upper,
            lower,
            from: fromNum,
            to: toNum,
            ...(typeof obj.shadeColor === 'string'
              ? { color: obj.shadeColor }
              : {}),
            ...(typeof obj.shadeLabel === 'string'
              ? { label: obj.shadeLabel }
              : {}),
          });
        }
      } else if (
        obj.shade &&
        typeof obj.shade === 'object' &&
        !Array.isArray(obj.shade)
      ) {
        const sObj = obj.shade as Record<string, unknown>;
        const fromNum = Number(sObj.from);
        const toNum = Number(sObj.to);
        if (Number.isFinite(fromNum) && Number.isFinite(toNum)) {
          shaded.push({
            upper:
              typeof sObj.upper === 'string' || typeof sObj.upper === 'number'
                ? sObj.upper
                : (functions[0]?.fn ?? '0'),
            lower:
              typeof sObj.lower === 'string' || typeof sObj.lower === 'number'
                ? sObj.lower
                : (functions[1]?.fn ?? '0'),
            from: fromNum,
            to: toNum,
            ...(typeof sObj.color === 'string' ? { color: sObj.color } : {}),
            ...(typeof sObj.label === 'string' ? { label: sObj.label } : {}),
          });
        }
      }
    }

    const points: GraphPointSpec[] | undefined = Array.isArray(obj.points)
      ? obj.points
          .map((pt): GraphPointSpec | null => {
            if (Array.isArray(pt) && pt.length >= 2) {
              return {
                x: Number(pt[0]),
                y: Number(pt[1]),
                ...(typeof pt[2] === 'string' ? { label: pt[2] } : {}),
              };
            }
            if (pt && typeof pt === 'object') {
              return pt as GraphPointSpec;
            }
            return null;
          })
          .filter((p): p is GraphPointSpec => p !== null)
      : undefined;

    return {
      ...(obj as unknown as GraphFigureSpec),
      type: 'graph',
      ...(obj.xMin !== undefined ? { xMin: Number(obj.xMin) } : {}),
      ...(obj.xMax !== undefined ? { xMax: Number(obj.xMax) } : {}),
      ...(obj.yMin !== undefined ? { yMin: Number(obj.yMin) } : {}),
      ...(obj.yMax !== undefined ? { yMax: Number(obj.yMax) } : {}),
      functions,
      ...(shaded.length > 0 ? { shaded } : {}),
      ...(points ? { points } : {}),
    };
  }

  if (rawType === 'triangle') {
    return {
      ...(obj as unknown as TriangleFigureSpec),
      type: 'triangle',
    };
  }

  return null;
}

/**
 * Säker matematisk uttryckstolk (recursive descent) utan eval().
 */
function compileMathExpr(rawExpr: string): (x: number) => number {
  const normalized = rawExpr
    .replace(/^[a-zA-Z]\s*\(\s*x\s*\)\s*=\s*/i, '')
    .replace(/^y\s*=\s*/i, '')
    .replace(/−/g, '-')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/π/g, 'pi')
    .trim();

  type Token =
    | { type: 'num'; value: number }
    | { type: 'id'; value: string }
    | { type: 'op'; value: string }
    | { type: 'lparen' }
    | { type: 'rparen' };

  const tokens: Token[] = [];
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < normalized.length && /[0-9.]/.test(normalized[i])) {
        numStr += normalized[i++];
      }
      tokens.push({ type: 'num', value: Number(numStr) });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let idStr = '';
      while (i < normalized.length && /[a-zA-Z]/.test(normalized[i])) {
        idStr += normalized[i++];
      }
      const known = [
        'arcsin',
        'arccos',
        'arctan',
        'asin',
        'acos',
        'atan',
        'sqrt',
        'sin',
        'cos',
        'tan',
        'log',
        'exp',
        'abs',
        'ln',
        'lg',
        'pi',
        'e',
        'x',
      ];
      if (known.includes(idStr)) {
        tokens.push({ type: 'id', value: idStr });
      } else {
        for (const char of idStr) {
          tokens.push({ type: 'id', value: char });
        }
      }
      continue;
    }
    if ('+-*/^'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }
    i++;
  }

  const expanded: Token[] = [];
  for (let idx = 0; idx < tokens.length; idx++) {
    const curr = tokens[idx];
    expanded.push(curr);
    const next = tokens[idx + 1];
    if (!next) continue;

    const currCanEndFactor =
      curr.type === 'num' ||
      curr.type === 'rparen' ||
      (curr.type === 'id' &&
        (curr.value === 'x' || curr.value === 'pi' || curr.value === 'e'));

    const nextCanStartFactor =
      next.type === 'num' || next.type === 'lparen' || next.type === 'id';

    if (currCanEndFactor && nextCanStartFactor) {
      expanded.push({ type: 'op', value: '*' });
    }
  }

  return (x: number): number => {
    let pos = 0;

    const peek = (): Token | undefined => expanded[pos];
    const consume = (): Token | undefined => expanded[pos++];

    const parseAddSub = (): number => {
      let left = parseMulDiv();
      while (
        peek()?.type === 'op' &&
        (peek()?.value === '+' || peek()?.value === '-')
      ) {
        const op = consume()!.value;
        const right = parseMulDiv();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    };

    const parseMulDiv = (): number => {
      let left = parseUnary();
      while (
        peek()?.type === 'op' &&
        (peek()?.value === '*' || peek()?.value === '/')
      ) {
        const op = consume()!.value;
        const right = parseUnary();
        left = op === '*' ? left * right : left / right;
      }
      return left;
    };

    const parseUnary = (): number => {
      if (peek()?.type === 'op' && peek()?.value === '-') {
        consume();
        return -parseUnary();
      }
      if (peek()?.type === 'op' && peek()?.value === '+') {
        consume();
        return parseUnary();
      }
      return parsePow();
    };

    const parsePow = (): number => {
      const base = parsePrimary();
      if (peek()?.type === 'op' && peek()?.value === '^') {
        consume();
        const exponent = parseUnary();
        return Math.pow(base, exponent);
      }
      return base;
    };

    const parsePrimary = (): number => {
      const tok = consume();
      if (!tok) return NaN;

      if (tok.type === 'num') return tok.value;

      if (tok.type === 'lparen') {
        const val = parseAddSub();
        if (peek()?.type === 'rparen') consume();
        return val;
      }

      if (tok.type === 'id') {
        if (tok.value === 'x') return x;
        if (tok.value === 'pi') return Math.PI;
        if (tok.value === 'e') return Math.E;

        const arg =
          peek()?.type === 'lparen'
            ? (() => {
                consume();
                const v = parseAddSub();
                if (peek()?.type === 'rparen') consume();
                return v;
              })()
            : parseUnary();

        switch (tok.value) {
          case 'sin':
            return Math.sin(arg);
          case 'cos':
            return Math.cos(arg);
          case 'tan':
            return Math.tan(arg);
          case 'asin':
          case 'arcsin':
            return Math.asin(arg);
          case 'acos':
          case 'arccos':
            return Math.acos(arg);
          case 'atan':
          case 'arctan':
            return Math.atan(arg);
          case 'sqrt':
            return Math.sqrt(arg);
          case 'ln':
            return Math.log(arg);
          case 'lg':
          case 'log':
            return Math.log10(arg);
          case 'exp':
            return Math.exp(arg);
          case 'abs':
            return Math.abs(arg);
          default:
            return NaN;
        }
      }

      return NaN;
    };

    try {
      return parseAddSub();
    } catch {
      return NaN;
    }
  };
}

function niceStep(range: number, targetTicks = 7): number {
  const rough = range / targetTicks;
  const pow10 = Math.pow(10, Math.floor(Math.log10(rough)));
  const fraction = rough / pow10;
  let niceFraction = 1;
  if (fraction <= 1) niceFraction = 1;
  else if (fraction <= 2) niceFraction = 2;
  else if (fraction <= 2.5) niceFraction = 2.5;
  else if (fraction <= 5) niceFraction = 5;
  else niceFraction = 10;
  return niceFraction * pow10;
}

function formatAxisNumber(n: number): string {
  if (Math.abs(n) < 1e-9) return '0';
  const rounded = Math.round(n * 1000) / 1000;
  return String(rounded).replace('.', ',');
}

function formatPiTick(value: number): string {
  const ratio = value / Math.PI;
  if (Math.abs(ratio) < 1e-6) return '0';
  if (Math.abs(ratio - 1) < 1e-6) return 'π';
  if (Math.abs(ratio + 1) < 1e-6) return '−π';
  if (Math.abs(ratio - 2) < 1e-6) return '2π';
  if (Math.abs(ratio + 2) < 1e-6) return '−2π';
  if (Math.abs(ratio - 0.5) < 1e-6) return 'π/2';
  if (Math.abs(ratio + 0.5) < 1e-6) return '−π/2';
  if (Math.abs(ratio - 1.5) < 1e-6) return '3π/2';
  if (Math.abs(ratio + 1.5) < 1e-6) return '−3π/2';
  return formatAxisNumber(value);
}

function renderGraph(spec: GraphFigureSpec, clipId: string) {
  const width = 468;
  const height = 296;
  const padLeft = 46;
  const padRight = 30;
  const padTop = 26;
  const padBottom = 36;

  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xMin = spec.xMin ?? -2;
  const xMax = spec.xMax ?? 6;
  const yMin = spec.yMin ?? -2;
  const yMax = spec.yMax ?? 8;

  const toSvgX = (x: number) =>
    padLeft + ((x - xMin) / (xMax - xMin)) * plotW;
  const toSvgY = (y: number) =>
    padTop + ((yMax - y) / (yMax - yMin)) * plotH;

  const compiledFunctions = (spec.functions ?? []).map((f, idx) => ({
    ...f,
    color: f.color ?? DEFAULT_COLORS[idx % DEFAULT_COLORS.length],
    evalFn: compileMathExpr(f.fn),
  }));

  const resolveBoundEvaluator = (
    ref: string | number | undefined
  ): ((x: number) => number) => {
    if (ref === undefined || ref === 0 || ref === '0') {
      return () => 0;
    }
    if (typeof ref === 'number') {
      return compiledFunctions[ref]?.evalFn ?? (() => 0);
    }
    const cleanRef = ref.trim();
    const byIdOrLabel = compiledFunctions.find(
      (f) => f.id === cleanRef || f.label === cleanRef
    );
    if (byIdOrLabel) return byIdOrLabel.evalFn;

    if (/^[a-zA-Z]\s*\(\s*x\s*\)$/.test(cleanRef) || cleanRef === 'y') {
      if (compiledFunctions[0]) return compiledFunctions[0].evalFn;
    }

    return compileMathExpr(cleanRef);
  };

  const xStep =
    spec.xStep ?? (spec.piTicks ? Math.PI / 2 : niceStep(xMax - xMin, 8));
  const xTicks: number[] = [];
  for (
    let x = Math.ceil(xMin / xStep) * xStep;
    x <= xMax + xStep * 0.01;
    x += xStep
  ) {
    xTicks.push(x);
  }

  const yStep = spec.yStep ?? niceStep(yMax - yMin, 6);
  const yTicks: number[] = [];
  for (
    let y = Math.ceil(yMin / yStep) * yStep;
    y <= yMax + yStep * 0.01;
    y += yStep
  ) {
    yTicks.push(y);
  }

  const axisX = Math.min(Math.max(0, xMin), xMax);
  const axisY = Math.min(Math.max(0, yMin), yMax);
  const svgAxisX = toSvgX(axisX);
  const svgAxisY = toSvgY(axisY);
  const hasOrigin = xMin <= 0 && xMax >= 0 && yMin <= 0 && yMax >= 0;

  return (
    <figure className="my-3 inline-block max-w-full rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full max-w-[468px] select-none"
        role="img"
        aria-label={spec.caption || 'Funktionsgraf'}
      >
        <defs>
          <clipPath id={clipId}>
            <rect x={padLeft} y={padTop} width={plotW} height={plotH} />
          </clipPath>
        </defs>

        {/* Bakgrund & tunn ram */}
        <rect
          x={padLeft}
          y={padTop}
          width={plotW}
          height={plotH}
          fill="#f8fafc"
          stroke="#cbd5e1"
          strokeWidth={1}
        />

        {/* Rutnät X */}
        {xTicks.map((t, i) => {
          const sx = toSvgX(t);
          return (
            <line
              key={`gx-${i}`}
              x1={sx}
              y1={padTop}
              x2={sx}
              y2={padTop + plotH}
              stroke="#e2e8f0"
              strokeWidth={1}
            />
          );
        })}

        {/* Rutnät Y */}
        {yTicks.map((t, i) => {
          const sy = toSvgY(t);
          return (
            <line
              key={`gy-${i}`}
              x1={padLeft}
              y1={sy}
              x2={padLeft + plotW}
              y2={sy}
              stroke="#e2e8f0"
              strokeWidth={1}
            />
          );
        })}

        {/* Klippt rityta: skuggade ytor, kurvor, segment och punkter */}
        <g clipPath={`url(#${clipId})`}>
          {(spec.shaded ?? []).map((area, idx) => {
            const upperFn = resolveBoundEvaluator(area.upper);
            const lowerFn = resolveBoundEvaluator(area.lower);
            const a = Math.min(Number(area.from), Number(area.to));
            const b = Math.max(Number(area.from), Number(area.to));
            const steps = 180;
            const upperPts: string[] = [];
            const lowerPts: string[] = [];

            for (let s = 0; s <= steps; s++) {
              const x = a + ((b - a) * s) / steps;
              const yu = upperFn(x);
              const yl = lowerFn(x);
              if (Number.isFinite(yu) && Number.isFinite(yl)) {
                upperPts.push(`${toSvgX(x).toFixed(1)},${toSvgY(yu).toFixed(1)}`);
                lowerPts.unshift(
                  `${toSvgX(x).toFixed(1)},${toSvgY(yl).toFixed(1)}`
                );
              }
            }

            if (upperPts.length < 2) return null;

            const pathD = `M ${upperPts.join(' L ')} L ${lowerPts.join(' L ')} Z`;
            const midX = (a + b) / 2;
            const midY = (upperFn(midX) + lowerFn(midX)) / 2;
            const fillColor = area.color ?? 'rgba(37, 99, 235, 0.16)';

            const leftDiff = Math.abs(upperFn(a) - lowerFn(a));
            const rightDiff = Math.abs(upperFn(b) - lowerFn(b));

            return (
              <g key={`shade-${idx}`}>
                <path
                  d={pathD}
                  fill={fillColor}
                  stroke="#2563eb"
                  strokeOpacity={0.28}
                  strokeWidth={1.1}
                />
                {area.showBounds !== false && (
                  <>
                    {leftDiff > 1e-4 && (
                      <line
                        x1={toSvgX(a)}
                        y1={toSvgY(lowerFn(a))}
                        x2={toSvgX(a)}
                        y2={toSvgY(upperFn(a))}
                        stroke="#334155"
                        strokeWidth={1.4}
                        strokeDasharray="4 3"
                      />
                    )}
                    {rightDiff > 1e-4 && (
                      <line
                        x1={toSvgX(b)}
                        y1={toSvgY(lowerFn(b))}
                        x2={toSvgX(b)}
                        y2={toSvgY(upperFn(b))}
                        stroke="#334155"
                        strokeWidth={1.4}
                        strokeDasharray="4 3"
                      />
                    )}
                  </>
                )}
                {area.label && Number.isFinite(midY) && (
                  <text
                    x={toSvgX(midX)}
                    y={toSvgY(midY)}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    style={HALO_STYLE}
                    className="fill-slate-900 text-xs font-bold"
                  >
                    {area.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Valfria sträckor / tangenter / asymptoter */}
          {(spec.segments ?? []).map((seg, idx) => {
            const x1 = toSvgX(seg.from[0]);
            const y1 = toSvgY(seg.from[1]);
            const x2 = toSvgX(seg.to[0]);
            const y2 = toSvgY(seg.to[1]);
            return (
              <g key={`seg-${idx}`}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={seg.color ?? '#475569'}
                  strokeWidth={1.7}
                  strokeDasharray={seg.dashed ? '5 4' : undefined}
                />
                {seg.label && (
                  <text
                    x={(x1 + x2) / 2 + 6}
                    y={(y1 + y2) / 2 - 6}
                    style={HALO_STYLE}
                    className="fill-slate-800 text-[11px] font-semibold"
                  >
                    {seg.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Funktionskurvor */}
          {compiledFunctions.map((fnSpec, idx) => {
            const domMin = Math.max(xMin, fnSpec.domain?.[0] ?? xMin);
            const domMax = Math.min(xMax, fnSpec.domain?.[1] ?? xMax);
            const samples = 360;
            const segments: string[] = [];
            let prevSvgY: number | null = null;

            for (let s = 0; s <= samples; s++) {
              const x = domMin + ((domMax - domMin) * s) / samples;
              const y = fnSpec.evalFn(x);
              if (!Number.isFinite(y)) {
                prevSvgY = null;
                continue;
              }
              const sx = toSvgX(x);
              const sy = toSvgY(y);
              if (prevSvgY === null || Math.abs(sy - prevSvgY) > plotH * 0.85) {
                segments.push(`M ${sx.toFixed(1)} ${sy.toFixed(1)}`);
              } else {
                segments.push(`L ${sx.toFixed(1)} ${sy.toFixed(1)}`);
              }
              prevSvgY = sy;
            }

            return (
              <path
                key={`fn-${idx}`}
                d={segments.join(' ')}
                fill="none"
                stroke={fnSpec.color}
                strokeWidth={2.35}
                strokeDasharray={fnSpec.dashed ? '6 4' : undefined}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          })}

          {/* Markerade punkter */}
          {(spec.points ?? []).map((pt, idx) => {
            const sx = toSvgX(pt.x);
            const sy = toSvgY(pt.y);
            const color = pt.color ?? '#0f172a';
            const placeLeft = pt.x > xMin + (xMax - xMin) * 0.82;
            const placeBelow = pt.y > yMin + (yMax - yMin) * 0.88;
            return (
              <g key={`pt-${idx}`}>
                <circle
                  cx={sx}
                  cy={sy}
                  r={4.2}
                  fill={pt.open ? '#ffffff' : color}
                  stroke={pt.open ? color : '#ffffff'}
                  strokeWidth={pt.open ? 2 : 1.3}
                />
                {!pt.open && (
                  <circle cx={sx} cy={sy} r={3.5} fill={color} />
                )}
                {pt.label && (
                  <text
                    x={sx + (placeLeft ? -8 : 8)}
                    y={sy + (placeBelow ? 14 : -7)}
                    textAnchor={placeLeft ? 'end' : 'start'}
                    style={HALO_STYLE}
                    className="fill-slate-900 text-[11px] font-semibold"
                  >
                    {pt.label}
                  </text>
                )}
              </g>
            );
          })}
        </g>

        {/* Koordinataxlar */}
        <line
          x1={padLeft}
          y1={svgAxisY}
          x2={padLeft + plotW + 8}
          y2={svgAxisY}
          stroke="#1e293b"
          strokeWidth={1.65}
        />
        <polygon
          points={`${padLeft + plotW + 11},${svgAxisY} ${padLeft + plotW + 3},${svgAxisY - 3.6} ${padLeft + plotW + 3},${svgAxisY + 3.6}`}
          fill="#1e293b"
        />
        <text
          x={padLeft + plotW + 14}
          y={svgAxisY + 4}
          className="fill-slate-900 text-xs font-bold italic"
        >
          {spec.xLabel ?? 'x'}
        </text>

        <line
          x1={svgAxisX}
          y1={padTop + plotH}
          x2={svgAxisX}
          y2={padTop - 8}
          stroke="#1e293b"
          strokeWidth={1.65}
        />
        <polygon
          points={`${svgAxisX},${padTop - 11} ${svgAxisX - 3.6},${padTop - 3} ${svgAxisX + 3.6},${padTop - 3}`}
          fill="#1e293b"
        />
        <text
          x={svgAxisX + 7}
          y={padTop - 4}
          className="fill-slate-900 text-xs font-bold italic"
        >
          {spec.yLabel ?? 'y'}
        </text>

        {/* Origo 0 */}
        {hasOrigin && (
          <text
            x={svgAxisX - 6}
            y={svgAxisY + 14}
            textAnchor="end"
            style={HALO_STYLE}
            className="fill-slate-600 text-[10px] font-medium"
          >
            0
          </text>
        )}

        {/* Gradering längs X-axel */}
        {xTicks.map((t, i) => {
          if (Math.abs(t - axisX) < 1e-6) return null;
          const sx = toSvgX(t);
          const label = spec.piTicks ? formatPiTick(t) : formatAxisNumber(t);
          return (
            <g key={`xt-${i}`}>
              <line
                x1={sx}
                y1={svgAxisY - 3.5}
                x2={sx}
                y2={svgAxisY + 3.5}
                stroke="#1e293b"
                strokeWidth={1.25}
              />
              <text
                x={sx}
                y={Math.min(padTop + plotH + 15, svgAxisY + 16)}
                textAnchor="middle"
                style={HALO_STYLE}
                className="fill-slate-700 text-[10px] font-medium"
              >
                {label}
              </text>
            </g>
          );
        })}

        {/* Gradering längs Y-axel */}
        {yTicks.map((t, i) => {
          if (Math.abs(t - axisY) < 1e-6) return null;
          const sy = toSvgY(t);
          return (
            <g key={`yt-${i}`}>
              <line
                x1={svgAxisX - 3.5}
                y1={sy}
                x2={svgAxisX + 3.5}
                y2={sy}
                stroke="#1e293b"
                strokeWidth={1.25}
              />
              <text
                x={Math.max(padLeft - 6, svgAxisX - 7)}
                y={sy + 3.5}
                textAnchor="end"
                style={HALO_STYLE}
                className="fill-slate-700 text-[10px] font-medium"
              >
                {formatAxisNumber(t)}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Teckenförklaring för funktioner */}
      {compiledFunctions.some((f) => f.label) && (
        <div className="mt-1.5 flex flex-wrap gap-3 border-t border-slate-100 pt-1.5 text-xs">
          {compiledFunctions.map(
            (f, idx) =>
              f.label && (
                <span
                  key={`leg-${idx}`}
                  className="inline-flex items-center gap-1.5 font-medium text-slate-700"
                >
                  <span
                    className="inline-block h-2.5 w-4 rounded-xs"
                    style={{
                      backgroundColor: f.dashed ? 'transparent' : f.color,
                      borderTop: f.dashed
                        ? `2.5px dashed ${f.color}`
                        : undefined,
                    }}
                  />
                  <span>{f.label}</span>
                </span>
              )
          )}
        </div>
      )}

      {spec.caption && (
        <figcaption className="mt-1 text-center text-[11px] text-slate-500">
          {spec.caption}
        </figcaption>
      )}
    </figure>
  );
}

function drawRightAngleCorner(
  vertex: [number, number],
  dir1: [number, number],
  dir2: [number, number],
  size = 14,
  color = '#2563eb'
) {
  const p1: [number, number] = [
    vertex[0] + dir1[0] * size,
    vertex[1] + dir1[1] * size,
  ];
  const p2: [number, number] = [
    vertex[0] + (dir1[0] + dir2[0]) * size,
    vertex[1] + (dir1[1] + dir2[1]) * size,
  ];
  const p3: [number, number] = [
    vertex[0] + dir2[0] * size,
    vertex[1] + dir2[1] * size,
  ];
  const dotX = vertex[0] + (dir1[0] + dir2[0]) * (size / 2);
  const dotY = vertex[1] + (dir1[1] + dir2[1]) * (size / 2);

  return (
    <g>
      <polygon
        points={`${vertex[0]},${vertex[1]} ${p1[0]},${p1[1]} ${p2[0]},${p2[1]} ${p3[0]},${p3[1]}`}
        fill="rgba(37, 99, 235, 0.08)"
      />
      <polyline
        points={`${p1[0]},${p1[1]} ${p2[0]},${p2[1]} ${p3[0]},${p3[1]}`}
        fill="none"
        stroke={color}
        strokeWidth={1.65}
      />
      <circle cx={dotX} cy={dotY} r={1.6} fill={color} />
    </g>
  );
}

function renderTriangle(spec: TriangleFigureSpec) {
  const width = 420;
  const height = 276;
  const pad = 50;

  let rawPts: [[number, number], [number, number], [number, number]];
  if (spec.vertices) {
    rawPts = spec.vertices;
  } else if (spec.sas) {
    const { b, c, angleA } = spec.sas;
    const rad = (angleA * Math.PI) / 180;
    rawPts = [
      [0, 0],
      [c, 0],
      [b * Math.cos(rad), b * Math.sin(rad)],
    ];
  } else {
    const [a, b, c] = spec.sides ?? [6, 5, 7];
    const cosA = Math.min(1, Math.max(-1, (b * b + c * c - a * a) / (2 * b * c)));
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    rawPts = [
      [0, 0],
      [c, 0],
      [b * cosA, b * sinA],
    ];
  }

  const flipped = rawPts.map(([x, y]) => [x, -y] as [number, number]);
  const xs = flipped.map((p) => p[0]);
  const ys = flipped.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const spanX = Math.max(1e-6, maxX - minX);
  const spanY = Math.max(1e-6, maxY - minY);
  const scale = Math.min((width - 2 * pad) / spanX, (height - 2 * pad) / spanY);

  const offsetX = (width - spanX * scale) / 2 - minX * scale;
  const offsetY = (height - spanY * scale) / 2 - minY * scale;

  const [A, B, C] = flipped.map(
    ([x, y]) => [x * scale + offsetX, y * scale + offsetY] as [number, number]
  );
  const centroid: [number, number] = [
    (A[0] + B[0] + C[0]) / 3,
    (A[1] + B[1] + C[1]) / 3,
  ];

  const getOutwardVertexPos = (
    P: [number, number],
    Q1: [number, number],
    Q2: [number, number],
    dist = 18
  ): [number, number] => {
    const u1x = Q1[0] - P[0];
    const u1y = Q1[1] - P[1];
    const l1 = Math.hypot(u1x, u1y) || 1;
    const u2x = Q2[0] - P[0];
    const u2y = Q2[1] - P[1];
    const l2 = Math.hypot(u2x, u2y) || 1;

    let bx = -(u1x / l1 + u2x / l2);
    let by = -(u1y / l1 + u2y / l2);
    const bLen = Math.hypot(bx, by);
    if (bLen < 1e-4) {
      bx = P[0] - centroid[0];
      by = P[1] - centroid[1];
    }
    const norm = Math.hypot(bx, by) || 1;
    return [P[0] + (bx / norm) * dist, P[1] + (by / norm) * dist];
  };

  const getOutwardEdgeMid = (
    P1: [number, number],
    P2: [number, number],
    dist = 17
  ): [number, number] => {
    const mx = (P1[0] + P2[0]) / 2;
    const my = (P1[1] + P2[1]) / 2;
    const ex = P2[0] - P1[0];
    const ey = P2[1] - P1[1];
    const len = Math.hypot(ex, ey) || 1;
    let nx = -ey / len;
    let ny = ex / len;
    if (
      (mx + nx * 10 - centroid[0]) ** 2 + (my + ny * 10 - centroid[1]) ** 2 <
      (mx - nx * 10 - centroid[0]) ** 2 + (my - ny * 10 - centroid[1]) ** 2
    ) {
      nx = -nx;
      ny = -ny;
    }
    return [mx + nx * dist, my + ny * dist];
  };

  const renderEdgeTicks = (
    P1: [number, number],
    P2: [number, number],
    count?: number
  ) => {
    if (!count || count <= 0) return null;
    const mx = (P1[0] + P2[0]) / 2;
    const my = (P1[1] + P2[1]) / 2;
    const ex = P2[0] - P1[0];
    const ey = P2[1] - P1[1];
    const len = Math.hypot(ex, ey) || 1;
    const tx = ex / len;
    const ty = ey / len;
    const nx = -ty;
    const ny = tx;
    const tickHalf = 5.5;
    const spacing = 4.5;

    const offsets =
      count === 1
        ? [0]
        : count === 2
          ? [-spacing / 2, spacing / 2]
          : [-spacing, 0, spacing];

    return (
      <g>
        {offsets.map((off, i) => {
          const cx = mx + tx * off;
          const cy = my + ty * off;
          return (
            <line
              key={i}
              x1={cx - nx * tickHalf}
              y1={cy - ny * tickHalf}
              x2={cx + nx * tickHalf}
              y2={cy + ny * tickHalf}
              stroke="#0f172a"
              strokeWidth={1.7}
              strokeLinecap="round"
            />
          );
        })}
      </g>
    );
  };

  const vertexMap: Record<
    'A' | 'B' | 'C',
    { P: [number, number]; Q1: [number, number]; Q2: [number, number] }
  > = {
    A: { P: A, Q1: B, Q2: C },
    B: { P: B, Q1: C, Q2: A },
    C: { P: C, Q1: A, Q2: B },
  };

  let nonRightCounter = 0;

  const renderAngle = (ang: TriangleAngleSpec, idx: number) => {
    const { P, Q1, Q2 } = vertexMap[ang.vertex];
    const u1x = Q1[0] - P[0];
    const u1y = Q1[1] - P[1];
    const l1 = Math.hypot(u1x, u1y) || 1;
    const v1: [number, number] = [u1x / l1, u1y / l1];

    const u2x = Q2[0] - P[0];
    const u2y = Q2[1] - P[1];
    const l2 = Math.hypot(u2x, u2y) || 1;
    const v2: [number, number] = [u2x / l2, u2y / l2];

    const dot = Math.min(1, Math.max(-1, v1[0] * v2[0] + v1[1] * v2[1]));
    const interiorRad = Math.acos(dot);
    const isRight =
      ang.right ||
      ang.label === '90°' ||
      Math.abs(interiorRad - Math.PI / 2) < 0.03;

    const color = ang.color ?? '#2563eb';

    if (isRight) {
      return (
        <g key={`ang-${idx}`}>
          {drawRightAngleCorner(P, v1, v2, 14, color)}
        </g>
      );
    }

    const arcIndex = nonRightCounter++;
    const halfAngle = Math.max(0.08, interiorRad / 2);

    const desiredR =
      interiorRad < 0.65 ? Math.min(44, 13 / Math.sin(halfAngle)) : 27;
    const r = Math.max(16, Math.min(desiredR, l1 * 0.46, l2 * 0.46));

    const startPt: [number, number] = [P[0] + v1[0] * r, P[1] + v1[1] * r];
    const endPt: [number, number] = [P[0] + v2[0] * r, P[1] + v2[1] * r];
    const cross = v1[0] * v2[1] - v1[1] * v2[0];
    const sweepFlag = cross >= 0 ? 1 : 0;

    const r2 = r - 3.8;
    const startPt2: [number, number] = [P[0] + v1[0] * r2, P[1] + v1[1] * r2];
    const endPt2: [number, number] = [P[0] + v2[0] * r2, P[1] + v2[1] * r2];

    const bx = v1[0] + v2[0];
    const by = v1[1] + v2[1];
    const bLen = Math.hypot(bx, by) || 1;
    const bDir: [number, number] = [bx / bLen, by / bLen];

    const labelStr = ang.label ?? '';
    const estHalfWidth = Math.max(9, labelStr.length * 3.8);
    const minClearanceDist =
      interiorRad < Math.PI * 0.75
        ? estHalfWidth / Math.tan(halfAngle) + 6
        : r + 14;
    const maxInsideDist = Math.min(l1, l2) * 0.66;
    const labelDist = Math.max(
      r + 14,
      Math.min(minClearanceDist, maxInsideDist)
    );

    const needsLeader =
      Boolean(labelStr) && interiorRad < 0.44 && minClearanceDist > maxInsideDist;

    const arcMidPt: [number, number] = [
      P[0] + bDir[0] * r,
      P[1] + bDir[1] * r,
    ];
    const labelPos: [number, number] = needsLeader
      ? [P[0] - bDir[0] * 26, P[1] - bDir[1] * 26]
      : [P[0] + bDir[0] * labelDist, P[1] + bDir[1] * labelDist];

    return (
      <g key={`ang-${idx}`}>
        <path
          d={`M ${P[0]} ${P[1]} L ${startPt[0]} ${startPt[1]} A ${r} ${r} 0 0 ${sweepFlag} ${endPt[0]} ${endPt[1]} Z`}
          fill="rgba(37, 99, 235, 0.11)"
        />
        <path
          d={`M ${startPt[0]} ${startPt[1]} A ${r} ${r} 0 0 ${sweepFlag} ${endPt[0]} ${endPt[1]}`}
          fill="none"
          stroke={color}
          strokeWidth={1.8}
        />
        {arcIndex === 1 && r2 > 11 && (
          <path
            d={`M ${startPt2[0]} ${startPt2[1]} A ${r2} ${r2} 0 0 ${sweepFlag} ${endPt2[0]} ${endPt2[1]}`}
            fill="none"
            stroke={color}
            strokeWidth={1.4}
          />
        )}
        {needsLeader && (
          <line
            x1={arcMidPt[0]}
            y1={arcMidPt[1]}
            x2={labelPos[0]}
            y2={labelPos[1]}
            stroke={color}
            strokeWidth={1.1}
            strokeDasharray="2.5 2"
          />
        )}
        {labelStr && (
          <text
            x={labelPos[0]}
            y={labelPos[1]}
            textAnchor="middle"
            dominantBaseline="middle"
            style={HALO_STYLE}
            className="fill-blue-950 text-xs font-bold"
          >
            {labelStr}
          </text>
        )}
      </g>
    );
  };

  let altitudeCoords: {
    foot: [number, number];
    t: number;
    dirAB: [number, number];
    dirFC: [number, number];
    labelPos: [number, number];
  } | null = null;

  if (spec.altitude) {
    const abx = B[0] - A[0];
    const aby = B[1] - A[1];
    const len = Math.hypot(abx, aby) || 1;
    const lenSq = len * len;
    const t = ((C[0] - A[0]) * abx + (C[1] - A[1]) * aby) / lenSq;
    const foot: [number, number] = [A[0] + t * abx, A[1] + t * aby];

    const dirAB: [number, number] =
      t > 0.5 ? [-abx / len, -aby / len] : [abx / len, aby / len];
    const fcx = C[0] - foot[0];
    const fcy = C[1] - foot[1];
    const fcLen = Math.hypot(fcx, fcy) || 1;
    const dirFC: [number, number] = [fcx / fcLen, fcy / fcLen];

    const labelSide = t > 0.5 ? 1 : -1;
    const perpX = -dirFC[1] * labelSide;
    const perpY = dirFC[0] * labelSide;

    altitudeCoords = {
      foot,
      t,
      dirAB,
      dirFC,
      labelPos: [
        (C[0] + foot[0]) / 2 + perpX * 12,
        (C[1] + foot[1]) / 2 + perpY * 12,
      ],
    };
  }

  const posA = getOutwardVertexPos(A, B, C);
  const posB = getOutwardVertexPos(B, A, C);
  const posC = getOutwardVertexPos(C, A, B);

  const midSideA = getOutwardEdgeMid(B, C);
  const midSideB = getOutwardEdgeMid(A, C);
  const midSideC = getOutwardEdgeMid(A, B);

  return (
    <figure className="my-3 inline-block max-w-full rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full max-w-[420px] select-none"
        role="img"
        aria-label={spec.caption || 'Geometrisk triangel'}
      >
        {(spec.angles ?? []).map((ang, idx) => renderAngle(ang, idx))}

        {altitudeCoords && (
          <g>
            {altitudeCoords.t < 0 && (
              <line
                x1={A[0]}
                y1={A[1]}
                x2={altitudeCoords.foot[0]}
                y2={altitudeCoords.foot[1]}
                stroke="#94a3b8"
                strokeWidth={1.3}
                strokeDasharray="4 3"
              />
            )}
            {altitudeCoords.t > 1 && (
              <line
                x1={B[0]}
                y1={B[1]}
                x2={altitudeCoords.foot[0]}
                y2={altitudeCoords.foot[1]}
                stroke="#94a3b8"
                strokeWidth={1.3}
                strokeDasharray="4 3"
              />
            )}
            {drawRightAngleCorner(
              altitudeCoords.foot,
              altitudeCoords.dirAB,
              altitudeCoords.dirFC,
              10,
              '#64748b'
            )}
            <line
              x1={C[0]}
              y1={C[1]}
              x2={altitudeCoords.foot[0]}
              y2={altitudeCoords.foot[1]}
              stroke="#475569"
              strokeWidth={1.5}
              strokeDasharray="5 4"
            />
            {spec.altitude?.label && (
              <text
                x={altitudeCoords.labelPos[0]}
                y={altitudeCoords.labelPos[1]}
                textAnchor="middle"
                dominantBaseline="middle"
                style={HALO_STYLE}
                className="fill-slate-800 text-xs font-semibold italic"
              >
                {spec.altitude.label}
              </text>
            )}
          </g>
        )}

        <polygon
          points={`${A[0]},${A[1]} ${B[0]},${B[1]} ${C[0]},${C[1]}`}
          fill="rgba(241, 245, 249, 0.42)"
          stroke="#0f172a"
          strokeWidth={2.2}
          strokeLinejoin="round"
        />

        {renderEdgeTicks(B, C, spec.sideTicks?.a)}
        {renderEdgeTicks(A, C, spec.sideTicks?.b)}
        {renderEdgeTicks(A, B, spec.sideTicks?.c)}

        {[A, B, C].map((pt, i) => (
          <circle key={`vdot-${i}`} cx={pt[0]} cy={pt[1]} r={2.2} fill="#0f172a" />
        ))}

        {spec.vertexLabels?.A !== '' && (
          <text
            x={posA[0]}
            y={posA[1]}
            textAnchor="middle"
            dominantBaseline="middle"
            style={HALO_STYLE}
            className="fill-slate-900 text-xs font-bold"
          >
            {spec.vertexLabels?.A ?? 'A'}
          </text>
        )}
        {spec.vertexLabels?.B !== '' && (
          <text
            x={posB[0]}
            y={posB[1]}
            textAnchor="middle"
            dominantBaseline="middle"
            style={HALO_STYLE}
            className="fill-slate-900 text-xs font-bold"
          >
            {spec.vertexLabels?.B ?? 'B'}
          </text>
        )}
        {spec.vertexLabels?.C !== '' && (
          <text
            x={posC[0]}
            y={posC[1]}
            textAnchor="middle"
            dominantBaseline="middle"
            style={HALO_STYLE}
            className="fill-slate-900 text-xs font-bold"
          >
            {spec.vertexLabels?.C ?? 'C'}
          </text>
        )}

        {spec.sideLabels?.a && (
          <text
            x={midSideA[0]}
            y={midSideA[1]}
            textAnchor="middle"
            dominantBaseline="middle"
            style={HALO_STYLE}
            className="fill-slate-800 text-xs font-semibold"
          >
            {spec.sideLabels.a}
          </text>
        )}
        {spec.sideLabels?.b && (
          <text
            x={midSideB[0]}
            y={midSideB[1]}
            textAnchor="middle"
            dominantBaseline="middle"
            style={HALO_STYLE}
            className="fill-slate-800 text-xs font-semibold"
          >
            {spec.sideLabels.b}
          </text>
        )}
        {spec.sideLabels?.c && (
          <text
            x={midSideC[0]}
            y={midSideC[1]}
            textAnchor="middle"
            dominantBaseline="middle"
            style={HALO_STYLE}
            className="fill-slate-800 text-xs font-semibold"
          >
            {spec.sideLabels.c}
          </text>
        )}
      </svg>

      {spec.caption && (
        <figcaption className="mt-1 text-center text-[11px] text-slate-500">
          {spec.caption}
        </figcaption>
      )}
    </figure>
  );
}

function renderUnitCircle(spec: UnitCircleFigureSpec) {
  const size = 282;
  const cx = size / 2;
  const cy = size / 2;
  const R = 94;

  const rad = (spec.angleDeg * Math.PI) / 180;
  const px = cx + R * Math.cos(rad);
  const py = cy - R * Math.sin(rad);

  const arcR = 27;
  const ax = cx + arcR * Math.cos(rad);
  const ay = cy - arcR * Math.sin(rad);
  const largeArc = Math.abs(spec.angleDeg) > 180 ? 1 : 0;
  const sweep = spec.angleDeg >= 0 ? 0 : 1;

  const halfRad = rad / 2;
  const lx = cx + (arcR + 17) * Math.cos(halfRad);
  const ly = cy - (arcR + 17) * Math.sin(halfRad);

  return (
    <figure className="my-3 inline-block max-w-full rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="h-auto w-full max-w-[282px] select-none"
        role="img"
        aria-label={spec.caption || 'Enhetscirkeln'}
      >
        <line
          x1={16}
          y1={cy}
          x2={size - 16}
          y2={cy}
          stroke="#475569"
          strokeWidth={1.4}
        />
        <polygon
          points={`${size - 12},${cy} ${size - 19},${cy - 3} ${size - 19},${cy + 3}`}
          fill="#475569"
        />
        <line
          x1={cx}
          y1={size - 16}
          x2={cx}
          y2={16}
          stroke="#475569"
          strokeWidth={1.4}
        />
        <polygon
          points={`${cx},12 ${cx - 3},19 ${cx + 3},19`}
          fill="#475569"
        />

        <circle
          cx={cx}
          cy={cy}
          r={R}
          fill="none"
          stroke="#0f172a"
          strokeWidth={1.85}
        />

        {spec.showProjections !== false && (
          <>
            <line
              x1={px}
              y1={py}
              x2={px}
              y2={cy}
              stroke="#64748b"
              strokeWidth={1.35}
              strokeDasharray="4 3"
            />
            <line
              x1={px}
              y1={py}
              x2={cx}
              y2={py}
              stroke="#64748b"
              strokeWidth={1.35}
              strokeDasharray="4 3"
            />
          </>
        )}

        <path
          d={`M ${cx} ${cy} L ${cx + arcR} ${cy} A ${arcR} ${arcR} 0 ${largeArc} ${sweep} ${ax} ${ay} Z`}
          fill="rgba(37, 99, 235, 0.11)"
        />
        <path
          d={`M ${cx + arcR} ${cy} A ${arcR} ${arcR} 0 ${largeArc} ${sweep} ${ax} ${ay}`}
          fill="none"
          stroke="#2563eb"
          strokeWidth={1.8}
        />
        <text
          x={lx}
          y={ly}
          textAnchor="middle"
          dominantBaseline="middle"
          style={HALO_STYLE}
          className="fill-blue-950 text-xs font-bold"
        >
          {spec.angleLabel ?? `${spec.angleDeg}°`}
        </text>

        <line
          x1={cx}
          y1={cy}
          x2={px}
          y2={py}
          stroke="#2563eb"
          strokeWidth={2.2}
        />
        <circle cx={cx} cy={cy} r={2.5} fill="#0f172a" />
        <circle
          cx={px}
          cy={py}
          r={4.2}
          fill="#dc2626"
          stroke="#ffffff"
          strokeWidth={1.3}
        />

        {spec.pointLabel && (
          <text
            x={px + (Math.cos(rad) >= 0 ? 8 : -8)}
            y={py + (Math.sin(rad) >= 0 ? -8 : 14)}
            textAnchor={Math.cos(rad) >= 0 ? 'start' : 'end'}
            style={HALO_STYLE}
            className="fill-slate-900 text-xs font-bold"
          >
            {spec.pointLabel}
          </text>
        )}

        <text
          x={cx + R + 5}
          y={cy + 13}
          style={HALO_STYLE}
          className="fill-slate-600 text-[10px] font-medium"
        >
          1
        </text>
        <text
          x={cx - R - 13}
          y={cy + 13}
          style={HALO_STYLE}
          className="fill-slate-600 text-[10px] font-medium"
        >
          −1
        </text>
        <text
          x={cx + 5}
          y={cy - R - 4}
          style={HALO_STYLE}
          className="fill-slate-600 text-[10px] font-medium"
        >
          1
        </text>
        <text
          x={cx + 5}
          y={cy + R + 11}
          style={HALO_STYLE}
          className="fill-slate-600 text-[10px] font-medium"
        >
          −1
        </text>
      </svg>

      {spec.caption && (
        <figcaption className="mt-1 text-center text-[11px] text-slate-500">
          {spec.caption}
        </figcaption>
      )}
    </figure>
  );
}

export default function TaskFigure({ rawJson }: { rawJson: string }) {
  const clipId = useMemo(
    () => `graph-clip-${Math.random().toString(36).slice(2, 9)}`,
    []
  );

  const parsed = useMemo(() => {
    const cleaned = rawJson
      .trim()
      .replace(/^```(?:figur(?:e)?|json)?\s*/i, '')
      .replace(/```\s*$/, '')
      .replace(/,\s*([}\]])/g, '$1')
      .trim();

    let rawObj: unknown;
    try {
      rawObj = JSON.parse(cleaned);
    } catch {
      try {
        const escaped = cleaned.replace(/\\(?!["\\/bfnrtu])/g, '\\\\');
        rawObj = JSON.parse(escaped);
      } catch (err) {
        return {
          spec: null,
          error: err instanceof Error ? err.message : 'Ogiltigt figurformat',
        };
      }
    }

    const normalized = normalizeFigureSpec(rawObj);
    if (!normalized) {
      return {
        spec: null,
        error: 'Okänd figurtyp i ```figur-blocket.',
      };
    }

    return { spec: normalized, error: null };
  }, [rawJson]);

  if (parsed.error || !parsed.spec) {
    return (
      <div className="my-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
        <strong>Kunde inte rita figur:</strong> {parsed.error}
      </div>
    );
  }

  if (parsed.spec.type === 'graph') {
    return renderGraph(parsed.spec, clipId);
  }
  if (parsed.spec.type === 'triangle') {
    return renderTriangle(parsed.spec);
  }
  if (parsed.spec.type === 'unit-circle') {
    return renderUnitCircle(parsed.spec);
  }

  return null;
}