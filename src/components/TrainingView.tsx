import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Shuffle,
  Printer,
  Filter,
  Dumbbell,
  Hash,
  Search,
  X,
  RotateCcw,
  Link,
  Check,
  CheckCircle2,
  Target,
  QrCode,
} from 'lucide-react';
import {
  COURSE_CATALOG,
  DEFAULT_COURSE,
  getTopicDisplayLabel,
  isCalculatorAllowed,
  normalizeExamPart,
  type CourseName,
  type ExamPart,
  type GradeLevel,
  type MathTask,
  type TopicArea,
} from '../types';
import {
  generatePracticeTasks,
  getBuiltinTemplateCountForCourse,
} from '../lib/generator';
import { getTaskSubtopic } from '../lib/subtopicClassifier';
import {
  getAllTaskProgress,
  getCourseWeaknesses,
  PROGRESS_UPDATED_EVENT,
  type ProgressFilter,
  type TaskProgressStatus,
} from '../lib/studentProgress';
import TaskCard, { formatTaskShortId } from './TaskCard';
import StudentProgressSummary from './StudentProgressSummary';

export interface TopicPracticeRequest {
  topic: string;
  seq: number;
}

export type LevelFilter = GradeLevel | 'Alla' | 'E,C' | 'C,A' | 'E,A';

export interface ShareableTrainingConfig {
  course: CourseName;
  part?: ExamPart | 'Alla';
  calculatorFilter?: 'ALL' | 'ALLOWED' | 'FORBIDDEN';
  topic?: string;
  subtopic?: string;
  level?: LevelFilter;
  count?: number;
  weaknessFocus?: boolean;
}

export interface TrainingFilterPreset extends ShareableTrainingConfig {
  seq: number;
}

export function formatLevelFilterLabel(level: LevelFilter): string {
  switch (level) {
    case 'E':
      return 'Nivå E';
    case 'C':
      return 'Nivå C';
    case 'A':
      return 'Nivå A';
    case 'E,C':
      return 'Nivå E & C';
    case 'C,A':
      return 'Nivå C & A';
    case 'E,A':
      return 'Nivå E & A';
    default:
      return 'Blandad nivå';
  }
}

export function buildShareableTrainingUrl(
  config: ShareableTrainingConfig
): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('train', '1');
  url.searchParams.set('course', config.course);

  if (config.weaknessFocus) {
    url.searchParams.set('weakness', '1');
  }
  if (config.part && config.part !== 'Alla') {
    url.searchParams.set('part', config.part);
  }
  if (config.calculatorFilter && config.calculatorFilter !== 'ALL') {
    url.searchParams.set('calc', config.calculatorFilter);
  }
  if (config.topic && config.topic !== 'Alla') {
    url.searchParams.set('topic', config.topic);
  }
  if (config.subtopic && config.subtopic !== 'Alla') {
    url.searchParams.set('subtopic', config.subtopic);
  }
  if (config.level && config.level !== 'Alla') {
    url.searchParams.set('level', config.level);
  }
  if (config.count && config.count !== 5) {
    url.searchParams.set('count', String(config.count));
  }

  return url.toString();
}

export function parseTrainingUrlParams(
  search: string
): TrainingFilterPreset | null {
  try {
    const params = new URLSearchParams(search);
    if (params.get('train') !== '1') return null;

    const rawCourse = params.get('course');
    const matchedCourse = COURSE_CATALOG.find((c) => c.id === rawCourse)?.id;
    const course: CourseName = matchedCourse ?? DEFAULT_COURSE;

    const weaknessFocus = params.get('weakness') === '1';

    const rawPart = params.get('part');
    const part: ExamPart | 'Alla' =
      rawPart === 'Delprov A' ||
      rawPart === 'Delprov B' ||
      rawPart === 'Delprov C'
        ? rawPart
        : 'Alla';

    const rawCalc = params.get('calc');
    const calculatorFilter: 'ALL' | 'ALLOWED' | 'FORBIDDEN' =
      rawCalc === 'ALLOWED' || rawCalc === 'FORBIDDEN' ? rawCalc : 'ALL';

    const topic = params.get('topic') || 'Alla';
    const subtopic = params.get('subtopic') || 'Alla';

    const rawLevel = (params.get('level') || 'Alla').toUpperCase();
    const validLevels: LevelFilter[] = [
      'Alla',
      'E',
      'C',
      'A',
      'E,C',
      'C,A',
      'E,A',
    ];
    const level: LevelFilter = validLevels.includes(rawLevel as LevelFilter)
      ? (rawLevel as LevelFilter)
      : 'Alla';

    const parsedCount = Number(params.get('count'));
    const count =
      Number.isFinite(parsedCount) && parsedCount >= 1 && parsedCount <= 30
        ? Math.round(parsedCount)
        : 5;

    return {
      course,
      part,
      calculatorFilter,
      topic,
      subtopic,
      level,
      count,
      weaknessFocus,
      seq: Date.now(),
    };
  } catch {
    return null;
  }
}

interface Props {
  sharedTasks: MathTask[];
  course?: CourseName;
  initialTopicRequest?: TopicPracticeRequest | null;
  initialFilterPreset?: TrainingFilterPreset | null;
}

type CalculatorFilter = 'ALL' | 'ALLOWED' | 'FORBIDDEN';

interface CourseTrainingState {
  part: ExamPart | 'Alla';
  calculatorFilter: CalculatorFilter;
  topic: TopicArea | 'Alla';
  subtopic: string;
  level: LevelFilter;
  sourceFilter: 'all' | 'shared' | 'builtin';
  statusFilter: ProgressFilter;
  count: number;
  idQuery: string;
  activeIdSearch: string;
  tasks: MathTask[];
  hasGenerated: boolean;
  weaknessMode?: boolean;
}

const SESSION_STORAGE_KEY = 'np_ma_training_state_by_course_v1';
const memoryStateCache = new Map<CourseName, CourseTrainingState>();

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function matchesLevelFilter(task: MathTask, filter: LevelFilter): boolean {
  if (filter === 'Alla') return true;
  const allowed = filter.split(',');
  return allowed.includes(task.level);
}

function createDefaultState(course: CourseName): CourseTrainingState {
  const hasBuiltin = getBuiltinTemplateCountForCourse(course) > 0;
  return {
    part: 'Alla',
    calculatorFilter: 'ALL',
    topic: 'Alla',
    subtopic: 'Alla',
    level: 'Alla',
    sourceFilter: hasBuiltin ? 'all' : 'shared',
    statusFilter: 'ALL',
    count: 5,
    idQuery: '',
    activeIdSearch: '',
    tasks: [],
    hasGenerated: false,
    weaknessMode: false,
  };
}

function loadSavedCourseState(course: CourseName): CourseTrainingState {
  const inMemory = memoryStateCache.get(course);
  if (inMemory) return inMemory;

  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<
        Record<CourseName, CourseTrainingState>
      >;
      const saved = parsed[course];
      if (saved && Array.isArray(saved.tasks)) {
        memoryStateCache.set(course, saved);
        return saved;
      }
    }
  } catch {
    // Ignorera lagringsfel
  }

  return createDefaultState(course);
}

function persistCourseState(
  course: CourseName,
  state: CourseTrainingState
): void {
  memoryStateCache.set(course, state);
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    const existing = raw
      ? (JSON.parse(raw) as Partial<Record<CourseName, CourseTrainingState>>)
      : {};
    existing[course] = state;
    window.sessionStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify(existing)
    );
  } catch {
    // Ignorera lagringsfel
  }
}

export default function TrainingView({
  sharedTasks,
  course,
  initialTopicRequest,
  initialFilterPreset,
}: Props) {
  const activeCourse = course ?? DEFAULT_COURSE;
  const builtinCount = useMemo(
    () => getBuiltinTemplateCountForCourse(activeCourse),
    [activeCourse]
  );
  const hasBuiltinTasks = builtinCount > 0;

  const initialState = useMemo(
    () => loadSavedCourseState(activeCourse),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [part, setPart] = useState<ExamPart | 'Alla'>(initialState.part);
  const [calculatorFilter, setCalculatorFilter] = useState<CalculatorFilter>(
    initialState.calculatorFilter
  );
  const [topic, setTopic] = useState<TopicArea | 'Alla'>(initialState.topic);
  const [subtopic, setSubtopic] = useState<string>(initialState.subtopic);
  const [level, setLevel] = useState<LevelFilter>(initialState.level);
  const [sourceFilter, setSourceFilter] = useState<'all' | 'shared' | 'builtin'>(
    initialState.sourceFilter
  );
  const [statusFilter, setStatusFilter] = useState<ProgressFilter>(
    initialState.statusFilter
  );
  const [count, setCount] = useState<number>(initialState.count);
  const [idQuery, setIdQuery] = useState<string>(initialState.idQuery);
  const [activeIdSearch, setActiveIdSearch] = useState<string>(
    initialState.activeIdSearch
  );
  const [tasks, setTasks] = useState<MathTask[]>(initialState.tasks);
  const [hasGenerated, setHasGenerated] = useState<boolean>(
    initialState.hasGenerated
  );
  const [weaknessMode, setWeaknessMode] = useState<boolean>(
    Boolean(initialState.weaknessMode)
  );
  const [includeQrOnPrint, setIncludeQrOnPrint] = useState<boolean>(true);
  const [copiedTrainingLink, setCopiedTrainingLink] = useState<boolean>(false);
  const [activePresetBanner, setActivePresetBanner] = useState<string | null>(
    null
  );
  const [reviewBroadenedNotice, setReviewBroadenedNotice] =
    useState<boolean>(false);
  const [progressMap, setProgressMap] = useState<
    Record<string, TaskProgressStatus>
  >(() => getAllTaskProgress());

  const loadedCourseRef = useRef<CourseName>(activeCourse);
  const handledRequestSeqRef = useRef<number | null>(null);
  const handledPresetSeqRef = useRef<number | null>(null);
  const pendingPresetGenerationRef = useRef<TrainingFilterPreset | null>(null);

  useEffect(() => {
    const sync = () => setProgressMap(getAllTaskProgress());
    window.addEventListener(PROGRESS_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PROGRESS_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const courseDef = useMemo(
    () =>
      COURSE_CATALOG.find((c) => c.id === activeCourse) ?? COURSE_CATALOG[3],
    [activeCourse]
  );

  const weaknesses = useMemo(
    () => getCourseWeaknesses(sharedTasks, progressMap, 3, activeCourse),
    [sharedTasks, progressMap, activeCourse]
  );

  const matchesCalculatorFilter = (
    task: MathTask,
    filter: CalculatorFilter
  ): boolean => {
    if (filter === 'ALL') return true;
    const allowed = isCalculatorAllowed(task);
    return filter === 'ALLOWED' ? allowed : !allowed;
  };

  const filterSharedByProgress = (filter: ProgressFilter): MathTask[] => {
    if (filter === 'ALL') return sharedTasks;
    const progress = getAllTaskProgress();
    return sharedTasks.filter((t) => {
      const st = progress[t.id];
      if (filter === 'DONE') return st === 'done';
      if (filter === 'REVIEW') return st === 'review';
      return st !== 'done';
    });
  };

  // Tillgängliga moment utifrån valt ämnesområde OCH aktiva filter
  const availableSubtopics = useMemo(() => {
    const baseTasks = filterSharedByProgress(statusFilter);
    const totalCounts = new Map<string, number>();
    const matchingCounts = new Map<string, number>();

    for (const t of baseTasks) {
      if (topic !== 'Alla' && t.topic !== topic) continue;
      const st = getTaskSubtopic(t, activeCourse);
      if (!st) continue;

      totalCounts.set(st, (totalCounts.get(st) ?? 0) + 1);

      const partOk = part === 'Alla' || normalizeExamPart(t.part) === part;
      const calcOk = matchesCalculatorFilter(t, calculatorFilter);
      const levelOk = matchesLevelFilter(t, level);

      if (partOk && calcOk && levelOk) {
        matchingCounts.set(st, (matchingCounts.get(st) ?? 0) + 1);
      }
    }

    return Array.from(totalCounts.entries())
      .map(([name, totalCount]) => ({
        name,
        count: matchingCounts.get(name) ?? 0,
        totalCount,
      }))
      .filter((item) => item.count > 0 || item.name === subtopic)
      .sort((a, b) => a.name.localeCompare(b.name, 'sv'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedTasks, topic, part, calculatorFilter, level, statusFilter, subtopic, activeCourse]);

  // Läs in sparat läge när användaren byter kurs
  useEffect(() => {
    if (loadedCourseRef.current === activeCourse) return;

    const restored = loadSavedCourseState(activeCourse);
    setPart(restored.part);
    setCalculatorFilter(restored.calculatorFilter);
    setTopic(restored.topic);
    setSubtopic(restored.subtopic);
    setLevel(restored.level);
    setSourceFilter(hasBuiltinTasks ? restored.sourceFilter : 'shared');
    setStatusFilter(restored.statusFilter);
    setCount(restored.count);
    setIdQuery(restored.idQuery);
    setActiveIdSearch(restored.activeIdSearch);
    setTasks(restored.tasks);
    setHasGenerated(restored.hasGenerated);
    setWeaknessMode(Boolean(restored.weaknessMode));
    setActivePresetBanner(null);
    setReviewBroadenedNotice(false);

    loadedCourseRef.current = activeCourse;
  }, [activeCourse, hasBuiltinTasks]);

  // Spara aktuellt läge för den aktiva kursen
  useEffect(() => {
    if (loadedCourseRef.current !== activeCourse) return;

    persistCourseState(activeCourse, {
      part,
      calculatorFilter,
      topic,
      subtopic,
      level,
      sourceFilter,
      statusFilter,
      count,
      idQuery,
      activeIdSearch,
      tasks,
      hasGenerated,
      weaknessMode,
    });
  }, [
    activeCourse,
    part,
    calculatorFilter,
    topic,
    subtopic,
    level,
    sourceFilter,
    statusFilter,
    count,
    idQuery,
    activeIdSearch,
    tasks,
    hasGenerated,
    weaknessMode,
  ]);

  const startWeaknessTraining = (opts?: {
    targetCount?: number;
    targetLevel?: LevelFilter;
  }) => {
    const currentProgress = getAllTaskProgress();
    const currentWeaknesses = getCourseWeaknesses(
      sharedTasks,
      currentProgress,
      3,
      activeCourse
    );

    const desiredCount = opts?.targetCount ?? count;
    const desiredLevel = opts?.targetLevel ?? 'Alla';

    setPart('Alla');
    setCalculatorFilter('ALL');
    setTopic('Alla');
    setSubtopic('Alla');
    setLevel(desiredLevel);
    setStatusFilter('ALL');
    setIdQuery('');
    setActiveIdSearch('');
    setActivePresetBanner(null);
    setReviewBroadenedNotice(false);
    setWeaknessMode(true);

    if (currentWeaknesses.length === 0) {
      // Reserv: blanda olösta uppgifter i kursen om inga svagheter registrerats ännu
      const unsolved = sharedTasks.filter(
        (t) =>
          currentProgress[t.id] !== 'done' && matchesLevelFilter(t, desiredLevel)
      );
      setTasks(shuffleArray(unsolved).slice(0, desiredCount));
      setHasGenerated(true);
      return;
    }

    const weakSubtopics = new Set(currentWeaknesses.map((w) => w.subtopic));
    const pool = sharedTasks.filter(
      (t) =>
        weakSubtopics.has(getTaskSubtopic(t, activeCourse)) &&
        matchesLevelFilter(t, desiredLevel)
    );

    const reviewFirst = shuffleArray(
      pool.filter((t) => currentProgress[t.id] === 'review')
    );
    const unsolvedNext = shuffleArray(
      pool.filter(
        (t) =>
          currentProgress[t.id] !== 'review' && currentProgress[t.id] !== 'done'
      )
    );
    const alreadyDoneLast = shuffleArray(
      pool.filter((t) => currentProgress[t.id] === 'done')
    );

    const prioritized = [
      ...reviewFirst,
      ...unsolvedNext,
      ...alreadyDoneLast,
    ].slice(0, desiredCount);

    setTasks(prioritized);
    setHasGenerated(true);
  };

  const loadReviewOrDoneTasks = (
    targetStatus: 'REVIEW' | 'DONE',
    opts?: {
      targetPart?: ExamPart | 'Alla';
      targetCalc?: CalculatorFilter;
      targetTopic?: TopicArea | 'Alla';
      targetSubtopic?: string;
      targetLevel?: LevelFilter;
      shuffle?: boolean;
    }
  ) => {
    const p = opts?.targetPart ?? part;
    const c = opts?.targetCalc ?? calculatorFilter;
    const t = opts?.targetTopic ?? topic;
    const st = opts?.targetSubtopic ?? subtopic;
    const lv = opts?.targetLevel ?? level;

    const matching = filterSharedByProgress(targetStatus);
    const filteredByDropdowns = matching.filter((task) => {
      if (p !== 'Alla' && normalizeExamPart(task.part) !== p) return false;
      if (!matchesCalculatorFilter(task, c)) return false;
      if (t !== 'Alla' && task.topic !== t) return false;
      if (st !== 'Alla' && getTaskSubtopic(task, activeCourse) !== st) return false;
      if (!matchesLevelFilter(task, lv)) return false;
      return true;
    });

    const hasDropdownFilters =
      p !== 'Alla' ||
      c !== 'ALL' ||
      t !== 'Alla' ||
      st !== 'Alla' ||
      lv !== 'Alla';

    const broadened =
      targetStatus === 'REVIEW' &&
      hasDropdownFilters &&
      filteredByDropdowns.length === 0 &&
      matching.length > 0;

    setReviewBroadenedNotice(broadened);
    setWeaknessMode(false);

    const chosen =
      filteredByDropdowns.length > 0 ? filteredByDropdowns : matching;
    setTasks(opts?.shuffle ? shuffleArray(chosen) : chosen);
    setHasGenerated(true);
  };

  const runGenerationWithFilters = (opts: {
    targetPart: ExamPart | 'Alla';
    targetCalc: CalculatorFilter;
    targetTopic: TopicArea | 'Alla';
    targetSubtopic: string;
    targetLevel: LevelFilter;
    targetCount: number;
    targetStatus: ProgressFilter;
    targetSource: 'all' | 'shared' | 'builtin';
  }) => {
    if (opts.targetStatus === 'REVIEW' || opts.targetStatus === 'DONE') {
      loadReviewOrDoneTasks(opts.targetStatus, {
        targetPart: opts.targetPart,
        targetCalc: opts.targetCalc,
        targetTopic: opts.targetTopic,
        targetSubtopic: opts.targetSubtopic,
        targetLevel: opts.targetLevel,
        shuffle: true,
      });
      return;
    }

    setReviewBroadenedNotice(false);
    setWeaknessMode(false);

    const eligibleShared = filterSharedByProgress(opts.targetStatus)
      .filter((t) => matchesCalculatorFilter(t, opts.targetCalc))
      .filter(
        (t) =>
          opts.targetSubtopic === 'Alla' ||
          getTaskSubtopic(t, activeCourse) === opts.targetSubtopic
      )
      .filter((t) => matchesLevelFilter(t, opts.targetLevel))
      .map((t) => ({
        ...t,
        part: normalizeExamPart(t.part),
      }));

    const isMultiLevel = opts.targetLevel.includes(',');
    const effectiveSource =
      opts.targetStatus !== 'ALL' || opts.targetSubtopic !== 'Alla'
        ? 'shared'
        : hasBuiltinTasks
          ? opts.targetSource
          : 'shared';

    const needsExtraPool = opts.targetCalc !== 'ALL' || isMultiLevel;

    const generated = generatePracticeTasks({
      count: needsExtraPool
        ? Math.max(opts.targetCount * 8, 60)
        : opts.targetCount,
      part: opts.targetPart,
      topic: opts.targetTopic,
      level: isMultiLevel ? 'Alla' : opts.targetLevel,
      sharedTasks: eligibleShared,
      sourceFilter: effectiveSource,
      course: activeCourse,
    });

    const filtered = needsExtraPool
      ? generated
          .filter((t) => matchesCalculatorFilter(t, opts.targetCalc))
          .filter((t) => matchesLevelFilter(t, opts.targetLevel))
          .slice(0, opts.targetCount)
      : generated;

    setTasks(filtered);
    setHasGenerated(true);
  };

  // När eleven öppnar en delbar träningslänk (?train=1&course=...) eller kommer från Statistik-vyn
  useEffect(() => {
    if (
      !initialFilterPreset ||
      initialFilterPreset.seq === handledPresetSeqRef.current
    ) {
      return;
    }
    if (initialFilterPreset.course !== activeCourse) return;

    handledPresetSeqRef.current = initialFilterPreset.seq;

    if (initialFilterPreset.weaknessFocus) {
      loadedCourseRef.current = activeCourse;
      if (sharedTasks.length > 0) {
        pendingPresetGenerationRef.current = null;
        startWeaknessTraining({
          targetCount: initialFilterPreset.count ?? count,
          targetLevel: initialFilterPreset.level ?? 'Alla',
        });
      } else {
        pendingPresetGenerationRef.current = initialFilterPreset;
      }
      return;
    }

    const nextPart = initialFilterPreset.part ?? 'Alla';
    const nextCalc = initialFilterPreset.calculatorFilter ?? 'ALL';
    const matchedTopic =
      initialFilterPreset.topic && initialFilterPreset.topic !== 'Alla'
        ? courseDef.topics.find(
            (t) =>
              t.title.toLowerCase() ===
              initialFilterPreset.topic!.toLowerCase()
          )?.title ?? initialFilterPreset.topic
        : 'Alla';
    const nextSubtopic = initialFilterPreset.subtopic ?? 'Alla';
    const nextLevel = initialFilterPreset.level ?? 'Alla';
    const nextCount = initialFilterPreset.count ?? 5;
    const defaultSource = hasBuiltinTasks ? 'all' : 'shared';

    setPart(nextPart);
    setCalculatorFilter(nextCalc);
    setTopic(matchedTopic);
    setSubtopic(nextSubtopic);
    setLevel(nextLevel);
    setCount(nextCount);
    setStatusFilter('ALL');
    setSourceFilter(defaultSource);
    setIdQuery('');
    setActiveIdSearch('');
    setWeaknessMode(false);
    loadedCourseRef.current = activeCourse;

    const summaryParts: string[] = [courseDef.shortTitle];
    if (nextPart !== 'Alla') summaryParts.push(nextPart);
    if (matchedTopic !== 'Alla') {
      summaryParts.push(getTopicDisplayLabel(activeCourse, matchedTopic));
    }
    if (nextSubtopic !== 'Alla') summaryParts.push(nextSubtopic);
    if (nextLevel !== 'Alla') {
      summaryParts.push(formatLevelFilterLabel(nextLevel));
    }
    setActivePresetBanner(summaryParts.join(' → '));

    const resolvedPreset: TrainingFilterPreset = {
      ...initialFilterPreset,
      part: nextPart,
      calculatorFilter: nextCalc,
      topic: matchedTopic,
      subtopic: nextSubtopic,
      level: nextLevel,
      count: nextCount,
    };

    if (sharedTasks.length > 0 || hasBuiltinTasks) {
      pendingPresetGenerationRef.current = null;
      runGenerationWithFilters({
        targetPart: nextPart,
        targetCalc: nextCalc,
        targetTopic: matchedTopic,
        targetSubtopic: nextSubtopic,
        targetLevel: nextLevel,
        targetCount: nextCount,
        targetStatus: 'ALL',
        targetSource: defaultSource,
      });
    } else {
      pendingPresetGenerationRef.current = resolvedPreset;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFilterPreset, activeCourse, courseDef]);

  // Slutför generering när delade uppgifter hunnit laddas in från Supabase
  useEffect(() => {
    const pending = pendingPresetGenerationRef.current;
    if (!pending || pending.course !== activeCourse) return;
    if (sharedTasks.length === 0 && !hasBuiltinTasks) return;

    pendingPresetGenerationRef.current = null;

    if (pending.weaknessFocus) {
      startWeaknessTraining({
        targetCount: pending.count ?? count,
        targetLevel: pending.level ?? 'Alla',
      });
      return;
    }

    const defaultSource = hasBuiltinTasks ? 'all' : 'shared';

    runGenerationWithFilters({
      targetPart: pending.part ?? 'Alla',
      targetCalc: pending.calculatorFilter ?? 'ALL',
      targetTopic: pending.topic ?? 'Alla',
      targetSubtopic: pending.subtopic ?? 'Alla',
      targetLevel: pending.level ?? 'Alla',
      targetCount: pending.count ?? 5,
      targetStatus: 'ALL',
      targetSource: defaultSource,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedTasks, activeCourse, hasBuiltinTasks]);

  // När eleven klickar på "Träna" vid ett ämnesområde i Diagnos-vyn
  useEffect(() => {
    if (
      !initialTopicRequest?.topic ||
      initialTopicRequest.seq === handledRequestSeqRef.current
    ) {
      return;
    }

    handledRequestSeqRef.current = initialTopicRequest.seq;

    const matchedTopic =
      courseDef.topics.find(
        (t) =>
          t.title.toLowerCase() === initialTopicRequest.topic.toLowerCase()
      )?.title ?? initialTopicRequest.topic;

    const defaultSource = hasBuiltinTasks ? 'all' : 'shared';

    setPart('Alla');
    setCalculatorFilter('ALL');
    setTopic(matchedTopic);
    setSubtopic('Alla');
    setLevel('Alla');
    setStatusFilter('ALL');
    setSourceFilter(defaultSource);
    setIdQuery('');
    setActiveIdSearch('');
    setActivePresetBanner(null);
    setReviewBroadenedNotice(false);
    setWeaknessMode(false);
    loadedCourseRef.current = activeCourse;

    runGenerationWithFilters({
      targetPart: 'Alla',
      targetCalc: 'ALL',
      targetTopic: matchedTopic,
      targetSubtopic: 'Alla',
      targetLevel: 'Alla',
      targetCount: count,
      targetStatus: 'ALL',
      targetSource: defaultSource,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTopicRequest, activeCourse, courseDef.topics, sharedTasks, count]);

  const handleResetFilters = () => {
    const fresh = createDefaultState(activeCourse);
    setPart(fresh.part);
    setCalculatorFilter(fresh.calculatorFilter);
    setTopic(fresh.topic);
    setSubtopic(fresh.subtopic);
    setLevel(fresh.level);
    setSourceFilter(fresh.sourceFilter);
    setStatusFilter(fresh.statusFilter);
    setCount(fresh.count);
    setIdQuery('');
    setActiveIdSearch('');
    setTasks([]);
    setHasGenerated(false);
    setWeaknessMode(false);
    setActivePresetBanner(null);
    setReviewBroadenedNotice(false);
  };

  const handleCopyTrainingLink = () => {
    const url = buildShareableTrainingUrl({
      course: activeCourse,
      part,
      calculatorFilter,
      topic,
      subtopic,
      level,
      count,
      weaknessFocus: weaknessMode,
    });
    navigator.clipboard?.writeText(url);
    setCopiedTrainingLink(true);
    setTimeout(() => setCopiedTrainingLink(false), 2200);
  };

  const handleIdSearch = (rawInput?: string) => {
    const cleaned = (rawInput ?? idQuery)
      .trim()
      .replace(/^#/, '')
      .toUpperCase();

    if (!cleaned) {
      setActiveIdSearch('');
      return;
    }

    setActiveIdSearch(cleaned);
    setReviewBroadenedNotice(false);
    setWeaknessMode(false);
    const matches = sharedTasks.filter((t) => {
      const shortId = formatTaskShortId(t.id);
      return shortId === cleaned || shortId.endsWith(cleaned);
    });
    setTasks(matches);
    setHasGenerated(true);
  };

  const handleClearIdSearch = () => {
    setIdQuery('');
    setActiveIdSearch('');
    setTasks([]);
    setHasGenerated(false);
  };

  const handleGenerate = (overrideStatusFilter?: ProgressFilter) => {
    setActiveIdSearch('');
    if (weaknessMode && !overrideStatusFilter) {
      startWeaknessTraining({ targetCount: count, targetLevel: level });
      return;
    }

    const activeStatusFilter = overrideStatusFilter ?? statusFilter;

    runGenerationWithFilters({
      targetPart: part,
      targetCalc: calculatorFilter,
      targetTopic: topic,
      targetSubtopic: subtopic,
      targetLevel: level,
      targetCount: count,
      targetStatus: activeStatusFilter,
      targetSource: sourceFilter,
    });
  };

  const handleStatusFilterChange = (nextFilter: ProgressFilter) => {
    setStatusFilter(nextFilter);
    setActiveIdSearch('');
    setWeaknessMode(false);

    if (nextFilter === 'REVIEW' || nextFilter === 'DONE') {
      loadReviewOrDoneTasks(nextFilter, { shuffle: false });
      return;
    }

    setReviewBroadenedNotice(false);
    if (hasGenerated) {
      handleGenerate(nextFilter);
    }
  };

  const reviewStatsInSession = useMemo(() => {
    const totalCourseReview = sharedTasks.filter(
      (t) => progressMap[t.id] === 'review'
    ).length;
    const completedInCurrentList = tasks.filter(
      (t) => progressMap[t.id] !== 'review'
    ).length;
    return { totalCourseReview, completedInCurrentList };
  }, [sharedTasks, tasks, progressMap]);

  const hasCustomFilters =
    part !== 'Alla' ||
    calculatorFilter !== 'ALL' ||
    topic !== 'Alla' ||
    subtopic !== 'Alla' ||
    level !== 'Alla' ||
    statusFilter !== 'ALL' ||
    weaknessMode ||
    Boolean(activeIdSearch);
    const startQuickPreset = (opts: {
      label: string;
      targetLevel?: LevelFilter;
      targetCalc?: CalculatorFilter;
      targetPart?: ExamPart | 'Alla';
      targetCount?: number;
    }) => {
      const nextPart = opts.targetPart ?? 'Alla';
      const nextCalc = opts.targetCalc ?? 'ALL';
      const nextLevel = opts.targetLevel ?? 'Alla';
      const nextCount = opts.targetCount ?? 5;
      const defaultSource = hasBuiltinTasks ? 'all' : 'shared';
  
      setPart(nextPart);
      setCalculatorFilter(nextCalc);
      setTopic('Alla');
      setSubtopic('Alla');
      setLevel(nextLevel);
      setCount(nextCount);
      setStatusFilter('ALL');
      setSourceFilter(defaultSource);
      setIdQuery('');
      setActiveIdSearch('');
      setWeaknessMode(false);
      setReviewBroadenedNotice(false);
      setActivePresetBanner(`${courseDef.shortTitle} → ${opts.label}`);
  
      runGenerationWithFilters({
        targetPart: nextPart,
        targetCalc: nextCalc,
        targetTopic: 'Alla',
        targetSubtopic: 'Alla',
        targetLevel: nextLevel,
        targetCount: nextCount,
        targetStatus: 'ALL',
        targetSource: defaultSource,
      });
    };

  return (
    <div className="space-y-6">
      {activePresetBanner && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-200 bg-indigo-50/90 px-4 py-3 text-xs text-indigo-950 no-print">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2.5 py-0.5 font-semibold text-white">
              <Link className="h-3 w-3" />
              <span>Förvalt träningspass</span>
            </span>
            <span className="font-semibold">{activePresetBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setActivePresetBanner(null)}
            className="text-indigo-700 hover:text-indigo-950"
            title="Stäng notis"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

{sharedTasks.length > 0 && (
        <div className="no-print">
          <StudentProgressSummary
            tasks={sharedTasks}
            course={activeCourse}
            statusFilter={statusFilter}
            onStatusFilterChange={handleStatusFilterChange}
            weaknessModeActive={weaknessMode}
            onStartWeaknessTraining={() => startWeaknessTraining()}
          />
        </div>
      )}

      <div className="rounded-2xl border border-indigo-100 border-t-4 border-t-indigo-600 bg-white p-5 shadow-md shadow-indigo-950/5 no-print">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">
              <Filter className="h-4 w-4" />
            </span>
            <span>Anpassa träningsomgång – {courseDef.shortTitle}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyTrainingLink}
              title="Kopiera delbar länk med dessa förvalda filter"
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
            >
              {copiedTrainingLink ? (
                <>
                  <Check className="h-3 w-3 text-emerald-600" />
                  <span className="text-emerald-800">
                    Träningslänk kopierad!
                  </span>
                </>
              ) : (
                <>
                  <Link className="h-3 w-3" />
                  <span>Kopiera träningslänk</span>
                </>
              )}
            </button>

            {hasCustomFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Återställ</span>
              </button>
            )}
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
              {courseDef.badge}
            </span>
          </div>
        </div>
        {/* Snabbstartsknappar för att komma igång direkt */}
        <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3.5">
          <span className="mr-1 text-xs font-semibold text-slate-500">
            Snabbstart:
          </span>
          <button
            type="button"
            onClick={() =>
              startQuickPreset({
                label: 'Blandat E-pass (5 st)',
                targetLevel: 'E',
              })
            }
            className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
          >
            Blandat E-pass
          </button>
          <button
            type="button"
            onClick={() =>
              startQuickPreset({
                label: 'Blandat C-pass (5 st)',
                targetLevel: 'C',
              })
            }
            className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
          >
            Blandat C-pass
          </button>
          <button
            type="button"
            onClick={() =>
              startQuickPreset({
                label: 'Blandat A-pass (5 st)',
                targetLevel: 'A',
              })
            }
            className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-800 transition hover:bg-rose-100"
          >
            Blandat A-pass
          </button>
          <button
            type="button"
            onClick={() =>
              startQuickPreset({
                label: 'Utan räknare (5 st)',
                targetCalc: 'FORBIDDEN',
                targetPart: 'Delprov A',
              })
            }
            className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-100"
          >
            Utan räknare
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-indigo-900">
              {courseDef.hasNationalExam ? 'Delprov' : 'Provdel'}
            </label>
            <select
              value={part}
              onChange={(e) => {
                setPart(e.target.value as ExamPart | 'Alla');
                setWeaknessMode(false);
              }}
              className="w-full rounded-xl border border-indigo-200 bg-indigo-50/40 px-3 py-2 text-sm text-slate-800 transition focus:border-indigo-500 focus:bg-white focus:outline-none"
            >
              <option value="Alla">Alla delar</option>
              {activeCourse === 'Matematik – nivå 1b' ||
              activeCourse === 'Matematik – nivå 1c' ? (
                <>
                  <option value="Delprov A">
                    Delprov A (utan digitala verktyg)
                  </option>
                  <option value="Delprov B">
                    Delprov B (med digitala verktyg)
                  </option>
                </>
              ) : (
                <>
                  <option value="Delprov A">
                    {courseDef.hasNationalExam
                      ? 'Delprov A (Utan digitala verktyg)'
                      : 'Del A (Utan digitala verktyg)'}
                  </option>
                  <option value="Delprov B">
                    {courseDef.hasNationalExam
                      ? 'Delprov B (GeoGebra)'
                      : 'Del B (GeoGebra)'}
                  </option>
                  <option value="Delprov C">
                    {courseDef.hasNationalExam
                      ? 'Delprov C (Enkel miniräknare)'
                      : 'Del C (Enkel miniräknare)'}
                  </option>
                </>
              )}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-teal-900">
              Hjälpmedel
            </label>
            <select
              value={calculatorFilter}
              onChange={(e) => {
                setCalculatorFilter(e.target.value as CalculatorFilter);
                setWeaknessMode(false);
              }}
              className="w-full rounded-xl border border-teal-200 bg-teal-50/40 px-3 py-2 text-sm text-slate-800 transition focus:border-teal-500 focus:bg-white focus:outline-none"
            >
              <option value="ALL">Alla (med & utan räknare)</option>
              <option value="ALLOWED">Miniräknare tillåten</option>
              <option value="FORBIDDEN">Ej miniräknare</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-blue-900">
              Ämnesområde
            </label>
            <select
              value={topic}
              onChange={(e) => {
                setTopic(e.target.value as TopicArea | 'Alla');
                setSubtopic('Alla');
                setWeaknessMode(false);
              }}
              className="w-full rounded-xl border border-blue-200 bg-blue-50/40 px-3 py-2 text-sm text-slate-800 transition focus:border-blue-500 focus:bg-white focus:outline-none"
            >
              <option value="Alla">Alla områden</option>
              {courseDef.topics.map((t) => (
                <option key={t.title} value={t.title}>
                  {getTopicDisplayLabel(activeCourse, t.title)}
                </option>
              ))}
            </select>
            {topic !== 'Alla' && (
              <p className="mt-1 text-[11px] leading-snug text-slate-500">
                {courseDef.topics.find((t) => t.title === topic)?.desc}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-sky-900">
              Moment
            </label>
            <select
              value={subtopic}
              onChange={(e) => {
                setSubtopic(e.target.value);
                setWeaknessMode(false);
              }}
              disabled={availableSubtopics.length === 0}
              className="w-full rounded-xl border border-sky-200 bg-sky-50/40 px-3 py-2 text-sm text-slate-800 transition focus:border-sky-500 focus:bg-white focus:outline-none disabled:opacity-60"
            >
              <option value="Alla">
                {availableSubtopics.length > 0
                  ? `Alla moment (${availableSubtopics.length} st)`
                  : 'Alla moment'}
              </option>
              {availableSubtopics.map((st) => (
                <option key={st.name} value={st.name}>
                  {st.name} ({st.count})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-purple-900">
              Nivå
            </label>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value as LevelFilter)}
              className="w-full rounded-xl border border-purple-200 bg-purple-50/40 px-3 py-2 text-sm text-slate-800 transition focus:border-purple-500 focus:bg-white focus:outline-none"
            >
              <option value="Alla">Blandad nivå (E / C / A)</option>
              <option value="E">Nivå E</option>
              <option value="C">Nivå C</option>
              <option value="A">Nivå A</option>
              <option value="E,C">Nivå E & C</option>
              <option value="C,A">Nivå C & A</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-emerald-900">
              Uppgiftskälla
            </label>
            <select
              value={
                subtopic !== 'Alla' || weaknessMode
                  ? 'shared'
                  : hasBuiltinTasks
                    ? sourceFilter
                    : 'shared'
              }
              onChange={(e) =>
                setSourceFilter(e.target.value as 'all' | 'shared' | 'builtin')
              }
              disabled={
                statusFilter !== 'ALL' || subtopic !== 'Alla' || weaknessMode
              }
              className="w-full rounded-xl border border-emerald-200 bg-emerald-50/40 px-3 py-2 text-sm text-slate-800 transition focus:border-emerald-500 focus:bg-white focus:outline-none disabled:opacity-60"
            >
              {hasBuiltinTasks ? (
                <>
                  <option value="all">Alla (Inbyggda + Delade)</option>
                  <option value="shared">
                    Endast delade ({sharedTasks.length})
                  </option>
                  <option value="builtin">
                    Endast inbyggda ({builtinCount})
                  </option>
                </>
              ) : (
                <option value="shared">
                  Uppgiftsbank ({sharedTasks.length})
                </option>
              )}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-amber-900">
              Antal uppgifter
            </label>
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="w-full rounded-xl border border-amber-200 bg-amber-50/40 px-3 py-2 text-sm text-slate-800 transition focus:border-amber-500 focus:bg-white focus:outline-none"
            >
              <option value={3}>3 uppgifter</option>
              <option value={5}>5 uppgifter</option>
              <option value={8}>8 uppgifter</option>
              <option value={12}>12 uppgifter</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Sök uppgifts-ID
            </label>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleIdSearch();
              }}
              className="flex items-center gap-1.5"
            >
              <div className="relative flex-1">
                <Hash className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={idQuery}
                  onChange={(e) => setIdQuery(e.target.value)}
                  placeholder="t.ex. 847B2X"
                  maxLength={12}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-7 pl-7 font-mono text-sm uppercase text-slate-800 placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 transition focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
                {idQuery && (
                  <button
                    type="button"
                    onClick={handleClearIdSearch}
                    title="Rensa ID-sök"
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={!idQuery.trim()}
                title="Hämta uppgift med angivet ID"
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
              >
                <Search className="h-3.5 w-3.5 text-indigo-600" />
                <span>Hämta</span>
              </button>
            </form>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => handleGenerate()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-600/20 transition hover:from-indigo-700 hover:to-blue-700"
          >
            <Shuffle className="h-4 w-4" />
            <span>
              {weaknessMode
                ? 'Ny svaghetsomgång'
                : statusFilter === 'REVIEW'
                  ? 'Blanda repetitionsuppgifter'
                  : hasGenerated && !activeIdSearch
                    ? 'Generera nya uppgifter'
                    : 'Generera uppgifter'}
            </span>
          </button>

          {tasks.length > 0 && (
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
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
              >
                <Printer className="h-4 w-4 text-emerald-600" />
                <span>Skriv ut / Spara PDF</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Aktivt svaghetsfokus-banner */}
      {weaknessMode && !activeIdSearch && (
        <div className="rounded-2xl border border-rose-200 bg-gradient-to-r from-rose-50/90 via-white to-indigo-50/80 p-4 text-xs text-slate-900 shadow-2xs no-print">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 font-bold text-white">
                  <Target className="h-3 w-3" />
                  <span>Svaghetsfokus</span>
                </span>
                <span className="font-bold text-slate-900">
                  {weaknesses.length > 0
                    ? `Riktad träning på dina ${weaknesses.length} svagaste moment i ${courseDef.shortTitle}`
                    : `Tränar på olösta uppgifter i ${courseDef.shortTitle}`}
                </span>
              </div>

              {weaknesses.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {weaknesses.map((w) => (
                    <span
                      key={w.subtopic}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800"
                    >
                      <span>{w.subtopic}</span>
                      <span className="rounded bg-rose-50 px-1.5 py-0.2 text-[10px] font-bold text-rose-700">
                        {w.reason}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  startWeaknessTraining({
                    targetCount: count,
                    targetLevel: level,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-semibold text-rose-800 transition hover:bg-rose-50"
              >
                <Shuffle className="h-3.5 w-3.5" />
                <span>Blanda om</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setWeaknessMode(false);
                  handleGenerate('ALL');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" />
                <span>Avsluta svaghetsfokus</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Aktivt repetitionsläge-banner */}
      {statusFilter === 'REVIEW' && !activeIdSearch && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 text-xs text-amber-950 no-print">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 font-bold text-white">
                  <RotateCcw className="h-3 w-3" />
                  <span>Repetitionsläge</span>
                </span>
                <span className="font-bold">
                  {reviewStatsInSession.totalCourseReview > 0
                    ? `${reviewStatsInSession.totalCourseReview} uppgift(er) kvar att repetera i ${courseDef.shortTitle}`
                    : `Alla repetitionsuppgifter i ${courseDef.shortTitle} är avklarade!`}
                </span>
              </div>
              {reviewBroadenedNotice && (
                <p className="text-amber-900">
                  Inga repetitionsuppgifter matchade dina övriga dropdown-filter,
                  så samtliga markerade repetitionsuppgifter i kursen visas.
                </p>
              )}
              {reviewStatsInSession.completedInCurrentList > 0 &&
                reviewStatsInSession.totalCourseReview > 0 && (
                  <p className="inline-flex items-center gap-1 font-medium text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    <span>
                      Du har klarat{' '}
                      {reviewStatsInSession.completedInCurrentList} uppgift(er)
                      i denna omgång.
                    </span>
                  </p>
                )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {tasks.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    loadReviewOrDoneTasks('REVIEW', { shuffle: true })
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-semibold text-amber-900 transition hover:bg-amber-100"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  <span>Blanda om</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleStatusFilterChange('ALL')}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" />
                <span>Avsluta repetitionsläge</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {!hasGenerated ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-10 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Dumbbell className="h-5 w-5" />
          </div>
          <h3 className="text-sm font-bold text-slate-800">
            Redo att börja träna ({courseDef.shortTitle})
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
            Välj delprov, hjälpmedel, ämnesområde, moment och nivå i menyn ovan
            och klicka på <strong>Generera uppgifter</strong>, eller sök direkt
            på ett uppgifts-ID.
          </p>
        </div>
      ) : tasks.length === 0 ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center text-sm text-amber-900">
          {activeIdSearch ? (
            <>
              Ingen uppgift med ID <strong>#{activeIdSearch}</strong> hittades i{' '}
              <strong>{courseDef.id}</strong>. Kontrollera att du valt rätt kurs
              i toppmenyn.
            </>
          ) : sharedTasks.length === 0 && !hasBuiltinTasks ? (
            <>
              Det finns inga uppladdade uppgifter i{' '}
              <strong>{courseDef.id}</strong> ännu. Gå till{' '}
              <strong>Lärarläge</strong> för att importera en Markdown-fil med
              uppgifter till kursen.
            </>
          ) : statusFilter === 'REVIEW' ? (
            <>
              Du har inga uppgifter markerade som{' '}
              <strong>Behöver repeteras</strong> i{' '}
              <strong>{courseDef.shortTitle}</strong> ännu. Klicka på{' '}
              <strong>Repetera</strong> på valfri uppgift (eller svara fel i
              snabbrättningen) så samlas de här.
            </>
          ) : statusFilter !== 'ALL' ? (
            <>
              Inga uppgifter matchade både ditt statusfilter (
              <strong>
                {statusFilter === 'DONE' ? 'Klara' : 'Endast olösta'}
              </strong>
              ) och dina övriga filter. Prova att byta till{' '}
              <strong>Alla</strong> i framstegsraden ovan.
            </>
          ) : (
            <>
              Inga uppgifter matchade det valda filtret. Prova att ändra till{' '}
              <strong>Alla (med & utan räknare)</strong>,{' '}
              <strong>Alla områden</strong>, <strong>Alla moment</strong> eller{' '}
              <strong>Blandad nivå</strong>.
            </>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {activeIdSearch && (
            <div className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-xs text-indigo-900 no-print">
              <span>
                Visar uppgift för ID <strong>#{activeIdSearch}</strong> i{' '}
                {courseDef.shortTitle}
              </span>
              <button
                type="button"
                onClick={handleClearIdSearch}
                className="font-semibold text-indigo-700 underline hover:text-indigo-950"
              >
                Återgå till slumpad träning
              </button>
            </div>
          )}
          {tasks.map((task, idx) => (
            <div key={task.id} className="print-task-wrapper print-clean-task">
              <TaskCard
                task={task}
                index={idx}
                showPrintQr={includeQrOnPrint}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}