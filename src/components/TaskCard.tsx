import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import katex from 'katex';
import {
  Check,
  X,
  Copy,
  Lightbulb,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Pencil,
  BookOpen,
  Calculator,
  Sparkles,
  Trash2,
  FilePlus2,
  Save,
  AlertTriangle,
  BookmarkCheck,
  BookmarkPlus,
  Flag,
  CheckSquare,
  Square,
  ListChecks,
} from 'lucide-react';
import {
  COURSE_CATALOG,
  DEFAULT_COURSE,
  getTopicDisplayLabel,
  isCalculatorAllowed,
  normalizeExamPart,
  type CourseName,
  type ExamPart,
  type MathTask,
} from '../types';
import TaskSolutionQr from './TaskSolutionQr';
import { submitTaskReport } from '../lib/supabase';
import { getFormulasForTask } from '../data/formulaSheets';

export interface TaskCardProps {
  task: MathTask;
  index?: number;
  showCourseBadge?: boolean;
  isSolved?: boolean;
  isInReview?: boolean;
  onSolved?: (taskId: string) => void;
  onWrongAttempt?: (taskId: string) => void;
  onToggleReview?: (taskId: string) => void;
  defaultShowSolution?: boolean;
  hideSelfCheck?: boolean;
  hideAnswers?: boolean;
  forceShowAnswers?: boolean;
  showPrintQr?: boolean;
  // Lärar- & provbyggarprops (används i Uppgiftsbanken / BankView)
  onDelete?: (id: string) => void;
  deleting?: boolean;
  onEdit?: (updatedTask: MathTask) => Promise<void> | void;
  isInExamSet?: boolean;
  onToggleExamSet?: (task: MathTask) => void;
  // Kryssruteuppgifter (valfri extern styrning, t.ex. i provläge)
  selectedCheckboxValues?: string[];
  onCheckboxChange?: (taskId: string, values: string[]) => void;
  disableCheckboxInput?: boolean;
}

const REPORT_REASONS = [
  'Fel i facit eller kortfacit',
  'Fel eller otydlighet i lösningsförslaget',
  'Fel i uppgiftstext, formel eller figur',
  'Fel kurs, delprov eller svårighetsnivå',
  'Annat fel',
] as const;

export function formatTaskShortId(taskOrId: MathTask | string): string {
  const rawId =
    typeof taskOrId === 'string' ? taskOrId : taskOrId?.id ?? '';
  const cleaned = rawId.replace(/[^a-zA-Z0-9]/g, '');
  const shortCode = (cleaned.slice(-5) || rawId || '0000').toUpperCase();

  if (typeof taskOrId === 'object' && taskOrId?.course) {
    const courseMatch = taskOrId.course.match(/(\d[a-c]?)/i);
    if (courseMatch) {
      return `Ma${courseMatch[1].toLowerCase()}-${shortCode}`;
    }
  }

  return `#${shortCode}`;
}

export function matchesTaskSearch(task: MathTask, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  const shortId = formatTaskShortId(task).toLowerCase();
  const rawId = (task.id ?? '').toLowerCase();
  const course = (task.course ?? '').toLowerCase();
  const prompt = (task.prompt ?? '').toLowerCase();
  const topic = (task.topic ?? '').toLowerCase();
  const subtopic = (task.subtopic ?? '').toLowerCase();

  return (
    shortId.includes(q) ||
    rawId.includes(q) ||
    course.includes(q) ||
    prompt.includes(q) ||
    topic.includes(q) ||
    subtopic.includes(q)
  );
}

const INSERT_SNIPPETS: Array<{ label: string; value: string; title?: string }> =
  [
    { label: '°', value: '°', title: 'Gradtecken' },
    { label: '√', value: '√', title: 'Kvadratrot' },
    { label: 'π', value: 'π', title: 'Pi' },
    { label: '±', value: '±', title: 'Plus/minus' },
    { label: '^', value: '^', title: 'Exponent' },
    { label: '∞', value: '∞', title: 'Oändligheten' },
    { label: '⇒', value: '⇒', title: 'Implikation (medför)' },
    { label: '⇐', value: '⇐', title: 'Implikation (följer av)' },
    { label: '⇔', value: '⇔', title: 'Ekvivalens' },
    { label: 'Saknar lösning', value: 'Saknar lösning' },
  ];

// ============================================================================
// FORMELBLAD: SMART MATCHNING & UPPDELNING AV FLERA FORMLER
// ============================================================================

type FormulaSheetResult = ReturnType<typeof getFormulasForTask>;
type FormulaSectionEntry = FormulaSheetResult['allCourseSections'][number];

const TOPIC_KEYWORD_GROUPS: Array<{
  triggers: string[];
  sectionPatterns: string[];
}> = [
  {
    triggers: ['integral', 'primitiv', 'rotationsvolym'],
    sectionPatterns: ['integral', 'primitiv'],
  },
  {
    triggers: ['derivata', 'derivering', 'ändringskvot', 'extrempunkt'],
    sectionPatterns: ['derivata', 'ändringskvot'],
  },
  {
    triggers: ['trigonometri', 'enhetscirkel', 'sinussats', 'cosinussats', 'areasats'],
    sectionPatterns: ['trigonometri'],
  },
  {
    triggers: ['geometri', 'randvinkel', 'likformig', 'pythagoras', 'volym'],
    sectionPatterns: ['geometri'],
  },
  {
    triggers: ['algebra', 'polynom', 'rationell', 'ekvation', 'potens', 'logaritm'],
    sectionPatterns: ['algebra', 'ekvation', 'potens', 'logaritm'],
  },
  {
    triggers: ['funktion', 'rät linje', 'räta linjen', 'andragrad', 'exponential'],
    sectionPatterns: ['funktion', 'räta linjen'],
  },
  {
    triggers: ['sannolikhet', 'statistik', 'kombinatorik', 'normalfördelning'],
    sectionPatterns: ['sannolikhet', 'statistik'],
  },
  {
    triggers: ['tal', 'procent', 'talföljd', 'aritmetisk', 'geometrisk'],
    sectionPatterns: ['tal', 'talföljd'],
  },
  {
    triggers: ['vektor'],
    sectionPatterns: ['vektor'],
  },
  {
    triggers: ['komplex'],
    sectionPatterns: ['komplex'],
  },
];

function resolveFormulaSectionsForTask(
  task: MathTask,
  displayTopic: string
): FormulaSheetResult {
  const byDisplay = getFormulasForTask(
    task.course,
    displayTopic,
    task.subtopic
  );
  const byRaw =
    task.topic && task.topic !== displayTopic
      ? getFormulasForTask(task.course, task.topic, task.subtopic)
      : byDisplay;

  const allSections =
    byDisplay.allCourseSections.length > 0
      ? byDisplay.allCourseSections
      : byRaw.allCourseSections;

  if (allSections.length === 0) {
    return byDisplay;
  }

  const queryText = `${task.topic ?? ''} ${displayTopic} ${task.subtopic ?? ''}`.toLowerCase();

  // Poängsätt avsnitt baserat på rubrik och nyckelord
  const scored: Array<{ section: FormulaSectionEntry; score: number }> =
    allSections.map((sec) => {
      const titleLower = `${sec.title ?? ''} ${sec.id ?? ''}`.toLowerCase();
      let score = 0;

      for (const group of TOPIC_KEYWORD_GROUPS) {
        const queryMatches = group.triggers.some((t) => queryText.includes(t));
        const sectionMatches = group.sectionPatterns.some((p) =>
          titleLower.includes(p)
        );
        if (queryMatches && sectionMatches) {
          score += 10;
        }
      }

      // Direkt ordöverlapp mellan uppgiftens område och avsnittsrubriken
      const words = queryText
        .split(/[^a-zåäö0-9]+/i)
        .filter((w) => w.length >= 4 && !['och', 'med', 'för', 'nivå'].includes(w));
      for (const w of words) {
        if (titleLower.includes(w)) {
          score += 5;
        }
      }

      return { section: sec, score };
    });

  const bestScore = Math.max(...scored.map((s) => s.score));
  if (bestScore > 0) {
    const matched = scored
      .filter((s) => s.score === bestScore)
      .map((s) => s.section);
    return {
      ...byDisplay,
      allCourseSections: allSections,
      matchedSections: matched,
    };
  }

  // Om rått ämnesnamn gav ett mer specifikt resultat än fallbacken (avsnitt 0), använd det
  const firstId = allSections[0]?.id;
  const rawIsFallback =
    byRaw.matchedSections.length === 1 &&
    byRaw.matchedSections[0]?.id === firstId;
  if (!rawIsFallback && byRaw.matchedSections.length > 0) {
    return byRaw;
  }

  return byDisplay;
}

function splitFormulaItemEquations(rawTex: string): string[] {
  const trimmed = rawTex.trim();
  if (!trimmed) return [];

  // Ta bort yttre $...$ om hela strängen är ett enda matematikblock
  const isSingleDollarBlock =
    trimmed.startsWith('$') &&
    trimmed.endsWith('$') &&
    !trimmed.startsWith('$$') &&
    trimmed.indexOf('$', 1) === trimmed.length - 1;

  const inner = isSingleDollarBlock ? trimmed.slice(1, -1).trim() : trimmed;

  // Dela vid kommatecken på toppnivå (utanför {...}, (...), [...]) när efterföljande del är en ny ekvation
  const parts: string[] = [];
  let braceDepth = 0;
  let parenDepth = 0;
  let bracketDepth = 0;
  let current = '';

  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === '{') braceDepth++;
    else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
    else if (ch === '(') parenDepth++;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === '[') bracketDepth++;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);

    if (
      ch === ',' &&
      braceDepth === 0 &&
      parenDepth === 0 &&
      bracketDepth === 0
    ) {
      const rest = inner.slice(i + 1).trim();
      const cleanedRest = rest.replace(/^\\(?:quad|qquad|,|;|\s)+/, '');
      // Dela bara om nästa del också innehåller ett likhets-/ekvivalenstecken
      if (/(?:=|\\approx|\\Leftrightarrow|\\Rightarrow)/.test(cleanedRest)) {
        const partCleaned = current
          .replace(/\\(?:quad|qquad|,|;|\s)+$/g, '')
          .trim();
        if (partCleaned) {
          parts.push(partCleaned);
        }
        current = '';
        continue;
      }
    }

    current += ch;
  }

  const tail = current.replace(/\\(?:quad|qquad|,|;|\s)+$/g, '').trim();
  if (tail) {
    parts.push(tail);
  }

  if (parts.length <= 1) {
    return [trimmed];
  }

  return parts.map((p) => {
    const cleanPart = p.replace(/^\\(?:quad|qquad|,|;|\s)+/, '').trim();
    if (cleanPart.startsWith('$') && cleanPart.endsWith('$')) {
      return cleanPart;
    }
    return `$${cleanPart.replace(/^\$+|\$+$/g, '')}$`;
  });
}

// ============================================================================
// INBYGGD MINIRÄKNARE (FÖR UPPGIFTER MED DIGITALA VERKTYG)
// ============================================================================

function formatCalculatorNumber(num: number): string {
  if (!Number.isFinite(num)) return '';
  if (Object.is(num, -0) || num === 0) return '0';
  const rounded = Number(num.toPrecision(12));
  return String(rounded).replace('.', ',');
}

function evaluateCalculatorExpression(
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
    let left = parsePower();
    while (pos < prepared.length) {
      const ch = prepared[pos];
      if (ch === '*') {
        pos++;
        left *= parsePower();
      } else if (ch === '/') {
        pos++;
        const right = parsePower();
        if (right === 0) return Number.NaN;
        left /= right;
      } else if (canStartImplicitFactor(pos)) {
        left *= parsePower();
      } else {
        break;
      }
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (pos < prepared.length && prepared[pos] === '^') {
      pos++;
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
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
    return parsePrimary();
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

function ScientificCalculatorPanel({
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

// ============================================================================
// BEVISUPPGIFTER: IDENTIFIERING & CHECKLISTA FÖR SJÄLVSKATTNING
// ============================================================================

export function isProofTask(task: MathTask): boolean {
  const shortAns = (task.shortAnswer ?? '')
    .replace(/^[*_\s]+/, '')
    .trim();

  if (
    /^(?:bevisuppgift|bevis\s*:|visas\s+genom|resonemangsuppgift)/i.test(
      shortAns
    )
  ) {
    return true;
  }

  const cleanPrompt = (task.prompt ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
    .trim();

  if (
    /(?:^|[.!?]\s+|\n\s*)(?:visa|bevisa)\s+(?:att|varför|med\b)/i.test(
      cleanPrompt
    )
  ) {
    return true;
  }

  return false;
}

function splitProseOutsideMath(text: string, separatorRe: RegExp): string[] {
  const mathTokens: string[] = [];
  const protectedText = text.replace(/\$[^$\n]+?\$/g, (m) => {
    const idx = mathTokens.length;
    mathTokens.push(m);
    return `@@MATH_${idx}@@`;
  });

  return protectedText
    .split(separatorRe)
    .map((part) =>
      part
        .replace(/@@MATH_(\d+)@@/g, (_m, i: string) => mathTokens[Number(i)] ?? '')
        .trim()
    )
    .filter(Boolean);
}

function cleanChecklistLine(raw: string): string {
  return raw
    .replace(/^[-*•\d.)]+\s*/, '')
    .replace(/^\(?\+?\d+\s*[ECA]\s*(?:poäng|p)?\)?\s*[:–-]?\s*/i, '')
    .replace(/\s*\(\+?\d+\s*[ECA]\)\s*$/i, '')
    .replace(/\.+$/, '')
    .trim();
}

function capitalizeFirst(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function buildProofChecklist(task: MathTask): string[] {
  if (task.grading && task.grading.trim()) {
    const rawLines = task.grading
      .split(/\r?\n/)
      .map(cleanChecklistLine)
      .filter((line) => line.length >= 8);

    const items =
      rawLines.length >= 2
        ? rawLines
        : splitProseOutsideMath(task.grading, /\.\s+(?=[A-ZÅÄÖ0-9+])/)
            .map(cleanChecklistLine)
            .filter((line) => line.length >= 8);

    if (items.length >= 2) {
      return items.slice(0, 5).map(capitalizeFirst);
    }
  }

  if (task.shortAnswer) {
    const withoutHint = task.shortAnswer.split(/\bLedtråd\s*:/i)[0].trim();
    const viaMatch = withoutHint.match(/visas\s+genom\s+att\s+([^.)]+)/i);
    if (viaMatch && viaMatch[1]) {
      const parts = splitProseOutsideMath(viaMatch[1], /\s+och\s+/i)
        .map(cleanChecklistLine)
        .filter((p) => p.length >= 6);
      if (parts.length >= 2) {
        return parts.slice(0, 4).map(capitalizeFirst);
      }
    }
  }

  if (task.solution && task.solution.trim()) {
    const lines = task.solution
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(
        (l) =>
          l.length >= 10 &&
          !l.startsWith('$$') &&
          !/^(?:svar|slutsats|v\.s\.b\.?|q\.e\.d\.?)\s*[:.]?$/i.test(l)
      )
      .map(cleanChecklistLine)
      .filter((l) => l.length >= 10);

    if (lines.length >= 2) {
      return lines.slice(0, 4).map(capitalizeFirst);
    }
  }

  return [
    'Jag har definierat variabler och ställt upp ett korrekt uttryck eller antagande.',
    'Jag har genomfört den algebraiska omskrivningen eller härledningen steg för steg.',
    'Jag har skrivit en tydlig slutsats som motiverar varför påståendet alltid gäller.',
  ];
}

// ============================================================================
// NORMALISERING & RÄTTNING AV ELEVSVAR
// ============================================================================

function normalizeArrowsAndSymbols(raw: string): string {
  let s = raw.trim();
  s = s
    .replace(/а/g, 'a').replace(/А/g, 'A')
    .replace(/с/g, 'c').replace(/С/g, 'C')
    .replace(/е/g, 'e').replace(/Е/g, 'E')
    .replace(/і/g, 'i').replace(/І/g, 'I')
    .replace(/о/g, 'o').replace(/О/g, 'O')
    .replace(/р/g, 'p').replace(/Р/g, 'P')
    .replace(/х/g, 'x').replace(/Х/g, 'X')
    .replace(/у/g, 'y').replace(/У/g, 'Y');

    s = s.replace(/\\%/g, '%');
    s = s.replace(/\$/g, '');
    s = s
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/(^|[\s,;|/·•–-])\*([a-hA-H0-9]+\s*[.):])\*/g, '$1$2')
      .replace(/\\\\/g, ' ');
    s = s.replace(/\{\s*,\s*\}/g, ',');
    s = s.replace(/\u02C6/g, '^');

  s = s
    .replace(/\\displaystyle|\\textstyle|\\scriptstyle/g, '')
    .replace(/\\left|\\right/g, '')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\mathrm\{([^}]*)\}/g, '$1')
    .replace(/\\mbox\{([^}]*)\}/g, '$1')
    .replace(/\\,|\\;|\\:|\\!|\\quad|\\qquad|\\ |~/g, ' ');

  let prev = '';
  while (prev !== s) {
    prev = s;
    s = s.replace(/\\(?:d|t)?frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)');
  }

  s = s
    .replace(/\^\{\s*\\circ\s*\}|\^\s*\\circ|\\circ\b/g, '°')
    .replace(/°\s+([cCfF])\b/g, '°$1');

  s = s.replace(
    /\\approx|\\simeq|\\cong|[≈≃]|(?<![a-zA-ZåäöÅÄÖ])(?:ungefär|cirka|ca\.?)(?![a-zA-ZåäöÅÄÖ])/gi,
    ' ≈ '
  );

  s = s.replace(
    /\\Longleftrightarrow|\\Leftrightarrow|\\iff|\\longleftrightarrow|\\leftrightarrow|⟺|⇔|↔|<=>|<->/g,
    ' ⇔ '
  );

  s = s.replace(
    /\\Longrightarrow|\\Rightarrow|\\implies|\\longrightarrow|\\rightarrow|\\to|⟹|⇒|→|=>|->/g,
    ' ⇒ '
  );

  s = s.replace(
    /\\Longleftarrow|\\Leftarrow|\\impliedby|\\longleftarrow|\\leftarrow|\\gets|⟸|⇐|←|<-/g,
    ' ⇐ '
  );

  s = s.replace(/(^|[\s.,;:()1-9a-zA-Z])<=(?=\s|$|[.,;:1-9a-zA-Z])/g, '$1 ⇐ ');

  prev = '';
  while (prev !== s) {
    prev = s;
    s = s
      .replace(/\^\{([^{}]+)\}/g, (_m, inner: string) =>
        inner.length === 1 ? `^${inner}` : `^(${inner})`
      )
      .replace(/_\{([^{}]+)\}/g, '_$1');
  }

  s = s
    .replace(/\\sqrt\[([^\]]+)\]\{([^{}]+)\}/g, '(($2)^(1/($1)))')
    .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
    .replace(/\\sqrt\s*([0-9a-zA-Z]+)/g, '√($1)')
    .replace(/\b(?:kvadrat)?roten\s+ur\s*\(/gi, '√(')
    .replace(
      /\b(?:kvadrat)?roten\s+ur\s+([0-9a-zA-Z]+(?:\/[0-9a-zA-Z]+)?)/gi,
      '√($1)'
    )
    .replace(/\b(?:sqrt|rot)\s*\(/gi, '√(')
    .replace(
      /\b(?:sqrt|rot)\s+([0-9a-zA-Z]+(?:\/[0-9a-zA-Z]+)?)/gi,
      '√($1)'
    );

  s = s.replace(/\{/g, '(').replace(/\}/g, ')');

  s = s
    .replace(/\\(arcsin|arccos|arctan|sin|cos|tan|ln|lg|log)\b/gi, '$1')
    .replace(
      /\b(arcsin|arccos|arctan|sin|cos|tan|ln|lg|log)\s*\(\s*([^()]+?)\s*\)/gi,
      (_m, fn: string, arg: string) =>
        `${fn.toLowerCase()}(${arg.replace(/(\d)°/g, '$1')})`
    )
    .replace(
      /\b(arcsin|arccos|arctan|sin|cos|tan|ln|lg|log)\s+(?!\()([0-9a-zA-Zπ/]+°?)/gi,
      (_m, fn: string, arg: string) =>
        `${fn.toLowerCase()}(${arg.replace(/°$/, '')})`
    )
    .replace(
      /\b(ln|lg|log)(\d+(?:\.\d+)?)\b/gi,
      (_m, fn: string, num: string) => `${fn.toLowerCase()}(${num})`
    );

  s = s
    .replace(/\\pi\b/g, 'π')
    .replace(/(^|[^a-zA-ZåäöÅÄÖ])pi(?![a-zA-ZåäöÅÄÖ])/gi, '$1π')
    .replace(/\\pm\b/g, '±')
    .replace(/\\infty\b/g, '∞')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/⁴/g, '^4');

    s = s.replace(/\\cdot|\\times|[×⋅∙]/g, '·');
    s = s.replace(
      /([0-9π])\s+(?!(?:och|samt|eller|alt|dvs)\b|[a-hA-H]\s*[.):])([a-zA-Z])/gi,
      '$1$2'
    );
  
    return s.replace(/\s+/g, ' ').trim();
}

function unwrapAlternativeParens(raw: string): string {
  let s = raw;
  const startRe = /\(\s*(?:eller|alt\.?)\s+/gi;
  let match: RegExpExecArray | null;

  while ((match = startRe.exec(s)) !== null) {
    const openIdx = match.index;
    const contentStart = openIdx + match[0].length;
    let depth = 1;
    let closeIdx = -1;

    for (let i = contentStart; i < s.length; i++) {
      if (s[i] === '(') depth++;
      else if (s[i] === ')') {
        depth--;
        if (depth === 0) {
          closeIdx = i;
          break;
        }
      }
    }

    if (closeIdx !== -1) {
      const inner = s.slice(contentStart, closeIdx).trim();
      s = `${s.slice(0, openIdx)} eller ${inner} ${s.slice(closeIdx + 1)}`;
      startRe.lastIndex = openIdx + inner.length + 7;
    } else {
      break;
    }
  }

  return s;
}

function normalizeMultiPartAnswer(raw: string): string {
  let s = normalizeArrowsAndSymbols(raw).toLowerCase();
  s = s.replace(/\s*[·•,;|/–-]\s*(?=\d+\s*[.):]|[a-f]\s*[.):])/g, ' ');
  s = s.replace(/(^|\s)(\d+|[a-f])\s*[.):]\s*/g, '$1$2:');
  s = s
    .replace(/\s*:\s*/g, ':')
    .replace(/\s*([=≈+\-*/^()±⇔⇒⇐])\s*/g, '$1')
    .replace(/[.!;:,]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return s;
}

function extractLabeledSubParts(
  raw: string
): Array<{ label: string; value: string }> | null {
  const norm = normalizeArrowsAndSymbols(raw);
  const markerRe =
    /(?:^|[\s;|/·•–-]|,(?=[a-fA-F]\s*[.):]))([a-fA-F]|\d+)\s*[.):](?![0-9])\s*/g;

  const matches: Array<{
    label: string;
    markerStart: number;
    contentStart: number;
  }> = [];

  let m: RegExpExecArray | null;
  while ((m = markerRe.exec(norm)) !== null) {
    matches.push({
      label: m[1].toLowerCase(),
      markerStart: m.index,
      contentStart: m.index + m[0].length,
    });
  }

  if (matches.length < 2) return null;

  const parts: Array<{ label: string; value: string }> = [];
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].contentStart;
    const end =
      i + 1 < matches.length ? matches[i + 1].markerStart : norm.length;
    const val = norm
      .slice(start, end)
      .replace(/^[,;·•|/–-]+\s*/, '')
      .replace(/\s*[,;·•|/–-]+$/, '')
      .trim();
    if (!val) return null;
    parts.push({ label: matches[i].label, value: val });
  }

  return parts;
}

function stripAnswerLabel(raw: string): string {
  return raw
    .replace(/^(svar|kortfacit)\s*:\s*/i, '')
    .replace(
      /^(?:maximal|minimal|största|minsta)?\s*(?:arean?|volymen?|omkretsen?|sträckan?|höjden?|bredden?|längden?|radien?|värdet|svaret)\s*(?:är|=|:)\s*/i,
      ''
    )
    .replace(/^[a-zA-Z]'?\([^()]+\)\s*[=≈≃]\s*/, '')
    .replace(/^[a-zA-Z](?:_[0-9a-zA-Z]+|[0-9]+)?\s*[=≈≃]\s*/, '')
    .replace(/^[≈≃]\s*/, '')
    .trim();
}

function unwrapBalancedParens(raw: string): string {
  let cur = raw.trim();
  while (cur.startsWith('(') && cur.endsWith(')')) {
    let depth = 0;
    let wrapsAll = true;
    let hasTopLevelComma = false;
    for (let i = 0; i < cur.length; i++) {
      if (cur[i] === '(') depth++;
      else if (cur[i] === ')') depth--;
      else if (cur[i] === ',' && depth === 1) hasTopLevelComma = true;
      if (depth === 0 && i < cur.length - 1) {
        wrapsAll = false;
        break;
      }
    }
    if (!wrapsAll || depth !== 0 || hasTopLevelComma) break;
    cur = cur.slice(1, -1).trim();
  }
  return cur;
}
function splitAndCleanSubAnswers(raw: string): string {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (
      depth === 0 &&
      i > 0 &&
      /[a-h]/.test(ch) &&
      raw[i + 1] === ')' &&
      /[\s.;,]/.test(raw[i - 1]) &&
      (i + 2 >= raw.length || /[\s(]/.test(raw[i + 2]))
    ) {
      parts.push(raw.slice(start, i));
      start = i;
    }
  }
  parts.push(raw.slice(start));

  return parts
    .map((part) => {
      let p = part.replace(/^[.;,\s]+|[.;,\s]+$/g, '').trim();
      p = unwrapBalancedParens(p);
      p = p.replace(/^(?:\*+)?[a-h](?:\*+)?\s*[.):]\s*/i, '');
      p = stripAnswerLabel(p);
      p = p.replace(/^[.;,\s]+|[.;,\s]+$/g, '').trim();
      p = unwrapBalancedParens(p);
      p = p.replace(/^[.;,\s]+|[.;,\s]+$/g, '').trim();
      return p;
    })
    .filter(Boolean)
    .join('; ');
}

function normalizeMathCore(raw: string): string {
  let s = normalizeArrowsAndSymbols(raw).toLowerCase();
  s = s.replace(/(\d),(\d)/g, '$1.$2');
  s = splitAndCleanSubAnswers(s);

  s = s
    .replace(
      /\((\d+(?:\.\d+)?|[a-z])\)\s*\/\s*\((\d+(?:\.\d+)?|[a-z])\)/g,
      '$1/$2'
    )
    .replace(/\^\((\d+(?:\.\d+)?|[a-z])\)/g, '^$1');

  if (
    /^(saknar\s*(reell\s*)?lösning(ar)?|ingen\s*(reell\s*)?lösning|ej\s*definierad)[.!]?$/.test(
      s
    )
  ) {
    return 'saknar_losning';
  }

  s = s
    .replace(/\s*([=≈+\-*/^()±⇔⇒⇐])\s*/g, '$1')
    .replace(/\s*\.\s*/g, '. ')
    .replace(/[.!;:,]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  s = s
    .replace(/(\d)[*·]([a-zπ√(])/g, '$1$2')
    .replace(/(\))[*·]([a-z0-9π√(])/g, '$1$2');

  s = s.replace(/\^([0-9]+[a-z])\b/g, '^($1)');

  return s;
}
const MULTI_CHAR_UNIT_RE =
  /(?:kvadratmillimeter|kvadratcentimeter|kvadratdecimeter|kvadratmeter|kvadratkilometer|kubikmillimeter|kubikcentimeter|kubikdecimeter|kubikmeter|kubikkilometer|mm\^2|cm\^2|dm\^2|m\^2|km\^2|mm2|cm2|dm2|m2|km2|kvm|mm\^3|cm\^3|dm\^3|m\^3|km\^3|mm3|cm3|dm3|m3|km3|kbm|millimeter|centimeter|decimeter|kilometer|meter|mm|cm|dm|km|mil|hektar|ha|ar|milligram|hektogram|kilogram|gram|mg|hg|kg|ton|milliliter|centiliter|deciliter|liter|ml|cl|dl|l|sekunder|sek|minuter|min|timmar|timme|tim|dygn|år|kronor|kr|öre|stycken|st|m\/sek|m\/s|km\/h|km\/tim|l\/min|l\/sek|l\/s|l\/tim|l\/h|ml\/min|ml\/sek|ml\/s|g\/cm\^3|g\/cm3|kg\/m\^3|kg\/m3|kr\/st|kr\/kg|kr\/hg|kr\/g|kr\/m|kr\/l|kr\/tim|kr\/h|kr\/min|kr\/mån|kr\/år|°c\/minut|°c\/min|c\/minut|c\/min|°c\/sekund|°c\/sek|c\/sekund|c\/sek|°c\/s|c\/s|°c\/timme|°c\/tim|c\/timme|c\/tim|°c\/h|c\/h|°f\/min|f\/min|°f\/sek|f\/sek|°f\/s|f\/s|°f\/tim|f\/tim|°f\/h|f\/h|grader\/minut|grader\/min|grader\/sekund|grader\/sek|grader\/s|grader\/timme|grader\/tim|grader\/h|°\/minut|°\/min|°\/sekund|°\/sek|°\/s|°\/timme|°\/tim|°\/h|grader\s+celsius|grader\s+fahrenheit|°c|°f|a\.e\.?|ae|areaenheter|v\.e\.?|ve|volymenheter|l\.e\.?|le|längdenheter|grader|grad|°|radianer|rad|%|procentenheter|procent|promille)$/;

function canonicalizeUnit(unit: string): string {
  switch (unit) {
    case 'kvadratmillimeter':
    case 'mm2':
      return 'mm^2';
    case 'kvadratcentimeter':
    case 'cm2':
      return 'cm^2';
    case 'kvadratdecimeter':
    case 'dm2':
      return 'dm^2';
    case 'kvadratmeter':
    case 'kvm':
    case 'm2':
      return 'm^2';
    case 'kvadratkilometer':
    case 'km2':
      return 'km^2';
    case 'kubikmillimeter':
    case 'mm3':
      return 'mm^3';
    case 'kubikcentimeter':
    case 'cm3':
      return 'cm^3';
    case 'kubikdecimeter':
    case 'dm3':
      return 'dm^3';
    case 'kubikmeter':
    case 'kbm':
    case 'm3':
      return 'm^3';
    case 'kubikkilometer':
    case 'km3':
      return 'km^3';
    case 'millimeter':
      return 'mm';
    case 'centimeter':
      return 'cm';
    case 'decimeter':
      return 'dm';
    case 'kilometer':
      return 'km';
    case 'meter':
      return 'm';
    case 'hektar':
      return 'ha';
    case 'milligram':
      return 'mg';
    case 'hektogram':
      return 'hg';
    case 'kilogram':
      return 'kg';
    case 'gram':
      return 'g';
    case 'milliliter':
      return 'ml';
    case 'centiliter':
      return 'cl';
    case 'deciliter':
      return 'dl';
    case 'liter':
      return 'l';
    case 'sekunder':
      return 'sek';
    case 'minuter':
      return 'min';
    case 'timmar':
    case 'timme':
      return 'tim';
    case 'kronor':
      return 'kr';
    case 'stycken':
      return 'st';
    case 'm/sek':
      return 'm/s';
    case 'km/tim':
      return 'km/h';
    case 'l/sek':
      return 'l/s';
    case 'l/tim':
      return 'l/h';
    case 'ml/sek':
      return 'ml/s';
    case 'g/cm3':
      return 'g/cm^3';
    case 'kg/m3':
      return 'kg/m^3';
    case 'kr/tim':
      return 'kr/h';
    case 'grader celsius':
    case '°c':
      return '°c';
    case 'grader fahrenheit':
    case '°f':
      return '°f';
    case '°c/minut':
    case '°c/min':
    case 'c/minut':
    case 'c/min':
      return '°c/min';
    case '°c/sekund':
    case '°c/sek':
    case 'c/sekund':
    case 'c/sek':
    case '°c/s':
    case 'c/s':
      return '°c/s';
    case '°c/timme':
    case '°c/tim':
    case 'c/timme':
    case 'c/tim':
    case '°c/h':
    case 'c/h':
      return '°c/h';
    case '°f/min':
    case 'f/min':
      return '°f/min';
    case '°f/sek':
    case 'f/sek':
    case '°f/s':
    case 'f/s':
      return '°f/s';
    case '°f/tim':
    case 'f/tim':
    case '°f/h':
    case 'f/h':
      return '°f/h';
    case 'grader/minut':
    case 'grader/min':
    case '°/minut':
    case '°/min':
      return '°/min';
    case 'grader/sekund':
    case 'grader/sek':
    case 'grader/s':
    case '°/sekund':
    case '°/sek':
    case '°/s':
      return '°/s';
    case 'grader/timme':
    case 'grader/tim':
    case 'grader/h':
    case '°/timme':
    case '°/tim':
    case '°/h':
      return '°/h';
    case 'a.e.':
    case 'a.e':
    case 'ae':
    case 'areaenheter':
      return 'a.e.';
    case 'v.e.':
    case 'v.e':
    case 've':
    case 'volymenheter':
      return 'v.e.';
    case 'l.e.':
    case 'l.e':
    case 'le':
    case 'längdenheter':
      return 'l.e.';
    case 'grader':
    case 'grad':
      return '°';
    case 'radianer':
      return 'rad';
    case 'procent':
      return '%';
    default:
      return unit;
  }
}

function areUnitsCompatible(studentUnit: string, facitUnit: string): boolean {
  if (!studentUnit || !facitUnit || studentUnit === facitUnit) {
    return true;
  }

  const degreeAliases: Record<string, string[]> = {
    '°c': ['°'],
    '°f': ['°'],
    '°c/min': ['°/min'],
    '°f/min': ['°/min'],
    '°c/s': ['°/s'],
    '°f/s': ['°/s'],
    '°c/h': ['°/h'],
    '°f/h': ['°/h'],
  };

  if (
    degreeAliases[facitUnit]?.includes(studentUnit) ||
    degreeAliases[studentUnit]?.includes(facitUnit)
  ) {
    return true;
  }

  return false;
}

function splitValueAndUnit(s: string): { value: string; unit: string } {
  const trimmed = s.trim();

  const parenUnitMatch = trimmed.match(/^(.+?)\s*[\[(]([^\[\]()]+)[\])]$/);
  if (parenUnitMatch) {
    const valCandidate = parenUnitMatch[1].trim();
    const unitCandidate = parenUnitMatch[2].trim();
    const exactUnitMatch = unitCandidate.match(MULTI_CHAR_UNIT_RE);
    if (
      exactUnitMatch &&
      exactUnitMatch[0] === unitCandidate &&
      valCandidate.length > 0
    ) {
      return {
        value: valCandidate,
        unit: canonicalizeUnit(unitCandidate),
      };
    }
  }

  const match = trimmed.match(MULTI_CHAR_UNIT_RE);
  if (match && match.index !== undefined && match.index > 0) {
    const valuePart = trimmed.slice(0, match.index).trim();
    const prevChar = valuePart[valuePart.length - 1];
    const unitStartsWithSymbol = /^[°%]/.test(match[0]);
    const prevIsEulerE =
      prevChar === 'e' &&
      (valuePart.length === 1 ||
        !/[a-zA-ZåäöÅÄÖ]/.test(valuePart[valuePart.length - 2]));
    if (
      prevChar &&
      (unitStartsWithSymbol ||
        prevIsEulerE ||
        !/[a-zA-ZåäöÅÄÖ]/.test(prevChar))
    ) {
      return { value: valuePart, unit: canonicalizeUnit(match[0]) };
    }
  }
  return { value: trimmed, unit: '' };
}

function stripOuterParens(s: string): string {
  let cur = s.trim();
  while (cur.startsWith('(') && cur.endsWith(')')) {
    let depth = 0;
    let wrapsAll = true;
    for (let i = 0; i < cur.length; i++) {
      if (cur[i] === '(') depth++;
      else if (cur[i] === ')') depth--;
      if (depth === 0 && i < cur.length - 1) {
        wrapsAll = false;
        break;
      }
    }
    if (!wrapsAll || depth !== 0) break;
    cur = cur.slice(1, -1).trim();
  }
  return cur;
}

function classifyVerdict(
  text: string
): 'yes' | 'no' | 'sometimes' | null {
  const hasNegation = /\b(?:inte|ej|aldrig|falskt|fel|nej)\b/.test(text);
  const hasConditional =
    /\b(?:ibland|endast|bara\s+om|inte\s+alltid|ej\s+alltid)\b/.test(text);

  if (hasConditional) {
    return 'sometimes';
  }

  if (
    hasNegation &&
    /(?:^nej\b|\bfalskt\b|\bfel\b|(?:det|påståendet)\s+(?:stämmer|gäller)\s+(?:inte|ej|aldrig)|\b(?:stämmer|gäller)\s+(?:inte|ej|aldrig)\b|\baldrig\b)/.test(
      text
    )
  ) {
    return 'no';
  }

  if (
    !hasNegation &&
    /(?:^ja\b|\bsant\b|\brätt\b|(?:det|påståendet)\s+(?:stämmer|gäller)|\b(?:stämmer|gäller)(?:\s+alltid)?\b)/.test(
      text
    )
  ) {
    return 'yes';
  }

  return null;
}

function checkReasoningWithFormula(
  studentNormalized: string,
  facitNormalized: string
): boolean {
  const facitVerdict = classifyVerdict(facitNormalized);
  const studentVerdict = classifyVerdict(studentNormalized);

  if (!facitVerdict || facitVerdict !== studentVerdict) {
    return false;
  }

  const mathTokens = facitNormalized
    .split(/[\s.,;:()]+/)
    .filter((tok) => /[0-9^√π/=]/.test(tok) && tok.length >= 2);

  if (mathTokens.length === 0) return true;

  const compactStudent = studentNormalized.replace(/\s+/g, '');
  return mathTokens.every((tok) =>
    compactStudent.includes(tok.replace(/\s+/g, ''))
  );
}

// ============================================================================
// NUMERISK & ALGEBRAISK UTTRYCKSUTVÄRDERING
// ============================================================================

const KNOWN_FN_PREFIXES = [
  'arcsin(',
  'arccos(',
  'arctan(',
  'asin(',
  'acos(',
  'atan(',
  'sqrt(',
  'abs(',
  'exp(',
  'sin(',
  'cos(',
  'tan(',
  'ln(',
  'lg(',
  'log(',
] as const;

function evalMathExpression(
  expr: string,
  vars: Record<string, number> = {}
): number | null {
  const prepared = expr
    .replace(/√\(/g, 'sqrt(')
    .replace(/√(\d+(?:\.\d+)?|[a-zA-Z])/g, 'sqrt($1)')
    .replace(/π/g, 'pi')
    .replace(/·/g, '*')
    .replace(/\s+/g, '');

  if (!prepared || !/^[0-9+\-*/^().a-zA-Z]+$/.test(prepared)) {
    return null;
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
    let left = parsePower();
    while (pos < prepared.length) {
      const ch = prepared[pos];
      if (ch === '*') {
        pos++;
        left *= parsePower();
      } else if (ch === '/') {
        pos++;
        const right = parsePower();
        if (right === 0) return Number.NaN;
        left /= right;
      } else if (canStartImplicitFactor(pos)) {
        left *= parsePower();
      } else {
        break;
      }
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (pos < prepared.length && prepared[pos] === '^') {
      pos++;
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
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
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    if (
      prepared.startsWith('pi', pos) &&
      (pos + 2 >= prepared.length || !/[a-zA-Z]/.test(prepared[pos + 2]))
    ) {
      pos += 2;
      return Math.PI;
    }

    for (const fnPrefix of KNOWN_FN_PREFIXES) {
      if (prepared.startsWith(fnPrefix, pos)) {
        pos += fnPrefix.length;
        const inner = parseExpression();
        if (prepared[pos] !== ')') return Number.NaN;
        pos++;
        switch (fnPrefix) {
          case 'arcsin(':
          case 'asin(':
            return Math.asin(inner);
          case 'arccos(':
          case 'acos(':
            return Math.acos(inner);
          case 'arctan(':
          case 'atan(':
            return Math.atan(inner);
          case 'sqrt(':
            return Math.sqrt(inner);
          case 'abs(':
            return Math.abs(inner);
          case 'exp(':
            return Math.exp(inner);
          case 'sin(':
            return Math.sin(inner);
          case 'cos(':
            return Math.cos(inner);
          case 'tan(':
            return Math.tan(inner);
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

    if (/[a-zA-Z]/.test(prepared[pos])) {
      const varName = prepared[pos];
      pos += 1;
      if (Object.prototype.hasOwnProperty.call(vars, varName)) {
        return vars[varName];
      }
      if (varName === 'e') {
        return Math.E;
      }
      return Number.NaN;
    }

    return Number.NaN;
  };

  const result = parseExpression();
  if (pos !== prepared.length || !Number.isFinite(result)) {
    return null;
  }
  return result;
}

function tryEvalSimpleNumeric(expr: string): number | null {
  return evalMathExpression(expr, {});
}

const TEST_VAR_VALUES = [
  0.37,
  1.43,
  2.71,
  -0.63,
  -1.89,
  3.17,
  0.19,
  -2.41,
  4.13,
  -0.27,
  1.91,
  -3.37,
];

function extractCandidateVariables(expr: string): string[] {
  const stripped = expr
    .replace(
      /\b(?:arcsin|arccos|arctan|asin|acos|atan|sqrt|abs|exp|sin|cos|tan|ln|lg|log|pi)\b/g,
      ''
    )
    .replace(/[^a-zA-Z]/g, '');

  const vars = new Set<string>();
  for (const ch of stripped) {
    if (ch !== 'e') {
      vars.add(ch);
    }
  }
  return Array.from(vars);
}

function areAlgebraicallyEquivalent(
  studentExpr: string,
  facitExpr: string
): boolean {
  if (
    /[,;⇔⇒⇐≈]/.test(studentExpr) ||
    /[,;⇔⇒⇐≈]/.test(facitExpr)
  ) {
    return false;
  }

  const toZeroForm = (s: string): string | null => {
    const parts = s.split('=');
    if (parts.length === 1) return s;
    if (parts.length === 2 && parts[0].trim() && parts[1].trim()) {
      return `(${parts[0].trim()})-(${parts[1].trim()})`;
    }
    return null;
  };

  const sZero = toZeroForm(studentExpr);
  const fZero = toZeroForm(facitExpr);
  if (!sZero || !fZero) return false;

  const isEquation = studentExpr.includes('=') && facitExpr.includes('=');
  if (studentExpr.includes('=') !== facitExpr.includes('=')) {
    return false;
  }

  const varNames = Array.from(
    new Set([
      ...extractCandidateVariables(sZero),
      ...extractCandidateVariables(fZero),
    ])
  );

  if (varNames.length === 0 || varNames.length > 4) {
    return false;
  }

  let validMatches = 0;
  let ratioEstimate: number | null = null;

  for (let sampleIdx = 0; sampleIdx < TEST_VAR_VALUES.length; sampleIdx++) {
    const vars: Record<string, number> = {};
    for (let vIdx = 0; vIdx < varNames.length; vIdx++) {
      const val =
        TEST_VAR_VALUES[(sampleIdx + vIdx * 3) % TEST_VAR_VALUES.length] +
        vIdx * 0.11;
      vars[varNames[vIdx]] = val;
    }

    const sVal = evalMathExpression(sZero, vars);
    const fVal = evalMathExpression(fZero, vars);

    if ((sVal === null) !== (fVal === null)) {
      continue;
    }
    if (sVal === null || fVal === null) {
      continue;
    }

    if (isEquation) {
      if (Math.abs(fVal) < 1e-8) {
        if (Math.abs(sVal) > 1e-6) return false;
        validMatches++;
        continue;
      }
      const r = sVal / fVal;
      if (!Number.isFinite(r) || Math.abs(r) < 1e-8) return false;
      if (ratioEstimate === null) {
        ratioEstimate = r;
      } else if (
        Math.abs(r - ratioEstimate) >
        1e-5 * Math.max(1, Math.abs(ratioEstimate))
      ) {
        return false;
      }
      validMatches++;
    } else {
      const tol = 1e-6 * Math.max(1, Math.abs(fVal));
      if (Math.abs(sVal - fVal) > tol) {
        return false;
      }
      validMatches++;
    }
  }

  return validMatches >= 6;
}

function getNumericTolerance(facitExpr: string, facitNum: number): number {
  let halfUlp = 0;
  const decMatch = facitExpr.trim().match(/^-?\d+\.(\d+)$/);
  if (decMatch) {
    halfUlp = 0.5 * Math.pow(10, -decMatch[1].length);
  }
  return Math.max(1e-4, Math.abs(facitNum) * 1e-3, halfUlp);
}

function extractSubItemValues(multiNormalized: string): string[] | null {
  const parts = multiNormalized
    .split(/(?=(?:^|\s)(?:\d+|[a-f]):)/)
    .map((p) => p.trim())
    .filter((p) => /^(?:\d+|[a-f]):/.test(p));

  if (parts.length < 2) return null;
  return parts.map((p) => p.replace(/^(?:\d+|[a-f]):/, '').trim());
}

function splitTopLevelItems(str: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';

  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(') {
      depth++;
      current += ch;
      continue;
    }
    if (ch === ')') {
      depth = Math.max(0, depth - 1);
      current += ch;
      continue;
    }
    if (depth === 0 && (ch === ',' || ch === ';')) {
      if (current.trim()) parts.push(current.trim());
      current = '';
      continue;
    }
    if (depth === 0) {
      const rest = str.slice(i);
      const wordSep = rest.match(/^\s+(?:och|samt)\s+/i);
      if (wordSep) {
        if (current.trim()) parts.push(current.trim());
        current = '';
        i += wordSep[0].length - 1;
        continue;
      }
    }
    current += ch;
  }

  if (current.trim()) parts.push(current.trim());
  return parts;
}

function areSingleMathItemsEquivalent(
  studentCoreItem: string,
  facitCoreItem: string
): boolean {
  if (studentCoreItem === facitCoreItem) return true;

  let studentWU = splitValueAndUnit(studentCoreItem);
  let facitWU = splitValueAndUnit(facitCoreItem);

  if (
    (facitWU.unit === '°c' || facitWU.unit === '°f') &&
    !studentWU.unit &&
    studentWU.value.endsWith(facitWU.unit[1]) &&
    studentWU.value.length > 1 &&
    /[0-9)]/.test(studentWU.value[studentWU.value.length - 2])
  ) {
    studentWU = {
      value: studentWU.value.slice(0, -1).trim(),
      unit: facitWU.unit,
    };
  } else if (
    (studentWU.unit === '°c' || studentWU.unit === '°f') &&
    !facitWU.unit &&
    facitWU.value.endsWith(studentWU.unit[1]) &&
    facitWU.value.length > 1 &&
    /[0-9)]/.test(facitWU.value[facitWU.value.length - 2])
  ) {
    facitWU = {
      value: facitWU.value.slice(0, -1).trim(),
      unit: studentWU.unit,
    };
  }

  if (!areUnitsCompatible(studentWU.unit, facitWU.unit)) {
    return false;
  }

  const studentVal = stripOuterParens(studentWU.value);
  const facitVal = stripOuterParens(facitWU.value);
  if (studentVal === facitVal) return true;

  const studentValNum = tryEvalSimpleNumeric(studentVal);
  const facitValNum = tryEvalSimpleNumeric(facitVal);
  if (studentValNum !== null && facitValNum !== null) {
    const diff = Math.abs(studentValNum - facitValNum);
    const tol = getNumericTolerance(facitVal, facitValNum);
    if (diff <= tol) return true;
  }

  if (areAlgebraicallyEquivalent(studentVal, facitVal)) {
    return true;
  }

  return false;
}



function parseNamedAssignments(
  raw: string
): Array<{ varName: string; value: string }> | null {
  const withoutDollars = raw
    .replace(/\$+/g, '')
    .replace(/[*_`]+/g, '')
    .replace(/\\(?:text|mathrm|mbox)\{([^}]*)\}/g, ' $1 ')
    .replace(/\\[\s,;!]+|~/g, ' ')
    .replace(/[\u00A0\u200B-\u200D\uFEFF]/g, ' ')
    .replace(/^(?:svar|kortfacit|konstanterna|värdena)\s*:\s*/i, '')
    .replace(/\.\s+[A-ZÅÄÖa-zåäö][\s\S]*$/, '')
    .trim();

  const unwrapped = normalizeArrowsAndSymbols(withoutDollars).replace(
    /(\d),(\d)/g,
    '$1.$2'
  );

  const rawParts = unwrapped
    .split(
      /\r?\n|\s*(?:&|;|\boch\b|\bsamt\b)\s*|\s+(?=[a-zA-ZåäöÅÄÖ](?:_\{?[0-9a-zA-Z]+\}?|[0-9]+)?\s*=)/i
    )
    .flatMap((chunk) => splitTopLevelItems(chunk))
    .map((p) => p.trim())
    .filter(Boolean);

  if (rawParts.length < 2) return null;

  const assignments: Array<{ varName: string; value: string }> = [];
  for (const part of rawParts) {
    const m = part.match(
      /^([a-zA-ZåäöÅÄÖ](?:_\{?[0-9a-zA-Z]+\}?|[0-9]+)?)\s*=\s*(.+)$/
    );
    if (!m) return null;
    const varName = m[1].toLowerCase().replace(/[{}]/g, '');
    const val = normalizeMathCore(m[2]);
    if (!val) return null;
    assignments.push({ varName, value: val });
  }

  const uniqueVars = new Set(assignments.map((a) => a.varName));
  if (uniqueVars.size !== assignments.length) return null;

  return assignments;
}

function splitRootSet(raw: string): string[] {
  const unwrapped = normalizeArrowsAndSymbols(raw).replace(
    /(\d),(\d)/g,
    '$1.$2'
  );
  const rawParts = splitTopLevelItems(unwrapped);

  const items: string[] = [];
  for (const part of rawParts) {
    const core = normalizeMathCore(part);
    if (!core) continue;

    if (core.includes('±')) {
      const plusForm = normalizeMathCore(
        core.replace(/±/g, '+').replace(/^\+/, '')
      );
      const minusForm = normalizeMathCore(core.replace(/±/g, '-'));
      if (plusForm) items.push(plusForm);
      if (minusForm) items.push(minusForm);
    } else {
      items.push(core);
    }
  }

  return items;
}

const PROSE_KEYWORD_STEMS = [
  'grad',
  'koefficient',
  'medelvärde',
  'median',
  'typvärde',
  'variationsbredd',
  'standardavvikelse',
  'area',
  'volym',
  'omkrets',
  'radie',
  'höjd',
  'bredd',
  'längd',
  'summa',
  'kvot',
  'differens',
  'produkt',
  'lutning',
  'riktningskoefficient',
  'konstantterm',
  'period',
  'amplitud',
  'förskjutning',
  'maximivärde',
  'minimivärde',
  'sannolikhet',
  'andel',
  'antal',
] as const;

function findKeywordStem(text: string): string | null {
  const lower = text.toLowerCase();
  for (const stem of PROSE_KEYWORD_STEMS) {
    if (lower.includes(stem)) return stem;
  }
  return null;
}

function extractStudentSubSegments(studentRaw: string): string[] {
  const norm = normalizeArrowsAndSymbols(studentRaw).replace(
    /(\d),(\d)/g,
    '$1.$2'
  );
  const labeled = extractLabeledSubParts(norm);
  const baseChunks = labeled ? labeled.map((p) => p.value) : [norm];

  const segments: string[] = [];
  for (const chunk of baseChunks) {
    const items = splitTopLevelItems(chunk);
    for (const item of items) {
      const trimmed = item.replace(/[.!;:,]+$/, '').trim();
      if (!trimmed) continue;
      segments.push(trimmed);

      const colonIdx = trimmed.indexOf(':');
      if (colonIdx !== -1 && colonIdx < trimmed.length - 1) {
        const afterColon = trimmed.slice(colonIdx + 1).trim();
        if (afterColon) segments.push(afterColon);
      }

      const fnEqMatch = trimmed.match(
        /^(?:[a-zA-Z]'?\([^()]+\)|y)\s*=\s*(.+)$/
      );
      if (fnEqMatch && fnEqMatch[1].trim()) {
        segments.push(fnEqMatch[1].trim());
      }

      const trailingAssign = trimmed.match(
        /^[a-zA-ZåäöÅÄÖ]{2,}\s+([a-zA-Z](?:_[0-9a-zA-Z]+)?\s*=\s*.+)$/
      );
      if (trailingAssign && trailingAssign[1].trim()) {
        segments.push(trailingAssign[1].trim());
      }
    }
  }

  return segments;
}
const INLINE_MEASUREMENT_RE =
  /([+-]?\d+(?:\.\d+)?)\s*(kvadratmillimeter|kvadratcentimeter|kvadratdecimeter|kvadratmeter|kvadratkilometer|kubikmillimeter|kubikcentimeter|kubikdecimeter|kubikmeter|kubikkilometer|mm\^2|cm\^2|dm\^2|m\^2|km\^2|mm2|cm2|dm2|m2|km2|kvm|mm\^3|cm\^3|dm\^3|m\^3|km\^3|mm3|cm3|dm3|m3|km3|kbm|millimeter|centimeter|decimeter|kilometer|meter|mm|cm|dm|km|mil|hektar|ha|ar|milligram|hektogram|kilogram|gram|mg|hg|kg|ton|milliliter|centiliter|deciliter|liter|ml|cl|dl|l|sekunder|sek|minuter|min|timmar|timme|tim|h|dygn|år|kronor|kr|öre|stycken|st|m\/sek|m\/s|km\/h|km\/tim|l\/min|l\/sek|l\/s|l\/tim|l\/h|ml\/min|ml\/sek|ml\/s|g\/cm\^3|g\/cm3|kg\/m\^3|kg\/m3|kr\/st|kr\/kg|kr\/hg|kr\/g|kr\/m|kr\/l|kr\/tim|kr\/h|kr\/min|kr\/mån|kr\/år|°c|°f|a\.e\.?|ae|areaenheter|v\.e\.?|ve|volymenheter|l\.e\.?|le|längdenheter|grader|grad|°|radianer|rad|%|procentenheter|procent|promille)(?=$|[\s.,;:!?()[\]=≈+\-*/<>])/gi;

interface ExtractedMeasurement {
  num: number;
  numStr: string;
  unit: string;
  start: number;
  end: number;
  inParens: boolean;
}

function normalizeProseUnit(rawUnit: string): string {
  const lower = rawUnit.toLowerCase();
  if (lower === 'h') return 'tim';
  return canonicalizeUnit(lower);
}

function extractProseMeasurements(
  normalizedText: string
): ExtractedMeasurement[] {
  const results: ExtractedMeasurement[] = [];
  INLINE_MEASUREMENT_RE.lastIndex = 0;
  let m: RegExpExecArray | null;

  while ((m = INLINE_MEASUREMENT_RE.exec(normalizedText)) !== null) {
    const numStr = m[1];
    const num = Number(numStr);
    if (!Number.isFinite(num)) continue;

    let depth = 0;
    for (let i = 0; i < m.index; i++) {
      if (normalizedText[i] === '(') depth++;
      else if (normalizedText[i] === ')') depth = Math.max(0, depth - 1);
    }

    results.push({
      num,
      numStr,
      unit: normalizeProseUnit(m[2]),
      start: m.index,
      end: m.index + m[0].length,
      inParens: depth > 0,
    });
  }

  return results;
}

function checkProseMeasurementGroups(
  studentRaw: string,
  facitRaw: string
): boolean {
  const facitNorm = normalizeArrowsAndSymbols(facitRaw)
    .replace(/(\d),(\d)/g, '$1.$2')
    .toLowerCase();
  const studentNorm = normalizeArrowsAndSymbols(studentRaw)
    .replace(/(\d),(\d)/g, '$1.$2')
    .toLowerCase();

  // Kräv att facit är en textmening (minst två ord utöver enheter)
  const proseWords = (facitNorm.match(/[a-zåäö]{3,}/g) ?? []).filter(
    (w) =>
      ![
        'mm',
        'cm',
        'dm',
        'km',
        'mil',
        'mg',
        'hg',
        'kg',
        'ton',
        'ml',
        'cl',
        'dl',
        'sek',
        'sekunder',
        'min',
        'minuter',
        'tim',
        'timme',
        'timmar',
        'dygn',
        'kronor',
        'öre',
        'grader',
        'radianer',
        'procent',
        'promille',
        'meter',
        'centimeter',
        'millimeter',
        'kilometer',
        'gram',
        'kilogram',
        'liter',
        'deciliter',
        'centiliter',
        'milliliter',
      ].includes(w)
  );
  if (proseWords.length < 2) return false;

  const facitMeas = extractProseMeasurements(facitNorm);
  if (facitMeas.length < 2) return false;

  // Gruppera likvärdiga alternativ (t.ex. "4 km ... (2 km före stugan)" eller "1.65 h = 99 minuter")
  const groups: Array<Array<{ num: number; numStr: string; unit: string }>> = [
    [{ num: facitMeas[0].num, numStr: facitMeas[0].numStr, unit: facitMeas[0].unit }],
  ];

  for (let i = 1; i < facitMeas.length; i++) {
    const prev = facitMeas[i - 1];
    const curr = facitMeas[i];
    const between = facitNorm.slice(prev.end, curr.start);

    const isParenAlt =
      curr.inParens &&
      !prev.inParens &&
      !/[,;]|(?:\boch\b|\bsamt\b)/.test(between);
    const isEqualityAlt = /^\s*(?:[=≈]|eller|alt\.?)\s*$/.test(between);

    if (isParenAlt || isEqualityAlt) {
      groups[groups.length - 1].push({
        num: curr.num,
        numStr: curr.numStr,
        unit: curr.unit,
      });
    } else {
      groups.push([
        { num: curr.num, numStr: curr.numStr, unit: curr.unit },
      ]);
    }
  }

  if (groups.length < 2) return false;

  const studentMeas = extractProseMeasurements(studentNorm);
  const allStudentNums = Array.from(
    studentNorm.matchAll(/(?<![a-z0-9_.])([+-]?\d+(?:\.\d+)?)(?![a-z0-9_.])/g)
  )
    .map((m) => Number(m[1]))
    .filter((n) => Number.isFinite(n));

  if (studentMeas.length === 0 && allStudentNums.length < groups.length) {
    return false;
  }

  // Kontrollera att eleven inte angett något extra mått med fel värde/enhet
  if (studentMeas.length > 0) {
    const allStudentMeasValid = studentMeas.every((sm) =>
      groups.some((grp) =>
        grp.some(
          (alt) =>
            areUnitsCompatible(sm.unit, alt.unit) &&
            Math.abs(sm.num - alt.num) <=
              getNumericTolerance(alt.numStr, alt.num)
        )
      )
    );
    if (!allStudentMeasValid) return false;
  }

  // Varje efterfrågad storhet (grupp) måste ha minst en träff i elevsvaret
  return groups.every((grp) => {
    const matchedWithUnit = studentMeas.some((sm) =>
      grp.some(
        (alt) =>
          areUnitsCompatible(sm.unit, alt.unit) &&
          Math.abs(sm.num - alt.num) <=
            getNumericTolerance(alt.numStr, alt.num)
      )
    );
    if (matchedWithUnit) return true;

    // Tillåt om eleven utelämnat enheten på ett av talen men skrivit rätt siffervärde
    if (studentMeas.length >= 1) {
      return allStudentNums.some((n) =>
        grp.some(
          (alt) =>
            Math.abs(n - alt.num) <= getNumericTolerance(alt.numStr, alt.num)
        )
      );
    }

    return false;
  });
}

function checkMultiFactProseAnswer(
  studentRaw: string,
  facitRaw: string
): boolean {
  const facitNorm = normalizeArrowsAndSymbols(facitRaw).replace(
    /(\d),(\d)/g,
    '$1.$2'
  );

  const sentences = facitNorm
    .split(/(?:\.\s+(?=[A-ZÅÄÖ0-9])|;\s*)/)
    .map((s) => s.replace(/\.+$/, '').trim())
    .filter(Boolean);

  const subClauses: string[] = [];
  for (const sent of sentences) {
    for (const item of splitTopLevelItems(sent)) {
      if (item.trim()) subClauses.push(item.trim());
    }
  }

  if (subClauses.length < 2) return false;

  interface FactReq {
    kind: 'expr' | 'assign' | 'number';
    expr?: string;
    varName?: string;
    numVal?: number;
    numStr?: string;
    keywordStem?: string | null;
  }

  const requirements: FactReq[] = [];

  for (const clause of subClauses) {
    const fnEqMatch = clause.match(
      /([a-zA-Z]'?\([^()]+\)|y)\s*=\s*([^,;.]+)$/
    );
    if (fnEqMatch && extractCandidateVariables(fnEqMatch[2]).length > 0) {
      requirements.push({
        kind: 'expr',
        expr: fnEqMatch[2].trim(),
      });
      continue;
    }

    const assignMatch = clause.match(
      /(?:^|[\s:])([a-zA-Z])(?:_[0-9a-zA-Z]+)?\s*=\s*([+-]?\d+(?:\.\d+)?(?:\/[+-]?\d+(?:\.\d+)?)?|[^,;.()]+)$/
    );
    if (assignMatch) {
      const varName = assignMatch[1].toLowerCase();
      const rhsRaw = assignMatch[2].trim();
      const numVal = tryEvalSimpleNumeric(normalizeMathCore(rhsRaw));
      if (numVal !== null) {
        requirements.push({
          kind: 'assign',
          varName,
          numVal,
          numStr: rhsRaw,
        });
        continue;
      }
      if (extractCandidateVariables(rhsRaw).length > 0) {
        requirements.push({
          kind: 'expr',
          expr: rhsRaw,
        });
        continue;
      }
    }

    const numMatches = Array.from(
      clause.matchAll(/(?<![a-zA-Z0-9_.])([+-]?\d+(?:\.\d+)?)(?![a-zA-Z0-9_.])/g)
    );
    if (numMatches.length === 1) {
      const numStr = numMatches[0][1];
      const numVal = Number(numStr);
      if (Number.isFinite(numVal)) {
        const prefixText = clause.slice(0, numMatches[0].index ?? 0);
        requirements.push({
          kind: 'number',
          numVal,
          numStr,
          keywordStem: findKeywordStem(prefixText),
        });
      }
    }
  }

  if (requirements.length < 2) return false;

  const studentSegments = extractStudentSubSegments(studentRaw);
  if (studentSegments.length === 0) return false;

  for (const req of requirements) {
    if (req.kind === 'expr' && req.expr) {
      const facitExprCore = normalizeMathCore(req.expr);
      const matched = studentSegments.some((seg) => {
        const segCore = normalizeMathCore(seg);
        return (
          segCore === facitExprCore ||
          areAlgebraicallyEquivalent(segCore, facitExprCore)
        );
      });
      if (!matched) return false;
    } else if (
      req.kind === 'assign' &&
      req.varName &&
      req.numVal !== undefined
    ) {
      const tol = getNumericTolerance(req.numStr ?? '', req.numVal);
      const matched = studentSegments.some((seg) => {
        const segLower = seg.toLowerCase();
        const m = segLower.match(
          new RegExp(
            `(?:^|[\\s:])${req.varName}(?:_[0-9a-zA-Z]+)?\\s*=\\s*(.+)$`
          )
        );
        if (m) {
          const v = tryEvalSimpleNumeric(normalizeMathCore(m[1]));
          return v !== null && Math.abs(v - req.numVal!) <= tol;
        }
        const pureNum = tryEvalSimpleNumeric(normalizeMathCore(segLower));
        return pureNum !== null && Math.abs(pureNum - req.numVal!) <= tol;
      });
      if (!matched) return false;
    } else if (req.kind === 'number' && req.numVal !== undefined) {
      const tol = getNumericTolerance(req.numStr ?? '', req.numVal);

      if (req.keywordStem) {
        const keywordSegments = studentSegments.filter((seg) =>
          seg.toLowerCase().includes(req.keywordStem!)
        );
        if (keywordSegments.length > 0) {
          const keywordMatched = keywordSegments.some((seg) => {
            const nums = Array.from(
              seg.matchAll(
                /(?<![a-zA-Z0-9_.])([+-]?\d+(?:\.\d+)?)(?![a-zA-Z0-9_.])/g
              )
            ).map((m) => Number(m[1]));
            return nums.some(
              (n) => Number.isFinite(n) && Math.abs(n - req.numVal!) <= tol
            );
          });
          if (!keywordMatched) return false;
          continue;
        }
      }

      const anyNumberMatched = studentSegments.some((seg) => {
        const nums = Array.from(
          seg.matchAll(
            /(?<![a-zA-Z0-9_.])([+-]?\d+(?:\.\d+)?)(?![a-zA-Z0-9_.])/g
          )
        ).map((m) => Number(m[1]));
        return nums.some(
          (n) => Number.isFinite(n) && Math.abs(n - req.numVal!) <= tol
        );
      });
      if (!anyNumberMatched) return false;
    }
  }

  return true;
}

export function checkStudentAnswer(
  studentInput: string,
  shortAnswer?: string,
  depth = 0
): boolean {
  if (!shortAnswer || !shortAnswer.trim()) return false;
  const studentTrimmed = studentInput.trim();
  if (!studentTrimmed) return false;

  const cleanedShortAnswer = shortAnswer
    .replace(
      /(?:^|\r?\n|\s+)(?:\*\*|__)?(?:Ledtråd|Hint|Bedömningsanvisning|Kommentar)(?:\*\*|__)?\s*:[\s\S]*$/i,
      ''
    )
    .trim();
  if (!cleanedShortAnswer) return false;

  const expandedShortAnswer = unwrapAlternativeParens(
    cleanedShortAnswer.replace(/\\(?:text|mathrm|mbox)\{([^}]*)\}/g, ' $1 ')
  );

  const facitAlternatives = expandedShortAnswer.split(/\s+\beller\b\s+/i);
  for (const alt of facitAlternatives) {
    const facitAssignments = parseNamedAssignments(alt);
    if (facitAssignments) {
      const studentAssignments = parseNamedAssignments(studentTrimmed);
      if (
        studentAssignments &&
        studentAssignments.length === facitAssignments.length &&
        facitAssignments.every((fItem) => {
          const sItem = studentAssignments.find(
            (s) => s.varName === fItem.varName
          );
          return (
            sItem !== undefined &&
            areSingleMathItemsEquivalent(sItem.value, fItem.value)
          );
        })
      ) {
        return true;
      }
    }
  }

  if (depth < 2) {
    const normStudentApprox = normalizeArrowsAndSymbols(studentTrimmed);
    if (normStudentApprox.includes(' ≈ ')) {
      const studentApproxParts = normStudentApprox
        .split(/\s*≈\s*/)
        .map((p) => p.trim())
        .filter(Boolean);
      if (
        studentApproxParts.length >= 2 &&
        studentApproxParts.every((part) =>
          checkStudentAnswer(part, expandedShortAnswer, depth + 1)
        )
      ) {
        return true;
      }
    }
  }

  if (depth === 0) {
    const preSplitParts = extractLabeledSubParts(expandedShortAnswer);
    if (
      preSplitParts &&
      new Set(preSplitParts.map((p) => p.label)).size === preSplitParts.length
    ) {
      const studentLabeledParts = extractLabeledSubParts(studentTrimmed);
      if (
        studentLabeledParts &&
        studentLabeledParts.length === preSplitParts.length &&
        studentLabeledParts.every(
          (sp, idx) =>
            sp.label === preSplitParts[idx].label &&
            checkStudentAnswer(sp.value, preSplitParts[idx].value, 1)
        )
      ) {
        return true;
      }

      if (!studentLabeledParts) {
        const studentRawItems = splitTopLevelItems(
          normalizeArrowsAndSymbols(studentTrimmed).replace(
            /(\d),(\d)/g,
            '$1.$2'
          )
        );
        if (
          studentRawItems.length === preSplitParts.length &&
          studentRawItems.every((item, idx) =>
            checkStudentAnswer(item, preSplitParts[idx].value, 1)
          )
        ) {
          return true;
        }
      }
    }
  }

  const isPrimitiveFunctionContext =
    /\b[FGH]\s*\(/.test(expandedShortAnswer) ||
    /\b[FGH]\s*\(/.test(studentTrimmed);

  const baseCandidates = expandedShortAnswer
    .split(/\s+(?:eller|alt\.?)\s+/i)
    .map((c) => c.trim())
    .filter(Boolean);

  const candidates: string[] = [];
  for (const rawCandidate of baseCandidates) {
    candidates.push(rawCandidate);
    const normCand = normalizeArrowsAndSymbols(rawCandidate);

    const withoutDvs = normCand.replace(/,\s*d\.?v\.?s\.?\s+.*$/i, '').trim();
    if (withoutDvs && withoutDvs !== normCand) {
      candidates.push(withoutDvs);
    }
    const withoutTrailingParenNote = (withoutDvs || normCand)
      .replace(/^(.+?)\s+\([^()]+\)\s*$/, '$1')
      .trim();
    if (
      withoutTrailingParenNote &&
      withoutTrailingParenNote !== (withoutDvs || normCand)
    ) {
      candidates.push(withoutTrailingParenNote);
    }

    const activeCand = withoutTrailingParenNote || withoutDvs || normCand;
    const topLevelItems = splitTopLevelItems(
      activeCand.replace(/(\d),(\d)/g, '$1.$2')
    );
    const hasMultiItemSep = topLevelItems.length > 1;

    if (topLevelItems.length === 2) {
      const firstEqIdx = topLevelItems[0].indexOf('=');
      const lhs1 =
        firstEqIdx !== -1 ? topLevelItems[0].slice(0, firstEqIdx).trim() : '';
      const secondAssignMatch = topLevelItems[1].match(
        /^([a-zA-ZåäöÅÄÖ](?:_[0-9a-zA-Z]+)?)\s*[=≈]\s*(.+)$/
      );
      if (
        lhs1 &&
        !/^[a-zA-ZåäöÅÄÖ](?:_[0-9a-zA-Z]+)?$/.test(lhs1) &&
        secondAssignMatch
      ) {
        candidates.push(topLevelItems[1]);
        for (const approxPart of topLevelItems[1].split(/\s*≈\s*/)) {
          const trimmedPart = approxPart.trim();
          if (trimmedPart && stripAnswerLabel(trimmedPart)) {
            candidates.push(trimmedPart);
          }
        }
      }
    }

    if (!hasMultiItemSep) {
      if (activeCand.includes(' ≈ ')) {
        for (const approxPart of activeCand.split(/\s*≈\s*/)) {
          const trimmedPart = approxPart.trim();
          if (trimmedPart && stripAnswerLabel(trimmedPart)) {
            candidates.push(trimmedPart);
          }
        }
      }

      const eqParts = activeCand
        .split(/\s*=\s*/)
        .map((p) => p.trim())
        .filter(Boolean);
      if (eqParts.length >= 3) {
        for (let i = 1; i < eqParts.length; i++) {
          if (eqParts[i]) candidates.push(eqParts[i]);
        }
      }
    }
  }

  for (const candidate of candidates) {
    if (depth === 0) {
      const facitLabeledParts = extractLabeledSubParts(candidate);
      if (facitLabeledParts) {
        const studentLabeledParts = extractLabeledSubParts(studentTrimmed);
        if (
          studentLabeledParts &&
          studentLabeledParts.length === facitLabeledParts.length &&
          studentLabeledParts.every(
            (sp, idx) =>
              sp.label === facitLabeledParts[idx].label &&
              checkStudentAnswer(sp.value, facitLabeledParts[idx].value, 1)
          )
        ) {
          return true;
        }

        if (!studentLabeledParts) {
          const studentRawItems = splitTopLevelItems(
            normalizeArrowsAndSymbols(studentTrimmed).replace(
              /(\d),(\d)/g,
              '$1.$2'
            )
          );
          if (
            studentRawItems.length === facitLabeledParts.length &&
            studentRawItems.every((item, idx) =>
              checkStudentAnswer(item, facitLabeledParts[idx].value, 1)
            )
          ) {
            return true;
          }
        }
      }
    }

    const studentMulti = normalizeMultiPartAnswer(studentTrimmed);
    const facitMulti = normalizeMultiPartAnswer(candidate);
    if (studentMulti === facitMulti) return true;

    const facitParts = extractSubItemValues(facitMulti);
    if (facitParts) {
      const studentParts =
        extractSubItemValues(studentMulti) ??
        studentMulti
          .replace(/[·•,;|/]/g, ' ')
          .split(/\s+/)
          .filter(Boolean);
      if (
        studentParts.length === facitParts.length &&
        studentParts.every((part, i) => part === facitParts[i])
      ) {
        return true;
      }
    }

    const studentCore = normalizeMathCore(studentTrimmed);
    const facitCore = normalizeMathCore(candidate);
    if (studentCore === facitCore) return true;

    if (
      isPrimitiveFunctionContext &&
      studentCore.replace(/\+c$/, '') === facitCore.replace(/\+c$/, '')
    ) {
      return true;
    }

    let studentWU = splitValueAndUnit(studentCore);
    let facitWU = splitValueAndUnit(facitCore);

    if (
      (facitWU.unit === '°c' || facitWU.unit === '°f') &&
      !studentWU.unit &&
      studentWU.value.endsWith(facitWU.unit[1]) &&
      studentWU.value.length > 1 &&
      /[0-9)]/.test(studentWU.value[studentWU.value.length - 2])
    ) {
      studentWU = {
        value: studentWU.value.slice(0, -1).trim(),
        unit: facitWU.unit,
      };
    } else if (
      (studentWU.unit === '°c' || studentWU.unit === '°f') &&
      !facitWU.unit &&
      facitWU.value.endsWith(studentWU.unit[1]) &&
      facitWU.value.length > 1 &&
      /[0-9)]/.test(facitWU.value[facitWU.value.length - 2])
    ) {
      facitWU = {
        value: facitWU.value.slice(0, -1).trim(),
        unit: studentWU.unit,
      };
    }

    const unitsCompatible = areUnitsCompatible(studentWU.unit, facitWU.unit);

    if (unitsCompatible) {
      const studentVal = stripOuterParens(studentWU.value);
      const facitVal = stripOuterParens(facitWU.value);
      if (studentVal === facitVal) return true;

      const studentValNum = tryEvalSimpleNumeric(studentVal);
      const facitValNum = tryEvalSimpleNumeric(facitVal);
      if (studentValNum !== null && facitValNum !== null) {
        const diff = Math.abs(studentValNum - facitValNum);
        const tol = getNumericTolerance(facitVal, facitValNum);
        if (diff <= tol) return true;
      }

      if (areAlgebraicallyEquivalent(studentVal, facitVal)) {
        return true;
      }
    }

    if (areAlgebraicallyEquivalent(studentCore, facitCore)) {
      return true;
    }

    if (checkReasoningWithFormula(studentCore, facitCore)) {
      return true;
    }

    const facitAssignments = parseNamedAssignments(candidate);
    if (facitAssignments) {
      const studentAssignments = parseNamedAssignments(studentTrimmed);
      if (
        studentAssignments &&
        studentAssignments.length === facitAssignments.length &&
        facitAssignments.every((fItem) => {
          const sItem = studentAssignments.find(
            (s) => s.varName === fItem.varName
          );
          return (
            sItem !== undefined &&
            areSingleMathItemsEquivalent(sItem.value, fItem.value)
          );
        })
      ) {
        return true;
      }
      continue;
    }

    const studentSet = splitRootSet(studentTrimmed);
    const facitSet = splitRootSet(candidate);
    if (facitSet.length > 1 && studentSet.length === facitSet.length) {
      const used = new Array(facitSet.length).fill(false);
      const allRootsMatched = studentSet.every((sItem) => {
        const matchIdx = facitSet.findIndex(
          (fItem, idx) =>
            !used[idx] && areSingleMathItemsEquivalent(sItem, fItem)
        );
        if (matchIdx === -1) return false;
        used[matchIdx] = true;
        return true;
      });
      if (allRootsMatched) {
        return true;
      }
    }

    const studentNum = tryEvalSimpleNumeric(studentCore);
    const facitNum = tryEvalSimpleNumeric(facitCore);
    if (studentNum !== null && facitNum !== null) {
      const diff = Math.abs(studentNum - facitNum);
      const tol = getNumericTolerance(facitCore, facitNum);
      if (diff <= tol) return true;
    }

    if (
      depth === 0 &&
      (checkMultiFactProseAnswer(studentTrimmed, candidate) ||
        checkProseMeasurementGroups(studentTrimmed, candidate))
    ) {
      return true;
    }
  }

  return false;
}
// ============================================================================
// KRYSSRUTEUPPGIFTER: TOLKNING, RENDERING & RÄTTNING
// ============================================================================

export interface CheckboxOption {
  id: string;
  label: string;
  value: string;
}

export interface ParsedCheckboxPrompt {
  promptBefore: string;
  options: CheckboxOption[];
  columns: 1 | 2;
  promptAfter: string;
}

function splitRowCellsOutsideBraces(row: string): string[] {
  const cells: string[] = [];
  let depth = 0;
  let current = '';

  for (let i = 0; i < row.length; i++) {
    const ch = row[i];
    if (ch === '{') depth++;
    else if (ch === '}') depth = Math.max(0, depth - 1);

    if (ch === '&' && depth === 0) {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }

  if (current.trim() || cells.length > 0) {
    cells.push(current.trim());
  }
  return cells;
}

function stripLeadingCheckboxLatex(cell: string): string | null {
  const trimmed = cell.trim();
  const markerMatch = trimmed.match(
    /^(?:\\text\{\s*(?:\\square|\\Box|☐|□)\s*\}|\\square\b|\\Box\b|[☐□◻⬜])\s*/
  );
  if (!markerMatch) return null;

  let rest = trimmed.slice(markerMatch[0].length);
  rest = rest.replace(/^(?:\\[,;:! ]|\\quad\b|\\qquad\b|~|\s)+/, '').trim();
  if (!rest) return null;

  // Skydda geometrisymboler som \square ABCD
  if (/^[A-Z]{3,5}(?:[^a-zA-Z0-9=+\-*/^]|$)/.test(rest)) {
    return null;
  }

  return rest;
}

function formatArrayCellAsMathLabel(rawInner: string): string {
  const trimmed = rawInner.trim();
  if (trimmed.startsWith('$') && trimmed.endsWith('$')) {
    return trimmed;
  }
  // Om hela cellen är ren text i \text{...}, rendera som vanlig text
  const pureTextMatch = trimmed.match(/^\\text\{([^{}]+)\}$/);
  if (pureTextMatch) {
    return pureTextMatch[1].trim();
  }
  return `$${trimmed}$`;
}

function parseLineCheckboxSegment(
  rawLine: string
): Array<{ label: string; value: string }> | null {
  const trimmed = rawLine.trim();
  if (!trimmed) return null;

  // Dela upp om två kryssrutor ligger på samma rad separerade med >= 3 mellanslag eller tabb
  const chunks = trimmed
    .split(/\t+|\s{3,}(?=(?:[-*]\s*)?(?:\[\s*[xX ]?\s*\]|\$?\s*(?:\\square|\\Box)\b|[☐□◻⬜]))/)
    .map((c) => c.trim())
    .filter(Boolean);

  const parsedChunks: Array<{ label: string; value: string }> = [];

  for (const chunk of chunks) {
    // 1. Markdown-kryssruta: - [ ] Alt, * [ ] Alt, [ ] Alt
    const mdMatch = chunk.match(/^(?:[-*•]\s*)?\[\s*[xX ]?\s*\]\s+(.+)$/);
    if (mdMatch && mdMatch[1].trim()) {
      const content = mdMatch[1].trim();
      parsedChunks.push({ label: content, value: content });
      continue;
    }

    // 2. Unicode-kryssruta: ☐ Alt, □ Alt
    const uniMatch = chunk.match(/^[☐□◻⬜]\s*(.+)$/);
    if (uniMatch && uniMatch[1].trim()) {
      const content = uniMatch[1].trim();
      if (/^[A-Z]{3,5}(?:[^a-zA-Z0-9=+\-*/^]|$)/.test(content)) {
        return null;
      }
      parsedChunks.push({ label: content, value: content });
      continue;
    }

    // 3. Hel rad omsluten av $\square ...$
    const fullDollarMatch = chunk.match(
      /^\$\s*(?:\\square|\\Box)\b\s*([\s\S]+?)\s*\$$/
    );
    if (fullDollarMatch && fullDollarMatch[1].trim()) {
      const inner = fullDollarMatch[1]
        .replace(/^(?:\\[,;:! ]|\\quad\b|\\qquad\b|~|\s)+/, '')
        .trim();
      if (!inner || /^[A-Z]{3,5}(?:[^a-zA-Z0-9=+\-*/^]|$)/.test(inner)) {
        return null;
      }
      const formatted = formatArrayCellAsMathLabel(inner);
      parsedChunks.push({ label: formatted, value: formatted });
      continue;
    }

    // 4. $\square$ Alt eller \square Alt
    const texPrefixMatch = chunk.match(
      /^(?:\$\s*(?:\\square|\\Box)\s*\$|(?:\\square|\\Box)\b)\s*(.+)$/
    );
    if (texPrefixMatch && texPrefixMatch[1].trim()) {
      const content = texPrefixMatch[1]
        .replace(/^(?:\\[,;:! ]|\\quad\b|\\qquad\b|~|\s)+/, '')
        .trim();
      if (!content || /^[A-Z]{3,5}(?:[^a-zA-Z0-9=+\-*/^]|$)/.test(content)) {
        return null;
      }
      const label =
        content.includes('$') || !/[\\^_{}]/.test(content)
          ? content
          : `$${content}$`;
      parsedChunks.push({ label, value: label });
      continue;
    }

    return null;
  }

  return parsedChunks.length > 0 ? parsedChunks : null;
}

export function parseCheckboxPrompt(
  prompt: string
): ParsedCheckboxPrompt | null {
  if (!prompt || !prompt.trim()) return null;

  // 1. LaTeX-uppställning: $$\begin{array}{ll} \square ... & \square ... \end{array}$$
  const arrayRegex =
    /(?:\$\$|\\\[)\s*\\begin\{(array|tabular)\}\{([^}]*)\}([\s\S]*?)\\end\{\1\}\s*(?:\$\$|\\\])/;
  const arrayMatch = arrayRegex.exec(prompt);

  if (arrayMatch) {
    const colSpec = arrayMatch[2] ?? '';
    const body = arrayMatch[3] ?? '';
    const colCount = (colSpec.match(/[lcrpm]/gi) ?? []).length;
    const columns: 1 | 2 = colCount >= 2 ? 2 : 1;

    const rows = body.split(/\\\\(?:\s*\[[^\]]*\])?/);
    const options: CheckboxOption[] = [];
    let validCheckboxCells = 0;

    for (const rawRow of rows) {
      const cleanedRow = rawRow
        .replace(/\\hline/g, '')
        .replace(/\\cline\{[^}]*\}/g, '')
        .trim();
      if (!cleanedRow) continue;

      const cells = splitRowCellsOutsideBraces(cleanedRow);
      for (const cell of cells) {
        if (!cell) continue;
        const inner = stripLeadingCheckboxLatex(cell);
        if (inner) {
          validCheckboxCells++;
          const label = formatArrayCellAsMathLabel(inner);
          options.push({
            id: `cb-${options.length}`,
            label,
            value: label,
          });
        }
      }
    }

    if (validCheckboxCells >= 2) {
      return {
        promptBefore: prompt.slice(0, arrayMatch.index).trim(),
        options,
        columns,
        promptAfter: prompt
          .slice(arrayMatch.index + arrayMatch[0].length)
          .trim(),
      };
    }
  }

  // 2. Radbaserade kryssrutor (☐, □, \square, - [ ])
  const lines = prompt.split(/\r?\n/);
  let inFence = false;
  let blockStart = -1;
  let blockEnd = -1;
  let collected: Array<{ label: string; value: string }> = [];
  let maxItemsPerLine = 1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      if (collected.length >= 2) break;
      blockStart = -1;
      collected = [];
      continue;
    }
    if (inFence) continue;

    if (!line.trim()) {
      // Tillåt enstaka blankrad inne i en pågående krysslista om nästa rad också är en kryssruta
      if (
        blockStart !== -1 &&
        i + 1 < lines.length &&
        parseLineCheckboxSegment(lines[i + 1]) !== null
      ) {
        continue;
      }
      if (collected.length >= 2) break;
      blockStart = -1;
      collected = [];
      continue;
    }

    const parsedLine = parseLineCheckboxSegment(line);
    if (parsedLine) {
      if (blockStart === -1) blockStart = i;
      blockEnd = i;
      maxItemsPerLine = Math.max(maxItemsPerLine, parsedLine.length);
      collected.push(...parsedLine);
    } else {
      if (collected.length >= 2) break;
      blockStart = -1;
      collected = [];
      maxItemsPerLine = 1;
    }
  }

  if (collected.length >= 2 && blockStart !== -1 && blockEnd !== -1) {
    return {
      promptBefore: lines.slice(0, blockStart).join('\n').trim(),
      options: collected.map((item, idx) => ({
        id: `cb-${idx}`,
        label: item.label,
        value: item.value,
      })),
      columns: maxItemsPerLine >= 2 ? 2 : 1,
      promptAfter: lines.slice(blockEnd + 1).join('\n').trim(),
    };
  }

  return null;
}

function normalizeCheckboxTextFallback(raw: string): string {
  return normalizeArrowsAndSymbols(raw)
    .toLowerCase()
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/^(?:\\square|\\Box|[☐□◻⬜])\s*/i, '')
    .replace(/\s+/g, ' ')
    .replace(/[.!;:,]+$/g, '')
    .trim();
}

function matchSingleCheckboxOption(
  expectedRaw: string,
  options: CheckboxOption[]
): number {
  const cleanedExpected = expectedRaw
    .replace(/^(?:\\square|\\Box|[☐□◻⬜])\s*/i, '')
    .trim();
  if (!cleanedExpected) return -1;

  const expectedCore = normalizeMathCore(cleanedExpected);
  const expectedText = normalizeCheckboxTextFallback(cleanedExpected);

  // 1. Matcha mot alternativets innehåll (matematiskt eller textmässigt)
  for (let i = 0; i < options.length; i++) {
    const optCore = normalizeMathCore(options[i].value);
    const optText = normalizeCheckboxTextFallback(options[i].value);

    if (
      optText === expectedText ||
      areSingleMathItemsEquivalent(optCore, expectedCore)
    ) {
      return i;
    }
  }

  // 2. Stöd om kortfacit anger ordningsnummer/bokstav (t.ex. "Alternativ 2", "2", "B")
  const indexLabelMatch = cleanedExpected.match(
    /^(?:alternativ\s*)?([1-9]|[a-h])\.?$/i
  );
  if (indexLabelMatch) {
    const token = indexLabelMatch[1].toLowerCase();
    const idx = /^[1-9]$/.test(token)
      ? Number(token) - 1
      : token.charCodeAt(0) - 'a'.charCodeAt(0);
    if (idx >= 0 && idx < options.length) {
      return idx;
    }
  }

  return -1;
}

export function checkCheckboxAnswer(
  selectedValues: string[],
  options: CheckboxOption[],
  shortAnswer?: string
): boolean {
  if (!shortAnswer || !shortAnswer.trim() || selectedValues.length === 0) {
    return false;
  }

  const selectedIndices = Array.from(
    new Set(
      selectedValues
        .map((val) => options.findIndex((o) => o.value === val))
        .filter((idx) => idx !== -1)
    )
  );
  if (selectedIndices.length === 0) return false;

  let cleanedFacit = shortAnswer
    .trim()
    .replace(/^(?:svar|kortfacit)\s*:\s*/i, '')
    .trim();

  // Ta bort avslutande förklarande parentes om delen före parentesen är själva svaret
  const trailingNoteMatch = cleanedFacit.match(/^(.+?)\s+\(([^()]{8,})\)\s*$/);
  if (
    trailingNoteMatch &&
    !/^[0-9.,+\-*/^xXyY\s]+$/.test(trailingNoteMatch[2])
  ) {
    cleanedFacit = trailingNoteMatch[1].trim();
  }

  // Kontrollera först om hela kortfacit matchar ett enskilt alternativ
  // (viktigt för t.ex. "Båda (1) och (2)" som innehåller ordet "och")
  const wholeMatchIdx = matchSingleCheckboxOption(cleanedFacit, options);
  if (wholeMatchIdx !== -1) {
    return selectedIndices.length === 1 && selectedIndices[0] === wholeMatchIdx;
  }

  // Dela upp kortfacit i delalternativ vid kommatecken, semikolon, "och", "samt", "&" eller radbrytning
  const expectedParts = cleanedFacit
    .split(/\r?\n|\s*&\s*/)
    .flatMap((chunk) => splitTopLevelItems(chunk))
    .map((p) => p.trim())
    .filter(Boolean);

  if (expectedParts.length > 0) {
    const expectedIndices = new Set<number>();
    let allMapped = true;

    for (const part of expectedParts) {
      const idx = matchSingleCheckboxOption(part, options);
      if (idx === -1) {
        allMapped = false;
        break;
      }
      expectedIndices.add(idx);
    }

    if (allMapped && expectedIndices.size > 0) {
      return (
        selectedIndices.length === expectedIndices.size &&
        selectedIndices.every((idx) => expectedIndices.has(idx))
      );
    }
  }

  // Reservkontroll via checkStudentAnswer
  return checkStudentAnswer(selectedValues.join(', '), cleanedFacit);
}

// ============================================================================
// KATEX-, MARKDOWN- OCH FIGURRENDERING
// ============================================================================

function renderKatexSafe(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      strict: false,
    });
  } catch {
    return tex;
  }
}

function stripBrokenSvgCssLeftovers(text: string): string {
  return text
    .replace(/\n?\s*\.lbl(?:-b)?\s*\{font-family:[\s\S]*$/i, '')
    .trim();
}

function MathText({
  text,
  className = '',
  inline = false,
}: {
  text: string;
  className?: string;
  inline?: boolean;
}) {
  const html = useMemo(() => {
    if (!text) return '';
    const cleanedText = stripBrokenSvgCssLeftovers(text);
    const katexBlocks: string[] = [];
    const putKatex = (rendered: string): string => {
      const token = `@@KATEX_${katexBlocks.length}@@`;
      katexBlocks.push(rendered);
      return token;
    };

    let working = cleanedText.replace(
      /\$\$([\s\S]+?)\$\$/g,
      (_match, tex: string) =>
        putKatex(
          inline
            ? renderKatexSafe(tex.trim(), false)
            : `<div class="my-2 overflow-x-auto">${renderKatexSafe(tex.trim(), true)}</div>`
        )
    );

    working = working.replace(/\$([^$\n]+?)\$/g, (_match, tex: string) =>
      putKatex(renderKatexSafe(tex.trim(), false))
    );

    working = working
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    working = working
      .replace(
        /\*\*([^*\n]+?)\*\*/g,
        '<strong class="font-semibold text-slate-950">$1</strong>'
      )
      .replace(/\*([^*\n]+?)\*/g, '<em>$1</em>')
      .replace(
        /`([^`\n]+?)`/g,
        '<code class="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[13px] text-slate-800">$1</code>'
      );

    working = working.replace(/\n/g, inline ? ' ' : '<br />');

    return working.replace(/@@KATEX_(\d+)@@/g, (_match, idxStr: string) => {
      return katexBlocks[Number(idxStr)] ?? '';
    });
  }, [text, inline]);

  if (!html) return null;

  if (inline) {
    return (
      <span
        className={className}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <div
      className={className}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function sanitizeSvgMarkup(rawSvg: string): string {
  return rawSvg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son\w+\s*=\s*"[^"]*"/gi, '')
    .replace(/\son\w+\s*=\s*'[^']*'/gi, '')
    .replace(/\son\w+\s*=\s*[^\s>]+/gi, '')
    .replace(/(href|xlink:href)\s*=\s*["']\s*javascript:[^"']*["']/gi, '');
}

function RawSvgBlock({ rawSvg }: { rawSvg: string }) {
  const safeSvg = useMemo(() => sanitizeSvgMarkup(rawSvg), [rawSvg]);

  return (
    <div
      className="my-3 flex justify-center overflow-x-auto [&_svg]:h-auto [&_svg]:w-full [&_svg]:max-w-[460px]"
      dangerouslySetInnerHTML={{ __html: safeSvg }}
    />
  );
}

function wrapUnaryMinusBeforePow(js: string): string {
  let out = js;
  let i = 0;

  const findClosingParen = (str: string, openIdx: number): number => {
    let depth = 0;
    for (let k = openIdx; k < str.length; k++) {
      if (str[k] === '(') depth++;
      else if (str[k] === ')') {
        depth--;
        if (depth === 0) return k;
      }
    }
    return -1;
  };

  const scanAtomEnd = (str: string, start: number): number => {
    let p = start;
    while (p < str.length && str[p] === ' ') p++;
    if (p >= str.length) return -1;

    if (str[p] === '(') {
      const close = findClosingParen(str, p);
      return close === -1 ? -1 : close + 1;
    }

    const mathCallMatch = str
      .slice(p)
      .match(/^Math\.[a-zA-Z0-9_]+/);
    if (mathCallMatch) {
      p += mathCallMatch[0].length;
      if (str[p] === '(') {
        const close = findClosingParen(str, p);
        return close === -1 ? -1 : close + 1;
      }
      return p;
    }

    const simpleMatch = str
      .slice(p)
      .match(/^(?:[xt]|\d+(?:\.\d+)?)/);
    if (simpleMatch) {
      return p + simpleMatch[0].length;
    }

    return -1;
  };

  while (i < out.length) {
    if (out[i] === '-') {
      let prevIdx = i - 1;
      while (prevIdx >= 0 && out[prevIdx] === ' ') prevIdx--;
      const isUnary =
        prevIdx < 0 || '(+-*/,'.includes(out[prevIdx]);

      if (isUnary) {
        let atomStart = i + 1;
        while (atomStart < out.length && out[atomStart] === ' ') atomStart++;
        const atomEnd = scanAtomEnd(out, atomStart);

        if (atomEnd !== -1 && out.startsWith('**', atomEnd)) {
          let expEnd = atomEnd;
          while (out.startsWith('**', expEnd)) {
            let expStart = expEnd + 2;
            while (
              expStart < out.length &&
              (out[expStart] === '+' || out[expStart] === '-' || out[expStart] === ' ')
            ) {
              expStart++;
            }
            const nextEnd = scanAtomEnd(out, expStart);
            if (nextEnd === -1) break;
            expEnd = nextEnd;
          }

          const wrapped = `-(${out.slice(atomStart, expEnd)})`;
          out = `${out.slice(0, i)}${wrapped}${out.slice(expEnd)}`;
          i += 2;
          continue;
        }
      }
    }
    i++;
  }

  return out;
}

function compileMathFn(expr: string): ((x: number) => number) | null {
  try {
    let cleaned = expr
      .replace(/\$/g, '')
      .replace(/\{\s*,\s*\}/g, ',')
      .replace(/(\d),(\d)/g, '$1.$2')
      .replace(/\\left|\\right/g, '')
      .replace(/\\cdot|\\times|[·×⋅]/g, '*')
      .replace(/²/g, '^2')
      .replace(/³/g, '^3')
      .trim();

    cleaned = cleaned.replace(
      /^(?:[a-zA-ZåäöÅÄÖ]\w*\s*\(\s*[a-zA-Z]\s*\)|y)\s*=\s*/i,
      ''
    );

    let prev = '';
    while (prev !== cleaned) {
      prev = cleaned;
      cleaned = cleaned.replace(
        /\\(?:d|t)?frac\{([^{}]+)\}\{([^{}]+)\}/g,
        '(($1)/($2))'
      );
    }

    cleaned = cleaned
      .replace(
        /\\(arcsin|arccos|arctan|sin|cos|tan|sqrt|abs|ln|lg|log|exp)\b/gi,
        '$1'
      )
      .replace(/\\pi\b/gi, 'pi')
      .replace(/\{/g, '(')
      .replace(/\}/g, ')')
      .replace(/√\(/g, 'sqrt(')
      .replace(/√(\d+(?:\.\d+)?|[a-zA-Z])/g, 'sqrt($1)')
      .replace(/\|([^|]+)\|/g, 'abs($1)');

    let js = cleaned
      .replace(/\b(?:arcsin|asin)\b/gi, 'Math.asin')
      .replace(/\b(?:arccos|acos)\b/gi, 'Math.acos')
      .replace(/\b(?:arctan|atan)\b/gi, 'Math.atan')
      .replace(/\bsin\b/gi, 'Math.sin')
      .replace(/\bcos\b/gi, 'Math.cos')
      .replace(/\btan\b/gi, 'Math.tan')
      .replace(/\bsqrt\b/gi, 'Math.sqrt')
      .replace(/\babs\b/gi, 'Math.abs')
      .replace(/\bln\b/gi, 'Math.log')
      .replace(/\b(?:lg|log10|log)\b/gi, 'Math.log10')
      .replace(/\bexp\b/gi, 'Math.exp')
      .replace(/\bpi\b|π/gi, 'Math.PI')
      .replace(/\be\b/gi, 'Math.E')
      .replace(/\s+/g, '');

    js = js
      .replace(/(\d)([xt(]|Math\.)/g, '$1*$2')
      .replace(/(\))([0-9xt(]|Math\.)/g, '$1*$2')
      .replace(/([xt]|Math\.PI|Math\.E)([xt(]|Math\.)/g, '$1*$2')
      .replace(/([xt]|Math\.PI|Math\.E)(\d)/g, '$1*$2');

    js = wrapUnaryMinusBeforePow(js.replace(/\^/g, '**'));

    // eslint-disable-next-line no-new-func
    const rawFn = Function('x', 't', `"use strict"; return (${js});`) as (
      x: number,
      t: number
    ) => number;
    const fn = (x: number): number => rawFn(x, x);
    void fn(1);
    return fn;
  } catch {
    return null;
  }
}

interface ParsedSplitSideLabel {
  edgeName: string;
  part1: string;
  part2: string;
  unit: string;
  num1: number | null;
  num2: number | null;
  splitPointName?: string;
}

function parseSplitSideLabel(raw?: string): ParsedSplitSideLabel | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/\$/g, '')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .trim();

  const parseNum = (s: string): number | null => {
    const numOnly = s.replace(/\s*(?:cm|mm|dm|m|km|l\.e\.?|ae)\s*$/i, '').trim();
    const n = Number(numOnly.replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  // Format 1: "AD=4, DB=6" eller "AD = 4 cm, DB = 6 cm"
  const eqPairMatch = cleaned.match(
    /^([A-Za-z]{2})\s*=\s*([^,;]+?)\s*(?:,|;|och)\s*([A-Za-z]{2})\s*=\s*([^,;]+)$/i
  );
  if (eqPairMatch) {
    const seg1 = eqPairMatch[1].toUpperCase();
    let val1 = eqPairMatch[2].trim();
    const seg2 = eqPairMatch[3].toUpperCase();
    let val2 = eqPairMatch[4].trim();

    let unit = '';
    const u1 = val1.match(/^(.+?)\s+(cm|mm|dm|m|km|l\.e\.?)$/i);
    if (u1) {
      val1 = u1[1].trim();
      unit = u1[2].trim();
    }
    const u2 = val2.match(/^(.+?)\s+(cm|mm|dm|m|km|l\.e\.?)$/i);
    if (u2) {
      val2 = u2[1].trim();
      if (!unit) unit = u2[2].trim();
    }

    const c1 = seg1.split('');
    const c2 = seg2.split('');
    const shared = c1.find((ch) => c2.includes(ch));
    const end1 = c1.find((ch) => ch !== shared);
    const end2 = c2.find((ch) => ch !== shared);

    if (shared && end1 && end2 && end1 !== end2) {
      const sortedEnds = [end1, end2].sort();
      const firstIsSeg1 = end1 === sortedEnds[0];
      const part1 = firstIsSeg1 ? val1 : val2;
      const part2 = firstIsSeg1 ? val2 : val1;

      return {
        edgeName: sortedEnds.join(''),
        part1,
        part2,
        unit,
        num1: parseNum(part1),
        num2: parseNum(part2),
        splitPointName: shared,
      };
    }
  }

  // Format 2: "4 + 6 cm" eller "AB: 4 + 6"
  const m = cleaned.match(
    /^(?:([A-Za-z]{2})\s*[:(]?\s*)?([^+()]+?)\s*\+\s*([^+()]+?)(?:\s+(cm|mm|dm|m|km|l\.e\.?|ae))?\s*\)?$/i
  );
  if (!m) return null;

  const edgeName = (m[1] ?? '').toUpperCase();
  let part1 = m[2].trim();
  let part2 = m[3].trim();
  let unit = (m[4] ?? '').trim();

  const u1 = part1.match(/^(.+?)\s+(cm|mm|dm|m|km|l\.e\.?)$/i);
  if (u1) {
    part1 = u1[1].trim();
    if (!unit) unit = u1[2].trim();
  }
  const u2 = part2.match(/^(.+?)\s+(cm|mm|dm|m|km|l\.e\.?)$/i);
  if (u2) {
    part2 = u2[1].trim();
    if (!unit) unit = u2[2].trim();
  }

  return {
    edgeName,
    part1,
    part2,
    unit,
    num1: parseNum(part1),
    num2: parseNum(part2),
  };
}

function cleanAngleValueLabel(raw: string): string {
  return raw
    .replace(/\$/g, '')
    .replace(/\^\{\s*\\circ\s*\}|\^\s*\\circ|\\circ\b/g, '°')
    .replace(/\{\s*,\s*\}/g, ',')
    .trim();
}

function upgradeTriangleToCircleIfNeeded(
  spec: Record<string, unknown>,
  fullPrompt?: string
): Record<string, unknown> {
  if (spec.type !== 'triangle' || !fullPrompt) {
    return spec;
  }

  const promptWithoutCode = fullPrompt
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ');

  const isCircleProblem =
    /cirkelns\s+(?:medelpunkt|rand)|omskriven\s+cirkel|randvinkel|medelpunktsvinkel|korda/i.test(
      promptWithoutCode
    );

  if (!isCircleProblem) {
    return spec;
  }

  const centerMatch = promptWithoutCode.match(
    /\b([A-Z])\s*\$?\s*(?:är\s+)?cirkelns\s+medelpunkt|medelpunkt(?:en)?\s+\$?([A-Z])\b/i
  );
  const centerLabel = (centerMatch?.[1] || centerMatch?.[2] || 'O').toUpperCase();

  const vList = Array.isArray(spec.vertices)
    ? spec.vertices.map((v) => String(v).trim().toUpperCase()).filter(Boolean)
    : ['A', 'B', 'C'];
  const vA = vList[0] || 'A';
  const vB = vList[1] || 'B';
  const vC = vList[2] || 'C';
  const circumPoints = [vA, vB, vC];

  const anglesOut: Array<{
    vertex: string;
    from: string;
    to: string;
    label: string;
  }> = [];

  const angleAssignRe =
    /(?:\\angle|∠)\s*([A-Z])([A-Z])([A-Z])\s*=\s*([0-9]+(?:[.,][0-9]+)?\s*(?:\^\{\s*\\circ\s*\}|\^\s*\\circ|°)|[a-zA-Z])/g;
  let m: RegExpExecArray | null;
  while ((m = angleAssignRe.exec(promptWithoutCode)) !== null) {
    const from = m[1].toUpperCase();
    const vertex = m[2].toUpperCase();
    const to = m[3].toUpperCase();
    const label = cleanAngleValueLabel(m[4]);
    if (from && vertex && to && label) {
      anglesOut.push({ vertex, from, to, label });
    }
  }

  const rawSpecAngles = Array.isArray(spec.angles)
    ? (spec.angles as Array<Record<string, unknown>>)
    : [];

  for (const item of rawSpecAngles) {
    const vertex = String(item.vertex ?? '').trim().toUpperCase();
    const label = cleanAngleValueLabel(String(item.label ?? ''));
    if (!vertex || !label) continue;

    let from = String(item.from ?? '').trim().toUpperCase();
    let to = String(item.to ?? '').trim().toUpperCase();

    if (!from || !to) {
      if (vertex === centerLabel) {
        from = circumPoints[0];
        to = circumPoints[1];
      } else {
        const others = circumPoints.filter((p) => p !== vertex);
        if (others.length >= 2) {
          from = others[0];
          to = others[1];
        }
      }
    }

    if (from && to) {
      const alreadyExists = anglesOut.some(
        (a) =>
          a.vertex === vertex &&
          ((a.from === from && a.to === to) || (a.from === to && a.to === from))
      );
      if (!alreadyExists) {
        anglesOut.push({ vertex, from, to, label });
      }
    }
  }

  const segSet = new Set<string>();
  const segmentsOut: Array<[string, string]> = [];
  const addSeg = (p1: string, p2: string) => {
    if (!p1 || !p2 || p1 === p2) return;
    const key = [p1, p2].sort().join('-');
    if (!segSet.has(key)) {
      segSet.add(key);
      segmentsOut.push([p1, p2]);
    }
  };

  for (const ang of anglesOut) {
    addSeg(ang.vertex, ang.from);
    addSeg(ang.vertex, ang.to);
  }

  const usesCenter =
    anglesOut.some(
      (a) =>
        a.vertex === centerLabel ||
        a.from === centerLabel ||
        a.to === centerLabel
    ) ||
    new RegExp(
      `\\b${centerLabel}[${circumPoints.join('')}]|\\b[${circumPoints.join('')}]{1}${centerLabel}\\b`
    ).test(promptWithoutCode);

  if (usesCenter) {
    for (const pt of circumPoints) {
      addSeg(centerLabel, pt);
    }
  }

  if (segmentsOut.length === 0) {
    addSeg(vA, vB);
    addSeg(vB, vC);
    addSeg(vA, vC);
  }

  return {
    type: 'circle',
    centerLabel,
    points: [
      { label: vA, angleDeg: 205 },
      { label: vB, angleDeg: 325 },
      { label: vC, angleDeg: 85 },
    ],
    segments: segmentsOut,
    angles: anglesOut,
  };
}

function FigureBlock({
  rawJson,
  fullPrompt,
}: {
  rawJson: string;
  fullPrompt?: string;
}) {
  const clipId = useId();
  const parsedSpec = useMemo(() => {
    try {
      const cleanedJson = rawJson.replace(/,\s*([}\]])/g, '$1');
      return JSON.parse(cleanedJson) as Record<string, unknown>;
    } catch {
      return null;
    }
  }, [rawJson]);

  const spec = useMemo(() => {
    if (!parsedSpec || typeof parsedSpec !== 'object') return null;
    return upgradeTriangleToCircleIfNeeded(parsedSpec, fullPrompt);
  }, [parsedSpec, fullPrompt]);

  if (!spec || typeof spec !== 'object') {
    return (
      <pre className="my-3 overflow-x-auto rounded-xl bg-slate-100 p-3 text-xs text-slate-700">
        {rawJson}
      </pre>
    );
  }

  if (spec.type === 'unit-circle') {
    const angleDeg = Number(spec.angleDeg ?? 135);
    const angleLabel = String(spec.angleLabel ?? 'v');
    const pointLabel = String(spec.pointLabel ?? 'P');
    const rad = (angleDeg * Math.PI) / 180;
    const cx = 140;
    const cy = 140;
    const r = 95;
    const px = cx + r * Math.cos(rad);
    const py = cy - r * Math.sin(rad);

    return (
      <div className="my-3 flex justify-center">
        <svg
          viewBox="0 0 280 280"
          className="h-60 w-60 rounded-xl border border-slate-200 bg-white p-2"
        >
          <line x1={20} y1={cy} x2={260} y2={cy} stroke="#94a3b8" strokeWidth={1.5} />
          <line x1={cx} y1={20} x2={cx} y2={260} stroke="#94a3b8" strokeWidth={1.5} />
          <circle cx={cx} cy={cy} r={r} fill="none" stroke="#334155" strokeWidth={2} />
          <line x1={cx} y1={cy} x2={px} y2={py} stroke="#4f46e5" strokeWidth={2.5} />
          <circle cx={px} cy={py} r={4.5} fill="#4f46e5" />
          <text
            x={px + (px >= cx ? 8 : -18)}
            y={py + (py <= cy ? -8 : 16)}
            fontSize="13"
            fontWeight="bold"
            fill="#1e1b4b"
          >
            {pointLabel}
          </text>
          <text x={cx + 22} y={cy - 10} fontSize="12" fontWeight="bold" fill="#4f46e5">
            {angleLabel}
          </text>
          <text x={248} y={cy - 6} fontSize="12" fill="#475569">
            x
          </text>
          <text x={cx + 6} y={30} fontSize="12" fill="#475569">
            y
          </text>
        </svg>
      </div>
    );
  }

  if (
    spec.type === 'circle' ||
    spec.type === 'circle-geometry' ||
    spec.type === 'inscribed-triangle'
  ) {
    const W = 320;
    const H = 260;
    const cx = 160;
    const cy = 132;
    const R = 86;

    const showCenter = spec.showCenter !== false;
    const centerLabel =
      typeof spec.centerLabel === 'string' && spec.centerLabel.trim()
        ? spec.centerLabel.trim()
        : 'O';

    type CirclePt = { x: number; y: number; rad?: number; onCircle: boolean };
    const pointMap: Record<string, CirclePt> = {
      [centerLabel]: { x: cx, y: cy, onCircle: false },
      O: { x: cx, y: cy, onCircle: false },
    };

    const defaultAngles = [205, 325, 85, 150, 35, 270];
    const rawPoints = Array.isArray(spec.points) ? spec.points : [];
    const circumferencePoints: Array<{
      label: string;
      x: number;
      y: number;
      rad: number;
    }> = [];

    rawPoints.forEach((entry, idx) => {
      let label = '';
      let angleDeg = defaultAngles[idx % defaultAngles.length];

      if (typeof entry === 'string') {
        label = entry.trim();
      } else if (entry && typeof entry === 'object') {
        const obj = entry as Record<string, unknown>;
        label = String(obj.label ?? obj.name ?? '').trim();
        const candAngle = obj.angleDeg ?? obj.deg ?? obj.angle;
        if (candAngle !== undefined && Number.isFinite(Number(candAngle))) {
          angleDeg = Number(candAngle);
        }
      }

      if (!label) return;
      const rad = (angleDeg * Math.PI) / 180;
      const px = cx + R * Math.cos(rad);
      const py = cy - R * Math.sin(rad);
      pointMap[label] = { x: px, y: py, rad, onCircle: true };
      circumferencePoints.push({ label, x: px, y: py, rad });
    });

    const rawSegments = Array.isArray(spec.segments)
      ? spec.segments
      : Array.isArray(spec.lines)
        ? spec.lines
        : Array.isArray(spec.chords)
          ? spec.chords
          : [];

    const parsedSegments: Array<{
      from: string;
      to: string;
      dashed: boolean;
      label?: string;
    }> = [];

    for (const seg of rawSegments) {
      if (typeof seg === 'string' && seg.trim().length === 2) {
        const s = seg.trim();
        parsedSegments.push({ from: s[0], to: s[1], dashed: false });
      } else if (Array.isArray(seg) && seg.length >= 2) {
        parsedSegments.push({
          from: String(seg[0]).trim(),
          to: String(seg[1]).trim(),
          dashed: false,
        });
      } else if (seg && typeof seg === 'object') {
        const obj = seg as Record<string, unknown>;
        const from = String(obj.from ?? obj.p1 ?? '').trim();
        const to = String(obj.to ?? obj.p2 ?? '').trim();
        if (from && to) {
          parsedSegments.push({
            from,
            to,
            dashed: Boolean(obj.dashed),
            label:
              typeof obj.label === 'string' && obj.label.trim()
                ? obj.label.trim()
                : undefined,
          });
        }
      }
    }

    const rawTangents = Array.isArray(spec.tangents) ? spec.tangents : [];
    const rawAngles = Array.isArray(spec.angles) ? spec.angles : [];

    const centerNeighbors = parsedSegments
      .filter((s) => s.from === centerLabel || s.to === centerLabel)
      .map((s) => (s.from === centerLabel ? s.to : s.from))
      .map((name) => pointMap[name])
      .filter((p): p is CirclePt => Boolean(p));

    let centerLabelX = cx - 13;
    let centerLabelY = cy + 4;
    if (centerNeighbors.length > 0) {
      let sumX = 0;
      let sumY = 0;
      for (const nb of centerNeighbors) {
        const dx = nb.x - cx;
        const dy = nb.y - cy;
        const len = Math.hypot(dx, dy) || 1;
        sumX += dx / len;
        sumY += dy / len;
      }
      const norm = Math.hypot(sumX, sumY);
      if (norm > 0.15) {
        centerLabelX = cx - (sumX / norm) * 14;
        centerLabelY = cy - (sumY / norm) * 14 + 4;
      }
    }

    return (
      <div className="my-3 flex justify-center">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-60 w-full max-w-sm rounded-xl border border-slate-200 bg-white p-2"
        >
          <circle
            cx={cx}
            cy={cy}
            r={R}
            fill="#f8fafc"
            stroke="#312e81"
            strokeWidth={2}
          />

          {rawTangents.map((tItem, idx) => {
            if (!tItem || typeof tItem !== 'object') return null;
            const obj = tItem as Record<string, unknown>;
            const atKey = String(obj.at ?? obj.point ?? '').trim();
            const pt = pointMap[atKey];
            if (!pt || pt.rad === undefined) return null;
            const tx = -Math.sin(pt.rad);
            const ty = -Math.cos(pt.rad);
            const halfLen = Number(obj.length ?? 72);
            return (
              <g key={`tan-${idx}`}>
                <line
                  x1={pt.x - tx * halfLen}
                  y1={pt.y - ty * halfLen}
                  x2={pt.x + tx * halfLen}
                  y2={pt.y + ty * halfLen}
                  stroke="#475569"
                  strokeWidth={1.75}
                />
                {typeof obj.label === 'string' && obj.label.trim() && (
                  <text
                    x={pt.x + tx * (halfLen - 8)}
                    y={pt.y + ty * (halfLen - 8) - 6}
                    fontSize="11.5"
                    fontWeight="bold"
                    fill="#334155"
                  >
                    {obj.label.trim()}
                  </text>
                )}
              </g>
            );
          })}

          {parsedSegments.map((seg, idx) => {
            const p1 = pointMap[seg.from];
            const p2 = pointMap[seg.to];
            if (!p1 || !p2) return null;
            const isRadius =
              seg.from === centerLabel ||
              seg.to === centerLabel ||
              seg.from === 'O' ||
              seg.to === 'O';
            return (
              <g key={`seg-${idx}`}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={isRadius ? '#4f46e5' : '#1e293b'}
                  strokeWidth={isRadius ? 1.75 : 2}
                  strokeDasharray={seg.dashed ? '4 3' : undefined}
                />
                {seg.label && (
                  <text
                    x={(p1.x + p2.x) / 2 + 6}
                    y={(p1.y + p2.y) / 2 - 5}
                    fontSize="11.5"
                    fontWeight="bold"
                    fill="#1e293b"
                  >
                    {seg.label}
                  </text>
                )}
              </g>
            );
          })}

          {rawAngles.map((angItem, idx) => {
            if (!angItem || typeof angItem !== 'object') return null;
            const obj = angItem as Record<string, unknown>;
            const vKey = String(obj.vertex ?? '').trim();
            const label = String(obj.label ?? '').trim();
            const vPt = pointMap[vKey];
            if (!vPt) return null;

            let fromKey = String(obj.from ?? '').trim();
            let toKey = String(obj.to ?? '').trim();

            if (!fromKey || !toKey) {
              const connected = parsedSegments
                .filter((s) => s.from === vKey || s.to === vKey)
                .map((s) => (s.from === vKey ? s.to : s.from));
              if (connected.length >= 2) {
                fromKey = fromKey || connected[0];
                toKey = toKey || connected[1];
              }
            }

            const pFrom = pointMap[fromKey];
            const pTo = pointMap[toKey];
            if (!pFrom || !pTo) return null;

            const dx1 = pFrom.x - vPt.x;
            const dy1 = pFrom.y - vPt.y;
            const len1 = Math.hypot(dx1, dy1) || 1;
            const u1 = { x: dx1 / len1, y: dy1 / len1 };

            const dx2 = pTo.x - vPt.x;
            const dy2 = pTo.y - vPt.y;
            const len2 = Math.hypot(dx2, dy2) || 1;
            const u2 = { x: dx2 / len2, y: dy2 / len2 };

            const a1 = Math.atan2(u1.y, u1.x);
            const a2 = Math.atan2(u2.y, u2.x);
            let diff = a2 - a1;
            while (diff <= -Math.PI) diff += 2 * Math.PI;
            while (diff > Math.PI) diff -= 2 * Math.PI;

            const arcR = 22;
            const sx = vPt.x + arcR * u1.x;
            const sy = vPt.y + arcR * u1.y;
            const ex = vPt.x + arcR * u2.x;
            const ey = vPt.y + arcR * u2.y;
            const sweepFlag = diff >= 0 ? 1 : 0;

            const bx = u1.x + u2.x;
            const by = u1.y + u2.y;
            const bLen = Math.hypot(bx, by) || 1;
            const bis = { x: bx / bLen, y: by / bLen };
            const lx = vPt.x + bis.x * (arcR + 15);
            const ly = vPt.y + bis.y * (arcR + 15) + 4;

            return (
              <g key={`ang-${idx}`}>
                <path
                  d={`M ${sx.toFixed(1)} ${sy.toFixed(1)} A ${arcR} ${arcR} 0 0 ${sweepFlag} ${ex.toFixed(1)} ${ey.toFixed(1)}`}
                  fill="none"
                  stroke="#4f46e5"
                  strokeWidth={1.6}
                />
                {label && (
                  <text
                    x={lx}
                    y={ly}
                    textAnchor="middle"
                    fontSize="11.5"
                    fontWeight="bold"
                    fill="#4f46e5"
                    stroke="#f8fafc"
                    strokeWidth={3.5}
                    strokeLinejoin="round"
                    style={{ paintOrder: 'stroke' }}
                  >
                    {label}
                  </text>
                )}
              </g>
            );
          })}

          {showCenter && (
            <g>
              <circle cx={cx} cy={cy} r={3.5} fill="#1e1b4b" />
              <text
                x={centerLabelX}
                y={centerLabelY}
                textAnchor="middle"
                fontSize="12.5"
                fontWeight="bold"
                fill="#1e1b4b"
                stroke="#f8fafc"
                strokeWidth={3.5}
                strokeLinejoin="round"
                style={{ paintOrder: 'stroke' }}
              >
                {centerLabel}
              </text>
            </g>
          )}

          {circumferencePoints.map((pt) => {
            const lx = pt.x + Math.cos(pt.rad) * 16;
            const ly = pt.y - Math.sin(pt.rad) * 16 + 4;
            return (
              <g key={`pt-${pt.label}`}>
                <circle cx={pt.x} cy={pt.y} r={3.5} fill="#312e81" />
                <text
                  x={lx}
                  y={ly}
                  textAnchor="middle"
                  fontSize="12.5"
                  fontWeight="bold"
                  fill="#1e1b4b"
                >
                  {pt.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  if (spec.type === 'triangle') {
    const sas =
      (spec.sas as {
        a?: number;
        b?: number;
        c?: number;
        angleA?: number;
        angleB?: number;
        angleC?: number;
      }) ?? {};
    const sss = (spec.sss as { a?: number; b?: number; c?: number }) ?? {};
    const sideLabels =
      (spec.sideLabels as { a?: string; b?: string; c?: string }) ?? {};
    const rawAngles = Array.isArray(spec.angles)
      ? (spec.angles as Array<{ vertex?: string; label?: string }>)
      : [];

    let bLen = Number(sas.b ?? sss.b) || 0;
    let cLen = Number(sas.c ?? sss.c) || 0;
    const aLen = Number(sas.a ?? sss.a) || 0;
    let angleARad = ((Number(sas.angleA) || 52) * Math.PI) / 180;

    if (aLen > 0 && bLen > 0 && cLen > 0) {
      const cosA = Math.max(
        -0.96,
        Math.min(0.96, (bLen * bLen + cLen * cLen - aLen * aLen) / (2 * bLen * cLen))
      );
      angleARad = Math.acos(cosA);
    } else if (aLen > 0 && cLen > 0 && sas.angleB !== undefined) {
      const angleBRad = (Number(sas.angleB) * Math.PI) / 180;
      bLen = Math.sqrt(
        Math.max(1e-4, aLen * aLen + cLen * cLen - 2 * aLen * cLen * Math.cos(angleBRad))
      );
      const cosA = Math.max(
        -0.96,
        Math.min(0.96, (bLen * bLen + cLen * cLen - aLen * aLen) / (2 * bLen * cLen))
      );
      angleARad = Math.acos(cosA);
    } else if (aLen > 0 && bLen > 0 && sas.angleC !== undefined) {
      const angleCRad = (Number(sas.angleC) * Math.PI) / 180;
      cLen = Math.sqrt(
        Math.max(1e-4, aLen * aLen + bLen * bLen - 2 * aLen * bLen * Math.cos(angleCRad))
      );
      const cosA = Math.max(
        -0.96,
        Math.min(0.96, (bLen * bLen + cLen * cLen - aLen * aLen) / (2 * bLen * cLen))
      );
      angleARad = Math.acos(cosA);
    }

    if (bLen <= 0) bLen = 8;
    if (cLen <= 0) cLen = 9;

    const W = 330;
    const H = 250;
    const rawBx = cLen;
    const rawCx = bLen * Math.cos(angleARad);
    const rawCy = -bLen * Math.sin(angleARad);

    const minRawX = Math.min(0, rawBx, rawCx);
    const maxRawX = Math.max(0, rawBx, rawCx);
    const minRawY = Math.min(0, rawCy);
    const maxRawY = Math.max(0, rawCy);

    const rawW = Math.max(maxRawX - minRawX, 1e-3);
    const rawH = Math.max(maxRawY - minRawY, 1e-3);
    const scale = Math.min(185 / rawW, 155 / rawH);

    const drawnW = rawW * scale;
    const drawnH = rawH * scale;
    const offsetX = (W - drawnW) / 2 - minRawX * scale;
    const offsetY = (H - drawnH) / 2 - minRawY * scale + 4;

    const Ax = offsetX;
    const Ay = offsetY;
    const Bx = offsetX + rawBx * scale;
    const By = offsetY;
    const Cx = offsetX + rawCx * scale;
    const Cy = offsetY + rawCy * scale;

    type Pt = { x: number; y: number };
    const pts: Record<'A' | 'B' | 'C', Pt> = {
      A: { x: Ax, y: Ay },
      B: { x: Bx, y: By },
      C: { x: Cx, y: Cy },
    };

    const outwardNormal = (p1: Pt, p2: Pt, opp: Pt): Pt => {
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy) || 1;
      let nx = -dy / len;
      let ny = dx / len;
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      if (nx * (opp.x - midX) + ny * (opp.y - midY) > 0) {
        nx = -nx;
        ny = -ny;
      }
      return { x: nx, y: ny };
    };

    const inwardBisector = (v: Pt, u: Pt, w: Pt): Pt => {
      const ux = u.x - v.x;
      const uy = u.y - v.y;
      const uLen = Math.hypot(ux, uy) || 1;
      const wx = w.x - v.x;
      const wy = w.y - v.y;
      const wLen = Math.hypot(wx, wy) || 1;
      const bx = ux / uLen + wx / wLen;
      const by = uy / uLen + wy / wLen;
      const bLenNorm = Math.hypot(bx, by) || 1;
      return { x: bx / bLenNorm, y: by / bLenNorm };
    };

    const rawSplitA = parseSplitSideLabel(sideLabels.a);
    const rawSplitB = parseSplitSideLabel(sideLabels.b);
    const rawSplitC = parseSplitSideLabel(sideLabels.c);

    // Om en etikett t.ex. anger "AD=4, DB=6" vet vi att den hör till AB (sida c)
    // även om AI:n råkade lägga den i sideLabels.b
    const edgeToSideKey = (edge: string): 'a' | 'b' | 'c' | null => {
      const sorted = edge.toUpperCase().split('').sort().join('');
      if (sorted === 'BC') return 'a';
      if (sorted === 'AC') return 'b';
      if (sorted === 'AB') return 'c';
      return null;
    };

    let splitA: ParsedSplitSideLabel | null = null;
    let splitB: ParsedSplitSideLabel | null = null;
    let splitC: ParsedSplitSideLabel | null = null;
    const reassignedSides = new Set<'a' | 'b' | 'c'>();

    for (const [origKey, parsed] of [
      ['a', rawSplitA],
      ['b', rawSplitB],
      ['c', rawSplitC],
    ] as const) {
      if (!parsed) continue;
      const targetKey = edgeToSideKey(parsed.edgeName) ?? origKey;
      if (targetKey !== origKey) {
        reassignedSides.add(origKey);
      }
      if (targetKey === 'a') splitA = parsed;
      else if (targetKey === 'b') splitB = parsed;
      else splitC = parsed;
    }

    // Läs även ut eventuell parallell transversal och sträckor ur uppgiftstexten
    const cleanPromptForTri = (fullPrompt ?? '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
      .replace(/\$/g, '')
      .replace(/\\text\{([^}]*)\}/g, '$1');

    const parallelMatch =
      cleanPromptForTri.match(
        /\b([A-Z]{2})\s*(?:\\parallel|\|\|)\s*([A-Z]{2})\b/
      ) ??
      cleanPromptForTri.match(
        /sträckan\s+([A-Z]{2})\s+(?:är\s+)?parallell\s+med\s+(?:basen|sidan)?\s*([A-Z]{2})\b/i
      );

    let promptTransSeg = '';
    let promptBaseOppSide: 'a' | 'b' | 'c' | null = null;
    if (parallelMatch) {
      const s1 = parallelMatch[1].toUpperCase();
      const s2 = parallelMatch[2].toUpperCase();
      const k1 = edgeToSideKey(s1);
      const k2 = edgeToSideKey(s2);
      if (k2 && !k1) {
        promptTransSeg = s1;
        promptBaseOppSide = k2;
      } else if (k1 && !k2) {
        promptTransSeg = s2;
        promptBaseOppSide = k1;
      }
    }

    const extractPromptSegLen = (segName: string): string | null => {
      if (!segName || segName.length !== 2) return null;
      const rev = `${segName[1]}${segName[0]}`;
      const re = new RegExp(
        `\\b(?:${segName}|${rev})\\s*=\\s*([0-9]+(?:[.,][0-9]+)?(?:\\s*(?:cm|mm|dm|m|km|l\\.e\\.?))?|[a-zA-Z])(?![a-zA-Z0-9])`,
        'i'
      );
      const m = cleanPromptForTri.match(re);
      return m ? m[1].trim() : null;
    };

    const promptTransLabel = promptTransSeg
      ? extractPromptSegLen(promptTransSeg)
      : null;

    interface TransversalDraw {
      apex: 'A' | 'B' | 'C';
      p1: Pt;
      p2: Pt;
      label1: string;
      label2: string;
      seg1A: string;
      seg1B: string;
      seg2A: string;
      seg2B: string;
      transversalLabel?: string;
      oppSide: 'a' | 'b' | 'c';
    }

    let autoTransversal: TransversalDraw | null = null;

    const buildTransversalForApex = (
      apex: 'A' | 'B' | 'C',
      leg1Split: ParsedSplitSideLabel | null,
      leg2Split: ParsedSplitSideLabel | null
    ): TransversalDraw => {
      const oppSide: 'a' | 'b' | 'c' =
        apex === 'A' ? 'a' : apex === 'B' ? 'b' : 'c';
      const apexPt = pts[apex];
      const end1Pt = apex === 'A' ? pts.B : apex === 'B' ? pts.A : pts.A;
      const end2Pt = apex === 'A' ? pts.C : apex === 'B' ? pts.C : pts.B;

      // För apex = B är leg1 = AB (där A är före B i alfabetet), så part1 är vid A och part2 vid B
      const leg1PartFromApex =
        apex === 'B' ? leg1Split?.part2 ?? '' : leg1Split?.part1 ?? '';
      const leg1PartToEnd =
        apex === 'B' ? leg1Split?.part1 ?? '' : leg1Split?.part2 ?? '';
      const leg1NumFromApex =
        apex === 'B' ? leg1Split?.num2 ?? null : leg1Split?.num1 ?? null;
      const leg1NumToEnd =
        apex === 'B' ? leg1Split?.num1 ?? null : leg1Split?.num2 ?? null;

      // För apex = C är leg2 = BC (där B är före C i alfabetet), så part1 är vid B och part2 vid C
      const leg2PartFromApex =
        apex === 'C' ? leg2Split?.part2 ?? '' : leg2Split?.part1 ?? '';
      const leg2PartToEnd =
        apex === 'C' ? leg2Split?.part1 ?? '' : leg2Split?.part2 ?? '';
      const leg2NumFromApex =
        apex === 'C' ? leg2Split?.num2 ?? null : leg2Split?.num1 ?? null;
      const leg2NumToEnd =
        apex === 'C' ? leg2Split?.num1 ?? null : leg2Split?.num2 ?? null;

      const rawT =
        leg1NumFromApex !== null && leg1NumToEnd !== null
          ? leg1NumFromApex / (leg1NumFromApex + leg1NumToEnd)
          : leg2NumFromApex !== null && leg2NumToEnd !== null
            ? leg2NumFromApex / (leg2NumFromApex + leg2NumToEnd)
            : 0.56;
      const t = Math.max(0.22, Math.min(0.78, rawT));

      const unit = leg1Split?.unit || leg2Split?.unit || '';
      const fmt = (val: string) => {
        if (!val) return '';
        return unit && !val.toLowerCase().includes(unit.toLowerCase())
          ? `${val} ${unit}`
          : val;
      };

      let label1 = leg1Split?.splitPointName || '';
      let label2 = leg2Split?.splitPointName || '';
      if (promptTransSeg.length === 2) {
        const [ch1, ch2] = promptTransSeg.split('');
        if (!label1 && !label2) {
          label1 = ch1;
          label2 = ch2;
        } else if (label1 && !label2) {
          label2 = label1 === ch1 ? ch2 : ch1;
        } else if (!label1 && label2) {
          label1 = label2 === ch1 ? ch2 : ch1;
        }
      }
      if (!label1) label1 = label2 === 'D' ? 'E' : 'D';
      if (!label2) label2 = label1 === 'E' ? 'D' : 'E';

      return {
        apex,
        p1: {
          x: apexPt.x + t * (end1Pt.x - apexPt.x),
          y: apexPt.y + t * (end1Pt.y - apexPt.y),
        },
        p2: {
          x: apexPt.x + t * (end2Pt.x - apexPt.x),
          y: apexPt.y + t * (end2Pt.y - apexPt.y),
        },
        label1,
        label2,
        seg1A: fmt(leg1PartFromApex),
        seg1B: fmt(leg1PartToEnd),
        seg2A: fmt(leg2PartFromApex),
        seg2B: fmt(leg2PartToEnd),
        transversalLabel: promptTransLabel ?? undefined,
        oppSide,
      };
    };

    const splitSidesCount = [splitA, splitB, splitC].filter(Boolean).length;

    if (splitSidesCount === 2) {
      if (splitB && splitC && !splitA) {
        autoTransversal = buildTransversalForApex('A', splitC, splitB);
      } else if (splitA && splitC && !splitB) {
        autoTransversal = buildTransversalForApex('B', splitC, splitA);
      } else if (splitA && splitB && !splitC) {
        autoTransversal = buildTransversalForApex('C', splitB, splitA);
      }
    } else if (splitSidesCount === 1) {
      if (splitC) {
        const apex = promptBaseOppSide === 'b' ? 'B' : 'A';
        autoTransversal =
          apex === 'A'
            ? buildTransversalForApex('A', splitC, null)
            : buildTransversalForApex('B', splitC, null);
      } else if (splitB) {
        const apex = promptBaseOppSide === 'c' ? 'C' : 'A';
        autoTransversal =
          apex === 'A'
            ? buildTransversalForApex('A', null, splitB)
            : buildTransversalForApex('C', splitB, null);
      } else if (splitA) {
        const apex = promptBaseOppSide === 'c' ? 'C' : 'B';
        autoTransversal =
          apex === 'B'
            ? buildTransversalForApex('B', null, splitA)
            : buildTransversalForApex('C', null, splitA);
      }
    } else if (promptBaseOppSide && promptTransSeg.length === 2) {
      // Reserv: om sträckorna bara står i uppgiftstexten och inte i sideLabels
      const apex: 'A' | 'B' | 'C' =
        promptBaseOppSide === 'a'
          ? 'A'
          : promptBaseOppSide === 'b'
            ? 'B'
            : 'C';
      const end1Char = apex === 'A' ? 'B' : 'A';
      const end2Char = apex === 'C' ? 'B' : 'C';
      const [p1Name, p2Name] = promptTransSeg.split('');

      const s1A = extractPromptSegLen(`${apex}${p1Name}`) ?? '';
      const s1B = extractPromptSegLen(`${p1Name}${end1Char}`) ?? '';
      const s2A = extractPromptSegLen(`${apex}${p2Name}`) ?? '';
      const s2B = extractPromptSegLen(`${p2Name}${end2Char}`) ?? '';

      const n1A = s1A ? Number(s1A.replace(/[^\d.,]/g, '').replace(',', '.')) : NaN;
      const n1B = s1B ? Number(s1B.replace(/[^\d.,]/g, '').replace(',', '.')) : NaN;
      const n2A = s2A ? Number(s2A.replace(/[^\d.,]/g, '').replace(',', '.')) : NaN;
      const n2B = s2B ? Number(s2B.replace(/[^\d.,]/g, '').replace(',', '.')) : NaN;

      const rawT =
        Number.isFinite(n1A) && Number.isFinite(n1B) && n1A + n1B > 0
          ? n1A / (n1A + n1B)
          : Number.isFinite(n2A) && Number.isFinite(n2B) && n2A + n2B > 0
            ? n2A / (n2A + n2B)
            : 0.56;
      const t = Math.max(0.22, Math.min(0.78, rawT));

      const apexPt = pts[apex];
      const end1Pt = pts[end1Char];
      const end2Pt = pts[end2Char];

      autoTransversal = {
        apex,
        p1: {
          x: apexPt.x + t * (end1Pt.x - apexPt.x),
          y: apexPt.y + t * (end1Pt.y - apexPt.y),
        },
        p2: {
          x: apexPt.x + t * (end2Pt.x - apexPt.x),
          y: apexPt.y + t * (end2Pt.y - apexPt.y),
        },
        label1: p1Name,
        label2: p2Name,
        seg1A: s1A,
        seg1B: s1B,
        seg2A: s2A,
        seg2B: s2B,
        transversalLabel: promptTransLabel ?? undefined,
        oppSide: promptBaseOppSide,
      };
    }
    const vertexNames: Partial<Record<'A' | 'B' | 'C', string>> = {};
    if (Array.isArray(spec.vertices)) {
      if (spec.vertices[0]) vertexNames.A = String(spec.vertices[0]);
      if (spec.vertices[1]) vertexNames.B = String(spec.vertices[1]);
      if (spec.vertices[2]) vertexNames.C = String(spec.vertices[2]);
    } else if (spec.vertices && typeof spec.vertices === 'object') {
      const vObj = spec.vertices as Record<string, unknown>;
      if (vObj.A) vertexNames.A = String(vObj.A);
      if (vObj.B) vertexNames.B = String(vObj.B);
      if (vObj.C) vertexNames.C = String(vObj.C);
    }

    const angleLabels: Array<{ vertex: 'A' | 'B' | 'C'; label: string }> = [];
    for (const item of rawAngles) {
      const vKey = String(item.vertex ?? '').toUpperCase() as 'A' | 'B' | 'C';
      const lbl = String(item.label ?? '').trim();
      if (!lbl || !['A', 'B', 'C'].includes(vKey)) continue;
      if (lbl.toUpperCase() === vKey) {
        vertexNames[vKey] = lbl;
      } else {
        angleLabels.push({ vertex: vKey, label: lbl });
      }
    }

    const allSideText = `${sideLabels.a ?? ''} ${sideLabels.b ?? ''} ${sideLabels.c ?? ''}`;
    if (autoTransversal || /\b(?:AB|BC|AC)\b/i.test(allSideText)) {
      vertexNames.A = vertexNames.A ?? 'A';
      vertexNames.B = vertexNames.B ?? 'B';
      vertexNames.C = vertexNames.C ?? 'C';
    }

    const renderSideLabel = (
      sideKey: 'a' | 'b' | 'c',
      rawLabel: string | undefined,
      p1: Pt,
      p2: Pt,
      opp: Pt
    ) => {
      if (!rawLabel) return null;
      const trimmed = rawLabel.trim();
      if (/^(?:AB|BA|BC|CB|AC|CA)$/i.test(trimmed)) {
        return null;
      }
      if (
        reassignedSides.has(sideKey) ||
        (autoTransversal && autoTransversal.oppSide !== sideKey)
      ) {
        return null;
      }
      const n = outwardNormal(p1, p2, opp);
      const midX = (p1.x + p2.x) / 2 + n.x * 16;
      const midY = (p1.y + p2.y) / 2 + n.y * 16 + 4;
      const anchor =
        Math.abs(n.x) < 0.25 ? 'middle' : n.x > 0 ? 'start' : 'end';

      return (
        <text
          key={sideKey}
          x={midX}
          y={midY}
          textAnchor={anchor}
          fontSize="12"
          fontWeight="bold"
          fill="#1e293b"
        >
          {trimmed}
        </text>
      );
    };

    const renderSubSegment = (
      pStart: Pt,
      pEnd: Pt,
      opp: Pt,
      text: string,
      offset = 15
    ) => {
      const n = outwardNormal(pStart, pEnd, opp);
      const mx = (pStart.x + pEnd.x) / 2 + n.x * offset;
      const my = (pStart.y + pEnd.y) / 2 + n.y * offset + 4;
      const anchor =
        Math.abs(n.x) < 0.25 ? 'middle' : n.x > 0 ? 'start' : 'end';

      return (
        <text
          x={mx}
          y={my}
          textAnchor={anchor}
          fontSize="11.5"
          fontWeight="bold"
          fill="#1e293b"
        >
          {text}
        </text>
      );
    };

    const heightSpec =
      (spec.height as { from?: string; label?: string } | undefined) ??
      (spec.altitude as { from?: string; label?: string } | undefined);

    let heightDraw: {
      fromPt: Pt;
      footPt: Pt;
      label?: string;
    } | null = null;

    if (heightSpec) {
      const fromKey = String(heightSpec.from ?? 'C').toUpperCase() as
        | 'A'
        | 'B'
        | 'C';
      const fromPt = pts[fromKey] ?? pts.C;
      const [base1, base2] =
        fromKey === 'A'
          ? [pts.B, pts.C]
          : fromKey === 'B'
            ? [pts.A, pts.C]
            : [pts.A, pts.B];
      const bx = base2.x - base1.x;
      const by = base2.y - base1.y;
      const lenSq = bx * bx + by * by || 1;
      const proj =
        ((fromPt.x - base1.x) * bx + (fromPt.y - base1.y) * by) / lenSq;
      heightDraw = {
        fromPt,
        footPt: { x: base1.x + proj * bx, y: base1.y + proj * by },
        label: heightSpec.label ? String(heightSpec.label) : undefined,
      };
    }

    const vertexOrder: Array<'A' | 'B' | 'C'> = ['A', 'B', 'C'];

    return (
      <div className="my-3 flex justify-center">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-60 w-full max-w-sm rounded-xl border border-slate-200 bg-white p-2"
        >
          <polygon
            points={`${Ax.toFixed(1)},${Ay.toFixed(1)} ${Bx.toFixed(1)},${By.toFixed(1)} ${Cx.toFixed(1)},${Cy.toFixed(1)}`}
            fill="#eef2ff"
            stroke="#312e81"
            strokeWidth={2}
          />

          {heightDraw && (
            <g>
              <line
                x1={heightDraw.fromPt.x}
                y1={heightDraw.fromPt.y}
                x2={heightDraw.footPt.x}
                y2={heightDraw.footPt.y}
                stroke="#64748b"
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
              {heightDraw.label && (
                <text
                  x={(heightDraw.fromPt.x + heightDraw.footPt.x) / 2 + 8}
                  y={(heightDraw.fromPt.y + heightDraw.footPt.y) / 2}
                  fontSize="11.5"
                  fontWeight="bold"
                  fill="#334155"
                >
                  {heightDraw.label}
                </text>
              )}
            </g>
          )}

{autoTransversal && (() => {
            const {
              apex,
              p1,
              p2,
              label1,
              label2,
              seg1A,
              seg1B,
              seg2A,
              seg2B,
              transversalLabel,
            } = autoTransversal;
            const apexPt = pts[apex];
            const end1Pt = apex === 'A' ? pts.B : pts.A;
            const end2Pt = apex === 'C' ? pts.B : pts.C;

            const n1 = outwardNormal(apexPt, end1Pt, end2Pt);
            const n2 = outwardNormal(apexPt, end2Pt, end1Pt);
            const baseMid = {
              x: (end1Pt.x + end2Pt.x) / 2,
              y: (end1Pt.y + end2Pt.y) / 2,
            };
            const tNorm = outwardNormal(p1, p2, baseMid);
            const tMidX = (p1.x + p2.x) / 2 + tNorm.x * 13;
            const tMidY = (p1.y + p2.y) / 2 + tNorm.y * 13 + 4;

            return (
              <g>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="#4f46e5"
                  strokeWidth={2}
                />
                <circle cx={p1.x} cy={p1.y} r={3.5} fill="#4f46e5" />
                <circle cx={p2.x} cy={p2.y} r={3.5} fill="#4f46e5" />

                <text
                  x={p1.x + n1.x * 14}
                  y={p1.y + n1.y * 14 + 4}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="bold"
                  fill="#4f46e5"
                >
                  {label1}
                </text>
                <text
                  x={p2.x + n2.x * 14}
                  y={p2.y + n2.y * 14 + 4}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="bold"
                  fill="#4f46e5"
                >
                  {label2}
                </text>
                {transversalLabel && (
                  <text
                    x={tMidX}
                    y={tMidY}
                    textAnchor="middle"
                    fontSize="11.5"
                    fontWeight="bold"
                    fill="#1e293b"
                    stroke="#eef2ff"
                    strokeWidth={3.5}
                    strokeLinejoin="round"
                    style={{ paintOrder: 'stroke' }}
                  >
                    {transversalLabel}
                  </text>
                )}

                {renderSubSegment(apexPt, p1, end2Pt, seg1A)}
                {renderSubSegment(p1, end1Pt, end2Pt, seg1B)}
                {renderSubSegment(apexPt, p2, end1Pt, seg2A)}
                {renderSubSegment(p2, end2Pt, end1Pt, seg2B)}
              </g>
            );
          })()}

          {renderSideLabel('c', sideLabels.c, pts.A, pts.B, pts.C)}
          {renderSideLabel('b', sideLabels.b, pts.A, pts.C, pts.B)}
          {renderSideLabel('a', sideLabels.a, pts.B, pts.C, pts.A)}

          {vertexOrder.map((vKey) => {
            const label = vertexNames[vKey];
            if (!label) return null;
            const v = pts[vKey];
            const [u, w] =
              vKey === 'A'
                ? [pts.B, pts.C]
                : vKey === 'B'
                  ? [pts.A, pts.C]
                  : [pts.A, pts.B];
            const bis = inwardBisector(v, u, w);
            const lx = v.x - bis.x * 15;
            const ly = v.y - bis.y * 15 + 4;
            return (
              <text
                key={`vertex-${vKey}`}
                x={lx}
                y={ly}
                textAnchor="middle"
                fontSize="12.5"
                fontWeight="bold"
                fill="#1e1b4b"
              >
                {label}
              </text>
            );
          })}

          {angleLabels.map(({ vertex, label }) => {
            const v = pts[vertex];
            const [u, w] =
              vertex === 'A'
                ? [pts.B, pts.C]
                : vertex === 'B'
                  ? [pts.A, pts.C]
                  : [pts.A, pts.B];
            const bis = inwardBisector(v, u, w);
            const lx = v.x + bis.x * 26;
            const ly = v.y + bis.y * 26 + 4;

            const uLen = Math.hypot(u.x - v.x, u.y - v.y) || 1;
            const wLen = Math.hypot(w.x - v.x, w.y - v.y) || 1;
            const u1 = { x: (u.x - v.x) / uLen, y: (u.y - v.y) / uLen };
            const u2 = { x: (w.x - v.x) / wLen, y: (w.y - v.y) / wLen };
            let diff = Math.atan2(u2.y, u2.x) - Math.atan2(u1.y, u1.x);
            while (diff <= -Math.PI) diff += 2 * Math.PI;
            while (diff > Math.PI) diff -= 2 * Math.PI;
            const arcR = 17;

            return (
              <g key={`angle-${vertex}`}>
                <path
                  d={`M ${(v.x + arcR * u1.x).toFixed(1)} ${(v.y + arcR * u1.y).toFixed(1)} A ${arcR} ${arcR} 0 0 ${diff >= 0 ? 1 : 0} ${(v.x + arcR * u2.x).toFixed(1)} ${(v.y + arcR * u2.y).toFixed(1)}`}
                  fill="none"
                  stroke="#4f46e5"
                  strokeWidth={1.5}
                />
                <text
                  x={lx}
                  y={ly}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="bold"
                  fill="#4f46e5"
                >
                  {label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  if (spec.type === 'graph') {
    const xMin = Number(spec.xMin ?? -5);
    const xMax = Number(spec.xMax ?? 5);
    const yMin = Number(spec.yMin ?? -5);
    const yMax = Number(spec.yMax ?? 5);
    const xLabel = typeof spec.xLabel === 'string' ? spec.xLabel : 'x';
    const yLabel = typeof spec.yLabel === 'string' ? spec.yLabel : 'y';

    const rawFnList: unknown[] = Array.isArray(spec.functions)
      ? spec.functions
      : Array.isArray(spec.curves)
        ? spec.curves
        : Array.isArray(spec.graphs)
          ? spec.graphs
          : spec.fn !== undefined
            ? [spec.fn]
            : spec.function !== undefined
              ? [spec.function]
              : [];

    const functions = rawFnList
      .map((entry) => {
        if (typeof entry === 'string') {
          return { fn: entry };
        }
        if (entry && typeof entry === 'object') {
          const obj = entry as Record<string, unknown>;
          const expr =
            obj.fn ?? obj.expr ?? obj.formula ?? obj.equation ?? obj.f;
          if (typeof expr === 'string') {
            return {
              fn: expr,
              label: typeof obj.label === 'string' ? obj.label : undefined,
              color: typeof obj.color === 'string' ? obj.color : undefined,
            };
          }
        }
        return null;
      })
      .filter(
        (item): item is { fn: string; label?: string; color?: string } =>
          item !== null
      );

    const shaded = Array.isArray(spec.shaded)
      ? (spec.shaded as Array<{
          upper: string;
          lower?: string;
          from: number;
          to: number;
        }>)
      : [];
    const rawPoints = Array.isArray(spec.points) ? spec.points : [];
    const rawLines = Array.isArray(spec.lines)
      ? spec.lines
      : Array.isArray(spec.segments)
        ? spec.segments
        : [];

    const W = 360;
    const H = 250;
    const pad = 34;
    const toSvgX = (x: number) =>
      pad + ((x - xMin) / Math.max(xMax - xMin, 0.001)) * (W - 2 * pad);
    const toSvgY = (y: number) =>
      H - pad - ((y - yMin) / Math.max(yMax - yMin, 0.001)) * (H - 2 * pad);

    const xAxisY = yMin <= 0 && yMax >= 0 ? toSvgY(0) : H - pad;
    const yAxisX = xMin <= 0 && xMax >= 0 ? toSvgX(0) : pad;

    const colors = ['#4f46e5', '#059669', '#d97706'];

    const parsedPoints = rawPoints
      .map((item) => {
        if (Array.isArray(item) && item.length >= 2) {
          return {
            x: Number(item[0]),
            y: Number(item[1]),
            label: item[2] !== undefined ? String(item[2]) : undefined,
          };
        }
        if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          if (Array.isArray(obj.coords) && obj.coords.length >= 2) {
            return {
              x: Number(obj.coords[0]),
              y: Number(obj.coords[1]),
              label: obj.label !== undefined ? String(obj.label) : undefined,
            };
          }
          return {
            x: Number(obj.x),
            y: Number(obj.y),
            label: obj.label !== undefined ? String(obj.label) : undefined,
          };
        }
        return null;
      })
      .filter(
        (p): p is { x: number; y: number; label: string | undefined } =>
          p !== null && Number.isFinite(p.x) && Number.isFinite(p.y)
      );

    return (
      <div className="my-3 flex justify-center">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-60 w-full max-w-sm rounded-xl border border-slate-200 bg-white p-1"
        >
          <defs>
            <clipPath id={clipId}>
              <rect
                x={pad}
                y={pad}
                width={W - 2 * pad}
                height={H - 2 * pad}
              />
            </clipPath>
          </defs>

          <rect
            x={pad}
            y={pad}
            width={W - 2 * pad}
            height={H - 2 * pad}
            fill="none"
            stroke="#f1f5f9"
            strokeWidth={1}
          />

          <g clipPath={`url(#${clipId})`}>
            {shaded.map((sh, idx) => {
              const upFn = compileMathFn(sh.upper);
              const lowFn = compileMathFn(sh.lower ?? '0');
              if (!upFn || !lowFn) return null;
              const steps = 60;
              const pts: string[] = [];
              for (let i = 0; i <= steps; i++) {
                const x = sh.from + ((sh.to - sh.from) * i) / steps;
                pts.push(`${toSvgX(x).toFixed(1)},${toSvgY(upFn(x)).toFixed(1)}`);
              }
              for (let i = steps; i >= 0; i--) {
                const x = sh.from + ((sh.to - sh.from) * i) / steps;
                pts.push(`${toSvgX(x).toFixed(1)},${toSvgY(lowFn(x)).toFixed(1)}`);
              }
              return (
                <polygon
                  key={idx}
                  points={pts.join(' ')}
                  fill="rgba(79, 70, 229, 0.18)"
                />
              );
            })}
          </g>

          <line
            x1={pad}
            y1={xAxisY}
            x2={W - pad}
            y2={xAxisY}
            stroke="#64748b"
            strokeWidth={1.5}
          />
          <line
            x1={yAxisX}
            y1={pad}
            x2={yAxisX}
            y2={H - pad}
            stroke="#64748b"
            strokeWidth={1.5}
          />

          <text
            x={W - pad + 6}
            y={xAxisY + 4}
            fontSize="11"
            fontWeight="bold"
            fill="#475569"
          >
            {xLabel}
          </text>
          <text
            x={yAxisX}
            y={pad - 8}
            textAnchor="middle"
            fontSize="11"
            fontWeight="bold"
            fill="#475569"
          >
            {yLabel}
          </text>
          <text
            x={W - pad}
            y={xAxisY + 14}
            textAnchor="middle"
            fontSize="10"
            fill="#64748b"
          >
            {xMax}
          </text>
          <text
            x={yAxisX - 6}
            y={pad + 4}
            textAnchor="end"
            fontSize="10"
            fill="#64748b"
          >
            {yMax}
          </text>
          {xMin < 0 && (
            <text
              x={pad}
              y={xAxisY + 14}
              textAnchor="middle"
              fontSize="10"
              fill="#64748b"
            >
              {xMin}
            </text>
          )}
          {yMin < 0 && (
            <text
              x={yAxisX - 6}
              y={H - pad}
              textAnchor="end"
              fontSize="10"
              fill="#64748b"
            >
              {yMin}
            </text>
          )}

          <g clipPath={`url(#${clipId})`}>
            {rawLines.map((item, idx) => {
              if (!item || typeof item !== 'object') return null;
              const ln = item as Record<string, unknown>;
              const from = Array.isArray(ln.from) ? ln.from : [ln.x1, ln.y1];
              const to = Array.isArray(ln.to) ? ln.to : [ln.x2, ln.y2];
              const x1 = Number(from[0]);
              const y1 = Number(from[1]);
              const x2 = Number(to[0]);
              const y2 = Number(to[1]);
              if (
                !Number.isFinite(x1) ||
                !Number.isFinite(y1) ||
                !Number.isFinite(x2) ||
                !Number.isFinite(y2)
              ) {
                return null;
              }
              return (
                <line
                  key={idx}
                  x1={toSvgX(x1)}
                  y1={toSvgY(y1)}
                  x2={toSvgX(x2)}
                  y2={toSvgY(y2)}
                  stroke="#94a3b8"
                  strokeWidth={1.5}
                  strokeDasharray={ln.dashed === false ? undefined : '4 3'}
                />
              );
            })}
          </g>

          {functions.map((item, idx) => {
            const fn = compileMathFn(item.fn);
            if (!fn) return null;
            const samples = 240;
            const ySpan = Math.max(yMax - yMin, 1);
            const dParts: string[] = [];
            let penDown = false;
            for (let i = 0; i <= samples; i++) {
              const x = xMin + ((xMax - xMin) * i) / samples;
              const y = fn(x);
              if (
                !Number.isFinite(y) ||
                y < yMin - ySpan * 20 ||
                y > yMax + ySpan * 20
              ) {
                penDown = false;
                continue;
              }
              const sx = toSvgX(x).toFixed(1);
              const sy = toSvgY(y).toFixed(1);
              dParts.push(`${penDown ? 'L' : 'M'} ${sx} ${sy}`);
              penDown = true;
            }
            const strokeColor = item.color || colors[idx % colors.length];
            return (
              <g key={idx}>
                <g clipPath={`url(#${clipId})`}>
                  <path
                    d={dParts.join(' ')}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={2.2}
                  />
                </g>
                {item.label && (
                  <text
                    x={W - pad - 6}
                    y={pad + 14 + idx * 16}
                    textAnchor="end"
                    fontSize="11"
                    fontWeight="bold"
                    fill={strokeColor}
                  >
                    {item.label}
                  </text>
                )}
              </g>
            );
          })}

          {parsedPoints.map((pt, idx) => {
            const sx = toSvgX(pt.x);
            const sy = toSvgY(pt.y);
            const nearRight = pt.x > xMin + (xMax - xMin) * 0.7;
            const nearTop = pt.y > yMin + (yMax - yMin) * 0.85;
            return (
              <g key={idx}>
                <circle
                  cx={sx}
                  cy={sy}
                  r={4}
                  fill="#dc2626"
                  stroke="#ffffff"
                  strokeWidth={1.5}
                />
                {pt.label && (
                  <text
                    x={sx + (nearRight ? -7 : 7)}
                    y={sy + (nearTop ? 14 : -7)}
                    textAnchor={nearRight ? 'end' : 'start'}
                    fontSize="11"
                    fontWeight="bold"
                    fill="#1e293b"
                  >
                    {pt.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  return null;
}

function PromptContent({
  prompt,
  className = 'text-[15px] leading-relaxed text-slate-900',
}: {
  prompt: string;
  className?: string;
}) {
  const segments = useMemo(() => {
    if (!prompt) return [];
    const out: Array<{ kind: 'text' | 'figure' | 'svg'; content: string }> = [];
    const regex =
      /```figur(?:e)?[ \t]*\r?\n([\s\S]*?)```|```(?:json)?[ \t]*\r?\n(\{[\s\S]*?\})\s*```|```svg[ \t]*\r?\n([\s\S]*?)```|(<svg\b[\s\S]*?<\/svg>)/gi;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(prompt)) !== null) {
      if (match.index > lastIndex) {
        out.push({
          kind: 'text',
          content: prompt.slice(lastIndex, match.index).trim(),
        });
      }

      if (match[1] !== undefined) {
        out.push({ kind: 'figure', content: match[1].trim() });
      } else if (match[2] !== undefined) {
        out.push({ kind: 'figure', content: match[2].trim() });
      } else if (match[3] !== undefined) {
        out.push({ kind: 'svg', content: match[3].trim() });
      } else if (match[4] !== undefined) {
        out.push({ kind: 'svg', content: match[4].trim() });
      }

      lastIndex = regex.lastIndex;
    }

    if (lastIndex < prompt.length) {
      out.push({ kind: 'text', content: prompt.slice(lastIndex).trim() });
    }
    return out;
  }, [prompt]);

  return (
    <div className={`space-y-2 ${className}`}>
      {segments.map((seg, i) => {
        if (seg.kind === 'figure') {
          return (
            <FigureBlock
              key={i}
              rawJson={seg.content}
              fullPrompt={prompt}
            />
          );
        }
        if (seg.kind === 'svg') {
          return <RawSvgBlock key={i} rawSvg={seg.content} />;
        }
        return <MathText key={i} text={seg.content} />;
      })}
    </div>
  );
}

export function CheckboxOptionsGrid({
  options = [],
  columns = 1,
  selectedValues = [],
  onToggle,
  disabled = false,
  status = 'idle',
}: {
  options: CheckboxOption[];
  columns: 1 | 2;
  selectedValues: string[];
  onToggle: (value: string) => void;
  disabled?: boolean;
  status?: 'idle' | 'correct' | 'wrong';
}) {
  return (
    <div
      role="group"
      aria-label="Svarsalternativ"
      className={`my-3 grid gap-2.5 ${
        columns === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
      }`}
    >
      {options.map((opt) => {
        const isChecked = selectedValues.includes(opt.value);

        let cardStyle =
          'border-slate-200 bg-white text-slate-900 hover:border-indigo-300 hover:bg-indigo-50/40';
        if (disabled) {
          cardStyle = isChecked
            ? 'border-indigo-300 bg-indigo-50/60 text-slate-900 cursor-default'
            : 'border-slate-200 bg-slate-50/60 text-slate-800 cursor-default';
        } else if (isChecked && status === 'correct') {
          cardStyle =
            'border-emerald-400 bg-emerald-50/80 text-emerald-950 ring-1 ring-emerald-400/40';
        } else if (isChecked && status === 'wrong') {
          cardStyle =
            'border-rose-300 bg-rose-50/60 text-rose-950 ring-1 ring-rose-300/40';
        } else if (isChecked) {
          cardStyle =
            'border-indigo-500 bg-indigo-50/80 text-indigo-950 ring-1 ring-indigo-500/30';
        }

        return (
          <button
            key={opt.id}
            type="button"
            role="checkbox"
            aria-checked={isChecked}
            disabled={disabled}
            onClick={() => onToggle?.(opt.value)}
            className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-[15px] shadow-2xs transition ${cardStyle}`}
          >
            {isChecked ? (
              <CheckSquare
                className={`h-4 w-4 shrink-0 ${
                  status === 'correct'
                    ? 'text-emerald-600'
                    : status === 'wrong'
                      ? 'text-rose-600'
                      : 'text-indigo-600'
                }`}
              />
            ) : (
              <Square className="h-4 w-4 shrink-0 text-slate-400" />
            )}
            <MathText text={opt.label} inline className="leading-snug" />
          </button>
        );
      })}
    </div>
  );
}

// ============================================================================
// HUVUDKOMPONENT: TASKCARD
// ============================================================================

export default function TaskCard({
  task,
  index = 0,
  showCourseBadge = true,
  isSolved = false,
  isInReview = false,
  onSolved,
  onWrongAttempt,
  onToggleReview,
  defaultShowSolution = false,
  hideSelfCheck = false,
  hideAnswers = false,
  forceShowAnswers = false,
  showPrintQr = false,
  onDelete,
  deleting = false,
  onEdit,
  isInExamSet = false,
  onToggleExamSet,
  selectedCheckboxValues,
  onCheckboxChange,
  disableCheckboxInput = false,
}: TaskCardProps) {
  const [studentAnswer, setStudentAnswer] = useState('');
  const [checkStatus, setCheckStatus] = useState<'idle' | 'correct' | 'wrong'>(
    isSolved ? 'correct' : 'idle'
  );
  const [copiedId, setCopiedId] = useState(false);

  const [showScratchpad, setShowScratchpad] = useState(false);
  const [scratchpadText, setScratchpadText] = useState('');
  const [showCalculator, setShowCalculator] = useState(false);
  const [showFormulaSheet, setShowFormulaSheet] = useState(false);
  const [showFullFormulaSheet, setShowFullFormulaSheet] = useState(false);

  const displayTopicLabel = useMemo(
    () => getTopicDisplayLabel(task.course, task.topic),
    [task.course, task.topic]
  );

  const formulaData = useMemo(
    () => resolveFormulaSectionsForTask(task, displayTopicLabel),
    [task, displayTopicLabel]
  );

  const [showHint, setShowHint] = useState(
    !hideAnswers && Boolean(forceShowAnswers && task.hint)
  );
  const [showShortAnswer, setShowShortAnswer] = useState(
    !hideAnswers && Boolean(forceShowAnswers && task.shortAnswer)
  );
  const [showSolution, setShowSolution] = useState(
    !hideAnswers && (defaultShowSolution || Boolean(forceShowAnswers))
  );
  const [showGrading, setShowGrading] = useState(
    !hideAnswers && Boolean(forceShowAnswers && task.grading)
  );

  // Bevisläge (självskattning med checklista)
  const isProof = useMemo(() => isProofTask(task), [task]);
  const proofChecklist = useMemo(
    () => (isProof ? buildProofChecklist(task) : []),
    [isProof, task]
  );
  const [proofReviewOpen, setProofReviewOpen] = useState(
    !hideAnswers && (defaultShowSolution || Boolean(forceShowAnswers))
  );
  const [checkedProofSteps, setCheckedProofSteps] = useState<boolean[]>(() =>
    proofChecklist.map(() => isSolved)
  );
  // Kryssruteuppgifter (flera eller ett valbart alternativ)
  const parsedCheckboxes = useMemo(
    () => parseCheckboxPrompt(task.prompt),
    [task.prompt]
  );
  const isCheckboxTask = Boolean(parsedCheckboxes);
  const [internalSelectedCheckboxes, setInternalSelectedCheckboxes] = useState<
    string[]
  >([]);
  const activeSelectedCheckboxes =
    selectedCheckboxValues ?? internalSelectedCheckboxes;

  const handleToggleCheckboxOption = (value: string) => {
    if (disableCheckboxInput) return;
    const next = activeSelectedCheckboxes.includes(value)
      ? activeSelectedCheckboxes.filter((v) => v !== value)
      : [...activeSelectedCheckboxes, value];

    if (selectedCheckboxValues === undefined) {
      setInternalSelectedCheckboxes(next);
    }
    onCheckboxChange?.(task.id, next);
    if (checkStatus !== 'idle') setCheckStatus('idle');
  };

  const handleCheckCheckboxAnswer = () => {
    if (!parsedCheckboxes || activeSelectedCheckboxes.length === 0) return;
    const ok = checkCheckboxAnswer(
      activeSelectedCheckboxes,
      parsedCheckboxes.options,
      task.shortAnswer || task.solution
    );
    if (ok) {
      setCheckStatus('correct');
      onSolved?.(task.id);
    } else {
      setCheckStatus('wrong');
      onWrongAttempt?.(task.id);
    }
  };

  // Felrapport
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reportComment, setReportComment] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [reportSent, setReportSent] = useState(false);
  const [reportError, setReportError] = useState('');

  // Lärarläge: inline-redigering & bekräftelse vid borttagning
  const [isEditing, setIsEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  const [editCourse, setEditCourse] = useState<CourseName>(
    task.course || DEFAULT_COURSE
  );
  const [editPart, setEditPart] = useState<ExamPart>(
    normalizeExamPart(task.part)
  );
  const [editCalculatorAllowed, setEditCalculatorAllowed] = useState<boolean>(
    task.calculatorAllowed ?? isCalculatorAllowed(task)
  );
  const [editTopic, setEditTopic] = useState<string>(task.topic || '');
  const [editSubtopic, setEditSubtopic] = useState<string>(task.subtopic || '');
  const [editLevel, setEditLevel] = useState<'E' | 'C' | 'A'>(
    task.level || 'E'
  );
  const [editPointsE, setEditPointsE] = useState<number>(task.points?.e ?? 0);
  const [editPointsC, setEditPointsC] = useState<number>(task.points?.c ?? 0);
  const [editPointsA, setEditPointsA] = useState<number>(task.points?.a ?? 0);
  const [editPrompt, setEditPrompt] = useState<string>(task.prompt || '');
  const [editHint, setEditHint] = useState<string>(task.hint || '');
  const [editShortAnswer, setEditShortAnswer] = useState<string>(
    task.shortAnswer || ''
  );
  const [editSolution, setEditSolution] = useState<string>(
    task.solution || ''
  );
  const [editGrading, setEditGrading] = useState<string>(task.grading || '');

  const answerInputRef = useRef<HTMLInputElement | null>(null);
  const shortId = useMemo(() => formatTaskShortId(task), [task]);

  useEffect(() => {
    if (hideAnswers) {
      setShowHint(false);
      setShowShortAnswer(false);
      setShowSolution(false);
      setShowGrading(false);
      setProofReviewOpen(false);
    } else if (forceShowAnswers) {
      if (task.hint) setShowHint(true);
      if (task.shortAnswer) setShowShortAnswer(true);
      setShowSolution(true);
      if (task.grading) setShowGrading(true);
    }
  }, [hideAnswers, forceShowAnswers, task.hint, task.shortAnswer, task.grading]);

  useEffect(() => {
    if (isSolved) {
      setCheckStatus('correct');
      if (isProof) {
        setCheckedProofSteps(proofChecklist.map(() => true));
      }
    }
  }, [isSolved, isProof, proofChecklist]);

  useEffect(() => {
    setShowReportForm(false);
    setReportReason(REPORT_REASONS[0]);
    setReportComment('');
    setReportSent(false);
    setReportError('');
    setShowCalculator(false);
    setShowFullFormulaSheet(false);
    setProofReviewOpen(
      !hideAnswers && (defaultShowSolution || Boolean(forceShowAnswers))
    );
    setCheckedProofSteps(proofChecklist.map(() => isSolved));
    setInternalSelectedCheckboxes([]);
  }, [
    task.id,
    defaultShowSolution,
    forceShowAnswers,
    hideAnswers,
    proofChecklist,
    isSolved,
  ]);

  const checkedProofCount = useMemo(
    () => checkedProofSteps.filter(Boolean).length,
    [checkedProofSteps]
  );

  const allProofStepsChecked =
    proofChecklist.length > 0 && checkedProofCount === proofChecklist.length;

  const displayPart = useMemo(
    () => task.part || normalizeExamPart(task.part),
    [task.part]
  );

  const calcAllowed = useMemo(
    () => task.calculatorAllowed ?? isCalculatorAllowed(task),
    [task]
  );

  const pointsSummary = useMemo(() => {
    const parts: string[] = [];
    if (task.points?.e > 0) parts.push(`${task.points.e} E`);
    if (task.points?.c > 0) parts.push(`${task.points.c} C`);
    if (task.points?.a > 0) parts.push(`${task.points.a} A`);
    return parts.length > 0 ? parts.join(', ') : `1 ${task.level}`;
  }, [task.points, task.level]);

  const editCourseDef = useMemo(
    () =>
      COURSE_CATALOG.find((c) => c.id === editCourse) ?? COURSE_CATALOG[3],
    [editCourse]
  );

  const hasTeacherControls = Boolean(onToggleExamSet || onEdit || onDelete);

  const handleOpenEdit = () => {
    setEditCourse(task.course || DEFAULT_COURSE);
    setEditPart(normalizeExamPart(task.part));
    setEditCalculatorAllowed(task.calculatorAllowed ?? isCalculatorAllowed(task));
    setEditTopic(task.topic || '');
    setEditSubtopic(task.subtopic || '');
    setEditLevel(task.level || 'E');
    setEditPointsE(task.points?.e ?? 0);
    setEditPointsC(task.points?.c ?? 0);
    setEditPointsA(task.points?.a ?? 0);
    setEditPrompt(task.prompt || '');
    setEditHint(task.hint || '');
    setEditShortAnswer(task.shortAnswer || '');
    setEditSolution(task.solution || '');
    setEditGrading(task.grading || '');
    setEditError('');
    setConfirmDelete(false);
    setIsEditing(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onEdit) return;
    if (!editPrompt.trim()) {
      setEditError('Uppgiftstexten får inte vara tom.');
      return;
    }

    setSavingEdit(true);
    setEditError('');
    try {
      const updatedTask: MathTask = {
        ...task,
        course: editCourse,
        part: editPart,
        calculatorAllowed: editCalculatorAllowed,
        topic: editTopic,
        subtopic: editSubtopic.trim() || undefined,
        level: editLevel,
        points: {
          e: Math.max(0, Math.round(Number(editPointsE) || 0)),
          c: Math.max(0, Math.round(Number(editPointsC) || 0)),
          a: Math.max(0, Math.round(Number(editPointsA) || 0)),
        },
        prompt: editPrompt.trim(),
        hint: editHint.trim() || undefined,
        shortAnswer: editShortAnswer.trim() || undefined,
        solution: editSolution.trim(),
        grading: editGrading.trim() || undefined,
      };

      await onEdit(updatedTask);
      setIsEditing(false);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Kunde inte spara ändringarna.'
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(shortId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1500);
    } catch {
      // Ignorera om urklipp blockeras
    }
  };

  const handleInsertSnippet = (snippet: string) => {
    const el = answerInputRef.current;
    if (!el) {
      setStudentAnswer((prev) => `${prev}${snippet}`);
      return;
    }
    const start = el.selectionStart ?? studentAnswer.length;
    const end = el.selectionEnd ?? studentAnswer.length;
    const needsSpaceBefore =
      start > 0 &&
      !studentAnswer[start - 1].match(/[\s.(]/) &&
      ['⇒', '⇐', '⇔', 'Saknar lösning'].includes(snippet);
    const prefix = needsSpaceBefore ? ' ' : '';
    const suffix = ['⇒', '⇐', '⇔'].includes(snippet) ? ' ' : '';
    const inserted = `${prefix}${snippet}${suffix}`;

    const next =
      studentAnswer.slice(0, start) + inserted + studentAnswer.slice(end);
    setStudentAnswer(next);
    if (checkStatus !== 'idle') setCheckStatus('idle');

    setTimeout(() => {
      el.focus();
      const pos = start + inserted.length;
      el.setSelectionRange(pos, pos);
    }, 10);
  };

  const handleCheckAnswer = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!studentAnswer.trim()) return;

    const ok = checkStudentAnswer(
      studentAnswer,
      task.shortAnswer || task.solution
    );
    if (ok) {
      setCheckStatus('correct');
      onSolved?.(task.id);
    } else {
      setCheckStatus('wrong');
      onWrongAttempt?.(task.id);
    }
  };

  const handleStartProofSelfCheck = () => {
    setProofReviewOpen(true);
    setShowSolution(true);
    if (task.grading) {
      setShowGrading(true);
    }
  };

  const handleToggleProofStep = (idx: number) => {
    setCheckedProofSteps((prev) => {
      const next = proofChecklist.map((_, i) => Boolean(prev[i]));
      next[idx] = !next[idx];
      return next;
    });
    if (checkStatus !== 'idle') {
      setCheckStatus('idle');
    }
  };

  const handleConfirmProofPassed = () => {
    setCheckStatus('correct');
    onSolved?.(task.id);
  };

  const handleConfirmProofNeedsPractice = () => {
    setCheckStatus('wrong');
    onWrongAttempt?.(task.id);
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingReport) return;

    setSubmittingReport(true);
    setReportError('');
    try {
      await submitTaskReport({
        taskId: task.id,
        shortId,
        course: task.course || DEFAULT_COURSE,
        topic: displayTopicLabel,
        reason: reportReason,
        comment: reportComment,
      });
      setReportSent(true);
      setShowReportForm(false);
      setReportComment('');
    } catch (err) {
      setReportError(
        err instanceof Error
          ? err.message
          : 'Kunde inte skicka felanmälan just nu.'
      );
    } finally {
      setSubmittingReport(false);
    }
  };

  const handleAppendCalcLineToScratchpad = (line: string) => {
    setShowScratchpad(true);
    setScratchpadText((prev) => {
      const trimmed = prev.trimEnd();
      return trimmed ? `${trimmed}\n${line}` : line;
    });
  };

  const handleUseCalcValueAsAnswer = (val: string) => {
    setStudentAnswer(val);
    if (checkStatus !== 'idle') setCheckStatus('idle');
    answerInputRef.current?.focus();
  };

  return (
    <article
      className={`border border-slate-200 bg-white p-5 shadow-sm transition ${
        hasTeacherControls ? 'rounded-b-2xl border-t-0' : 'rounded-2xl'
      }`}
    >
      {/* Topprad: Uppgiftsnummer, uppgifts-ID, kurs, delprov, räknare & poäng */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-bold text-white">
            Uppgift {index + 1}
          </span>

          <button
            type="button"
            onClick={handleCopyId}
            title={`Uppgifts-ID: ${task.id} (klicka för att kopiera)`}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2 py-1 font-mono text-[11px] font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-900"
          >
            <span>{copiedId ? 'Kopierat!' : shortId}</span>
            <Copy className="h-3 w-3 opacity-60" />
          </button>

          {showCourseBadge && task.course && (
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-800">
              {task.course}
            </span>
          )}

          <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700">
            {displayPart}
          </span>

          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
              calcAllowed
                ? 'bg-emerald-50 text-emerald-800'
                : 'bg-amber-50 text-amber-800'
            }`}
          >
            <Calculator className="h-3.5 w-3.5" />
            <span>
              {calcAllowed
                ? 'Digitala verktyg tillåtna'
                : 'Utan digitala verktyg'}
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
            {displayTopicLabel}
            {task.subtopic ? ` · ${task.subtopic}` : ''}
          </span>

          <span className="rounded-lg bg-indigo-50 px-2.5 py-1 font-bold text-indigo-900">
            Nivå {task.level} ({pointsSummary})
          </span>

          {showPrintQr && (
            <TaskSolutionQr
              task={task}
              isBuiltin={
                !task.id ||
                task.id.startsWith('builtin-') ||
                task.id.startsWith('gen-')
              }
            />
          )}
        </div>
      </div>

      {/* Lärarverktyg: Lägg i provhäfte, Redigera, Ta bort */}
      {hasTeacherControls && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {onToggleExamSet && (
              <button
                type="button"
                onClick={() => onToggleExamSet(task)}
                className={`group inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold transition ${
                  isInExamSet
                    ? 'border-emerald-300 bg-emerald-100 text-emerald-900 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800'
                    : 'border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-50'
                }`}
              >
                {isInExamSet ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700 group-hover:hidden" />
                    <X className="hidden h-3.5 w-3.5 text-rose-600 group-hover:inline" />
                    <span className="group-hover:hidden">I provet</span>
                    <span className="hidden group-hover:inline">
                      Ta bort ur provet
                    </span>
                  </>
                ) : (
                  <>
                    <FilePlus2 className="h-3.5 w-3.5 text-indigo-600" />
                    <span>+ Lägg i häfte</span>
                  </>
                )}
              </button>
            )}

            {onEdit && !isEditing && (
              <button
                type="button"
                onClick={handleOpenEdit}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                <Pencil className="h-3.5 w-3.5 text-slate-500" />
                <span>Redigera</span>
              </button>
            )}
          </div>

          {onDelete && (
            <div className="flex items-center gap-1.5">
              {confirmDelete ? (
                <>
                  <span className="font-medium text-rose-800">
                    Radera permanent?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDelete(false);
                      onDelete(task.id);
                    }}
                    disabled={deleting}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>{deleting ? 'Tar bort...' : 'Ja, ta bort'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    disabled={deleting}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Avbryt
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  disabled={deleting}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{deleting ? 'Tar bort...' : 'Ta bort'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Inline-redigeringsformulär för lärare */}
      {isEditing ? (
        <form
          onSubmit={handleSaveEdit}
          className="space-y-4 rounded-2xl border-2 border-indigo-300 bg-indigo-50/40 p-4 text-xs"
        >
          <div className="flex items-center justify-between border-b border-indigo-200 pb-2">
            <span className="font-bold text-indigo-950">
              Redigera uppgift {shortId}
            </span>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              disabled={savingEdit}
              className="rounded p-1 text-slate-500 hover:bg-white hover:text-slate-800"
              aria-label="Stäng redigering"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {editError && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 font-medium text-rose-800">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{editError}</span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Kurs
              </label>
              <select
                value={editCourse}
                onChange={(e) => {
                  const nextCourse = e.target.value as CourseName;
                  setEditCourse(nextCourse);
                  const nextDef = COURSE_CATALOG.find(
                    (c) => c.id === nextCourse
                  );
                  if (
                    nextDef &&
                    !nextDef.topics.some((t) => t.title === editTopic)
                  ) {
                    setEditTopic(nextDef.topics[0]?.title ?? editTopic);
                  }
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                {COURSE_CATALOG.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.shortTitle}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Delprov
              </label>
              <select
                value={editPart}
                onChange={(e) => {
                  const nextPart = e.target.value as ExamPart;
                  setEditPart(nextPart);
                  setEditCalculatorAllowed(nextPart === 'Delprov B');
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                <option value="Delprov A">Delprov A</option>
                <option value="Delprov B">Delprov B</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Digitala verktyg
              </label>
              <select
                value={editCalculatorAllowed ? 'allowed' : 'forbidden'}
                onChange={(e) =>
                  setEditCalculatorAllowed(e.target.value === 'allowed')
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                <option value="forbidden">Utan digitala verktyg</option>
                <option value="allowed">Digitala verktyg tillåtna</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Nivå & poäng (E / C / A)
              </label>
              <div className="flex items-center gap-1.5">
                <select
                  value={editLevel}
                  onChange={(e) =>
                    setEditLevel(e.target.value as 'E' | 'C' | 'A')
                  }
                  aria-label="Huvudnivå"
                  className="rounded-xl border border-slate-300 bg-white px-2 py-2 font-bold text-slate-800 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="E">E</option>
                  <option value="C">C</option>
                  <option value="A">A</option>
                </select>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={editPointsE}
                  onChange={(e) => setEditPointsE(Number(e.target.value))}
                  title="E-poäng"
                  className="w-11 rounded-xl border border-slate-300 bg-white px-1.5 py-2 text-center font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
                />
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={editPointsC}
                  onChange={(e) => setEditPointsC(Number(e.target.value))}
                  title="C-poäng"
                  className="w-11 rounded-xl border border-slate-300 bg-white px-1.5 py-2 text-center font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
                />
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={editPointsA}
                  onChange={(e) => setEditPointsA(Number(e.target.value))}
                  title="A-poäng"
                  className="w-11 rounded-xl border border-slate-300 bg-white px-1.5 py-2 text-center font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Ämnesområde
              </label>
              <select
                value={editTopic}
                onChange={(e) => setEditTopic(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                {!editCourseDef.topics.some((t) => t.title === editTopic) &&
                  editTopic && (
                    <option value={editTopic}>{editTopic}</option>
                  )}
                {editCourseDef.topics.map((t) => (
                  <option key={t.title} value={t.title}>
                    {getTopicDisplayLabel(editCourse, t.title)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Moment (lämna tomt för auto-klassning)
              </label>
              <input
                type="text"
                value={editSubtopic}
                onChange={(e) => setEditSubtopic(e.target.value)}
                placeholder="t.ex. Andragradsekvationer"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Uppgiftstext (stöder LaTeX $...$ och $$...$$)
            </label>
            <textarea
              rows={4}
              value={editPrompt}
              onChange={(e) => setEditPrompt(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white p-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Kortfacit (för självrättning)
              </label>
              <input
                type="text"
                value={editShortAnswer}
                onChange={(e) => setEditShortAnswer(e.target.value)}
                placeholder="t.ex. x = 4"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Ledtråd
              </label>
              <input
                type="text"
                value={editHint}
                onChange={(e) => setEditHint(e.target.value)}
                placeholder="Valfri ledtråd till eleven..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Utförligt lösningsförslag
            </label>
            <textarea
              rows={4}
              value={editSolution}
              onChange={(e) => setEditSolution(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white p-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Bedömningsanvisning
            </label>
            <textarea
              rows={2}
              value={editGrading}
              onChange={(e) => setEditGrading(e.target.value)}
              placeholder="Valfri poängfördelning och bedömningsstöd..."
              className="w-full rounded-xl border border-slate-300 bg-white p-2.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              disabled={savingEdit}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Avbryt
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingEdit ? 'Sparar...' : 'Spara ändringar'}</span>
            </button>
          </div>
        </form>
      ) : (
        <>
          {/* Själva uppgiftstexten */}
          {parsedCheckboxes ? (
            <>
              {parsedCheckboxes.promptBefore && (
                <PromptContent prompt={parsedCheckboxes.promptBefore} />
              )}
              <CheckboxOptionsGrid
                options={parsedCheckboxes.options}
                columns={parsedCheckboxes.columns}
                selectedValues={activeSelectedCheckboxes}
                onToggle={handleToggleCheckboxOption}
                disabled={Boolean(disableCheckboxInput)}
                status={hideSelfCheck || hideAnswers ? 'idle' : checkStatus}
              />
              {parsedCheckboxes.promptAfter && (
                <PromptContent prompt={parsedCheckboxes.promptAfter} />
              )}
            </>
          ) : (
            <PromptContent prompt={task.prompt} />
          )}

          {/* Självrättning: Bevisläge (självskattning med checklista) eller standard svarsruta */}
          {!hideSelfCheck && !hideAnswers && (task.shortAnswer || task.solution) && (
            isProof ? (
              <div className="mt-4 rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
                      <ListChecks className="h-3.5 w-3.5" />
                    </span>
                    <div>
                      <div className="text-sm font-bold text-indigo-950">
                        Bevisuppgift – självskattning
                      </div>
                      <p className="text-xs text-slate-600">
                        Genomför beviset på papper eller i kladdblocket och stäm
                        sedan av ditt resonemang mot checklistan.
                      </p>
                    </div>
                  </div>

                  {!proofReviewOpen && !showSolution && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowScratchpad((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                      >
                        <Pencil className="h-3.5 w-3.5 text-slate-500" />
                        <span>
                          {showScratchpad ? 'Dölj kladdblock' : 'Kladdblock'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={handleStartProofSelfCheck}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-700"
                      >
                        <CheckSquare className="h-4 w-4" />
                        <span>Klar – visa lösning &amp; checklista</span>
                      </button>
                    </div>
                  )}
                </div>

                {(proofReviewOpen || showSolution) && (
                  <div className="mt-3 rounded-xl border border-indigo-200/80 bg-white p-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">
                        Bocka av de delar som finns med i ditt bevis (
                        {checkedProofCount}/{proofChecklist.length}):
                      </span>
                      {!allProofStepsChecked && (
                        <button
                          type="button"
                          onClick={() => {
                            setCheckedProofSteps(
                              proofChecklist.map(() => true)
                            );
                            if (checkStatus !== 'idle') setCheckStatus('idle');
                          }}
                          className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline"
                        >
                          Markera alla
                        </button>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      {proofChecklist.map((stepText, idx) => {
                        const checked = Boolean(checkedProofSteps[idx]);
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleToggleProofStep(idx)}
                            className={`flex w-full items-start gap-2.5 rounded-lg border px-3 py-2 text-left text-xs transition ${
                              checked
                                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                                : 'border-slate-200 bg-slate-50/60 text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/40'
                            }`}
                          >
                            {checked ? (
                              <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                            ) : (
                              <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                            )}
                            <MathText
                              text={stepText}
                              inline
                              className="leading-relaxed"
                            />
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={handleConfirmProofNeedsPractice}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 py-2 text-xs font-semibold text-rose-800 transition hover:bg-rose-100"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Behöver öva mer</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleConfirmProofPassed}
                        disabled={!allProofStepsChecked}
                        title={
                          allProofStepsChecked
                            ? 'Markera uppgiften som avklarad'
                            : 'Bocka av samtliga punkter i checklistan först'
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Check className="h-4 w-4" />
                        <span>Jag klarade beviset</span>
                      </button>
                    </div>
                  </div>
                )}

                {checkStatus === 'correct' && (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
                    <div className="flex items-center gap-2">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                      <span>Beviset godkänt! Snyggt jobbat.</span>
                    </div>
                    {!proofReviewOpen && !showSolution && (
                      <button
                        type="button"
                        onClick={handleStartProofSelfCheck}
                        className="underline hover:text-emerald-950"
                      >
                        Visa checklista
                      </button>
                    )}
                  </div>
                )}

                {checkStatus === 'wrong' && (
                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-900">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-rose-400 text-rose-600">
                      <X className="h-3.5 w-3.5" />
                    </span>
                    <span>
                      Uppgiften har lagts i din repetitionslista så att du kan
                      träna på beviset igen.
                    </span>
                  </div>
                )}
              </div>
            ) : isCheckboxTask ? (
              <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="text-xs font-medium text-slate-600">
                    {activeSelectedCheckboxes.length === 0
                      ? 'Markera ett eller flera svarsalternativ ovan.'
                      : `${activeSelectedCheckboxes.length} alternativ markerade`}
                  </div>

                  <div className="flex items-center gap-2">
                    {activeSelectedCheckboxes.length > 0 &&
                      !disableCheckboxInput && (
                        <button
                          type="button"
                          onClick={() => {
                            if (selectedCheckboxValues === undefined) {
                              setInternalSelectedCheckboxes([]);
                            }
                            onCheckboxChange?.(task.id, []);
                            if (checkStatus !== 'idle') setCheckStatus('idle');
                          }}
                          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          Rensa val
                        </button>
                      )}

                    <button
                      type="button"
                      onClick={handleCheckCheckboxAnswer}
                      disabled={
                        activeSelectedCheckboxes.length === 0 ||
                        Boolean(disableCheckboxInput)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-45"
                    >
                      <Check className="h-4 w-4" />
                      <span>Rätta</span>
                    </button>
                  </div>
                </div>

                {checkStatus === 'correct' && (
                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                    <span>Rätt svar! Snyggt jobbat.</span>
                  </div>
                )}

                {checkStatus === 'wrong' && (
                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-900">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-rose-400 text-rose-600">
                      <X className="h-3.5 w-3.5" />
                    </span>
                    <span>
                      Inte riktigt – kontrollera vilka alternativ som ska vara
                      markerade. Uppgiften har lagts i din repetitionslista.
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                <form
                  onSubmit={handleCheckAnswer}
                  className="flex flex-wrap items-center gap-2.5"
                >
                  <label
                    htmlFor={`answer-input-${task.id}`}
                    className="text-sm font-bold text-slate-800"
                  >
                    Ditt svar:
                  </label>

                  <input
                    id={`answer-input-${task.id}`}
                    ref={answerInputRef}
                    type="text"
                    value={studentAnswer}
                    onChange={(e) => {
                      setStudentAnswer(e.target.value);
                      if (checkStatus !== 'idle') setCheckStatus('idle');
                    }}
                    placeholder="Skriv ditt svar här..."
                    className="min-w-[220px] flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-none"
                  />

                  <button
                    type="submit"
                    disabled={!studentAnswer.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-45"
                  >
                    <Check className="h-4 w-4" />
                    <span>Rätta</span>
                  </button>
                </form>

                {/* Infoga-knappar */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-xs font-medium text-slate-500">
                    Infoga:
                  </span>
                  {INSERT_SNIPPETS.map((snip) => (
                    <button
                      key={snip.label}
                      type="button"
                      title={snip.title ?? snip.label}
                      onClick={() => handleInsertSnippet(snip.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-900"
                    >
                      {snip.label}
                    </button>
                  ))}
                </div>

                {/* Återkoppling vid rätt eller fel svar */}
                {checkStatus === 'correct' && (
                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                    <span>Rätt svar! Snyggt jobbat.</span>
                  </div>
                )}

                {checkStatus === 'wrong' && (
                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-900">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-rose-400 text-rose-600">
                      <X className="h-3.5 w-3.5" />
                    </span>
                    <span>
                      Inte riktigt – uppgiften har lagts i din repetitionslista.
                      Prova igen eller ta hjälp av ledtråden.
                    </span>
                  </div>
                )}
              </div>
            )
          )}

          {/* Kladdblock, Miniräknare, Formelblad, Repetitionslista & Rapportera fel */}
          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setShowScratchpad((v) => !v)}
              className="inline-flex items-center gap-1.5 text-slate-600 transition hover:text-slate-900"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Kladdblock (dina anteckningar)</span>
            </button>

            {calcAllowed && (
              <button
                type="button"
                onClick={() => setShowCalculator((v) => !v)}
                className={`inline-flex items-center gap-1.5 transition ${
                  showCalculator
                    ? 'text-emerald-800 underline'
                    : 'text-emerald-700 hover:text-emerald-900'
                }`}
              >
                <Calculator className="h-3.5 w-3.5" />
                <span>{showCalculator ? 'Dölj miniräknare' : 'Miniräknare'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowFormulaSheet((v) => !v)}
              className="inline-flex items-center gap-1.5 text-indigo-600 transition hover:text-indigo-800"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Formelblad ({displayTopicLabel})</span>
            </button>

            {onToggleReview && (
              <button
                type="button"
                onClick={() => onToggleReview(task.id)}
                className={`inline-flex items-center gap-1.5 transition ${
                  isInReview
                    ? 'text-amber-700 hover:text-amber-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isInReview ? (
                  <>
                    <BookmarkCheck className="h-3.5 w-3.5 text-amber-600" />
                    <span>I repetitionslistan</span>
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    <span>Spara i repetitionslista</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setShowReportForm((v) => !v);
                setReportError('');
              }}
              title="Rapportera fel i uppgift, facit eller figur"
              className={`ml-auto inline-flex items-center gap-1.5 transition ${
                showReportForm || reportSent
                  ? 'text-rose-700 hover:text-rose-900'
                  : 'text-slate-500 hover:text-rose-700'
              }`}
            >
              <Flag className="h-3.5 w-3.5" />
              <span>{reportSent ? 'Felanmälan skickad' : 'Rapportera fel'}</span>
            </button>
          </div>

          {reportSent && !showReportForm && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-medium text-emerald-900">
              <span>
                Tack! Din felanmälan för <strong>{shortId}</strong> har
                skickats till lärarpanelen.
              </span>
              <button
                type="button"
                onClick={() => {
                  setReportSent(false);
                  setShowReportForm(true);
                }}
                className="font-semibold underline hover:text-emerald-950"
              >
                Skicka en till
              </button>
            </div>
          )}

          {showReportForm && (
            <form
              onSubmit={handleSubmitReport}
              className="mt-2.5 space-y-3 rounded-xl border border-rose-200 bg-rose-50/50 p-3.5 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-rose-950">
                  Rapportera fel i uppgift {shortId}
                </span>
                <button
                  type="button"
                  onClick={() => setShowReportForm(false)}
                  disabled={submittingReport}
                  className="rounded p-1 text-slate-500 hover:bg-white hover:text-slate-800"
                  aria-label="Stäng felanmälan"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {reportError && (
                <div className="flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 font-medium text-rose-800">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                  <span>{reportError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor={`report-reason-${task.id}`}
                  className="mb-1 block font-semibold text-slate-700"
                >
                  Vad är fel?
                </label>
                <select
                  id={`report-reason-${task.id}`}
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-medium text-slate-800 focus:border-rose-500 focus:outline-none"
                >
                  {REPORT_REASONS.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor={`report-comment-${task.id}`}
                  className="mb-1 block font-semibold text-slate-700"
                >
                  Beskriv kort vad som behöver rättas (valfritt)
                </label>
                <textarea
                  id={`report-comment-${task.id}`}
                  rows={2}
                  maxLength={500}
                  value={reportComment}
                  onChange={(e) => setReportComment(e.target.value)}
                  placeholder="T.ex. Kortfacit säger x = 3 men rätt svar är x = -3..."
                  className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-slate-900 focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowReportForm(false)}
                  disabled={submittingReport}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Avbryt
                </button>
                <button
                  type="submit"
                  disabled={submittingReport}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-1.5 font-bold text-white shadow-2xs transition hover:bg-rose-700 disabled:opacity-50"
                >
                  <Flag className="h-3.5 w-3.5" />
                  <span>
                    {submittingReport ? 'Skickar...' : 'Skicka felanmälan'}
                  </span>
                </button>
              </div>
            </form>
          )}

          {(showScratchpad || (calcAllowed && showCalculator)) && (
            <div
              className={`mt-2.5 grid gap-3 ${
                showScratchpad && calcAllowed && showCalculator
                  ? 'lg:grid-cols-[1fr_310px]'
                  : 'grid-cols-1'
              }`}
            >
              {showScratchpad && (
                <div className="flex flex-col rounded-xl border border-slate-200 bg-amber-50/30 p-2.5">
                  <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
                    <span className="text-[11px] font-bold text-slate-600">
                      Kladdblock
                    </span>
                    {calcAllowed && (
                      <button
                        type="button"
                        onClick={() => setShowCalculator((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-50"
                      >
                        <Calculator className="h-3 w-3" />
                        <span>
                          {showCalculator
                            ? 'Dölj miniräknare'
                            : 'Öppna miniräknare'}
                        </span>
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={showCalculator ? 9 : 3}
                    value={scratchpadText}
                    onChange={(e) => setScratchpadText(e.target.value)}
                    placeholder="Skriv dina mellanräkningar och anteckningar här..."
                    className="w-full flex-1 rounded-lg border border-slate-200/80 bg-white/80 p-2.5 text-xs text-slate-800 focus:border-indigo-400 focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              {calcAllowed && showCalculator && (
                <ScientificCalculatorPanel
                  onClose={() => setShowCalculator(false)}
                  onInsertToScratchpad={handleAppendCalcLineToScratchpad}
                  onUseAsAnswer={
                    !hideSelfCheck &&
                    !hideAnswers &&
                    !isProof &&
                    !isCheckboxTask &&
                    (task.shortAnswer || task.solution)
                      ? handleUseCalcValueAsAnswer
                      : undefined
                  }
                />
              )}
            </div>
          )}

          {showFormulaSheet && (
            <div className="mt-2.5 rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-3.5 text-xs text-indigo-950">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-indigo-100 pb-2">
                <div className="flex items-center gap-1.5 font-bold">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                  <span>
                    Formelblad –{' '}
                    {showFullFormulaSheet
                      ? task.course
                      : `${displayTopicLabel} (${task.course})`}
                  </span>
                </div>

                {formulaData.allCourseSections.length >
                  formulaData.matchedSections.length && (
                  <button
                    type="button"
                    onClick={() => setShowFullFormulaSheet((v) => !v)}
                    className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-50"
                  >
                    {showFullFormulaSheet
                      ? 'Visa endast aktuellt område'
                      : `Visa hela kursens formelblad (${formulaData.allCourseSections.length} avsnitt)`}
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {(showFullFormulaSheet
                  ? formulaData.allCourseSections
                  : formulaData.matchedSections
                ).map((section) => (
                  <div
                    key={section.id}
                    className="rounded-lg border border-indigo-100 bg-white p-3"
                  >
                    <div className="mb-2.5 text-[11px] font-bold uppercase tracking-wide text-indigo-900">
                      {section.title}
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {section.items.map((item, idx) => {
                        const equations = splitFormulaItemEquations(item.tex);
                        const isWideCard =
                          equations.length >= 3 || item.tex.length > 95;

                        return (
                          <div
                            key={idx}
                            className={`rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 ${
                              isWideCard ? 'sm:col-span-2' : ''
                            }`}
                          >
                            <div className="mb-1.5 text-[11px] font-semibold text-slate-600">
                              <MathText text={item.label} inline />
                            </div>

                            {equations.length > 1 ? (
                              <div className="flex flex-wrap items-center gap-2 text-[13px] leading-normal text-slate-950">
                                {equations.map((eqTex, eqIdx) => (
                                  <span
                                    key={eqIdx}
                                    className="inline-flex items-center rounded-md border border-slate-200/80 bg-white px-2.5 py-1 shadow-2xs"
                                  >
                                    <MathText text={eqTex} inline />
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <div className="text-[13px] leading-normal text-slate-950">
                                <MathText text={item.tex} inline />
                              </div>
                            )}

                            {item.note && (
                              <div className="mt-1.5 text-[10.5px] leading-relaxed text-slate-500">
                                <MathText text={item.note} inline />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!hideAnswers && (
            <>
              {/* Knapprad: Ledtråd, Kortfacit, Lösningsförslag, Bedömningsanvisning */}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {task.hint && (
                  <button
                    type="button"
                    onClick={() => setShowHint((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50/70 px-3 py-1.5 text-xs font-semibold text-purple-900 transition hover:bg-purple-100"
                  >
                    <Lightbulb className="h-3.5 w-3.5 text-purple-600" />
                    <span>{showHint ? 'Dölj ledtråd' : 'Visa ledtråd'}</span>
                  </button>
                )}

                {task.shortAnswer && (
                  <button
                    type="button"
                    onClick={() => setShowShortAnswer((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    {showShortAnswer ? (
                      <EyeOff className="h-3.5 w-3.5 text-slate-500" />
                    ) : (
                      <Eye className="h-3.5 w-3.5 text-slate-500" />
                    )}
                    <span>
                      {showShortAnswer ? 'Dölj kortfacit' : 'Visa kortfacit'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowSolution((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  {showSolution ? (
                    <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
                  )}
                  <span>
                    {showSolution
                      ? 'Dölj utförligt lösningsförslag'
                      : 'Visa utförligt lösningsförslag'}
                  </span>
                </button>

                {task.grading && (
                  <button
                    type="button"
                    onClick={() => setShowGrading((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5 text-slate-500" />
                    <span>
                      {showGrading
                        ? 'Dölj bedömningsanvisning'
                        : 'Visa bedömningsanvisning'}
                    </span>
                  </button>
                )}
              </div>

              {/* Utfällda rutor */}
              {showHint && task.hint && (
                <div className="mt-3 rounded-xl border border-purple-200 bg-purple-50/60 p-3.5 text-xs text-purple-950">
                  <div className="mb-1 font-bold uppercase tracking-wide text-purple-800">
                    Ledtråd
                  </div>
                  <PromptContent prompt={task.hint} className="leading-relaxed" />
                </div>
              )}

              {showShortAnswer && task.shortAnswer && (
                <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-sm text-emerald-950">
                  <div className="mb-1 text-xs font-bold uppercase tracking-wide text-emerald-800">
                    Kortfacit
                  </div>
                  <MathText
                    text={task.shortAnswer
                      .replace(
                        /(?:^|\r?\n|\s+)(?:\*\*|__)?(?:Ledtråd|Hint|Bedömningsanvisning|Kommentar)(?:\*\*|__)?\s*:[\s\S]*$/i,
                        ''
                      )
                      .trim()}
                  />
                </div>
              )}

              {showSolution && (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-900">
                  <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                    Utförligt lösningsförslag
                  </div>
                  <PromptContent prompt={task.solution} className="leading-relaxed" />
                </div>
              )}

              {showGrading && task.grading && (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 text-xs text-amber-950">
                  <div className="mb-1 font-bold uppercase tracking-wide text-amber-800">
                    Bedömningsanvisning
                  </div>
                  <PromptContent prompt={task.grading} className="leading-relaxed" />
                </div>
              )}
            </>
          )}
        </>
      )}
    </article>
  );
}
