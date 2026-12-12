import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  Send,
  RotateCcw,
} from 'lucide-react';
import type { MathTask } from '../types';
import {
  checkStudentAnswer,
  type AnswerCheckResult,
} from '../lib/answerChecker';

interface Props {
  task: Pick<MathTask, 'id' | 'prompt' | 'shortAnswer'>;
}

export default function AnswerCheckBox({ task }: Props) {
  const [answerInput, setAnswerInput] = useState('');
  const [result, setResult] = useState<AnswerCheckResult | null>(null);

  useEffect(() => {
    setAnswerInput('');
    setResult(null);
  }, [task.id, task.prompt]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!answerInput.trim()) return;
    setResult(checkStudentAnswer(answerInput, task));
  };

  const handleReset = () => {
    setAnswerInput('');
    setResult(null);
  };

  return (
    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
      <form
        onSubmit={handleSubmit}
        className="flex flex-wrap items-center gap-2"
      >
        <label
          htmlFor={`answer-input-${task.id}`}
          className="text-xs font-semibold text-slate-700"
        >
          Ditt svar:
        </label>
        <input
          id={`answer-input-${task.id}`}
          type="text"
          value={answerInput}
          onChange={(e) => {
            setAnswerInput(e.target.value);
            if (result) setResult(null);
          }}
          placeholder="T.ex. 6, x = 6 eller 3/4..."
          className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!answerInput.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Rätta</span>
        </button>

        {(answerInput || result) && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Rensa</span>
          </button>
        )}
      </form>

      {result && (
        <div
          className={`mt-2.5 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
            result.status === 'correct'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : result.status === 'close'
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : result.status === 'manual'
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {result.status === 'correct' && (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          )}
          {result.status === 'close' && (
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
          )}
          {result.status === 'manual' && (
            <AlertCircle className="h-4 w-4 shrink-0 text-indigo-600" />
          )}
          {result.status === 'incorrect' && (
            <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
          )}
          <span>{result.message}</span>
        </div>
      )}
    </div>
  );
}