import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Cloud,
  CloudOff,
  Dumbbell,
  GraduationCap,
  HelpCircle,
  Home,
  Lock,
  User,
} from 'lucide-react';
import {
  COURSE_CATALOG,
  DEFAULT_COURSE,
  taskMatchesCourse,
  type CourseName,
  type MathTask,
} from './types';
import {
  fetchPublicCourseCounts,
  fetchPublicTotalCount,
  getCachedCourseCounts,
  getCachedPublicTotalCount,
  getCachedTasks,
  getStoredTeacherPin,
  syncCourseTasksFromCloud,
  syncTasksFromCloud,
} from './lib/storage';
import {
  recordSiteVisit,
  TermCodeInvalidError,
  verifyTermCode,
} from './lib/supabase';
import {
  getAllTaskProgress,
  linkExistingStudyCode,
  PROGRESS_UPDATED_EVENT,
  syncNowWithStudyCode,
  type TaskProgressStatus,
} from './lib/studentProgress';
import TrainingView, {
  parseTrainingUrlParams,
  type TopicPracticeRequest,
  type TrainingFilterPreset,
} from './components/TrainingView';
import type { CustomExamLaunchPayload } from './components/ExamView';
import type { SharedTaskSet } from './components/TaskSetView';
import TaskCard, { formatTaskShortId } from './components/TaskCard';

const HomeView = lazy(() => import('./components/HomeView'));
const TaskSetView = lazy(() => import('./components/TaskSetView'));
const DiagnosView = lazy(() => import('./components/DiagnosView'));
const ExamView = lazy(() => import('./components/ExamView'));
const StudentDashboardView = lazy(
  () => import('./components/StudentDashboardView')
);
const BankView = lazy(() => import('./components/BankView'));
const FormulaModal = lazy(() => import('./components/FormulaModal'));
const GuideModal = lazy(() => import('./components/GuideModal'));

type Tab = 'home' | 'training' | 'diagnos' | 'exam' | 'progress' | 'bank';

const COURSE_STORAGE_KEY = 'np_ma_selected_course_v1';
const TERM_ACCESS_STORAGE_KEY = 'np_ma_term_access_v1';
const TERM_ACCESS_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 dagar

function getSavedTermAccessCode(): string | null {
  try {
    const raw = localStorage.getItem(TERM_ACCESS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      code?: string;
      verifiedAt?: number;
    };
    const isFresh =
      typeof parsed.verifiedAt === 'number' &&
      Date.now() - parsed.verifiedAt < TERM_ACCESS_TTL_MS;
    if (!isFresh || typeof parsed.code !== 'string' || !parsed.code.trim()) {
      return null;
    }
    return parsed.code.trim();
  } catch {
    return null;
  }
}

function saveTermAccess(code: string): void {
  try {
    localStorage.setItem(
      TERM_ACCESS_STORAGE_KEY,
      JSON.stringify({
        code: code.trim(),
        verifiedAt: Date.now(),
      })
    );
  } catch {
    // Ignorera lagringsfel
  }
}

function clearTermAccess(): void {
  try {
    localStorage.removeItem(TERM_ACCESS_STORAGE_KEY);
  } catch {
    // Ignorera lagringsfel
  }
}

const STUDY_CODE_PARAM_KEYS = [
  'study',
  'code',
  'kod',
  'studiekod',
  'studyCode',
  'studycode',
] as const;

function extractStudyCodeFromUrl(): string | null {
  try {
    const searchParams = new URLSearchParams(window.location.search);
    for (const key of STUDY_CODE_PARAM_KEYS) {
      const val = searchParams.get(key);
      if (val && val.trim()) return val.trim();
    }

    const rawHash = window.location.hash.replace(/^#/, '');
    if (rawHash) {
      const hashParams = new URLSearchParams(rawHash);
      for (const key of STUDY_CODE_PARAM_KEYS) {
        const val = hashParams.get(key);
        if (val && val.trim()) return val.trim();
      }
    }
  } catch {
    // Ignorera URL-tolkningsfel
  }
  return null;
}

function cleanStudyCodeFromUrl(): void {
  try {
    const currentParams = new URLSearchParams(window.location.search);
    for (const key of STUDY_CODE_PARAM_KEYS) {
      currentParams.delete(key);
    }
    const cleanSearch = currentParams.toString();

    let cleanHash = window.location.hash;
    if (cleanHash) {
      const hashParams = new URLSearchParams(cleanHash.replace(/^#/, ''));
      for (const key of STUDY_CODE_PARAM_KEYS) {
        hashParams.delete(key);
      }
      const nextHashStr = hashParams.toString();
      cleanHash = nextHashStr ? `#${nextHashStr}` : '';
    }

    window.history.replaceState(
      {},
      '',
      `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${cleanHash}`
    );
  } catch {
    // Ignorera historikfel
  }
}

function getInitialCourse(): CourseName {
  try {
    const saved = localStorage.getItem(COURSE_STORAGE_KEY);
    if (saved && COURSE_CATALOG.some((c) => c.id === saved)) {
      return saved as CourseName;
    }
  } catch {
    // Ignorera lagringsfel
  }
  return DEFAULT_COURSE;
}

function getInitialTaskSet(): SharedTaskSet | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const rawSet = params.get('set');
    if (!rawSet) return null;
    const shortIds = rawSet
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (shortIds.length === 0) return null;
    return {
      shortIds,
      title: params.get('title') || '',
      lockAnswers: params.get('lock') === '1',
      fromTeacherPreview: false,
    };
  } catch {
    return null;
  }
}

function getInitialExamCode(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const rawExam = params.get('exam');
    if (!rawExam) return null;
    const clean = rawExam.trim().toUpperCase();
    return clean || null;
  } catch {
    return null;
  }
}

function mergeCourseTasks(
  prev: MathTask[],
  incoming: MathTask[],
  course: CourseName
): MathTask[] {
  const incomingIds = new Set(incoming.map((t) => t.id));
  const others = prev.filter(
    (t) =>
      !incomingIds.has(t.id) &&
      !taskMatchesCourse(
        {
          course: t.course || DEFAULT_COURSE,
          extraCourses: t.extraCourses,
        },
        course
      )
  );
  return [...others, ...incoming];
}

export default function App() {
  const initialTrainingPreset = useMemo(
    () => parseTrainingUrlParams(window.location.search),
    []
  );
  const initialUrlExamCode = useMemo(() => getInitialExamCode(), []);
  const initialUrlStudyCode = useMemo(() => extractStudyCodeFromUrl(), []);

  const [activeTab, setActiveTab] = useState<Tab>(() =>
    initialTrainingPreset
      ? 'training'
      : initialUrlStudyCode
        ? 'progress'
        : 'home'
  );
  const [selectedCourse, setSelectedCourse] = useState<CourseName>(() =>
    initialTrainingPreset ? initialTrainingPreset.course : getInitialCourse()
  );
  const [trainingPreset, setTrainingPreset] =
    useState<TrainingFilterPreset | null>(initialTrainingPreset);
  const [practiceRequest, setPracticeRequest] =
    useState<TopicPracticeRequest | null>(null);
  const [dedicatedExamCode, setDedicatedExamCode] = useState<string | null>(
    initialUrlExamCode
  );
  const [initialExamCode, setInitialExamCode] = useState<string | null>(
    initialUrlExamCode
  );
  const [preloadedCustomExam, setPreloadedCustomExam] =
    useState<CustomExamLaunchPayload | null>(null);
  const [formulaOpen, setFormulaOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [sharedTasks, setSharedTasks] = useState<MathTask[]>(() =>
    getCachedTasks()
  );
  const [courseCounts, setCourseCounts] = useState<Record<string, number>>(
    () => getCachedCourseCounts()
  );
  const [publicTotalCount, setPublicTotalCount] = useState<number | null>(() =>
    getCachedPublicTotalCount()
  );
  const [hasFullBank, setHasFullBank] = useState<boolean>(false);
  const [progressMap, setProgressMap] = useState<
    Record<string, TaskProgressStatus>
  >(() => getAllTaskProgress());
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [activeSet, setActiveSet] = useState<SharedTaskSet | null>(
    getInitialTaskSet
  );
  const [qrParams, setQrParams] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      solId: params.get('sol')?.trim().replace(/^#/, '').toUpperCase() || null,
      solData: params.get('solData') || null,
    };
  });
  const [hasTermAccess, setHasTermAccess] = useState<boolean>(false);
  const [checkingSavedTermCode, setCheckingSavedTermCode] = useState<boolean>(
    () => Boolean(getSavedTermAccessCode())
  );
  const [savedCodeNetworkError, setSavedCodeNetworkError] = useState(false);
  const [termCheckAttempt, setTermCheckAttempt] = useState(0);
  const [termCodeInput, setTermCodeInput] = useState('');
  const [termCodeError, setTermCodeError] = useState('');
  const [verifyingTermCode, setVerifyingTermCode] = useState(false);

  const isLockedStudentMode = Boolean(activeSet || dedicatedExamCode);
  const bypassTermGate = Boolean(
    dedicatedExamCode ||
      new URLSearchParams(window.location.search).get('solData')
  );
  const isAppUnlocked = hasTermAccess || bypassTermGate;
  const needsFullBank = Boolean(
    getStoredTeacherPin() || activeSet || dedicatedExamCode || qrParams.solId
  );

  // Kontrollera alltid att en sparad terminskod fortfarande gäller i Supabase
  useEffect(() => {
    if (bypassTermGate) {
      setCheckingSavedTermCode(false);
      return;
    }

    const savedCode = getSavedTermAccessCode();
    if (!savedCode) {
      setCheckingSavedTermCode(false);
      return;
    }

    let cancelled = false;
    setCheckingSavedTermCode(true);
    setSavedCodeNetworkError(false);

    verifyTermCode(savedCode)
      .then(() => {
        if (!cancelled) {
          setHasTermAccess(true);
          setTermCodeError('');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          if (err instanceof TermCodeInvalidError) {
            clearTermAccess();
            setHasTermAccess(false);
            setTermCodeError(
              'Den sparade terminskoden gäller inte längre. Ange den nya koden från din lärare.'
            );
          } else {
            setHasTermAccess(false);
            setSavedCodeNetworkError(true);
            setTermCodeError(
              err instanceof Error
                ? `${err.message} Din sparade kod finns kvar – försök igen när nätet är tillbaka.`
                : 'Tillfälligt anslutningsfel. Din sparade kod finns kvar – försök igen om en stund.'
            );
          }
        }
      })
      .finally(() => {
        if (!cancelled) {
          setCheckingSavedTermCode(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [bypassTermGate, termCheckAttempt]);

  useEffect(() => {
    const syncProgress = () => setProgressMap(getAllTaskProgress());
    window.addEventListener(PROGRESS_UPDATED_EVENT, syncProgress);
    return () =>
      window.removeEventListener(PROGRESS_UPDATED_EVENT, syncProgress);
  }, []);

  // Synka elevens studiekod automatiskt vid start, QR-/URL-länk och när fliken/mobilen blir aktiv
  useEffect(() => {
    if (!isAppUnlocked) return;

    if (initialUrlStudyCode) {
      linkExistingStudyCode(initialUrlStudyCode)
        .then(() => {
          setProgressMap(getAllTaskProgress());
          return syncNowWithStudyCode();
        })
        .catch(() => {
          // Ignorera ogiltig kod i URL
        })
        .finally(() => {
          cleanStudyCodeFromUrl();
          setProgressMap(getAllTaskProgress());
        });
    } else {
      syncNowWithStudyCode()
        .then(() => setProgressMap(getAllTaskProgress()))
        .catch(() => {});
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncNowWithStudyCode()
          .then(() => setProgressMap(getAllTaskProgress()))
          .catch(() => {});
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () =>
      document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [initialUrlStudyCode, isAppUnlocked]);

  const handleSelectCourse = (course: CourseName, targetTab?: Tab) => {
    setSelectedCourse(course);
    setPracticeRequest(null);
    setTrainingPreset(null);
    try {
      localStorage.setItem(COURSE_STORAGE_KEY, course);
    } catch {
      // Ignorera lagringsfel
    }
    if (targetTab) {
      setActiveTab(targetTab);
    } else if (activeTab === 'home') {
      setActiveTab('training');
    }
  };

  const handleSync = async (forceRefresh = false) => {
    setSyncing(true);
    try {
      const shouldLoadFullBank = Boolean(
        getStoredTeacherPin() ||
          activeSet ||
          dedicatedExamCode ||
          qrParams.solId
      );

      if (shouldLoadFullBank) {
        const res = await syncTasksFromCloud(undefined, forceRefresh);
        setSharedTasks(res.tasks);
        setHasFullBank(res.online || res.tasks.length > 0);
        setIsOnline(res.online);
        return;
      }

      setHasFullBank(false);
      const [counts, uniqueTotal] = await Promise.all([
        fetchPublicCourseCounts(forceRefresh),
        fetchPublicTotalCount(forceRefresh),
      ]);
      if (Object.keys(counts).length > 0) {
        setCourseCounts((prev) => ({ ...prev, ...counts }));
      }
      if (typeof uniqueTotal === 'number') {
        setPublicTotalCount(uniqueTotal);
      }

      if (forceRefresh || (activeTab !== 'home' && activeTab !== 'bank')) {
        const res = await syncCourseTasksFromCloud(
          selectedCourse,
          forceRefresh
        );
        setSharedTasks((prev) => {
          if (forceRefresh) {
            return res.tasks;
          }
          return mergeCourseTasks(prev, res.tasks, selectedCourse);
        });
        setIsOnline(res.online);
        if (res.online) {
          setCourseCounts((prev) =>
            prev[selectedCourse] === res.tasks.length
              ? prev
              : { ...prev, [selectedCourse]: res.tasks.length }
          );
        }
      }
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    if (!isAppUnlocked) return;

    if (needsFullBank) {
      handleSync(false);
    } else {
      fetchPublicCourseCounts(false).then((counts) => {
        if (Object.keys(counts).length > 0) {
          setCourseCounts((prev) => ({ ...prev, ...counts }));
        }
      });
      fetchPublicTotalCount(false).then((uniqueTotal) => {
        if (typeof uniqueTotal === 'number') {
          setPublicTotalCount(uniqueTotal);
        }
      });
    }

    if (initialTrainingPreset) {
      try {
        localStorage.setItem(COURSE_STORAGE_KEY, initialTrainingPreset.course);
        window.history.replaceState({}, '', window.location.pathname);
      } catch {
        // Ignorera lagrings-/historikfel
      }
    } else if (initialUrlExamCode) {
      try {
        window.history.replaceState({}, '', window.location.pathname);
      } catch {
        // Ignorera historikfel
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAppUnlocked]);

  useEffect(() => {
    if (!isAppUnlocked || needsFullBank || hasFullBank) return;
    if (activeTab === 'home' || activeTab === 'bank') return;

    let cancelled = false;
    const courseToLoad = selectedCourse;
    setSyncing(true);
    syncCourseTasksFromCloud(courseToLoad)
      .then((res) => {
        if (cancelled) return;
        setSharedTasks((prev) =>
          mergeCourseTasks(prev, res.tasks, courseToLoad)
        );
        setIsOnline(res.online);
        if (res.online) {
          setCourseCounts((prev) =>
            prev[courseToLoad] === res.tasks.length
              ? prev
              : { ...prev, [courseToLoad]: res.tasks.length }
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setSyncing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isAppUnlocked, needsFullBank, hasFullBank, activeTab, selectedCourse]);

  useEffect(() => {
    if (isAppUnlocked && activeTab !== 'home' && !isLockedStudentMode) {
      recordSiteVisit(selectedCourse);
    }
  }, [isAppUnlocked, activeTab, selectedCourse, isLockedStudentMode]);

  const handleUnlockWithTermCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!termCodeInput.trim() || verifyingTermCode) return;

    setVerifyingTermCode(true);
    setTermCodeError('');
    setSavedCodeNetworkError(false);
    try {
      await verifyTermCode(termCodeInput);
      saveTermAccess(termCodeInput);
      setHasTermAccess(true);
      setTermCodeInput('');
    } catch (err) {
      setTermCodeError(
        err instanceof Error
          ? err.message
          : 'Fel terminskod – kontrollera koden med din lärare.'
      );
    } finally {
      setVerifyingTermCode(false);
    }
  };

  const currentCourseDef = useMemo(
    () =>
      COURSE_CATALOG.find((c) => c.id === selectedCourse) ??
      COURSE_CATALOG.find((c) => c.id === DEFAULT_COURSE) ??
      COURSE_CATALOG[0],
    [selectedCourse]
  );

  const taskCountsByCourse = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of COURSE_CATALOG) {
      counts[c.id] = 0;
    }
    if (hasFullBank) {
      for (const task of sharedTasks) {
        const primary = (task.course || DEFAULT_COURSE) as CourseName;
        const targets = new Set<string>([primary]);
        if (Array.isArray(task.extraCourses)) {
          for (const extra of task.extraCourses) {
            if (typeof extra === 'string' && extra.trim().length > 0) {
              targets.add(extra);
            }
          }
        }
        for (const cId of targets) {
          counts[cId] = (counts[cId] ?? 0) + 1;
        }
      }
      return counts;
    }
    for (const c of COURSE_CATALOG) {
      counts[c.id] =
        typeof courseCounts[c.id] === 'number'
          ? courseCounts[c.id]
          : sharedTasks.filter((t) =>
              taskMatchesCourse(
                {
                  course: t.course || DEFAULT_COURSE,
                  extraCourses: t.extraCourses,
                },
                c.id
              )
            ).length;
    }
    return counts;
  }, [hasFullBank, sharedTasks, courseCounts]);

  const totalCloudTasksCount = useMemo(() => {
    if (hasFullBank) return sharedTasks.length;
    if (typeof publicTotalCount === 'number') return publicTotalCount;
    return COURSE_CATALOG.reduce(
      (sum, c) => sum + (taskCountsByCourse[c.id] ?? 0),
      0
    );
  }, [hasFullBank, sharedTasks.length, publicTotalCount, taskCountsByCourse]);

  const courseTasks = useMemo(
    () =>
      sharedTasks.filter((task) =>
        taskMatchesCourse(
          {
            course: task.course || DEFAULT_COURSE,
            extraCourses: task.extraCourses,
          },
          selectedCourse
        )
      ),
    [sharedTasks, selectedCourse]
  );

  const courseReviewCount = useMemo(
    () => courseTasks.filter((t) => progressMap[t.id] === 'review').length,
    [courseTasks, progressMap]
  );

  const clearUrlSearchParams = () => {
    try {
      window.history.replaceState({}, '', window.location.pathname);
    } catch {
      // Ignorera historikfel
    }
  };

  const handleExitTaskSet = () => {
    const returnToBank = Boolean(activeSet?.fromTeacherPreview);
    setActiveSet(null);
    clearUrlSearchParams();
    if (returnToBank) {
      setActiveTab('bank');
    }
  };

  const handleExitStandaloneExam = () => {
    setDedicatedExamCode(null);
    setInitialExamCode(null);
    clearUrlSearchParams();
    setActiveTab('home');
  };

  const handleLaunchSetInSimulator = (payload: CustomExamLaunchPayload) => {
    setPreloadedCustomExam(payload);
    setActiveSet(null);
    clearUrlSearchParams();
    setActiveTab('exam');
  };

  const qrResolvedTask = useMemo<MathTask | null>(() => {
    if (qrParams.solData) {
      try {
        const parsed = JSON.parse(
          decodeURIComponent(atob(qrParams.solData))
        );
        return {
          id: 'qr-generated',
          course: parsed.c || DEFAULT_COURSE,
          part: 'Delprov B',
          topic: parsed.t || 'Övrigt',
          level: parsed.l || 'E',
          prompt: parsed.p || '',
          shortAnswer: parsed.a || '',
          solution: parsed.s || '',
        } as MathTask;
      } catch {
        return null;
      }
    }

    if (qrParams.solId && sharedTasks.length > 0) {
      return (
        sharedTasks.find((t) => {
          const fullShort = formatTaskShortId(t)
            .replace(/^#/, '')
            .toUpperCase();
          const bareShort = formatTaskShortId(t.id)
            .replace(/^#/, '')
            .toUpperCase();
          return (
            fullShort === qrParams.solId ||
            bareShort === qrParams.solId ||
            fullShort.endsWith(`-${qrParams.solId}`)
          );
        }) ?? null
      );
    }

    return null;
  }, [qrParams, sharedTasks]);

  const handleExitQrView = () => {
    clearUrlSearchParams();
    setQrParams({ solId: null, solData: null });
    setActiveTab('home');
  };

  const courseBarRef = useRef<HTMLDivElement | null>(null);
  const [courseScrollFade, setCourseScrollFade] = useState({
    left: false,
    right: false,
  });

  const updateCourseScrollFade = useCallback(() => {
    const el = courseBarRef.current;
    if (!el) return;
    const tolerance = 2;
    const canScrollLeft = el.scrollLeft > tolerance;
    const canScrollRight =
      el.scrollLeft + el.clientWidth < el.scrollWidth - tolerance;
    setCourseScrollFade((prev) =>
      prev.left === canScrollLeft && prev.right === canScrollRight
        ? prev
        : { left: canScrollLeft, right: canScrollRight }
    );
  }, []);

  useEffect(() => {
    if (!isAppUnlocked || isLockedStudentMode) return;
    const el = courseBarRef.current;
    if (!el) return;

    updateCourseScrollFade();
    const rafId = window.requestAnimationFrame(updateCourseScrollFade);

    window.addEventListener('resize', updateCourseScrollFade);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(updateCourseScrollFade)
        : null;
    resizeObserver?.observe(el);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updateCourseScrollFade);
      resizeObserver?.disconnect();
    };
  }, [
    isAppUnlocked,
    isLockedStudentMode,
    taskCountsByCourse,
    updateCourseScrollFade,
  ]);

  const courseMaskImage =
    courseScrollFade.left && courseScrollFade.right
      ? 'linear-gradient(to right, transparent, black 2.5rem, black calc(100% - 2.5rem), transparent)'
      : courseScrollFade.right
        ? 'linear-gradient(to right, black calc(100% - 2.5rem), transparent)'
        : courseScrollFade.left
          ? 'linear-gradient(to right, transparent, black 2.5rem)'
          : undefined;

  if (!isAppUnlocked) {
    if (checkingSavedTermCode) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4 text-slate-900">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-md sm:p-8">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 font-bold text-white shadow-sm">
              Ma
            </div>
            <p className="text-sm font-semibold text-slate-700">
              Kontrollerar åtkomst...
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4 text-slate-900">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-md sm:p-8">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 font-bold text-white shadow-sm">
              Ma
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                Matematik – Gy25
              </h1>
              <p className="text-xs text-slate-500">
                Övningsplattform · Magnus Werley
              </p>
            </div>
          </div>

          <div className="mb-4 rounded-xl border border-indigo-100 bg-indigo-50/70 p-3.5 text-xs leading-relaxed text-indigo-950">
            Sidan är avsedd för elever på skolan. Ange den{' '}
            <strong>terminskod</strong> du fått av din lärare för att låsa upp
            uppgifterna.
          </div>

          <form onSubmit={handleUnlockWithTermCode} className="space-y-3">
            <div>
              <label
                htmlFor="term-code-input"
                className="mb-1 block text-xs font-bold text-slate-700"
              >
                Terminskod
              </label>
              <input
                id="term-code-input"
                type="text"
                autoComplete="off"
                autoFocus
                value={termCodeInput}
                onChange={(e) => {
                  setTermCodeInput(e.target.value);
                  if (termCodeError) setTermCodeError('');
                }}
                placeholder="Ange kod..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm uppercase tracking-wider text-slate-900 shadow-2xs focus:border-indigo-500 focus:outline-none focus:ring-3 focus:ring-indigo-500/20"
              />
            </div>

            {termCodeError && (
              <p
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  savedCodeNetworkError
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {termCodeError}
              </p>
            )}

            {savedCodeNetworkError && (
              <button
                type="button"
                onClick={() => setTermCheckAttempt((n) => n + 1)}
                className="w-full rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-bold text-indigo-800 transition hover:bg-indigo-100"
              >
                Försök igen med sparad kod
              </button>
            )}

            <button
              type="submit"
              disabled={!termCodeInput.trim() || verifyingTermCode}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              <span>
                {verifyingTermCode ? 'Kontrollerar kod...' : 'Öppna sidan'}
              </span>
            </button>
          </form>

          <p className="mt-4 text-center text-[11px] text-slate-400">
            Koden sparas i din webbläsare i 30 dagar så att du slipper skriva in
            den varje lektion.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="bg-gradient-to-r from-indigo-700 via-indigo-600 to-blue-600 text-white shadow-md no-print">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 xl:min-h-[96px] xl:flex-nowrap">
          <button
            type="button"
            onClick={() => {
              if (activeSet) {
                setActiveSet(null);
                clearUrlSearchParams();
              }
              if (dedicatedExamCode) {
                setDedicatedExamCode(null);
                setInitialExamCode(null);
                clearUrlSearchParams();
              }
              setActiveTab('home');
            }}
            className="flex min-w-0 items-center gap-3 text-left transition hover:opacity-90"
            title="Gå till startsidan"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white font-bold text-indigo-700 shadow-sm">
              Ma
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-white">
                {activeSet
                  ? activeSet.title || 'Uppgiftspaket · Gy25'
                  : dedicatedExamCode
                    ? `Lärarprov · ${currentCourseDef.shortTitle}`
                    : activeTab === 'home'
                      ? 'Matematik – Gy25'
                      : currentCourseDef.id}
              </h1>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-indigo-100">
                <span>
                  {activeSet
                    ? 'Utvalt uppgiftspaket från lärare'
                    : dedicatedExamCode
                      ? `Provkod ${dedicatedExamCode} · ${currentCourseDef.id}`
                      : activeTab === 'home'
                        ? 'Gymnasiet · Gy25'
                        : currentCourseDef.hasNationalExam
                          ? 'Nationella provet · Gy25'
                          : 'Gymnasiekurs · Gy25'}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5">
                  {isOnline ? (
                    <>
                      <Cloud className="h-3.5 w-3.5 text-emerald-300" />
                      <span className="text-emerald-100">
                      {syncing
                          ? 'Synkar...'
                          : activeTab === 'home' && !dedicatedExamCode
                            ? `${totalCloudTasksCount} uppgifter i molnet`
                            : `${courseTasks.length} uppgifter`}
                      </span>
                    </>
                  ) : (
                    <>
                      <CloudOff className="h-3.5 w-3.5 text-amber-300" />
                      <span className="text-amber-100">Offline-läge</span>
                    </>
                  )}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-indigo-200/85">
                <User className="h-3 w-3 opacity-80" />
                <span>Magnus Werley</span>
              </div>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-2 xl:shrink-0">
            {!isLockedStudentMode && (
              <nav className="flex flex-wrap rounded-xl bg-indigo-900/40 p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('home')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    activeTab === 'home'
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-indigo-100 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Home className="h-3.5 w-3.5" />
                  <span>Start</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('training')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    activeTab === 'training'
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-indigo-100 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Dumbbell className="h-3.5 w-3.5" />
                  <span>Träning</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('diagnos')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    activeTab === 'diagnos'
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-indigo-100 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  <span>Diagnos</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('exam')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    activeTab === 'exam'
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-indigo-100 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <GraduationCap className="h-3.5 w-3.5" />
                  <span>Slutprov</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('progress')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    activeTab === 'progress'
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-indigo-100 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  <span>Statistik</span>
                  {courseReviewCount > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                        activeTab === 'progress'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-amber-400 text-slate-950'
                      }`}
                    >
                      {courseReviewCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('bank')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    activeTab === 'bank'
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-indigo-100 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Lärarläge</span>
                </button>
              </nav>
            )}

            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/15 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/25"
              title="Snabbguide för elever"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span>Lathund</span>
            </button>

            <button
              type="button"
              onClick={() => setFormulaOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-sm hover:bg-amber-300"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Formelblad</span>
            </button>
          </div>
        </div>

        {/* Kursväljare för de 8 gymnasiekurserna */}
        {!isLockedStudentMode && (
          <div className="border-t border-white/15 bg-indigo-950/30">
            <div
              ref={courseBarRef}
              onScroll={updateCourseScrollFade}
              style={
                courseMaskImage
                  ? { maskImage: courseMaskImage, WebkitMaskImage: courseMaskImage }
                  : undefined
              }
              className="mx-auto flex max-w-6xl items-center gap-1 overflow-x-auto px-4 py-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden sm:px-6"
            >
              <span className="mr-1 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
                Kurs:
              </span>
              {COURSE_CATALOG.map((course) => {
                const isSelected =
                  activeTab !== 'home' && course.id === selectedCourse;
                const count = taskCountsByCourse[course.id] ?? 0;
                return (
                  <button
                    key={course.id}
                    type="button"
                    onClick={() => handleSelectCourse(course.id)}
                    title={course.id}
                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                      isSelected
                        ? 'bg-white text-indigo-800 shadow-sm'
                        : 'text-indigo-100 hover:bg-white/15 hover:text-white'
                    }`}
                  >
                    <span>{course.badge}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                        isSelected
                          ? 'bg-indigo-100 text-indigo-800'
                          : 'bg-white/15 text-indigo-100'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <Suspense
          fallback={
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-medium text-slate-500 shadow-sm">
              Laddar vy...
            </div>
          }
        >
          {qrParams.solId || qrParams.solData ? (
            <div className="mx-auto max-w-3xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-white px-4 py-3 shadow-sm">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wide text-indigo-600">
                    Lösningsförslag
                  </span>
                  {qrParams.solId && (
                    <p className="font-mono text-sm font-bold text-slate-900">
                      Uppgift #{qrParams.solId}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleExitQrView}
                  className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
                >
                  Öppna hela matteappen
                </button>
              </div>

              {!qrResolvedTask ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
                  {syncing
                    ? 'Hämtar lösningsförslag...'
                    : `Kunde inte hitta lösningsförslaget för uppgift #${qrParams.solId ?? ''}.`}
                </div>
              ) : (
                <TaskCard
                  task={qrResolvedTask}
                  index={0}
                  showCourseBadge
                  forceShowAnswers={true}
                />
              )}
            </div>
          ) : activeSet ? (
            <TaskSetView
              activeSet={activeSet}
              sharedTasks={sharedTasks}
              selectedCourse={selectedCourse}
              syncing={syncing}
              onExit={handleExitTaskSet}
              onLaunchInSimulator={handleLaunchSetInSimulator}
            />
          ) : dedicatedExamCode ? (
            <ExamView
              sharedTasks={courseTasks}
              allTasks={sharedTasks}
              course={selectedCourse}
              initialExamCode={initialExamCode}
              onClearInitialExamCode={() => setInitialExamCode(null)}
              standaloneTeacherExam
              onExitStandaloneExam={handleExitStandaloneExam}
              onExamCourseResolved={(examCourse) =>
                setSelectedCourse(examCourse)
              }
              onTasksSyncedFallback={(fresh) => {
                setSharedTasks(fresh);
                setHasFullBank(true);
              }}
            />
          ) : (
            <>
              {activeTab === 'home' && (
                <HomeView
                  sharedTasksCount={totalCloudTasksCount}
                  taskCountsByCourse={taskCountsByCourse}
                  onSelectCourse={handleSelectCourse}
                  onOpenProgress={() => setActiveTab('progress')}
                  onOpenFormula={() => setFormulaOpen(true)}
                  onOpenBank={() => setActiveTab('bank')}
                />
              )}

              {activeTab === 'training' && (
                <TrainingView
                  sharedTasks={courseTasks}
                  course={selectedCourse}
                  initialTopicRequest={practiceRequest}
                  initialFilterPreset={trainingPreset}
                />
              )}

              {activeTab === 'diagnos' && (
                <DiagnosView
                  course={selectedCourse}
                  tasks={courseTasks}
                  onPracticeTopic={(topic) => {
                    setTrainingPreset(null);
                    setPracticeRequest({ topic, seq: Date.now() });
                    setActiveTab('training');
                  }}
                />
              )}

{activeTab === 'exam' && (
                <ExamView
                  sharedTasks={courseTasks}
                  allTasks={sharedTasks}
                  course={selectedCourse}
                  initialExamCode={initialExamCode}
                  onClearInitialExamCode={() => setInitialExamCode(null)}
                  preloadedCustomExam={preloadedCustomExam}
                  onClearPreloadedCustomExam={() => setPreloadedCustomExam(null)}
                  onExamCourseResolved={(examCourse) =>
                    setSelectedCourse(examCourse)
                  }
                  onTasksSyncedFallback={(fresh) => {
                    setSharedTasks(fresh);
                    setHasFullBank(true);
                  }}
                  onPracticeTopic={(topic) => {
                    setTrainingPreset(null);
                    setPracticeRequest({ topic, seq: Date.now() });
                    setActiveTab('training');
                  }}
                />
              )}

              {activeTab === 'progress' && (
                <StudentDashboardView
                  course={selectedCourse}
                  courseTasks={courseTasks}
                  allTasks={sharedTasks}
                  onPracticeTopic={(topic) => {
                    setTrainingPreset(null);
                    setPracticeRequest({ topic, seq: Date.now() });
                    setActiveTab('training');
                  }}
                  onPracticeWeaknesses={() => {
                    setPracticeRequest(null);
                    setTrainingPreset({
                      course: selectedCourse,
                      weaknessFocus: true,
                      seq: Date.now(),
                    });
                    setActiveTab('training');
                  }}
                  onSelectCourse={(c) => handleSelectCourse(c)}
                />
              )}

              {activeTab === 'bank' && (
                <BankView
                  sharedTasks={courseTasks}
                  allTasks={sharedTasks}
                  isOnline={isOnline}
                  onTasksUpdated={(updated) => {
                    setSharedTasks(updated);
                    setHasFullBank(true);
                  }}
                  onSyncNow={() => handleSync(true)}
                  course={selectedCourse}
                  onPreviewSet={(shortIds, title, lockAnswers, meta) =>
                    setActiveSet({
                      shortIds,
                      title,
                      lockAnswers,
                      fromTeacherPreview: true,
                      durationMinutes: meta?.durationMinutes,
                      calculatorMode: meta?.calculatorMode,
                      gradeMatrix: meta?.gradeMatrix,
                      printMode: meta?.printMode,
                    })
                  }
                />
              )}
            </>
          )}
        </Suspense>
      </main>

      {formulaOpen && (
        <Suspense fallback={null}>
          <FormulaModal
            open={formulaOpen}
            onClose={() => setFormulaOpen(false)}
            course={selectedCourse}
          />
        </Suspense>
      )}

      {guideOpen && (
        <Suspense fallback={null}>
          <GuideModal
            isOpen={guideOpen}
            onClose={() => setGuideOpen(false)}
            role="student"
          />
        </Suspense>
      )}
    </div>
  );
}