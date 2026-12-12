export type ExamGradeStep = 'E' | 'D' | 'C' | 'B' | 'A';

export interface GradeThresholdRow {
  grade: ExamGradeStep;
  totalMin: number;
  caMin: number;
  aMin: number;
}

export function calculateSuggestedGradeMatrix(
  eMax: number,
  cMax: number,
  aMax: number
): GradeThresholdRow[] {
  const totalMax = Math.max(0, eMax + cMax + aMax);
  const caMax = Math.max(0, cMax + aMax);

  if (totalMax === 0) {
    return (['E', 'D', 'C', 'B', 'A'] as ExamGradeStep[]).map((grade) => ({
      grade,
      totalMin: 0,
      caMin: 0,
      aMin: 0,
    }));
  }

  const clamp = (val: number, min: number, max: number) =>
    Math.min(max, Math.max(min, val));

  const eTotal = clamp(Math.max(1, Math.round(totalMax * 0.3)), 1, totalMax);
  const dTotal = clamp(
    Math.max(eTotal + 1, Math.round(totalMax * 0.45)),
    eTotal,
    totalMax
  );
  const cTotal = clamp(
    Math.max(dTotal + 1, Math.round(totalMax * 0.6)),
    dTotal,
    totalMax
  );
  const bTotal = clamp(
    Math.max(cTotal + 1, Math.round(totalMax * 0.75)),
    cTotal,
    totalMax
  );
  const aTotal = clamp(
    Math.max(bTotal + 1, Math.round(totalMax * 0.85)),
    bTotal,
    totalMax
  );

  const dCa =
    caMax > 0 ? clamp(Math.max(1, Math.round(caMax * 0.2)), 0, caMax) : 0;
  const cCa =
    caMax > 0
      ? clamp(
          Math.max(dCa + (caMax > 1 ? 1 : 0), Math.round(caMax * 0.45)),
          dCa,
          caMax
        )
      : 0;
  const bCa =
    caMax > 0
      ? clamp(
          Math.max(cCa + (caMax > 2 ? 1 : 0), Math.round(caMax * 0.65)),
          cCa,
          caMax
        )
      : 0;
  const aCa =
    caMax > 0
      ? clamp(
          Math.max(bCa + (caMax > 3 ? 1 : 0), Math.round(caMax * 0.8)),
          bCa,
          caMax
        )
      : 0;

  const bA =
    aMax > 0 ? clamp(Math.max(1, Math.round(aMax * 0.3)), 0, aMax) : 0;
  const aA =
    aMax > 0
      ? clamp(
          Math.max(bA + (aMax > 1 ? 1 : 0), Math.round(aMax * 0.55)),
          bA,
          aMax
        )
      : 0;

  return [
    { grade: 'E', totalMin: eTotal, caMin: 0, aMin: 0 },
    { grade: 'D', totalMin: dTotal, caMin: dCa, aMin: 0 },
    { grade: 'C', totalMin: cTotal, caMin: cCa, aMin: 0 },
    { grade: 'B', totalMin: bTotal, caMin: bCa, aMin: bA },
    { grade: 'A', totalMin: aTotal, caMin: aCa, aMin: aA },
  ];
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