import { useEffect, useState } from 'react';
import { X, Lightbulb, Eye, CheckCircle2, ZoomIn, ZoomOut } from 'lucide-react';
import type { MathTask } from '../types';
import katex from 'katex';

interface Props {
  task: MathTask;
  onClose: () => void;
}

function renderMathText(text: string): React.ReactNode {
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
export default function ProjectorModal({ task, onClose }: Props) {
  const [showHint, setShowHint] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [showAnswer, setShowAnswer] = useState(false);
  const [fontScale, setFontScale] = useState(1); // 0.9 - 1.5

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const totalPoints = task.points.e + task.points.c + task.points.a;

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-white text-slate-900">
      {/* Minimal toppbar */}
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-3">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-500">
          <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">
            {task.topic}
          </span>
          {totalPoints > 0 && (
            <span className="font-mono text-xs text-slate-400">
              ({task.points.e > 0 ? `${task.points.e}E ` : ''}
              {task.points.c > 0 ? `${task.points.c}C ` : ''}
              {task.points.a > 0 ? `${task.points.a}A` : ''})
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setFontScale((s) => Math.max(0.85, +(s - 0.15).toFixed(2)))}
              title="Minska textstorlek"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-slate-900"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="min-w-[3rem] text-center font-mono text-xs font-semibold text-slate-600">
              {Math.round(fontScale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setFontScale((s) => Math.min(1.6, +(s + 0.15).toFixed(2)))}
              title="Öka textstorlek"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-slate-900"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
            <span>Stäng (Esc)</span>
          </button>
        </div>
      </div>

      {/* Huvudområde: centrerad uppgift med extra stor text */}
      <div className="flex-1 overflow-y-auto px-8 py-10 md:px-16">
        <div
          className="mx-auto max-w-5xl space-y-8"
          style={{ fontSize: `${fontScale * 1.45}rem`, lineHeight: 1.65 }}
        >
          {/* Själva uppgiften */}
          <div className="font-medium text-slate-900">
            {renderMathText(task.prompt)}
          </div>

          {/* Ledtråd (dold tills klick) */}
          {showHint && task.hint && (
            <div className="rounded-2xl border-2 border-amber-200 bg-amber-50/70 p-6 text-[0.85em] text-amber-950">
              <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-700">
                <Lightbulb className="h-4 w-4" />
                <span>Ledtråd</span>
              </div>
              <div>{renderMathText(task.hint)}</div>
            </div>
          )}

          {/* Lösning (dold tills klick) */}
          {showSolution && (task.solution || task.assessment) && (
            <div className="rounded-2xl border-2 border-indigo-200 bg-indigo-50/50 p-6 text-[0.85em] text-slate-900">
              <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-700">
                <Eye className="h-4 w-4" />
                <span>Lösning / Genomgång</span>
              </div>
              <div>{renderMathText(task.solution || task.assessment || '')}</div>
            </div>
          )}

          {/* Kortfacit (dold tills klick) */}
          {showAnswer && task.shortAnswer && (
            <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-6 text-[0.9em] font-bold text-emerald-950">
              <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                <span>Svar</span>
              </div>
              <div>{renderMathText(task.shortAnswer)}</div>
            </div>
          )}
        </div>
      </div>

      {/* Steg-för-steg-kontroller längst ner */}
      <div className="flex flex-wrap items-center justify-center gap-3 border-t border-slate-100 bg-slate-50/80 px-6 py-4">
        {task.hint && (
          <button
            type="button"
            onClick={() => setShowHint((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition ${
              showHint
                ? 'border-amber-500 bg-amber-500 text-white'
                : 'border-amber-300 bg-white text-amber-800 hover:bg-amber-50'
            }`}
          >
            <Lightbulb className="h-4 w-4" />
            <span>{showHint ? 'Dölj ledtråd' : 'Visa ledtråd'}</span>
          </button>
        )}

        {(task.solution || task.assessment) && (
          <button
            type="button"
            onClick={() => setShowSolution((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition ${
              showSolution
                ? 'border-indigo-600 bg-indigo-600 text-white'
                : 'border-indigo-300 bg-white text-indigo-800 hover:bg-indigo-50'
            }`}
          >
            <Eye className="h-4 w-4" />
            <span>{showSolution ? 'Dölj lösning' : 'Visa lösning'}</span>
          </button>
        )}

        {task.shortAnswer && (
          <button
            type="button"
            onClick={() => setShowAnswer((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition ${
              showAnswer
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'
            }`}
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>{showAnswer ? 'Dölj svar' : 'Visa svar'}</span>
          </button>
        )}
      </div>
    </div>
  );
}