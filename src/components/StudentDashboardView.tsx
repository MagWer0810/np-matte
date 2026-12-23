import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Cloud,
  Copy,
  Dumbbell,
  Flame,
  GraduationCap,
  KeyRound,
  Layers,
  MessageCircleQuestion,
  RefreshCw,
  RotateCcw,
  Target,
  Trash2,
  TrendingUp,
  Unlink,
  X,
} from 'lucide-react';
import {
  COURSE_CATALOG,
  DEFAULT_COURSE,
  getTopicDisplayLabel,
  taskMatchesCourse,
  type CourseName,
  type MathTask,
} from '../types';
import { normalizeTask } from '../lib/taskParser';
import {
  getSubtopicsForTopic,
  getTaskSubtopic,
} from '../lib/subtopicClassifier';
import {
  createAndLinkStudyCode,
  getActiveStudyCode,
  getAllTaskProgress,
  getCourseWeaknesses,
  getDailyStudyLog,
  linkExistingStudyCode,
  normalizeStudyCode,
  setTaskProgress,
  syncNowWithStudyCode,
  unlinkStudyCode,
  updateDailyStudyGoal,
  DAILY_LOG_UPDATED_EVENT,
  PROGRESS_UPDATED_EVENT,
  STUDY_CODE_UPDATED_EVENT,
  type DailyStudyLog,
  type TaskProgressStatus,
} from '../lib/studentProgress';
import {
  clearCourseExamHistory,
  getAllExamHistory,
  removeExamHistoryEntry,
  EXAM_HISTORY_UPDATED_EVENT,
  type ExamGrade,
  type ExamHistoryEntry,
} from '../lib/examHistory';
import { formatTaskShortId } from './TaskCard';
import {
  ASK_TEACHER_UPDATED_EVENT,
  clearAskTeacher,
  getAskTeacherIds,
  removeAskTeacher,
} from '../lib/askTeacher';

interface Props {
  course: CourseName;
  courseTasks: MathTask[];
  allTasks: MathTask[];
  onPracticeTopic: (topic: string) => void;
  onPracticeWeaknesses?: () => void;
  onSelectCourse: (course: CourseName) => void;
}

const GRADE_RANK: Record<ExamGrade, number> = {
  F: 0,
  E: 1,
  D: 2,
  C: 3,
  B: 4,
  A: 5,
};

const URL_STUDY_PARAM_KEYS = [
  'study',
  'code',
  'kod',
  'studiekod',
  'studyCode',
  'studycode',
] as const;

function readStudyCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const searchParams = new URLSearchParams(window.location.search);
    for (const key of URL_STUDY_PARAM_KEYS) {
      const val = searchParams.get(key);
      if (val && normalizeStudyCode(val).length === 6) {
        return normalizeStudyCode(val);
      }
    }
    const rawHash = window.location.hash.replace(/^#/, '');
    if (rawHash) {
      const hashParams = new URLSearchParams(rawHash);
      for (const key of URL_STUDY_PARAM_KEYS) {
        const val = hashParams.get(key);
        if (val && normalizeStudyCode(val).length === 6) {
          return normalizeStudyCode(val);
        }
      }
    }
  } catch {
    // Ignorera URL-tolkningsfel
  }
  return null;
}

function getExamGradeBadgeClasses(grade: ExamGrade): string {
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

function formatExamDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
    return d.toLocaleDateString('sv-SE', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getPreviousDateKey(dateKey: string): string {
  const d = new Date(`${dateKey}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function QrIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect width="5" height="5" x="3" y="3" rx="1" />
      <rect width="5" height="5" x="16" y="3" rx="1" />
      <rect width="5" height="5" x="3" y="16" rx="1" />
      <path d="M21 16h-3a2 2 0 0 0-2 2v3" />
      <path d="M21 21v.01" />
      <path d="M12 7v3a2 2 0 0 1-2 2H7" />
      <path d="M3 12h.01" />
      <path d="M12 3h.01" />
      <path d="M12 16v.01" />
      <path d="M16 12h1" />
      <path d="M21 12v.01" />
      <path d="M12 21v-1" />
    </svg>
  );
}

function LinkIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M9 17H7A5 5 0 0 1 7 7h2" />
      <path d="M15 7h2a5 5 0 1 1 0 10h-2" />
      <line x1="8" x2="16" y1="12" y2="12" />
    </svg>
  );
}

export default function StudentDashboardView({
  course,
  courseTasks,
  allTasks,
  onPracticeTopic,
  onPracticeWeaknesses,
  onSelectCourse,
}: Props) {
  const activeCourse = course ?? DEFAULT_COURSE;

  const [progressMap, setProgressMap] = useState<
    Record<string, TaskProgressStatus>
  >(() => getAllTaskProgress());
  const [examHistory, setExamHistory] = useState<ExamHistoryEntry[]>(() =>
    getAllExamHistory()
  );
  const [dailyLog, setDailyLog] = useState<DailyStudyLog>(() =>
    getDailyStudyLog()
  );
  const [expandedTopics, setExpandedTopics] = useState<Record<string, boolean>>(
    {}
  );
  const [showAllCoursesQueue, setShowAllCoursesQueue] = useState(false);
  const [showAllCoursesExams, setShowAllCoursesExams] = useState(false);
  const [confirmClearExams, setConfirmClearExams] = useState(false);
  // "Fråga läraren nästa lektion"-lista
  const [askTeacherIds, setAskTeacherIds] = useState<string[]>(() =>
    getAskTeacherIds()
  );
  const [showAskTeacherQr, setShowAskTeacherQr] = useState(false);
  const [copiedAskLink, setCopiedAskLink] = useState(false);

  useEffect(() => {
    const syncAsk = () => setAskTeacherIds(getAskTeacherIds());
    window.addEventListener(ASK_TEACHER_UPDATED_EVENT, syncAsk);
    return () => window.removeEventListener(ASK_TEACHER_UPDATED_EVENT, syncAsk);
  }, []);

  const askTeacherTasks = useMemo(() => {
    if (askTeacherIds.length === 0) return [];
    const byId = new Map(allTasks.map((t) => [t.id, t]));
    return askTeacherIds
      .map((id) => byId.get(id))
      .filter((t): t is MathTask => Boolean(t))
      .map(normalizeTask);
  }, [askTeacherIds, allTasks]);

  const askTeacherShareUrl = useMemo(() => {
    if (askTeacherTasks.length === 0 || typeof window === 'undefined') return '';
    const shortIds = askTeacherTasks.map((t) => formatTaskShortId(t.id));
    const url = new URL(`${window.location.origin}${window.location.pathname}`);
    url.searchParams.set('set', shortIds.join(','));
    url.searchParams.set('title', 'Fråga läraren nästa lektion');
    return url.toString();
  }, [askTeacherTasks]);

  const askTeacherQrUrl = useMemo(() => {
    if (!askTeacherShareUrl) return '';
    return `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=8&data=${encodeURIComponent(
      askTeacherShareUrl
    )}`;
  }, [askTeacherShareUrl]);

  const handleCopyAskTeacherLink = () => {
    if (!askTeacherShareUrl) return;
    navigator.clipboard?.writeText(askTeacherShareUrl);
    setCopiedAskLink(true);
    setTimeout(() => setCopiedAskLink(false), 1800);
  };
  // Läge inför provet (sparas lokalt per kurs)
  const examDateStorageKey = `np_ma_exam_date_v1_${activeCourse}`;
  const [examDate, setExamDate] = useState<string>(() => {
    try {
      return localStorage.getItem(`np_ma_exam_date_v1_${activeCourse}`) ?? '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    try {
      setExamDate(localStorage.getItem(examDateStorageKey) ?? '');
    } catch {
      setExamDate('');
    }
  }, [examDateStorageKey]);

  const handleExamDateChange = (nextDate: string) => {
    setExamDate(nextDate);
    try {
      if (nextDate) {
        localStorage.setItem(examDateStorageKey, nextDate);
      } else {
        localStorage.removeItem(examDateStorageKey);
      }
    } catch {
      // Ignorera lagringsfel
    }
  };
  // Studiekod, QR-kod & molnsynk
  const [studyCode, setStudyCode] = useState<string | null>(
    () => getActiveStudyCode() ?? readStudyCodeFromUrl()
  );
  const [syncPanelOpen, setSyncPanelOpen] = useState(false);
  const [qrPanelOpen, setQrPanelOpen] = useState(false);
  const [qrLoadFailed, setQrLoadFailed] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [syncNotice, setSyncNotice] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    const handleSync = () => {
      setProgressMap(getAllTaskProgress());
    };
    const handleExamHistorySync = () => {
      setExamHistory(getAllExamHistory());
    };
    const handleDailyLogSync = () => {
      setDailyLog(getDailyStudyLog());
    };
    const handleStudyCodeSync = () => {
      setStudyCode(getActiveStudyCode());
    };
    const handleStorage = () => {
      handleSync();
      handleExamHistorySync();
      handleDailyLogSync();
      handleStudyCodeSync();
    };

    window.addEventListener(PROGRESS_UPDATED_EVENT, handleSync);
    window.addEventListener(EXAM_HISTORY_UPDATED_EVENT, handleExamHistorySync);
    window.addEventListener(DAILY_LOG_UPDATED_EVENT, handleDailyLogSync);
    window.addEventListener(STUDY_CODE_UPDATED_EVENT, handleStudyCodeSync);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener(PROGRESS_UPDATED_EVENT, handleSync);
      window.removeEventListener(
        EXAM_HISTORY_UPDATED_EVENT,
        handleExamHistorySync
      );
      window.removeEventListener(DAILY_LOG_UPDATED_EVENT, handleDailyLogSync);
      window.removeEventListener(STUDY_CODE_UPDATED_EVENT, handleStudyCodeSync);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  // Koppla & synka automatiskt när sidan öppnas via QR-länk eller när Statistik öppnas
  useEffect(() => {
    const urlCode = readStudyCodeFromUrl();
    if (urlCode) {
      setStudyCode(urlCode);
      setSyncPanelOpen(false);
      setSyncBusy(true);
      linkExistingStudyCode(urlCode, { allowCreateIfMissing: true })
        .then((res) => {
          setStudyCode(res.code);
          setSyncNotice(
            `Ansluten till studiekod ${res.code} – dina framsteg är synkade!`
          );
        })
        .catch(() => {
          // Koden är redan sparad lokalt och synkas vid nästa anslutning
        })
        .finally(() => {
          setSyncBusy(false);
        });
      return;
    }

    const activeCode = getActiveStudyCode();
    if (!activeCode) return;

    setStudyCode(activeCode);
    syncNowWithStudyCode().catch(() => {
      // Ignorera bakgrundsfel
    });

    const onFocus = () => {
      syncNowWithStudyCode().catch(() => {});
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  useEffect(() => {
    setConfirmClearExams(false);
  }, [activeCourse, showAllCoursesExams]);

  useEffect(() => {
    setQrLoadFailed(false);
  }, [studyCode]);

  const syncUrl = useMemo(() => {
    if (!studyCode || typeof window === 'undefined') return '';
    const url = new URL(`${window.location.origin}${window.location.pathname}`);
    url.searchParams.set('study', studyCode);
    return url.toString();
  }, [studyCode]);

  const qrImageUrl = useMemo(() => {
    if (!syncUrl) return '';
    return `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=8&data=${encodeURIComponent(
      syncUrl
    )}`;
  }, [syncUrl]);

  const courseDef = useMemo(
    () =>
      COURSE_CATALOG.find((c) => c.id === activeCourse) ?? COURSE_CATALOG[3],
    [activeCourse]
  );

  const weaknesses = useMemo(
    () => getCourseWeaknesses(courseTasks, progressMap, 3, activeCourse),
    [courseTasks, progressMap, activeCourse]
  );

  // Filtrerad provhistorik och betygsutveckling
  const visibleExamHistory = useMemo(() => {
    if (showAllCoursesExams) return examHistory;
    return examHistory.filter((entry) => entry.course === activeCourse);
  }, [examHistory, showAllCoursesExams, activeCourse]);

  const examTrendSummary = useMemo(() => {
    if (visibleExamHistory.length === 0) return null;

    let bestEntry = visibleExamHistory[0];
    for (const entry of visibleExamHistory) {
      if (GRADE_RANK[entry.grade] > GRADE_RANK[bestEntry.grade]) {
        bestEntry = entry;
      }
    }

    const latestEntry = visibleExamHistory[0];
    const chronological = [...visibleExamHistory].reverse().slice(-8);

    return {
      count: visibleExamHistory.length,
      bestGrade: bestEntry.grade,
      latestGrade: latestEntry.grade,
      chronological,
    };
  }, [visibleExamHistory]);

  // Räkna statistik för vald kurs
  const courseStats = useMemo(() => {
    let doneCount = 0;
    let reviewCount = 0;

    let earnedE = 0;
    let earnedC = 0;
    let earnedA = 0;

    let maxE = 0;
    let maxC = 0;
    let maxA = 0;

    let doneLevelE = 0;
    let doneLevelC = 0;
    let doneLevelA = 0;

    let totalLevelE = 0;
    let totalLevelC = 0;
    let totalLevelA = 0;

    for (const rawTask of courseTasks) {
      const task = normalizeTask(rawTask);
      const status = progressMap[task.id] ?? null;

      maxE += task.points.e;
      maxC += task.points.c;
      maxA += task.points.a;

      if (task.level === 'E') totalLevelE++;
      else if (task.level === 'C') totalLevelC++;
      else if (task.level === 'A') totalLevelA++;

      if (status === 'done') {
        doneCount++;
        earnedE += task.points.e;
        earnedC += task.points.c;
        earnedA += task.points.a;

        if (task.level === 'E') doneLevelE++;
        else if (task.level === 'C') doneLevelC++;
        else if (task.level === 'A') doneLevelA++;
      } else if (status === 'review') {
        reviewCount++;
      }
    }

    const totalTasks = courseTasks.length;
    const completionPct =
      totalTasks > 0 ? Math.round((doneCount / totalTasks) * 100) : 0;
    const earnedTotalPoints = earnedE + earnedC + earnedA;
    const maxTotalPoints = maxE + maxC + maxA;

    return {
      totalTasks,
      doneCount,
      reviewCount,
      completionPct,
      earnedE,
      earnedC,
      earnedA,
      maxE,
      maxC,
      maxA,
      earnedTotalPoints,
      maxTotalPoints,
      doneLevelE,
      doneLevelC,
      doneLevelA,
      totalLevelE,
      totalLevelC,
      totalLevelA,
    };
  }, [courseTasks, progressMap]);

  // Statistik per ämnesområde och moment i vald kurs
  const topicBreakdown = useMemo(() => {
    return courseDef.topics.map((topicObj) => {
      const matching = courseTasks
        .filter((t) => t.topic === topicObj.title)
        .map(normalizeTask);

      const subtopicNames = getSubtopicsForTopic(
        topicObj.title,
        activeCourse,
        matching
      );

      const subtopics = subtopicNames.map((stName) => {
        const stTasks = matching.filter(
          (t) => getTaskSubtopic(t, activeCourse) === stName
        );
        const stDone = stTasks.filter((t) => progressMap[t.id] === 'done');
        const stReview = stTasks.filter((t) => progressMap[t.id] === 'review');
        return {
          name: stName,
          total: stTasks.length,
          done: stDone.length,
          review: stReview.length,
          pct:
            stTasks.length > 0
              ? Math.round((stDone.length / stTasks.length) * 100)
              : 0,
        };
      });

      const doneTasks = matching.filter((t) => progressMap[t.id] === 'done');
      const reviewTasks = matching.filter(
        (t) => progressMap[t.id] === 'review'
      );

      const eDone = doneTasks.filter((t) => t.level === 'E').length;
      const eTotal = matching.filter((t) => t.level === 'E').length;
      const cDone = doneTasks.filter((t) => t.level === 'C').length;
      const cTotal = matching.filter((t) => t.level === 'C').length;
      const aDone = doneTasks.filter((t) => t.level === 'A').length;
      const aTotal = matching.filter((t) => t.level === 'A').length;

      return {
        topic: topicObj.title,
        total: matching.length,
        done: doneTasks.length,
        review: reviewTasks.length,
        pct:
          matching.length > 0
            ? Math.round((doneTasks.length / matching.length) * 100)
            : 0,
        eDone,
        eTotal,
        cDone,
        cTotal,
        aDone,
        aTotal,
        subtopics,
      };
    });
  }, [courseDef, courseTasks, activeCourse, progressMap]);

  // Repetitionskö
  const reviewTasksList = useMemo(() => {
    const pool = showAllCoursesQueue ? allTasks : courseTasks;
    return pool
      .filter((t) => progressMap[t.id] === 'review')
      .map(normalizeTask);
  }, [showAllCoursesQueue, allTasks, courseTasks, progressMap]);

  // Översikt för alla 5 kurser
  const allCoursesSummary = useMemo(() => {
    return COURSE_CATALOG.map((c) => {
      const tasksInCourse = allTasks.filter((t) =>
        taskMatchesCourse(
          { course: t.course || DEFAULT_COURSE, extraCourses: t.extraCourses },
          c.id
        )
      );
      const done = tasksInCourse.filter(
        (t) => progressMap[t.id] === 'done'
      ).length;
      const review = tasksInCourse.filter(
        (t) => progressMap[t.id] === 'review'
      ).length;
      return {
        id: c.id,
        shortTitle: c.shortTitle,
        total: tasksInCourse.length,
        done,
        review,
        pct:
          tasksInCourse.length > 0
            ? Math.round((done / tasksInCourse.length) * 100)
            : 0,
      };
    });
  }, [allTasks, progressMap]);

  // Dagens framsteg & streak
  const todayKey = getTodayKey();
  const todayCompleted = dailyLog.countsByDate[todayKey] ?? 0;
  const dailyGoalPct = Math.min(
    100,
    Math.round((todayCompleted / dailyLog.goal) * 100)
  );

  const currentStreak = useMemo(() => {
    let streak = 0;
    let cursor = todayKey;

    if ((dailyLog.countsByDate[cursor] ?? 0) >= dailyLog.goal) {
      streak++;
    }
    cursor = getPreviousDateKey(cursor);

    while ((dailyLog.countsByDate[cursor] ?? 0) >= dailyLog.goal) {
      streak++;
      cursor = getPreviousDateKey(cursor);
    }

    return streak;
  }, [dailyLog, todayKey]);

  const handleUpdateDailyGoal = (newGoal: number) => {
    const next = updateDailyStudyGoal(newGoal);
    setDailyLog(next);
  };

  const handleMarkQueueTaskDone = (taskId: string) => {
    setTaskProgress(taskId, 'done');
  };

  const handleRemoveFromQueue = (taskId: string) => {
    setTaskProgress(taskId, null);
  };

  const handleClearCourseExams = () => {
    if (!confirmClearExams) {
      setConfirmClearExams(true);
      setTimeout(() => setConfirmClearExams(false), 3500);
      return;
    }
    clearCourseExamHistory(activeCourse);
    setConfirmClearExams(false);
  };

  const handleCreateCode = async () => {
    setSyncBusy(true);
    setSyncError('');
    setSyncNotice('');
    try {
      const created = await createAndLinkStudyCode();
      setStudyCode(created);
      setSyncPanelOpen(false);
      setQrPanelOpen(true);
      setSyncNotice(
        `Studiekod ${created} skapad! Skanna QR-koden med mobilen så ansluts och synkas den automatiskt.`
      );
    } catch (err) {
      setSyncError(
        err instanceof Error
          ? err.message
          : 'Kunde inte skapa studiekod just nu.'
      );
    } finally {
      setSyncBusy(false);
    }
  };

  const handleConnectExistingCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setSyncBusy(true);
    setSyncError('');
    setSyncNotice('');
    try {
      const res = await linkExistingStudyCode(codeInput);
      setStudyCode(res.code);
      setCodeInput('');
      setSyncPanelOpen(false);
      setSyncNotice(
        `Ansluten till studiekod ${res.code} (${res.totalCount} markerade uppgifter, mål/streak och provhistorik synkade).`
      );
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Kunde inte koppla studiekoden.'
      );
    } finally {
      setSyncBusy(false);
    }
  };

  const handleManualSync = async () => {
    const activeCode = studyCode || getActiveStudyCode();
    if (!activeCode || syncBusy) return;
    setSyncBusy(true);
    setSyncError('');
    try {
      await syncNowWithStudyCode();
      setSyncNotice('Synkat med molnet!');
      setTimeout(() => setSyncNotice(''), 2500);
    } catch {
      setSyncError('Kunde inte synka just nu.');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleCopyCode = () => {
    if (!studyCode) return;
    navigator.clipboard?.writeText(studyCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleCopyLink = () => {
    if (!syncUrl) return;
    navigator.clipboard?.writeText(syncUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Rubrik, molnsynk & kurssammanfattning */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Personlig studieöversikt · {courseDef.shortTitle}</span>
            </div>
            <h2 className="mt-1.5 text-xl font-bold text-slate-900">
              Dina framsteg i {courseDef.id}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Följ din E/C/A-utveckling per ämnesområde, se dina genomförda
              slutprov och beta av uppgifter i din repetitionskö.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {studyCode ? (
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs">
                <Cloud className="h-3.5 w-3.5 text-indigo-600" />
                <span className="font-medium text-indigo-900">Studiekod:</span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  title="Klicka för att kopiera din studiekod"
                  className="inline-flex items-center gap-1 rounded bg-white px-1.5 py-0.5 font-mono text-xs font-bold tracking-wider text-indigo-900 shadow-2xs hover:bg-indigo-100"
                >
                  <span>{studyCode}</span>
                  {copiedCode ? (
                    <Check className="h-3 w-3 text-emerald-600" />
                  ) : (
                    <Copy className="h-3 w-3 text-slate-400" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setQrPanelOpen((prev) => !prev)}
                  title="Visa QR-kod för att snabbt ansluta mobilen"
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold transition ${
                    qrPanelOpen
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white text-indigo-800 shadow-2xs hover:bg-indigo-100'
                  }`}
                >
                  <QrIcon className="h-3.5 w-3.5" />
                  <span>QR-kod</span>
                </button>

                <button
                  type="button"
                  onClick={handleManualSync}
                  disabled={syncBusy}
                  title="Synka senaste framstegen med molnet"
                  className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${syncBusy ? 'animate-spin' : ''}`}
                  />
                  <span>Synka</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    unlinkStudyCode();
                    setQrPanelOpen(false);
                    setSyncNotice('');
                  }}
                  title="Koppla från molnsynk (behåller framstegen lokalt på denna enhet)"
                  className="rounded p-1 text-slate-500 hover:bg-rose-100 hover:text-rose-700"
                >
                  <Unlink className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  const existingCode = getActiveStudyCode();
                  if (existingCode) {
                    setStudyCode(existingCode);
                    handleManualSync();
                    return;
                  }
                  setSyncPanelOpen(!syncPanelOpen);
                  setSyncError('');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-100"
              >
                <Cloud className="h-3.5 w-3.5 text-indigo-600" />
                <span>Synka mellan enheter</span>
              </button>
            )}

            {weaknesses.length > 0 && onPracticeWeaknesses && (
              <button
                type="button"
                onClick={onPracticeWeaknesses}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-rose-700"
              >
                <Target className="h-3.5 w-3.5" />
                <span>Träna på mina svagheter</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onPracticeTopic('Alla')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-700"
            >
              <Dumbbell className="h-3.5 w-3.5" />
              <span>Fortsätt träna i {courseDef.shortTitle}</span>
            </button>
          </div>
        </div>

        {syncNotice && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-900">
            <span>{syncNotice}</span>
            <button
              type="button"
              onClick={() => setSyncNotice('')}
              className="text-emerald-700 hover:text-emerald-950"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* QR-kod & synklänk för aktiv studiekod */}
        {studyCode && qrPanelOpen && (
          <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 text-xs">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-bold text-indigo-950">
                <QrIcon className="h-4 w-4 text-indigo-600" />
                <span>Synka med mobilen (QR-kod & direktlänk)</span>
              </div>
              <button
                type="button"
                onClick={() => setQrPanelOpen(false)}
                className="text-slate-500 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              {!qrLoadFailed && qrImageUrl ? (
                <div className="shrink-0 rounded-xl border border-indigo-200 bg-white p-2 shadow-2xs">
                  <img
                    src={qrImageUrl}
                    alt={`QR-kod för studiekod ${studyCode}`}
                    width={144}
                    height={144}
                    onError={() => setQrLoadFailed(true)}
                    className="h-36 w-36 rounded-lg"
                  />
                </div>
              ) : (
                <div className="flex h-36 w-36 shrink-0 flex-col items-center justify-center rounded-xl border border-dashed border-indigo-300 bg-white p-3 text-center text-[11px] text-slate-600">
                  <span className="font-mono text-base font-extrabold tracking-widest text-indigo-900">
                    {studyCode}
                  </span>
                  <span className="mt-1">
                    Skriv in koden på din andra enhet
                  </span>
                </div>
              )}

              <div className="space-y-2.5 text-slate-700">
                <p className="font-medium text-slate-900">
                  1. Öppna kameran i mobilen och rikta den mot QR-koden.
                </p>
                <p>
                  2. Tryck på länken som dyker upp – mobilen ansluts automatiskt
                  till studiekod{' '}
                  <span className="rounded bg-white px-1.5 py-0.5 font-mono font-bold text-indigo-900">
                    {studyCode}
                  </span>{' '}
                  och hämtar dina framsteg direkt utan att du behöver skriva in
                  koden.
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-3 py-1.5 font-semibold text-indigo-800 transition hover:bg-indigo-100"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span className="text-emerald-800">
                          Synklänk kopierad!
                        </span>
                      </>
                    ) : (
                      <>
                        <LinkIcon className="h-3.5 w-3.5" />
                        <span>Kopiera direktlänk</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    <Copy className="h-3.5 w-3.5 text-slate-500" />
                    <span>
                      {copiedCode
                        ? 'Kod kopierad!'
                        : `Kopiera kod (${studyCode})`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {syncPanelOpen && !studyCode && (
          <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 text-xs">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-bold text-indigo-950">
                <KeyRound className="h-4 w-4 text-indigo-600" />
                <span>Anonym studiekod (ingen inloggning krävs)</span>
              </div>
              <button
                type="button"
                onClick={() => setSyncPanelOpen(false)}
                className="text-slate-500 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mb-3 text-slate-600">
              Skapa en 6-ställig kod för att spara dina avklarade uppgifter,
              dagens mål, streak och provhistorik i molnet – eller fyll i en
              kod du redan skapat på en annan enhet.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleCreateCode}
                disabled={syncBusy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                <Cloud className="h-3.5 w-3.5" />
                <span>{syncBusy ? 'Skapar...' : 'Skapa ny studiekod'}</span>
              </button>

              <span className="text-slate-400">eller</span>

              <form
                onSubmit={handleConnectExistingCode}
                className="flex flex-wrap items-center gap-1.5"
              >
                <input
                  type="text"
                  maxLength={6}
                  value={codeInput}
                  onChange={(e) => {
                    setCodeInput(normalizeStudyCode(e.target.value));
                    if (syncError) setSyncError('');
                  }}
                  placeholder="Befintlig kod (6 tecken)"
                  className="w-44 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold uppercase tracking-wider text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:tracking-normal focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={syncBusy || codeInput.length !== 6}
                  className="rounded-lg border border-indigo-300 bg-white px-3 py-1.5 font-semibold text-indigo-800 transition hover:bg-indigo-100 disabled:opacity-50"
                >
                  Anslut
                </button>
              </form>
            </div>

            {syncError && (
              <p className="mt-2 font-medium text-rose-700">{syncError}</p>
            )}
          </div>
        )}

        {/* 4 KPI-kort */}
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* 1. Avklarade uppgifter */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-800">
              <span>Avklarade uppgifter</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-slate-900">
                {courseStats.doneCount}
              </span>
              <span className="text-xs font-medium text-slate-500">
                / {courseStats.totalTasks} st ({courseStats.completionPct}%)
              </span>
            </div>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-emerald-100">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${courseStats.completionPct}%` }}
              />
            </div>
          </div>

          {/* 2. Intjänade E/C/A-poäng */}
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-indigo-900">
              <span>Intjänade E / C / A-poäng</span>
              <Award className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-slate-900">
                {courseStats.earnedTotalPoints} p
              </span>
              <span className="text-xs font-medium text-slate-500">
                / {courseStats.maxTotalPoints} p
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-bold">
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-900">
                E: {courseStats.earnedE}/{courseStats.maxE}
              </span>
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-900">
                C: {courseStats.earnedC}/{courseStats.maxC}
              </span>
              <span className="rounded bg-rose-100 px-1.5 py-0.5 text-rose-900">
                A: {courseStats.earnedA}/{courseStats.maxA}
              </span>
            </div>
          </div>

          {/* 3. Repetitionskö */}
          <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-amber-900">
              <span>Repetitionskö i kursen</span>
              <RotateCcw className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-slate-900">
                {courseStats.reviewCount}
              </span>
              <span className="text-xs font-medium text-slate-500">
                uppgift{courseStats.reviewCount === 1 ? '' : 'er'} att repetera
              </span>
            </div>
            <p className="mt-2 text-[11px] text-amber-900/80">
              {courseStats.reviewCount > 0
                ? 'Beta av dem i listan längre ner på sidan.'
                : 'Inga markerade uppgifter i kön just nu.'}
            </p>
          </div>

          {/* 4. Dagligt mål & streak */}
          <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-sky-900">
              <span className="inline-flex items-center gap-1">
                <Target className="h-4 w-4 text-sky-600" />
                <span>Dagens mål</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-orange-800">
                <Flame className="h-3 w-3 text-orange-600" />
                <span>{currentStreak} dgr</span>
              </span>
            </div>

            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-extrabold text-slate-900">
                  {todayCompleted}
                </span>
                <span className="text-xs font-medium text-slate-500">
                  / {dailyLog.goal} idag
                </span>
              </div>

              <select
                aria-label="Välj dagligt mål"
                value={dailyLog.goal}
                onChange={(e) => handleUpdateDailyGoal(Number(e.target.value))}
                className="rounded-lg border border-sky-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 focus:border-sky-500 focus:outline-none"
              >
                {[3, 5, 10, 15, 20].map((g) => (
                  <option key={g} value={g}>
                    Mål: {g}/dag
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-sky-100">
              <div
                className="h-full rounded-full bg-sky-500 transition-all duration-300"
                style={{ width: `${dailyGoalPct}%` }}
              />
            </div>
          </div>
        </div>
        {/* Läge inför provet & Milstolpar */}
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          {/* Nedräkning till prov */}
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-950">
                <Clock className="h-4 w-4 text-indigo-600" />
                <span>Läge inför provet ({courseDef.shortTitle})</span>
              </div>
              <input
                type="date"
                aria-label="Välj datum för nästa prov"
                value={examDate}
                onChange={(e) => handleExamDateChange(e.target.value)}
                className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {(() => {
              if (!examDate) {
                return (
                  <p className="mt-2.5 text-xs text-slate-600">
                    Välj datum för ditt nästa prov eller NP så räknar vi ut hur
                    många E-uppgifter du behöver göra per dag för att hinna
                    klart.
                  </p>
                );
              }

              const target = new Date(`${examDate}T23:59:59`);
              const now = new Date();
              const diffMs = target.getTime() - now.getTime();
              const daysLeft = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
              const remainingE = Math.max(
                0,
                courseStats.totalLevelE - courseStats.doneLevelE
              );

              if (daysLeft <= 0) {
                return (
                  <p className="mt-2.5 text-xs font-semibold text-emerald-800">
                    Provdatumet är idag eller har passerat. Lycka till!
                  </p>
                );
              }

              const perDay =
                remainingE > 0 ? Math.ceil(remainingE / daysLeft) : 0;

              return (
                <div className="mt-2.5 space-y-1 text-xs text-slate-700">
                  <p>
                    <strong className="text-indigo-900">
                      {daysLeft} dag{daysLeft === 1 ? '' : 'ar'} kvar
                    </strong>{' '}
                    till provet ({examDate}).
                  </p>
                  <p>
                    {remainingE === 0 ? (
                      <span className="font-semibold text-emerald-700">
                        Du har redan klarat alla E-uppgifter i kursen!
                      </span>
                    ) : (
                      <>
                        För att hinna alla{' '}
                        <strong>{remainingE} kvarvarande E-uppgifter</strong>{' '}
                        behöver du göra ca{' '}
                        <strong className="text-indigo-900">
                          {perDay} uppgift{perDay === 1 ? '' : 'er'} per dag
                        </strong>
                        .
                      </>
                    )}
                  </p>
                </div>
              );
            })()}
          </div>

          {/* Visuella milstolpar / badges */}
          {(() => {
            const totalDoneAll = Object.values(progressMap).filter(
              (v) => v === 'done'
            ).length;
            const hasExamDone = visibleExamHistory.length > 0;
            const algebraTopic = topicBreakdown.find((t) =>
              t.topic.toLowerCase().includes('algebra')
            );
            const algebraCOrHigher = algebraTopic
              ? algebraTopic.cDone + algebraTopic.aDone
              : 0;

            const badges = [
              {
                id: 'first-exam',
                label: 'Första provet avklarat',
                unlocked: hasExamDone,
              },
              {
                id: '10-done',
                label: '10 uppgifter lösta',
                unlocked: totalDoneAll >= 10,
              },
              {
                id: '50-done',
                label: '50 uppgifter lösta',
                unlocked: totalDoneAll >= 50,
              },
              {
                id: 'streak-3',
                label: '3 dagars streak',
                unlocked: currentStreak >= 3,
              },
              {
                id: 'algebra-c',
                label: 'C-nivå i Algebra',
                unlocked: algebraCOrHigher >= 1,
              },
            ];

            return (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4">
                <div className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-amber-950">
                  <Award className="h-4 w-4 text-amber-600" />
                  <span>Milstolpar</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {badges.map((b) => (
                    <span
                      key={b.id}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                        b.unlocked
                          ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
                          : 'border-slate-200 bg-white/70 text-slate-400'
                      }`}
                    >
                      {b.unlocked && (
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                      )}
                      <span>{b.label}</span>
                    </span>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>

        {/* Rekommenderat fokus – svagaste moment */}
        {weaknesses.length > 0 && (
          <div className="mt-5 rounded-2xl border border-rose-200 bg-gradient-to-r from-rose-50/70 via-white to-indigo-50/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-rose-900">
                  <Target className="h-4 w-4 text-rose-600" />
                  <span>
                    Rekommenderat fokus: Dina {weaknesses.length} svagaste
                    moment
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  Baserat på uppgifter markerade för repetition och lägst andel
                  avklarade uppgifter i {courseDef.shortTitle}.
                </p>
              </div>

              {onPracticeWeaknesses && (
                <button
                  type="button"
                  onClick={onPracticeWeaknesses}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-rose-700"
                >
                  <Dumbbell className="h-3.5 w-3.5" />
                  <span>Starta fokuspass</span>
                </button>
              )}
            </div>

            <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
              {weaknesses.map((w) => (
                <div
                  key={w.subtopic}
                  className="rounded-xl border border-rose-200/80 bg-white p-3"
                >
                  <div className="text-xs font-bold text-slate-900">
                    {w.subtopic}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {getTopicDisplayLabel(activeCourse, w.topic)}
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-rose-500"
                      style={{ width: `${w.completionPct}%` }}
                    />
                  </div>
                  <div className="mt-1.5 text-[11px] font-semibold text-rose-800">
                    {w.reason}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* E/C/A-nivåfördelning & Täckning per ämnesområde */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Täckning per ämnesområde & betygsnivå
            </h3>
            <p className="text-xs text-slate-500">
              Klicka på ett ämnesområde för att se delmomenten, eller klicka på{' '}
              <strong>Träna</strong> för att öva direkt på området.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-emerald-800 ring-1 ring-emerald-200">
              E: {courseStats.doneLevelE} / {courseStats.totalLevelE}
            </span>
            <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-amber-800 ring-1 ring-amber-200">
              C: {courseStats.doneLevelC} / {courseStats.totalLevelC}
            </span>
            <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-rose-800 ring-1 ring-rose-200">
              A: {courseStats.doneLevelA} / {courseStats.totalLevelA}
            </span>
          </div>
        </div>

        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {topicBreakdown.map((row) => {
            const isExpanded = Boolean(expandedTopics[row.topic]);
            return (
              <div key={row.topic} className="bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 hover:bg-slate-50/70">
                  <div className="min-w-[220px] flex-1">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTopics((prev) => ({
                          ...prev,
                          [row.topic]: !prev[row.topic],
                        }))
                      }
                      className="flex items-center gap-1.5 text-left text-sm font-bold text-slate-900 hover:text-indigo-700"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-indigo-600" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                      <span>
                        {getTopicDisplayLabel(activeCourse, row.topic)}
                      </span>
                    </button>

                    <div className="mt-2 flex items-center gap-3 pl-5">
                      <div className="h-2 max-w-xs flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                          style={{ width: `${row.pct}%` }}
                        />
                      </div>
                      <span className="text-xs font-semibold text-slate-600">
                        {row.done} / {row.total} ({row.pct}%)
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-800">
                      E: {row.eDone}/{row.eTotal}
                    </span>
                    <span className="rounded-md bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-800">
                      C: {row.cDone}/{row.cTotal}
                    </span>
                    <span className="rounded-md bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-800">
                      A: {row.aDone}/{row.aTotal}
                    </span>

                    <button
                      type="button"
                      onClick={() => onPracticeTopic(row.topic)}
                      className="ml-1 inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-100"
                    >
                      <Dumbbell className="h-3.5 w-3.5 text-indigo-600" />
                      <span>Träna</span>
                    </button>
                  </div>
                </div>

                {isExpanded && row.subtopics.length > 0 && (
                  <div className="space-y-2 border-t border-slate-100 bg-slate-50/70 px-6 py-3">
                    {row.subtopics.map((st) => (
                      <div
                        key={st.name}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-indigo-400">↳</span>
                          <span className="font-medium text-slate-800">
                            {st.name}
                          </span>
                          {st.review > 0 && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              {st.review} i rep.-kö
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{ width: `${st.pct}%` }}
                            />
                          </div>
                          <span className="w-16 text-right font-semibold text-slate-600">
                            {st.done} / {st.total}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Provhistorik & betygsutveckling */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Provhistorik & betygsutveckling ({visibleExamHistory.length})
              </h3>
              <p className="text-xs text-slate-500">
                Resultat från genomförda slutprov och lärarprov sparas
                automatiskt här.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!showAllCoursesExams && visibleExamHistory.length > 0 && (
              <button
                type="button"
                onClick={handleClearCourseExams}
                className={`text-xs font-medium transition ${
                  confirmClearExams
                    ? 'font-bold text-rose-600'
                    : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                {confirmClearExams
                  ? 'Klicka igen för att rensa kurshistorik'
                  : 'Rensa historik'}
              </button>
            )}

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
              <input
                type="checkbox"
                checked={showAllCoursesExams}
                onChange={(e) => setShowAllCoursesExams(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Visa alla kurser</span>
            </label>
          </div>
        </div>

        {visibleExamHistory.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
            Inga genomförda slutprov sparade
            {showAllCoursesExams ? '' : ` för ${courseDef.shortTitle}`} ännu.
            Starta ett prov under fliken <strong>Slutprov</strong> och lämna in
            det för att följa din betygsutveckling här!
          </div>
        ) : (
          <div className="space-y-4">
            {/* Sammanfattningsrad för betygsutveckling */}
            {examTrendSummary && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-3 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 font-bold text-indigo-950">
                    <TrendingUp className="h-4 w-4 text-indigo-600" />
                    <span>Betygsutveckling:</span>
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {examTrendSummary.chronological.map((item, idx) => (
                      <React.Fragment key={`trend-${item.id}`}>
                        {idx > 0 && (
                          <span className="text-slate-400">→</span>
                        )}
                        <span
                          title={`${item.title} (${formatExamDate(item.completedAt)})`}
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-md border text-[11px] font-black ${getExamGradeBadgeClasses(
                            item.grade
                          )}`}
                        >
                          {item.grade}
                        </span>
                      </React.Fragment>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 font-semibold text-slate-700">
                  <span>
                    Bästa betyg:{' '}
                    <strong className="text-indigo-900">
                      {examTrendSummary.bestGrade}
                    </strong>
                  </span>
                  <span>·</span>
                  <span>
                    Senaste:{' '}
                    <strong className="text-indigo-900">
                      {examTrendSummary.latestGrade}
                    </strong>
                  </span>
                </div>
              </div>
            )}

            {/* Lista över genomförda prov */}
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {visibleExamHistory.map((entry) => {
                const earnedTotal =
                  entry.earnedE + entry.earnedC + entry.earnedA;
                const maxTotal = entry.maxE + entry.maxC + entry.maxA;
                const pct =
                  maxTotal > 0 ? Math.round((earnedTotal / maxTotal) * 100) : 0;

                return (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5 text-xs hover:bg-slate-50/70"
                  >
                    <div className="flex min-w-[230px] flex-1 items-center gap-3">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-base font-black shadow-2xs ${getExamGradeBadgeClasses(
                          entry.grade
                        )}`}
                      >
                        {entry.grade}
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">
                            {entry.title}
                          </span>
                          {showAllCoursesExams && (
                            <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                              {entry.course}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span>{formatExamDate(entry.completedAt)}</span>
                          <span>·</span>
                          <span>{entry.taskCount} uppgifter</span>
                          {typeof entry.durationMinutes === 'number' && (
                            <>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                <span>{entry.durationMinutes} min</span>
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-800">
                          E: {entry.earnedE}/{entry.maxE}
                        </span>
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-800">
                          C: {entry.earnedC}/{entry.maxC}
                        </span>
                        <span className="rounded bg-rose-50 px-1.5 py-0.5 text-rose-800">
                          A: {entry.earnedA}/{entry.maxA}
                        </span>
                      </div>

                      <div className="text-right font-mono font-bold text-slate-800">
                        {earnedTotal} / {maxTotal} p{' '}
                        <span className="text-[11px] font-normal text-slate-500">
                          ({pct}%)
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeExamHistoryEntry(entry.id)}
                        title="Ta bort provresultat från historiken"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      {/* Fråga läraren nästa lektion */}
      <div className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <MessageCircleQuestion className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Fråga läraren nästa lektion ({askTeacherTasks.length})
              </h3>
              <p className="text-xs text-slate-500">
                Uppgifter du sparat för att visa upp för läraren via länk eller
                QR-kod.
              </p>
            </div>
          </div>

          {askTeacherTasks.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyAskTeacherLink}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-100"
              >
                {copiedAskLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span className="text-emerald-800">Länk kopierad!</span>
                  </>
                ) : (
                  <>
                    <LinkIcon className="h-3.5 w-3.5" />
                    <span>Kopiera länk</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowAskTeacherQr((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  showAskTeacherQr
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <QrIcon className="h-3.5 w-3.5" />
                <span>QR-kod</span>
              </button>

              <button
                type="button"
                onClick={() => clearAskTeacher()}
                className="text-xs font-medium text-slate-400 hover:text-rose-600"
              >
                Rensa
              </button>
            </div>
          )}
        </div>

        {showAskTeacherQr && askTeacherQrUrl && (
          <div className="mb-4 flex flex-wrap items-center gap-4 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 text-xs">
            <img
              src={askTeacherQrUrl}
              alt="QR-kod till Fråga läraren-listan"
              width={128}
              height={128}
              className="h-32 w-32 rounded-lg border border-indigo-200 bg-white p-1.5"
            />
            <div className="space-y-1 text-slate-700">
              <p className="font-bold text-indigo-950">
                Visa QR-koden för din lärare
              </p>
              <p>
                När läraren skannar koden öppnas alla{' '}
                <strong>{askTeacherTasks.length}</strong> uppgifter direkt som
                ett eget uppgiftspaket.
              </p>
            </div>
          </div>
        )}

        {askTeacherTasks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
            Inga sparade uppgifter ännu. Klicka på{' '}
            <strong>Fråga läraren</strong> på en uppgift i Träning för att samla
            dem här!
          </div>
        ) : (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {askTeacherTasks.map((task) => {
              const sid = formatTaskShortId(task.id);
              return (
                <div
                  key={`ask-${task.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs hover:bg-slate-50/70"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono font-bold text-indigo-800">
                        #{sid}
                      </span>
                      <span className="font-bold text-slate-800">
                        {getTopicDisplayLabel(task.course, task.topic)}
                      </span>
                      <span className="rounded-full bg-purple-50 px-2 py-0.5 font-bold text-purple-800">
                        Nivå {task.level}
                      </span>
                    </div>
                    <p className="truncate text-slate-600">{task.prompt}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeAskTeacher(task.id)}
                    title="Ta bort från listan"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Repetitionskö */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <RotateCcw className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Din repetitionskö ({reviewTasksList.length})
              </h3>
              <p className="text-xs text-slate-500">
                Uppgifter du markerat för extra träning eller missat på ett
                slutprov.
              </p>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={showAllCoursesQueue}
              onChange={(e) => setShowAllCoursesQueue(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Visa alla kurser</span>
          </label>
        </div>

        {reviewTasksList.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
            Du har inga uppgifter i repetitionskön just nu. Markera uppgifter
            med <strong>Repetera</strong> under Träning eller Slutprov så
            samlas de här!
          </div>
        ) : (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {reviewTasksList.map((task) => {
              const sid = formatTaskShortId(task.id);
              return (
                <div
                  key={task.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs hover:bg-slate-50/70"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-bold text-slate-700">
                        #{sid}
                      </span>
                      {showAllCoursesQueue && (
                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                          {task.course}
                        </span>
                      )}
                      <span className="font-bold text-slate-800">
                        {getTopicDisplayLabel(task.course, task.topic)}
                      </span>
                      <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800">
                        {getTaskSubtopic(
                          task,
                          showAllCoursesQueue ? task.course : activeCourse
                        )}
                      </span>
                      <span className="rounded-full bg-purple-50 px-2 py-0.5 font-bold text-purple-800">
                        Nivå {task.level} ({task.points.e}/{task.points.c}/
                        {task.points.a})
                      </span>
                    </div>
                    <p className="truncate text-slate-600">{task.prompt}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          task.course &&
                          !taskMatchesCourse(task, activeCourse)
                        ) {
                          onSelectCourse(task.course);
                        }
                        onPracticeTopic(task.topic);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 font-semibold text-indigo-800 hover:bg-indigo-100"
                    >
                      <Dumbbell className="h-3.5 w-3.5" />
                      <span>Öva område</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleMarkQueueTaskDone(task.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-semibold text-white hover:bg-emerald-700"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Klar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRemoveFromQueue(task.id)}
                      title="Ta bort från repetitionskö"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Översikt över alla 5 gymnasiekurser */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <Layers className="h-4 w-4 text-indigo-600" />
          <h3 className="text-sm font-bold text-slate-900">
            Översikt över samtliga kurser (Gy25)
          </h3>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {allCoursesSummary.map((item) => {
            const isCurrent = item.id === activeCourse;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectCourse(item.id)}
                className={`rounded-xl border p-3.5 text-left transition ${
                  isCurrent
                    ? 'border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-500/30'
                    : 'border-slate-200 bg-slate-50/50 hover:border-indigo-300 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-slate-900">
                    {item.shortTitle}
                  </span>
                  <span className="text-[11px] font-bold text-indigo-700">
                    {item.pct}%
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all"
                    style={{ width: `${item.pct}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    {item.done}/{item.total} klara
                  </span>
                  {item.review > 0 && (
                    <span className="font-semibold text-amber-700">
                      {item.review} rep.
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}