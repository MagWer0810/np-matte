import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  RotateCcw,
  Calculator,
  ClipboardCheck,
  Send,
  ChevronDown,
  ChevronRight,
  ArrowRight,
  Sparkles,
  PenLine,
  Play,
  Shuffle,
  AlertCircle,
  Copy,
  Check,
} from 'lucide-react';
import {
  COURSE_CATALOG,
  isCalculatorAllowed,
  taskMatchesCourse,
  type CourseName,
  type MathTask,
} from '../types';
import { normalizeTask } from '../lib/taskParser';
import {
  checkShortAnswer,
  isAutoCheckableTask,
  type AnswerCheckResult,
} from '../lib/answerChecker';
import { setTaskProgress } from '../lib/studentProgress';
import MathText from './MathText';
import MathScratchpad from './MathScratchpad';
import TaskFigure from './TaskFigure';
import {
  formatTaskShortId,
  parseCheckboxPrompt,
  checkCheckboxAnswer,
  CheckboxOptionsGrid,
} from './TaskCard';

interface Props {
  course: CourseName;
  tasks: MathTask[];
  onPracticeTopic?: (topic: string) => void;
}

type DiagnosisMode = 'mixed' | 'quick' | 'autoOnly';
type SelfGradeValue = 'correct' | 'partial' | 'incorrect';

interface DiagnosisItem {
  task: MathTask;
  autoCheckable: boolean;
}

function isDiagAutoCheckable(task: MathTask): boolean {
  return isAutoCheckableTask(task) || Boolean(parseCheckboxPrompt(task.prompt));
}

function sanitizeSvg(svg: string): string {
  return svg
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
}

function RichContent({ text, block = false }: { text: string; block?: boolean }) {
  if (!text) return null;

  const segments: Array<{ kind: 'text' | 'svg' | 'figure'; content: string }> = [];
  const regex =
    /(<svg[\s\S]*?<\/svg>)|```(?:figur(?:e)?|fig)[ \t]*\r?\n([\s\S]*?)```/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const before = text.slice(lastIndex, match.index);
      if (before.trim()) {
        segments.push({ kind: 'text', content: before });
      }
    }

    if (match[1] !== undefined) {
      segments.push({ kind: 'svg', content: match[1].trim() });
    } else if (match[2] !== undefined) {
      segments.push({ kind: 'figure', content: match[2].trim() });
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    const rest = text.slice(lastIndex);
    if (rest.trim()) {
      segments.push({ kind: 'text', content: rest });
    }
  }

  if (segments.length === 0) {
    return <MathText text={text} block={block} />;
  }

  if (segments.length === 1 && segments[0].kind === 'text') {
    return <MathText text={segments[0].content} block={block} />;
  }

  return (
    <div className="space-y-2.5">
      {segments.map((seg, idx) => {
        if (seg.kind === 'figure') {
          return (
            <div key={idx} className="my-2 flex justify-center">
              <TaskFigure rawJson={seg.content} />
            </div>
          );
        }
        if (seg.kind === 'svg') {
          return (
            <div
              key={idx}
              className="my-2 overflow-x-auto [&>svg]:h-auto [&>svg]:max-w-full"
              dangerouslySetInnerHTML={{ __html: sanitizeSvg(seg.content) }}
            />
          );
        }
        return <MathText key={idx} text={seg.content} block={block} />;
      })}
    </div>
  );
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildDiagnosisSet(
  allTasks: MathTask[],
  course: CourseName,
  mode: DiagnosisMode
): DiagnosisItem[] {
  const courseDef =
    COURSE_CATALOG.find((c) => c.id === course) ?? COURSE_CATALOG[0];

  const normalized = allTasks.map((t) => ({
    ...normalizeTask(t),
    calculatorAllowed: t.calculatorAllowed,
  }));

  const coursePool = normalized.filter((t) => taskMatchesCourse(t, course));
  const pool = coursePool.length > 0 ? coursePool : normalized;

  const selected: DiagnosisItem[] = [];
  const usedIds = new Set<string>();

  const pickOne = (
    candidates: MathTask[],
    preferAuto?: boolean
  ): MathTask | undefined => {
    const unused = shuffleArray(candidates.filter((t) => !usedIds.has(t.id)));
    if (unused.length === 0) return undefined;

    if (typeof preferAuto === 'boolean') {
      const exactMatch = unused.find(
        (t) => isDiagAutoCheckable(t) === preferAuto
      );
      if (exactMatch) {
        usedIds.add(exactMatch.id);
        return exactMatch;
      }
    }

    const fallback = unused[0];
    usedIds.add(fallback.id);
    return fallback;
  };

  courseDef.topics.forEach((topicInfo, topicIdx) => {
    const topicTasks = pool.filter(
      (t) => t.topic.toLowerCase() === topicInfo.title.toLowerCase()
    );
    if (topicTasks.length === 0) return;

    if (mode === 'mixed') {
      // 1 snabbrättad kortsvars-/kryssuppgift + 1 större uppgift med självrättning per ämnesområde
      const autoTask = pickOne(topicTasks, true);
      if (autoTask) {
        selected.push({
          task: autoTask,
          autoCheckable: isDiagAutoCheckable(autoTask),
        });
      }

      const selfTask = pickOne(topicTasks, false);
      if (selfTask) {
        selected.push({
          task: selfTask,
          autoCheckable: isDiagAutoCheckable(selfTask),
        });
      }
    } else if (mode === 'quick') {
      // 1 uppgift per ämnesområde, varvar automaträttade och större uppgifter
      const preferAuto = topicIdx % 2 === 0;
      const picked = pickOne(topicTasks, preferAuto);
      if (picked) {
        selected.push({
          task: picked,
          autoCheckable: isDiagAutoCheckable(picked),
        });
      }
    } else {
      // Endast snabbrättade uppgifter (upp till 2 per ämnesområde)
      const autoCandidates = topicTasks.filter((t) => isDiagAutoCheckable(t));
      const first = pickOne(autoCandidates, true);
      if (first) {
        selected.push({ task: first, autoCheckable: true });
      }
      const second = pickOne(autoCandidates, true);
      if (second) {
        selected.push({ task: second, autoCheckable: true });
      }
    }
  });

  // Fallback om kursens ämnesnamn inte matchade några uppgifter direkt
  if (selected.length === 0) {
    const fallbackTasks = shuffleArray(pool).slice(0, 6);
    for (const t of fallbackTasks) {
      selected.push({
        task: t,
        autoCheckable: isDiagAutoCheckable(t),
      });
    }
  }

  return selected;
}

export default function DiagnosView({
  course,
  tasks,
  onPracticeTopic,
}: Props) {
  const courseDef =
    COURSE_CATALOG.find((c) => c.id === course) ?? COURSE_CATALOG[0];

  const [mode, setMode] = useState<DiagnosisMode>('mixed');
  const [phase, setPhase] = useState<'setup' | 'active' | 'review'>('setup');
  const [items, setItems] = useState<DiagnosisItem[]>([]);
  const [copiedTaskId, setCopiedTaskId] = useState<string | null>(null);

  // Elevens inmatningar under diagnosen
  const [textAnswers, setTextAnswers] = useState<Record<string, string>>({});
  const [checkboxAnswers, setCheckboxAnswers] = useState<
    Record<string, string[]>
  >({});
  const [selfDoneFlags, setSelfDoneFlags] = useState<Record<string, boolean>>({});
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [openNotes, setOpenNotes] = useState<Record<string, boolean>>({});

  // Rättningsresultat efter inlämning
  const [autoResults, setAutoResults] = useState<Record<string, AnswerCheckResult>>({});
  const [selfGrades, setSelfGrades] = useState<Record<string, SelfGradeValue>>({});
  const [expandedSolutions, setExpandedSolutions] = useState<Record<string, boolean>>({});

  const startDiagnosis = (chosenMode: DiagnosisMode = mode) => {
    const generated = buildDiagnosisSet(tasks, course, chosenMode);
    setItems(generated);
    setTextAnswers({});
    setCheckboxAnswers({});
    setSelfDoneFlags({});
    setNotesMap({});
    setOpenNotes({});
    setAutoResults({});
    setSelfGrades({});
    setExpandedSolutions({});
    setPhase('active');
  };

  const handleCopyShortId = async (task: MathTask) => {
    const shortId = formatTaskShortId(task);
    try {
      await navigator.clipboard.writeText(shortId);
      setCopiedTaskId(task.id);
      setTimeout(() => {
        setCopiedTaskId((prev) => (prev === task.id ? null : prev));
      }, 1500);
    } catch {
      // Ignorera om urklipp blockeras
    }
  };

  const handleSubmitDiagnosis = () => {
    const nextAutoResults: Record<string, AnswerCheckResult> = {};

    for (const item of items) {
      if (item.autoCheckable) {
        const isCheckbox = Boolean(parseCheckboxPrompt(item.task.prompt));
        const res = isCheckbox
          ? checkCheckboxAnswer(
              checkboxAnswers[item.task.id] ?? [],
              item.task.shortAnswer
            )
          : checkShortAnswer(
              textAnswers[item.task.id] ?? '',
              item.task.shortAnswer
            );
        nextAutoResults[item.task.id] = res;
        setTaskProgress(item.task.id, res.isCorrect ? 'done' : 'review');
      }
    }

    setAutoResults(nextAutoResults);
    setPhase('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSetSelfGrade = (taskId: string, grade: SelfGradeValue) => {
    setSelfGrades((prev) => ({ ...prev, [taskId]: grade }));
    setTaskProgress(taskId, grade === 'correct' ? 'done' : 'review');
  };

  // Statistik och ämnesanalys i review-läget
  const summary = useMemo(() => {
    let earned = 0;
    const total = items.length;
    let autoCount = 0;
    let autoCorrect = 0;
    let selfCount = 0;
    let selfGradedCount = 0;

    const topicMap = new Map<
      string,
      { topic: string; earned: number; total: number; ungradedSelf: number }
    >();

    for (const item of items) {
      const topicKey = item.task.topic;
      if (!topicMap.has(topicKey)) {
        topicMap.set(topicKey, {
          topic: topicKey,
          earned: 0,
          total: 0,
          ungradedSelf: 0,
        });
      }
      const bucket = topicMap.get(topicKey)!;
      bucket.total += 1;

      if (item.autoCheckable) {
        autoCount += 1;
        const isCorrect = Boolean(autoResults[item.task.id]?.isCorrect);
        if (isCorrect) {
          earned += 1;
          autoCorrect += 1;
          bucket.earned += 1;
        }
      } else {
        selfCount += 1;
        const sg = selfGrades[item.task.id];
        if (sg) {
          selfGradedCount += 1;
          const pts = sg === 'correct' ? 1 : sg === 'partial' ? 0.5 : 0;
          earned += pts;
          bucket.earned += pts;
        } else {
          bucket.ungradedSelf += 1;
        }
      }
    }

    const percent = total > 0 ? Math.round((earned / total) * 100) : 0;

    return {
      earned,
      total,
      percent,
      autoCount,
      autoCorrect,
      selfCount,
      selfGradedCount,
      topicBreakdown: Array.from(topicMap.values()),
    };
  }, [items, autoResults, selfGrades]);

  const answeredCount = useMemo(() => {
    return items.filter((item) => {
      if (!item.autoCheckable) {
        return Boolean(selfDoneFlags[item.task.id]);
      }
      if (parseCheckboxPrompt(item.task.prompt)) {
        return (checkboxAnswers[item.task.id] ?? []).length > 0;
      }
      return Boolean((textAnswers[item.task.id] ?? '').trim());
    }).length;
  }, [items, textAnswers, checkboxAnswers, selfDoneFlags]);

  // --- FAS 1: START / INSTÄLLNINGAR ---
  if (phase === 'setup') {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Kursdiagnos · {courseDef.shortTitle}</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900">
            Testa dina kunskaper i {courseDef.shortTitle}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Diagnosen sätter ihop uppgifter från kursens alla ämnesområden. Kortsvarsuppgifter
            rättas automatiskt vid inlämning, medan större uppgifter bedöms med
            självrättning mot facit och bedömningsanvisning.
          </p>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setMode('mixed')}
              className={`rounded-xl border p-4 text-left transition ${
                mode === 'mixed'
                  ? 'border-indigo-500 bg-indigo-50/60 ring-2 ring-indigo-200'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="text-sm font-bold text-slate-900">
                Standarddiagnos
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                1 kortsvarsuppgift (automaträttad) + 1 större uppgift
                (självrättning) per ämnesområde.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMode('quick')}
              className={`rounded-xl border p-4 text-left transition ${
                mode === 'quick'
                  ? 'border-indigo-500 bg-indigo-50/60 ring-2 ring-indigo-200'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="text-sm font-bold text-slate-900">
                Snabbdiagnos
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                1 uppgift per ämnesområde (varvar automaträttade och större
                uppgifter).
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMode('autoOnly')}
              className={`rounded-xl border p-4 text-left transition ${
                mode === 'autoOnly'
                  ? 'border-indigo-500 bg-indigo-50/60 ring-2 ring-indigo-200'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="text-sm font-bold text-slate-900">
                Endast snabbrättning
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Enbart kortsvarsuppgifter som rättas helt automatiskt utan
                självrättning.
              </p>
            </button>
          </div>

          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
              Ämnesområden som ingår ({courseDef.topics.length} st)
            </div>
            <div className="flex flex-wrap gap-2">
              {courseDef.topics.map((t) => (
                <span
                  key={t.title}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                >
                  {t.title}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => startDiagnosis(mode)}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
            >
              <Play className="h-4 w-4" />
              <span>Starta diagnos</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- FAS 2 & 3: PÅGÅENDE DIAGNOS ELLER RESULTAT/SJÄLVRÄTTNING ---
  return (
    <div className="space-y-6">
      {/* Topplist */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-base font-bold text-slate-900">
              {phase === 'active'
                ? `Pågående diagnos · ${courseDef.shortTitle}`
                : `Diagnosresultat · ${courseDef.shortTitle}`}
            </span>
            <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              {items.length} uppgifter
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {phase === 'active'
              ? `Besvarade/markerade: ${answeredCount} av ${items.length}. Facit visas när du lämnar in.`
              : 'Granska dina automaträttade svar och självrätta de större uppgifterna nedan.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => startDiagnosis(mode)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>Ny diagnos</span>
          </button>

          <button
            type="button"
            onClick={() => setPhase('setup')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Byt läge</span>
          </button>
        </div>
      </div>

      {/* Sammanfattningskort efter inlämning */}
      {phase === 'review' && (
        <div className="space-y-4 rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wide text-indigo-700">
                Sammanställning
              </span>
              <h3 className="mt-0.5 text-2xl font-extrabold text-slate-900">
                {summary.earned} / {summary.total} poäng ({summary.percent} %)
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                Automaträttade: {summary.autoCorrect} av {summary.autoCount} rätt
                {summary.selfCount > 0 && (
                  <>
                    {' · '}
                    Självrättning: {summary.selfGradedCount} av {summary.selfCount}{' '}
                    bedömda
                  </>
                )}
              </p>
            </div>

            {summary.selfCount > summary.selfGradedCount && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  {summary.selfCount - summary.selfGradedCount} större uppgift(er)
                  väntar på din självrättning nedan.
                </span>
              </div>
            )}
          </div>
          {/* Handlingsplan */}
          {(() => {
            const weakestTopics = summary.topicBreakdown
              .filter(
                (tb) =>
                  tb.ungradedSelf === 0 && tb.total > 0 && tb.earned < tb.total
              )
              .sort((a, b) => a.earned / a.total - b.earned / b.total)
              .slice(0, 3);

            if (weakestTopics.length === 0 || !onPracticeTopic) return null;

            return (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-indigo-800">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                  <span>Din handlingsplan</span>
                </div>
                <div className="space-y-2">
                  {weakestTopics.map((tb) => {
                    const pct = Math.round((tb.earned / tb.total) * 100);
                    return (
                      <div
                        key={`plan-${tb.topic}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-100 bg-white px-3 py-2 text-xs"
                      >
                        <span className="text-slate-800">
                          Du fick <strong>{tb.earned}/{tb.total}</strong> ({pct} %) på{' '}
                          <strong>{tb.topic}</strong> – börja med 5 uppgifter här.
                        </span>
                        <button
                          type="button"
                          onClick={() => onPracticeTopic(tb.topic)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 font-semibold text-white transition hover:bg-indigo-700"
                        >
                          <span>Öva {tb.topic}</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Ämnesprofil */}
          <div>
            <div className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-500">
              Resultat per ämnesområde
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {summary.topicBreakdown.map((tb) => {
                const topicPct =
                  tb.total > 0 ? Math.round((tb.earned / tb.total) * 100) : 0;
                const badgeStyle =
                  tb.ungradedSelf > 0
                    ? 'border-slate-200 bg-slate-50 text-slate-700'
                    : topicPct >= 75
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : topicPct >= 40
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800';

                const statusLabel =
                  tb.ungradedSelf > 0
                    ? 'Väntar på självrättning'
                    : topicPct >= 75
                    ? 'Stark'
                    : topicPct >= 40
                    ? 'På god väg'
                    : 'Behöver repeteras';

                return (
                  <div
                    key={tb.topic}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-bold text-slate-900">
                        {tb.topic}
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeStyle}`}
                        >
                          {statusLabel} ({tb.earned}/{tb.total})
                        </span>
                      </div>
                    </div>

                    {onPracticeTopic && topicPct < 100 && (
                      <button
                        type="button"
                        onClick={() => onPracticeTopic(tb.topic)}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                      >
                        <span>Träna</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Uppgiftslista */}
      <div className="space-y-4">
        {items.map((item, index) => {
          const { task, autoCheckable } = item;
          const calcAllowed = isCalculatorAllowed(task);
          const autoRes = autoResults[task.id];
          const selfGrade = selfGrades[task.id];
          const isSolOpen = Boolean(expandedSolutions[task.id]);
          const shortId = formatTaskShortId(task);
          const parsedCheckbox = parseCheckboxPrompt(task.prompt);

          const cardBorder =
            phase === 'review'
              ? autoCheckable
                ? autoRes?.isCorrect
                  ? 'border-emerald-300 bg-emerald-50/15'
                  : 'border-rose-300 bg-rose-50/15'
                : selfGrade === 'correct'
                ? 'border-emerald-300 bg-emerald-50/15'
                : selfGrade === 'partial'
                ? 'border-amber-300 bg-amber-50/15'
                : selfGrade === 'incorrect'
                ? 'border-rose-300 bg-rose-50/15'
                : 'border-indigo-200 bg-white'
              : 'border-slate-200 bg-white';

          return (
            <div
              key={task.id}
              className={`rounded-2xl border p-5 shadow-sm transition ${cardBorder}`}
            >
              {/* Header */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-bold text-white">
                    Uppgift {index + 1} av {items.length}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleCopyShortId(task)}
                    title={`Uppgiftsnummer: ${shortId} (klicka för att kopiera)`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2 py-1 font-mono text-[11px] font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-900"
                  >
                    {copiedTaskId === task.id ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" />
                        <span>Kopierat!</span>
                      </>
                    ) : (
                      <>
                        <span>{shortId}</span>
                        <Copy className="h-3 w-3 opacity-60" />
                      </>
                    )}
                  </button>

                  <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                    {task.topic}
                  </span>
                  <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-800">
                    {task.part}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                      calcAllowed
                        ? 'border-teal-200 bg-teal-50 text-teal-800'
                        : 'border-slate-300 bg-slate-100 text-slate-700'
                    }`}
                  >
                    <Calculator className="h-3 w-3" />
                    <span>
                      {calcAllowed ? 'Miniräknare tillåten' : 'Ej miniräknare'}
                    </span>
                  </span>
                  <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    Nivå {task.level}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                      autoCheckable
                        ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                        : 'border-amber-200 bg-amber-50 text-amber-800'
                    }`}
                  >
                    {autoCheckable ? 'Snabbrättning' : 'Självrättning'}
                  </span>
                </div>

                <span className="text-xs font-medium text-slate-500">
                  Poäng: E {task.points.e} · C {task.points.c} · A {task.points.a}
                </span>
              </div>

              {/* Uppgiftstext */}
              <div className="mb-4 text-[15px] leading-relaxed text-slate-800">
                <RichContent
                  text={parsedCheckbox ? parsedCheckbox.promptText : task.prompt}
                  block
                />
              </div>

              {/* Kryssrutefråga (visas både under diagnos och låst vid rättning) */}
              {parsedCheckbox && (
                <div className="mb-4">
                  <CheckboxOptionsGrid
                    options={parsedCheckbox.options}
                    selectedValues={checkboxAnswers[task.id] ?? []}
                    onChange={(values) =>
                      setCheckboxAnswers((prev) => ({
                        ...prev,
                        [task.id]: values,
                      }))
                    }
                    disabled={phase !== 'active'}
                  />
                </div>
              )}

              {/* Kladdblock */}
              <div className="mb-3">
                <button
                  type="button"
                  onClick={() =>
                    setOpenNotes((prev) => ({
                      ...prev,
                      [task.id]: !prev[task.id],
                    }))
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  <PenLine className="h-3.5 w-3.5" />
                  <span>Kladdblock (dina anteckningar)</span>
                </button>
                {openNotes[task.id] && (
                  <MathScratchpad
                    value={notesMap[task.id] ?? ''}
                    onChange={(val) =>
                      setNotesMap((prev) => ({ ...prev, [task.id]: val }))
                    }
                    part={calcAllowed ? 'Delprov B' : 'Delprov A'}
                  />
                )}
              </div>

              {/* FAS 2: SVARSINMATNING UNDER DIAGNOSEN */}
              {phase === 'active' && !parsedCheckbox && (
                <>
                  {autoCheckable ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          htmlFor={`diag-input-${task.id}`}
                          className="text-xs font-semibold text-slate-700"
                        >
                          Ditt svar:
                        </label>
                        <input
                          id={`diag-input-${task.id}`}
                          type="text"
                          value={textAnswers[task.id] ?? ''}
                          onChange={(e) =>
                            setTextAnswers((prev) => ({
                              ...prev,
                              [task.id]: e.target.value,
                            }))
                          }
                          placeholder="Skriv ditt svar (rättas vid inlämning)..."
                          className="min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/50 px-3.5 py-2.5 text-xs">
                      <span className="text-amber-950">
                        Större uppgift: lös den på papper eller i kladdblocket.
                        Facit och bedömningsanvisning öppnas vid inlämning.
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelfDoneFlags((prev) => ({
                            ...prev,
                            [task.id]: !prev[task.id],
                          }))
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 font-semibold transition ${
                          selfDoneFlags[task.id]
                            ? 'border-emerald-500 bg-emerald-600 text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>
                          {selfDoneFlags[task.id]
                            ? 'Löst (klar för rättning)'
                            : 'Markera som löst'}
                        </span>
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* FAS 3: RESULTAT & SJÄLVRÄTTNING */}
              {phase === 'review' && (
                <div className="space-y-3 border-t border-slate-100 pt-3">
                  {autoCheckable ? (
                    <>
                      <div
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                          autoRes?.isCorrect
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                            : 'border-rose-200 bg-rose-50 text-rose-900'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {autoRes?.isCorrect ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                          ) : (
                            <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                          )}
                          <span>
                            Ditt svar:{' '}
                            <strong>
                              {parsedCheckbox
                                ? (checkboxAnswers[task.id] ?? []).join(', ') ||
                                  '(Inget svar)'
                                : (textAnswers[task.id] ?? '').trim() ||
                                  '(Inget svar)'}
                            </strong>
                            {' · '}
                            {autoRes?.isCorrect ? 'Rätt!' : 'Fel'}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSolutions((prev) => ({
                              ...prev,
                              [task.id]: !prev[task.id],
                            }))
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {isSolOpen ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {isSolOpen ? 'Dölj lösning' : 'Visa lösningsförslag'}
                          </span>
                        </button>
                      </div>

                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-sm text-emerald-950">
                        <div className="mb-1 text-xs font-bold uppercase tracking-wide text-emerald-700">
                          Kortfacit
                        </div>
                        <RichContent text={task.shortAnswer} block />
                      </div>

                      {isSolOpen && (
                        <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3.5 text-sm leading-relaxed text-slate-800">
                          <div className="mb-1 text-xs font-bold uppercase tracking-wide text-sky-800">
                            Utförligt lösningsförslag
                          </div>
                          <RichContent text={task.solution} block />
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      {/* Självrättningsknappar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                          <ClipboardCheck className="h-4 w-4 text-indigo-600" />
                          <span>Självrättning – hur gick uppgiften?</span>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSetSelfGrade(task.id, 'correct')}
                            className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                              selfGrade === 'correct'
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-300 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50'
                            }`}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Rätt (1 p)</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSetSelfGrade(task.id, 'partial')}
                            className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                              selfGrade === 'partial'
                                ? 'border-amber-500 bg-amber-500 text-white'
                                : 'border-slate-300 bg-white text-slate-700 hover:border-amber-300 hover:bg-amber-50'
                            }`}
                          >
                            <span>Delvis rätt (0,5 p)</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleSetSelfGrade(task.id, 'incorrect')
                            }
                            className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                              selfGrade === 'incorrect'
                                ? 'border-rose-600 bg-rose-600 text-white'
                                : 'border-slate-300 bg-white text-slate-700 hover:border-rose-300 hover:bg-rose-50'
                            }`}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Fel (0 p)</span>
                          </button>
                        </div>
                      </div>

                      {task.shortAnswer && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-sm text-emerald-950">
                          <div className="mb-1 text-xs font-bold uppercase tracking-wide text-emerald-700">
                            Kortfacit
                          </div>
                          <RichContent text={task.shortAnswer} block />
                        </div>
                      )}

                      <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3.5 text-sm leading-relaxed text-slate-800">
                        <div className="mb-1 text-xs font-bold uppercase tracking-wide text-sky-800">
                          Utförligt lösningsförslag
                        </div>
                        <RichContent text={task.solution} block />
                      </div>

                      {task.grading && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-sm leading-relaxed text-amber-950">
                          <div className="mb-1 text-xs font-bold uppercase tracking-wide text-amber-800">
                            Bedömningsanvisning (E / C / A)
                          </div>
                          <RichContent text={task.grading} block />
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Inlämningsknapp längst ner under pågående diagnos */}
      {phase === 'active' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4">
          <span className="text-xs font-medium text-indigo-950">
            Klar med dina uträkningar? Lämna in för att se resultat och
            bedömningsanvisningar.
          </span>
          <button
            type="button"
            onClick={handleSubmitDiagnosis}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            <Send className="h-4 w-4" />
            <span>Lämna in diagnos</span>
          </button>
        </div>
      )}
    </div>
  );
}