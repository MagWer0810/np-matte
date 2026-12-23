import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  FileText,
  Link,
  Play,
  Printer,
  QrCode,
} from 'lucide-react';
import type { CourseName, MathTask } from '../types';
import { normalizeTask } from '../lib/taskParser';
import {
  buildShareableSetUrl,
  calculateSuggestedGradeMatrix,
  type GradeThresholdRow,
} from '../lib/gradeMatrix';
import type { CustomExamLaunchPayload } from './ExamView';
import TaskCard, { formatTaskShortId } from './TaskCard';

export type TaskSetPrintMode = 'student' | 'teacher_key' | 'full_grading';

export interface SharedTaskSet {
  shortIds: string[];
  title: string;
  lockAnswers: boolean;
  fromTeacherPreview?: boolean;
  durationMinutes?: number;
  calculatorMode?: 'auto' | 'allowed' | 'forbidden';
  gradeMatrix?: GradeThresholdRow[];
  printMode?: TaskSetPrintMode;
}

interface Props {
  activeSet: SharedTaskSet;
  sharedTasks: MathTask[];
  allTasks?: MathTask[];
  selectedCourse: CourseName;
  syncing: boolean;
  onExit: () => void;
  onLaunchInSimulator: (payload: CustomExamLaunchPayload) => void;
}

function normalizeIdKey(raw: string): string {
  return raw.trim().replace(/^#/, '').toUpperCase();
}

function stripCoursePrefix(raw: string): string {
  return normalizeIdKey(raw).replace(/^[A-Z0-9]+-/, '');
}

export default function TaskSetView({
  activeSet,
  sharedTasks,
  allTasks,
  selectedCourse,
  syncing,
  onExit,
  onLaunchInSimulator,
}: Props) {
  const [printMode, setPrintMode] = useState<TaskSetPrintMode>(
    activeSet.printMode ?? 'student'
  );
  const isTeacherPrint = printMode !== 'student';
  const [includeQrOnPrint, setIncludeQrOnPrint] = useState<boolean>(
    !activeSet.lockAnswers
  );
  const [copiedSetLink, setCopiedSetLink] = useState<boolean>(false);

  const taskPool = useMemo(
    () => (allTasks && allTasks.length > 0 ? allTasks : sharedTasks),
    [allTasks, sharedTasks]
  );

  const resolvedSetTasks = useMemo(() => {
    const byId = new Map<string, MathTask>();

    for (const t of taskPool) {
      const withCourse = normalizeIdKey(formatTaskShortId(t));
      const bareShort = normalizeIdKey(formatTaskShortId(t.id));
      const stripped = stripCoursePrefix(formatTaskShortId(t));
      const fullId = normalizeIdKey(t.id ?? '');

      if (withCourse) byId.set(withCourse, t);
      if (bareShort) byId.set(bareShort, t);
      if (stripped) byId.set(stripped, t);
      if (fullId) byId.set(fullId, t);
    }

    return activeSet.shortIds
      .map((sid) => {
        const clean = normalizeIdKey(sid);
        const stripped = stripCoursePrefix(sid);
        return byId.get(clean) ?? byId.get(stripped);
      })
      .filter((t): t is MathTask => Boolean(t));
  }, [activeSet.shortIds, taskPool]);

  const resolvedSetTotals = useMemo(() => {
    let e = 0;
    let c = 0;
    let a = 0;
    for (const t of resolvedSetTasks) {
      const clean = normalizeTask(t);
      e += clean.points.e;
      c += clean.points.c;
      a += clean.points.a;
    }
    return { e, c, a };
  }, [resolvedSetTasks]);

  const totalSetPoints =
    resolvedSetTotals.e + resolvedSetTotals.c + resolvedSetTotals.a;

  const activeGradeMatrix = useMemo(
    () =>
      activeSet.gradeMatrix ??
      calculateSuggestedGradeMatrix(
        resolvedSetTotals.e,
        resolvedSetTotals.c,
        resolvedSetTotals.a
      ),
    [activeSet.gradeMatrix, resolvedSetTotals]
  );

  const activeSetDuration =
    activeSet.durationMinutes ?? Math.max(20, resolvedSetTasks.length * 10);

  const activeSetCalcLabel =
    activeSet.calculatorMode === 'forbidden'
      ? 'Ej miniräknare'
      : activeSet.calculatorMode === 'allowed'
        ? 'Miniräknare tillåten'
        : 'Enligt respektive uppgift';

        const handlePrintSet = (mode: TaskSetPrintMode) => {
          setPrintMode(mode);
          setTimeout(() => {
            window.print();
          }, 120);
        };

  const handleCopySetLink = () => {
    const url = buildShareableSetUrl(
      activeSet.shortIds,
      activeSet.title,
      activeSet.lockAnswers
    );
    navigator.clipboard?.writeText(url);
    setCopiedSetLink(true);
    setTimeout(() => setCopiedSetLink(false), 2000);
  };

  const handleStartSimulator = () => {
    onLaunchInSimulator({
      title: activeSet.title || 'Uppgiftspaket',
      course: selectedCourse,
      shortIds: activeSet.shortIds,
      durationMinutes: activeSetDuration,
      calculatorMode: activeSet.calculatorMode ?? 'auto',
      gradeMatrix: activeGradeMatrix,
    });
  };

  return (
    <div className="space-y-5">
      {/* Skärmvy: Verktygsrad för förhandsgranskning, simulator & utskrift */}
      <div className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm no-print">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                <FileText className="h-3.5 w-3.5" />
                <span>Uppgiftspaket</span>
              </span>
              <span className="text-xs font-medium text-slate-500">
                {resolvedSetTasks.length} uppgifter · Totalt: E{' '}
                {resolvedSetTotals.e} · C {resolvedSetTotals.c} · A{' '}
                {resolvedSetTotals.a} ({totalSetPoints} p) ·{' '}
                {activeSetDuration} min
              </span>
              {printMode !== 'student' && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                  {printMode === 'teacher_key'
                    ? 'Lärarfacit (kortfacit)'
                    : 'Fullständigt bedömningsstöd'}
                </span>
              )}
            </div>
            <h2 className="mt-1.5 text-xl font-bold text-slate-900">
              {activeSet.title || 'Utvalda uppgifter'}
            </h2>
            {totalSetPoints > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                <span className="font-semibold text-slate-700">
                  Betygsgränser (totalt):
                </span>
                {activeGradeMatrix.map((row) => (
                  <span
                    key={row.grade}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono font-semibold text-slate-800"
                  >
                    {row.grade}: {row.totalMin} p
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {resolvedSetTasks.length > 0 && (
              <button
                type="button"
                onClick={handleStartSimulator}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Kör i provsimulator</span>
              </button>
            )}

{(!activeSet.lockAnswers || activeSet.fromTeacherPreview) && (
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
            )}

<button
              type="button"
              onClick={() => handlePrintSet('student')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5 text-indigo-600" />
              <span>Elevhäfte</span>
            </button>

            {(!activeSet.lockAnswers || activeSet.fromTeacherPreview) && (
              <>
                <button
                  type="button"
                  onClick={() => handlePrintSet('teacher_key')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100"
                >
                  <Printer className="h-3.5 w-3.5 text-amber-700" />
                  <span>Lärarfacit</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintSet('full_grading')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-950 hover:bg-emerald-100"
                >
                  <Printer className="h-3.5 w-3.5 text-emerald-700" />
                  <span>Bedömningsstöd</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleCopySetLink}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              {copiedSetLink ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Länk kopierad!</span>
                </>
              ) : (
                <>
                  <Link className="h-3.5 w-3.5" />
                  <span>Kopiera elevlänk</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>
                {activeSet.fromTeacherPreview
                  ? 'Tillbaka till Lärarläge'
                  : 'Öppna hela plattformen'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Utskriftsvy: A4-försättsblad med elevruta, poängtabell & betygsmatris */}
      <div className="print-only mb-5 rounded-xl border-2 border-slate-800 p-4">
        <div className="flex items-start justify-between gap-4 border-b border-slate-400 pb-3">
          <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              {printMode === 'teacher_key'
                ? `LÄRARFACIT (KORTFACIT) · ${selectedCourse.toUpperCase()}`
                : printMode === 'full_grading'
                  ? `FULLSTÄNDIGT BEDÖMNINGSSTÖD · ${selectedCourse.toUpperCase()}`
                  : `PROVHÄFTE / ÖVNINGSHÄFTE · ${selectedCourse.toUpperCase()}`}
            </div>
            <h2 className="mt-0.5 text-xl font-extrabold text-slate-950">
              {activeSet.title || 'Matematikuppgifter'}
            </h2>
            <p className="mt-1 text-xs text-slate-700">
              {resolvedSetTasks.length} uppgifter · Skrivtid:{' '}
              <strong>{activeSetDuration} min</strong> · Hjälpmedel:{' '}
              <strong>{activeSetCalcLabel}</strong> · Maxpoäng:{' '}
              <strong>{totalSetPoints} p</strong> ({resolvedSetTotals.e} E ·{' '}
              {resolvedSetTotals.c} C · {resolvedSetTotals.a} A)
            </p>
          </div>

          {!isTeacherPrint && (
            <div className="shrink-0 rounded-lg border border-slate-700 px-3.5 py-2 text-right">
              <div className="text-[10px] font-bold uppercase text-slate-600">
                Resultat & Betyg
              </div>
              <div className="mt-1 font-mono text-sm font-bold text-slate-900">
                ____ / {totalSetPoints} p
              </div>
              <div className="mt-0.5 font-mono text-xs font-bold text-slate-800">
                Betyg: ____
              </div>
            </div>
          )}
        </div>

        {!isTeacherPrint ? (
          <>
            <div className="mt-3 grid grid-cols-3 gap-4 text-xs text-slate-900">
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
            <p className="mt-2.5 text-[11px] text-slate-600">
              Instruktion: Skriv tydliga lösningar med motiveringar på separat
              papper där så krävs. Poängnivåer anges som (E / C / A).
            </p>
          </>
        ) : (
          <p className="mt-2.5 text-xs font-medium text-slate-700">
            Innehåller facit, fullständiga lösningsförslag,
            bedömningsanvisningar och poänggränser för samtliga{' '}
            {resolvedSetTasks.length} uppgifter.
          </p>
        )}

        {/* Poängtabell per uppgift + Betygsmatris (E–A) */}
        {resolvedSetTasks.length > 0 && (
          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-300 pt-3 text-[11px]">
            <div>
              <div className="mb-1 font-bold uppercase tracking-wide text-slate-700">
                Poängöversikt per uppgift
              </div>
              <table className="w-full border-collapse border border-slate-400 text-left">
                <thead>
                  <tr className="bg-slate-100 text-slate-800">
                    <th className="border border-slate-400 px-2 py-1">Uppg.</th>
                    <th className="border border-slate-400 px-2 py-1">
                      Max (E/C/A)
                    </th>
                    <th className="border border-slate-400 px-2 py-1 text-right">
                      Poäng
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {resolvedSetTasks.map((t, idx) => {
                    const cTask = normalizeTask(t);
                    const maxP =
                      cTask.points.e + cTask.points.c + cTask.points.a;
                    return (
                      <tr key={t.id}>
                        <td className="border border-slate-400 px-2 py-0.5 font-semibold">
                          Uppgift {idx + 1}
                        </td>
                        <td className="border border-slate-400 px-2 py-0.5 font-mono">
                          {maxP} p ({cTask.points.e}/{cTask.points.c}/
                          {cTask.points.a})
                        </td>
                        <td className="border border-slate-400 px-2 py-0.5 text-right font-mono">
                          ___ / {maxP}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-slate-100 font-bold">
                    <td className="border border-slate-400 px-2 py-1">Summa</td>
                    <td className="border border-slate-400 px-2 py-1 font-mono">
                      {totalSetPoints} p ({resolvedSetTotals.e}/
                      {resolvedSetTotals.c}/{resolvedSetTotals.a})
                    </td>
                    <td className="border border-slate-400 px-2 py-1 text-right font-mono">
                      ___ / {totalSetPoints}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div>
              <div className="mb-1 font-bold uppercase tracking-wide text-slate-700">
                Betygsmatris (poänggränser)
              </div>
              <table className="w-full border-collapse border border-slate-400 text-left">
                <thead>
                  <tr className="bg-slate-100 text-slate-800">
                    <th className="border border-slate-400 px-2 py-1">Betyg</th>
                    <th className="border border-slate-400 px-2 py-1">
                      Totalt
                    </th>
                    <th className="border border-slate-400 px-2 py-1">
                      Varav C/A
                    </th>
                    <th className="border border-slate-400 px-2 py-1">
                      Varav A
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {activeGradeMatrix.map((row) => (
                    <tr key={row.grade}>
                      <td className="border border-slate-400 px-2 py-0.5 font-bold">
                        {row.grade}
                      </td>
                      <td className="border border-slate-400 px-2 py-0.5 font-mono">
                        {row.totalMin} p
                      </td>
                      <td className="border border-slate-400 px-2 py-0.5 font-mono">
                        {row.grade === 'E' ||
                        resolvedSetTotals.c + resolvedSetTotals.a === 0
                          ? '–'
                          : `${row.caMin} p`}
                      </td>
                      <td className="border border-slate-400 px-2 py-0.5 font-mono">
                        {(row.grade !== 'B' && row.grade !== 'A') ||
                        resolvedSetTotals.a === 0
                          ? '–'
                          : `${row.aMin} p`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {syncing && resolvedSetTasks.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Hämtar lärarens uppgiftspaket...
        </div>
      ) : resolvedSetTasks.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Inga uppgifter hittades för den här länken.
        </div>
      ) : (
        <div className="space-y-4">
          {resolvedSetTasks.map((task, idx) => {
            const cleanTask = normalizeTask(task);
            const taskMax =
              cleanTask.points.e + cleanTask.points.c + cleanTask.points.a;

            return (
              <div
                key={task.id}
                className="print-task-wrapper print-clean-task"
              >
                <div className="print-only-flex mb-1.5 hidden items-center justify-between border-b border-slate-300 pb-1 text-[11px] text-slate-700">
                  <span className="font-bold">
                    Uppgift {idx + 1} · {cleanTask.topic} ({cleanTask.level})
                  </span>
                  <span className="font-mono">
                    Poäng: ____ / {taskMax} p ({cleanTask.points.e} E ·{' '}
                    {cleanTask.points.c} C · {cleanTask.points.a} A)
                  </span>
                </div>

                <TaskCard
                  task={task}
                  index={idx}
                  showCourseBadge
                  hideAnswers={
                    activeSet.lockAnswers && !activeSet.fromTeacherPreview
                  }
                  forceShowAnswers={isTeacherPrint}
                  compactKeyOnly={printMode === 'teacher_key'}
                  showPrintQr={
                    includeQrOnPrint &&
                    !isTeacherPrint &&
                    (!activeSet.lockAnswers ||
                      Boolean(activeSet.fromTeacherPreview))
                  }
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}