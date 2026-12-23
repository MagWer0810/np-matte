import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  RotateCcw,
  Filter,
  Play,
  Cloud,
  Copy,
  Check,
  RefreshCw,
  KeyRound,
  Unlink,
  X,
  Target,
  Award,
} from 'lucide-react';
import type { CourseName, MathTask } from '../types';
import {
  getAllTaskProgress,
  clearCourseTaskProgress,
  getActiveStudyCode,
  createAndLinkStudyCode,
  linkExistingStudyCode,
  syncNowWithStudyCode,
  unlinkStudyCode,
  normalizeStudyCode,
  getCourseWeaknesses,
  PROGRESS_UPDATED_EVENT,
  STUDY_CODE_UPDATED_EVENT,
  type ProgressFilter,
  type TaskProgressStatus,
} from '../lib/studentProgress';

interface Props {
  tasks: MathTask[];
  course?: CourseName;
  statusFilter: ProgressFilter;
  onStatusFilterChange: (next: ProgressFilter) => void;
  weaknessModeActive?: boolean;
  onStartWeaknessTraining?: () => void;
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

export default function StudentProgressSummary({
  tasks,
  course,
  statusFilter,
  onStatusFilterChange,
  weaknessModeActive,
  onStartWeaknessTraining,
}: Props) {
  const [progressMap, setProgressMap] = useState<
    Record<string, TaskProgressStatus>
  >(() => getAllTaskProgress());
  const [confirmReset, setConfirmReset] = useState(false);

  // Studiekod, QR-kod & molnsynk
  const [studyCode, setStudyCode] = useState<string | null>(() =>
    getActiveStudyCode()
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
    const syncLocal = () => setProgressMap(getAllTaskProgress());
    const syncCodeState = () => setStudyCode(getActiveStudyCode());
    const handleStorage = () => {
      syncLocal();
      syncCodeState();
    };

    window.addEventListener(PROGRESS_UPDATED_EVENT, syncLocal);
    window.addEventListener(STUDY_CODE_UPDATED_EVENT, syncCodeState);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener(PROGRESS_UPDATED_EVENT, syncLocal);
      window.removeEventListener(STUDY_CODE_UPDATED_EVENT, syncCodeState);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  // Hämta uppdateringar automatiskt vid sidladdning eller när fliken blir aktiv
  useEffect(() => {
    if (!studyCode) return;
    syncNowWithStudyCode().catch(() => {
      // Ignorera bakgrundsfel
    });

    const onFocus = () => {
      syncNowWithStudyCode().catch(() => {});
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [studyCode]);

  useEffect(() => {
    setQrLoadFailed(false);
  }, [studyCode]);

  const syncUrl = useMemo(() => {
    if (!studyCode || typeof window === 'undefined') return '';
    return `${window.location.origin}${window.location.pathname}?study=${encodeURIComponent(
      studyCode
    )}`;
  }, [studyCode]);

  const qrImageUrl = useMemo(() => {
    if (!syncUrl) return '';
    return `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=8&data=${encodeURIComponent(
      syncUrl
    )}`;
  }, [syncUrl]);

  const stats = useMemo(() => {
    let done = 0;
    let review = 0;
    let doneE = 0;
    let totalE = 0;
    let doneC = 0;
    let totalC = 0;
    let doneA = 0;
    let totalA = 0;

    for (const t of tasks) {
      const st = progressMap[t.id];
      if (t.level === 'E') {
        totalE++;
        if (st === 'done') doneE++;
      } else if (t.level === 'C') {
        totalC++;
        if (st === 'done') doneC++;
      } else if (t.level === 'A') {
        totalA++;
        if (st === 'done') doneA++;
      }

      if (st === 'done') done++;
      if (st === 'review') review++;
    }

    const total = tasks.length;
    const unsolved = Math.max(0, total - done);
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;

    return {
      total,
      done,
      review,
      unsolved,
      pct,
      doneE,
      totalE,
      doneC,
      totalC,
      doneA,
      totalA,
    };
  }, [tasks, progressMap]);

  const weaknesses = useMemo(
    () => getCourseWeaknesses(tasks, progressMap, 3, course),
    [tasks, progressMap, course]
  );
  const badges = useMemo(() => {
    const donePartA = tasks.filter(
      (t) => progressMap[t.id] === 'done' && t.part === 'Delprov A'
    ).length;

    return [
      {
        id: 'first-done',
        label: 'Första uppgiften löst',
        unlocked: stats.done >= 1,
      },
      {
        id: 'part-a',
        label: 'Delprov A avklarat',
        unlocked: donePartA >= 1,
      },
      {
        id: 'c-10',
        label: '10 C-uppgifter klara',
        unlocked: stats.doneC >= 10,
      },
      {
        id: 'done-25',
        label: '25 uppgifter lösta',
        unlocked: stats.done >= 25,
      },
      {
        id: 'done-50',
        label: '50 uppgifter lösta',
        unlocked: stats.done >= 50,
      },
      {
        id: 'halfway',
        label: 'Halvvägs i kursen',
        unlocked: stats.total > 0 && stats.pct >= 50,
      },
    ];
  }, [tasks, progressMap, stats]);

  const unlockedCount = badges.filter((b) => b.unlocked).length;

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 3500);
      return;
    }
    clearCourseTaskProgress(tasks.map((t) => t.id));
    setConfirmReset(false);
    onStatusFilterChange('ALL');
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
        `Studiekod ${created} skapad! Skanna QR-koden med mobilen eller skriv in koden på din andra enhet.`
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
        `Ansluten till studiekod ${res.code} (${res.totalCount} markerade uppgifter synkade).`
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
    if (!studyCode || syncBusy) return;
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
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>
              Ditt framsteg: {stats.done} / {stats.total} klara ({stats.pct}%)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
            <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-800">
              E: {stats.doneE}/{stats.totalE}
            </span>
            <span className="rounded-md bg-amber-50 px-2 py-0.5 text-amber-800">
              C: {stats.doneC}/{stats.totalC}
            </span>
            <span className="rounded-md bg-rose-50 px-2 py-0.5 text-rose-800">
              A: {stats.doneA}/{stats.totalA}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {studyCode ? (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-xs">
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
                title="Hämta senaste ändringar från andra enheter"
                className="rounded p-1 text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncBusy ? 'animate-spin' : ''}`}
                />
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
                setSyncPanelOpen(!syncPanelOpen);
                setSyncError('');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/60 px-2.5 py-1 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-100"
            >
              <Cloud className="h-3.5 w-3.5 text-indigo-600" />
              <span>Synka mellan enheter</span>
            </button>
          )}

          {weaknesses.length > 0 &&
            onStartWeaknessTraining &&
            !weaknessModeActive && (
              <button
                type="button"
                onClick={onStartWeaknessTraining}
                title={`Fokusera på dina svagaste moment: ${weaknesses
                  .map((w) => w.subtopic)
                  .join(', ')}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-rose-700"
              >
                <Target className="h-3.5 w-3.5" />
                <span>Träna på mina svagheter ({weaknesses.length} moment)</span>
              </button>
            )}

          {stats.review > 0 && statusFilter !== 'REVIEW' && (
            <button
              type="button"
              onClick={() => onStatusFilterChange('REVIEW')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-amber-600"
            >
              <Play className="h-3 w-3 fill-current" />
              <span>Träna repetitionsuppgifter ({stats.review} st)</span>
            </button>
          )}

          {(stats.done > 0 || stats.review > 0) && (
            <button
              type="button"
              onClick={handleReset}
              className={`text-xs font-medium transition ${
                confirmReset
                  ? 'font-bold text-rose-600'
                  : 'text-slate-400 hover:text-slate-700'
              }`}
            >
              {confirmReset
                ? 'Klicka igen för att nollställa kursen'
                : 'Nollställ framsteg'}
            </button>
          )}
        </div>
      </div>

      {syncNotice && (
        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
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
        <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 text-xs">
          <div className="mb-2.5 flex items-center justify-between">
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
                <span className="mt-1">Skriv in koden på din andra enhet</span>
              </div>
            )}

            <div className="space-y-2 text-slate-700">
              <p className="font-medium text-slate-900">
                1. Öppna kameran i mobilen och rikta den mot QR-koden.
              </p>
              <p>
                2. Tryck på länken som dyker upp – mobilen ansluts automatiskt
                till studiekod{' '}
                <span className="rounded bg-white px-1.5 py-0.5 font-mono font-bold text-indigo-900">
                  {studyCode}
                </span>{' '}
                och hämtar dina framsteg.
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
                    {copiedCode ? 'Kod kopierad!' : `Kopiera kod (${studyCode})`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {syncPanelOpen && !studyCode && (
        <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 text-xs">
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
            Skapa en 6-ställig kod för att spara dina avklarade uppgifter och
            repetitionslista i molnet, eller fyll i en kod du redan skapat på
            en annan enhet.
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

      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-emerald-500 transition-all duration-300"
          style={{ width: `${stats.pct}%` }}
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
          <Award className="h-3.5 w-3.5 text-amber-500" />
          <span>
            Milstolpar ({unlockedCount}/{badges.length}):
          </span>
        </span>
        {badges.map((badge) => (
          <span
            key={badge.id}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition ${
              badge.unlocked
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-slate-200 bg-slate-50 text-slate-400'
            }`}
          >
            {badge.unlocked && <Check className="h-3 w-3 text-amber-600" />}
            <span>{badge.label}</span>
          </span>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
        <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-slate-500">
          <Filter className="h-3.5 w-3.5" />
          <span>Visa:</span>
        </span>

        <button
          type="button"
          onClick={() => onStatusFilterChange('ALL')}
          className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
            statusFilter === 'ALL' && !weaknessModeActive
              ? 'bg-indigo-600 text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Alla ({stats.total})
        </button>

        <button
          type="button"
          onClick={() => onStatusFilterChange('UNSOLVED')}
          className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
            statusFilter === 'UNSOLVED'
              ? 'bg-indigo-600 text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Endast olösta ({stats.unsolved})
        </button>

        <button
          type="button"
          onClick={() => onStatusFilterChange('DONE')}
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
            statusFilter === 'DONE'
              ? 'bg-emerald-600 text-white'
              : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
          }`}
        >
          <CheckCircle2 className="h-3 w-3" />
          <span>Klara ({stats.done})</span>
        </button>

        <button
          type="button"
          onClick={() => onStatusFilterChange('REVIEW')}
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
            statusFilter === 'REVIEW'
              ? 'bg-amber-500 text-white'
              : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
          }`}
        >
          <RotateCcw className="h-3 w-3" />
          <span>Behöver repeteras ({stats.review})</span>
        </button>
      </div>
    </div>
  );
}