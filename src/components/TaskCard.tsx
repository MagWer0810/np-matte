import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Link,
  Maximize2,
  MessageCircleQuestion,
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
import ScientificCalculatorPanel from './ScientificCalculatorPanel';
import {
  buildProofChecklist,
  checkCheckboxAnswer,
  checkStudentAnswer,
  isProofTask,
  parseCheckboxPrompt,
} from './taskAnswerUtils';

export {
  buildProofChecklist,
  checkCheckboxAnswer,
  checkStudentAnswer,
  isProofTask,
  parseCheckboxPrompt,
  type CheckboxOption,
  type ParsedCheckboxPrompt,
} from './taskAnswerUtils';
import {
  CheckboxOptionsGrid,
  MathText,
  PromptContent,
} from './TaskContent';

export { CheckboxOptionsGrid } from './TaskContent';
import {
  formatTaskShortId,
  resolveFormulaSectionsForTask,
  splitFormulaItemEquations,
} from './taskMetaUtils';

export { formatTaskShortId, matchesTaskSearch } from './taskMetaUtils';
import { submitTaskReport } from '../lib/supabase';
import {
  ASK_TEACHER_UPDATED_EVENT,
  isMarkedAskTeacher,
  toggleAskTeacher,
} from '../lib/askTeacher';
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
  compactKeyOnly?: boolean;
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
// HUVUDKOMPONENT: TASKCARD
// ============================================================================
const COURSES_WITHOUT_GEOGEBRA_PART = [
  'Matematik – nivå 1b',
  'Matematik – nivå 1c',
];

function getPartLabel(course: string | undefined, part: ExamPart): string {
  if (course && COURSES_WITHOUT_GEOGEBRA_PART.includes(course)) {
    return part;
  }
  switch (part) {
    case 'Delprov A':
      return 'Delprov A (Utan digitala verktyg)';
    case 'Delprov B':
      return 'Delprov B (GeoGebra)';
    case 'Delprov C':
      return 'Delprov C (Enkel miniräknare)';
    default:
      return part;
  }
}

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
  compactKeyOnly = false,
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
  const [isAskTeacher, setIsAskTeacher] = useState<boolean>(() =>
    isMarkedAskTeacher(task.id)
  );

  useEffect(() => {
    setIsAskTeacher(isMarkedAskTeacher(task.id));
    const syncAsk = () => setIsAskTeacher(isMarkedAskTeacher(task.id));
    window.addEventListener(ASK_TEACHER_UPDATED_EVENT, syncAsk);
    return () => window.removeEventListener(ASK_TEACHER_UPDATED_EVENT, syncAsk);
  }, [task.id]);

  const [showScratchpad, setShowScratchpad] = useState(false);
  const [scratchpadText, setScratchpadText] = useState('');
  const [showCalculator, setShowCalculator] = useState(false);
  const [showFormulaSheet, setShowFormulaSheet] = useState(false);
  const [showFullFormulaSheet, setShowFullFormulaSheet] = useState(false);
  const [showProjectorMode, setShowProjectorMode] = useState(false);
  const [projShowHint, setProjShowHint] = useState(false);
  const [projShowShortAnswer, setProjShowShortAnswer] = useState(false);
  const [projShowSolution, setProjShowSolution] = useState(false);

  useEffect(() => {
    if (!showProjectorMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowProjectorMode(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showProjectorMode]);

  const displayTopicLabel = useMemo(
    () => getTopicDisplayLabel(task.course, task.topic),
    [task.course, task.topic]
  );

  const formulaData = useMemo(
    () => resolveFormulaSectionsForTask(task, displayTopicLabel),
    [task, displayTopicLabel]
  );

  const [showHint, setShowHint] = useState(
    !hideAnswers && Boolean(forceShowAnswers && !compactKeyOnly && task.hint)
  );
  const [showShortAnswer, setShowShortAnswer] = useState(
    !hideAnswers && Boolean(forceShowAnswers && task.shortAnswer)
  );
  const [showSolution, setShowSolution] = useState(
    !hideAnswers &&
      (defaultShowSolution || Boolean(forceShowAnswers && !compactKeyOnly))
  );
  const [showGrading, setShowGrading] = useState(
    !hideAnswers && Boolean(forceShowAnswers && !compactKeyOnly && task.grading)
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
  const trimmedShortAnswer = (task.shortAnswer ?? '').trim();
const hasShortAnswer =
  Boolean(trimmedShortAnswer) &&
  !/^se\s+lösningsförslag/i.test(trimmedShortAnswer.replace(/\$+/g, '').trim());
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
    if (
      !parsedCheckboxes ||
      activeSelectedCheckboxes.length === 0 ||
      !hasShortAnswer
    ) {
      return;
    }
    const ok = checkCheckboxAnswer(
      activeSelectedCheckboxes,
      parsedCheckboxes.options,
      task.shortAnswer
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
  const [editExtraCourses, setEditExtraCourses] = useState<CourseName[]>(() =>
    Array.isArray(task.extraCourses)
      ? task.extraCourses.filter((c) => c !== (task.course || DEFAULT_COURSE))
      : []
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
      setShowHint(!compactKeyOnly && Boolean(task.hint));
      setShowShortAnswer(Boolean(task.shortAnswer));
      setShowSolution(!compactKeyOnly);
      setShowGrading(!compactKeyOnly && Boolean(task.grading));
    }
  }, [
    hideAnswers,
    forceShowAnswers,
    compactKeyOnly,
    task.hint,
    task.shortAnswer,
    task.grading,
  ]);

  useEffect(() => {
    if (isSolved) {
      setCheckStatus('correct');
      if (isProof) {
        setCheckedProofSteps(proofChecklist.map(() => true));
      }
    }
  }, [isSolved, isProof, proofChecklist]);

  const prevTaskIdRef = useRef(task.id);

  useEffect(() => {
    if (prevTaskIdRef.current === task.id) return;
    prevTaskIdRef.current = task.id;

    setStudentAnswer('');
    setCheckStatus(isSolved ? 'correct' : 'idle');
    setCopiedId(false);
    setShowScratchpad(false);
    setScratchpadText('');
    setShowCalculator(false);
    setShowFormulaSheet(false);
    setShowFullFormulaSheet(false);
    setShowHint(!hideAnswers && Boolean(forceShowAnswers && task.hint));
    setShowShortAnswer(
      !hideAnswers && Boolean(forceShowAnswers && task.shortAnswer)
    );
    setShowSolution(
      !hideAnswers && (defaultShowSolution || Boolean(forceShowAnswers))
    );
    setShowGrading(!hideAnswers && Boolean(forceShowAnswers && task.grading));
    setShowReportForm(false);
    setReportReason(REPORT_REASONS[0]);
    setReportComment('');
    setReportSent(false);
    setReportError('');
    setProofReviewOpen(
      !hideAnswers && (defaultShowSolution || Boolean(forceShowAnswers))
    );
    setCheckedProofSteps(proofChecklist.map(() => isSolved));
    setInternalSelectedCheckboxes([]);
    setIsEditing(false);
    setConfirmDelete(false);
    setEditError('');
  }, [
    task.id,
    task.hint,
    task.shortAnswer,
    task.grading,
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
      () => getPartLabel(task.course, normalizeExamPart(task.part)),
      [task.course, task.part]
    );

  const calcAllowed = useMemo(
    () => task.calculatorAllowed ?? isCalculatorAllowed(task),
    [task]
  );
  const extraCourses = useMemo(() => {
    const raw = Array.isArray(task.extraCourses) ? task.extraCourses : [];
    return Array.from(new Set(raw.filter((c) => c && c !== task.course)));
  }, [task.extraCourses, task.course]);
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
    const initialCourse = task.course || DEFAULT_COURSE;
    setEditCourse(initialCourse);
    setEditExtraCourses(
      Array.isArray(task.extraCourses)
        ? task.extraCourses.filter((c) => c !== initialCourse)
        : []
    );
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
      const cleanedExtraCourses = Array.from(
        new Set(editExtraCourses.filter((c) => c !== editCourse))
      );

      const updatedTask: MathTask = {
        ...task,
        course: editCourse,
        extraCourses: cleanedExtraCourses,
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
    if (!studentAnswer.trim() || !hasShortAnswer) return;

    const ok = checkStudentAnswer(studentAnswer, task.shortAnswer);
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
          {hasTeacherControls && extraCourses.length > 0 && (
            <span
              title={`Även i: ${extraCourses.join(', ')}`}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-900"
            >
              <Link className="h-3 w-3 text-sky-600" />
              <span>
                +
                {extraCourses
                  .map(
                    (c) =>
                      COURSE_CATALOG.find((cat) => cat.id === c)?.shortTitle ??
                      c
                  )
                  .join(', ')}
              </span>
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
            <button
              type="button"
              onClick={() => {
                setProjShowHint(false);
                setProjShowShortAnswer(false);
                setProjShowSolution(false);
                setShowProjectorMode(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-800 transition hover:bg-indigo-100"
            >
              <Maximize2 className="h-3.5 w-3.5 text-indigo-600" />
              <span>Projektorläge</span>
            </button>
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
                  setEditExtraCourses((prev) =>
                    prev.filter((c) => c !== nextCourse)
                  );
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
                  setEditCalculatorAllowed(
                    nextPart === 'Delprov B' || nextPart === 'Delprov C'
                  );
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                <option value="Delprov A">
                  {getPartLabel(editCourse, 'Delprov A')}
                </option>
                <option value="Delprov B">
                  {getPartLabel(editCourse, 'Delprov B')}
                </option>
                {!COURSES_WITHOUT_GEOGEBRA_PART.includes(editCourse) && (
                  <option value="Delprov C">
                    {getPartLabel(editCourse, 'Delprov C')}
                  </option>
                )}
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
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-200/80 bg-sky-50/60 px-3 py-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-sky-950">
              <Link className="h-3.5 w-3.5 text-sky-600" />
              <span>Även i kurser (extra kurser):</span>
            </span>
            {COURSE_CATALOG.filter((c) => c.id !== editCourse).map((c) => {
              const checked = editExtraCourses.includes(c.id);
              return (
                <label
                  key={c.id}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium transition ${
                    checked
                      ? 'border-sky-400 bg-sky-100 text-sky-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={savingEdit}
                    onChange={(e) => {
                      setEditExtraCourses((prev) =>
                        e.target.checked
                          ? Array.from(new Set([...prev, c.id]))
                          : prev.filter((x) => x !== c.id)
                      );
                    }}
                    className="h-3.5 w-3.5 rounded border-sky-300 text-sky-600 focus:ring-sky-500"
                  />
                  <span>{c.shortTitle}</span>
                </label>
              );
            })}
            <span className="w-full text-[11px] text-sky-900/75">
              Uppgiften sparas i huvudkursen ovan, men visas även i ikryssade
              kurser (inkl. provbyggare och elevträning).
            </span>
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
          {!hideSelfCheck &&
            !hideAnswers &&
            (isProof
              ? Boolean(task.shortAnswer?.trim() || task.solution?.trim())
              : hasShortAnswer) && (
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
            <button
              type="button"
              onClick={() => setIsAskTeacher(toggleAskTeacher(task.id))}
              title="Spara uppgiften i din lista för att fråga läraren nästa lektion"
              className={`inline-flex items-center gap-1.5 transition ${
                isAskTeacher
                  ? 'text-indigo-700 hover:text-indigo-900'
                  : 'text-slate-600 hover:text-indigo-700'
              }`}
            >
              <MessageCircleQuestion
                className={`h-3.5 w-3.5 ${
                  isAskTeacher ? 'text-indigo-600' : ''
                }`}
              />
              <span>
                {isAskTeacher ? 'I "Fråga läraren"' : 'Fråga läraren'}
              </span>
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
                    hasShortAnswer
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
      {showProjectorMode && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-white text-slate-900 no-print"
          role="dialog"
          aria-modal="true"
          aria-label={`Projektorläge – Uppgift ${index + 1}`}
        >
          {/* Topplist */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-lg bg-indigo-600 px-3 py-1 text-sm font-bold text-white">
                Uppgift {index + 1}
              </span>
              <span className="font-mono text-sm font-semibold text-slate-600">
                {shortId}
              </span>
              <span className="rounded-lg bg-slate-200/80 px-2.5 py-1 text-sm font-semibold text-slate-800">
                {displayPart}
              </span>
              <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-sm font-bold text-indigo-900">
                Nivå {task.level} ({pointsSummary})
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowProjectorMode(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-2xs transition hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
              <span>Stäng (Esc)</span>
            </button>
          </div>

          {/* Själva uppgiften i stor text */}
          <div className="flex-1 overflow-y-auto px-6 py-10 sm:px-12 lg:px-24">
            <div className="mx-auto max-w-4xl space-y-8">
              <div className="text-xl leading-relaxed text-slate-900 sm:text-2xl">
                <PromptContent prompt={task.prompt} />
              </div>

              {projShowHint && task.hint && (
                <div className="rounded-2xl border border-purple-200 bg-purple-50/70 p-6 text-lg text-purple-950">
                  <div className="mb-2 text-sm font-bold uppercase tracking-wide text-purple-800">
                    Ledtråd
                  </div>
                  <PromptContent prompt={task.hint} className="leading-relaxed" />
                </div>
              )}

              {projShowShortAnswer && task.shortAnswer && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-xl text-emerald-950">
                  <div className="mb-2 text-sm font-bold uppercase tracking-wide text-emerald-800">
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

              {projShowSolution && task.solution && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-lg text-slate-900">
                  <div className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-600">
                    Lösningsförslag
                  </div>
                  <PromptContent
                    prompt={task.solution}
                    className="leading-relaxed"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Nederlist med knappar för att visa steg för steg */}
          <div className="flex flex-wrap items-center justify-center gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
            {task.hint && (
              <button
                type="button"
                onClick={() => setProjShowHint((v) => !v)}
                className="inline-flex items-center gap-2 rounded-xl border border-purple-300 bg-purple-50 px-4 py-2.5 text-sm font-semibold text-purple-900 transition hover:bg-purple-100"
              >
                <Lightbulb className="h-4 w-4 text-purple-600" />
                <span>{projShowHint ? 'Dölj ledtråd' : 'Visa ledtråd'}</span>
              </button>
            )}
            {task.shortAnswer && (
              <button
                type="button"
                onClick={() => setProjShowShortAnswer((v) => !v)}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-900 transition hover:bg-emerald-100"
              >
                {projShowShortAnswer ? (
                  <EyeOff className="h-4 w-4 text-emerald-700" />
                ) : (
                  <Eye className="h-4 w-4 text-emerald-700" />
                )}
                <span>
                  {projShowShortAnswer ? 'Dölj kortfacit' : 'Visa kortfacit'}
                </span>
              </button>
            )}
            {task.solution && (
              <button
                type="button"
                onClick={() => setProjShowSolution((v) => !v)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
              >
                <ChevronDown className="h-4 w-4 text-slate-600" />
                <span>
                  {projShowSolution
                    ? 'Dölj lösningsförslag'
                    : 'Visa lösningsförslag'}
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
