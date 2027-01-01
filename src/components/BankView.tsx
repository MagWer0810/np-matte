import React, {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import katex from 'katex';
import {
  Cloud,
  Lock,
  Unlock,
  RefreshCw,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  ShieldCheck,
  ArrowUpCircle,
  Trash2,
  Users,
  Search,
  BarChart3,
  X,
  FileText,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  Link,
  Flag,
  Calculator,
  Shuffle,
  ChevronRight,
  ChevronDown,
  KeyRound,
  Clock,
  Award,
  RotateCcw,
  SlidersHorizontal,
  Layers,
  Database,
  Printer,
  QrCode,
  Sparkles,
  Presentation,
} from 'lucide-react';
import {
  COURSE_CATALOG,
  DEFAULT_COURSE,
  getTopicDisplayLabel,
  isCalculatorAllowed,
  normalizeExamPart,
  taskMatchesCourse,
  type CourseName,
  type ExamPart,
  type MathTask,
} from '../types';
import { TASK_TEMPLATES } from '../lib/generator';
import {
  parseMarkdownTasks,
  normalizeTask,
} from '../lib/taskParser';
import {
  validateTaskFormulas,
  runFullFormulaValidation,
  type ValidationIssue,
} from '../lib/mathValidation';
import {
  getSubtopicsForTopic,
  getTaskSubtopic,
} from '../lib/subtopicClassifier';
import {
  getStoredTeacherPin,
  setStoredTeacherPin,
  getStoredTeacherAuth,
  setStoredTeacherAuth,
  saveTasksToCloud,
  removeTaskFromCloud,
  getLegacyLocalTasks,
  clearLegacyLocalTasks,
} from '../lib/storage';
import {
  APP_SUBJECT,
  verifyTeacherPin,
  fetchSiteVisitStats,
  fetchTaskReports,
  deleteTaskReport,
  publishExamSet,
  fetchRecentExamSets,
  deleteExamSet,
  fetchExamResultsByCode,
  deleteExamResult,
  fetchTeacherCodes,
  createTeacherCode,
  deleteTeacherCode,
  fetchTeacherLoginLogs,
  fetchTermCodes,
  createTermCode,
  setTermCodeActive,
  deleteTermCode,
  type AppSubject,
  type TeacherSubject,
  type TeacherAuthInfo,
  type TeacherCodeRecord,
  type TeacherLoginLog,
  type TermCodeRecord,
  type SiteVisitStats,
  type TaskReport,
  type PublishedExamSet,
  type ExamResultRecord,
  type ExamCalculatorMode,
} from '../lib/supabase';
import {
  calculateSuggestedGradeMatrix,
  type ExamGradeStep,
  type GradeThresholdRow,
} from '../lib/gradeMatrix';
import TaskCard, { formatTaskShortId } from './TaskCard';
import ProjectorModal from './ProjectorModal';
import TaskCreatorStudio from './TaskCreatorStudio';
import {
  buildShareableTrainingUrl,
  formatLevelFilterLabel,
  type LevelFilter,
} from './TrainingView';

export {
  calculateSuggestedGradeMatrix,
  type ExamGradeStep,
  type GradeThresholdRow,
};

export type ExamPrintMode = 'student' | 'teacher_key' | 'full_grading';

export interface ExamSetPrintMeta {
  durationMinutes: number;
  calculatorMode: ExamCalculatorMode;
  gradeMatrix: GradeThresholdRow[];
  printMode?: ExamPrintMode;
}

export type QualityFilter =
  | 'ALL'
  | 'MISSING_SHORT_ANSWER'
  | 'MISSING_HINT'
  | 'AUTO_SUBTOPIC'
  | 'MISSING_GRADING';

export type BankVisibilityFilter = 'ALL' | 'STUDENT_VISIBLE' | 'EXAM_ONLY';

interface ImportPreviewItem {
  tempId: string;
  task: MathTask;
  isDuplicate: boolean;
  formulaIssues: ValidationIssue[];
}

interface Props {
  sharedTasks: MathTask[];
  allTasks?: MathTask[];
  isOnline: boolean;
  onTasksUpdated: (tasks: MathTask[]) => void;
  onSyncNow: () => Promise<void>;
  course?: CourseName;
  onPreviewSet?: (
    shortIds: string[],
    title: string,
    lockAnswers: boolean,
    meta?: ExamSetPrintMeta
  ) => void;
}

const EXAM_SET_STORAGE_KEY = 'np_ma_teacher_exam_set_v1';

function normalizePromptKey(prompt: string): string {
  return prompt
    .replace(/\\dfrac/g, '\\frac')
    .replace(/\$\s+/g, '$')
    .replace(/\s+\$/g, '$')
    .replace(/\s+/g, ' ')
    .replace(/[.]+$/, '')
    .trim()
    .toLowerCase();
}

function normalizeShortIdLookup(raw: string): string {
  return raw.trim().replace(/^#/, '').toLowerCase();
}

function getPromptSnippet(prompt: string, maxLen = 110): string {
  const cleaned = prompt
    .replace(/```[\s\S]*?```/g, ' [Figur] ')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' [Figur] ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' [Formel] ')
    .replace(/\$([^$\n]+)\$/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen).trim()}…`;
}

function pickRandomTasks(pool: MathTask[], count: number): MathTask[] {
  if (count <= 0 || pool.length === 0) return [];
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

function buildParallelExamTitle(
  originalTitle: string,
  fallbackCourse: string
): string {
  const trimmed = originalTitle.trim();
  if (!trimmed) {
    return `Parallellprov (B-prov) – ${fallbackCourse}`;
  }
  if (/\(\s*A-prov\s*\)/i.test(trimmed)) {
    return trimmed.replace(/\(\s*A-prov\s*\)/i, '(B-prov)');
  }
  if (/\bA-prov\b/i.test(trimmed)) {
    return trimmed.replace(/\bA-prov\b/i, 'B-prov');
  }
  return `${trimmed} (B-prov)`;
}

function getExamSetStorageKey(teacherId?: string): string | null {
  const cleanId = (teacherId || '').trim();
  return cleanId ? `${EXAM_SET_STORAGE_KEY}_${cleanId}` : null;
}

function getStoredExamSetForTeacher(teacherId?: string): string[] {
  try {
    const key = getExamSetStorageKey(teacherId);
    if (!key) return [];
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x) => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

export function buildShareableSetUrl(
  shortIds: string[],
  title: string,
  lockAnswers: boolean
): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('set', shortIds.join(','));
  if (title.trim()) {
    url.searchParams.set('title', title.trim());
  }
  if (lockAnswers) {
    url.searchParams.set('lock', '1');
  }
  return url.toString();
}

export function buildShareableExamCodeUrl(code: string): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('exam', code.trim().toUpperCase());
  return url.toString();
}

async function copyTextSafely(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }
}

function buildParallelTaskAiPrompt(
  task: MathTask,
  fallbackCourse: CourseName
): string {
  const clean = normalizeTask(task);
  const resolvedCourse = task.course || fallbackCourse;
  const subtopic = getTaskSubtopic(task);
  const pointParts: string[] = [];
  if (clean.points.e > 0) pointParts.push(`${clean.points.e} E`);
  if (clean.points.c > 0) pointParts.push(`${clean.points.c} C`);
  if (clean.points.a > 0) pointParts.push(`${clean.points.a} A`);
  const pointsLabel =
    pointParts.length > 0 ? pointParts.join(', ') : `1 ${clean.level}`;

  const calcRule = isCalculatorAllowed(task)
    ? 'Miniräknare/digitala verktyg är TILLÅTNA (Delprov B).'
    : 'UTAN miniräknare/digitala verktyg (Delprov A – välj siffror så att alla steg går att räkna ut exakt för hand).';

  const originalMarkdown = [
    `### Uppgift 1 | ${clean.part} | ${clean.topic} | Nivå ${clean.level} (${pointsLabel})`,
    subtopic ? `Moment: ${subtopic}` : '',
    '',
    clean.prompt.trim(),
    '',
    clean.shortAnswer ? `Kortfacit: ${clean.shortAnswer.trim()}` : '',
    clean.hint ? `Ledtråd: ${clean.hint.trim()}` : '',
    `Lösning: ${clean.solution.trim()}`,
    clean.grading ? `Bedömning: ${clean.grading.trim()}` : '',
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');

  return [
    `UPPDRAG: Skapa 1 st helt ny PARALLELLUPPGIFT (B-variant för provbank) baserad på originaluppgiften nedan för kursen ${resolvedCourse}.`,
    '',
    '### KRAV PÅ PARALLELLUPPGIFTEN',
    `- **Samma matematiska innehåll & nivå:** Pröva exakt samma begrepp/metod (${clean.topic} – ${subtopic}) med samma poängprofil (${pointsLabel}) och samma hjälpmedelsregel: ${calcRule}`,
    '- **Nya tal och ny inramning:** Byt ut siffror, konstanter, funktioner och eventuell vardagskontext så att elever som har räknat originaluppgiften inte känner igen denna uppgift.',
    '- **Ny uträkning i alla fält:** Räkna om hela uppgiften noggrant i två steg så att `Kortfacit`, `Ledtråd`, steg-för-steg-`Lösning` och `Bedömning` stämmer 100 % med de nya siffrorna.',
    '- **Eventuell figur:** Om originaluppgiften innehåller ett ```` ```figur ````-block (`graph`, `triangle` eller `unit-circle`), ska du behålla exakt samma JSON-struktur men uppdatera funktioner, axelgränser, skuggade intervall, sidlängder eller vinklar så att figuren stämmer med den nya uppgiften.',
    '- **KaTeX-hygien:** Använd `$ ... $` för inline-matematik och `$$ ... $$` för fristående ekvationer. Blanda aldrig svensk text inuti `$ ... $` utan `\\text{...}`.',
    '- **Format:** Omslut HELA svaret i ett enda yttre kodblock med fyra grav-tecken (````markdown överst och ```` längst ner) så att hela uppgiften inklusive ```figur-blocket kopieras med ett enda klick. Börja direkt med `### Uppgift 1 | ...` inuti kodblocket utan småprat.',
    '',
    '---',
    '### ORIGINALUPPGIFT ATT SKAPA PARALLELL TILL',
    originalMarkdown,
  ].join('\n');
}

class PreviewCardErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900">
          <div className="font-bold">
            Kunde inte rita ut förhandsgranskning av uppgiften:
          </div>
          <pre className="mt-1 whitespace-pre-wrap font-mono text-[11px]">
            {this.state.error.message}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}

function renderReportMath(text: string): React.ReactNode {
  if (!text) return null;
  const tokens = text.split(/(\$\$[\s\S]+?\$\$|\$(?:\\.|[^$\\\n])+?\$)/g);

  return tokens.map((token, idx) => {
    if (token.startsWith('$$') && token.endsWith('$$') && token.length > 4) {
      try {
        const html = katex.renderToString(token.slice(2, -2).trim(), {
          displayMode: true,
          throwOnError: false,
        });
        return (
          <span
            key={idx}
            className="my-1 block overflow-x-auto"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      } catch {
        return <span key={idx}>{token}</span>;
      }
    }

    if (token.startsWith('$') && token.endsWith('$') && token.length > 2) {
      try {
        const html = katex.renderToString(token.slice(1, -1).trim(), {
          displayMode: false,
          throwOnError: false,
        });
        return (
          <span
            key={idx}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      } catch {
        return <span key={idx}>{token}</span>;
      }
    }

    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}
const COURSES_WITHOUT_GEOGEBRA_PART = [
  'Matematik – nivå 1b',
  'Matematik – nivå 1c',
];

function getPartOptionLabel(course: string, part: ExamPart): string {
  if (COURSES_WITHOUT_GEOGEBRA_PART.includes(course)) {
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

export default function BankView({
  sharedTasks,
  allTasks,
  isOnline,
  onTasksUpdated,
  onSyncNow,
  course,
  onPreviewSet,
}: Props) {
  const activeCourse = course ?? DEFAULT_COURSE;
  const [projectorTask, setProjectorTask] = useState<MathTask | null>(null);

  const [teacherPin, setTeacherPin] = useState<string>(() =>
    getStoredTeacherPin()
  );
  const [teacherAuth, setTeacherAuth] = useState<TeacherAuthInfo | null>(() =>
    getStoredTeacherAuth()
  );
  const [pinInput, setPinInput] = useState<string>(() => getStoredTeacherPin());
  const [verifyingPin, setVerifyingPin] = useState<boolean>(false);
  const isUnlocked = Boolean(teacherPin);
  const isAdmin = teacherAuth?.role === 'admin';

  // Adminpanel för personliga lärarkoder
  const [teacherCodes, setTeacherCodes] = useState<TeacherCodeRecord[]>([]);
  const [teacherLoginLogs, setTeacherLoginLogs] = useState<TeacherLoginLog[]>(
    []
  );
  const [showTeacherCodesPanel, setShowTeacherCodesPanel] =
    useState<boolean>(false);
  const [newTeacherName, setNewTeacherName] = useState<string>('');
  const [newTeacherCode, setNewTeacherCode] = useState<string>('');
  const [newTeacherSubject, setNewTeacherSubject] =
    useState<TeacherSubject>(APP_SUBJECT);
  const [creatingTeacherCode, setCreatingTeacherCode] =
    useState<boolean>(false);
  const [deletingTeacherCodeId, setDeletingTeacherCodeId] = useState<
    string | null
  >(null);
  const [copiedTeacherCodeId, setCopiedTeacherCodeId] = useState<string | null>(
    null
  );

  // Adminpanel för klassvisa terminskoder (term_codes)
  const [termCodes, setTermCodes] = useState<TermCodeRecord[]>([]);
  const [showTermCodesPanel, setShowTermCodesPanel] = useState<boolean>(false);
  const [newTermCode, setNewTermCode] = useState<string>('');
  const [newTermSubject, setNewTermSubject] =
    useState<AppSubject>(APP_SUBJECT);
  const [newTermClassName, setNewTermClassName] = useState<string>('');
  const [newTermLabel, setNewTermLabel] = useState<string>('');
  const [creatingTermCode, setCreatingTermCode] = useState<boolean>(false);
  const [togglingTermCodeId, setTogglingTermCodeId] = useState<string | null>(
    null
  );
  const [deletingTermCodeId, setDeletingTermCodeId] = useState<string | null>(
    null
  );
  const [copiedTermCodeId, setCopiedTermCodeId] = useState<string | null>(null);

  const [targetCourse, setTargetCourse] = useState<CourseName>(activeCourse);
  const [importCalculatorMode, setImportCalculatorMode] = useState<
    'default' | 'allowed' | 'forbidden'
  >('default');
  const [markdownInput, setMarkdownInput] = useState('');
  const [importPreviewItems, setImportPreviewItems] = useState<
    ImportPreviewItem[]
  >([]);
  const [skipPreviewDuplicates, setSkipPreviewDuplicates] =
    useState<boolean>(true);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [visitStats, setVisitStats] = useState<SiteVisitStats | null>(null);
  const [loadingVisits, setLoadingVisits] = useState<boolean>(false);
  const [showCourseVisits, setShowCourseVisits] = useState<boolean>(false);
  const [showClassVisits, setShowClassVisits] = useState<boolean>(false);

  // Felrapporter från elever
  const [taskReports, setTaskReports] = useState<TaskReport[]>([]);
  const [resolvingReportId, setResolvingReportId] = useState<string | null>(
    null
  );

  // Provbyggare, betygsmatris, delbar elevlänk & 6-ställig provkod
  const [examSetIds, setExamSetIds] = useState<string[]>(() =>
    getStoredExamSetForTeacher(getStoredTeacherAuth()?.id)
  );
  const [examSetTitle, setExamSetTitle] = useState('');
  const [lockSetAnswers, setLockSetAnswers] = useState(false);
  const [examDurationMinutes, setExamDurationMinutes] = useState<number>(90);
  const [examCalcMode, setExamCalcMode] = useState<ExamCalculatorMode>('auto');
  const [examPrintMode, setExamPrintMode] = useState<ExamPrintMode>('student');
  const [gradeOverrides, setGradeOverrides] = useState<
    Partial<Record<ExamGradeStep, Partial<GradeThresholdRow>>>
  >({});
  const [copiedShareUrl, setCopiedShareUrl] = useState(false);
  const [publishingExamCode, setPublishingExamCode] = useState(false);
  const [publishedExamResult, setPublishedExamResult] =
    useState<PublishedExamSet | null>(null);
  const [copiedExamCode, setCopiedExamCode] = useState<string | null>(null);
  const [copiedExamSimLink, setCopiedExamSimLink] = useState<string | null>(
    null
  );
  const [publishedExamSets, setPublishedExamSets] = useState<
    PublishedExamSet[]
  >([]);
  const [deletingExamCode, setDeletingExamCode] = useState<string | null>(null);
  const [examCodeCourseFilter, setExamCodeCourseFilter] = useState<string>('ALL');
  const [examCodeTags, setExamCodeTags] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem('np_ma_exam_code_tags_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [editingTagCode, setEditingTagCode] = useState<string | null>(null);
  const [tagDraft, setTagDraft] = useState<string>('');
  
  const handleSaveExamCodeTag = (code: string) => {
    const trimmed = tagDraft.trim();
    setExamCodeTags((prev) => {
      const next = { ...prev };
      if (trimmed) {
        next[code] = trimmed;
      } else {
        delete next[code];
      }
      try {
        localStorage.setItem('np_ma_exam_code_tags_v1', JSON.stringify(next));
      } catch {
        // Ignorera lagringsfel
      }
      return next;
    });
    setEditingTagCode(null);
    setTagDraft('');
  };
  const [openResultsCode, setOpenResultsCode] = useState<string | null>(null);
  const [examResultsByCode, setExamResultsByCode] = useState<
    Record<string, ExamResultRecord[]>
  >({});
  const [loadingResultsCode, setLoadingResultsCode] = useState<string | null>(
    null
  );
  const [deletingResultId, setDeletingResultId] = useState<string | null>(null);

  const handleToggleExamResults = async (code: string) => {
    if (openResultsCode === code) {
      setOpenResultsCode(null);
      return;
    }

    setOpenResultsCode(code);
    setLoadingResultsCode(code);
    setErrorMsg('');
    try {
      const results = await fetchExamResultsByCode(code, teacherPin);
      setExamResultsByCode((prev) => ({
        ...prev,
        [code]: results,
      }));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Kunde inte hämta provresultat.'
      );
    } finally {
      setLoadingResultsCode(null);
    }
  };

  const handleDeleteExamResult = async (code: string, resultId: string) => {
    setDeletingResultId(resultId);
    setErrorMsg('');
    try {
      await deleteExamResult(resultId, teacherPin);
      setExamResultsByCode((prev) => ({
        ...prev,
        [code]: (prev[code] || []).filter((r) => r.id !== resultId),
      }));
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Kunde inte ta bort provresultatet.'
      );
    } finally {
      setDeletingResultId(null);
    }
  };
  const [examBuilderNotice, setExamBuilderNotice] = useState<{
    text: string;
    variant: 'info' | 'warning';
  } | null>(null);

  // Egna kurs-, områdes-, moment- & delprovsväljare direkt i Provbyggaren
  const [builderCourse, setBuilderCourse] = useState<CourseName>(activeCourse);
  const [builderTopic, setBuilderTopic] = useState<string>('ALL');
  const [builderSubtopic, setBuilderSubtopic] = useState<string>('ALL');
  const [builderPart, setBuilderPart] = useState<ExamPart | 'ALL'>('ALL');
  const [expandedExamTaskIds, setExpandedExamTaskIds] = useState<
    Record<string, boolean>
  >({});
  const [showAllExamCardsInBuilder, setShowAllExamCardsInBuilder] =
    useState<boolean>(false);

  // Slumpa urval i Provbyggaren
  const [randomCountE, setRandomCountE] = useState<number>(2);
  const [randomCountC, setRandomCountC] = useState<number>(2);
  const [randomCountA, setRandomCountA] = useState<number>(1);
  const [replaceExistingSet, setReplaceExistingSet] = useState<boolean>(false);
  const [randomSetFeedback, setRandomSetFeedback] = useState<{
    text: string;
    partial: boolean;
  } | null>(null);

  // Sök, provbanksfilter, kvalitetsgranskning, ämnesfilter, momentfilter, nivå, delprov i databaslistan längst ner
  const [showOnlyExamTasksInBank, setShowOnlyExamTasksInBank] =
    useState<boolean>(false);
  const [visibilityFilter, setVisibilityFilter] =
    useState<BankVisibilityFilter>('ALL');
  const [builderOnlyExamBank, setBuilderOnlyExamBank] =
    useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [qualityFilter, setQualityFilter] = useState<QualityFilter>('ALL');
  const [partFilter, setPartFilter] = useState<ExamPart | 'ALL'>('ALL');
  const [topicFilter, setTopicFilter] = useState<string>('ALL');
  const [subtopicFilter, setSubtopicFilter] = useState<string>('ALL');
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('Alla');
  const [includeQrOnPrint, setIncludeQrOnPrint] = useState<boolean>(true);
  const [copiedTrainingUrl, setCopiedTrainingUrl] = useState(false);

  // Batch-markering & massredigering av uppgifter
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [batchCourse, setBatchCourse] = useState<CourseName | 'NO_CHANGE'>(
    'NO_CHANGE'
  );
  const [batchPart, setBatchPart] = useState<ExamPart | 'NO_CHANGE'>(
    'NO_CHANGE'
  );
  const [batchTopic, setBatchTopic] = useState<string>('NO_CHANGE');
  const [batchSubtopic, setBatchSubtopic] = useState<string>('NO_CHANGE');
  const [batchCustomSubtopic, setBatchCustomSubtopic] = useState<string>('');
  const [batchVisibility, setBatchVisibility] = useState<
    'NO_CHANGE' | 'EXAM_ONLY' | 'STUDENT_VISIBLE'
  >('NO_CHANGE');
  const [batchExtraCourseAction, setBatchExtraCourseAction] = useState<
    'NO_CHANGE' | 'ADD' | 'REMOVE'
  >('NO_CHANGE');
  const [batchExtraCourseTarget, setBatchExtraCourseTarget] = useState<
    CourseName | ''
  >('');
  const [batchSaving, setBatchSaving] = useState<boolean>(false);

  // Täckningsmatris (E/C/A-luckanalys)
  const [showCoverage, setShowCoverage] = useState<boolean>(false);
  const [coveragePartFilter, setCoveragePartFilter] = useState<
    ExamPart | 'ALL'
  >('ALL');
  const [includeBuiltinInCoverage, setIncludeBuiltinInCoverage] =
    useState<boolean>(false);
  const [expandedCoverageTopics, setExpandedCoverageTopics] = useState<
    Record<string, boolean>
  >({});

  const [visibleLimit, setVisibleLimit] = useState<number>(25);
  const [parallelLaunchRequest, setParallelLaunchRequest] = useState<{
    seq: number;
    sourceShortId: string;
    course: CourseName;
  } | null>(null);
  const creatorStudioSectionRef = useRef<HTMLDivElement | null>(null);
  const taskListSectionRef = useRef<HTMLDivElement | null>(null);
  const examBuilderSectionRef = useRef<HTMLDivElement | null>(null);
  const importPreviewSectionRef = useRef<HTMLDivElement | null>(null);

  const [validationResult, setValidationResult] = useState<{
    totalTested: number;
    issues: ValidationIssue[];
  } | null>(null);

  const [duplicateResult, setDuplicateResult] = useState<{
    totalChecked: number;
    removedCount: number;
    error?: string;
  } | null>(null);

  const [legacyTasks, setLegacyTasks] = useState<MathTask[]>(() =>
    getLegacyLocalTasks()
  );

  const loadVisitStats = async () => {
    setLoadingVisits(true);
    try {
      const stats = await fetchSiteVisitStats();
      setVisitStats(stats);
    } catch {
      // Ignorera eventuellt nätverksfel vid hämtning av besöksstatistik
    } finally {
      setLoadingVisits(false);
    }
  };

  const loadTaskReports = async () => {
    try {
      const reports = await fetchTaskReports();
      setTaskReports(reports);
    } catch {
      // Ignorera eventuellt nätverksfel vid hämtning av felrapporter
    }
  };

  const loadPublishedExamSets = async () => {
    try {
      const sets = await fetchRecentExamSets();
      setPublishedExamSets(sets);
    } catch {
      // Ignorera om tabellen inte är skapad ännu
    }
  };

  useEffect(() => {
    setTargetCourse(activeCourse);
    setBuilderCourse(activeCourse);
    setBuilderTopic('ALL');
    setBuilderSubtopic('ALL');
    setBuilderPart('ALL');
    setShowOnlyExamTasksInBank(false);
    setVisibilityFilter('ALL');
    setBuilderOnlyExamBank(false);
    setQualityFilter('ALL');
    setPartFilter('ALL');
    setTopicFilter('ALL');
    setSubtopicFilter('ALL');
    setLevelFilter('Alla');
    setCoveragePartFilter('ALL');
    setExpandedCoverageTopics({});
    setSelectedTaskIds([]);
    setBatchCourse('NO_CHANGE');
    setBatchPart('NO_CHANGE');
    setBatchTopic('NO_CHANGE');
    setBatchSubtopic('NO_CHANGE');
    setBatchCustomSubtopic('');
    setBatchVisibility('NO_CHANGE');
    setBatchExtraCourseAction('NO_CHANGE');
    setBatchExtraCourseTarget('');
    setVisibleLimit(25);
    setRandomSetFeedback(null);
    setDuplicateResult(null);
  }, [activeCourse]);

  useEffect(() => {
    try {
      localStorage.removeItem(EXAM_SET_STORAGE_KEY);
      const key = getExamSetStorageKey(teacherAuth?.id);
      if (!key) return;
      if (examSetIds.length > 0) {
        localStorage.setItem(key, JSON.stringify(examSetIds));
      } else {
        localStorage.removeItem(key);
      }
    } catch {
      // Ignorera lagringsfel
    }
  }, [examSetIds, teacherAuth?.id]);

  useEffect(() => {
    const saved = getStoredTeacherPin();
    if (!saved) return;
    verifyTeacherPin(saved)
      .then((auth) => {
        setTeacherAuth(auth);
        setStoredTeacherAuth(auth);
        setExamSetIds(getStoredExamSetForTeacher(auth.id));
      })
      .catch(() => {
        setStoredTeacherPin('');
        setStoredTeacherAuth(null);
        setTeacherPin('');
        setTeacherAuth(null);
        setExamSetIds([]);
        setPinInput('');
      });
  }, []);

  useEffect(() => {
    if (!isUnlocked) return;
    loadPublishedExamSets();
    if (isAdmin) {
      loadVisitStats();
      loadTaskReports();
      loadTeacherCodes();
      loadTermCodes();
    }
  }, [isUnlocked, isAdmin]);

  const activeCourseDef = useMemo(
    () =>
      COURSE_CATALOG.find((c) => c.id === activeCourse) ??
      COURSE_CATALOG.find((c) => c.id === DEFAULT_COURSE) ??
      COURSE_CATALOG[0],
    [activeCourse]
  );

  const builderCourseDef = useMemo(
    () =>
      COURSE_CATALOG.find((c) => c.id === builderCourse) ??
      COURSE_CATALOG.find((c) => c.id === DEFAULT_COURSE) ??
      COURSE_CATALOG[0],
    [builderCourse]
  );

  const targetCourseDef = useMemo(
    () =>
      COURSE_CATALOG.find((c) => c.id === targetCourse) ??
      COURSE_CATALOG.find((c) => c.id === DEFAULT_COURSE) ??
      COURSE_CATALOG[0],
    [targetCourse]
  );

  const searchablePool = useMemo(
    () => (allTasks && allTasks.length > 0 ? allTasks : sharedTasks),
    [allTasks, sharedTasks]
  );

  // Instanser av alla inbyggda uppgiftsmallar (så även de går att söka fram vid felrapporter)
  const builtinAllTasks = useMemo(
    () => TASK_TEMPLATES.map((tpl) => tpl.generate()),
    []
  );

  const builtinTaskIdSet = useMemo(
    () => new Set(builtinAllTasks.map((t) => t.id)),
    [builtinAllTasks]
  );

  // Förbyggt sökindex (databasuppgifter + inbyggda uppgiftsmallar)
  const searchableIndex = useMemo(() => {
    const dbIds = new Set(searchablePool.map((t) => t.id));
    const combinedPool = [
      ...searchablePool,
      ...builtinAllTasks.filter((t) => !dbIds.has(t.id)),
    ];

    return combinedPool.map((task) => {
      const shortId = formatTaskShortId(task).toLowerCase();
      const rawShortId = formatTaskShortId(task.id)
        .replace(/^#/, '')
        .toLowerCase();
      const promptWithoutSvg = (task.prompt ?? '').replace(
        /<svg\b[\s\S]*?<\/svg>/gi,
        ' '
      );
      const haystack = [
        shortId,
        rawShortId,
        (task.id ?? '').toLowerCase(),
        promptWithoutSvg.toLowerCase(),
        (task.shortAnswer ?? '').toLowerCase(),
        (task.topic ?? '').toLowerCase(),
        getTaskSubtopic(task).toLowerCase(),
        (task.course ?? '').toLowerCase(),
        ...(task.extraCourses ?? []).map((c) => c.toLowerCase()),
      ].join('\n');

      return { task, haystack };
    });
  }, [searchablePool, builtinAllTasks]);

  // Instanser av inbyggda uppgiftsmallar i vald kurs (för täckningsmatrisen)
  const builtinCourseTasks = useMemo(
    () => builtinAllTasks.filter((t) => t.course === activeCourse),
    [builtinAllTasks, activeCourse]
  );

  // Kvalitetsstatistik för snabbfiltren i vald kurs
  const qualityCounts = useMemo(() => {
    let missingShortAnswer = 0;
    let missingHint = 0;
    let autoSubtopic = 0;
    let missingGrading = 0;

    for (const t of sharedTasks) {
      const clean = normalizeTask(t);
      if (!clean.shortAnswer || !clean.shortAnswer.trim()) {
        missingShortAnswer++;
      }
      if (!t.hint || !t.hint.trim()) {
        missingHint++;
      }
      if (!t.subtopic || !t.subtopic.trim()) {
        autoSubtopic++;
      }
      if (!clean.grading || !clean.grading.trim()) {
        missingGrading++;
      }
    }

    return {
      missingShortAnswer,
      missingHint,
      autoSubtopic,
      missingGrading,
    };
  }, [sharedTasks]);

  // Matcha valda koder i Provbyggaren skiftlägesokänsligt och i exakt vald ordning
  const examSetTasks = useMemo(() => {
    const byShortId = new Map<string, MathTask>();
    for (const t of searchablePool) {
      byShortId.set(normalizeShortIdLookup(formatTaskShortId(t)), t);
      byShortId.set(normalizeShortIdLookup(formatTaskShortId(t.id)), t);
      byShortId.set(normalizeShortIdLookup(t.id), t);
    }
    return examSetIds
      .map((sid) => byShortId.get(normalizeShortIdLookup(sid)))
      .filter((t): t is MathTask => Boolean(t));
  }, [examSetIds, searchablePool]);

  // Uppslagstabell för vilken plats (1-indexerat) en uppgift har i aktuellt prov
  const examPositionByTaskId = useMemo(() => {
    const map = new Map<string, number>();
    examSetTasks.forEach((t, idx) => {
      map.set(t.id, idx + 1);
    });
    return map;
  }, [examSetTasks]);

  const examSetNormalizedKeySet = useMemo(() => {
    const set = new Set<string>();
    for (const sid of examSetIds) {
      set.add(normalizeShortIdLookup(sid));
    }
    for (const t of examSetTasks) {
      set.add(normalizeShortIdLookup(formatTaskShortId(t)));
      set.add(normalizeShortIdLookup(formatTaskShortId(t.id)));
      set.add(normalizeShortIdLookup(t.id));
    }
    return set;
  }, [examSetIds, examSetTasks]);

  const isTaskInExamSet = (task: MathTask): boolean => {
    return (
      examPositionByTaskId.has(task.id) ||
      examSetNormalizedKeySet.has(
        normalizeShortIdLookup(formatTaskShortId(task))
      ) ||
      examSetNormalizedKeySet.has(
        normalizeShortIdLookup(formatTaskShortId(task.id))
      ) ||
      examSetNormalizedKeySet.has(normalizeShortIdLookup(task.id))
    );
  };

  // ==========================================================================
  // PROVBYGGARENS EGNA URVALSFILTER (KURS, OMRÅDE, MOMENT, DELPROV)
  // ==========================================================================

  const builderCourseTasks = useMemo(() => {
    return searchablePool.filter((t) =>
      taskMatchesCourse(
        {
          course: t.course || DEFAULT_COURSE,
          extraCourses: t.extraCourses,
        },
        builderCourse
      )
    );
  }, [searchablePool, builderCourse]);

  const builderAvailableSubtopics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of builderCourseTasks) {
      if (builderTopic !== 'ALL' && t.topic !== builderTopic) continue;
      const st = getTaskSubtopic(t, builderCourse);
      if (!st) continue;
      counts.set(st, (counts.get(st) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, 'sv'));
  }, [builderCourseTasks, builderTopic, builderCourse]);

  const builderFilteredPool = useMemo(() => {
    return builderCourseTasks.filter((t) => {
      if (builderOnlyExamBank && !t.isExamOnly) return false;
      if (builderTopic !== 'ALL' && t.topic !== builderTopic) return false;
      if (
        builderSubtopic !== 'ALL' &&
        getTaskSubtopic(t, builderCourse) !== builderSubtopic
      ) {
        return false;
      }
      if (builderPart !== 'ALL' && normalizeExamPart(t.part) !== builderPart) {
        return false;
      }
      return true;
    });
  }, [
    builderCourseTasks,
    builderOnlyExamBank,
    builderTopic,
    builderSubtopic,
    builderPart,
    builderCourse,
  ]);

  const builderAvailableLevelCounts = useMemo(() => {
    let e = 0;
    let c = 0;
    let a = 0;
    for (const t of builderFilteredPool) {
      if (
        !replaceExistingSet &&
        examSetNormalizedKeySet.has(
          normalizeShortIdLookup(formatTaskShortId(t))
        )
      ) {
        continue;
      }
      if (t.level === 'E') e++;
      else if (t.level === 'C') c++;
      else if (t.level === 'A') a++;
    }
    return { e, c, a, total: e + c + a };
  }, [builderFilteredPool, examSetNormalizedKeySet, replaceExistingSet]);

  const builderSelectionSummary = useMemo(() => {
    const parts: string[] = [builderCourseDef.shortTitle];
    if (builderTopic !== 'ALL') {
      parts.push(getTopicDisplayLabel(builderCourse, builderTopic));
    }
    if (builderSubtopic !== 'ALL') {
      parts.push(builderSubtopic);
    }
    if (builderPart !== 'ALL') {
      parts.push(builderPart);
    }
    return parts.join(' → ');
  }, [
    builderCourseDef.shortTitle,
    builderCourse,
    builderTopic,
    builderSubtopic,
    builderPart,
  ]);

  const examSetTotals = useMemo(() => {
    let e = 0;
    let c = 0;
    let a = 0;
    for (const t of examSetTasks) {
      const clean = normalizeTask(t);
      e += clean.points.e;
      c += clean.points.c;
      a += clean.points.a;
    }
    return {
      e,
      c,
      a,
      ca: c + a,
      total: e + c + a,
    };
  }, [examSetTasks]);

  const suggestedGradeMatrix = useMemo(
    () =>
      calculateSuggestedGradeMatrix(
        examSetTotals.e,
        examSetTotals.c,
        examSetTotals.a
      ),
    [examSetTotals.e, examSetTotals.c, examSetTotals.a]
  );

  const effectiveGradeMatrix = useMemo(
    () =>
      suggestedGradeMatrix.map((row) => ({
        ...row,
        ...(gradeOverrides[row.grade] ?? {}),
      })),
    [suggestedGradeMatrix, gradeOverrides]
  );

  const hasGradeOverrides = Object.keys(gradeOverrides).length > 0;

  const handleUpdateGradeThreshold = (
    grade: ExamGradeStep,
    field: 'totalMin' | 'caMin' | 'aMin',
    rawValue: number
  ) => {
    const maxAllowed =
      field === 'totalMin'
        ? examSetTotals.total
        : field === 'caMin'
          ? examSetTotals.ca
          : examSetTotals.a;
    const clamped = Math.min(
      maxAllowed,
      Math.max(0, Math.round(Number(rawValue) || 0))
    );
    setGradeOverrides((prev) => ({
      ...prev,
      [grade]: {
        ...(prev[grade] ?? {}),
        [field]: clamped,
      },
    }));
  };

  const handleToggleExamSet = (task: MathTask) => {
    const sid = formatTaskShortId(task);
    const normSid = normalizeShortIdLookup(sid);
    const normLegacy = normalizeShortIdLookup(formatTaskShortId(task.id));
    const normRawId = normalizeShortIdLookup(task.id);

    setRandomSetFeedback(null);
    setExamBuilderNotice(null);
    setPublishedExamResult(null);
    setGradeOverrides({});
    setExamSetIds((prev) => {
      const exists = prev.some((id) => {
        const norm = normalizeShortIdLookup(id);
        return norm === normSid || norm === normLegacy || norm === normRawId;
      });
      if (exists) {
        return prev.filter((id) => {
          const norm = normalizeShortIdLookup(id);
          return norm !== normSid && norm !== normLegacy && norm !== normRawId;
        });
      }
      return [...prev, sid];
    });
  };

  const handleMoveExamSetItem = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= examSetIds.length) return;
    setExamSetIds((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const handleCopyShareUrl = () => {
    if (examSetIds.length === 0) return;
    const shareUrl = buildShareableSetUrl(
      examSetIds,
      examSetTitle,
      lockSetAnswers
    );
    navigator.clipboard?.writeText(shareUrl);
    setCopiedShareUrl(true);
    setTimeout(() => setCopiedShareUrl(false), 2200);
  };

  const handlePublishExamCode = async () => {
    if (!isUnlocked || examSetIds.length === 0) return;
    setPublishingExamCode(true);
    setErrorMsg('');
    try {
      const defaultTitle =
        builderTopic !== 'ALL'
          ? `Prov – ${builderCourseDef.shortTitle} (${getTopicDisplayLabel(builderCourse, builderTopic)})`
          : `Prov – ${builderCourseDef.shortTitle}`;

          const created = await publishExamSet(
            {
              title: examSetTitle.trim() || defaultTitle,
              course: builderCourse,
              shortIds: examSetIds,
              durationMinutes: examDurationMinutes,
              calculatorMode: examCalcMode,
              lockAnswers: true,
              createdBy: teacherAuth?.teacherName,
            },
            teacherPin
          );
      setPublishedExamResult(created);
      setPublishedExamSets((prev) => [
        created,
        ...prev.filter((item) => item.code !== created.code),
      ]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Kunde inte publicera provkod.'
      );
    } finally {
      setPublishingExamCode(false);
    }
  };

  const handleCopyExamCode = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedExamCode(code);
    setTimeout(() => setCopiedExamCode(null), 2200);
  };

  const handleCopyExamSimUrl = (code: string) => {
    const url = buildShareableExamCodeUrl(code);
    navigator.clipboard?.writeText(url);
    setCopiedExamSimLink(code);
    setTimeout(() => setCopiedExamSimLink(null), 2200);
  };

  const handleDeletePublishedExam = async (code: string) => {
    if (!isUnlocked) return;
    setDeletingExamCode(code);
    setErrorMsg('');
    try {
      await deleteExamSet(code, teacherPin);
      setPublishedExamSets((prev) => prev.filter((item) => item.code !== code));
      if (publishedExamResult?.code === code) {
        setPublishedExamResult(null);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Kunde inte ta bort provkod.'
      );
    } finally {
      setDeletingExamCode(null);
    }
  };

  const handleLoadExamIntoBuilder = (item: PublishedExamSet) => {
    const matchingCourse = COURSE_CATALOG.find((c) => c.id === item.course);
    if (matchingCourse) {
      setBuilderCourse(matchingCourse.id);
      setBuilderTopic('ALL');
      setBuilderSubtopic('ALL');
      setBuilderPart('ALL');
    }

    setExamSetIds([...item.shortIds]);
    setExamSetTitle(item.title || '');
    setExamDurationMinutes(item.durationMinutes || 90);
    setExamCalcMode(item.calculatorMode || 'auto');
    setLockSetAnswers(item.lockAnswers ?? true);
    setPublishedExamResult(null);
    setGradeOverrides({});
    setRandomSetFeedback(null);
    setExamBuilderNotice({
      text: `Laddade in provet "${item.title || item.code}" (${item.shortIds.length} uppgifter) i provbyggaren för redigering.`,
      variant: 'info',
    });
    examBuilderSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleCreateParallelExam = (item: PublishedExamSet) => {
    const byShortId = new Map<string, MathTask>();
    for (const t of searchablePool) {
      byShortId.set(normalizeShortIdLookup(formatTaskShortId(t)), t);
      byShortId.set(normalizeShortIdLookup(formatTaskShortId(t.id)), t);
      byShortId.set(normalizeShortIdLookup(t.id), t);
    }

    const usedShortIds = new Set<string>(
      item.shortIds.map((id) => normalizeShortIdLookup(id))
    );
    const nextShortIds: string[] = [];
    let swappedCount = 0;
    const keptNumbers: number[] = [];

    item.shortIds.forEach((origSid, index) => {
      const origTask = byShortId.get(normalizeShortIdLookup(origSid));
      if (!origTask) {
        nextShortIds.push(origSid);
        keptNumbers.push(index + 1);
        return;
      }

      const cleanOrig = normalizeTask(origTask);
      const origCourse = item.course || origTask.course || activeCourse;
      const origSubtopic = getTaskSubtopic(origTask, origCourse);
      const origLevel = cleanOrig.level;
      const origPart = normalizeExamPart(origTask.part);

      const unusedCandidates = searchablePool.filter(
        (cand) =>
          !usedShortIds.has(normalizeShortIdLookup(formatTaskShortId(cand))) &&
          !usedShortIds.has(normalizeShortIdLookup(formatTaskShortId(cand.id)))
      );

      // Prioritet 1: Samma kurs, samma moment, samma E/C/A-nivå och samma delprov
      const exactCourseAndPart = unusedCandidates.filter(
        (cand) =>
          taskMatchesCourse(
            {
              course: cand.course || DEFAULT_COURSE,
              extraCourses: cand.extraCourses,
            },
            origCourse
          ) &&
          getTaskSubtopic(cand, origCourse) === origSubtopic &&
          normalizeTask(cand).level === origLevel &&
          normalizeExamPart(cand.part) === origPart
      );

      // Prioritet 2: Samma kurs, samma moment och samma E/C/A-nivå (valfritt delprov)
      const exactCourseSubtopicLevel =
        exactCourseAndPart.length > 0
          ? exactCourseAndPart
          : unusedCandidates.filter(
              (cand) =>
                taskMatchesCourse(
                  {
                    course: cand.course || DEFAULT_COURSE,
                    extraCourses: cand.extraCourses,
                  },
                  origCourse
                ) &&
                getTaskSubtopic(cand, origCourse) === origSubtopic &&
                normalizeTask(cand).level === origLevel
            );

      // Prioritet 3: Samma moment och samma E/C/A-nivå i hela banken
      const anyCourseSubtopicLevel =
        exactCourseSubtopicLevel.length > 0
          ? exactCourseSubtopicLevel
          : unusedCandidates.filter(
              (cand) =>
                getTaskSubtopic(cand, origCourse) === origSubtopic &&
                normalizeTask(cand).level === origLevel
            );

      if (anyCourseSubtopicLevel.length > 0) {
        const [replacement] = pickRandomTasks(anyCourseSubtopicLevel, 1);
        const repSid = formatTaskShortId(replacement);
        usedShortIds.add(normalizeShortIdLookup(repSid));
        usedShortIds.add(
          normalizeShortIdLookup(formatTaskShortId(replacement.id))
        );
        nextShortIds.push(repSid);
        swappedCount++;
      } else {
        nextShortIds.push(origSid);
        keptNumbers.push(index + 1);
      }
    });

    const matchingCourse = COURSE_CATALOG.find((c) => c.id === item.course);
    if (matchingCourse) {
      setBuilderCourse(matchingCourse.id);
    }

    setExamSetIds(nextShortIds);
    setExamSetTitle(
      buildParallelExamTitle(
        item.title,
        item.course || activeCourseDef.shortTitle
      )
    );
    setExamDurationMinutes(item.durationMinutes || 90);
    setExamCalcMode(item.calculatorMode || 'auto');
    setLockSetAnswers(true);
    setPublishedExamResult(null);
    setGradeOverrides({});
    setRandomSetFeedback(null);

    if (keptNumbers.length === 0) {
      setExamBuilderNotice({
        text: `Skapade parallellprov (B-prov) med ${swappedCount} nya uppgifter som matchar ursprungsprovets moment och E/C/A-nivå.`,
        variant: 'info',
      });
    } else {
      setExamBuilderNotice({
        text: `Skapade parallellprov: ${swappedCount} av ${item.shortIds.length} uppgifter byttes ut mot nya med samma moment och E/C/A-nivå. Uppgift ${keptNumbers.join(', ')} behölls eftersom det saknas fler oanvända uppgifter i banken för just det momentet och nivån.`,
        variant: 'warning',
      });
    }

    examBuilderSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleCopyFilterTrainingUrl = () => {
    const url = buildShareableTrainingUrl({
      course: activeCourse,
      part: partFilter === 'ALL' ? 'Alla' : partFilter,
      topic: topicFilter === 'ALL' ? 'Alla' : topicFilter,
      subtopic: subtopicFilter === 'ALL' ? 'Alla' : subtopicFilter,
      level: levelFilter,
    });
    navigator.clipboard?.writeText(url);
    setCopiedTrainingUrl(true);
    setTimeout(() => setCopiedTrainingUrl(false), 2400);
  };

  const handleInspectReportedTask = (rep: TaskReport) => {
    const repAny = rep as TaskReport & {
      task_id?: string;
      task_prompt?: string | null;
    };
    const normShort = normalizeShortIdLookup(rep.short_id);
    const suffixOnly = normShort.includes('-')
      ? normShort.split('-').pop() || normShort
      : normShort;
    const normPrompt = repAny.task_prompt
      ? normalizePromptKey(repAny.task_prompt)
      : '';

    const matchedEntry = searchableIndex.find(({ task }) => {
      if (repAny.task_id && task.id === repAny.task_id) return true;
      const taskShort = normalizeShortIdLookup(formatTaskShortId(task));
      const taskIdShort = normalizeShortIdLookup(formatTaskShortId(task.id));
      if (
        taskShort === normShort ||
        taskIdShort === normShort ||
        (suffixOnly.length >= 4 &&
          (taskShort.endsWith(suffixOnly) || taskIdShort.endsWith(suffixOnly)))
      ) {
        return true;
      }
      if (
        normPrompt &&
        normalizePromptKey(normalizeTask(task).prompt ?? '') === normPrompt
      ) {
        return true;
      }
      return false;
    });

    if (matchedEntry) {
      setShowOnlyExamTasksInBank(false);
      setVisibilityFilter('ALL');
      setSearchQuery(formatTaskShortId(matchedEntry.task));
      setQualityFilter('ALL');
      setVisibleLimit(25);
      taskListSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    // Uppgiften finns inte i databasen (t.ex. slumpad mall eller borttagen uppgift)
    if (repAny.task_prompt) {
      setMarkdownInput(
        [
          `### Uppgift 1 | Delprov B | ${rep.topic} | Nivå E (1 E)`,
          '',
          repAny.task_prompt,
          '',
          rep.task_short_answer ? `Kortfacit: ${rep.task_short_answer}` : '',
          'Lösning: ',
        ]
          .filter(Boolean)
          .join('\n')
      );
      setStatusMsg(
        `Uppgift ${rep.short_id} var en dynamiskt genererad elevuppgift som inte låg sparad i databasen – uppgiftstexten laddades in i editorn nedan.`
      );
      creatorStudioSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else {
      setErrorMsg(
        `Uppgift ${rep.short_id} kommer från en äldre felrapport utan sparad frågetext och finns inte längre i databasen. Klicka på "Åtgärdad" för att rensa rapporten.`
      );
    }
  };

  const handleResolveReport = async (reportId: string) => {
    setResolvingReportId(reportId);
    try {
      await deleteTaskReport(reportId);
      setTaskReports((prev) => prev.filter((r) => r.id !== reportId));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Kunde inte ta bort felrapporten.'
      );
    } finally {
      setResolvingReportId(null);
    }
  };

  // Täckningsmatris: antal E-, C- och A-uppgifter per ämnesområde & moment i vald kurs
  const coverageStats = useMemo(() => {
    const visibilityFilteredShared = sharedTasks.filter((t) => {
      if (visibilityFilter === 'EXAM_ONLY') return Boolean(t.isExamOnly);
      if (visibilityFilter === 'STUDENT_VISIBLE') return !t.isExamOnly;
      return true;
    });

    const basePool =
      includeBuiltinInCoverage && visibilityFilter !== 'EXAM_ONLY'
        ? [...visibilityFilteredShared, ...builtinCourseTasks]
        : visibilityFilteredShared;

    const partFilteredPool =
      coveragePartFilter === 'ALL'
        ? basePool
        : basePool.filter(
            (t) => normalizeExamPart(t.part) === coveragePartFilter
          );

    return activeCourseDef.topics.map((topic) => {
      const matching = partFilteredPool.filter((t) => t.topic === topic.title);
      const subtopicNames = getSubtopicsForTopic(
        topic.title,
        activeCourse,
        matching
      );

      const subtopics = subtopicNames.map((stName) => {
        const stTasks = matching.filter(
          (t) => getTaskSubtopic(t, activeCourse) === stName
        );
        return {
          name: stName,
          e: stTasks.filter((t) => t.level === 'E').length,
          c: stTasks.filter((t) => t.level === 'C').length,
          a: stTasks.filter((t) => t.level === 'A').length,
          total: stTasks.length,
        };
      });

      return {
        topic: topic.title,
        e: matching.filter((t) => t.level === 'E').length,
        c: matching.filter((t) => t.level === 'C').length,
        a: matching.filter((t) => t.level === 'A').length,
        total: matching.length,
        subtopics,
      };
    });
  }, [
    activeCourseDef,
    activeCourse,
    sharedTasks,
    visibilityFilter,
    builtinCourseTasks,
    coveragePartFilter,
    includeBuiltinInCoverage,
  ]);

  const coverageTotals = useMemo(() => {
    return coverageStats.reduce(
      (acc, row) => ({
        e: acc.e + row.e,
        c: acc.c + row.c,
        a: acc.a + row.a,
        total: acc.total + row.total,
      }),
      { e: 0, c: 0, a: 0, total: 0 }
    );
  }, [coverageStats]);

  const allCoverageTopicsExpanded = useMemo(
    () =>
      coverageStats.length > 0 &&
      coverageStats.every((row) => Boolean(expandedCoverageTopics[row.topic])),
    [coverageStats, expandedCoverageTopics]
  );

  const toggleAllCoverageTopics = () => {
    if (allCoverageTopicsExpanded) {
      setExpandedCoverageTopics({});
    } else {
      const next: Record<string, boolean> = {};
      for (const row of coverageStats) {
        next[row.topic] = true;
      }
      setExpandedCoverageTopics(next);
    }
  };

  const handleSelectCoverageCell = (
    topicTitle: string,
    subtopicName?: string,
    level?: 'E' | 'C' | 'A'
  ) => {
    setShowOnlyExamTasksInBank(false);
    setSearchQuery('');
    setQualityFilter('ALL');
    setPartFilter(coveragePartFilter);
    setTopicFilter(topicTitle);
    setSubtopicFilter(subtopicName ?? 'ALL');
    setLevelFilter(level ?? 'Alla');
    setVisibleLimit(25);
    taskListSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const maxCourseVisits = useMemo(() => {
    if (!visitStats?.byCourse?.length) return 0;
    return Math.max(...visitStats.byCourse.map((c) => c.totalVisits));
  }, [visitStats]);

  const maxClassVisits = useMemo(() => {
    if (!visitStats?.byClass?.length) return 0;
    return Math.max(...visitStats.byClass.map((c) => c.totalVisits));
  }, [visitStats]);

  // Tillgängliga moment utifrån valt synlighetsfilter och ämnesområde
  const availableSubtopics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of sharedTasks) {
      if (visibilityFilter === 'EXAM_ONLY' && !t.isExamOnly) continue;
      if (visibilityFilter === 'STUDENT_VISIBLE' && t.isExamOnly) continue;
      if (topicFilter !== 'ALL' && t.topic !== topicFilter) continue;
      const st = getTaskSubtopic(t, activeCourse);
      if (!st) continue;
      counts.set(st, (counts.get(st) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, 'sv'));
  }, [sharedTasks, visibilityFilter, topicFilter, activeCourse]);

  // Sökning på kurs-ID (Ma1c-80HOX), kort-ID (#80HOX), databas-ID eller fritext samt filter
  const trimmedSearch = deferredSearchQuery.trim();
  const isSearching = trimmedSearch.length > 0;

  const examOnlyCount = useMemo(
    () => sharedTasks.filter((t) => Boolean(t.isExamOnly)).length,
    [sharedTasks]
  );
  const totalExamOnlyCount = useMemo(
    () => searchablePool.filter((t) => Boolean(t.isExamOnly)).length,
    [searchablePool]
  );
  const studentVisibleCount = sharedTasks.length - examOnlyCount;

  const filteredTasks = useMemo(() => {
    if (showOnlyExamTasksInBank && examSetTasks.length > 0) {
      return examSetTasks;
    }

    if (isSearching) {
      const rawQuery = trimmedSearch.toLowerCase();
      const cleanedIdQuery = trimmedSearch.replace(/^#/, '').toLowerCase();

      return searchableIndex
        .filter(({ task, haystack }) => {
          if (visibilityFilter === 'EXAM_ONLY' && !task.isExamOnly) {
            return false;
          }
          if (visibilityFilter === 'STUDENT_VISIBLE' && task.isExamOnly) {
            return false;
          }
          return (
            haystack.includes(rawQuery) ||
            (cleanedIdQuery.length > 0 && haystack.includes(cleanedIdQuery))
          );
        })
        .map(({ task }) => task);
    }

    const allowedLevels =
      levelFilter === 'Alla' ? null : levelFilter.split(',');

    return sharedTasks.filter((t) => {
      if (visibilityFilter === 'EXAM_ONLY' && !t.isExamOnly) {
        return false;
      }
      if (visibilityFilter === 'STUDENT_VISIBLE' && t.isExamOnly) {
        return false;
      }
      if (qualityFilter !== 'ALL') {
        const clean = normalizeTask(t);
        if (
          qualityFilter === 'MISSING_SHORT_ANSWER' &&
          Boolean(clean.shortAnswer && clean.shortAnswer.trim())
        ) {
          return false;
        }
        if (
          qualityFilter === 'MISSING_HINT' &&
          Boolean(t.hint && t.hint.trim())
        ) {
          return false;
        }
        if (
          qualityFilter === 'AUTO_SUBTOPIC' &&
          Boolean(t.subtopic && t.subtopic.trim())
        ) {
          return false;
        }
        if (
          qualityFilter === 'MISSING_GRADING' &&
          Boolean(clean.grading && clean.grading.trim())
        ) {
          return false;
        }
      }

      if (partFilter !== 'ALL' && normalizeExamPart(t.part) !== partFilter) {
        return false;
      }
      if (topicFilter !== 'ALL' && t.topic !== topicFilter) return false;
      if (
        subtopicFilter !== 'ALL' &&
        getTaskSubtopic(t, activeCourse) !== subtopicFilter
      ) {
        return false;
      }
      if (allowedLevels && !allowedLevels.includes(t.level)) {
        return false;
      }
      return true;
    });
  }, [
    showOnlyExamTasksInBank,
    examSetTasks,
    isSearching,
    trimmedSearch,
    searchableIndex,
    visibilityFilter,
    sharedTasks,
    qualityFilter,
    partFilter,
    topicFilter,
    subtopicFilter,
    levelFilter,
    activeCourse,
  ]);

  const activeFilterSummary = useMemo(() => {
    if (isSearching) {
      return `sökning "${trimmedSearch}"`;
    }
    const parts: string[] = [activeCourseDef.shortTitle];
    if (qualityFilter === 'MISSING_SHORT_ANSWER') {
      parts.push('Saknar kortfacit');
    } else if (qualityFilter === 'MISSING_HINT') {
      parts.push('Saknar ledtråd');
    } else if (qualityFilter === 'AUTO_SUBTOPIC') {
      parts.push('Endast auto-moment');
    } else if (qualityFilter === 'MISSING_GRADING') {
      parts.push('Saknar bedömning');
    }
    if (partFilter !== 'ALL') {
      parts.push(partFilter);
    }
    if (topicFilter !== 'ALL') {
      parts.push(getTopicDisplayLabel(activeCourse, topicFilter));
    }
    if (subtopicFilter !== 'ALL') {
      parts.push(subtopicFilter);
    }
    if (levelFilter !== 'Alla') {
      parts.push(formatLevelFilterLabel(levelFilter));
    }
    return parts.join(' → ');
  }, [
    isSearching,
    trimmedSearch,
    activeCourseDef.shortTitle,
    activeCourse,
    qualityFilter,
    partFilter,
    topicFilter,
    subtopicFilter,
    levelFilter,
  ]);

  const handleRandomizeForBuilder = () => {
    const reqE = Math.max(0, Math.min(30, Number(randomCountE) || 0));
    const reqC = Math.max(0, Math.min(30, Number(randomCountC) || 0));
    const reqA = Math.max(0, Math.min(30, Number(randomCountA) || 0));

    if (reqE + reqC + reqA === 0) {
      setRandomSetFeedback({
        text: 'Ange minst 1 uppgift (E, C eller A) att slumpa fram.',
        partial: true,
      });
      return;
    }

    const baseIds = replaceExistingSet ? [] : examSetIds;
    const excluded = new Set(
      baseIds.map((id) => normalizeShortIdLookup(id))
    );
    const eligiblePool = builderFilteredPool.filter(
      (t) =>
        !excluded.has(normalizeShortIdLookup(formatTaskShortId(t))) &&
        !excluded.has(normalizeShortIdLookup(formatTaskShortId(t.id)))
    );

    const pickedE = pickRandomTasks(
      eligiblePool.filter((t) => t.level === 'E'),
      reqE
    );
    const pickedC = pickRandomTasks(
      eligiblePool.filter((t) => t.level === 'C'),
      reqC
    );
    const pickedA = pickRandomTasks(
      eligiblePool.filter((t) => t.level === 'A'),
      reqA
    );

    const combined = [...pickedE, ...pickedC, ...pickedA];

    if (combined.length === 0) {
      setRandomSetFeedback({
        text: `Inga nya uppgifter hittades för ${builderSelectionSummary} på valda nivåer (eller så ligger alla redan i provet).`,
        partial: true,
      });
      return;
    }

    const newIds = combined.map((t) => formatTaskShortId(t));
    setExamSetIds([...baseIds, ...newIds]);
    setExamBuilderNotice(null);
    setPublishedExamResult(null);
    setGradeOverrides({});

    const gotShort =
      pickedE.length < reqE ||
      pickedC.length < reqC ||
      pickedA.length < reqA;

    const breakdownText = `${pickedE.length} E, ${pickedC.length} C, ${pickedA.length} A`;
    setRandomSetFeedback({
      text: gotShort
        ? `${replaceExistingSet ? 'Skapade prov med' : 'Lade till'} ${combined.length} uppgift(er) (${breakdownText}) från ${builderSelectionSummary} – det fanns inte fler tillgängliga uppgifter på alla begärda nivåer.`
        : `${replaceExistingSet ? 'Skapade prov med' : 'Lade till'} ${combined.length} slumpade uppgifter (${breakdownText}) från ${builderSelectionSummary}.`,
      partial: gotShort,
    });
  };

  // Begränsa antalet renderade kort även under sökning så KaTeX inte fryser webbläsaren
  const displayedTasks = useMemo(
    () => filteredTasks.slice(0, visibleLimit),
    [filteredTasks, visibleLimit]
  );

  // Hjälpfunktioner för batch-markering och massredigering
  const selectedIdSet = useMemo(
    () => new Set(selectedTaskIds),
    [selectedTaskIds]
  );

  const allDisplayedSelected = useMemo(
    () =>
      displayedTasks.length > 0 &&
      displayedTasks.every((t) => selectedIdSet.has(t.id)),
    [displayedTasks, selectedIdSet]
  );

  const handleToggleSelectTask = (taskId: string) => {
    setSelectedTaskIds((prev) =>
      prev.includes(taskId)
        ? prev.filter((id) => id !== taskId)
        : [...prev, taskId]
    );
  };

  const handleToggleSelectAllDisplayed = () => {
    if (allDisplayedSelected) {
      const displayedIds = new Set(displayedTasks.map((t) => t.id));
      setSelectedTaskIds((prev) => prev.filter((id) => !displayedIds.has(id)));
    } else {
      setSelectedTaskIds((prev) => {
        const next = new Set(prev);
        for (const t of displayedTasks) {
          next.add(t.id);
        }
        return Array.from(next);
      });
    }
  };

  const effectiveBatchCourse: CourseName =
    batchCourse === 'NO_CHANGE' ? activeCourse : batchCourse;

  const effectiveBatchCourseDef = useMemo(
    () =>
      COURSE_CATALOG.find((c) => c.id === effectiveBatchCourse) ??
      activeCourseDef,
    [effectiveBatchCourse, activeCourseDef]
  );

  const batchAvailableSubtopics = useMemo(() => {
    if (batchTopic === 'NO_CHANGE') return [];
    const matchingInCourse = searchablePool.filter(
      (t) =>
        taskMatchesCourse(
          {
            course: t.course || DEFAULT_COURSE,
            extraCourses: t.extraCourses,
          },
          effectiveBatchCourse
        ) && t.topic === batchTopic
    );
    return getSubtopicsForTopic(
      batchTopic,
      effectiveBatchCourse,
      matchingInCourse
    );
  }, [batchTopic, searchablePool, effectiveBatchCourse]);

  const hasBatchChanges =
    batchCourse !== 'NO_CHANGE' ||
    batchPart !== 'NO_CHANGE' ||
    batchTopic !== 'NO_CHANGE' ||
    batchSubtopic !== 'NO_CHANGE' ||
    batchCustomSubtopic.trim().length > 0 ||
    batchVisibility !== 'NO_CHANGE' ||
    (batchExtraCourseAction !== 'NO_CHANGE' &&
      Boolean(batchExtraCourseTarget));

  const handleApplyBatchUpdate = async () => {
    if (!isUnlocked || selectedTaskIds.length === 0 || !hasBatchChanges) return;

    const targetMap = new Map<string, MathTask>();
    for (const t of searchablePool) {
      if (selectedIdSet.has(t.id)) {
        targetMap.set(t.id, t);
      }
    }

    const tasksToUpdate: MathTask[] = [];
    const resolvedNewSubtopic =
      batchSubtopic === '__CUSTOM__'
        ? batchCustomSubtopic.trim()
        : batchSubtopic !== 'NO_CHANGE'
          ? batchSubtopic
          : undefined;

    for (const orig of targetMap.values()) {
      const nextCourse =
        batchCourse !== 'NO_CHANGE' ? batchCourse : orig.course || activeCourse;
      const nextPart = batchPart !== 'NO_CHANGE' ? batchPart : orig.part;
      const nextTopic = batchTopic !== 'NO_CHANGE' ? batchTopic : orig.topic;
      const nextSubtopic =
        resolvedNewSubtopic !== undefined ? resolvedNewSubtopic : orig.subtopic;
      const nextExamOnly =
        batchVisibility === 'EXAM_ONLY'
          ? true
          : batchVisibility === 'STUDENT_VISIBLE'
            ? false
            : orig.isExamOnly;

            let nextExtraCourses: CourseName[] = Array.isArray(orig.extraCourses)
            ? orig.extraCourses.filter((c) => c !== nextCourse)
            : [];
          if (batchExtraCourseAction === 'ADD' && batchExtraCourseTarget) {
            if (
              batchExtraCourseTarget !== nextCourse &&
              !nextExtraCourses.includes(batchExtraCourseTarget)
            ) {
              nextExtraCourses = [...nextExtraCourses, batchExtraCourseTarget];
            }
          } else if (
            batchExtraCourseAction === 'REMOVE' &&
            batchExtraCourseTarget
          ) {
            nextExtraCourses = nextExtraCourses.filter(
              (c) => c !== batchExtraCourseTarget
            );
          }
    
          const shouldIncludeExtraCourses =
            batchExtraCourseAction !== 'NO_CHANGE' ||
            batchCourse !== 'NO_CHANGE' ||
            Array.isArray(orig.extraCourses);
    
          const updated: MathTask = {
            ...orig,
            course: nextCourse,
            ...(shouldIncludeExtraCourses
              ? { extraCourses: nextExtraCourses }
              : {}),
            part: nextPart,
            topic: nextTopic,
            isExamOnly: Boolean(nextExamOnly),
            ...(nextSubtopic ? { subtopic: nextSubtopic } : {}),
            ...(batchPart === 'Delprov A'
            ? { calculatorAllowed: false }
            : batchPart === 'Delprov B' || batchPart === 'Delprov C'
              ? { calculatorAllowed: true }
              : {}),
          };
          tasksToUpdate.push(updated);
        }
    
        if (tasksToUpdate.length === 0) return;
    
        setBatchSaving(true);
        setErrorMsg('');
        setStatusMsg('');
        try {
          const updatedAll = await saveTasksToCloud(tasksToUpdate, teacherPin);
          onTasksUpdated(updatedAll);
          setSelectedTaskIds([]);
          setBatchCourse('NO_CHANGE');
          setBatchPart('NO_CHANGE');
          setBatchTopic('NO_CHANGE');
          setBatchSubtopic('NO_CHANGE');
          setBatchCustomSubtopic('');
          setBatchVisibility('NO_CHANGE');
          setBatchExtraCourseAction('NO_CHANGE');
          setBatchExtraCourseTarget('');
      setStatusMsg(
        `Massuppdaterade ${tasksToUpdate.length} uppgift(er) i Supabase!`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Kunde inte spara massuppdateringen i Supabase.'
      );
    } finally {
      setBatchSaving(false);
    }
  };

  const handleToggleExamOnlySingle = async (task: MathTask) => {
    if (!isUnlocked) return;
    const nextExamOnly = !Boolean(task.isExamOnly);
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const updatedTask: MathTask = {
        ...task,
        isExamOnly: nextExamOnly,
      };
      const updatedList = await saveTasksToCloud([updatedTask], teacherPin);
      onTasksUpdated(updatedList);
      setStatusMsg(
        nextExamOnly
          ? `Uppgift ${formatTaskShortId(task)} flyttades till provbanken (dold för elever).`
          : `Uppgift ${formatTaskShortId(task)} frisläpptes till eleverna i övningsbanken!`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Kunde inte ändra synlighet i Supabase.'
      );
    } finally {
      setBusy(false);
    }
  };
  const handleCopyMissingHintsPrompt = async () => {
    const missing = sharedTasks
      .filter((t) => !t.hint || !t.hint.trim())
      .slice(0, 10);

    if (missing.length === 0) {
      setStatusMsg('Alla uppgifter i den här kursen har redan en ledtråd!');
      return;
    }

    const itemsText = missing
      .map((t, i) => {
        const clean = normalizeTask(t);
        const sid = formatTaskShortId(t);
        return [
          `--- UPPGIFT ${i + 1} (${sid}) ---`,
          `Fråga: ${clean.prompt.trim()}`,
          clean.shortAnswer ? `Kortfacit: ${clean.shortAnswer.trim()}` : '',
          clean.solution ? `Lösning: ${clean.solution.trim()}` : '',
        ]
          .filter(Boolean)
          .join('\n');
      })
      .join('\n\n');

    const prompt = [
      `UPPDRAG: Skriv en kort, hjälpsam LEDTRÅD (1–2 meningar) till var och en av de ${missing.length} matematikuppgifterna nedan.`,
      '',
      'REGLER:',
      '- Ge en knuff i rätt riktning (t.ex. vilken formel, metod eller första steg eleven ska testa).',
      '- Avslöja INTE svaret eller hela uträkningen.',
      '- Använd KaTeX ($ ... $) för matematiska uttryck.',
      '- Svara i exakt detta format för varje uppgift (utan extra småprat):',
      '  #Uppgifts-ID: Ledtrådstext',
      '',
      itemsText,
    ].join('\n');

    const copied = await copyTextSafely(prompt);
    if (copied) {
      setStatusMsg(
        `AI-prompt med ${missing.length} uppgifter som saknar ledtråd kopierades till urklipp!`
      );
      setErrorMsg('');
    } else {
      setErrorMsg(
        'Webbläsaren blockerade automatisk kopiering till urklipp.'
      );
    }
  };

  const handleCreateAiParallelTask = async (task: MathTask) => {
    const shortId = formatTaskShortId(task);
    const taskCourse = task.course || activeCourse;
    const promptText = buildParallelTaskAiPrompt(task, activeCourse);

    const copied = await copyTextSafely(promptText);
    setTargetCourse(taskCourse);
    setParallelLaunchRequest({
      seq: Date.now(),
      sourceShortId: shortId,
      course: taskCourse,
    });

    setErrorMsg('');
    if (copied) {
      setStatusMsg(
        `AI-prompt för parallelluppgift till ${shortId} är kopierad! Klistra in i ChatGPT/Gemini, kopiera svaret och hämta in det i AI-studion nedan (förinställd på provbanken).`
      );
    } else {
      setErrorMsg(
        'Webbläsaren blockerade automatisk kopiering till urklipp. Öppna appen i en egen flik och försök igen.'
      );
    }

    setTimeout(() => {
      creatorStudioSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  };

  const loadTeacherCodes = async () => {
    if (!teacherPin) return;
    try {
      const list = await fetchTeacherCodes(teacherPin);
      setTeacherCodes(list);
    } catch {
      // Ignorera om inte admin
    }
    try {
      const logs = await fetchTeacherLoginLogs(teacherPin, 25);
      setTeacherLoginLogs(logs);
    } catch {
      // Ignorera om loggtabellen inte är skapad ännu
    }
  };

  const handleGenerateRandomTeacherCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 6; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    setNewTeacherCode(out);
  };

  const handleCreateTeacherCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !newTeacherName.trim() || !newTeacherCode.trim()) return;
    setCreatingTeacherCode(true);
    setErrorMsg('');
    try {
      const created = await createTeacherCode(
        {
          teacherName: newTeacherName,
          code: newTeacherCode,
          role: 'teacher',
          subject: newTeacherSubject,
        },
        teacherPin
      );
      setTeacherCodes((prev) => [...prev, created]);
      setNewTeacherName('');
      setNewTeacherCode('');
      setNewTeacherSubject(APP_SUBJECT);
      const subjectLabel =
        created.subject === 'all'
          ? 'Matematik & Fysik'
          : created.subject === 'fy'
            ? 'Fysik'
            : 'Matematik';
      setStatusMsg(
        `Skapade personlig lärarkod (${created.code}) för ${created.teacherName} (${subjectLabel}).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Kunde inte skapa lärarkod.'
      );
    } finally {
      setCreatingTeacherCode(false);
    }
  };

  const handleDeleteTeacherCode = async (id: string, name: string) => {
    if (!isAdmin) return;
    setDeletingTeacherCodeId(id);
    setErrorMsg('');
    try {
      await deleteTeacherCode(id, teacherPin);
      setTeacherCodes((prev) => prev.filter((item) => item.id !== id));
      setStatusMsg(`Tog bort lärarkoden för ${name}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Kunde inte ta bort lärarkoden.'
      );
    } finally {
      setDeletingTeacherCodeId(null);
    }
  };

  const handleCopyTeacherCode = (id: string, code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedTeacherCodeId(id);
    setTimeout(() => setCopiedTeacherCodeId(null), 2000);
  };

  const loadTermCodes = async () => {
    if (!teacherPin) return;
    try {
      const list = await fetchTermCodes(teacherPin);
      setTermCodes(list);
    } catch {
      // Ignorera om inte admin eller om tabellen saknas
    }
  };

  const handleGenerateRandomTermCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const prefix = newTermSubject === 'fy' ? 'FY' : 'MA';
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    setNewTermCode(`${prefix}-${suffix}`);
  };

  const handleCreateTermCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !newTermCode.trim() || !newTermClassName.trim()) return;
    setCreatingTermCode(true);
    setErrorMsg('');
    try {
      const created = await createTermCode(
        {
          code: newTermCode,
          subject: newTermSubject,
          className: newTermClassName,
          term: newTermLabel,
        },
        teacherPin
      );
      setTermCodes((prev) => [created, ...prev]);
      setNewTermCode('');
      setNewTermClassName('');
      setNewTermLabel('');
      setStatusMsg(
        `Skapade terminskod ${created.code} för klass ${created.className} (${created.subject === 'fy' ? 'Fysik' : 'Matematik'}).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Kunde inte skapa terminskod.'
      );
    } finally {
      setCreatingTermCode(false);
    }
  };

  const handleToggleTermCodeActive = async (tc: TermCodeRecord) => {
    if (!isAdmin) return;
    setTogglingTermCodeId(tc.id);
    setErrorMsg('');
    try {
      const nextActive = !tc.active;
      await setTermCodeActive(tc.id, nextActive, teacherPin);
      setTermCodes((prev) =>
        prev.map((item) =>
          item.id === tc.id ? { ...item, active: nextActive } : item
        )
      );
      setStatusMsg(
        nextActive
          ? `Aktiverade terminskoden ${tc.code} (${tc.className}).`
          : `Pausade terminskoden ${tc.code} (${tc.className}).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Kunde inte uppdatera terminskodens status.'
      );
    } finally {
      setTogglingTermCodeId(null);
    }
  };

  const handleDeleteTermCode = async (tc: TermCodeRecord) => {
    if (!isAdmin) return;
    setDeletingTermCodeId(tc.id);
    setErrorMsg('');
    try {
      await deleteTermCode(tc.id, teacherPin);
      setTermCodes((prev) => prev.filter((item) => item.id !== tc.id));
      setStatusMsg(`Tog bort terminskoden ${tc.code} (${tc.className}).`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Kunde inte ta bort terminskoden.'
      );
    } finally {
      setDeletingTermCodeId(null);
    }
  };

  const handleCopyTermCode = (id: string, code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedTermCodeId(id);
    setTimeout(() => setCopiedTermCodeId(null), 2000);
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = pinInput.trim();
    if (!candidate) return;

    setVerifyingPin(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const auth = await verifyTeacherPin(candidate);
      setStoredTeacherPin(candidate);
      setStoredTeacherAuth(auth);
      setTeacherPin(candidate);
      setTeacherAuth(auth);
      setExamSetIds(getStoredExamSetForTeacher(auth.id));
      setExamSetTitle('');
      setPublishedExamResult(null);
      setGradeOverrides({});
      setRandomSetFeedback(null);
      setExamBuilderNotice(null);
      await onSyncNow();
      setStatusMsg(
        auth.role === 'admin'
          ? `Inloggad som admin (${auth.teacherName}). Full åtkomst till uppgiftsbank, provbyggare och lärarkoder.`
          : `Inloggad som ${auth.teacherName}. Du har åtkomst till Provbyggaren.`
      );
    } catch (err) {
      setStoredTeacherPin('');
      setStoredTeacherAuth(null);
      setTeacherPin('');
      setTeacherAuth(null);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Fel lärarkod – kontrollera att koden stämmer och är aktiv.'
      );
    } finally {
      setVerifyingPin(false);
    }
  };

  const handleLock = async () => {
    setStoredTeacherPin('');
    setStoredTeacherAuth(null);
    setTeacherPin('');
    setTeacherAuth(null);
    setTeacherCodes([]);
    setShowTeacherCodesPanel(false);
    setTermCodes([]);
    setShowTermCodesPanel(false);
    setShowClassVisits(false);
    setExamSetIds([]);
    setExamSetTitle('');
    setPublishedExamResult(null);
    setGradeOverrides({});
    setRandomSetFeedback(null);
    setExamBuilderNotice(null);
    setExpandedExamTaskIds({});
    setShowAllExamCardsInBuilder(false);
    setShowOnlyExamTasksInBank(false);
    setPinInput('');
    setStatusMsg('');
    setErrorMsg('');
    setImportPreviewItems([]);
    await onSyncNow();
  };

  const handleEditTask = async (updatedTask: MathTask) => {
    if (!isUnlocked) {
      throw new Error('Lås upp lärarläget först.');
    }

    const formulaIssues = validateTaskFormulas(updatedTask);
    if (formulaIssues.length > 0) {
      throw new Error(
        `Formelfel i ${formulaIssues[0].field}: "${formulaIssues[0].formula}" (${formulaIssues[0].error})`
      );
    }

    const updatedList = await saveTasksToCloud([updatedTask], teacherPin);
    onTasksUpdated(updatedList);
    setStatusMsg(
      `Uppgift ${formatTaskShortId(updatedTask)} uppdaterades i Supabase!`
    );
  };

  // Förbered förhandsgranskning av parsade uppgifter innan de sparas i Supabase
  const buildPreviewFromParsed = (parsed: MathTask[]) => {
    if (!isUnlocked) {
      setErrorMsg(
        'Lås upp lärarläget med din lärarkod först för att importera uppgifter.'
      );
      return;
    }
    if (!Array.isArray(parsed) || parsed.length === 0) {
      setErrorMsg(
        'Kunde inte tolka några uppgifter. Kontrollera att varje uppgift har en ###-rubrik och innehåller Facit: eller Lösning:.'
      );
      return;
    }

    try {
      const existingKeys = new Set(
        searchablePool.map((t) =>
          normalizePromptKey(normalizeTask(t).prompt ?? '')
        )
      );

      const previewItems: ImportPreviewItem[] = parsed.map((rawTask, idx) => {
        const normalized = normalizeTask({
          ...rawTask,
          id: rawTask.id?.trim() || `preview_${idx + 1}`,
          course: rawTask.course || targetCourse,
          prompt: rawTask.prompt ?? '',
          points: rawTask.points ?? { e: 0, c: 0, a: 0 },
        });

        const resolvedCourse = normalized.course || targetCourse;
        const preparedTask: MathTask = {
          ...normalized,
          course: resolvedCourse,
          ...(Array.isArray(rawTask.extraCourses) &&
          rawTask.extraCourses.length > 0
            ? {
                extraCourses: rawTask.extraCourses.filter(
                  (c) => c !== resolvedCourse
                ),
              }
            : {}),
          ...(rawTask.isExamOnly ? { isExamOnly: true } : {}),
          ...(importCalculatorMode === 'allowed'
            ? { calculatorAllowed: true }
            : importCalculatorMode === 'forbidden'
              ? { calculatorAllowed: false }
              : {}),
        };

        const promptKey = normalizePromptKey(preparedTask.prompt ?? '');
        const isDuplicate = existingKeys.has(promptKey);
        existingKeys.add(promptKey);

        const formulaIssues = validateTaskFormulas(preparedTask);

        return {
          tempId: `${preparedTask.id || 'preview'}_${idx}_${Date.now()}`,
          task: preparedTask,
          isDuplicate,
          formulaIssues,
        };
      });

      setImportPreviewItems(previewItems);
      setSkipPreviewDuplicates(true);
      setTimeout(() => {
        importPreviewSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } catch (err) {
      setErrorMsg(
        `Fel vid tolkning av .md-fil: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  };

  const handlePreviewTextImport = () => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      const parsed = parseMarkdownTasks(markdownInput, targetCourse);
      buildPreviewFromParsed(parsed);
    } catch (err) {
      setErrorMsg(
        `Kunde inte läsa Markdown-texten: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setStatusMsg('');
    try {
      const text = await file.text();
      setMarkdownInput(text);
      const parsed = parseMarkdownTasks(text, targetCourse);
      buildPreviewFromParsed(parsed);
    } catch (err) {
      setErrorMsg(
        `Kunde inte importera filen "${file.name}": ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleUpdatePreviewTask = (
    tempId: string,
    patch: Partial<MathTask>
  ) => {
    setImportPreviewItems((prev) =>
      prev.map((item) => {
        if (item.tempId !== tempId) return item;
        const nextTask: MathTask = {
          ...item.task,
          ...patch,
        };
        return {
          ...item,
          task: nextTask,
          formulaIssues: validateTaskFormulas(nextTask),
        };
      })
    );
  };

  const handleRemovePreviewItem = (tempId: string) => {
    setImportPreviewItems((prev) =>
      prev.filter((item) => item.tempId !== tempId)
    );
  };

  const previewReadyItems = useMemo(
    () =>
      importPreviewItems.filter(
        (item) =>
          (!skipPreviewDuplicates || !item.isDuplicate) &&
          item.formulaIssues.length === 0
      ),
    [importPreviewItems, skipPreviewDuplicates]
  );

  const previewBlockedByFormula = useMemo(
    () =>
      importPreviewItems.filter(
        (item) =>
          (!skipPreviewDuplicates || !item.isDuplicate) &&
          item.formulaIssues.length > 0
      ),
    [importPreviewItems, skipPreviewDuplicates]
  );

  const previewDuplicateCount = useMemo(
    () => importPreviewItems.filter((item) => item.isDuplicate).length,
    [importPreviewItems]
  );

  const handleConfirmPreviewSave = async () => {
    if (!isUnlocked) {
      setErrorMsg(
        'Lås upp lärarläget med din lärarkod först för att spara i databasen.'
      );
      return;
    }

    if (previewBlockedByFormula.length > 0) {
      const firstErr = previewBlockedByFormula[0].formulaIssues[0];
      setErrorMsg(
        `Åtgärda eller ta bort uppgiften med KaTeX-fel innan import (${firstErr.field}: "${firstErr.formula}" – ${firstErr.error}).`
      );
      return;
    }

    if (previewReadyItems.length === 0) {
      setErrorMsg(
        'Inga nya godkända uppgifter kvar att spara (alla markerades som dubbletter eller togs bort).'
      );
      return;
    }

    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const tasksToSave = previewReadyItems.map((item) => item.task);
      const updated = await saveTasksToCloud(tasksToSave, teacherPin);
      onTasksUpdated(updated);
      setMarkdownInput('');
      setImportPreviewItems([]);
      const skippedCount = skipPreviewDuplicates ? previewDuplicateCount : 0;
      const skippedNote =
        skippedCount > 0 ? ` (${skippedCount} dubblett(er) hoppades över)` : '';
      setStatusMsg(
        `${tasksToSave.length} förhandsgranskad(e) uppgift(er) godkändes och sparades i Supabase!${skippedNote}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Kunde inte spara i Supabase.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleMigrateLegacy = async () => {
    if (!legacyTasks.length || !isUnlocked) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const updated = await saveTasksToCloud(legacyTasks, teacherPin);
      onTasksUpdated(updated);
      clearLegacyLocalTasks();
      setLegacyTasks([]);
      setStatusMsg(
        `Flyttade upp ${legacyTasks.length} äldre lokal(a) uppgift(er) till Supabase!`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Kunde inte flytta uppgifter.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCloudTask = async (id: string) => {
    if (!isUnlocked) return;
    setDeletingId(id);
    setErrorMsg('');
    try {
      const updated = await removeTaskFromCloud(id, teacherPin);
      onTasksUpdated(updated);
      setSelectedTaskIds((prev) => prev.filter((item) => item !== id));
      setStatusMsg('Uppgiften togs bort från Supabase.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Kunde inte ta bort uppgift.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleRemoveDuplicates = async () => {
    if (!isUnlocked) return;
    setErrorMsg('');
    setStatusMsg('');
    setDuplicateResult(null);

    const courseNativeTasks = sharedTasks.filter(
      (t) => (t.course || DEFAULT_COURSE) === activeCourse
    );
    const totalChecked = courseNativeTasks.length;
    const seen = new Set<string>();
    const duplicateIds: string[] = [];

    for (const task of courseNativeTasks) {
      const key = normalizePromptKey(normalizeTask(task).prompt);
      if (seen.has(key)) {
        duplicateIds.push(task.id);
      } else {
        seen.add(key);
      }
    }

    if (duplicateIds.length === 0) {
      setDuplicateResult({ totalChecked, removedCount: 0 });
      setStatusMsg(`Inga dubbletter hittades i ${activeCourseDef.shortTitle}.`);
      return;
    }

    setBusy(true);
    try {
      let latest = sharedTasks;
      for (const id of duplicateIds) {
        latest = await removeTaskFromCloud(id, teacherPin);
      }
      onTasksUpdated(latest);
      setDuplicateResult({
        totalChecked,
        removedCount: duplicateIds.length,
      });
      setStatusMsg(
        `Tog bort ${duplicateIds.length} dubblett(er) från ${activeCourseDef.shortTitle}.`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Kunde inte rensa dubbletter.';
      setDuplicateResult({
        totalChecked,
        removedCount: 0,
        error: msg,
      });
      setErrorMsg(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleRunFullValidation = () => {
    const res = runFullFormulaValidation(sharedTasks);
    setValidationResult(res);
  };

  if (!isUnlocked) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
          <Lock className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">
          Uppgiftsbank · Lärarläge
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
          Uppgiftsbanken är låst för att uppgifter och lösningsförslag inte ska
          visas i förväg. Som elev tränar du på uppgifterna under{' '}
          <strong>Träning</strong> och <strong>Slutprov</strong>.
        </p>

        <form onSubmit={handleUnlock} className="mt-5 flex flex-wrap gap-2">
          <input
            type="password"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            disabled={verifyingPin}
            placeholder="Ange lärarkod (PIN)"
            className="min-w-[180px] flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={verifyingPin || !pinInput.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Unlock className="h-4 w-4" />
            <span>{verifyingPin ? 'Kontrollerar...' : 'Lås upp'}</span>
          </button>
        </form>

        {errorMsg && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
          <span>
            Status: {isOnline ? 'Ansluten till molnet' : 'Offline-cache'} (
            {sharedTasks.length} uppgifter i {activeCourseDef.shortTitle})
          </span>
          <button
            type="button"
            onClick={onSyncNow}
            className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:text-indigo-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Synka nu</span>
          </button>
        </div>
      </div>
    );
  }

  const requestedTotal =
    Math.max(0, Number(randomCountE) || 0) +
    Math.max(0, Number(randomCountC) || 0) +
    Math.max(0, Number(randomCountA) || 0);

  const defaultExamTitlePlaceholder =
    builderTopic !== 'ALL'
      ? `t.ex. Prov – ${builderCourseDef.shortTitle} (${getTopicDisplayLabel(builderCourse, builderTopic)})`
      : `t.ex. Prov – ${builderCourseDef.shortTitle}`;

      const visiblePublishedExamSets = isAdmin
        ? publishedExamSets
        : publishedExamSets.filter(
            (item) =>
              item.createdBy && item.createdBy === teacherAuth?.teacherName
          );
          const examCodeCourses = Array.from(
            new Set(visiblePublishedExamSets.map((item) => item.course).filter(Boolean))
          ).sort();
    
          const filteredPublishedExamSets =
            examCodeCourseFilter === 'ALL'
              ? visiblePublishedExamSets
              : visiblePublishedExamSets.filter(
                  (item) => item.course === examCodeCourseFilter
                );

      return (
        <div className="space-y-6">
          {/* Supabase-status & Lärarläge */}
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-5 no-print">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Cloud className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-bold text-indigo-950">
                {isAdmin
                  ? `Delad uppgiftsbank (Supabase) – ${activeCourseDef.shortTitle}`
                  : 'Lärarläge · Provbyggaren'}
              </h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  isOnline
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {isOnline ? 'Ansluten' : 'Offline-cache'}
              </span>
            </div>
            <p className="text-xs text-indigo-900/80">
              {isAdmin ? (
                <>
                  {sharedTasks.length} uppgifter lagrade i{' '}
                  <strong>{activeCourseDef.id}</strong> (samt{' '}
                  {builtinCourseTasks.length} inbyggda mallar). De används
                  automatiskt i <strong>Träning</strong> och{' '}
                  <strong>Slutprov</strong>.
                </>
              ) : (
                <>
                  Slumpa fram uppgifter per kurs, område, moment och E/C/A-nivå
                  och publicera en provkod till dina elever.
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-800">
              <Unlock className="h-3.5 w-3.5" />
              <span>
                {teacherAuth?.teacherName
                  ? `${teacherAuth.teacherName} (${isAdmin ? 'Admin' : 'Lärare'})`
                  : 'Lärarläge aktivt'}
              </span>
            </span>

            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => setShowTeacherCodesPanel((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    showTeacherCodesPanel
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-indigo-300 bg-white text-indigo-800 hover:bg-indigo-50'
                  }`}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Lärarkoder ({teacherCodes.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowTermCodesPanel((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    showTermCodesPanel
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>Klasskoder ({termCodes.length})</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleLock}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Lås</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onSyncNow();
                loadPublishedExamSets();
                if (isAdmin) {
                  loadVisitStats();
                  loadTaskReports();
                  loadTeacherCodes();
                  loadTermCodes();
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Synka nu</span>
            </button>
          </div>
        </div>

        {/* Adminpanel för att tilldela och hantera kollegornas personliga koder */}
        {isAdmin && showTeacherCodesPanel && (
          <div className="mt-4 rounded-xl border border-indigo-200 bg-white p-4">
            <div className="mb-3">
              <h3 className="text-xs font-bold text-slate-900">
                Personliga lärarkoder (ger åtkomst till Provbyggaren)
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Lärare med personlig kod kan bygga och slumpa prov samt skapa
                provkoder, men kan inte lägga till, ändra eller bläddra i hela
                uppgiftsbanken.
              </p>
            </div>

            <form
              onSubmit={handleCreateTeacherCode}
              className="mb-4 flex flex-wrap items-center gap-2"
            >
              <input
                type="text"
                value={newTeacherName}
                onChange={(e) => setNewTeacherName(e.target.value)}
                placeholder="Lärarens namn (t.ex. Anna Lind)"
                className="min-w-[200px] flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newTeacherCode}
                  onChange={(e) => setNewTeacherCode(e.target.value)}
                  placeholder="Personlig kod"
                  className="w-36 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleGenerateRandomTeacherCode}
                  className="rounded-xl border border-slate-300 bg-slate-100 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                >
                  Slumpa
                </button>
              </div>
              <select
                value={newTeacherSubject}
                onChange={(e) =>
                  setNewTeacherSubject(e.target.value as TeacherSubject)
                }
                aria-label="Ämne för lärarkod"
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
              >
                <option value="ma">Matematik</option>
                <option value="fy">Fysik</option>
                <option value="all">Båda (Ma &amp; Fy)</option>
              </select>
              <button
                type="submit"
                disabled={
                  creatingTeacherCode ||
                  !newTeacherName.trim() ||
                  !newTeacherCode.trim()
                }
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {creatingTeacherCode ? 'Skapar...' : 'Lägg till lärarkod'}
              </button>
            </form>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {teacherCodes.map((tc) => (
                <div
                  key={tc.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">
                      {tc.teacherName}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        tc.role === 'admin'
                          ? 'bg-indigo-100 text-indigo-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {tc.role === 'admin' ? 'Admin' : 'Lärare'}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        tc.subject === 'all'
                          ? 'bg-emerald-100 text-emerald-800'
                          : tc.subject === 'fy'
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {tc.subject === 'all'
                        ? 'Ma & Fy'
                        : tc.subject === 'fy'
                          ? 'Fysik'
                          : 'Matematik'}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono font-bold text-slate-800">
                      {tc.code}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {tc.lastLoginAt
                        ? `Senast inne: ${new Date(
                            tc.lastLoginAt
                          ).toLocaleString('sv-SE', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })} (${tc.loginCount} ggr)`
                        : 'Aldrig inloggad'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyTeacherCode(tc.id, tc.code)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {copiedTeacherCodeId === tc.id ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" />
                          <span>Kopierad</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Kopiera kod</span>
                        </>
                      )}
                    </button>

                    {tc.role !== 'admin' && (
                      <button
                        type="button"
                        onClick={() =>
                          handleDeleteTeacherCode(tc.id, tc.teacherName)
                        }
                        disabled={deletingTeacherCodeId === tc.id}
                        title="Ta bort lärarkod"
                        className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {teacherLoginLogs.length > 0 && (
              <div className="mt-4 border-t border-slate-200 pt-3">
                <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Senaste inloggningar
                </h4>
                <div className="max-h-40 space-y-1 overflow-y-auto text-xs text-slate-600">
                  {teacherLoginLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5"
                    >
                      <span className="font-medium text-slate-800">
                        {log.teacherName}
                      </span>
                      <span className="text-slate-500">
                        {new Date(log.loggedInAt).toLocaleString('sv-SE', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Adminpanel för klassvisa terminskoder (term_codes) */}
        {isAdmin && showTermCodesPanel && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-white p-4">
            <div className="mb-3">
              <h3 className="text-xs font-bold text-slate-900">
                Klassvisa terminskoder (anonym klassstatistik)
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Skapa en unik kod per klass och ämne så kopplas elevbesök
                anonymt till klassnamnet i statistiken utan att spara
                personuppgifter.
              </p>
            </div>

            <form
              onSubmit={handleCreateTermCode}
              className="mb-4 flex flex-wrap items-center gap-2"
            >
              <input
                type="text"
                value={newTermClassName}
                onChange={(e) => setNewTermClassName(e.target.value)}
                placeholder="Klassnamn (t.ex. NA24A)"
                className="min-w-[160px] flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
              <select
                value={newTermSubject}
                onChange={(e) =>
                  setNewTermSubject(e.target.value as AppSubject)
                }
                aria-label="Ämne för terminskod"
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none"
              >
                <option value="ma">Matematik</option>
                <option value="fy">Fysik</option>
              </select>
              <input
                type="text"
                value={newTermLabel}
                onChange={(e) => setNewTermLabel(e.target.value)}
                placeholder="Termin (t.ex. HT26)"
                className="w-32 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newTermCode}
                  onChange={(e) => setNewTermCode(e.target.value)}
                  placeholder="Kod (t.ex. MA-7K4P)"
                  className="w-36 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs font-semibold uppercase text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleGenerateRandomTermCode}
                  className="rounded-xl border border-slate-300 bg-slate-100 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                >
                  Slumpa
                </button>
              </div>
              <button
                type="submit"
                disabled={
                  creatingTermCode ||
                  !newTermClassName.trim() ||
                  !newTermCode.trim()
                }
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {creatingTermCode ? 'Skapar...' : 'Skapa klasskod'}
              </button>
            </form>

            {termCodes.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
                Inga klasskoder skapade ännu. Lägg till en ovan för att komma
                igång.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {termCodes.map((tc) => (
                  <div
                    key={tc.id}
                    className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs ${
                      tc.active ? '' : 'bg-slate-50/70 opacity-75'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">
                        {tc.className}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          tc.subject === 'fy'
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {tc.subject === 'fy' ? 'Fysik' : 'Matematik'}
                      </span>
                      {tc.term && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {tc.term}
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          tc.active
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {tc.active ? 'Aktiv' : 'Pausad'}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono font-bold text-slate-800">
                        {tc.code}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopyTermCode(tc.id, tc.code)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {copiedTermCodeId === tc.id ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            <span>Kopierad</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Kopiera kod</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleTermCodeActive(tc)}
                        disabled={togglingTermCodeId === tc.id}
                        className={`rounded-lg border px-2.5 py-1 font-semibold transition disabled:opacity-40 ${
                          tc.active
                            ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        }`}
                      >
                        {tc.active ? 'Pausa' : 'Aktivera'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteTermCode(tc)}
                        disabled={deletingTermCodeId === tc.id}
                        title="Ta bort klasskod"
                        className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {isAdmin && (
          <>
        {/* Besöksstatistik, felrapporter & Täckningsmatris */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-indigo-200/70 pt-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-xs">
              <Users className="h-4 w-4 text-indigo-600" />
              <span className="font-medium text-slate-600">
                Besökare totalt:
              </span>
              <span className="font-bold text-indigo-950">
                {loadingVisits && !visitStats
                  ? '...'
                  : (visitStats?.totalVisits ?? '–')}
              </span>
            </div>

            <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-3.5 py-2 text-xs">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span className="font-medium text-slate-600">Besökare idag:</span>
              <span className="font-bold text-emerald-900">
                {loadingVisits && !visitStats
                  ? '...'
                  : (visitStats?.todayVisits ?? '–')}
              </span>
            </div>

            <div
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs ${
                taskReports.length > 0
                  ? 'border-rose-300 bg-rose-50 text-rose-900'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              <Flag
                className={`h-3.5 w-3.5 ${
                  taskReports.length > 0 ? 'text-rose-600' : 'text-slate-400'
                }`}
              />
              <span className="font-medium">Felrapporter:</span>
              <span className="font-bold">{taskReports.length}</span>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowOnlyExamTasksInBank(false);
                setVisibilityFilter('EXAM_ONLY');
                setShowCoverage(true);
                setVisibleLimit(25);
              }}
              title="Visa uppgifterna i provbanken"
              className="inline-flex items-center gap-2 rounded-xl border border-purple-200 bg-white px-3.5 py-2 text-xs transition hover:border-purple-300 hover:bg-purple-50/70"
            >
              <EyeOff className="h-3.5 w-3.5 text-purple-600" />
              <span className="font-medium text-slate-600">
                Provbanken totalt:
              </span>
              <span className="font-bold text-purple-900">
                {totalExamOnlyCount} st
              </span>
              <span className="text-[11px] text-slate-500">
                ({examOnlyCount} i {activeCourseDef.shortTitle})
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
          <button
              type="button"
              onClick={() => setShowCourseVisits(!showCourseVisits)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                showCourseVisits
                  ? 'border-indigo-400 bg-indigo-600 text-white'
                  : 'border-indigo-200 bg-white text-indigo-800 hover:bg-indigo-50'
              }`}
            >
              <Users className="h-4 w-4" />
              <span>
                {showCourseVisits ? 'Dölj besök per kurs' : 'Visa besök per kurs'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowClassVisits(!showClassVisits)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                showClassVisits
                  ? 'border-emerald-500 bg-emerald-600 text-white'
                  : 'border-emerald-200 bg-white text-emerald-800 hover:bg-emerald-50'
              }`}
            >
              <Users className="h-4 w-4" />
              <span>
                {showClassVisits
                  ? 'Dölj besök per klass'
                  : 'Visa besök per klass'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowCoverage(!showCoverage)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                showCoverage
                  ? 'border-indigo-400 bg-indigo-600 text-white'
                  : 'border-indigo-200 bg-white text-indigo-800 hover:bg-indigo-50'
              }`}
            >
              <BarChart3 className="h-4 w-4" />
              <span>
                {showCoverage
                  ? 'Dölj täckningsmatris'
                  : 'Täckningsmatris (E/C/A)'}
              </span>
            </button>
          </div>
        </div>

        {/* Besöksstatistik per kurs */}
        {showCourseVisits && visitStats && (
          <div className="mt-3 overflow-x-auto rounded-xl border border-indigo-200 bg-white p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                Besöksstatistik per kurs (mest besökta överst)
              </span>
              {visitStats.unattributedVisits > 0 && (
                <span className="text-[11px] text-slate-500">
                  + {visitStats.unattributedVisits} äldre besök före
                  kursuppdelning
                </span>
              )}
            </div>

            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-1.5 pr-4 font-semibold">Kurs</th>
                  <th className="hidden py-1.5 pr-4 font-semibold sm:table-cell">
                    Fördelning
                  </th>
                  <th className="px-2 py-1.5 text-right font-semibold text-emerald-700">
                    Idag
                  </th>
                  <th className="py-1.5 pl-2 text-right font-semibold text-slate-700">
                    Totalt
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visitStats.byCourse.map((row) => {
                  const barPct =
                    maxCourseVisits > 0
                      ? Math.round((row.totalVisits / maxCourseVisits) * 100)
                      : 0;
                  const isCurrent = row.course === activeCourseDef.id;
                  return (
                    <tr
                      key={row.course}
                      className={isCurrent ? 'bg-indigo-50/50' : undefined}
                    >
                      <td className="py-1.5 pr-4 font-medium text-slate-800">
                        <span>{row.course}</span>
                        {isCurrent && (
                          <span className="ml-2 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                            Vald
                          </span>
                        )}
                      </td>
                      <td className="hidden w-48 py-1.5 pr-4 sm:table-cell">
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-indigo-500 transition-all"
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-2 py-1.5 text-right font-semibold text-emerald-700">
                        {row.todayVisits}
                      </td>
                      <td className="py-1.5 pl-2 text-right font-bold text-slate-900">
                        {row.totalVisits}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Besöksstatistik per klass */}
        {showClassVisits && visitStats && (
          <div className="mt-3 overflow-x-auto rounded-xl border border-emerald-200 bg-white p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                Besöksstatistik per klass (anonym, mest besökta överst)
              </span>
              <span className="text-[11px] text-slate-500">
                Endast antal besök per klasskod – inga personuppgifter sparas
              </span>
            </div>

            {visitStats.byClass.length === 0 ? (
              <p className="py-2 text-xs text-slate-500">
                Ingen klassstatistik registrerad ännu. Besök loggas per klass så
                snart elever loggar in med en klasskod.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1.5 pr-4 font-semibold">Klass</th>
                    <th className="hidden py-1.5 pr-4 font-semibold sm:table-cell">
                      Fördelning
                    </th>
                    <th className="px-2 py-1.5 text-right font-semibold text-emerald-700">
                      Idag
                    </th>
                    <th className="py-1.5 pl-2 text-right font-semibold text-slate-700">
                      Totalt
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visitStats.byClass.map((row) => {
                    const barPct =
                      maxClassVisits > 0
                        ? Math.round((row.totalVisits / maxClassVisits) * 100)
                        : 0;
                    const isSpecial =
                      row.className === 'OKÄND' || row.className === 'LÄRARE';
                    return (
                      <tr key={row.className}>
                        <td className="py-1.5 pr-4 font-medium text-slate-800">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className={
                                isSpecial
                                  ? 'text-slate-600'
                                  : 'font-bold text-slate-900'
                              }
                            >
                              {row.className}
                            </span>
                            {row.className === 'OKÄND' && (
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                                Äldre / generell kod
                              </span>
                            )}
                            {row.className === 'LÄRARE' && (
                              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                                Lärarkod
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="hidden w-48 py-1.5 pr-4 sm:table-cell">
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full transition-all ${
                                isSpecial ? 'bg-slate-400' : 'bg-emerald-500'
                              }`}
                              style={{ width: `${barPct}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-2 py-1.5 text-right font-semibold text-emerald-700">
                          {row.todayVisits}
                        </td>
                        <td className="py-1.5 pl-2 text-right font-bold text-slate-900">
                          {row.totalVisits}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Inkomna felrapporter från elever */}
        {taskReports.length > 0 && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-white p-3.5">
            <div className="mb-2 flex items-center gap-2 text-xs font-bold text-rose-900">
              <Flag className="h-4 w-4 text-rose-600" />
              <span>
                Inkomna felrapporter från elever ({taskReports.length})
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {taskReports.map((rep) => {
                const fallbackTask =
                  !rep.task_prompt || !rep.task_short_answer
                    ? [...searchablePool, ...builtinAllTasks].find(
                        (t) =>
                          normalizeShortIdLookup(formatTaskShortId(t)) ===
                          normalizeShortIdLookup(rep.short_id)
                      )
                    : undefined;

                const rawPrompt = rep.task_prompt || fallbackTask?.prompt || '';
                const cleanedPrompt = rawPrompt
                  .replace(/```[\s\S]*?```/g, ' [Figur] ')
                  .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' [Figur] ')
                  .trim();
                const shortAnswer =
                  rep.task_short_answer || fallbackTask?.shortAnswer || '';

                return (
                  <div
                    key={rep.id}
                    className="flex flex-wrap items-start justify-between gap-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-bold text-slate-800">
                          {rep.short_id}
                        </span>
                        <span className="rounded-full bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">
                          {rep.reason}
                        </span>
                        <span className="text-slate-500">
                          {rep.course} · {rep.topic}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(rep.created_at).toLocaleDateString('sv-SE')}
                        </span>
                      </div>

                      {rep.comment && (
                        <p className="font-medium text-slate-800">
                          ”{rep.comment}”
                        </p>
                      )}

                      {(cleanedPrompt || shortAnswer) && (
                        <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/90 p-2.5 text-xs text-slate-700">
                          {cleanedPrompt && (
                            <div className="whitespace-pre-line leading-relaxed">
                              <span className="font-semibold text-slate-900">
                                Uppgift:{' '}
                              </span>
                              {renderReportMath(cleanedPrompt)}
                            </div>
                          )}
                          {shortAnswer && (
                            <div className="text-emerald-900">
                              <span className="font-semibold">Facit: </span>
                              <span>{renderReportMath(shortAnswer)}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleInspectReportedTask(rep)}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700 hover:bg-indigo-100"
                      >
                        <Search className="h-3.5 w-3.5" />
                        <span>Granska & redigera</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolveReport(rep.id)}
                        disabled={resolvingReportId === rep.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Åtgärdad</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Täckningsmatris: E/C/A-luckanalys per ämnesområde & moment */}
        {showCoverage && (
          <div className="mt-3 overflow-x-auto rounded-xl border border-indigo-200 bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-3">
              <div className="text-xs text-slate-600">
              <div className="font-bold text-slate-900">
                  Täckningsmatris & luckanalys ({activeCourseDef.shortTitle}
                  {visibilityFilter === 'EXAM_ONLY'
                    ? ' · Endast provbank'
                    : visibilityFilter === 'STUDENT_VISIBLE'
                      ? ' · Endast övningsbank'
                      : ''}
                  )
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Klicka på en siffra (E, C eller A) för att filtrera
                  uppgiftslistan nedan, eller fäll ut ett område för att se
                  täckning per moment.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
              <select
                  value={visibilityFilter}
                  onChange={(e) => {
                    setVisibilityFilter(e.target.value as BankVisibilityFilter);
                    setVisibleLimit(25);
                  }}
                  aria-label="Filtrera täckningsmatris på bank"
                  className="rounded-lg border border-purple-300 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-900 focus:border-purple-500 focus:bg-white focus:outline-none"
                >
                  <option value="ALL">Alla uppgifter</option>
                  <option value="STUDENT_VISIBLE">Endast övningsbank</option>
                  <option value="EXAM_ONLY">Endast provbank</option>
                </select>
                <select
                  value={coveragePartFilter}
                  onChange={(e) =>
                    setCoveragePartFilter(e.target.value as ExamPart | 'ALL')
                  }
                  aria-label="Filtrera täckningsmatris på delprov"
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                >
                  <option value="ALL">Alla delprov</option>
                  <option value="Delprov A">{getPartOptionLabel(activeCourse, 'Delprov A')}</option>
                  <option value="Delprov B">{getPartOptionLabel(activeCourse, 'Delprov B')}</option>
                  {!COURSES_WITHOUT_GEOGEBRA_PART.includes(activeCourse) && (
                  <option value="Delprov C">{getPartOptionLabel(activeCourse, 'Delprov C')}</option>
                  )}
                </select>

                {builtinCourseTasks.length > 0 && (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100">
                    <input
                      type="checkbox"
                      checked={includeBuiltinInCoverage}
                      onChange={(e) =>
                        setIncludeBuiltinInCoverage(e.target.checked)
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>
                      Inkludera inbyggda ({builtinCourseTasks.length})
                    </span>
                  </label>
                )}

                <button
                  type="button"
                  onClick={toggleAllCoverageTopics}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
                >
                  {allCoverageTopicsExpanded ? (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      <span>Fäll ihop moment</span>
                    </>
                  ) : (
                    <>
                      <ChevronRight className="h-3.5 w-3.5" />
                      <span>Visa alla moment</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-1.5 pr-4 font-semibold">
                    Ämnesområde / Moment
                  </th>
                  <th className="px-2 py-1.5 text-center font-semibold text-emerald-700">
                    Nivå E
                  </th>
                  <th className="px-2 py-1.5 text-center font-semibold text-amber-700">
                    Nivå C
                  </th>
                  <th className="px-2 py-1.5 text-center font-semibold text-rose-700">
                    Nivå A
                  </th>
                  <th className="py-1.5 pl-2 text-right font-semibold text-slate-700">
                    Totalt
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {coverageStats.map((row) => {
                  const isExpanded = Boolean(expandedCoverageTopics[row.topic]);
                  const zeroLevelGaps = row.subtopics.reduce(
                    (acc, st) =>
                      acc +
                      (st.e === 0 ? 1 : 0) +
                      (st.c === 0 ? 1 : 0) +
                      (st.a === 0 ? 1 : 0),
                    0
                  );

                  return (
                    <React.Fragment key={row.topic}>
                      <tr className="bg-slate-50/50 hover:bg-indigo-50/40">
                        <td className="py-2 pr-4 font-semibold text-slate-800">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCoverageTopics((prev) => ({
                                  ...prev,
                                  [row.topic]: !prev[row.topic],
                                }))
                              }
                              className="inline-flex items-center gap-1.5 text-left hover:text-indigo-700"
                            >
                              {isExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              )}
                              <span>
                                {getTopicDisplayLabel(activeCourse, row.topic)}
                              </span>
                            </button>

                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                              {row.subtopics.length} moment
                            </span>

                            {zeroLevelGaps > 0 && (
                              <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                                {zeroLevelGaps} luckor
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectCoverageCell(row.topic, undefined, 'E')
                            }
                            title={`Visa E-uppgifter i ${getTopicDisplayLabel(activeCourse, row.topic)}`}
                            className={`inline-block min-w-[28px] rounded px-2 py-0.5 font-semibold transition hover:ring-2 hover:ring-indigo-400 ${
                              row.e === 0
                                ? 'bg-rose-50 text-rose-600'
                                : 'bg-emerald-50 text-emerald-800'
                            }`}
                          >
                            {row.e}
                          </button>
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectCoverageCell(row.topic, undefined, 'C')
                            }
                            title={`Visa C-uppgifter i ${getTopicDisplayLabel(activeCourse, row.topic)}`}
                            className={`inline-block min-w-[28px] rounded px-2 py-0.5 font-semibold transition hover:ring-2 hover:ring-indigo-400 ${
                              row.c === 0
                                ? 'bg-rose-50 text-rose-600'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {row.c}
                          </button>
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectCoverageCell(row.topic, undefined, 'A')
                            }
                            title={`Visa A-uppgifter i ${getTopicDisplayLabel(activeCourse, row.topic)}`}
                            className={`inline-block min-w-[28px] rounded px-2 py-0.5 font-semibold transition hover:ring-2 hover:ring-indigo-400 ${
                              row.a === 0
                                ? 'bg-rose-50 text-rose-600'
                                : 'bg-rose-50/70 text-rose-800'
                            }`}
                          >
                            {row.a}
                          </button>
                        </td>
                        <td className="py-2 pl-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectCoverageCell(row.topic)
                            }
                            title={`Visa alla uppgifter i ${getTopicDisplayLabel(activeCourse, row.topic)}`}
                            className="font-bold text-slate-900 underline-offset-2 hover:text-indigo-700 hover:underline"
                          >
                            {row.total}
                          </button>
                        </td>
                      </tr>

                      {isExpanded &&
                        row.subtopics.map((st) => (
                          <tr
                            key={`${row.topic}::${st.name}`}
                            className="bg-white transition hover:bg-sky-50/50"
                          >
                            <td className="py-1.5 pr-4 pl-7 text-slate-700">
                              <button
                                type="button"
                                onClick={() =>
                                  handleSelectCoverageCell(row.topic, st.name)
                                }
                                title={`Filtrera listan nedan på ${st.name}`}
                                className="flex items-center gap-2 text-left hover:text-indigo-700"
                              >
                                <span className="text-sky-400">↳</span>
                                <span>{st.name}</span>
                              </button>
                            </td>
                            <td className="px-2 py-1.5 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  handleSelectCoverageCell(
                                    row.topic,
                                    st.name,
                                    'E'
                                  )
                                }
                                title={`Visa E-uppgifter i ${st.name}`}
                                className={`inline-block min-w-[28px] rounded px-2 py-0.5 font-medium transition hover:ring-2 hover:ring-indigo-400 ${
                                  st.e === 0
                                    ? 'bg-rose-50 text-rose-600'
                                    : 'bg-emerald-50/70 text-emerald-800'
                                }`}
                              >
                                {st.e}
                              </button>
                            </td>
                            <td className="px-2 py-1.5 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  handleSelectCoverageCell(
                                    row.topic,
                                    st.name,
                                    'C'
                                  )
                                }
                                title={`Visa C-uppgifter i ${st.name}`}
                                className={`inline-block min-w-[28px] rounded px-2 py-0.5 font-medium transition hover:ring-2 hover:ring-indigo-400 ${
                                  st.c === 0
                                    ? 'bg-rose-50 text-rose-600'
                                    : 'bg-amber-50/70 text-amber-800'
                                }`}
                              >
                                {st.c}
                              </button>
                            </td>
                            <td className="px-2 py-1.5 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  handleSelectCoverageCell(
                                    row.topic,
                                    st.name,
                                    'A'
                                  )
                                }
                                title={`Visa A-uppgifter i ${st.name}`}
                                className={`inline-block min-w-[28px] rounded px-2 py-0.5 font-medium transition hover:ring-2 hover:ring-indigo-400 ${
                                  st.a === 0
                                    ? 'bg-rose-50 text-rose-600'
                                    : 'bg-rose-50/50 text-rose-800'
                                }`}
                              >
                                {st.a}
                              </button>
                            </td>
                            <td className="py-1.5 pl-2 text-right font-semibold text-slate-700">
                              <button
                                type="button"
                                onClick={() =>
                                  handleSelectCoverageCell(row.topic, st.name)
                                }
                                className="hover:text-indigo-700 hover:underline"
                              >
                                {st.total}
                              </button>
                            </td>
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                  <td className="py-2 pr-4">
                    Totalt i {activeCourseDef.shortTitle}
                    {coveragePartFilter !== 'ALL'
                      ? ` (${coveragePartFilter})`
                      : ''}
                  </td>
                  <td className="px-2 py-2 text-center text-emerald-800">
                    {coverageTotals.e}
                  </td>
                  <td className="px-2 py-2 text-center text-amber-800">
                    {coverageTotals.c}
                  </td>
                  <td className="px-2 py-2 text-center text-rose-800">
                    {coverageTotals.a}
                  </td>
                  <td className="py-2 pl-2 text-right">
                    {coverageTotals.total}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

{legacyTasks.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
            <span>
              Du har <strong>{legacyTasks.length} äldre lokala uppgifter</strong>{' '}
              sparade i den här webbläsaren sedan tidigare.
            </span>
            <button
              type="button"
              onClick={handleMigrateLegacy}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
            >
              <ArrowUpCircle className="h-4 w-4" />
              <span>Flytta upp dem till Supabase</span>
            </button>
          </div>
        )}
          </>
        )}

        {statusMsg && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {isAdmin && (
        <>
      {/* Uppgiftsstudio: Generera med AI, Skapa manuellt & Importera Markdown */}
      <div ref={creatorStudioSectionRef} className="no-print">
        <TaskCreatorStudio
          activeCourse={activeCourse}
          targetCourse={targetCourse}
          onTargetCourseChange={setTargetCourse}
          teacherPin={teacherPin}
          searchablePool={searchablePool}
          busy={busy}
          onBusyChange={setBusy}
          onStatusMsg={setStatusMsg}
          onErrorMsg={setErrorMsg}
          onTasksUpdated={onTasksUpdated}
          onSendParsedToPreview={buildPreviewFromParsed}
          markdownInput={markdownInput}
          onMarkdownInputChange={setMarkdownInput}
          importCalculatorMode={importCalculatorMode}
          onImportCalculatorModeChange={setImportCalculatorMode}
          onPreviewTextImport={handlePreviewTextImport}
          onFileUpload={handleFileUpload}
          parallelLaunchRequest={parallelLaunchRequest}
        />
      </div>

      {/* Formelkontroll & Dubblettkontroll */}
      <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm no-print">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-900">
                KaTeX- och dubblettkontroll
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-slate-500">
              Testar slumpade instanser av de {TASK_TEMPLATES.length} inbyggda
              mallarna samt alla uppgifter i{' '}
              <strong>{activeCourseDef.shortTitle}</strong>, eller rensar bort
              eventuella dubbletter i databasen.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRunFullValidation}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Kör fullständig formelkontroll</span>
            </button>

            <button
              type="button"
              onClick={handleRemoveDuplicates}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4 text-slate-500" />
              <span>
                {busy ? 'Rensar...' : 'Kontrollera & rensa dubbletter'}
              </span>
            </button>
          </div>
        </div>

        {validationResult && (
          <div
            className={`mt-3 rounded-xl border p-3 text-xs ${
              validationResult.issues.length === 0
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            {validationResult.issues.length === 0 ? (
              <span>
                Alla <strong>{validationResult.totalTested}</strong> testade
                uppgiftsinstanser renderades helt utan LaTeX-fel!
              </span>
            ) : (
              <div>
                <p className="font-bold">
                  Hittade {validationResult.issues.length} formelfel av{' '}
                  {validationResult.totalTested} testade:
                </p>
                <ul className="mt-1 list-disc pl-4">
                  {validationResult.issues.slice(0, 5).map((iss, i) => (
                    <li key={i}>
                      {iss.taskId} ({iss.field}): {iss.error}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {duplicateResult && (
          <div
            className={`mt-3 rounded-xl border p-3 text-xs ${
              duplicateResult.error
                ? 'border-rose-200 bg-rose-50 text-rose-900'
                : duplicateResult.removedCount > 0
                  ? 'border-amber-200 bg-amber-50 text-amber-950'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            {duplicateResult.error ? (
              <span>
                Fel vid dubblettrensning:{' '}
                <strong>{duplicateResult.error}</strong>
              </span>
            ) : duplicateResult.removedCount > 0 ? (
              <span>
                Kontrollerade <strong>{duplicateResult.totalChecked}</strong>{' '}
                uppgifter i <strong>{activeCourseDef.shortTitle}</strong> och
                rensade bort <strong>{duplicateResult.removedCount}</strong>{' '}
                dubblett(er)!
              </span>
            ) : (
              <span>
                Kontrollerade <strong>{duplicateResult.totalChecked}</strong>{' '}
                uppgifter i <strong>{activeCourseDef.shortTitle}</strong> – inga
                dubbletter hittades!
              </span>
            )}
          </div>
        )}
      </div>

      {/* Förhandsgranskning före import till Supabase */}
      {importPreviewItems.length > 0 && (
        <div
          ref={importPreviewSectionRef}
          className="space-y-4 rounded-2xl border-2 border-indigo-400 bg-indigo-50/50 p-5 shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-indigo-200 pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2.5 py-0.5 text-xs font-bold text-white">
                  <Eye className="h-3.5 w-3.5" />
                  <span>Förhandsgranskning före import</span>
                </span>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-800 ring-1 ring-slate-200">
                  {importPreviewItems.length} tolkade uppgifter
                </span>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
                  {previewReadyItems.length} klara att spara
                </span>
                {previewDuplicateCount > 0 && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                    {previewDuplicateCount} dubblett(er)
                  </span>
                )}
                {previewBlockedByFormula.length > 0 && (
                  <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-900">
                    {previewBlockedByFormula.length} KaTeX-fel
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-700">
                Kontrollera tolkad kurs, delprov, auto-klassificerat moment och
                renderad matematik innan uppgifterna sparas i databasen. Du kan
                justera metadata direkt per uppgift.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-purple-300 bg-purple-50 px-3 py-2 text-xs font-semibold text-purple-950">
                <input
                  type="checkbox"
                  checked={
                    importPreviewItems.length > 0 &&
                    importPreviewItems.every((it) => Boolean(it.task.isExamOnly))
                  }
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setImportPreviewItems((prev) =>
                      prev.map((it) => ({
                        ...it,
                        task: { ...it.task, isExamOnly: checked },
                      }))
                    );
                  }}
                  className="h-3.5 w-3.5 rounded border-purple-400 text-purple-600 focus:ring-purple-500"
                />
                <EyeOff className="h-3.5 w-3.5 text-purple-600" />
                <span>Lägg alla i provbanken (dold för elever)</span>
              </label>

              {previewDuplicateCount > 0 && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950">
                  <input
                    type="checkbox"
                    checked={skipPreviewDuplicates}
                    onChange={(e) => setSkipPreviewDuplicates(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-amber-400 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Hoppa över dubbletter ({previewDuplicateCount})</span>
                </label>
              )}

              <button
                type="button"
                onClick={() => setImportPreviewItems([])}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" />
                <span>Stäng förhandsgranskning</span>
              </button>

              <button
                type="button"
                onClick={handleConfirmPreviewSave}
                disabled={
                  busy ||
                  previewReadyItems.length === 0 ||
                  previewBlockedByFormula.length > 0
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>
                  {busy
                    ? 'Sparar i Supabase...'
                    : `Bekräfta & spara ${previewReadyItems.length} uppgift(er)`}
                </span>
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {importPreviewItems.map((item, idx) => {
              const clean = normalizeTask(item.task);
              const taskCourse = item.task.course || targetCourse;
              const taskCourseDef =
                COURSE_CATALOG.find((c) => c.id === taskCourse) ??
                targetCourseDef;
              const normalizedPart = normalizeExamPart(item.task.part);
              const classifiedSubtopic = getTaskSubtopic(item.task);
              const hasExplicitSubtopic = Boolean(
                item.task.subtopic && item.task.subtopic.trim()
              );
              const isSkippedDuplicate =
                skipPreviewDuplicates && item.isDuplicate;
              const hasFormulaError = item.formulaIssues.length > 0;

              return (
                <div
                  key={item.tempId}
                  className={`rounded-2xl border bg-white p-4 shadow-xs transition ${
                    hasFormulaError
                      ? 'border-rose-400 ring-2 ring-rose-200'
                      : isSkippedDuplicate
                        ? 'border-amber-300 opacity-65'
                        : 'border-slate-200'
                  }`}
                >
                  {/* Metadata-kontrollrad för uppgiften */}
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900">
                        Import #{idx + 1}
                      </span>

                      {hasFormulaError ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 font-semibold text-rose-800">
                          <AlertTriangle className="h-3 w-3" />
                          <span>KaTeX-fel</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>KaTeX OK</span>
                        </span>
                      )}

                      {item.isDuplicate && (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-900">
                          {isSkippedDuplicate
                            ? 'Dubblett (hoppas över)'
                            : 'Dubblett (sparas ändå)'}
                        </span>
                      )}

                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                        Nivå {clean.level} ({clean.points.e} E · {clean.points.c}{' '}
                        C · {clean.points.a} A)
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${
                          isCalculatorAllowed(item.task)
                            ? 'bg-teal-50 text-teal-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        <Calculator className="h-3 w-3" />
                        <span>
                          {isCalculatorAllowed(item.task)
                            ? 'Med räknare'
                            : 'Utan räknare'}
                        </span>
                      </span>

                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 font-semibold text-purple-900 hover:bg-purple-100">
                        <input
                          type="checkbox"
                          checked={Boolean(item.task.isExamOnly)}
                          onChange={(e) =>
                            handleUpdatePreviewTask(item.tempId, {
                              isExamOnly: e.target.checked,
                            })
                          }
                          className="h-3 w-3 rounded border-purple-300 text-purple-600 focus:ring-purple-500"
                        />
                        <EyeOff className="h-3 w-3 text-purple-600" />
                        <span>Endast provbank</span>
                      </label>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemovePreviewItem(item.tempId)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Ta bort ur import</span>
                    </button>
                  </div>

                  {/* Snabbjustering av kurs, delprov, område & moment före sparande */}
                  <div className="mb-3 grid gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Tolkad kurs
                      </label>
                      <select
                        value={taskCourse}
                        onChange={(e) => {
                          const nextCourse = e.target.value as CourseName;
                          const nextDef =
                            COURSE_CATALOG.find((c) => c.id === nextCourse) ??
                            targetCourseDef;
                          const topicStillValid = nextDef.topics.some(
                            (t) => t.title === item.task.topic
                          );
                          handleUpdatePreviewTask(item.tempId, {
                            course: nextCourse,
                            extraCourses: (item.task.extraCourses ?? []).filter(
                              (c) => c !== nextCourse
                            ),
                            topic: topicStillValid
                              ? item.task.topic
                              : (nextDef.topics[0]?.title ?? item.task.topic),
                          });
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
                      >
                        {COURSE_CATALOG.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.shortTitle}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Delprov
                      </label>
                      <select
                        value={normalizedPart}
                        onChange={(e) => {
                          const nextPart = e.target.value as ExamPart;
                          handleUpdatePreviewTask(item.tempId, {
                            part: nextPart,
                            calculatorAllowed: nextPart === 'Delprov B' || nextPart === 'Delprov C',
                          });
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="Delprov A">{getPartOptionLabel(taskCourse, 'Delprov A')}</option>
                        <option value="Delprov B">{getPartOptionLabel(taskCourse, 'Delprov B')}</option>
                        {!COURSES_WITHOUT_GEOGEBRA_PART.includes(taskCourse) && (
                        <option value="Delprov C">{getPartOptionLabel(taskCourse, 'Delprov C')}</option>
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Ämnesområde
                      </label>
                      <select
                        value={item.task.topic}
                        onChange={(e) =>
                          handleUpdatePreviewTask(item.tempId, {
                            topic: e.target.value,
                            subtopic: undefined,
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
                      >
                        {taskCourseDef.topics.map((t) => (
                          <option key={t.title} value={t.title}>
                            {getTopicDisplayLabel(taskCourse, t.title)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                        <span>Moment</span>
                        <span
                          className={`rounded px-1.5 py-0.2 text-[10px] ${
                            hasExplicitSubtopic
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-sky-100 text-sky-800'
                          }`}
                        >
                          {hasExplicitSubtopic ? 'Angivet' : 'Auto-klassat'}
                        </span>
                      </label>
                      <input
                        type="text"
                        value={
                          hasExplicitSubtopic
                            ? (item.task.subtopic ?? '')
                            : classifiedSubtopic
                        }
                        onChange={(e) =>
                          handleUpdatePreviewTask(item.tempId, {
                            subtopic: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-sky-300 bg-white px-2.5 py-1.5 font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-sky-200/80 bg-sky-50/50 px-3 py-2 text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-sky-950">
                      <Link className="h-3.5 w-3.5 text-sky-600" />
                      <span>Även i kurser:</span>
                    </span>
                    {COURSE_CATALOG.filter((c) => c.id !== taskCourse).map(
                      (c) => {
                        const checked = (item.task.extraCourses ?? []).includes(
                          c.id
                        );
                        return (
                          <label
                            key={c.id}
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-0.5 font-medium transition ${
                              checked
                                ? 'border-sky-400 bg-sky-100 text-sky-950'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const current = item.task.extraCourses ?? [];
                                const next = e.target.checked
                                  ? Array.from(new Set([...current, c.id]))
                                  : current.filter((x) => x !== c.id);
                                handleUpdatePreviewTask(item.tempId, {
                                  extraCourses: next,
                                });
                              }}
                              className="h-3.5 w-3.5 rounded border-sky-300 text-sky-600 focus:ring-sky-500"
                            />
                            <span>{c.shortTitle}</span>
                          </label>
                        );
                      }
                    )}
                  </div>

                  {hasFormulaError && (
                    <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
                      <div className="font-bold">
                        KaTeX-fel i den här uppgiften:
                      </div>
                      <ul className="mt-1 list-disc pl-4">
                        {item.formulaIssues.map((iss, issueIdx) => (
                          <li key={issueIdx}>
                            <strong>{iss.field}</strong>: <code>{iss.formula}</code>{' '}
                            – {iss.error}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Renderad förhandsgranskning av uppgiften */}
                  <PreviewCardErrorBoundary>
                    <TaskCard task={clean} index={idx} showCourseBadge />
                  </PreviewCardErrorBoundary>
                </div>
              );
            })}
          </div>
        </div>
      )}
        </>
      )}

      {/* Provbyggare, betygsmatris, delbar provkod & elevlänk */}
      <div
        ref={examBuilderSectionRef}
        className="rounded-2xl border-2 border-indigo-200 bg-white p-5 shadow-sm no-print"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Provbyggare, betygsmatris & delbar elevlänk
                </h3>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    examSetTasks.length > 0
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {examSetTasks.length} uppgifter i provet
                </span>
                {examSetTasks.length > 0 && (
                  <span className="text-xs font-medium text-slate-600">
                    Maxpoäng: <strong>{examSetTotals.total} p</strong> (E{' '}
                    {examSetTotals.e} · C {examSetTotals.c} · A{' '}
                    {examSetTotals.a})
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Välj kurs och område nedan för att slumpa fram uppgifter, eller
                klicka på <strong>+ Lägg i häfte</strong> i databaslistan
                längst ner.
              </p>
            </div>
          </div>

          {examSetTasks.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setExamSetIds([]);
                setExpandedExamTaskIds({});
                setShowAllExamCardsInBuilder(false);
                setShowOnlyExamTasksInBank(false);
                setRandomSetFeedback(null);
                setExamBuilderNotice(null);
                setPublishedExamResult(null);
                setGradeOverrides({});
              }}
              className="rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              Töm provhäfte
            </button>
          )}
        </div>

        {examBuilderNotice && (
          <div
            className={`mt-3 flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              examBuilderNotice.variant === 'warning'
                ? 'border-amber-200 bg-amber-50 text-amber-950'
                : 'border-indigo-200 bg-indigo-50 text-indigo-950'
            }`}
          >
            <div className="flex items-center gap-2">
              {examBuilderNotice.variant === 'warning' ? (
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-indigo-600" />
              )}
              <span>{examBuilderNotice.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setExamBuilderNotice(null)}
              className="rounded p-0.5 opacity-60 hover:opacity-100"
              aria-label="Stäng meddelande"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Välj kurs, område, moment & delprov direkt i Provbyggaren */}
        <div className="mt-4 rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-950">
                <Shuffle className="h-4 w-4 text-indigo-600" />
                <span>Slumpa fram uppgifter till provet</span>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-purple-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-purple-900 hover:bg-purple-50">
                <input
                  type="checkbox"
                  checked={builderOnlyExamBank}
                  onChange={(e) => {
                    setBuilderOnlyExamBank(e.target.checked);
                    setRandomSetFeedback(null);
                  }}
                  className="h-3.5 w-3.5 rounded border-purple-300 text-purple-600 focus:ring-purple-500"
                />
                <EyeOff className="h-3 w-3 text-purple-600" />
                <span>Endast från provbanken (osedda av elever)</span>
              </label>
            </div>

            <span className="text-[11px] font-medium text-slate-600">
              Tillgängligt för urvalet:{' '}
              <strong className="text-emerald-800">
                {builderAvailableLevelCounts.e} E
              </strong>{' '}
              ·{' '}
              <strong className="text-amber-800">
                {builderAvailableLevelCounts.c} C
              </strong>{' '}
              ·{' '}
              <strong className="text-rose-800">
                {builderAvailableLevelCounts.a} A
              </strong>
            </span>
          </div>

          {/* Kurs-, områdes-, moment- & delprovsväljare */}
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="builder-course-select"
                className="mb-1 block text-[11px] font-semibold text-indigo-950"
              >
                Kurs
              </label>
              <select
                id="builder-course-select"
                value={builderCourse}
                onChange={(e) => {
                  setBuilderCourse(e.target.value as CourseName);
                  setBuilderTopic('ALL');
                  setBuilderSubtopic('ALL');
                  setRandomSetFeedback(null);
                }}
                className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                {COURSE_CATALOG.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.shortTitle}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="builder-topic-select"
                className="mb-1 block text-[11px] font-semibold text-indigo-950"
              >
                Område
              </label>
              <select
                id="builder-topic-select"
                value={builderTopic}
                onChange={(e) => {
                  setBuilderTopic(e.target.value);
                  setBuilderSubtopic('ALL');
                  setRandomSetFeedback(null);
                }}
                className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                <option value="ALL">Alla områden i kursen</option>
                {builderCourseDef.topics.map((t) => (
                  <option key={t.title} value={t.title}>
                    {getTopicDisplayLabel(builderCourse, t.title)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="builder-subtopic-select"
                className="mb-1 block text-[11px] font-semibold text-indigo-950"
              >
                Moment
              </label>
              <select
                id="builder-subtopic-select"
                value={builderSubtopic}
                onChange={(e) => {
                  setBuilderSubtopic(e.target.value);
                  setRandomSetFeedback(null);
                }}
                className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                <option value="ALL">
                  Alla moment ({builderAvailableSubtopics.length} st)
                </option>
                {builderAvailableSubtopics.map((st) => (
                  <option key={st.name} value={st.name}>
                    {st.name} ({st.count})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="builder-part-select"
                className="mb-1 block text-[11px] font-semibold text-indigo-950"
              >
                Delprov
              </label>
              <select
                id="builder-part-select"
                value={builderPart}
                onChange={(e) => {
                  setBuilderPart(e.target.value as ExamPart | 'ALL');
                  setRandomSetFeedback(null);
                }}
                className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                <option value="ALL">
                  {COURSES_WITHOUT_GEOGEBRA_PART.includes(builderCourse)
                    ? 'Alla delprov (A + B)'
                    : 'Alla delprov (A + B + C)'}
                </option>
                <option value="Delprov A">{getPartOptionLabel(builderCourse, 'Delprov A')}</option>
                <option value="Delprov B">{getPartOptionLabel(builderCourse, 'Delprov B')}</option>
                {!COURSES_WITHOUT_GEOGEBRA_PART.includes(builderCourse) && (
                  <option value="Delprov C">{getPartOptionLabel(builderCourse, 'Delprov C')}</option>
                  )}
              </select>
            </div>
          </div>

          {/* Antal E / C / A & slumpknapp */}
          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-indigo-200/60 pt-3">
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="random-count-e"
                className="rounded bg-emerald-100 px-2 py-1 text-xs font-bold text-emerald-900"
              >
                E
              </label>
              <input
                id="random-count-e"
                type="number"
                min={0}
                max={30}
                value={randomCountE}
                onChange={(e) => setRandomCountE(Number(e.target.value))}
                className="w-14 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <label
                htmlFor="random-count-c"
                className="rounded bg-amber-100 px-2 py-1 text-xs font-bold text-amber-900"
              >
                C
              </label>
              <input
                id="random-count-c"
                type="number"
                min={0}
                max={30}
                value={randomCountC}
                onChange={(e) => setRandomCountC(Number(e.target.value))}
                className="w-14 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <label
                htmlFor="random-count-a"
                className="rounded bg-rose-100 px-2 py-1 text-xs font-bold text-rose-900"
              >
                A
              </label>
              <input
                id="random-count-a"
                type="number"
                min={0}
                max={30}
                value={randomCountA}
                onChange={(e) => setRandomCountA(Number(e.target.value))}
                className="w-14 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {examSetTasks.length > 0 && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={replaceExistingSet}
                  onChange={(e) => setReplaceExistingSet(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Ersätt nuvarande häfte</span>
              </label>
            )}

            <button
              type="button"
              onClick={handleRandomizeForBuilder}
              disabled={requestedTotal === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span>
                {replaceExistingSet && examSetTasks.length > 0
                  ? `Slumpa nytt häfte (${requestedTotal} st)`
                  : `Slumpa fram i häfte (${requestedTotal} st)`}
              </span>
            </button>
          </div>

          {randomSetFeedback && (
            <div
              className={`mt-2.5 flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                randomSetFeedback.partial
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              {randomSetFeedback.partial ? (
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              )}
              <span>{randomSetFeedback.text}</span>
            </div>
          )}
        </div>

        {/* Tydlig sektion för uppgifterna som tillhör det skapade provet */}
        {examSetTasks.length > 0 && (
          <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
            <div className="grid gap-3 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Rubrik på prov / häfte
                </label>
                <input
                  type="text"
                  value={examSetTitle}
                  onChange={(e) => setExamSetTitle(e.target.value)}
                  placeholder={defaultExamTitlePlaceholder}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Skrivtid i provsimulatorn & utskrift (min)
                </label>
                <div className="flex items-center gap-1.5">
                  <Clock className="h-4 w-4 shrink-0 text-indigo-600" />
                  <input
                    type="number"
                    min={5}
                    max={300}
                    step={5}
                    value={examDurationMinutes}
                    onChange={(e) =>
                      setExamDurationMinutes(
                        Math.max(5, Number(e.target.value) || 60)
                      )
                    }
                    className="w-24 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                  <div className="flex gap-1">
                    {[45, 60, 90, 120].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setExamDurationMinutes(preset)}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                          examDurationMinutes === preset
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {preset}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Hjälpmedel i provsimulatorn & utskrift
                </label>
                <select
                  value={examCalcMode}
                  onChange={(e) =>
                    setExamCalcMode(e.target.value as ExamCalculatorMode)
                  }
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                >
                  <option value="auto">Enligt respektive uppgift</option>
                  <option value="forbidden">
                    Ej miniräknare (hela provet)
                  </option>
                  <option value="allowed">
                    Miniräknare tillåten (hela provet)
                  </option>
                </select>
              </div>
            </div>

            {/* Dedikerad lista: Uppgifter som ingår i detta prov */}
            <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50/35 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/80 pb-2.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-emerald-700 px-2.5 py-0.5 text-xs font-bold text-white">
                      Aktuellt prov
                    </span>
                    <h4 className="text-xs font-bold text-emerald-950 sm:text-sm">
                      Uppgifter som ingår i detta prov ({examSetTasks.length}{' '}
                      st)
                    </h4>
                  </div>
                  <p className="mt-0.5 text-[11px] text-emerald-900/80">
                    Endast dessa uppgifter kommer med i provkoden,
                    simulatorlänken och utskriften. Klicka på{' '}
                    <strong>Visa kort</strong> för att granska hela uppgiften
                    direkt här.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setShowAllExamCardsInBuilder((prev) => !prev)
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                  >
                    {showAllExamCardsInBuilder ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>Kompakt lista</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        <span>Visa alla uppgiftskort i provet</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {examSetTasks.map((t, i) => {
                  const clean = normalizeTask(t);
                  const sid = formatTaskShortId(t);
                  const calcAllowed = isCalculatorAllowed(t);
                  const isCardExpanded =
                    showAllExamCardsInBuilder ||
                    Boolean(expandedExamTaskIds[clean.id]);

                  return (
                    <div
                      key={clean.id}
                      className="overflow-hidden rounded-xl border border-emerald-200 bg-white shadow-2xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                          <span className="shrink-0 rounded-lg bg-emerald-700 px-2.5 py-0.5 font-bold text-white">
                            Uppgift {i + 1}
                          </span>
                          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                            {sid}
                          </span>
                          <span className="shrink-0 font-semibold text-slate-800">
                            {getTopicDisplayLabel(t.course, clean.topic)}
                          </span>
                          <span className="shrink-0 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800 ring-1 ring-sky-200">
                            {getTaskSubtopic(t, builderCourse)}
                          </span>
                          <span className="shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-800">
                            Nivå {clean.level} ({clean.points.e}/
                            {clean.points.c}/{clean.points.a})
                          </span>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              calcAllowed
                                ? 'bg-teal-50 text-teal-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            <Calculator className="h-3 w-3" />
                            <span>
                              {calcAllowed ? 'Med räknare' : 'Utan räknare'}
                            </span>
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          {!showAllExamCardsInBuilder && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedExamTaskIds((prev) => ({
                                  ...prev,
                                  [clean.id]: !prev[clean.id],
                                }))
                              }
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                                isCardExpanded
                                  ? 'border-indigo-300 bg-indigo-50 text-indigo-900'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {isCardExpanded ? (
                                <>
                                  <EyeOff className="h-3 w-3" />
                                  <span>Dölj kort</span>
                                </>
                              ) : (
                                <>
                                  <Eye className="h-3 w-3" />
                                  <span>Visa kort</span>
                                </>
                              )}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleMoveExamSetItem(i, -1)}
                            disabled={i === 0}
                            title="Flytta upp i provet"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveExamSetItem(i, 1)}
                            disabled={i === examSetTasks.length - 1}
                            title="Flytta ner i provet"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleExamSet(clean)}
                            title="Ta bort ur provet"
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/70 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Ta bort</span>
                          </button>
                        </div>
                      </div>

                      {!isCardExpanded && (
                        <div className="border-t border-slate-100 bg-slate-50/60 px-3.5 py-1.5 text-xs text-slate-600">
                          {getPromptSnippet(clean.prompt)}
                        </div>
                      )}

                      {isCardExpanded && (
                        <div className="border-t border-emerald-100 bg-slate-50/50 p-3">
                          <TaskCard
                            task={t}
                            index={i}
                            showCourseBadge
                            isInExamSet
                            onToggleExamSet={handleToggleExamSet}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Betygsmatris & NP-poänggränser */}
            <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start gap-2">
                  <Award className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-900">
                      <span>Betygsmatris & NP-poänggränser (förslag)</span>
                      <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-slate-700 ring-1 ring-slate-200">
                        Max: {examSetTotals.total} p (varav {examSetTotals.ca}{' '}
                        C/A · {examSetTotals.a} A)
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      Beräknat enligt Skolverkets riktlinjer (ca 30 % E, 45 % D,
                      60 % C, 75 % B, 85 % A samt krav på C- och A-poäng).
                      Justera siffrorna direkt vid behov – de följer med till
                      utskriften.
                    </p>
                  </div>
                </div>

                {hasGradeOverrides && (
                  <button
                    type="button"
                    onClick={() => setGradeOverrides({})}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Återställ förslag</span>
                  </button>
                )}
              </div>

              <div className="overflow-x-auto rounded-lg border border-amber-200/80 bg-white">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600">
                      <th className="py-2 pr-3 pl-3 font-semibold">Betyg</th>
                      <th className="px-3 py-2 font-semibold">
                        Minst totalpoäng (av {examSetTotals.total} p)
                      </th>
                      <th className="px-3 py-2 font-semibold">
                        Varav minst C/A-poäng (av {examSetTotals.ca} p)
                      </th>
                      <th className="py-2 pr-3 pl-3 font-semibold">
                        Varav minst A-poäng (av {examSetTotals.a} p)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {effectiveGradeMatrix.map((row) => {
                      const badgeStyle =
                        row.grade === 'A'
                          ? 'bg-emerald-100 text-emerald-900'
                          : row.grade === 'B'
                            ? 'bg-teal-100 text-teal-900'
                            : row.grade === 'C'
                              ? 'bg-sky-100 text-sky-900'
                              : row.grade === 'D'
                                ? 'bg-indigo-100 text-indigo-900'
                                : 'bg-amber-100 text-amber-900';

                      return (
                        <tr key={row.grade}>
                          <td className="py-1.5 pr-3 pl-3 font-bold">
                            <span
                              className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-extrabold ${badgeStyle}`}
                            >
                              {row.grade}
                            </span>
                          </td>
                          <td className="px-3 py-1.5">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={0}
                                max={examSetTotals.total}
                                value={row.totalMin}
                                onChange={(e) =>
                                  handleUpdateGradeThreshold(
                                    row.grade,
                                    'totalMin',
                                    Number(e.target.value)
                                  )
                                }
                                aria-label={`Minst totalpoäng för ${row.grade}`}
                                className="w-16 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-center font-mono text-xs font-bold text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                              />
                              <span className="text-[11px] text-slate-400">
                                p
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-1.5">
                            {row.grade === 'E' || examSetTotals.ca === 0 ? (
                              <span className="text-slate-400">–</span>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={examSetTotals.ca}
                                  value={row.caMin}
                                  onChange={(e) =>
                                    handleUpdateGradeThreshold(
                                      row.grade,
                                      'caMin',
                                      Number(e.target.value)
                                    )
                                  }
                                  aria-label={`Minst C/A-poäng för ${row.grade}`}
                                  className="w-16 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-center font-mono text-xs font-bold text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                                />
                                <span className="text-[11px] text-slate-400">
                                  p
                                </span>
                              </div>
                            )}
                          </td>
                          <td className="py-1.5 pr-3 pl-3">
                            {(row.grade !== 'B' && row.grade !== 'A') ||
                            examSetTotals.a === 0 ? (
                              <span className="text-slate-400">–</span>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={examSetTotals.a}
                                  value={row.aMin}
                                  onChange={(e) =>
                                    handleUpdateGradeThreshold(
                                      row.grade,
                                      'aMin',
                                      Number(e.target.value)
                                    )
                                  }
                                  aria-label={`Minst A-poäng för ${row.grade}`}
                                  className="w-16 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-center font-mono text-xs font-bold text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                                />
                                <span className="text-[11px] text-slate-400">
                                  p
                                </span>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePublishExamCode}
                  disabled={publishingExamCode}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>
                    {publishingExamCode
                      ? 'Skapar provkod...'
                      : 'Publicera provkod (6 tecken)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyShareUrl}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  {copiedShareUrl ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Häfteslänk kopierad!</span>
                    </>
                  ) : (
                    <>
                      <Link className="h-3.5 w-3.5" />
                      <span>Kopiera häfteslänk</span>
                    </>
                  )}
                </button>

                {onPreviewSet && (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 p-1">
                    <select
                      value={examPrintMode}
                      onChange={(e) =>
                        setExamPrintMode(e.target.value as ExamPrintMode)
                      }
                      aria-label="Välj utskriftsläge"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="student">Elevhäfte (endast uppgifter)</option>
                      <option value="teacher_key">Lärarfacit (kortfacit + poäng)</option>
                      <option value="full_grading">
                        Fullständigt bedömningsstöd (lösning + bedömning)
                      </option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        onPreviewSet(
                          examSetIds,
                          examSetTitle,
                          examPrintMode === 'student' ? true : lockSetAnswers,
                          {
                            durationMinutes: examDurationMinutes,
                            calculatorMode: examCalcMode,
                            gradeMatrix: effectiveGradeMatrix,
                            printMode: examPrintMode,
                          }
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Öppna & skriv ut</span>
                    </button>
                  </div>
                )}
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
                <input
                  type="checkbox"
                  checked={lockSetAnswers}
                  onChange={(e) => setLockSetAnswers(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Dölj facit i häfteslänken</span>
              </label>
            </div>

            {publishedExamResult && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50/90 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-emerald-950">
                      Provet är publicerat för provsimulatorn!
                    </div>
                    <p className="mt-0.5 text-xs text-emerald-900/80">
                      Eleverna kan gå till <strong>Slutprov</strong> och ange
                      provkoden nedan, eller öppna direktlänken.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="rounded-xl border border-emerald-400 bg-white px-3.5 py-1.5 font-mono text-base font-extrabold tracking-widest text-emerald-900">
                      {publishedExamResult.code}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        handleCopyExamCode(publishedExamResult.code)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                    >
                      {copiedExamCode === publishedExamResult.code ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          <span>Kod kopierad!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Kopiera kod</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleCopyExamSimUrl(publishedExamResult.code)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      {copiedExamSimLink === publishedExamResult.code ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Simulatorlänk kopierad!</span>
                        </>
                      ) : (
                        <>
                          <Link className="h-3.5 w-3.5" />
                          <span>Kopiera simulatorlänk</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}


        {/* Lista över publicerade provkoder med kursfilter, klass-tagg, återladdning & parallellprov */}
        {visiblePublishedExamSets.length > 0 && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-slate-800">
                <KeyRound className="h-3.5 w-3.5 text-indigo-600" />
                <span>
                  {isAdmin
                    ? `Publicerade provkoder (${filteredPublishedExamSets.length} av ${visiblePublishedExamSets.length})`
                    : `Dina publicerade provkoder (${filteredPublishedExamSets.length} av ${visiblePublishedExamSets.length})`}
                </span>
              </div>

              {examCodeCourses.length > 1 && (
                <select
                  value={examCodeCourseFilter}
                  onChange={(e) => setExamCodeCourseFilter(e.target.value)}
                  aria-label="Filtrera provkoder per kurs"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="ALL">Alla kurser</option>
                  {examCodeCourses.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/60">
              {filteredPublishedExamSets.map((item) => {
                const tag = examCodeTags[item.code];
                const isEditingTag = editingTagCode === item.code;
                const isResultsOpen = openResultsCode === item.code;
                const resultsList = examResultsByCode[item.code] || [];
                const isLoadingResults = loadingResultsCode === item.code;
                const avgTotal =
  resultsList.length > 0
    ? Math.round(
        (resultsList.reduce((sum, r) => sum + r.totalPoints, 0) /
          resultsList.length) *
          10
      ) / 10
    : 0;

const avgE =
  resultsList.length > 0
    ? Math.round(
        (resultsList.reduce((sum, r) => sum + r.pointsE, 0) /
          resultsList.length) *
          10
      ) / 10
    : 0;

const avgC =
  resultsList.length > 0
    ? Math.round(
        (resultsList.reduce((sum, r) => sum + r.pointsC, 0) /
          resultsList.length) *
          10
      ) / 10
    : 0;

const avgA =
  resultsList.length > 0
    ? Math.round(
        (resultsList.reduce((sum, r) => sum + r.pointsA, 0) /
          resultsList.length) *
          10
      ) / 10
    : 0;

const gradeNumericMap: Record<string, number> = {
  F: 0,
  E: 1,
  D: 2,
  C: 3,
  B: 4,
  A: 5,
};
const gradedResults = resultsList.filter(
  (r) => r.grade && r.grade.toUpperCase() in gradeNumericMap
);
const avgGradeLabel =
  gradedResults.length > 0
    ? ['F', 'E', 'D', 'C', 'B', 'A'][
        Math.round(
          gradedResults.reduce(
            (sum, r) => sum + gradeNumericMap[r.grade.toUpperCase()],
            0
          ) / gradedResults.length
        )
      ]
    : '';

                return (
                  <div key={item.code}>
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg border border-indigo-200 bg-white px-2 py-0.5 font-mono font-extrabold tracking-wider text-indigo-900">
                        {item.code}
                      </span>
                      <span className="font-semibold text-slate-800">
                        {item.title || 'Namnlöst prov'}
                      </span>
                      <span className="text-slate-500">
                        {item.course} · {item.shortIds.length} uppg. ·{' '}
                        {item.durationMinutes} min
                      </span>
                      {isAdmin && item.createdBy && (
                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                          {item.createdBy}
                        </span>
                      )}

                      {isEditingTag ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleSaveExamCodeTag(item.code);
                          }}
                          className="inline-flex items-center gap-1"
                        >
                          <input
                            type="text"
                            value={tagDraft}
                            onChange={(e) => setTagDraft(e.target.value)}
                            placeholder="t.ex. NA24A – vt26"
                            autoFocus
                            className="w-32 rounded-lg border border-indigo-300 bg-white px-2 py-0.5 text-[11px] text-slate-900 focus:border-indigo-500 focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="rounded-md bg-indigo-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-indigo-700"
                          >
                            Spara
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTagCode(null);
                              setTagDraft('');
                            }}
                            className="rounded-md px-1.5 py-0.5 text-[11px] text-slate-500 hover:text-slate-800"
                          >
                            Avbryt
                          </button>
                        </form>
                      ) : tag ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTagCode(item.code);
                            setTagDraft(tag);
                          }}
                          title="Klicka för att ändra tagg"
                          className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          {tag}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTagCode(item.code);
                            setTagDraft('');
                          }}
                          className="rounded-full border border-dashed border-slate-300 px-2 py-0.5 text-[11px] font-medium text-slate-500 hover:border-indigo-300 hover:text-indigo-700"
                        >
                          + Tagg
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => handleToggleExamResults(item.code)}
                        title="Visa inlämnade elevresultat för den här provkoden"
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold transition ${
                          isResultsOpen
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-indigo-200 bg-white text-indigo-800 hover:bg-indigo-50'
                        }`}
                      >
                        <BarChart3 className="h-3 w-3" />
                        <span>
                          {isResultsOpen ? 'Dölj resultat' : 'Resultat'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLoadExamIntoBuilder(item)}
                        title="Ladda in uppgifter, rubrik, skrivtid och räknarläge i provbyggaren"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-800 hover:bg-slate-100"
                      >
                        <ArrowUpCircle className="h-3 w-3 text-indigo-600" />
                        <span>Öppna i provbyggaren</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCreateParallelExam(item)}
                        title="Skapa ett B-prov genom att byta ut varje uppgift mot en annan med samma moment och E/C/A-nivå"
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 font-semibold text-amber-950 hover:bg-amber-100"
                      >
                        <Shuffle className="h-3 w-3 text-amber-700" />
                        <span>Skapa parallellprov</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyExamCode(item.code)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        {copiedExamCode === item.code ? (
                          <Check className="h-3 w-3 text-emerald-600" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>
                          {copiedExamCode === item.code ? 'Kopierad' : 'Kod'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyExamSimUrl(item.code)}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-800 hover:bg-indigo-100"
                      >
                        {copiedExamSimLink === item.code ? (
                          <Check className="h-3 w-3 text-emerald-600" />
                        ) : (
                          <Link className="h-3 w-3" />
                        )}
                        <span>
                          {copiedExamSimLink === item.code
                            ? 'Länk kopierad'
                            : 'Simulatorlänk'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeletePublishedExam(item.code)}
                        disabled={deletingExamCode === item.code}
                        title="Ta bort provkod"
                        className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      </div>
                  </div>

                  {isResultsOpen && (
                    <div className="border-t border-indigo-100 bg-white px-4 py-3 text-xs">
                      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-bold text-slate-900">
                            Resultat för {item.code}
                          </span>
                          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-semibold text-indigo-800">
                            {resultsList.length} inlämning(ar)
                          </span>
                          {resultsList.length > 0 && (
  <>
    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-800">
      Snitt: {avgTotal} p
    </span>
    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
      E: {avgE} · C: {avgC} · A: {avgA}
    </span>
    {avgGradeLabel && (
      <span className="rounded-full bg-purple-50 px-2.5 py-0.5 font-semibold text-purple-800">
        Föreslaget betygssnitt: {avgGradeLabel}
      </span>
    )}
  </>
)}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleExamResults(item.code)}
                          className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
                        >
                          Stäng
                        </button>
                      </div>
                      {resultsList.some((r) => r.taskScores && Object.keys(r.taskScores).length > 0) && (() => {
  const taskStats: Record<string, { sum: number; count: number; zeroCount: number }> = {};

  resultsList.forEach((r) => {
    if (!r.taskScores) return;
    Object.entries(r.taskScores).forEach(([taskKey, score]) => {
      const numericScore = Number(score) || 0;
      if (!taskStats[taskKey]) {
        taskStats[taskKey] = { sum: 0, count: 0, zeroCount: 0 };
      }
      taskStats[taskKey].sum += numericScore;
      taskStats[taskKey].count += 1;
      if (numericScore === 0) {
        taskStats[taskKey].zeroCount += 1;
      }
    });
  });

  const rows = Object.entries(taskStats)
    .map(([taskKey, s]) => ({
      taskKey,
      avg: Math.round((s.sum / s.count) * 10) / 10,
      count: s.count,
      zeroCount: s.zeroCount,
      zeroPct: Math.round((s.zeroCount / s.count) * 100),
    }))
    .sort((a, b) => b.zeroPct - a.zeroPct || a.avg - b.avg);

  return (
    <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="mb-2 text-xs font-bold text-slate-800">
        Resultat per uppgift (svårast först)
      </div>
      <div className="flex flex-wrap gap-2">
        {rows.map((row) => (
          <div
            key={row.taskKey}
            className={`rounded-lg border px-2.5 py-1.5 text-xs ${
              row.zeroPct >= 50
                ? 'border-rose-200 bg-rose-50 text-rose-900'
                : row.zeroPct >= 25
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            <span className="font-mono font-bold">{row.taskKey}</span>
            <span className="ml-1.5">Snitt: {row.avg} p</span>
            <span className="ml-1.5 opacity-80">
              ({row.zeroCount}/{row.count} fick 0 p)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
})()}

                      {isLoadingResults ? (
                        <p className="py-2 text-slate-500">
                          Hämtar provresultat...
                        </p>
                      ) : resultsList.length === 0 ? (
                        <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-slate-500">
                          Inga elever har skickat in resultat för den här
                          provkoden ännu.
                        </p>
                      ) : (
                        <div className="overflow-x-auto rounded-lg border border-slate-200">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                                <th className="px-3 py-1.5 font-semibold">
                                  Elev
                                </th>
                                <th className="px-3 py-1.5 font-semibold">
                                  Klass
                                </th>
                                <th className="px-2 py-1.5 text-center font-semibold text-emerald-700">
                                  E
                                </th>
                                <th className="px-2 py-1.5 text-center font-semibold text-amber-700">
                                  C
                                </th>
                                <th className="px-2 py-1.5 text-center font-semibold text-rose-700">
                                  A
                                </th>
                                <th className="px-3 py-1.5 text-right font-semibold">
                                  Totalt
                                </th>
                                <th className="px-3 py-1.5 text-center font-semibold">
                                  Betyg
                                </th>
                                <th className="px-3 py-1.5 text-right font-semibold">
                                  Inlämnat
                                </th>
                                <th className="px-2 py-1.5" />
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {resultsList.map((res) => (
                                <tr key={res.id} className="hover:bg-slate-50">
                                  <td className="px-3 py-1.5 font-semibold text-slate-900">
                                    {res.studentName}
                                  </td>
                                  <td className="px-3 py-1.5 text-slate-600">
                                    {res.className || '–'}
                                  </td>
                                  <td className="px-2 py-1.5 text-center font-medium text-emerald-800">
                                    {res.pointsE}
                                  </td>
                                  <td className="px-2 py-1.5 text-center font-medium text-amber-800">
                                    {res.pointsC}
                                  </td>
                                  <td className="px-2 py-1.5 text-center font-medium text-rose-800">
                                    {res.pointsA}
                                  </td>
                                  <td className="px-3 py-1.5 text-right font-bold text-slate-900">
                                    {res.totalPoints}
                                    {res.maxPoints > 0
                                      ? ` / ${res.maxPoints}`
                                      : ''}
                                  </td>
                                  <td className="px-3 py-1.5 text-center">
                                    {res.grade ? (
                                      <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-bold text-indigo-800">
                                        {res.grade}
                                      </span>
                                    ) : (
                                      <span className="text-slate-400">–</span>
                                    )}
                                  </td>
                                  <td className="px-3 py-1.5 text-right text-[11px] text-slate-500">
                                    {new Date(res.submittedAt).toLocaleString(
                                      'sv-SE',
                                      {
                                        dateStyle: 'short',
                                        timeStyle: 'short',
                                      }
                                    )}
                                  </td>
                                  <td className="px-2 py-1.5 text-right">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleDeleteExamResult(
                                          item.code,
                                          res.id
                                        )
                                      }
                                      disabled={deletingResultId === res.id}
                                      title="Ta bort resultat"
                                      className="rounded p-1 text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {isAdmin && (
      /* Sök, snabbfilter för kvalitetsgranskning, batch-uppdatering & databasens uppgiftslista */
      <div ref={taskListSectionRef} className="space-y-4">
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm no-print">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-slate-700">
                  <Database className="h-3 w-3 text-slate-500" />
                  <span>Databas</span>
                </span>
                <h3 className="text-base font-bold text-slate-900">
                  {showOnlyExamTasksInBank && examSetTasks.length > 0
                    ? `Uppgifter som tillhör aktuellt prov (${examSetTasks.length} st)`
                    : isSearching
                      ? `Sökresultat i databasen (${filteredTasks.length} träffar)`
                      : `Alla sparade uppgifter i ${activeCourseDef.shortTitle} (${filteredTasks.length})`}
                </h3>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Uppgifter som redan ingår i ditt prov är markerade med grön ram
                och bricka. Du kan även filtrera listan nedan till att enbart
                visa provets uppgifter.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {examSetTasks.length > 0 && (
                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setShowOnlyExamTasksInBank(false);
                      setVisibleLimit(25);
                    }}
                    className={`rounded-lg px-3 py-1.5 transition ${
                      !showOnlyExamTasksInBank
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Alla i databasen ({sharedTasks.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowOnlyExamTasksInBank(true);
                      setVisibleLimit(100);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                      showOnlyExamTasksInBank
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'text-emerald-800 hover:bg-emerald-50'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Endast i aktuellt prov ({examSetTasks.length})</span>
                  </button>
                </div>
              )}

{!isSearching && !showOnlyExamTasksInBank && (
                <button
                  type="button"
                  onClick={handleCopyFilterTrainingUrl}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-100"
                >
                  {copiedTrainingUrl ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span className="text-emerald-900">
                        Träningslänk kopierad!
                      </span>
                    </>
                  ) : (
                    <>
                      <Link className="h-3.5 w-3.5 text-indigo-600" />
                      <span>Kopiera träningslänk för filtret</span>
                    </>
                  )}
                </button>
              )}

              {displayedTasks.length > 0 && (
                <>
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
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
                  >
                    <Printer className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Skriv ut / Spara PDF</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Trevägsfilter: Alla / Övningsbank / Endast provbank */}
          {!showOnlyExamTasksInBank && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
              <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setVisibilityFilter('ALL');
                    setVisibleLimit(25);
                  }}
                  className={`rounded-lg px-3 py-1.5 transition ${
                    visibilityFilter === 'ALL'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Alla uppgifter ({sharedTasks.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVisibilityFilter('STUDENT_VISIBLE');
                    setVisibleLimit(25);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                    visibilityFilter === 'STUDENT_VISIBLE'
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'text-emerald-900 hover:bg-emerald-50'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Övningsbank · Elever ({studentVisibleCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVisibilityFilter('EXAM_ONLY');
                    setVisibleLimit(25);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                    visibilityFilter === 'EXAM_ONLY'
                      ? 'bg-purple-700 text-white shadow-2xs'
                      : 'text-purple-900 hover:bg-purple-50'
                  }`}
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>
                    Endast provbank · Dold ({examOnlyCount} i kursen ·{' '}
                    {totalExamOnlyCount} totalt)
                  </span>
                </button>
              </div>

              {visibilityFilter === 'EXAM_ONLY' && (
                <span className="text-[11px] font-medium text-purple-800">
                  Visar endast uppgifter som är dolda för elever i Supabase.
                </span>
              )}
            </div>
          )}

          {/* Snabbfilter för kvalitetsgranskning */}
          {!isSearching && !showOnlyExamTasksInBank && (
            <div className="flex flex-wrap items-center gap-1.5 border-y border-slate-100 py-2.5">
              <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-600" />
                <span>Kvalitetsfilter:</span>
              </span>

              <button
                type="button"
                onClick={() => {
                  setQualityFilter('ALL');
                  setVisibleLimit(25);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  qualityFilter === 'ALL'
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>Alla ({sharedTasks.length})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setQualityFilter((prev) =>
                    prev === 'MISSING_SHORT_ANSWER'
                      ? 'ALL'
                      : 'MISSING_SHORT_ANSWER'
                  );
                  setVisibleLimit(25);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  qualityFilter === 'MISSING_SHORT_ANSWER'
                    ? 'border-rose-600 bg-rose-600 text-white'
                    : qualityCounts.missingShortAnswer > 0
                      ? 'border-rose-200 bg-rose-50/70 text-rose-800 hover:bg-rose-100'
                      : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
                }`}
              >
                <span>Saknar kortfacit</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                    qualityFilter === 'MISSING_SHORT_ANSWER'
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-slate-800'
                  }`}
                >
                  {qualityCounts.missingShortAnswer}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setQualityFilter((prev) =>
                    prev === 'MISSING_HINT' ? 'ALL' : 'MISSING_HINT'
                  );
                  setVisibleLimit(25);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  qualityFilter === 'MISSING_HINT'
                    ? 'border-amber-600 bg-amber-600 text-white'
                    : qualityCounts.missingHint > 0
                      ? 'border-amber-200 bg-amber-50/70 text-amber-900 hover:bg-amber-100'
                      : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
                }`}
              >
                <span>Saknar ledtråd</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                    qualityFilter === 'MISSING_HINT'
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-slate-800'
                  }`}
                >
                  {qualityCounts.missingHint}
                </span>
              </button>
              {qualityFilter === 'MISSING_HINT' &&
                qualityCounts.missingHint > 0 && (
                  <button
                    type="button"
                    onClick={handleCopyMissingHintsPrompt}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-900 transition hover:bg-indigo-100"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                    <span>
                      Kopiera AI-prompt (
                      {Math.min(10, qualityCounts.missingHint)} st)
                    </span>
                  </button>
                )}

              <button
                type="button"
                onClick={() => {
                  setQualityFilter((prev) =>
                    prev === 'AUTO_SUBTOPIC' ? 'ALL' : 'AUTO_SUBTOPIC'
                  );
                  setVisibleLimit(25);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  qualityFilter === 'AUTO_SUBTOPIC'
                    ? 'border-sky-600 bg-sky-600 text-white'
                    : qualityCounts.autoSubtopic > 0
                      ? 'border-sky-200 bg-sky-50/70 text-sky-900 hover:bg-sky-100'
                      : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
                }`}
              >
                <span>Endast auto-moment</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                    qualityFilter === 'AUTO_SUBTOPIC'
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-slate-800'
                  }`}
                >
                  {qualityCounts.autoSubtopic}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setQualityFilter((prev) =>
                    prev === 'MISSING_GRADING' ? 'ALL' : 'MISSING_GRADING'
                  );
                  setVisibleLimit(25);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  qualityFilter === 'MISSING_GRADING'
                    ? 'border-purple-600 bg-purple-600 text-white'
                    : qualityCounts.missingGrading > 0
                      ? 'border-purple-200 bg-purple-50/70 text-purple-900 hover:bg-purple-100'
                      : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
                }`}
              >
                <span>Saknar bedömning</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                    qualityFilter === 'MISSING_GRADING'
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-slate-800'
                  }`}
                >
                  {qualityCounts.missingGrading}
                </span>
              </button>
            </div>
          )}

          {/* Sökfält & vanliga filter */}
          {!showOnlyExamTasksInBank && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[210px] flex-1 sm:w-60">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setVisibleLimit(25);
                  }}
                  placeholder="Sök ID (t.ex. Ma1c-80HOX) eller text..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-8 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setVisibleLimit(25);
                    }}
                    aria-label="Rensa sökning"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {!isSearching && (
                <>
                  <select
                    value={partFilter}
                    onChange={(e) => {
                      setPartFilter(e.target.value as ExamPart | 'ALL');
                      setVisibleLimit(25);
                    }}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="ALL">Alla delprov</option>
                    <option value="Delprov A">{getPartOptionLabel(activeCourse, 'Delprov A')}</option>
                    <option value="Delprov B">{getPartOptionLabel(activeCourse, 'Delprov B')}</option>
                    {!COURSES_WITHOUT_GEOGEBRA_PART.includes(activeCourse) && (
                      <option value="Delprov C">{getPartOptionLabel(activeCourse, 'Delprov C')}</option>
                    )}
                  </select>

                  <select
                    value={topicFilter}
                    onChange={(e) => {
                      setTopicFilter(e.target.value);
                      setSubtopicFilter('ALL');
                      setVisibleLimit(25);
                    }}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="ALL">Alla ämnesområden</option>
                    {activeCourseDef.topics.map((t) => (
                      <option key={t.title} value={t.title}>
                        {getTopicDisplayLabel(activeCourse, t.title)}
                      </option>
                    ))}
                  </select>

                  {availableSubtopics.length > 0 && (
                    <select
                      value={subtopicFilter}
                      onChange={(e) => {
                        setSubtopicFilter(e.target.value);
                        setVisibleLimit(25);
                      }}
                      className="rounded-xl border border-sky-200 bg-sky-50/50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-sky-500 focus:bg-white focus:outline-none"
                    >
                      <option value="ALL">
                        Alla moment ({availableSubtopics.length} st)
                      </option>
                      {availableSubtopics.map((st) => (
                        <option key={st.name} value={st.name}>
                          {st.name} ({st.count})
                        </option>
                      ))}
                    </select>
                  )}

                  <select
                    value={levelFilter}
                    onChange={(e) => {
                      setLevelFilter(e.target.value as LevelFilter);
                      setVisibleLimit(25);
                    }}
                    className="rounded-xl border border-purple-200 bg-purple-50/50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-purple-500 focus:bg-white focus:outline-none"
                  >
                    <option value="Alla">Alla nivåer (E / C / A)</option>
                    <option value="E">Nivå E</option>
                    <option value="C">Nivå C</option>
                    <option value="A">Nivå A</option>
                    <option value="E,C">Nivå E & C</option>
                    <option value="C,A">Nivå C & A</option>
                  </select>
                </>
              )}
            </div>
          )}

          {/* Markera alla visade / valstatus */}
          {displayedTasks.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-slate-700 hover:text-indigo-700">
                  <input
                    type="checkbox"
                    checked={allDisplayedSelected}
                    onChange={handleToggleSelectAllDisplayed}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>
                    {allDisplayedSelected
                      ? `Avmarkera visade (${displayedTasks.length} st)`
                      : `Markera alla visade (${displayedTasks.length} st)`}
                  </span>
                </label>

                {selectedTaskIds.length > 0 && (
                  <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 font-bold text-indigo-800">
                    {selectedTaskIds.length} markerade
                  </span>
                )}
              </div>

              {selectedTaskIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedTaskIds([])}
                  className="font-medium text-slate-500 hover:text-rose-600"
                >
                  Rensa markering
                </button>
              )}
            </div>
          )}

          {copiedTrainingUrl && (
            <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-900">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>
                Delbar träningslänk kopierad för{' '}
                <strong>{activeFilterSummary}</strong> – klistra in direkt i
                Google Classroom eller Teams!
              </span>
            </div>
          )}
        </div>

        {/* Batch-verktygsrad när >= 1 uppgift är markerad */}
        {selectedTaskIds.length > 0 && (
          <div className="rounded-2xl border-2 border-indigo-400 bg-indigo-50/95 p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-950">
                <Layers className="h-4 w-4 text-indigo-600" />
                <span>
                  Massredigera {selectedTaskIds.length} markerad(e) uppgift(er)
                </span>
              </div>
              <span className="text-[11px] text-indigo-900/80">
                Lämna fält som ”Behåll befintligt” om de inte ska ändras.
              </span>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-indigo-950">
                  Kurs
                </label>
                <select
                  value={batchCourse}
                  onChange={(e) => {
                    setBatchCourse(e.target.value as CourseName | 'NO_CHANGE');
                    setBatchTopic('NO_CHANGE');
                    setBatchSubtopic('NO_CHANGE');
                  }}
                  disabled={batchSaving}
                  className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="NO_CHANGE">— Behåll befintlig kurs —</option>
                  {COURSE_CATALOG.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortTitle}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-indigo-950">
                  Delprov & räknare
                </label>
                <select
                  value={batchPart}
                  onChange={(e) =>
                    setBatchPart(e.target.value as ExamPart | 'NO_CHANGE')
                  }
                  disabled={batchSaving}
                  className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="NO_CHANGE">— Behåll befintligt delprov —</option>
                  <option value="Delprov A">{getPartOptionLabel(effectiveBatchCourse, 'Delprov A')}</option>
                  <option value="Delprov B">{getPartOptionLabel(effectiveBatchCourse, 'Delprov B')}</option>
                  {!COURSES_WITHOUT_GEOGEBRA_PART.includes(effectiveBatchCourse) && (
                    <option value="Delprov C">{getPartOptionLabel(effectiveBatchCourse, 'Delprov C')}</option>
                  )}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-indigo-950">
                  Ämnesområde
                </label>
                <select
                  value={batchTopic}
                  onChange={(e) => {
                    setBatchTopic(e.target.value);
                    setBatchSubtopic('NO_CHANGE');
                  }}
                  disabled={batchSaving}
                  className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="NO_CHANGE">— Behåll befintligt område —</option>
                  {effectiveBatchCourseDef.topics.map((t) => (
                    <option key={t.title} value={t.title}>
                      {getTopicDisplayLabel(effectiveBatchCourse, t.title)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-indigo-950">
                  Moment (fastställt)
                </label>
                {batchTopic !== 'NO_CHANGE' ? (
                  <select
                    value={batchSubtopic}
                    onChange={(e) => setBatchSubtopic(e.target.value)}
                    disabled={batchSaving}
                    className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="NO_CHANGE">— Behåll befintligt —</option>
                    {batchAvailableSubtopics.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                    <option value="__CUSTOM__">+ Skriv eget moment...</option>
                  </select>
                ) : (
                  <input
                    type="text"
                    value={batchCustomSubtopic}
                    onChange={(e) => setBatchCustomSubtopic(e.target.value)}
                    disabled={batchSaving}
                    placeholder="Skriv momentnamn (valfritt)..."
                    className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                )}
              </div>
            

            <div>
                <label className="mb-1 block text-[11px] font-semibold text-indigo-950">
                  Synlighet (Provbank)
                </label>
                <select
                  value={batchVisibility}
                  onChange={(e) =>
                    setBatchVisibility(
                      e.target.value as
                        | 'NO_CHANGE'
                        | 'EXAM_ONLY'
                        | 'STUDENT_VISIBLE'
                    )
                  }
                  disabled={batchSaving}
                  className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="NO_CHANGE">— Behåll befintlig —</option>
                  <option value="EXAM_ONLY">
                    Flytta till provbank (dold för elever)
                  </option>
                  <option value="STUDENT_VISIBLE">
                    Frisläpp till elever (övningsbank)
                  </option>
                </select>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-indigo-200/70 pt-3">
              <div className="min-w-[200px]">
                <label className="mb-1 block text-[11px] font-semibold text-indigo-950">
                  Extra kurser (länka / av-länka)
                </label>
                <select
                  value={batchExtraCourseAction}
                  onChange={(e) => {
                    const nextAction = e.target.value as
                      | 'NO_CHANGE'
                      | 'ADD'
                      | 'REMOVE';
                    setBatchExtraCourseAction(nextAction);
                    if (nextAction === 'NO_CHANGE') {
                      setBatchExtraCourseTarget('');
                    }
                  }}
                  disabled={batchSaving}
                  className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="NO_CHANGE">— Behåll extra kurser —</option>
                  <option value="ADD">Lägg till extra kurs</option>
                  <option value="REMOVE">Ta bort extra kurs</option>
                </select>
              </div>

              {batchExtraCourseAction !== 'NO_CHANGE' && (
                <div className="min-w-[180px]">
                  <label className="mb-1 block text-[11px] font-semibold text-indigo-950">
                    Välj kurs att{' '}
                    {batchExtraCourseAction === 'ADD' ? 'länka till' : 'ta bort'}
                  </label>
                  <select
                    value={batchExtraCourseTarget}
                    onChange={(e) =>
                      setBatchExtraCourseTarget(
                        e.target.value as CourseName | ''
                      )
                    }
                    disabled={batchSaving}
                    className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="">— Välj kurs —</option>
                    {COURSE_CATALOG.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.shortTitle}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {batchExtraCourseAction !== 'NO_CHANGE' && (
                <p className="pb-2 text-[11px] text-indigo-900/80">
                  {batchExtraCourseAction === 'ADD'
                    ? 'Lägger till kursen utan att ta bort uppgifternas befintliga extra kurser (hoppar över om det redan är huvudkursen).'
                    : 'Tar bara bort den valda extra kursen – uppgifternas huvudkurs och övriga länkar ligger kvar.'}
                </p>
              )}
            </div>

            {batchTopic !== 'NO_CHANGE' && batchSubtopic === '__CUSTOM__' && (
              <div className="mt-2.5">
                <input
                  type="text"
                  value={batchCustomSubtopic}
                  onChange={(e) => setBatchCustomSubtopic(e.target.value)}
                  disabled={batchSaving}
                  placeholder="Ange namn på nytt moment..."
                  className="w-full rounded-xl border border-indigo-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none sm:w-80"
                />
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedTaskIds([])}
                disabled={batchSaving}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Avbryt
              </button>
              <button
                type="button"
                onClick={handleApplyBatchUpdate}
                disabled={batchSaving || !hasBatchChanges}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                <span>
                  {batchSaving
                    ? 'Sparar ändringar...'
                    : `Uppdatera ${selectedTaskIds.length} uppgift(er) i Supabase`}
                </span>
              </button>
            </div>
          </div>
        )}

{displayedTasks.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            {isSearching ? (
              <div className="space-y-1">
                <p className="font-semibold text-slate-800">
                  Inga uppgifter matchade ”{trimmedSearch}” i databasen eller
                  bland de inbyggda uppgiftsmallarna.
                </p>
                <p className="text-xs text-slate-500">
                  Om sökningen kommer från en felrapport har uppgiften redan
                  tagits bort eller ersatts – du kan då klarmarkera rapporten
                  med <strong>Åtgärdad</strong>.
                </p>
              </div>
            ) : (
              `Inga uppgifter matchade det valda filtret under ${activeCourseDef.id}.`
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {displayedTasks.map((task, idx) => {
              const sid = formatTaskShortId(task);
              const clean = normalizeTask(task);
              const isBuiltin = builtinTaskIdSet.has(task.id);
              const isSelected = selectedIdSet.has(task.id);
              const inExam = isTaskInExamSet(task);
              const examPos = examPositionByTaskId.get(task.id);
              const missingShort = !clean.shortAnswer?.trim();
              const missingHint = !task.hint?.trim();
              const isAutoSubtopic = !task.subtopic?.trim();

              return (
                <div
                  key={task.id}
                  className={`rounded-2xl transition ${
                    isSelected
                      ? 'ring-2 ring-indigo-500'
                      : inExam
                        ? 'ring-2 ring-emerald-500'
                        : ''
                  }`}
                >
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-x border-t px-4 py-2 text-xs no-print ${
                      isSelected
                        ? 'border-indigo-300 bg-indigo-50/90'
                        : inExam
                          ? 'border-emerald-300 bg-emerald-50/90'
                          : 'border-slate-200 bg-slate-50/90'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-slate-700 select-none">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelectTask(task.id)}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>Markera {sid}</span>
                      </label>

                      {task.isExamOnly && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-purple-700 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-2xs">
                          <EyeOff className="h-3 w-3" />
                          <span>Endast provbank · Dold för elever</span>
                        </span>
                      )}

                      {Array.isArray(task.extraCourses) &&
                        task.extraCourses.length > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-semibold text-sky-900">
                            <Link className="h-3 w-3 text-sky-600" />
                            <span>
                            {(task.course || DEFAULT_COURSE) ===
                                activeCourse ||
                              !task.extraCourses.includes(activeCourse)
                                ? `Även i: ${task.extraCourses
                                    .map(
                                      (cId) =>
                                        COURSE_CATALOG.find(
                                          (c) => c.id === cId
                                        )?.shortTitle ?? cId
                                    )
                                    .join(', ')}`
                                : `Länkad från ${
                                    COURSE_CATALOG.find(
                                      (c) =>
                                        c.id === (task.course || DEFAULT_COURSE)
                                    )?.shortTitle ??
                                    (task.course || DEFAULT_COURSE)
                                  }`}
                            </span>
                          </span>
                        )}

                      {inExam && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-2xs">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>
                            I aktuellt prov
                            {examPos ? ` · Uppgift ${examPos}` : ''}
                          </span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => setProjectorTask(task)}
                        title="Visa i projektorläge (helskärm för lektion)"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                      >
                        <Presentation className="h-3 w-3" />
                        <span>Projektor</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCreateAiParallelTask(task)}
                        disabled={busy}
                        title="Kopierar uppgiften med instruktion till ChatGPT/Gemini för att skapa en ny variant med omräknat facit och lösning"
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-900 transition hover:bg-indigo-100 disabled:opacity-50"
                      >
                        <Sparkles className="h-3 w-3 text-indigo-600" />
                        <span>Skapa AI-parallell</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleExamOnlySingle(task)}
                        disabled={busy}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 text-[11px] font-semibold transition disabled:opacity-50 ${
                          task.isExamOnly
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                            : 'border-purple-200 bg-purple-50 text-purple-900 hover:bg-purple-100'
                        }`}
                      >
                        {task.isExamOnly ? (
                          <>
                            <Eye className="h-3 w-3 text-emerald-600" />
                            <span>Frisläpp till elever</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3 w-3 text-purple-600" />
                            <span>Flytta till provbank</span>
                          </>
                        )}
                      </button>
                      {missingShort && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-800">
                          Saknar kortfacit
                        </span>
                      )}
                      {missingHint && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                          Saknar ledtråd
                        </span>
                      )}
                      {isAutoSubtopic ? (
                        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-800">
                        Auto-moment: {getTaskSubtopic(task, isSearching ? task.course : activeCourse)}
                      </span>
                      ) : (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                          Moment: {task.subtopic}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="print-task-wrapper print-clean-task">
                    {isBuiltin && (
                      <div className="border-x border-amber-200 bg-amber-50 px-4 py-1.5 text-xs font-medium text-amber-900 no-print">
                        Inbyggd uppgiftsmall i koden (kan inte redigeras direkt
                        här – klicka på <strong>Skapa AI-parallell</strong> om
                        du vill skapa en redigerbar databasversion).
                      </div>
                    )}
                    <TaskCard
                      task={task}
                      index={idx}
                      onDelete={isBuiltin ? undefined : handleDeleteCloudTask}
                      deleting={deletingId === task.id}
                      onEdit={isBuiltin ? undefined : handleEditTask}
                      showCourseBadge={true}
                      isInExamSet={inExam}
                      onToggleExamSet={handleToggleExamSet}
                      showPrintQr={includeQrOnPrint}
                    />
                  </div>
                </div>
              );
            })}

            {filteredTasks.length > visibleLimit && (
              <div className="flex justify-center pt-2 no-print">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + 25)}
                  className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
                >
                  Visa fler uppgifter ({displayedTasks.length} av{' '}
                  {filteredTasks.length} visas)
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      )}
      {projectorTask && (
  <ProjectorModal
    task={projectorTask}
    onClose={() => setProjectorTask(null)}
  />
)}
    </div>
  );
}