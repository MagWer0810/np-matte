import React, { useRef, useState } from 'react';
import { Calculator, X } from 'lucide-react';
// ============================================================================
// INBYGGD MINIRÄKNARE (FÖR UPPGIFTER MED DIGITALA VERKTYG)
// ============================================================================

export function formatCalculatorNumber(num: number): string {
    if (!Number.isFinite(num)) return '';
    if (Object.is(num, -0) || num === 0) return '0';
    const rounded = Number(num.toPrecision(12));
    return String(rounded).replace('.', ',');
  }
  
  export function evaluateCalculatorExpression(
    rawExpr: string,
    angleMode: 'DEG' | 'RAD',
    lastAns: number | null
  ): number | null {
    let prepared = rawExpr
      .trim()
      .replace(/(\d),(\d)/g, '$1.$2')
      .replace(/,/g, '.')
      .replace(/·|×/g, '*')
      .replace(/÷/g, '/')
      .replace(/−|–/g, '-')
      .replace(/²/g, '^2')
      .replace(/³/g, '^3')
      .replace(/√\(/g, 'sqrt(')
      .replace(/√(\d+(?:\.\d+)?)/g, 'sqrt($1)')
      .replace(/π/g, 'pi')
      .replace(/\s+/g, '');
  
    if (!prepared) return null;
  
    let openCount = 0;
    for (const ch of prepared) {
      if (ch === '(') openCount++;
      else if (ch === ')') openCount--;
    }
    if (openCount < 0) return null;
    if (openCount > 0) {
      prepared += ')'.repeat(openCount);
    }
  
    let pos = 0;
  
    const canStartImplicitFactor = (idx: number): boolean => {
      if (idx >= prepared.length) return false;
      const ch = prepared[idx];
      return ch === '(' || /[a-zA-Z]/.test(ch);
    };
  
    const parseExpression = (): number => {
      let left = parseTerm();
      while (pos < prepared.length) {
        const ch = prepared[pos];
        if (ch === '+') {
          pos++;
          left += parseTerm();
        } else if (ch === '-') {
          pos++;
          left -= parseTerm();
        } else {
          break;
        }
      }
      return left;
    };
  
    const parseTerm = (): number => {
      let left = parseUnary();
      while (pos < prepared.length) {
        const ch = prepared[pos];
        if (ch === '*') {
          pos++;
          left *= parseUnary();
        } else if (ch === '/') {
          pos++;
          const right = parseUnary();
          if (right === 0) return Number.NaN;
          left /= right;
        } else if (canStartImplicitFactor(pos)) {
            const prevPos = pos;
            left *= parseUnary();
            if (pos === prevPos) return Number.NaN;
          } else {
          break;
        }
      }
      return left;
    };
  
    const parseUnary = (): number => {
      if (prepared[pos] === '+') {
        pos++;
        return parseUnary();
      }
      if (prepared[pos] === '-') {
        pos++;
        return -parseUnary();
      }
      return parsePower();
    };
  
    const parsePower = (): number => {
      const base = parsePrimary();
      if (pos < prepared.length && prepared[pos] === '^') {
        pos++;
        const exp = parseUnary();
        return Math.pow(base, exp);
      }
      return base;
    };
  
    const calcFnPrefixes = [
      'arcsin(',
      'arccos(',
      'arctan(',
      'asin(',
      'acos(',
      'atan(',
      'sqrt(',
      'abs(',
      'sin(',
      'cos(',
      'tan(',
      'ln(',
      'lg(',
      'log(',
    ] as const;
  
    const parsePrimary = (): number => {
      const rest = prepared.slice(pos).toLowerCase();
  
      if (
        rest.startsWith('pi') &&
        (pos + 2 >= prepared.length || !/[a-zA-Z]/.test(prepared[pos + 2]))
      ) {
        pos += 2;
        return Math.PI;
      }
  
      if (
        rest.startsWith('ans') &&
        (pos + 3 >= prepared.length || !/[a-zA-Z]/.test(prepared[pos + 3]))
      ) {
        pos += 3;
        return lastAns !== null && Number.isFinite(lastAns) ? lastAns : Number.NaN;
      }
  
      for (const fnPrefix of calcFnPrefixes) {
        if (rest.startsWith(fnPrefix)) {
          pos += fnPrefix.length;
          const inner = parseExpression();
          if (prepared[pos] !== ')') return Number.NaN;
          pos++;
          switch (fnPrefix) {
            case 'arcsin(':
            case 'asin(': {
              const rad = Math.asin(inner);
              return angleMode === 'DEG' ? (rad * 180) / Math.PI : rad;
            }
            case 'arccos(':
            case 'acos(': {
              const rad = Math.acos(inner);
              return angleMode === 'DEG' ? (rad * 180) / Math.PI : rad;
            }
            case 'arctan(':
            case 'atan(': {
              const rad = Math.atan(inner);
              return angleMode === 'DEG' ? (rad * 180) / Math.PI : rad;
            }
            case 'sqrt(':
              return Math.sqrt(inner);
            case 'abs(':
              return Math.abs(inner);
            case 'sin(': {
              const rad = angleMode === 'DEG' ? (inner * Math.PI) / 180 : inner;
              const s = Math.sin(rad);
              return Math.abs(s) < 1e-14 ? 0 : s;
            }
            case 'cos(': {
              const rad = angleMode === 'DEG' ? (inner * Math.PI) / 180 : inner;
              const c = Math.cos(rad);
              return Math.abs(c) < 1e-14 ? 0 : c;
            }
            case 'tan(': {
              const rad = angleMode === 'DEG' ? (inner * Math.PI) / 180 : inner;
              const c = Math.cos(rad);
              if (Math.abs(c) < 1e-14) return Number.NaN;
              const s = Math.sin(rad);
              return Math.abs(s) < 1e-14 ? 0 : s / c;
            }
            case 'ln(':
              return Math.log(inner);
            case 'lg(':
            case 'log(':
              return Math.log10(inner);
          }
        }
      }
  
      if (prepared[pos] === '(') {
        pos++;
        const inner = parseExpression();
        if (prepared[pos] !== ')') return Number.NaN;
        pos++;
        return inner;
      }
  
      const numMatch = prepared.slice(pos).match(/^\d+(?:\.\d+)?/);
      if (numMatch) {
        pos += numMatch[0].length;
        return Number(numMatch[0]);
      }
  
      if (
        (prepared[pos] === 'e' || prepared[pos] === 'E') &&
        (pos + 1 >= prepared.length || !/[a-zA-Z]/.test(prepared[pos + 1]))
      ) {
        pos += 1;
        return Math.E;
      }
  
      return Number.NaN;
    };
  
    const result = parseExpression();
    if (pos !== prepared.length || !Number.isFinite(result)) {
      return null;
    }
    return result;
  }
  
  export default function ScientificCalculatorPanel({
    onClose,
    onInsertToScratchpad,
    onUseAsAnswer,
  }: {
    onClose: () => void;
    onInsertToScratchpad?: (line: string) => void;
    onUseAsAnswer?: (value: string) => void;
  }) {
    const [expr, setExpr] = useState('');
    const [resultText, setResultText] = useState('');
    const [errorText, setErrorText] = useState('');
    const [lastAns, setLastAns] = useState<number | null>(null);
    const [angleMode, setAngleMode] = useState<'DEG' | 'RAD'>('DEG');
    const [history, setHistory] = useState<
      Array<{ expr: string; result: string }>
    >([]);
    const inputRef = useRef<HTMLInputElement | null>(null);
  
    const insertToken = (token: string) => {
      setErrorText('');
      const el = inputRef.current;
      if (!el) {
        setExpr((prev) => `${prev}${token}`);
        return;
      }
      const start = el.selectionStart ?? expr.length;
      const end = el.selectionEnd ?? expr.length;
      const next = expr.slice(0, start) + token + expr.slice(end);
      setExpr(next);
      setTimeout(() => {
        el.focus();
        const pos = start + token.length;
        el.setSelectionRange(pos, pos);
      }, 0);
    };
  
    const handleBackspace = () => {
      setErrorText('');
      const el = inputRef.current;
      if (!el) {
        setExpr((prev) => prev.slice(0, -1));
        return;
      }
      const start = el.selectionStart ?? expr.length;
      const end = el.selectionEnd ?? expr.length;
      if (start !== end) {
        const next = expr.slice(0, start) + expr.slice(end);
        setExpr(next);
        setTimeout(() => {
          el.focus();
          el.setSelectionRange(start, start);
        }, 0);
      } else if (start > 0) {
        const next = expr.slice(0, start - 1) + expr.slice(start);
        setExpr(next);
        setTimeout(() => {
          el.focus();
          el.setSelectionRange(start - 1, start - 1);
        }, 0);
      }
    };
  
    const handleClear = () => {
      setExpr('');
      setResultText('');
      setErrorText('');
      inputRef.current?.focus();
    };
  
    const handleEvaluate = (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      const trimmed = expr.trim();
      if (!trimmed) return;
  
      const val = evaluateCalculatorExpression(trimmed, angleMode, lastAns);
      if (val === null) {
        setErrorText('Ogiltigt uttryck');
        setResultText('');
        return;
      }
  
      const formatted = formatCalculatorNumber(val);
      setResultText(formatted);
      setErrorText('');
      setLastAns(val);
      setHistory((prev) => [{ expr: trimmed, result: formatted }, ...prev].slice(0, 4));
    };
  
    const sciButtons: Array<{ label: string; token: string; title?: string }> = [
      { label: 'sin', token: 'sin(', title: 'Sinus' },
      { label: 'cos', token: 'cos(', title: 'Cosinus' },
      { label: 'tan', token: 'tan(', title: 'Tangens' },
      { label: '√', token: '√(', title: 'Kvadratrot' },
      { label: 'x²', token: '^2', title: 'Upphöjt till 2' },
      { label: 'xʸ', token: '^', title: 'Potens' },
      { label: 'ln', token: 'ln(', title: 'Naturliga logaritmen' },
      { label: 'lg', token: 'lg(', title: 'Tiologaritmen' },
      { label: 'π', token: 'π', title: 'Pi' },
      { label: 'e', token: 'e', title: 'Eulers tal e' },
    ];
  
    const mainButtons: Array<{
      label: string;
      action: () => void;
      variant?: 'num' | 'op' | 'danger';
    }> = [
      { label: '(', action: () => insertToken('('), variant: 'op' },
      { label: ')', action: () => insertToken(')'), variant: 'op' },
      { label: 'DEL', action: handleBackspace, variant: 'danger' },
      { label: 'AC', action: handleClear, variant: 'danger' },
      { label: '7', action: () => insertToken('7'), variant: 'num' },
      { label: '8', action: () => insertToken('8'), variant: 'num' },
      { label: '9', action: () => insertToken('9'), variant: 'num' },
      { label: '÷', action: () => insertToken('/'), variant: 'op' },
      { label: '4', action: () => insertToken('4'), variant: 'num' },
      { label: '5', action: () => insertToken('5'), variant: 'num' },
      { label: '6', action: () => insertToken('6'), variant: 'num' },
      { label: '×', action: () => insertToken('·'), variant: 'op' },
      { label: '1', action: () => insertToken('1'), variant: 'num' },
      { label: '2', action: () => insertToken('2'), variant: 'num' },
      { label: '3', action: () => insertToken('3'), variant: 'num' },
      { label: '−', action: () => insertToken('-'), variant: 'op' },
      { label: '0', action: () => insertToken('0'), variant: 'num' },
      { label: ',', action: () => insertToken(','), variant: 'num' },
      { label: 'Ans', action: () => insertToken('Ans'), variant: 'op' },
      { label: '+', action: () => insertToken('+'), variant: 'op' },
    ];
  
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 text-xs shadow-2xs">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-bold text-emerald-950">
            <Calculator className="h-3.5 w-3.5 text-emerald-600" />
            <span>Miniräknare</span>
          </div>
  
          <div className="flex items-center gap-1.5">
            <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 bg-white text-[10px] font-bold">
              <button
                type="button"
                onClick={() => setAngleMode('DEG')}
                className={`px-2 py-0.5 transition ${
                  angleMode === 'DEG'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                DEG
              </button>
              <button
                type="button"
                onClick={() => setAngleMode('RAD')}
                className={`px-2 py-0.5 transition ${
                  angleMode === 'RAD'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                RAD
              </button>
            </div>
  
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-500 transition hover:bg-white hover:text-slate-800"
              title="Stäng miniräknare"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
  
        <form
          onSubmit={handleEvaluate}
          className="mb-2 rounded-xl border border-slate-300 bg-white px-2.5 py-2 shadow-2xs"
        >
          <input
            ref={inputRef}
            type="text"
            value={expr}
            onChange={(e) => {
              setExpr(e.target.value);
              if (errorText) setErrorText('');
            }}
            placeholder="T.ex. 250·1,04^5 eller sin(30)"
            aria-label="Uttryck i miniräknare"
            className="w-full bg-transparent font-mono text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
          />
  
          <div className="mt-1 flex min-h-[22px] items-center justify-between gap-2 border-t border-slate-100 pt-1">
            {errorText ? (
              <span className="text-[11px] font-semibold text-rose-600">
                {errorText}
              </span>
            ) : (
              <span className="font-mono text-sm font-bold text-emerald-900">
                {resultText ? `= ${resultText}` : ''}
              </span>
            )}
  
            {resultText && (
              <div className="flex items-center gap-1">
                {onInsertToScratchpad && (
                  <button
                    type="button"
                    onClick={() =>
                      onInsertToScratchpad(`${expr.trim()} = ${resultText}`)
                    }
                    className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                    title="Klistra in uträkning i kladdblocket"
                  >
                    + Kladd
                  </button>
                )}
                {onUseAsAnswer && (
                  <button
                    type="button"
                    onClick={() => onUseAsAnswer(resultText)}
                    className="rounded-md border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800 hover:bg-indigo-100"
                    title="Fyll i resultatet i svarsrutan"
                  >
                    Till svar
                  </button>
                )}
              </div>
            )}
          </div>
        </form>
  
        <div className="mb-1.5 grid grid-cols-5 gap-1">
          {sciButtons.map((btn) => (
            <button
              key={btn.label}
              type="button"
              title={btn.title}
              onClick={() => insertToken(btn.token)}
              className="rounded-lg border border-slate-200 bg-slate-100/90 py-1.5 font-mono text-[11px] font-semibold text-slate-700 transition hover:border-emerald-300 hover:bg-white hover:text-emerald-900"
            >
              {btn.label}
            </button>
          ))}
        </div>
  
        <div className="grid grid-cols-4 gap-1">
          {mainButtons.map((btn) => {
            const style =
              btn.variant === 'danger'
                ? 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                : btn.variant === 'op'
                  ? 'border-slate-200 bg-slate-100 text-slate-800 hover:bg-slate-200/70'
                  : 'border-slate-200 bg-white text-slate-900 hover:bg-slate-50';
            return (
              <button
                key={btn.label}
                type="button"
                onClick={btn.action}
                className={`rounded-lg border py-1.5 font-mono text-xs font-bold transition ${style}`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>
  
        <button
          type="button"
          onClick={() => handleEvaluate()}
          className="mt-1.5 w-full rounded-xl bg-emerald-600 py-1.5 font-mono text-xs font-bold text-white shadow-2xs transition hover:bg-emerald-700"
        >
          = Beräkna
        </button>
  
        {history.length > 0 && (
          <div className="mt-2 border-t border-emerald-200/70 pt-1.5">
            <div className="mb-1 text-[10px] font-semibold text-slate-500">
              Senaste beräkningar:
            </div>
            <div className="space-y-0.5">
              {history.map((item, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    setExpr(item.expr);
                    setResultText(item.result);
                  }}
                  className="flex w-full items-center justify-between rounded px-1.5 py-0.5 text-left font-mono text-[10.5px] text-slate-600 hover:bg-white"
                >
                  <span className="truncate">{item.expr}</span>
                  <span className="ml-2 shrink-0 font-bold text-emerald-800">
                    = {item.result}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }