import {
  BookOpen,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  GraduationCap,
  Share2,
  Sparkles,
  Users,
  X,
} from 'lucide-react';

interface GuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  role?: 'student' | 'teacher';
}

export default function GuideModal({
  isOpen,
  onClose,
  role = 'student',
}: GuideModalProps) {
  if (!isOpen) return null;

  const isTeacher = role === 'teacher';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-title"
    >
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Topp */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              {isTeacher ? (
                <Users className="h-5 w-5" />
              ) : (
                <GraduationCap className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2
                id="guide-modal-title"
                className="text-base font-bold text-slate-900"
              >
                {isTeacher
                  ? 'Lathund för lärare'
                  : 'Snabbguide – så använder du sidan'}
              </h2>
              <p className="text-xs text-slate-500">
                {isTeacher
                  ? 'Kort översikt över hur du skapar och delar uppgifter'
                  : 'Kort genomgång för att komma igång med träning och prov'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Stäng lathund"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Innehåll */}
        <div className="space-y-4 overflow-y-auto px-5 py-4 text-sm text-slate-700">
          {!isTeacher ? (
            <>
              <div className="space-y-3">
                <div className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
                    1
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900">
                      Välj kurs överst på sidan
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Klicka på rätt kurs (t.ex. 1c, 2c, Fortsättning 1c/2 eller
                      Fördjupning) så att alla uppgifter och moment stämmer.
                    </p>
                  </div>
                </div>

                <div className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
                    2
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900">
                      Öva under Träning eller gör en Diagnos
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Under <strong>Träning</strong> väljer du delprov,
                      ämnesområde, moment och betygsnivå (E/C/A). Vill du se vad
                      du behöver repetera mest? Kör en <strong>Diagnos</strong>{' '}
                      och följ din utveckling under <strong>Statistik</strong>.
                    </p>
                  </div>
                </div>

                <div className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
                    3
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900">
                      Rätta direkt & se bedömningen
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Skriv in ditt svar för att rätta direkt. Kör du fast finns{' '}
                      <strong>Ledtråd</strong>, och efteråt kan du fälla ut{' '}
                      <strong>Lösning & bedömning</strong> för att se hur E-,
                      C- och A-poäng delas ut.
                    </p>
                  </div>
                </div>

                <div className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
                    4
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900">
                      Testa dig under Slutprov
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Under <strong>Slutprov</strong> kan du göra ett komplett
                      NP-liknande prov med tidsgräns (Delprov A utan räknare
                      och Delprov B med räknare) eller öppna ett prov med kod
                      från din lärare.
                    </p>
                  </div>
                </div>

                <div className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
                    5
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900">
                      Synka mellan dator & mobil (Studiekod & QR-kod)
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Gå till <strong>Statistik</strong> →{' '}
                      <strong>Synka mellan enheter</strong> för att skapa en
                      anonym 6-ställig <strong>studiekod</strong> (ingen
                      inloggning krävs). Skanna sedan <strong>QR-koden</strong>{' '}
                      med mobilkameran – eller skriv in koden på en annan dator
                      och tryck på <strong>Anslut</strong> – så synkas dina
                      avklarade uppgifter, mål och provresultat automatiskt.
                    </p>
                  </div>
                </div>
              </div>

              {/* Smarta verktyg */}
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3.5">
                <p className="mb-2 text-xs font-bold tracking-wide text-indigo-900 uppercase">
                  Smarta verktyg medan du räknar
                </p>
                <div className="grid gap-2 text-xs text-slate-700 sm:grid-cols-3">
                  <div className="flex items-start gap-2">
                    <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                    <span>
                      <strong>Formelblad:</strong> Sökbara formler för din kurs.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <PenToolIcon />
                    <span>
                      <strong>Klotterplank:</strong> Skissa och räkna direkt på
                      skärmen.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Calculator className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                    <span>
                      <strong>Hjälpmedel:</strong> Märkningen visar om räknare
                      är tillåten.
                    </span>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <Share2 className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
                <div>
                  <p className="font-semibold text-slate-900">
                    Dela träningspass eller provpaket med klassen
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Ställ in filter under <strong>Träning</strong> och klicka på{' '}
                    <strong>Kopiera träningslänk</strong> för att skicka eleverna
                    direkt till rätt övning, eller sätt ihop utvalda
                    uppgiftspaket och provkoder i <strong>Lärarläge</strong>.
                  </p>
                </div>
              </div>

              <div className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
                <div>
                  <p className="font-semibold text-slate-900">
                    Skapa nya uppgifter med AI
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Välj kurs, moment och antal uppgifter i{' '}
                    <strong>AI-promptbyggaren</strong> och kopiera prompten
                    till ChatGPT eller Gemini. Klistra sedan in svaret för
                    automatisk formel- och figurkontroll innan du sparar.
                  </p>
                </div>
              </div>

              <div className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <ClipboardCheck className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
                <div>
                  <p className="font-semibold text-slate-900">
                    Bygg egna uppgifter & figurer manuellt
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Under fliken <strong>Skapa manuellt & figurbyggare</strong>{' '}
                    kan du skriva egna uppgifter med bedömningsmatris (E/C/A)
                    och rita funktionsgrafer, trianglar eller enhetscirklar med
                    förhandsgranskning i realtid.
                  </p>
                </div>
              </div>

              <div className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <FileDown className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
                <div>
                  <p className="font-semibold text-slate-900">
                    Hantera och exportera uppgiftsbank (.md)
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    I <strong>Lärarläge</strong> kan du redigera befintliga
                    uppgifter samt ladda ned och importera uppgiftspaket som{' '}
                    <code>.md</code>-filer för att dela med kollegor.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Nederkant */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
          <span className="flex items-center gap-1.5 text-xs text-slate-500">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {isTeacher
              ? 'Nya uppgifter sparas direkt i den gemensamma molnbanken'
              : 'All elevstatistik sparas automatiskt i webbläsaren (och i molnet med studiekod)'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
          >
            Jag förstår
          </button>
        </div>
      </div>
    </div>
  );
}

function PenToolIcon() {
  return (
    <svg
      className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 19l7-7 3 3-7 7-3-3z" />
      <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
      <path d="M2 2l7.586 7.586" />
      <circle cx="11" cy="11" r="2" />
    </svg>
  );
}