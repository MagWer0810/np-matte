import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Play,
  Pause,
  RotateCcw,
  Award,
  AlertTriangle,
  Eye,
  EyeOff,
  Check,
  CheckCircle2,
  Calculator,
  Flag,
  Send,
  Timer,
  ArrowLeft,
  XCircle,
  Sparkles,
  KeyRound,
  Printer,
  QrCode,
} from 'lucide-react';
import {
  COURSE_CATALOG,
  DEFAULT_COURSE,
  isCalculatorAllowed,
  normalizeExamPart,
  type CourseName,
  type ExamPart,
  type MathTask,
} from '../types';
import { generatePracticeTasks } from '../lib/generator';
import {
  checkShortAnswer,
  getAnswerFormatHint,
  isAutoCheckableTask,
} from '../lib/answerChecker';
import {
  getAllTaskProgress,
  setTaskProgress,
  PROGRESS_UPDATED_EVENT,
  type TaskProgressStatus,
} from '../lib/studentProgress';
import {
  fetchExamSetByCode,
  fetchSharedTasks,
  submitExamResult,
  type PublishedExamSet,
} from '../lib/supabase';
import {
  calculateSuggestedGradeMatrix,
  type ExamGradeStep,
  type GradeThresholdRow,
} from '../lib/gradeMatrix';
import { addExamHistoryEntry } from '../lib/examHistory';
import TaskCard, {
  formatTaskShortId,
  isProofTask,
  parseCheckboxPrompt,
  checkCheckboxAnswer,
} from './TaskCard';

export interface CustomExamLaunchPayload {
  code?: string;
  title: string;
  course: CourseName;
  shortIds: string[];
  durationMinutes: number;
  calculatorMode: 'auto' | 'allowed' | 'forbidden';
  gradeMatrix?: GradeThresholdRow[];
}

interface Props {
  sharedTasks: MathTask[];
  allTasks?: MathTask[];
  course?: CourseName;
  initialExamCode?: string | null;
  onClearInitialExamCode?: () => void;
  preloadedCustomExam?: CustomExamLaunchPayload | null;
  onClearPreloadedCustomExam?: () => void;
  standaloneTeacherExam?: boolean;
  onExitStandaloneExam?: () => void;
  onExamCourseResolved?: (course: CourseName) => void;
  onTasksSyncedFallback?: (tasks: MathTask[]) => void;
  onPracticeTopic?: (topic: string) => void;
}

interface TaskScore {
  e: number;
  c: number;
  a: number;
}

interface AutoGradeSummary {
  userAnswer: string;
  isCorrect: boolean;
  wasAttempted: boolean;
}

type ExamLengthMode = 'full' | 'half';
type ExamPhase = 'taking' | 'grading';
type AchievedGrade = ExamGradeStep | 'F';

const EXAM_CONFIG: Record<
  ExamPart,
  {
    minutes: number;
    count: number;
    calculatorAllowed: boolean;
    description: string;
  }
> = {
  'Delprov A': {
    minutes: 90,
    count: 8,
    calculatorAllowed: false,
    description:
      'Kortsvarsuppgifter och större uppgifter utan digitala verktyg (tidigare delprov B).',
  },
  'Delprov B': {
    minutes: 120,
    count: 6,
    calculatorAllowed: true,
    description:
      'Större uppgifter och problemlösning där digitala verktyg (grafritande räknare / CAS) är tillåtna.',
  },
};

const QUICK_EXAM_SYMBOLS: {
  label: string;
  insert: string;
  cursorOffset?: number;
  title: string;
  replaceAll?: boolean;
}[] = [
  {
    label: '√',
    insert: '√()',
    cursorOffset: 2,
    title: 'Kvadratrot, t.ex. √(2)',
  },
  {
    label: 'π',
    insert: 'π',
    title: 'Pi (π)',
  },
  {
    label: '±',
    insert: '±',
    title: 'Plus/minus (±)',
  },
  {
    label: '^',
    insert: '^',
    title: 'Exponent / upphöjt till, t.ex. 2^3',
  },
  {
    label: '∞',
    insert: '∞',
    title: 'Oändligheten (∞)',
  },
  {
    label: 'Saknar lösning',
    insert: 'Saknar lösning',
    replaceAll: true,
    title: 'Sätt svaret till Saknar lösning',
  },
];

function generateExamSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `exam_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function resolveExamTasks(
  shortIds: string[],
  calculatorMode: 'auto' | 'allowed' | 'forbidden',
  pool: MathTask[]
): MathTask[] {
  const byNormalizedId = new Map<string, MathTask>();
  const stripPrefix = (s: string) =>
    s.trim().replace(/^#/, '').toUpperCase().replace(/^[A-Z0-9]+-/, '');

  for (const t of pool) {
    const taskShort = formatTaskShortId(t).trim().toUpperCase();
    const idShort = formatTaskShortId(t.id).trim().toUpperCase();
    const bareShort = idShort.replace(/^#/, '');
    const strippedShort = stripPrefix(taskShort);
    const fullId = (t.id ?? '').trim().toUpperCase();

    if (taskShort) byNormalizedId.set(taskShort, t);
    if (idShort) byNormalizedId.set(idShort, t);
    if (bareShort) byNormalizedId.set(bareShort, t);
    if (strippedShort) byNormalizedId.set(strippedShort, t);
    if (fullId) byNormalizedId.set(fullId, t);
  }

  return shortIds
    .map((sid) => {
      const clean = sid.trim().toUpperCase();
      return (
        byNormalizedId.get(clean) ??
        byNormalizedId.get(clean.replace(/^#/, '')) ??
        byNormalizedId.get(stripPrefix(clean))
      );
    })
    .filter((t): t is MathTask => Boolean(t))
    .map((t) => {
      if (calculatorMode === 'allowed') {
        return { ...t, calculatorAllowed: true };
      }
      if (calculatorMode === 'forbidden') {
        return { ...t, calculatorAllowed: false };
      }
      return t;
    });
}

function getGradeBadgeClasses(grade: AchievedGrade): string {
  switch (grade) {
    case 'A':
      return 'border-emerald-300 bg-emerald-600 text-white';
    case 'B':
      return 'border-teal-300 bg-teal-600 text-white';
    case 'C':
      return 'border-sky-300 bg-sky-600 text-white';
    case 'D':
      return 'border-indigo-300 bg-indigo-600 text-white';
    case 'E':
      return 'border-amber-300 bg-amber-500 text-white';
    default:
      return 'border-rose-300 bg-rose-600 text-white';
  }
}

function getSmallGradePillClasses(grade: ExamGradeStep): string {
  switch (grade) {
    case 'A':
      return 'bg-emerald-100 text-emerald-900';
    case 'B':
      return 'bg-teal-100 text-teal-900';
    case 'C':
      return 'bg-sky-100 text-sky-900';
    case 'D':
      return 'bg-indigo-100 text-indigo-900';
    case 'E':
      return 'bg-amber-100 text-amber-900';
  }
}

export default function ExamView({
  sharedTasks,
  allTasks,
  course,
  initialExamCode,
  onClearInitialExamCode,
  preloadedCustomExam,
  onClearPreloadedCustomExam,
  standaloneTeacherExam = false,
  onExitStandaloneExam,
  onExamCourseResolved,
  onTasksSyncedFallback,
  onPracticeTopic,
}: Props) {
  const activeCourse = course ?? DEFAULT_COURSE;
  const hasBuiltinTasks = activeCourse === DEFAULT_COURSE;

  const [selectedPart, setSelectedPart] = useState<ExamPart>('Delprov A');
  const [lengthMode, setLengthMode] = useState<ExamLengthMode>('full');
  const [started, setStarted] = useState(false);
  const [examPhase, setExamPhase] = useState<ExamPhase>('taking');
  const [isPaused, setIsPaused] = useState(false);
  const [timeExpired, setTimeExpired] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);

  // Provkod & lärarprov
  const [examCodeInput, setExamCodeInput] = useState(initialExamCode ?? '');
  const [loadingExamCode, setLoadingExamCode] = useState(false);
  const [examCodeError, setExamCodeError] = useState('');
  const [activeCustomExam, setActiveCustomExam] =
    useState<CustomExamLaunchPayload | null>(null);

  const [initialSeconds, setInitialSeconds] = useState(90 * 60);
  const [secondsLeft, setSecondsLeft] = useState(90 * 60);
  const [examTasks, setExamTasks] = useState<MathTask[]>([]);
  const [examAnswers, setExamAnswers] = useState<Record<number, string>>({});
  const [examCheckboxAnswers, setExamCheckboxAnswers] = useState<
    Record<number, string[]>
  >({});
  const [autoGradedByIndex, setAutoGradedByIndex] = useState<
    Record<number, AutoGradeSummary>
  >({});
  const [flaggedIndices, setFlaggedIndices] = useState<Record<number, boolean>>(
    {}
  );
  const [earnedByIndex, setEarnedByIndex] = useState<Record<number, TaskScore>>(
    {}
  );
  const [revealAllForGrading, setRevealAllForGrading] = useState(false);
  const [includeQrOnPrint, setIncludeQrOnPrint] = useState(true);
  const [reviewQueueNotice, setReviewQueueNotice] = useState<string>('');
  const [studentNameInput, setStudentNameInput] = useState<string>('');
  const [studentClassInput, setStudentClassInput] = useState<string>('');
  const [submittingResult, setSubmittingResult] = useState<boolean>(false);
  const [resultSubmitted, setResultSubmitted] = useState<boolean>(false);
  const [submitResultError, setSubmitResultError] = useState<string>('');
  const [progressMap, setProgressMap] = useState<
    Record<string, TaskProgressStatus>
  >(() => getAllTaskProgress());

  const taskRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const answerInputRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const handledInitialCodeRef = useRef<string | null>(null);
  const currentExamSessionIdRef = useRef<string | null>(null);
  const currentExamCompletedAtRef = useRef<string | null>(null);

  const courseDef = useMemo(
    () =>
      COURSE_CATALOG.find((c) => c.id === activeCourse) ?? COURSE_CATALOG[3],
    [activeCourse]
  );

  const taskLookupPool =
    allTasks && allTasks.length > 0 ? allTasks : sharedTasks;

  useEffect(() => {
    const syncProgress = () => setProgressMap(getAllTaskProgress());
    window.addEventListener(PROGRESS_UPDATED_EVENT, syncProgress);
    return () =>
      window.removeEventListener(PROGRESS_UPDATED_EVENT, syncProgress);
  }, []);

  const beginResolvedCustomExam = useCallback(
    (payload: CustomExamLaunchPayload, resolved: MathTask[]) => {
      const totalSec = Math.max(5, payload.durationMinutes) * 60;
      currentExamSessionIdRef.current = generateExamSessionId();
      currentExamCompletedAtRef.current = null;
      setActiveCustomExam(payload);
      onExamCourseResolved?.(payload.course);
      setExamTasks(resolved);
      setInitialSeconds(totalSec);
      setSecondsLeft(totalSec);
      setExamAnswers({});
      setExamCheckboxAnswers({});
      setAutoGradedByIndex({});
      setFlaggedIndices({});
      setEarnedByIndex({});
      setRevealAllForGrading(false);
      setReviewQueueNotice('');
      setResultSubmitted(false);
      setSubmitResultError('');
      setExamPhase('taking');
      setIsPaused(false);
      setTimeExpired(false);
      setConfirmSubmit(false);
      setExamCodeError('');
      setStarted(true);
    },
    [onExamCourseResolved]
  );

  const launchCustomExamPayload = useCallback(
    async (payload: CustomExamLaunchPayload) => {
      let resolved = resolveExamTasks(
        payload.shortIds,
        payload.calculatorMode,
        taskLookupPool
      );

      if (resolved.length < payload.shortIds.length) {
        try {
          const freshCloudTasks = await fetchSharedTasks();
          if (freshCloudTasks.length > 0) {
            onTasksSyncedFallback?.(freshCloudTasks);
            resolved = resolveExamTasks(
              payload.shortIds,
              payload.calculatorMode,
              freshCloudTasks
            );
          }
        } catch {
          // Fortsätt med de uppgifter som kunde matchas lokalt
        }
      }

      if (resolved.length === 0) {
        setExamCodeError(
          'Provet hittades, men uppgifterna kunde inte laddas från uppgiftsbanken. Kontrollera din internetuppkoppling och försök igen.'
        );
        return false;
      }

      beginResolvedCustomExam(payload, resolved);
      return true;
    },
    [taskLookupPool, onTasksSyncedFallback, beginResolvedCustomExam]
  );

  const loadAndStartByCode = useCallback(
    async (rawCode: string) => {
      const clean = rawCode.trim().toUpperCase();
      if (!clean) {
        setExamCodeError('Skriv in en 6-ställig provkod från din lärare.');
        return;
      }

      setLoadingExamCode(true);
      setExamCodeError('');
      try {
        const fetched: PublishedExamSet | null = await fetchExamSetByCode(clean);
        if (!fetched) {
          setExamCodeError(
            `Hittade inget prov med koden "${clean}". Kontrollera att du skrivit rätt 6 tecken.`
          );
          return;
        }

        await launchCustomExamPayload({
          code: fetched.code,
          title: fetched.title || `Prov ${fetched.code}`,
          course: fetched.course,
          shortIds: fetched.shortIds,
          durationMinutes: fetched.durationMinutes,
          calculatorMode: fetched.calculatorMode,
        });
      } catch (err) {
        setExamCodeError(
          err instanceof Error
            ? err.message
            : 'Kunde inte hämta provet just nu.'
        );
      } finally {
        setLoadingExamCode(false);
      }
    },
    [launchCustomExamPayload]
  );

  useEffect(() => {
    if (!initialExamCode) return;
    if (handledInitialCodeRef.current === initialExamCode) return;

    handledInitialCodeRef.current = initialExamCode;
    setExamCodeInput(initialExamCode);
    loadAndStartByCode(initialExamCode).finally(() => {
      onClearInitialExamCode?.();
    });
  }, [initialExamCode, loadAndStartByCode, onClearInitialExamCode]);

  useEffect(() => {
    if (!preloadedCustomExam) return;

    launchCustomExamPayload(preloadedCustomExam).then((ok) => {
      if (ok) {
        onClearPreloadedCustomExam?.();
      }
    });
  }, [
    preloadedCustomExam,
    launchCustomExamPayload,
    onClearPreloadedCustomExam,
  ]);

  useEffect(() => {
    if (activeCustomExam || standaloneTeacherExam || preloadedCustomExam) return;
    setStarted(false);
    setExamPhase('taking');
    setIsPaused(false);
    setTimeExpired(false);
    setConfirmSubmit(false);
    setExamTasks([]);
    setExamAnswers({});
    setExamCheckboxAnswers({});
    setAutoGradedByIndex({});
    setFlaggedIndices({});
    setEarnedByIndex({});
    setRevealAllForGrading(false);
    setReviewQueueNotice('');
  }, [activeCourse, activeCustomExam, standaloneTeacherExam]);

  const finalizeExam = useCallback(
    (expired: boolean) => {
      if (!currentExamSessionIdRef.current) {
        currentExamSessionIdRef.current = generateExamSessionId();
      }
      if (!currentExamCompletedAtRef.current) {
        currentExamCompletedAtRef.current = new Date().toISOString();
      }

      const nextAutoGraded: Record<number, AutoGradeSummary> = {};
      const nextEarned: Record<number, TaskScore> = { ...earnedByIndex };

      examTasks.forEach((task, idx) => {
        const isCheckbox =
          !isProofTask(task) && Boolean(parseCheckboxPrompt(task.prompt));
        if (isProofTask(task) || (!isAutoCheckableTask(task) && !isCheckbox)) {
          return;
        }

        if (isCheckbox) {
          const selectedBoxes = examCheckboxAnswers[idx] ?? [];
          if (selectedBoxes.length === 0) {
            nextAutoGraded[idx] = {
              userAnswer: '',
              isCorrect: false,
              wasAttempted: false,
            };
            if (!nextEarned[idx]) {
              nextEarned[idx] = { e: 0, c: 0, a: 0 };
            }
            return;
          }

          const checkRes = checkCheckboxAnswer(
            selectedBoxes,
            task.shortAnswer
          );
          nextAutoGraded[idx] = {
            userAnswer: selectedBoxes.join(', '),
            isCorrect: checkRes.isCorrect,
            wasAttempted: true,
          };

          if (checkRes.isCorrect) {
            nextEarned[idx] = {
              e: task.points.e,
              c: task.points.c,
              a: task.points.a,
            };
          } else if (!nextEarned[idx]) {
            nextEarned[idx] = { e: 0, c: 0, a: 0 };
          }
          return;
        }

        const rawUserAns = (examAnswers[idx] ?? '').trim();
        if (!rawUserAns) {
          nextAutoGraded[idx] = {
            userAnswer: '',
            isCorrect: false,
            wasAttempted: false,
          };
          if (!nextEarned[idx]) {
            nextEarned[idx] = { e: 0, c: 0, a: 0 };
          }
          return;
        }

        const checkRes = checkShortAnswer(rawUserAns, task.shortAnswer);
        nextAutoGraded[idx] = {
          userAnswer: rawUserAns,
          isCorrect: checkRes.isCorrect,
          wasAttempted: true,
        };

        if (checkRes.isCorrect) {
          nextEarned[idx] = {
            e: task.points.e,
            c: task.points.c,
            a: task.points.a,
          };
        } else if (!nextEarned[idx]) {
          nextEarned[idx] = { e: 0, c: 0, a: 0 };
        }
      });

      setAutoGradedByIndex(nextAutoGraded);
      setEarnedByIndex(nextEarned);
      setIsPaused(false);
      setConfirmSubmit(false);
      setTimeExpired(expired);
      setExamPhase('grading');
    },
    [earnedByIndex, examAnswers, examCheckboxAnswers, examTasks]
  );

  useEffect(() => {
    if (!started || examPhase !== 'taking' || isPaused) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [started, examPhase, isPaused]);

  useEffect(() => {
    if (started && examPhase === 'taking' && secondsLeft === 0) {
      finalizeExam(true);
    }
  }, [started, examPhase, secondsLeft, finalizeExam]);

  const getEffectiveConfig = (part: ExamPart, mode: ExamLengthMode) => {
    const base = EXAM_CONFIG[part];
    if (mode === 'half') {
      return {
        ...base,
        minutes: Math.round(base.minutes / 2),
        count: Math.max(3, Math.round(base.count / 2)),
      };
    }
    return base;
  };

  const startExam = () => {
    const cfg = getEffectiveConfig(selectedPart, lengthMode);
    const eligibleShared = sharedTasks
      .filter((t) => isCalculatorAllowed(t) === cfg.calculatorAllowed)
      .map((t) => ({
        ...t,
        part: normalizeExamPart(t.part),
      }));

      const generated = generatePracticeTasks({
        count: cfg.count * 4,
        part: selectedPart,
        topic: 'Alla',
        level: 'Alla',
        sharedTasks: eligibleShared,
        sourceFilter: hasBuiltinTasks ? 'all' : 'shared',
        course: activeCourse,
      })
        .filter((t) => isCalculatorAllowed(t) === cfg.calculatorAllowed)
        .slice(0, cfg.count);

    const totalSec = cfg.minutes * 60;
    currentExamSessionIdRef.current = generateExamSessionId();
    currentExamCompletedAtRef.current = null;
    setActiveCustomExam(null);
    setExamTasks(generated);
    setInitialSeconds(totalSec);
    setSecondsLeft(totalSec);
    setExamAnswers({});
    setExamCheckboxAnswers({});
    setAutoGradedByIndex({});
    setFlaggedIndices({});
    setEarnedByIndex({});
    setRevealAllForGrading(false);
    setReviewQueueNotice('');
    setExamPhase('taking');
    setIsPaused(false);
    setTimeExpired(false);
    setConfirmSubmit(false);
    setStarted(true);
  };

  const handleExitExam = () => {
    setStarted(false);
    setActiveCustomExam(null);
    setExamTasks([]);
    if (standaloneTeacherExam) {
      onExitStandaloneExam?.();
    }
  };

  const handleSubmitExam = () => {
    if (!confirmSubmit) {
      setConfirmSubmit(true);
      setTimeout(() => setConfirmSubmit(false), 4500);
      return;
    }
    finalizeExam(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResumeExam = () => {
    if (secondsLeft <= 0) return;
    setExamPhase('taking');
    setRevealAllForGrading(false);
    setReviewQueueNotice('');
  };

  const handleInsertExamSymbol = (
    taskIndex: number,
    insertText: string,
    options?: { cursorOffset?: number; replaceAll?: boolean }
  ) => {
    const current = examAnswers[taskIndex] ?? '';
    if (options?.replaceAll) {
      setExamAnswers((prev) => ({ ...prev, [taskIndex]: insertText }));
      requestAnimationFrame(() => {
        const el = answerInputRefs.current[taskIndex];
        if (el) {
          el.focus();
          el.setSelectionRange(insertText.length, insertText.length);
        }
      });
      return;
    }

    const el = answerInputRefs.current[taskIndex];
    const start = el?.selectionStart ?? current.length;
    const end = el?.selectionEnd ?? current.length;
    const nextValue = current.slice(0, start) + insertText + current.slice(end);
    const nextCursor = start + (options?.cursorOffset ?? insertText.length);

    setExamAnswers((prev) => ({ ...prev, [taskIndex]: nextValue }));
    requestAnimationFrame(() => {
      const inputEl = answerInputRefs.current[taskIndex];
      if (inputEl) {
        inputEl.focus();
        inputEl.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const toggleFlagTask = (idx: number) => {
    setFlaggedIndices((prev) => ({
      ...prev,
      [idx]: !prev[idx],
    }));
  };

  const scrollToTask = (idx: number) => {
    const el = taskRefs.current[idx];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const setTaskLevelPoints = (
    taskIndex: number,
    levelKey: 'e' | 'c' | 'a',
    value: number
  ) => {
    setEarnedByIndex((prev) => {
      const current = prev[taskIndex] ?? { e: 0, c: 0, a: 0 };
      return {
        ...prev,
        [taskIndex]: {
          ...current,
          [levelKey]: value,
        },
      };
    });
  };

  const toggleFullTaskPoints = (taskIndex: number, task: MathTask) => {
    setEarnedByIndex((prev) => {
      const current = prev[taskIndex] ?? { e: 0, c: 0, a: 0 };
      const isFull =
        current.e === task.points.e &&
        current.c === task.points.c &&
        current.a === task.points.a;

      return {
        ...prev,
        [taskIndex]: isFull
          ? { e: 0, c: 0, a: 0 }
          : { e: task.points.e, c: task.points.c, a: task.points.a },
      };
    });
  };

  const maxPoints = useMemo(
    () =>
      examTasks.reduce(
        (acc, t) => ({
          e: acc.e + t.points.e,
          c: acc.c + t.points.c,
          a: acc.a + t.points.a,
        }),
        { e: 0, c: 0, a: 0 }
      ),
    [examTasks]
  );

  const earnedPoints = useMemo(
    () =>
      examTasks.reduce(
        (acc, t, idx) => {
          const row = earnedByIndex[idx] ?? { e: 0, c: 0, a: 0 };
          return {
            e: acc.e + Math.min(row.e, t.points.e),
            c: acc.c + Math.min(row.c, t.points.c),
            a: acc.a + Math.min(row.a, t.points.a),
          };
        },
        { e: 0, c: 0, a: 0 }
      ),
    [examTasks, earnedByIndex]
  );

  const autoCheckStats = useMemo(() => {
    let totalAuto = 0;
    let correctAuto = 0;
    let answeredAuto = 0;

    examTasks.forEach((task, idx) => {
      const isCheckbox =
        !isProofTask(task) && Boolean(parseCheckboxPrompt(task.prompt));
      if (isProofTask(task) || (!isAutoCheckableTask(task) && !isCheckbox)) {
        return;
      }
      totalAuto++;
      const hasAns = isCheckbox
        ? (examCheckboxAnswers[idx] ?? []).length > 0
        : Boolean((examAnswers[idx] ?? '').trim());
      if (hasAns) answeredAuto++;
      if (autoGradedByIndex[idx]?.isCorrect) correctAuto++;
    });

    return { totalAuto, correctAuto, answeredAuto };
  }, [examTasks, examAnswers, examCheckboxAnswers, autoGradedByIndex]);

  const shortAnswerStats = useMemo(() => {
    let totalShort = 0;
    let answeredShort = 0;

    examTasks.forEach((task, idx) => {
      const isCheckbox =
        !isProofTask(task) && Boolean(parseCheckboxPrompt(task.prompt));
      if (isProofTask(task) || (!task.shortAnswer?.trim() && !isCheckbox)) {
        return;
      }
      totalShort++;
      const hasAns = isCheckbox
        ? (examCheckboxAnswers[idx] ?? []).length > 0
        : Boolean((examAnswers[idx] ?? '').trim());
      if (hasAns) answeredShort++;
    });

    return { totalShort, answeredShort };
  }, [examTasks, examAnswers, examCheckboxAnswers]);

  const { missedTasks, fullScoreTasks } = useMemo(() => {
    const missed: MathTask[] = [];
    const fullScore: MathTask[] = [];

    examTasks.forEach((task, idx) => {
      const row = earnedByIndex[idx] ?? { e: 0, c: 0, a: 0 };
      const taskMax = task.points.e + task.points.c + task.points.a;
      const taskEarned =
        Math.min(row.e, task.points.e) +
        Math.min(row.c, task.points.c) +
        Math.min(row.a, task.points.a);

      if (taskMax > 0 && taskEarned >= taskMax) {
        fullScore.push(task);
      } else {
        missed.push(task);
      }
    });

    return { missedTasks: missed, fullScoreTasks: fullScore };
  }, [examTasks, earnedByIndex]);

  const handleAddMissedToReviewQueue = () => {
    if (missedTasks.length === 0) return;
    for (const task of missedTasks) {
      setTaskProgress(task.id, 'review');
    }
    setReviewQueueNotice(
      `${missedTasks.length} uppgift${missedTasks.length > 1 ? 'er' : ''} har lagts till i din repetitionskö under Träning.`
    );
  };

  const handleMarkFullScoreAsDone = () => {
    if (fullScoreTasks.length === 0) return;
    for (const task of fullScoreTasks) {
      setTaskProgress(task.id, 'done');
    }
    setReviewQueueNotice(
      `${fullScoreTasks.length} fullpoängsuppgift${fullScoreTasks.length > 1 ? 'er' : ''} har markerats som klara.`
    );
  };
  const handleSendResultToTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCustomExam?.code) return;
    const cleanName = studentNameInput.trim();
    if (!cleanName) {
      setSubmitResultError('Skriv in ditt namn innan du skickar in.');
      return;
    }

    setSubmittingResult(true);
    setSubmitResultError('');
    try {
      const taskScores: Record<string, number> = {};
      examTasks.forEach((task, idx) => {
        const row = earnedByIndex[idx] ?? { e: 0, c: 0, a: 0 };
        const tEarned =
          Math.min(row.e, task.points.e) +
          Math.min(row.c, task.points.c) +
          Math.min(row.a, task.points.a);
        const key = formatTaskShortId(task) || task.id;
        taskScores[key] = tEarned;
      });

      await submitExamResult({
        examCode: activeCustomExam.code,
        studentName: cleanName,
        className: studentClassInput.trim(),
        pointsE: earnedPoints.e,
        pointsC: earnedPoints.c,
        pointsA: earnedPoints.a,
        maxPoints: totalMax,
        grade: gradeEvaluation.achieved,
        taskScores,
      });
      setResultSubmitted(true);
    } catch (err) {
      setSubmitResultError(
        err instanceof Error
          ? err.message
          : 'Kunde inte skicka in resultatet just nu.'
      );
    } finally {
      setSubmittingResult(false);
    }
  };

  const toggleSingleTaskReview = (taskId: string) => {
    const current = progressMap[taskId] ?? null;
    setTaskProgress(taskId, current === 'review' ? null : 'review');
  };

  const renderTaskPointButtons = (task: MathTask, idx: number) => {
    const rowScore = earnedByIndex[idx] ?? { e: 0, c: 0, a: 0 };
    const isTaskFull =
      rowScore.e === task.points.e &&
      rowScore.c === task.points.c &&
      rowScore.a === task.points.a &&
      task.points.e + task.points.c + task.points.a > 0;
    const isInReviewQueue = progressMap[task.id] === 'review';

    return (
      <div className="flex flex-wrap items-center gap-2">
        {(['e', 'c', 'a'] as const).map((lvl) => {
          const maxForLevel = task.points[lvl];
          const label = lvl.toUpperCase();

          if (maxForLevel === 0) {
            return (
              <span
                key={lvl}
                className="inline-flex h-8 w-14 items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-300"
              >
                —
              </span>
            );
          }

          const activeColor =
            lvl === 'e'
              ? 'border-emerald-600 bg-emerald-600 text-white'
              : lvl === 'c'
                ? 'border-amber-500 bg-amber-500 text-white'
                : 'border-rose-600 bg-rose-600 text-white';

          const idleHoverColor =
            lvl === 'e'
              ? 'hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800'
              : lvl === 'c'
                ? 'hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800'
                : 'hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800';

          if (maxForLevel === 1) {
            const checked = rowScore[lvl] === 1;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() =>
                  setTaskLevelPoints(idx, lvl, checked ? 0 : 1)
                }
                className={`inline-flex h-8 min-w-[4rem] items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition ${
                  checked
                    ? activeColor
                    : `border-slate-200 bg-white text-slate-600 ${idleHoverColor}`
                }`}
              >
                {checked && <Check className="h-3.5 w-3.5" />}
                <span>1 {label}</span>
              </button>
            );
          }

          return (
            <div
              key={lvl}
              className="inline-flex items-center overflow-hidden rounded-lg border border-slate-200 bg-white"
            >
              {Array.from({ length: maxForLevel + 1 }, (_, pt) => pt).map(
                (pt) => {
                  const selected = rowScore[lvl] === pt;
                  return (
                    <button
                      key={pt}
                      type="button"
                      onClick={() => setTaskLevelPoints(idx, lvl, pt)}
                      className={`h-8 px-2 text-xs font-bold transition ${
                        selected
                          ? pt === 0
                            ? 'bg-slate-700 text-white'
                            : activeColor
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {pt} {label}
                    </button>
                  );
                }
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => toggleFullTaskPoints(idx, task)}
          title="Bocka i eller av alla poäng på uppgiften"
          className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition ${
            isTaskFull
              ? 'border-indigo-600 bg-indigo-600 text-white'
              : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700'
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>Full pott</span>
        </button>

        <button
          type="button"
          onClick={() => toggleSingleTaskReview(task.id)}
          title="Lägg till eller ta bort från repetitionskön under Träning"
          className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition ${
            isInReviewQueue
              ? 'border-amber-500 bg-amber-500 text-white'
              : 'border-slate-200 bg-white text-slate-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800'
          }`}
        >
          <RotateCcw className="h-3 w-3" />
          <span>{isInReviewQueue ? 'I rep.-kö' : 'Repetera'}</span>
        </button>
      </div>
    );
  };

  const flaggedCount = useMemo(
    () => Object.values(flaggedIndices).filter(Boolean).length,
    [flaggedIndices]
  );

  const totalEarned = earnedPoints.e + earnedPoints.c + earnedPoints.a;
  const totalMax = maxPoints.e + maxPoints.c + maxPoints.a;
  const caEarned = earnedPoints.c + earnedPoints.a;
  const caMax = maxPoints.c + maxPoints.a;
  const aEarned = earnedPoints.a;
  const aMax = maxPoints.a;
  const totalPercent =
    totalMax > 0 ? Math.round((totalEarned / totalMax) * 100) : 0;

  // Betygsmatris och preliminärt provbetyg (E–A)
  const gradeMatrix = useMemo(() => {
    if (
      activeCustomExam?.gradeMatrix &&
      activeCustomExam.gradeMatrix.length > 0
    ) {
      return activeCustomExam.gradeMatrix;
    }
    return calculateSuggestedGradeMatrix(maxPoints.e, maxPoints.c, maxPoints.a);
  }, [activeCustomExam, maxPoints.e, maxPoints.c, maxPoints.a]);

  const gradeEvaluation = useMemo(() => {
    if (totalMax === 0 || gradeMatrix.length === 0) {
      return {
        achieved: 'F' as AchievedGrade,
        achievedGrades: new Set<ExamGradeStep>(),
        nextTargetHint: '',
      };
    }

    const achievedGrades = new Set<ExamGradeStep>();
    for (const row of gradeMatrix) {
      const meetsTotal = totalEarned >= row.totalMin;
      const meetsCa = caEarned >= row.caMin;
      const meetsA = aEarned >= row.aMin;
      if (meetsTotal && meetsCa && meetsA) {
        achievedGrades.add(row.grade);
      }
    }

    const orderDesc: ExamGradeStep[] = ['A', 'B', 'C', 'D', 'E'];
    const achieved: AchievedGrade =
      orderDesc.find((g) => achievedGrades.has(g)) ?? 'F';

    let nextTargetHint = '';
    if (achieved === 'A') {
      nextTargetHint =
        'Du uppfyller poängkraven för samtliga betygssteg (E–A)!';
    } else {
      const orderAsc: ExamGradeStep[] = ['E', 'D', 'C', 'B', 'A'];
      const nextStep =
        achieved === 'F'
          ? 'E'
          : orderAsc[orderAsc.indexOf(achieved) + 1];
      const nextRow = gradeMatrix.find((r) => r.grade === nextStep);
      if (nextRow) {
        const missingParts: string[] = [];
        if (totalEarned < nextRow.totalMin) {
          missingParts.push(`${nextRow.totalMin - totalEarned} p totalt`);
        }
        if (nextRow.caMin > 0 && caEarned < nextRow.caMin) {
          missingParts.push(`${nextRow.caMin - caEarned} C/A-poäng`);
        }
        if (nextRow.aMin > 0 && aEarned < nextRow.aMin) {
          missingParts.push(`${nextRow.aMin - aEarned} A-poäng`);
        }
        if (missingParts.length > 0) {
          nextTargetHint = `Saknas för betyg ${nextStep}: ${missingParts.join(', ')}.`;
        }
      }
    }

    return {
      achieved,
      achievedGrades,
      nextTargetHint,
    };
  }, [totalMax, gradeMatrix, totalEarned, caEarned, aEarned]);

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const formatUsedDuration = (usedSec: number) => {
    const mins = Math.floor(usedSec / 60);
    const secs = usedSec % 60;
    if (mins === 0) return `${secs} sek`;
    return `${mins} min ${secs} sek`;
  };

  const getPartLabel = (part: ExamPart) =>
    courseDef.hasNationalExam ? part : part.replace('Delprov', 'Del');

  const activeConfig = getEffectiveConfig(selectedPart, lengthMode);
  const usedSeconds = Math.max(0, initialSeconds - secondsLeft);

  // Spara och uppdatera provhistorik automatiskt när provet rättas
  useEffect(() => {
    if (
      !started ||
      examPhase !== 'grading' ||
      examTasks.length === 0 ||
      totalMax === 0
    ) {
      return;
    }

    if (!currentExamSessionIdRef.current) {
      currentExamSessionIdRef.current = generateExamSessionId();
    }
    if (!currentExamCompletedAtRef.current) {
      currentExamCompletedAtRef.current = new Date().toISOString();
    }

    const examCourse = activeCustomExam?.course ?? activeCourse;
    const partLabel = courseDef.hasNationalExam
      ? selectedPart
      : selectedPart.replace('Delprov', 'Del');
    const examTitle = activeCustomExam
      ? activeCustomExam.title
      : `${partLabel} (${courseDef.shortTitle})`;
    const usedMinutes = Math.max(1, Math.round(usedSeconds / 60));

    addExamHistoryEntry({
      id: currentExamSessionIdRef.current,
      completedAt: currentExamCompletedAtRef.current,
      course: examCourse,
      title: examTitle,
      earnedE: earnedPoints.e,
      earnedC: earnedPoints.c,
      earnedA: earnedPoints.a,
      maxE: maxPoints.e,
      maxC: maxPoints.c,
      maxA: maxPoints.a,
      grade: gradeEvaluation.achieved,
      taskCount: examTasks.length,
      durationMinutes: usedMinutes,
    });
  }, [
    started,
    examPhase,
    examTasks.length,
    totalMax,
    activeCustomExam,
    activeCourse,
    selectedPart,
    courseDef.hasNationalExam,
    courseDef.shortTitle,
    usedSeconds,
    earnedPoints.e,
    earnedPoints.c,
    earnedPoints.a,
    maxPoints.e,
    maxPoints.c,
    maxPoints.a,
    gradeEvaluation.achieved,
  ]);

  const calculatorSummary = useMemo(() => {
    if (!activeCustomExam) {
      return {
        allowed: activeConfig.calculatorAllowed,
        label: activeConfig.calculatorAllowed
          ? 'Miniräknare tillåten'
          : 'Ej miniräknare',
      };
    }

    if (activeCustomExam.calculatorMode === 'allowed') {
      return { allowed: true, label: 'Miniräknare tillåten' };
    }
    if (activeCustomExam.calculatorMode === 'forbidden') {
      return { allowed: false, label: 'Ej miniräknare' };
    }

    const allowedCount = examTasks.filter((t) => isCalculatorAllowed(t)).length;
    if (allowedCount === examTasks.length && examTasks.length > 0) {
      return { allowed: true, label: 'Miniräknare tillåten' };
    }
    if (allowedCount === 0) {
      return { allowed: false, label: 'Ej miniräknare' };
    }
    return {
      allowed: true,
      label: 'Hjälpmedel enligt uppgift',
    };
  }, [activeCustomExam, activeConfig.calculatorAllowed, examTasks]);

  if (!started) {
    if (standaloneTeacherExam && loadingExamCode) {
      return (
        <div className="rounded-2xl border border-indigo-200 bg-white p-10 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <KeyRound className="h-6 w-6 animate-pulse" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            Hämtar prov {examCodeInput} från läraren...
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Synkar provuppgifter och ställer in timer.
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-6">
        {/* Öppna prov via lärarens 6-ställiga provkod */}
        <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/80 via-white to-sky-50/70 p-6 shadow-sm">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-bold text-indigo-800">
                <KeyRound className="h-3.5 w-3.5" />
                <span>Lärarprov med provkod</span>
              </div>
              <h2 className="text-base font-bold text-slate-900">
                Har du fått en 6-ställig provkod från din lärare?
              </h2>
              <p className="text-xs text-slate-600">
                Skriv in koden nedan för att öppna lärarens provhäfte i
                provsimulatorn med timer, svarsfält och automatisk rättning.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadAndStartByCode(examCodeInput);
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                type="text"
                maxLength={8}
                value={examCodeInput}
                onChange={(e) =>
                  setExamCodeInput(e.target.value.toUpperCase().trim())
                }
                placeholder="t.ex. K7M4P9"
                className="w-40 rounded-xl border border-indigo-300 bg-white px-3.5 py-2.5 text-center font-mono text-sm font-extrabold tracking-widest text-slate-900 uppercase placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={loadingExamCode || !examCodeInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                <span>
                  {loadingExamCode ? 'Hämtar prov...' : 'Starta prov med kod'}
                </span>
              </button>

              {standaloneTeacherExam && onExitStandaloneExam && (
                <button
                  type="button"
                  onClick={onExitStandaloneExam}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Till startsidan</span>
                </button>
              )}
            </form>
          </div>

          {examCodeError && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{examCodeError}</span>
            </div>
          )}
        </div>

        {/* Slumpat delprov för vald kurs (visas ej i direktlänkat lärarprov) */}
        {!standaloneTeacherExam && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                {courseDef.hasNationalExam
                  ? `Simulerat delprov – ${courseDef.id}`
                  : `Övningsprov – ${courseDef.id}`}
              </h2>
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                {courseDef.badge}
              </span>
            </div>
            <p className="mb-5 text-sm text-slate-600">
              Välj delprov och provlängd för att starta en tidsbegränsad provomgång.
              Under provtiden är facit och ledtrådar dolda tills du lämnar in.
            </p>

            <div className="grid gap-4 md:grid-cols-2">
              {(['Delprov A', 'Delprov B'] as ExamPart[]).map((p) => {
                const cfg = getEffectiveConfig(p, lengthMode);
                const active = selectedPart === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setSelectedPart(p)}
                    className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                      active
                        ? 'border-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-600/20'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-bold text-slate-900">
                          {getPartLabel(p)}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          {cfg.minutes} min · {cfg.count} uppgifter
                        </span>
                      </div>

                      <div className="mb-2.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            cfg.calculatorAllowed
                              ? 'border-teal-200 bg-teal-50 text-teal-800'
                              : 'border-slate-300 bg-slate-100 text-slate-700'
                          }`}
                        >
                          <Calculator className="h-3 w-3" />
                          <span>
                            {cfg.calculatorAllowed
                              ? 'Miniräknare tillåten'
                              : 'Ej miniräknare'}
                          </span>
                        </span>
                      </div>

                      <p className="text-xs leading-relaxed text-slate-600">
                        {cfg.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <Timer className="h-4 w-4 text-indigo-600" />
                <span>Provlängd:</span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setLengthMode('full')}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    lengthMode === 'full'
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Fullt NP-delprov ({EXAM_CONFIG[selectedPart].minutes} min ·{' '}
                  {EXAM_CONFIG[selectedPart].count} uppg.)
                </button>
                <button
                  type="button"
                  onClick={() => setLengthMode('half')}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    lengthMode === 'half'
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Snabbprov / Lektionspass (
                  {Math.round(EXAM_CONFIG[selectedPart].minutes / 2)} min ·{' '}
                  {Math.max(3, Math.round(EXAM_CONFIG[selectedPart].count / 2))}{' '}
                  uppg.)
                </button>
              </div>
            </div>

            <div className="mt-6">
              <button
                type="button"
                onClick={startExam}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
              >
                <Play className="h-4 w-4" />
                <span>Starta {getPartLabel(selectedPart)}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  const isLowTime = examPhase === 'taking' && secondsLeft <= 180;
  const isWarningTime =
    examPhase === 'taking' && secondsLeft > 180 && secondsLeft <= 600;

  return (
    <div className="space-y-6">
      <div className="sticky top-2 z-20 space-y-2.5 rounded-2xl border border-slate-200 bg-white/95 px-5 py-3.5 shadow-sm backdrop-blur-xs no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-slate-900">
              {activeCustomExam
                ? activeCustomExam.title
                : `${getPartLabel(selectedPart)} (${courseDef.shortTitle})`}
            </span>
            {activeCustomExam?.code && (
              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 font-mono text-xs font-bold text-indigo-800">
                Kod: {activeCustomExam.code}
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                calculatorSummary.allowed
                  ? 'border-teal-200 bg-teal-50 text-teal-800'
                  : 'border-slate-300 bg-slate-100 text-slate-700'
              }`}
            >
              <Calculator className="h-3 w-3" />
              <span>{calculatorSummary.label}</span>
            </span>
            <span className="text-xs text-slate-500">
              ({examTasks.length} uppgifter · Max {totalMax} poäng)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {examPhase === 'taking' ? (
              <>
                <div
                  className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-sm font-bold transition ${
                    isLowTime
                      ? 'bg-rose-100 text-rose-800 ring-1 ring-rose-300'
                      : isWarningTime
                        ? 'bg-amber-100 text-amber-800 ring-1 ring-amber-300'
                        : 'bg-slate-100 text-slate-800'
                  }`}
                >
                  <Clock
                    className={`h-4 w-4 ${
                      isLowTime
                        ? 'text-rose-600'
                        : isWarningTime
                          ? 'text-amber-600'
                          : 'text-indigo-600'
                    }`}
                  />
                  <span>{formatTime(secondsLeft)}</span>
                </div>

                <button
                  type="button"
                  onClick={() => setIsPaused((p) => !p)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {isPaused ? (
                    <>
                      <Play className="h-3.5 w-3.5 text-indigo-600" />
                      <span>Återuppta</span>
                    </>
                  ) : (
                    <>
                      <Pause className="h-3.5 w-3.5 text-slate-500" />
                      <span>Pausa</span>
                    </>
                  )}
                </button>

                {examTasks.length > 0 && (
                  <button
                    type="button"
                    onClick={handleSubmitExam}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition ${
                      confirmSubmit
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-indigo-600 hover:bg-indigo-700'
                    }`}
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>
                      {confirmSubmit
                        ? 'Bekräfta inlämning'
                        : 'Lämna in prov'}
                    </span>
                  </button>
                )}
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>
                    Inlämnat · Tid: {formatUsedDuration(usedSeconds)}
                  </span>
                </span>

                {secondsLeft > 0 && (
                  <button
                    type="button"
                    onClick={handleResumeExam}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Fortsätt skriva</span>
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={handleExitExam}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>
                {standaloneTeacherExam ? 'Avsluta prov' : 'Avsluta / Byt prov'}
              </span>
            </button>
          </div>
        </div>

        {examTasks.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-semibold text-slate-500">
                Uppgifter:
              </span>
              {examTasks.map((t, idx) => {
                const isFlagged = Boolean(flaggedIndices[idx]);
                const isCheckbox =
                  !isProofTask(t) && Boolean(parseCheckboxPrompt(t.prompt));
                const hasAnswer = isCheckbox
                  ? (examCheckboxAnswers[idx] ?? []).length > 0
                  : Boolean((examAnswers[idx] ?? '').trim());
                const autoGrade = autoGradedByIndex[idx];
                const rowScore = earnedByIndex[idx];
                const hasPoints =
                  examPhase === 'grading' &&
                  rowScore &&
                  rowScore.e + rowScore.c + rowScore.a > 0;

                return (
                  <button
                    key={`nav-${t.id}-${idx}`}
                    type="button"
                    onClick={() => scrollToTask(idx)}
                    title={
                      isFlagged
                        ? `Uppgift ${idx + 1} (Flaggad för genomgång)`
                        : hasAnswer && examPhase === 'taking'
                          ? `Uppgift ${idx + 1} (Svar ifyllt)`
                          : `Gå till uppgift ${idx + 1}`
                    }
                    className={`inline-flex h-7 min-w-[1.75rem] items-center justify-center gap-1 rounded-lg border px-2 text-xs font-bold transition ${
                      isFlagged
                        ? 'border-amber-400 bg-amber-100 text-amber-900 hover:bg-amber-200'
                        : examPhase === 'grading' &&
                            autoGrade &&
                            !autoGrade.isCorrect &&
                            !hasPoints
                          ? 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100'
                          : hasPoints
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            : hasAnswer && examPhase === 'taking'
                              ? 'border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700'
                    }`}
                  >
                    <span>{idx + 1}</span>
                    {isFlagged && (
                      <Flag className="h-2.5 w-2.5 fill-amber-500 text-amber-600" />
                    )}
                  </button>
                );
              })}
            </div>

            {examPhase === 'taking' && (
              <span className="text-[11px] text-slate-500">
                {shortAnswerStats.totalShort > 0
                  ? `${shortAnswerStats.answeredShort} av ${shortAnswerStats.totalShort} kortsvars- / kryssuppgifter ifyllda`
                  : flaggedCount > 0
                    ? `${flaggedCount} flaggad${flaggedCount > 1 ? 'e' : ''} för genomgång`
                    : 'Facit & ledtrådar visas när du lämnar in provet'}
              </span>
            )}
          </div>
        )}
      </div>

      {timeExpired && examPhase === 'grading' && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-sm font-medium text-amber-950 no-print">
          <Clock className="h-5 w-5 shrink-0 text-amber-600" />
          <span>
            Skrivtiden har gått ut! Ditt prov har lämnats in och alla facit och
            bedömningsanvisningar är nu upplåsta nedan.
          </span>
        </div>
      )}

      {examTasks.length === 0 ? (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">
              Det finns inga uppladdade uppgifter för {getPartLabel(selectedPart)} (
              {activeConfig.calculatorAllowed
                ? 'Miniräknare tillåten'
                : 'Ej miniräknare'}
              ) i {courseDef.id} ännu.
            </p>
            <p className="mt-1 text-xs text-amber-900/80">
              Gå till <strong>Lärarläge</strong> och importera uppgifter för den här
              kursen och delprovet så dyker de upp här direkt.
            </p>
          </div>
        </div>
      ) : isPaused && examPhase === 'taking' ? (
        <div className="rounded-2xl border border-indigo-200 bg-white p-10 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <Pause className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            Provet är pausat ({formatTime(secondsLeft)} kvar)
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-600">
            Uppgifterna är dolda medan timern är pausad. Klicka nedan när du är
            redo att fortsätta skriva.
          </p>
          <button
            type="button"
            onClick={() => setIsPaused(false)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Återuppta provet</span>
          </button>
        </div>
      ) : (
        <>
          <div className="space-y-5">
            {examTasks.map((task, idx) => {
              const isFlagged = Boolean(flaggedIndices[idx]);
              const isProof = isProofTask(task);
              const isCheckbox =
                !isProof && Boolean(parseCheckboxPrompt(task.prompt));
              const hasShortAnswer =
                !isProof && !isCheckbox && Boolean(task.shortAnswer?.trim());
              const autoCheckable =
                !isProof && (isCheckbox || isAutoCheckableTask(task));
              const formatHint = hasShortAnswer
                ? getAnswerFormatHint(task)
                : null;
              const currentAnswer = examAnswers[idx] ?? '';
              const autoGrade = autoGradedByIndex[idx];
              const rowScore = earnedByIndex[idx] ?? { e: 0, c: 0, a: 0 };
              const taskMax = task.points.e + task.points.c + task.points.a;
              const taskEarned =
                Math.min(rowScore.e, task.points.e) +
                Math.min(rowScore.c, task.points.c) +
                Math.min(rowScore.a, task.points.a);

              return (
                <div
                  key={`${task.id}-${idx}`}
                  ref={(el) => {
                    taskRefs.current[idx] = el;
                  }}
                  className="scroll-mt-32 space-y-2"
                >
                  <div className="flex items-center justify-between px-1 no-print">
                    <span className="text-[11px] font-medium text-slate-500">
                      {isProof
                        ? 'Bevisuppgift (lös på papper/kladdblock och rätta mot lösning & checklista vid inlämning)'
                        : isCheckbox
                          ? 'Kryssrutefråga (automatisk rättning vid inlämning)'
                          : autoCheckable
                            ? 'Kortsvarsuppgift (automatisk rättning vid inlämning)'
                            : hasShortAnswer
                              ? 'Kortsvarsuppgift (jämförs med facit vid inlämning)'
                              : 'Utförlig uppgift (självrättas mot bedömningsanvisning vid inlämning)'}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleFlagTask(idx)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                        isFlagged
                          ? 'border-amber-400 bg-amber-100 text-amber-900'
                          : 'border-slate-200 bg-white text-slate-500 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800'
                      }`}
                    >
                      <Flag
                        className={`h-3 w-3 ${
                          isFlagged ? 'fill-amber-500 text-amber-600' : ''
                        }`}
                      />
                      <span>
                        {isFlagged
                          ? 'Flaggad för genomgång'
                          : 'Flagga uppgift'}
                      </span>
                    </button>
                  </div>

                  <div className="print-task-wrapper print-clean-task">
                    <TaskCard
                      task={task}
                      index={idx}
                      hideSelfCheck={examPhase === 'taking'}
                      hideAnswers={examPhase === 'taking'}
                      forceShowAnswers={
                        examPhase === 'grading' && revealAllForGrading
                      }
                      showPrintQr={examPhase === 'grading' && includeQrOnPrint}
                      selectedCheckboxValues={examCheckboxAnswers[idx] ?? []}
                      onCheckboxChange={(values) =>
                        setExamCheckboxAnswers((prev) => ({
                          ...prev,
                          [idx]: values,
                        }))
                      }
                      disableCheckboxInput={examPhase !== 'taking'}
                      onSolved={
                        examPhase === 'grading' && isProof
                          ? () => {
                              setEarnedByIndex((prev) => ({
                                ...prev,
                                [idx]: {
                                  e: task.points.e,
                                  c: task.points.c,
                                  a: task.points.a,
                                },
                              }));
                            }
                          : undefined
                      }
                      onWrongAttempt={
                        examPhase === 'grading' && isProof
                          ? () => {
                              setTaskProgress(task.id, 'review');
                            }
                          : undefined
                      }
                    />
                  </div>

                  {examPhase === 'taking' && hasShortAnswer && (
                    <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-3.5 no-print">
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          htmlFor={`exam-answer-${idx}`}
                          className="text-xs font-bold text-indigo-950"
                        >
                          Ditt provsvar:
                        </label>
                        <input
                          ref={(el) => {
                            answerInputRefs.current[idx] = el;
                          }}
                          id={`exam-answer-${idx}`}
                          type="text"
                          value={currentAnswer}
                          onChange={(e) =>
                            setExamAnswers((prev) => ({
                              ...prev,
                              [idx]: e.target.value,
                            }))
                          }
                          placeholder={
                            formatHint?.type === 'EXACT'
                              ? 'Skriv exakt svar (t.ex. √(2), π/3 eller 3/4)...'
                              : formatHint?.type === 'ROUNDED'
                                ? 'Skriv avrundat värde (t.ex. 3,14)...'
                                : 'Skriv ditt svar (sparas tills du lämnar in)...'
                          }
                          className="min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                        />
                        {currentAnswer && (
                          <button
                            type="button"
                            onClick={() =>
                              setExamAnswers((prev) => ({
                                ...prev,
                                [idx]: '',
                              }))
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Rensa</span>
                          </button>
                        )}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="mr-1 text-[11px] font-medium text-slate-500">
                            Infoga:
                          </span>
                          {QUICK_EXAM_SYMBOLS.map((sym) => (
                            <button
                              key={sym.label}
                              type="button"
                              title={sym.title}
                              onClick={() =>
                                handleInsertExamSymbol(idx, sym.insert, {
                                  cursorOffset: sym.cursorOffset,
                                  replaceAll: sym.replaceAll,
                                })
                              }
                              className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800"
                            >
                              {sym.label}
                            </button>
                          ))}
                        </div>

                        {formatHint && (
                          <span
                            title={formatHint.detail}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              formatHint.type === 'EXACT'
                                ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                                : formatHint.type === 'ROUNDED'
                                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                                  : 'border-sky-200 bg-sky-50 text-sky-800'
                            }`}
                          >
                            <span>{formatHint.label}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {examPhase === 'grading' && autoGrade && (
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium no-print ${
                        autoGrade.isCorrect
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                          : 'border-rose-200 bg-rose-50 text-rose-900'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        {autoGrade.isCorrect ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        ) : (
                          <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                        )}
                        <span className="font-bold">
                          {autoGrade.isCorrect
                            ? 'Automatiskt rättad: Rätt svar!'
                            : autoGrade.wasAttempted
                              ? 'Automatiskt rättad: Inte riktigt.'
                              : 'Inget provsvar angivet.'}
                        </span>
                        {autoGrade.wasAttempted && (
                          <span className="rounded bg-white/80 px-2 py-0.5 font-mono text-slate-800">
                            Ditt svar: {autoGrade.userAnswer}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] opacity-80">
                        Poängen är förifylld nedan
                      </span>
                    </div>
                  )}

                  {examPhase === 'grading' &&
                    !autoGrade &&
                    hasShortAnswer &&
                    currentAnswer.trim() && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-800 no-print">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold">Ditt angivna provsvar:</span>
                          <span className="rounded bg-white px-2 py-0.5 font-mono text-slate-900 ring-1 ring-slate-200">
                            {currentAnswer.trim()}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500">
                          Jämför med facit och markera dina poäng nedan
                        </span>
                      </div>
                    )}

                  {examPhase === 'grading' && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200/80 bg-indigo-50/40 px-4 py-2.5 no-print">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-bold text-indigo-950">
                          Poäng Uppgift {idx + 1}:
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
                            taskEarned > 0
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-white text-slate-600 ring-1 ring-slate-200'
                          }`}
                        >
                          {taskEarned} / {taskMax} p
                        </span>
                      </div>

                      {renderTaskPointButtons(task, idx)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {examPhase === 'taking' ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-5 no-print">
              <div>
                <h3 className="text-sm font-bold text-indigo-950">
                  Klar med{' '}
                  {activeCustomExam
                    ? activeCustomExam.title
                    : getPartLabel(selectedPart)}
                  ?
                </h3>
                <p className="mt-0.5 text-xs text-indigo-900/80">
                  {flaggedCount > 0
                    ? `Du har ${flaggedCount} flaggad${flaggedCount > 1 ? 'e' : ''} uppgift${flaggedCount > 1 ? 'er' : ''} markerad${flaggedCount > 1 ? 'e' : ''} för genomgång.`
                    : 'När du lämnar in provet rättas dina kortsvarsuppgifter automatiskt och alla facit låses upp.'}
                </p>
              </div>

              <button
                type="button"
                onClick={handleSubmitExam}
                className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-xs transition ${
                  confirmSubmit
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                <Send className="h-3.5 w-3.5" />
                <span>
                  {confirmSubmit
                    ? 'Klicka igen för att bekräfta inlämning'
                    : 'Lämna in prov & rätta'}
                </span>
              </button>
            </div>
          ) : (
            <>
              {/* Utskriftsvänlig resultatrapport (A4 / Spara som PDF) */}
              <div className="print-only mb-6 rounded-xl border-2 border-slate-800 p-5 text-slate-900">
                <div className="flex items-start justify-between gap-4 border-b border-slate-400 pb-3">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      PROVRESULTAT & SJÄLVRÄTTNING · {activeCourse.toUpperCase()}
                    </div>
                    <h2 className="mt-0.5 text-xl font-extrabold text-slate-950">
                      {activeCustomExam
                        ? activeCustomExam.title
                        : `${getPartLabel(selectedPart)} (${courseDef.shortTitle})`}
                    </h2>
                    <p className="mt-1 text-xs text-slate-700">
                      {activeCustomExam?.code
                        ? `Provkod: ${activeCustomExam.code} · `
                        : ''}
                      Skrivtid:{' '}
                      <strong>{formatUsedDuration(usedSeconds)}</strong> ·{' '}
                      {examTasks.length} uppgifter
                    </p>
                  </div>

                  <div className="shrink-0 rounded-lg border border-slate-800 px-3.5 py-2 text-right">
                    <div className="text-[10px] font-bold uppercase text-slate-600">
                      Preliminärt resultat
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-extrabold">
                      {totalEarned} / {totalMax} p ({totalPercent}%)
                    </div>
                    <div className="font-mono text-xs font-bold">
                      Betyg: {gradeEvaluation.achieved}
                    </div>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-4 text-xs">
                  <div>
                    <span className="font-bold">Namn:</span>{' '}
                    <span className="inline-block w-36 border-b border-slate-700" />
                  </div>
                  <div>
                    <span className="font-bold">Klass:</span>{' '}
                    <span className="inline-block w-24 border-b border-slate-700" />
                  </div>
                  <div>
                    <span className="font-bold">Datum:</span>{' '}
                    <span className="inline-block w-28 border-b border-slate-700" />
                  </div>
                </div>

                <table className="mt-4 w-full border-collapse border border-slate-400 text-left text-xs">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-400 px-2 py-1">Uppg.</th>
                      <th className="border border-slate-400 px-2 py-1">
                        Område
                      </th>
                      <th className="border border-slate-400 px-2 py-1">
                        Angivet svar
                      </th>
                      <th className="border border-slate-400 px-2 py-1 text-right">
                        Poäng (E / C / A)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {examTasks.map((task, idx) => {
                      const row = earnedByIndex[idx] ?? { e: 0, c: 0, a: 0 };
                      const tEarned = row.e + row.c + row.a;
                      const tMax = task.points.e + task.points.c + task.points.a;
                      const isCheckbox =
                        !isProofTask(task) &&
                        Boolean(parseCheckboxPrompt(task.prompt));
                      const ans = isCheckbox
                        ? (examCheckboxAnswers[idx] ?? []).join(', ')
                        : (examAnswers[idx] ?? '').trim();

                      return (
                        <tr key={`print-res-${task.id}-${idx}`}>
                          <td className="border border-slate-400 px-2 py-1 font-semibold">
                            Uppgift {idx + 1} ({formatTaskShortId(task)})
                          </td>
                          <td className="border border-slate-400 px-2 py-1">
                            {task.topic}
                          </td>
                          <td className="border border-slate-400 px-2 py-1 font-mono">
                            {ans || '–'}
                          </td>
                          <td className="border border-slate-400 px-2 py-1 text-right font-mono">
                            {tEarned} / {tMax} p ({row.e}/{row.c}/{row.a})
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="bg-slate-100 font-bold">
                      <td colSpan={3} className="border border-slate-400 px-2 py-1">
                        Summa ({earnedPoints.e} E · {earnedPoints.c} C ·{' '}
                        {earnedPoints.a} A)
                      </td>
                      <td className="border border-slate-400 px-2 py-1 text-right font-mono">
                        {totalEarned} / {totalMax} p
                      </td>
                    </tr>
                  </tbody>
                </table>

                <p className="mt-2.5 text-[11px] text-slate-600">
                  Observera: Betygsindikationen bygger på digital självrättning
                  och fungerar som riktvärde. Slutgiltigt betyg på öppna
                  resonemang sätts av lärare.
                </p>
              </div>

              <div className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm no-print">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-base font-bold text-slate-900">
                      <Award className="h-5 w-5 text-indigo-600" />
                      <span>Provresultat & självrättning</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                        <Check className="h-3 w-3" />
                        <span>Sparat i statistik</span>
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {autoCheckStats.totalAuto > 0
                        ? `${autoCheckStats.correctAuto} av ${autoCheckStats.totalAuto} kortsvars- / kryssuppgifter rättades automatiskt. Komplettera med dina E-, C- och A-poäng direkt under varje uppgift eller i översikten nedan.`
                        : 'Bocka i vilka E-, C- och A-poäng du klarade direkt under respektive uppgift eller i översikten nedan.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer select-none items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
                      <input
                        type="checkbox"
                        checked={includeQrOnPrint}
                        onChange={(e) => setIncludeQrOnPrint(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <QrCode className="h-3.5 w-3.5 text-indigo-600" />
                      <span>QR-kod till lösning</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <Printer className="h-3.5 w-3.5 text-indigo-600" />
                      <span>Skriv ut / Spara resultat</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRevealAllForGrading(!revealAllForGrading)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                        revealAllForGrading
                          ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {revealAllForGrading ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          <span>Dölj alla facit</span>
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          <span>Visa alla facit & bedömningsanvisningar</span>
                        </>
                      )}
                    </button>

                    {totalEarned > 0 && (
                      <button
                        type="button"
                        onClick={() => setEarnedByIndex({})}
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                      >
                        Nollställ rättning
                      </button>
                    )}
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {examTasks.map((task, idx) => {
                    const autoGrade = autoGradedByIndex[idx];

                    return (
                      <div
                        key={`grade-${task.id}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div className="flex min-w-[200px] flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            Uppgift {idx + 1}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">
                            {formatTaskShortId(task)}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600">
                            {task.topic}
                          </span>
                          {autoGrade && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                autoGrade.isCorrect
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              <Sparkles className="h-2.5 w-2.5" />
                              <span>
                                {autoGrade.isCorrect
                                  ? 'Auto-rättad'
                                  : 'Auto: fel'}
                              </span>
                            </span>
                          )}
                        </div>

                        {renderTaskPointButtons(task, idx)}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-5 space-y-4 rounded-xl border border-indigo-100 bg-indigo-50/70 p-4">
                  <div className="grid gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-emerald-200 bg-white p-3">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                        E-poäng
                      </div>
                      <div className="mt-0.5 text-lg font-extrabold text-slate-900">
                        {earnedPoints.e}{' '}
                        <span className="text-xs font-medium text-slate-400">
                          / {maxPoints.e}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-amber-200 bg-white p-3">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-amber-700">
                        C-poäng
                      </div>
                      <div className="mt-0.5 text-lg font-extrabold text-slate-900">
                        {earnedPoints.c}{' '}
                        <span className="text-xs font-medium text-slate-400">
                          / {maxPoints.c}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-rose-200 bg-white p-3">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-rose-700">
                        A-poäng
                      </div>
                      <div className="mt-0.5 text-lg font-extrabold text-slate-900">
                        {earnedPoints.a}{' '}
                        <span className="text-xs font-medium text-slate-400">
                          / {maxPoints.a}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-indigo-300 bg-indigo-600 p-3 text-white">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-indigo-100">
                        Totalt resultat
                      </div>
                      <div className="mt-0.5 text-lg font-extrabold">
                        {totalEarned} / {totalMax} p{' '}
                        <span className="text-xs font-semibold text-indigo-200">
                          ({totalPercent}%)
                        </span>
                      </div>
                    </div>
                  </div>

                  {totalMax > 0 && (
                    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                      <div
                        className="bg-emerald-500 transition-all duration-300"
                        style={{
                          width: `${(earnedPoints.e / totalMax) * 100}%`,
                        }}
                        title={`E-poäng: ${earnedPoints.e}`}
                      />
                      <div
                        className="bg-amber-400 transition-all duration-300"
                        style={{
                          width: `${(earnedPoints.c / totalMax) * 100}%`,
                        }}
                        title={`C-poäng: ${earnedPoints.c}`}
                      />
                      <div
                        className="bg-rose-500 transition-all duration-300"
                        style={{
                          width: `${(earnedPoints.a / totalMax) * 100}%`,
                        }}
                        title={`A-poäng: ${earnedPoints.a}`}
                      />
                    </div>
                  )}
                  {/* Skicka in resultat till läraren (visas endast för provkodsprov) */}
                  {activeCustomExam?.code && (
                    <div className="rounded-xl border-2 border-indigo-300 bg-white p-4 shadow-2xs">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-indigo-950">
                          <Send className="h-4 w-4 text-indigo-600" />
                          <span>
                            Skicka in ditt resultat till läraren (kod:{' '}
                            {activeCustomExam.code})
                          </span>
                        </div>
                        {resultSubmitted && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Inskickat!</span>
                          </span>
                        )}
                      </div>

                      {resultSubmitted ? (
                        <p className="text-xs font-medium text-emerald-800">
                          Tack {studentNameInput.trim()}! Ditt resultat (
                          {totalEarned}/{totalMax} p, betyg{' '}
                          {gradeEvaluation.achieved}) har skickats till din
                          lärare.
                        </p>
                      ) : (
                        <form
                          onSubmit={handleSendResultToTeacher}
                          className="space-y-2.5"
                        >
                          <p className="text-[11px] text-slate-600">
                            När du är klar med din självrättning kan du skicka
                            in dina poäng ({earnedPoints.e} E ·{' '}
                            {earnedPoints.c} C · {earnedPoints.a} A ={' '}
                            {totalEarned}/{totalMax} p) till lärarens
                            resultatlista.
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={studentNameInput}
                              onChange={(e) =>
                                setStudentNameInput(e.target.value)
                              }
                              placeholder="För- och efternamn"
                              required
                              className="min-w-[180px] flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                            />
                            <input
                              type="text"
                              value={studentClassInput}
                              onChange={(e) =>
                                setStudentClassInput(e.target.value)
                              }
                              placeholder="Klass (valfritt, t.ex. NA24A)"
                              className="w-44 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                            />
                            <button
                              type="submit"
                              disabled={
                                submittingResult || !studentNameInput.trim()
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
                            >
                              <Send className="h-3.5 w-3.5" />
                              <span>
                                {submittingResult
                                  ? 'Skickar...'
                                  : 'Skicka resultat'}
                              </span>
                            </button>
                          </div>
                          {submitResultError && (
                            <p className="text-xs font-medium text-rose-700">
                              {submitResultError}
                            </p>
                          )}
                        </form>
                      )}
                    </div>
                  )}
                  {/* Handlingsplan per ämnesområde */}
                  {onPracticeTopic &&
                    (() => {
                      const topicStats = new Map<
                        string,
                        { earned: number; max: number }
                      >();

                      examTasks.forEach((t, idx) => {
                        const row = earnedByIndex[idx] ?? { e: 0, c: 0, a: 0 };
                        const tEarned =
                          Math.min(row.e, t.points.e) +
                          Math.min(row.c, t.points.c) +
                          Math.min(row.a, t.points.a);
                        const tMax = t.points.e + t.points.c + t.points.a;
                        if (tMax === 0) return;

                        const prev = topicStats.get(t.topic) ?? {
                          earned: 0,
                          max: 0,
                        };
                        topicStats.set(t.topic, {
                          earned: prev.earned + tEarned,
                          max: prev.max + tMax,
                        });
                      });

                      const weakest = Array.from(topicStats.entries())
                        .filter(([, s]) => s.earned < s.max)
                        .sort(
                          (a, b) =>
                            a[1].earned / a[1].max - b[1].earned / b[1].max
                        )
                        .slice(0, 3);

                      if (weakest.length === 0) return null;

                      return (
                        <div className="rounded-xl border border-indigo-200 bg-white p-4 shadow-2xs">
                          <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-indigo-800">
                            <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                            <span>Din handlingsplan</span>
                          </div>
                          <div className="space-y-2">
                            {weakest.map(([topicName, s]) => {
                              const pct = Math.round((s.earned / s.max) * 100);
                              return (
                                <div
                                  key={`exam-plan-${topicName}`}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-100 bg-indigo-50/40 px-3 py-2 text-xs"
                                >
                                  <span className="text-slate-800">
                                    Du fick{' '}
                                    <strong>
                                      {s.earned}/{s.max} p
                                    </strong>{' '}
                                    ({pct} %) på <strong>{topicName}</strong> –
                                    börja med 5 uppgifter här.
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onPracticeTopic(topicName)}
                                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 font-semibold text-white transition hover:bg-indigo-700"
                                  >
                                    <span>Öva {topicName}</span>
                                    <ArrowLeft className="h-3 w-3 rotate-180" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                  {/* Betygsmatris (E–A) & preliminärt provbetyg */}
                  {totalMax > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-lg font-black shadow-2xs ${getGradeBadgeClasses(
                              gradeEvaluation.achieved
                            )}`}
                          >
                            {gradeEvaluation.achieved}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-900">
                              <span>
                                Preliminärt provbetyg:{' '}
                                {gradeEvaluation.achieved === 'F'
                                  ? 'F (ej uppnått E-krav ännu)'
                                  : `Betyg ${gradeEvaluation.achieved}`}
                              </span>
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                                Ditt utfall: {totalEarned} p totalt · {caEarned}{' '}
                                C/A · {aEarned} A
                              </span>
                            </div>
                            {gradeEvaluation.nextTargetHint && (
                              <p className="mt-0.5 text-xs text-slate-600">
                                {gradeEvaluation.nextTargetHint}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="overflow-x-auto rounded-lg border border-slate-200">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                              <th className="py-2 pr-3 pl-3 font-semibold">
                                Betyg
                              </th>
                              <th className="px-3 py-2 font-semibold">
                                Minst totalpoäng (av {totalMax} p)
                              </th>
                              <th className="px-3 py-2 font-semibold">
                                Varav minst C/A-poäng (av {caMax} p)
                              </th>
                              <th className="px-3 py-2 font-semibold">
                                Varav minst A-poäng (av {aMax} p)
                              </th>
                              <th className="py-2 pr-3 pl-3 text-right font-semibold">
                                Status
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {gradeMatrix.map((row) => {
                              const isRowMet =
                                gradeEvaluation.achievedGrades.has(row.grade);
                              const isCurrentGrade =
                                gradeEvaluation.achieved === row.grade;
                              const totalMet = totalEarned >= row.totalMin;
                              const caMet = caEarned >= row.caMin;
                              const aMet = aEarned >= row.aMin;

                              return (
                                <tr
                                  key={row.grade}
                                  className={
                                    isCurrentGrade
                                      ? 'bg-emerald-50/70 font-semibold'
                                      : isRowMet
                                        ? 'bg-slate-50/50'
                                        : undefined
                                  }
                                >
                                  <td className="py-2 pr-3 pl-3">
                                    <span
                                      className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-extrabold ${getSmallGradePillClasses(
                                        row.grade
                                      )}`}
                                    >
                                      {row.grade}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2">
                                    <span
                                      className={`inline-flex items-center gap-1 font-mono ${
                                        totalMet
                                          ? 'font-bold text-emerald-700'
                                          : 'text-slate-700'
                                      }`}
                                    >
                                      <span>{row.totalMin} p</span>
                                      {totalMet && (
                                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                                      )}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2">
                                    {row.grade === 'E' || caMax === 0 ? (
                                      <span className="text-slate-400">–</span>
                                    ) : (
                                      <span
                                        className={`inline-flex items-center gap-1 font-mono ${
                                          caMet
                                            ? 'font-bold text-emerald-700'
                                            : 'text-slate-700'
                                        }`}
                                      >
                                        <span>{row.caMin} p</span>
                                        {caMet && (
                                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                                        )}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2">
                                    {(row.grade !== 'B' &&
                                      row.grade !== 'A') ||
                                    aMax === 0 ? (
                                      <span className="text-slate-400">–</span>
                                    ) : (
                                      <span
                                        className={`inline-flex items-center gap-1 font-mono ${
                                          aMet
                                            ? 'font-bold text-emerald-700'
                                            : 'text-slate-700'
                                        }`}
                                      >
                                        <span>{row.aMin} p</span>
                                        {aMet && (
                                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                                        )}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 pr-3 pl-3 text-right">
                                    {isCurrentGrade ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                                        <CheckCircle2 className="h-3 w-3" />
                                        <span>Uppnått betyg</span>
                                      </span>
                                    ) : isRowMet ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                                        Uppnått
                                      </span>
                                    ) : (
                                      <span className="text-[11px] text-slate-400">
                                        Ej uppnått
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      <p className="mt-2 text-[11px] text-slate-500">
                        Poänggränserna är riktvärden beräknade enligt
                        Skolverkets nationella prov-modeller (ca 30 % E, 45 % D,
                        60 % C, 75 % B, 85 % A samt krav på C- och A-poäng).
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-indigo-200/70 pt-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {missedTasks.length > 0 && (
                        <button
                          type="button"
                          onClick={handleAddMissedToReviewQueue}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-amber-600"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>
                            Lägg missade i repetitionskön ({missedTasks.length}{' '}
                            st)
                          </span>
                        </button>
                      )}

                      {fullScoreTasks.length > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkFullScoreAsDone}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          <span>
                            Markera fullpoängare som klara (
                            {fullScoreTasks.length} st)
                          </span>
                        </button>
                      )}
                    </div>

                    {reviewQueueNotice && (
                      <span className="text-xs font-semibold text-indigo-900">
                        {reviewQueueNotice}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}