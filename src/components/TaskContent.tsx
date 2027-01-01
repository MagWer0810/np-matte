import { useId, useMemo } from 'react';
import katex from 'katex';
import { CheckSquare, Square } from 'lucide-react';
import type { CheckboxOption } from './taskAnswerUtils';
// ============================================================================
// KATEX-, MARKDOWN- OCH FIGURRENDERING
// ============================================================================

function renderKatexSafe(tex: string, displayMode: boolean): string {
    try {
      return katex.renderToString(tex, {
        displayMode,
        throwOnError: false,
        strict: false,
      });
    } catch {
      return tex;
    }
  }
  
  function stripBrokenSvgCssLeftovers(text: string): string {
    return text
      .replace(/\n?\s*\.lbl(?:-b)?\s*\{font-family:[\s\S]*$/i, '')
      .trim();
  }
  
  export function MathText({
    text,
    className = '',
    inline = false,
  }: {
    text: string;
    className?: string;
    inline?: boolean;
  }) {
    const html = useMemo(() => {
      if (!text) return '';
      const cleanedText = stripBrokenSvgCssLeftovers(text);
      const katexBlocks: string[] = [];
      const putKatex = (rendered: string): string => {
        const token = `@@KATEX_${katexBlocks.length}@@`;
        katexBlocks.push(rendered);
        return token;
      };
  
      let working = cleanedText.replace(
        /\$\$([\s\S]+?)\$\$/g,
        (_match, tex: string) =>
          putKatex(
            inline
              ? renderKatexSafe(tex.trim(), false)
              : `<div class="my-2 overflow-x-auto">${renderKatexSafe(tex.trim(), true)}</div>`
          )
      );
  
      working = working.replace(/\$([^$\n]+?)\$/g, (_match, tex: string) =>
        putKatex(renderKatexSafe(tex.trim(), false))
      );
  
      working = working
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
  
      working = working
        .replace(
          /\*\*([^*\n]+?)\*\*/g,
          '<strong class="font-semibold text-slate-950">$1</strong>'
        )
        .replace(/\*([^*\n]+?)\*/g, '<em>$1</em>')
        .replace(
          /`([^`\n]+?)`/g,
          '<code class="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[13px] text-slate-800">$1</code>'
        );
  
        working = working.replace(
          /\n([a-d]\)\s)/g,
          inline ? ' $1' : '<div class="mt-2.5"></div>$1'
        );
        working = working.replace(/\n/g, inline ? ' ' : '<br />');
  
      return working.replace(/@@KATEX_(\d+)@@/g, (_match, idxStr: string) => {
        return katexBlocks[Number(idxStr)] ?? '';
      });
    }, [text, inline]);
  
    if (!html) return null;
  
    if (inline) {
      return (
        <span
          className={className}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }
  
    return (
      <div
        className={className}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }
  
  const ALLOWED_SVG_TAGS = new Set([
    'svg',
    'g',
    'defs',
    'clippath',
    'lineargradient',
    'radialgradient',
    'stop',
    'marker',
    'pattern',
    'symbol',
    'path',
    'circle',
    'ellipse',
    'rect',
    'line',
    'polyline',
    'polygon',
    'text',
    'tspan',
  ]);
  
  const ALLOWED_SVG_ATTRS = new Set([
    'xmlns',
    'xmlns:xlink',
    'viewbox',
    'width',
    'height',
    'x',
    'y',
    'x1',
    'y1',
    'x2',
    'y2',
    'cx',
    'cy',
    'r',
    'rx',
    'ry',
    'dx',
    'dy',
    'd',
    'points',
    'transform',
    'preserveaspectratio',
    'id',
    'class',
    'style',
    'role',
    'aria-label',
    'aria-hidden',
    'fill',
    'fill-opacity',
    'fill-rule',
    'stroke',
    'stroke-width',
    'stroke-opacity',
    'stroke-linecap',
    'stroke-linejoin',
    'stroke-dasharray',
    'stroke-dashoffset',
    'stroke-miterlimit',
    'opacity',
    'color',
    'vector-effect',
    'paint-order',
    'display',
    'visibility',
    'overflow',
    'clip-path',
    'clip-rule',
    'shape-rendering',
    'text-rendering',
    'font-family',
    'font-size',
    'font-weight',
    'font-style',
    'text-anchor',
    'dominant-baseline',
    'alignment-baseline',
    'letter-spacing',
    'text-decoration',
    'marker-start',
    'marker-mid',
    'marker-end',
    'markerwidth',
    'markerheight',
    'refx',
    'refy',
    'orient',
    'markerunits',
    'gradientunits',
    'gradienttransform',
    'spreadmethod',
    'offset',
    'stop-color',
    'stop-opacity',
    'fx',
    'fy',
    'patternunits',
    'patterncontentunits',
    'patterntransform',
    'clippathunits',
    'href',
    'xlink:href',
    'rotate',
    'textlength',
    'lengthadjust',
  ]);
  
  function sanitizeSvgMarkup(rawSvg: string): string {
    if (typeof DOMParser === 'undefined') return '';
  
    const doc = new DOMParser().parseFromString(rawSvg, 'text/html');
    const svgEl = doc.body.querySelector('svg');
    if (!svgEl) return '';
  
    const cleanNode = (node: Element) => {
      for (const attr of Array.from(node.attributes)) {
        const name = attr.name.toLowerCase();
        const value = attr.value;
  
        if (name.startsWith('on') || !ALLOWED_SVG_ATTRS.has(name)) {
          node.removeAttribute(attr.name);
          continue;
        }
  
        if (name === 'href' || name === 'xlink:href') {
          if (!/^#[a-zA-Z0-9_-]+$/.test(value.trim())) {
            node.removeAttribute(attr.name);
          }
          continue;
        }
  
        if (
          name === 'style' &&
          /@import|expression\s*\(|javascript:|vbscript:|behavior\s*:|\\|data:/i.test(
            value
          )
        ) {
          node.removeAttribute(attr.name);
          continue;
        }
  
        if (/url\s*\(/i.test(value)) {
          const urlMatches = Array.from(value.matchAll(/url\s*\(([^)]*)\)/gi));
          const totalUrlCalls = (value.match(/url\s*\(/gi) ?? []).length;
          const hasUnsafeUrl =
            urlMatches.length !== totalUrlCalls ||
            urlMatches.some((m) => {
              const target = m[1].trim().replace(/^['"]|['"]$/g, '');
              return !/^#[a-zA-Z0-9_-]+$/.test(target);
            });
          if (hasUnsafeUrl) {
            node.removeAttribute(attr.name);
          }
        }
      }
  
      for (const child of Array.from(node.childNodes)) {
        if (child.nodeType === Node.ELEMENT_NODE) {
          const childEl = child as Element;
          if (!ALLOWED_SVG_TAGS.has(childEl.tagName.toLowerCase())) {
            childEl.remove();
          } else {
            cleanNode(childEl);
          }
        } else if (child.nodeType !== Node.TEXT_NODE) {
          child.remove();
        }
      }
    };
  
    cleanNode(svgEl);

    // 1. Ge alla SVG:er extra luft runt viewBox så att texter som "h = 3x" inte klipps av
    const vbAttr = svgEl.getAttribute('viewBox');
    if (vbAttr) {
      const parts = vbAttr.trim().split(/[\s,]+/).map(Number);
      if (parts.length === 4 && parts.every(Number.isFinite)) {
        const [minX, minY, w, h] = parts;
        const padX = Math.max(18, Math.round(w * 0.08));
        const padY = Math.max(14, Math.round(h * 0.08));
        svgEl.setAttribute(
          'viewBox',
          `${minX - padX} ${minY - padY} ${w + padX * 2} ${h + padY * 2}`
        );
      }
    }

    // 2. Lägg vit halo på alla <text>-element + fixa centrering och avstånd i cirkelmallar
    const isCircleAngleSvg = svgEl.getAttribute('id')?.startsWith('f-circle-sv') ?? false;

    svgEl.querySelectorAll('text').forEach((textEl) => {
      // Bevara centrering när <style>-taggen tas bort
      if (textEl.getAttribute('class') === 'label' && !textEl.getAttribute('text-anchor')) {
        textEl.setAttribute('text-anchor', 'middle');
      }
      if (!textEl.getAttribute('font-family')) {
        textEl.setAttribute('font-family', 'system-ui, sans-serif');
      }
      if (!textEl.getAttribute('font-size')) {
        textEl.setAttribute('font-size', '13');
      }

      // Flytta vinkeltexter närmare vinkelspetsen i cirkelmallar
      if (isCircleAngleSvg) {
        const y = Number(textEl.getAttribute('y'));
        if (y >= 135 && y <= 145) {
          textEl.setAttribute('y', '130'); // Medelpunktsvinkel närmare centrum (110)
        } else if (y >= 60 && y <= 80) {
          textEl.setAttribute('y', '56');  // Randvinkel närmare spetsen (30)
        }
      }

      const currentStroke = textEl.getAttribute('stroke');
      if (!currentStroke || currentStroke === 'none') {
        textEl.setAttribute('stroke', '#ffffff');
        textEl.setAttribute('stroke-width', '3.5');
        textEl.setAttribute('stroke-linejoin', 'round');
        textEl.setAttribute('paint-order', 'stroke');
      }
    });

    return svgEl.outerHTML;
  }
  
  function RawSvgBlock({ rawSvg }: { rawSvg: string }) {
    const safeSvg = useMemo(() => sanitizeSvgMarkup(rawSvg), [rawSvg]);
  
    return (
      <div
        className="my-3 flex justify-center overflow-x-auto [&_svg]:h-auto [&_svg]:w-full [&_svg]:max-w-[460px]"
        dangerouslySetInnerHTML={{ __html: safeSvg }}
      />
    );
  }
  
  function wrapUnaryMinusBeforePow(js: string): string {
    let out = js;
    let i = 0;
  
    const findClosingParen = (str: string, openIdx: number): number => {
      let depth = 0;
      for (let k = openIdx; k < str.length; k++) {
        if (str[k] === '(') depth++;
        else if (str[k] === ')') {
          depth--;
          if (depth === 0) return k;
        }
      }
      return -1;
    };
  
    const scanAtomEnd = (str: string, start: number): number => {
      let p = start;
      while (p < str.length && str[p] === ' ') p++;
      if (p >= str.length) return -1;
  
      if (str[p] === '(') {
        const close = findClosingParen(str, p);
        return close === -1 ? -1 : close + 1;
      }
  
      const mathCallMatch = str
        .slice(p)
        .match(/^Math\.[a-zA-Z0-9_]+/);
      if (mathCallMatch) {
        p += mathCallMatch[0].length;
        if (str[p] === '(') {
          const close = findClosingParen(str, p);
          return close === -1 ? -1 : close + 1;
        }
        return p;
      }
  
      const simpleMatch = str
        .slice(p)
        .match(/^(?:[xt]|\d+(?:\.\d+)?)/);
      if (simpleMatch) {
        return p + simpleMatch[0].length;
      }
  
      return -1;
    };
  
    while (i < out.length) {
      if (out[i] === '-') {
        let prevIdx = i - 1;
        while (prevIdx >= 0 && out[prevIdx] === ' ') prevIdx--;
        const isUnary =
          prevIdx < 0 || '(+-*/,'.includes(out[prevIdx]);
  
        if (isUnary) {
          let atomStart = i + 1;
          while (atomStart < out.length && out[atomStart] === ' ') atomStart++;
          const atomEnd = scanAtomEnd(out, atomStart);
  
          if (atomEnd !== -1 && out.startsWith('**', atomEnd)) {
            let expEnd = atomEnd;
            while (out.startsWith('**', expEnd)) {
              let expStart = expEnd + 2;
              while (
                expStart < out.length &&
                (out[expStart] === '+' || out[expStart] === '-' || out[expStart] === ' ')
              ) {
                expStart++;
              }
              const nextEnd = scanAtomEnd(out, expStart);
              if (nextEnd === -1) break;
              expEnd = nextEnd;
            }
  
            const wrapped = `-(${out.slice(atomStart, expEnd)})`;
            out = `${out.slice(0, i)}${wrapped}${out.slice(expEnd)}`;
            i += 2;
            continue;
          }
        }
      }
      i++;
    }
  
    return out;
  }
  
  function compileMathFn(expr: string): ((x: number) => number) | null {
    try {
      let cleaned = expr
        .replace(/\$/g, '')
        .replace(/\{\s*,\s*\}/g, ',')
        .replace(/(\d),(\d)/g, '$1.$2')
        .replace(/\\left|\\right/g, '')
        .replace(/\\cdot|\\times|[·×⋅]/g, '*')
        .replace(/²/g, '^2')
        .replace(/³/g, '^3')
        .trim();
  
      cleaned = cleaned.replace(
        /^(?:[a-zA-ZåäöÅÄÖ]\w*\s*\(\s*[a-zA-Z]\s*\)|y)\s*=\s*/i,
        ''
      );
  
      let prev = '';
      while (prev !== cleaned) {
        prev = cleaned;
        cleaned = cleaned.replace(
          /\\(?:d|t)?frac\{([^{}]+)\}\{([^{}]+)\}/g,
          '(($1)/($2))'
        );
      }
  
      cleaned = cleaned
        .replace(
          /\\(arcsin|arccos|arctan|sin|cos|tan|sqrt|abs|ln|lg|log|exp)\b/gi,
          '$1'
        )
        .replace(/\\pi\b/gi, 'pi')
        .replace(/\{/g, '(')
        .replace(/\}/g, ')')
        .replace(/√\(/g, 'sqrt(')
        .replace(/√(\d+(?:\.\d+)?|[a-zA-Z])/g, 'sqrt($1)')
        .replace(/\|([^|]+)\|/g, 'abs($1)');
  
      let js = cleaned
        .replace(/\b(?:arcsin|asin)\b/gi, 'Math.asin')
        .replace(/\b(?:arccos|acos)\b/gi, 'Math.acos')
        .replace(/\b(?:arctan|atan)\b/gi, 'Math.atan')
        .replace(/\bsin\b/gi, 'Math.sin')
        .replace(/\bcos\b/gi, 'Math.cos')
        .replace(/\btan\b/gi, 'Math.tan')
        .replace(/\bsqrt\b/gi, 'Math.sqrt')
        .replace(/\babs\b/gi, 'Math.abs')
        .replace(/\bln\b/gi, 'Math.log')
        .replace(/\b(?:lg|log10|log)\b/gi, 'Math.log10')
        .replace(/\bexp\b/gi, 'Math.exp')
        .replace(/\bpi\b|π/gi, 'Math.PI')
        .replace(/\be\b/gi, 'Math.E')
        .replace(/\s+/g, '');
  
        js = js
        .replace(/Math\.log10/g, '__LOG10__')
        .replace(/(\d)([xt(]|Math\.|__LOG10__)/g, '$1*$2')
        .replace(/(\))([0-9xt(]|Math\.|__LOG10__)/g, '$1*$2')
        .replace(/(?<![a-zA-Z])([xt]|Math\.PI|Math\.E)([xt(]|Math\.|__LOG10__)/g, '$1*$2')
        .replace(/(?<![a-zA-Z])([xt]|Math\.PI|Math\.E)(\d)/g, '$1*$2')
        .replace(/__LOG10__/g, 'Math.log10');
  
        js = wrapUnaryMinusBeforePow(js.replace(/\^/g, '**'));
  
        // Tillåt bara siffror, operatorer, parenteser, x, t och de kända Math-namnen
        const sanitizedCheck = js.replace(
          /\bMath\.(?:asin|acos|atan|sin|cos|tan|sqrt|abs|log10|log|exp|PI|E)\b/g,
          '1'
        );
        if (!js || !/^[0-9+\-*/().xt]+$/.test(sanitizedCheck)) {
          return null;
        }
    
        // eslint-disable-next-line no-new-func
        const rawFn = Function('x', 't', `"use strict"; return (${js});`) as (
          x: number,
          t: number
        ) => number;
      const fn = (x: number): number => rawFn(x, x);
      void fn(1);
      return fn;
    } catch {
      return null;
    }
  }
  
  interface ParsedSplitSideLabel {
    edgeName: string;
    part1: string;
    part2: string;
    unit: string;
    num1: number | null;
    num2: number | null;
    splitPointName?: string;
  }
  
  function parseSplitSideLabel(raw?: string): ParsedSplitSideLabel | null {
    if (!raw) return null;
    const cleaned = raw
      .replace(/\$/g, '')
      .replace(/\\text\{([^}]*)\}/g, '$1')
      .trim();
  
    const parseNum = (s: string): number | null => {
      const numOnly = s.replace(/\s*(?:cm|mm|dm|m|km|l\.e\.?|ae)\s*$/i, '').trim();
      const n = Number(numOnly.replace(',', '.'));
      return Number.isFinite(n) && n > 0 ? n : null;
    };
  
    // Format 1: "AD=4, DB=6" eller "AD = 4 cm, DB = 6 cm"
    const eqPairMatch = cleaned.match(
      /^([A-Za-z]{2})\s*=\s*([^,;]+?)\s*(?:,|;|och)\s*([A-Za-z]{2})\s*=\s*([^,;]+)$/i
    );
    if (eqPairMatch) {
      const seg1 = eqPairMatch[1].toUpperCase();
      let val1 = eqPairMatch[2].trim();
      const seg2 = eqPairMatch[3].toUpperCase();
      let val2 = eqPairMatch[4].trim();
  
      let unit = '';
      const u1 = val1.match(/^(.+?)\s+(cm|mm|dm|m|km|l\.e\.?)$/i);
      if (u1) {
        val1 = u1[1].trim();
        unit = u1[2].trim();
      }
      const u2 = val2.match(/^(.+?)\s+(cm|mm|dm|m|km|l\.e\.?)$/i);
      if (u2) {
        val2 = u2[1].trim();
        if (!unit) unit = u2[2].trim();
      }
  
      const c1 = seg1.split('');
      const c2 = seg2.split('');
      const shared = c1.find((ch) => c2.includes(ch));
      const end1 = c1.find((ch) => ch !== shared);
      const end2 = c2.find((ch) => ch !== shared);
  
      if (shared && end1 && end2 && end1 !== end2) {
        const sortedEnds = [end1, end2].sort();
        const firstIsSeg1 = end1 === sortedEnds[0];
        const part1 = firstIsSeg1 ? val1 : val2;
        const part2 = firstIsSeg1 ? val2 : val1;
  
        return {
          edgeName: sortedEnds.join(''),
          part1,
          part2,
          unit,
          num1: parseNum(part1),
          num2: parseNum(part2),
          splitPointName: shared,
        };
      }
    }
  
    // Format 2: "4 + 6 cm" eller "AB: 4 + 6"
    const m = cleaned.match(
      /^(?:([A-Za-z]{2})\s*[:(]?\s*)?([^+()]+?)\s*\+\s*([^+()]+?)(?:\s+(cm|mm|dm|m|km|l\.e\.?|ae))?\s*\)?$/i
    );
    if (!m) return null;
  
    const edgeName = (m[1] ?? '').toUpperCase();
    let part1 = m[2].trim();
    let part2 = m[3].trim();
    let unit = (m[4] ?? '').trim();
  
    const u1 = part1.match(/^(.+?)\s+(cm|mm|dm|m|km|l\.e\.?)$/i);
    if (u1) {
      part1 = u1[1].trim();
      if (!unit) unit = u1[2].trim();
    }
    const u2 = part2.match(/^(.+?)\s+(cm|mm|dm|m|km|l\.e\.?)$/i);
    if (u2) {
      part2 = u2[1].trim();
      if (!unit) unit = u2[2].trim();
    }
    const num1 = parseNum(part1);
    const num2 = parseNum(part2);

    // Ignorera algebraiska uttryck som "x + 3" om ingen explicit sida ("AB:") angetts
    if (!edgeName && (num1 === null || num2 === null)) {
      return null;
    }

    return {
      edgeName,
      part1,
      part2,
      unit,
      num1,
      num2,
    };
  }
  
  function cleanAngleValueLabel(raw: string): string {
    return raw
      .replace(/\$/g, '')
      .replace(/\^\{\s*\\circ\s*\}|\^\s*\\circ|\\circ\b/g, '°')
      .replace(/\{\s*,\s*\}/g, ',')
      .trim();
  }
  
  function upgradeTriangleToCircleIfNeeded(
    spec: Record<string, unknown>,
    fullPrompt?: string
  ): Record<string, unknown> {
    if (spec.type !== 'triangle' || !fullPrompt) {
      return spec;
    }
  
    const promptWithoutCode = fullPrompt
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ');
  
    const isCircleProblem =
      /cirkelns\s+(?:medelpunkt|rand)|omskriven\s+cirkel|randvinkel|medelpunktsvinkel|korda/i.test(
        promptWithoutCode
      );
  
    if (!isCircleProblem) {
      return spec;
    }
  
    const centerMatch = promptWithoutCode.match(
      /\b([A-Z])\s*\$?\s*(?:är\s+)?cirkelns\s+medelpunkt|medelpunkt(?:en)?\s+\$?([A-Z])\b/i
    );
    const centerLabel = (centerMatch?.[1] || centerMatch?.[2] || 'O').toUpperCase();
  
    const vList = Array.isArray(spec.vertices)
      ? spec.vertices.map((v) => String(v).trim().toUpperCase()).filter(Boolean)
      : ['A', 'B', 'C'];
    const vA = vList[0] || 'A';
    const vB = vList[1] || 'B';
    const vC = vList[2] || 'C';
    const circumPoints = [vA, vB, vC];
  
    const anglesOut: Array<{
      vertex: string;
      from: string;
      to: string;
      label: string;
    }> = [];
  
    const angleAssignRe =
      /(?:\\angle|∠)\s*([A-Z])([A-Z])([A-Z])\s*=\s*([0-9]+(?:[.,][0-9]+)?\s*(?:\^\{\s*\\circ\s*\}|\^\s*\\circ|°)|[a-zA-Z])/g;
    let m: RegExpExecArray | null;
    while ((m = angleAssignRe.exec(promptWithoutCode)) !== null) {
      const from = m[1].toUpperCase();
      const vertex = m[2].toUpperCase();
      const to = m[3].toUpperCase();
      const label = cleanAngleValueLabel(m[4]);
      if (from && vertex && to && label) {
        anglesOut.push({ vertex, from, to, label });
      }
    }
  
    const rawSpecAngles = Array.isArray(spec.angles)
      ? (spec.angles as Array<Record<string, unknown>>)
      : [];
  
    for (const item of rawSpecAngles) {
      const vertex = String(item.vertex ?? '').trim().toUpperCase();
      const label = cleanAngleValueLabel(String(item.label ?? ''));
      if (!vertex || !label) continue;
  
      let from = String(item.from ?? '').trim().toUpperCase();
      let to = String(item.to ?? '').trim().toUpperCase();
  
      if (!from || !to) {
        if (vertex === centerLabel) {
          from = circumPoints[0];
          to = circumPoints[1];
        } else {
          const others = circumPoints.filter((p) => p !== vertex);
          if (others.length >= 2) {
            from = others[0];
            to = others[1];
          }
        }
      }
  
      if (from && to) {
        const alreadyExists = anglesOut.some(
          (a) =>
            a.vertex === vertex &&
            ((a.from === from && a.to === to) || (a.from === to && a.to === from))
        );
        if (!alreadyExists) {
          anglesOut.push({ vertex, from, to, label });
        }
      }
    }
  
    const segSet = new Set<string>();
    const segmentsOut: Array<[string, string]> = [];
    const addSeg = (p1: string, p2: string) => {
      if (!p1 || !p2 || p1 === p2) return;
      const key = [p1, p2].sort().join('-');
      if (!segSet.has(key)) {
        segSet.add(key);
        segmentsOut.push([p1, p2]);
      }
    };
  
    for (const ang of anglesOut) {
      addSeg(ang.vertex, ang.from);
      addSeg(ang.vertex, ang.to);
    }
  
    const usesCenter =
      anglesOut.some(
        (a) =>
          a.vertex === centerLabel ||
          a.from === centerLabel ||
          a.to === centerLabel
      ) ||
      new RegExp(
        `\\b${centerLabel}[${circumPoints.join('')}]|\\b[${circumPoints.join('')}]{1}${centerLabel}\\b`
      ).test(promptWithoutCode);
  
    if (usesCenter) {
      for (const pt of circumPoints) {
        addSeg(centerLabel, pt);
      }
    }
  
    if (segmentsOut.length === 0) {
      addSeg(vA, vB);
      addSeg(vB, vC);
      addSeg(vA, vC);
    }
  
    return {
      type: 'circle',
      centerLabel,
      points: [
        { label: vA, angleDeg: 205 },
        { label: vB, angleDeg: 325 },
        { label: vC, angleDeg: 85 },
      ],
      segments: segmentsOut,
      angles: anglesOut,
    };
  }
  
  function FigureBlock({
    rawJson,
    fullPrompt,
  }: {
    rawJson: string;
    fullPrompt?: string;
  }) {
    const clipId = useId();
    const parsedSpec = useMemo(() => {
      try {
        const cleanedJson = rawJson.replace(/,\s*([}\]])/g, '$1');
        return JSON.parse(cleanedJson) as Record<string, unknown>;
      } catch {
        return null;
      }
    }, [rawJson]);
  
    const spec = useMemo(() => {
      if (!parsedSpec || typeof parsedSpec !== 'object') return null;
      return upgradeTriangleToCircleIfNeeded(parsedSpec, fullPrompt);
    }, [parsedSpec, fullPrompt]);
  
    if (!spec || typeof spec !== 'object') {
      return (
        <pre className="my-3 overflow-x-auto rounded-xl bg-slate-100 p-3 text-xs text-slate-700">
          {rawJson}
        </pre>
      );
    }
  
    if (spec.type === 'unit-circle') {
      const angleDeg = Number(spec.angleDeg ?? 135);
      const angleLabel = String(spec.angleLabel ?? 'v');
      const pointLabel = String(spec.pointLabel ?? 'P');
      const showGrid = spec.grid !== false;
      const rad = (angleDeg * Math.PI) / 180;
      const cx = 140;
      const cy = 140;
      const r = 95;
      const px = cx + r * Math.cos(rad);
      const py = cy - r * Math.sin(rad);

      // Rutnät med steg 0.5 från -1 till 1
      const gridOffsets = [-1, -0.5, 0.5, 1];

      return (
        <div className="my-3 flex justify-center">
          <svg
            viewBox="0 0 280 280"
            className="h-60 w-60 rounded-xl border border-slate-200 bg-white p-2"
          >
            {/* Rutnät */}
            {showGrid && (
              <g>
                {gridOffsets.map((step) => {
                  const gx = cx + step * r;
                  const gy = cy - step * r;
                  const isEdge = Math.abs(step) === 1;
                  return (
                    <g key={`ucg-${step}`}>
                      <line
                        x1={gx}
                        y1={28}
                        x2={gx}
                        y2={252}
                        stroke={isEdge ? '#cbd5e1' : '#e2e8f0'}
                        strokeWidth={1}
                        strokeDasharray={isEdge ? undefined : '3 3'}
                      />
                      <line
                        x1={28}
                        y1={gy}
                        x2={252}
                        y2={gy}
                        stroke={isEdge ? '#cbd5e1' : '#e2e8f0'}
                        strokeWidth={1}
                        strokeDasharray={isEdge ? undefined : '3 3'}
                      />
                    </g>
                  );
                })}
              </g>
            )}

            {/* Koordinataxlar */}
            <line
              x1={20}
              y1={cy}
              x2={256}
              y2={cy}
              stroke="#475569"
              strokeWidth={1.5}
            />
            <polygon
              points={`262,${cy} 254,${cy - 3.5} 254,${cy + 3.5}`}
              fill="#475569"
            />
            <line
              x1={cx}
              y1={260}
              x2={cx}
              y2={24}
              stroke="#475569"
              strokeWidth={1.5}
            />
            <polygon
              points={`${cx},18 ${cx - 3.5},26 ${cx + 3.5},26`}
              fill="#475569"
            />

            {/* Graderingar -1 och 1 på axlarna */}
            <g
              fontSize="10.5"
              fontWeight="bold"
              fill="#475569"
              stroke="#ffffff"
              strokeWidth={3}
              strokeLinejoin="round"
              style={{ paintOrder: 'stroke' }}
            >
              <line x1={cx + r} y1={cy - 3} x2={cx + r} y2={cy + 3} stroke="#475569" strokeWidth={1.4} />
              <text x={cx + r + 8} y={cy + 14} textAnchor="middle">
                1
              </text>

              <line x1={cx - r} y1={cy - 3} x2={cx - r} y2={cy + 3} stroke="#475569" strokeWidth={1.4} />
              <text x={cx - r - 10} y={cy + 14} textAnchor="middle">
                −1
              </text>

              <line x1={cx - 3} y1={cy - r} x2={cx + 3} y2={cy - r} stroke="#475569" strokeWidth={1.4} />
              <text x={cx - 10} y={cy - r - 5} textAnchor="end">
                1
              </text>

              <line x1={cx - 3} y1={cy + r} x2={cx + 3} y2={cy + r} stroke="#475569" strokeWidth={1.4} />
              <text x={cx - 10} y={cy + r + 12} textAnchor="end">
                −1
              </text>
            </g>

            {/* Enhetscirkel & radie */}
            <circle cx={cx} cy={cy} r={r} fill="none" stroke="#1e293b" strokeWidth={2} />
            <line x1={cx} y1={cy} x2={px} y2={py} stroke="#4f46e5" strokeWidth={2.5} />
            <circle cx={px} cy={py} r={4.5} fill="#4f46e5" />

            <text
              x={px + (px >= cx ? 8 : -18)}
              y={py + (py <= cy ? -8 : 16)}
              fontSize="13"
              fontWeight="bold"
              fill="#1e1b4b"
              stroke="#ffffff"
              strokeWidth={3}
              strokeLinejoin="round"
              style={{ paintOrder: 'stroke' }}
            >
              {pointLabel}
            </text>
            <text
              x={cx + 22}
              y={cy - 10}
              fontSize="12"
              fontWeight="bold"
              fill="#4f46e5"
              stroke="#ffffff"
              strokeWidth={3}
              strokeLinejoin="round"
              style={{ paintOrder: 'stroke' }}
            >
              {angleLabel}
            </text>
            <text x={252} y={cy - 8} fontSize="12" fontWeight="bold" fill="#334155">
              x
            </text>
            <text x={cx + 8} y={24} fontSize="12" fontWeight="bold" fill="#334155">
              y
            </text>
          </svg>
        </div>
      );
    }
    if (spec.type === 'circle-chord') {
      const W = 320;
      const H = 260;
      const cx = 160;
      const cy = 128;
      const R = 88;

      const angleDeg = Math.max(15, Math.min(165, Number(spec.angleDeg ?? 70)));
      const halfRad = ((angleDeg / 2) * Math.PI) / 180;
      const centerLabel = String(spec.centerLabel ?? 'O');
      const radiusLabel = String(spec.radiusLabel ?? '');
      const chordLabel = String(spec.chordLabel ?? '');
      const angleLabel = String(spec.angleLabel ?? `${angleDeg}°`);
      const showRightAngle = Math.abs(angleDeg - 90) < 1;

      const pA = {
        x: cx - R * Math.sin(halfRad),
        y: cy + R * Math.cos(halfRad),
      };
      const pB = {
        x: cx + R * Math.sin(halfRad),
        y: cy + R * Math.cos(halfRad),
      };

      const arcR = 26;
      const arcStart = {
        x: cx - arcR * Math.sin(halfRad),
        y: cy + arcR * Math.cos(halfRad),
      };
      const arcEnd = {
        x: cx + arcR * Math.sin(halfRad),
        y: cy + arcR * Math.cos(halfRad),
      };

      // Valfria extra punkter på cirkelns rand (t.ex. C på större bågen, D på mindre bågen)
      const pC = spec.showC
        ? { x: cx, y: cy - R }
        : null;
      const pD = spec.showD
        ? { x: cx, y: cy + R }
        : null;

      return (
        <div className="my-3 flex justify-center">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-60 w-full max-w-sm rounded-xl border border-slate-200 bg-white p-2"
          >
            {/* Cirkeln */}
            <circle
              cx={cx}
              cy={cy}
              r={R}
              fill="#f8fafc"
              stroke="#1e1b4b"
              strokeWidth={2.2}
            />

            {/* Valfria streckade randvinkellinjer till C */}
            {pC && (
              <g stroke="#64748b" strokeWidth={1.3} strokeDasharray="4 3">
                <line x1={pC.x} y1={pC.y} x2={pA.x} y2={pA.y} />
                <line x1={pC.x} y1={pC.y} x2={pB.x} y2={pB.y} />
              </g>
            )}

            {/* Valfria streckade randvinkellinjer till D */}
            {pD && (
              <g stroke="#64748b" strokeWidth={1.3} strokeDasharray="4 3">
                <line x1={pD.x} y1={pD.y} x2={pA.x} y2={pA.y} />
                <line x1={pD.x} y1={pD.y} x2={pB.x} y2={pB.y} />
              </g>
            )}

            {/* Radier OA och OB */}
            <line x1={cx} y1={cy} x2={pA.x} y2={pA.y} stroke="#1e1b4b" strokeWidth={1.9} />
            <line x1={cx} y1={cy} x2={pB.x} y2={pB.y} stroke="#1e1b4b" strokeWidth={1.9} />

            {/* Kordan AB */}
            <line x1={pA.x} y1={pA.y} x2={pB.x} y2={pB.y} stroke="#dc2626" strokeWidth={2.4} />

            {/* Vinkelmarkering vid O */}
            {showRightAngle ? (
              <path
                d={`M ${(cx - 12 * Math.sin(halfRad)).toFixed(1)} ${(cy + 12 * Math.cos(halfRad)).toFixed(1)} L ${cx.toFixed(1)} ${(cy + 12 * Math.sqrt(2)).toFixed(1)} L ${(cx + 12 * Math.sin(halfRad)).toFixed(1)} ${(cy + 12 * Math.cos(halfRad)).toFixed(1)}`}
                fill="none"
                stroke="#4f46e5"
                strokeWidth={1.6}
              />
            ) : (
              <path
                d={`M ${arcStart.x.toFixed(1)} ${arcStart.y.toFixed(1)} A ${arcR} ${arcR} 0 0 0 ${arcEnd.x.toFixed(1)} ${arcEnd.y.toFixed(1)}`}
                fill="none"
                stroke="#4f46e5"
                strokeWidth={1.6}
              />
            )}
            <text
              x={cx}
              y={cy + (showRightAngle ? 33 : arcR + 15)}
              textAnchor="middle"
              fontSize="12"
              fontWeight="bold"
              fill="#4f46e5"
              stroke="#f8fafc"
              strokeWidth={3.5}
              strokeLinejoin="round"
              style={{ paintOrder: 'stroke' }}
            >
              {angleLabel}
            </text>

            {/* Radieetiketter */}
            {radiusLabel && (
              <>
                <text
                  x={(cx + pA.x) / 2 - 10}
                  y={(cy + pA.y) / 2 - 2}
                  textAnchor="end"
                  fontSize="11.5"
                  fontWeight="bold"
                  fill="#0f172a"
                  stroke="#f8fafc"
                  strokeWidth={3.5}
                  strokeLinejoin="round"
                  style={{ paintOrder: 'stroke' }}
                >
                  {radiusLabel}
                </text>
                <text
                  x={(cx + pB.x) / 2 + 10}
                  y={(cy + pB.y) / 2 - 2}
                  textAnchor="start"
                  fontSize="11.5"
                  fontWeight="bold"
                  fill="#0f172a"
                  stroke="#f8fafc"
                  strokeWidth={3.5}
                  strokeLinejoin="round"
                  style={{ paintOrder: 'stroke' }}
                >
                  {radiusLabel}
                </text>
              </>
            )}

            {/* Kordaetikett */}
            {chordLabel && (
              <text
                x={cx}
                y={pA.y + 18}
                textAnchor="middle"
                fontSize="12"
                fontWeight="bold"
                fill="#dc2626"
                stroke="#ffffff"
                strokeWidth={3.5}
                strokeLinejoin="round"
                style={{ paintOrder: 'stroke' }}
              >
                {chordLabel}
              </text>
            )}

            {/* Punkter & bokstäver */}
            <circle cx={cx} cy={cy} r={3.5} fill="#1e1b4b" />
            <text x={cx} y={cy - 10} textAnchor="middle" fontSize="13" fontWeight="bold" fill="#1e1b4b">
              {centerLabel}
            </text>

            <circle cx={pA.x} cy={pA.y} r={3.5} fill="#1e1b4b" />
            <text x={pA.x - 14} y={pA.y + 12} textAnchor="middle" fontSize="13" fontWeight="bold" fill="#1e1b4b">
              A
            </text>

            <circle cx={pB.x} cy={pB.y} r={3.5} fill="#1e1b4b" />
            <text x={pB.x + 14} y={pB.y + 12} textAnchor="middle" fontSize="13" fontWeight="bold" fill="#1e1b4b">
              B
            </text>

            {pC && (
              <>
                <circle cx={pC.x} cy={pC.y} r={3.5} fill="#1e1b4b" />
                <text x={pC.x} y={pC.y - 10} textAnchor="middle" fontSize="13" fontWeight="bold" fill="#1e1b4b">
                  C
                </text>
              </>
            )}

            {pD && (
              <>
                <circle cx={pD.x} cy={pD.y} r={3.5} fill="#1e1b4b" />
                <text x={pD.x} y={pD.y + 17} textAnchor="middle" fontSize="13" fontWeight="bold" fill="#1e1b4b">
                  D
                </text>
              </>
            )}
          </svg>
        </div>
      );
    }
  
    if (
      spec.type === 'circle' ||
      spec.type === 'circle-geometry' ||
      spec.type === 'inscribed-triangle'
    ) {
      const W = 320;
      const H = 260;
      const cx = 160;
      const cy = 132;
      const R = 86;
  
      const showCenter = spec.showCenter !== false;
      const centerLabel =
        typeof spec.centerLabel === 'string' && spec.centerLabel.trim()
          ? spec.centerLabel.trim()
          : 'O';
  
      type CirclePt = { x: number; y: number; rad?: number; onCircle: boolean };
      const pointMap: Record<string, CirclePt> = {
        [centerLabel]: { x: cx, y: cy, onCircle: false },
        O: { x: cx, y: cy, onCircle: false },
      };
  
      const defaultAngles = [205, 325, 85, 150, 35, 270];
      const rawPoints = Array.isArray(spec.points) ? spec.points : [];
      const circumferencePoints: Array<{
        label: string;
        x: number;
        y: number;
        rad: number;
      }> = [];
  
      rawPoints.forEach((entry, idx) => {
        let label = '';
        let angleDeg = defaultAngles[idx % defaultAngles.length];
  
        if (typeof entry === 'string') {
          label = entry.trim();
        } else if (entry && typeof entry === 'object') {
          const obj = entry as Record<string, unknown>;
          label = String(obj.label ?? obj.name ?? '').trim();
          const candAngle = obj.angleDeg ?? obj.deg ?? obj.angle;
          if (candAngle !== undefined && Number.isFinite(Number(candAngle))) {
            angleDeg = Number(candAngle);
          }
        }
  
        if (!label) return;
        const rad = (angleDeg * Math.PI) / 180;
        const px = cx + R * Math.cos(rad);
        const py = cy - R * Math.sin(rad);
        pointMap[label] = { x: px, y: py, rad, onCircle: true };
        circumferencePoints.push({ label, x: px, y: py, rad });
      });
  
      const rawSegments = Array.isArray(spec.segments)
        ? spec.segments
        : Array.isArray(spec.lines)
          ? spec.lines
          : Array.isArray(spec.chords)
            ? spec.chords
            : [];
  
      const parsedSegments: Array<{
        from: string;
        to: string;
        dashed: boolean;
        label?: string;
      }> = [];
  
      for (const seg of rawSegments) {
        if (typeof seg === 'string' && seg.trim().length === 2) {
          const s = seg.trim();
          parsedSegments.push({ from: s[0], to: s[1], dashed: false });
        } else if (Array.isArray(seg) && seg.length >= 2) {
          parsedSegments.push({
            from: String(seg[0]).trim(),
            to: String(seg[1]).trim(),
            dashed: false,
          });
        } else if (seg && typeof seg === 'object') {
          const obj = seg as Record<string, unknown>;
          const from = String(obj.from ?? obj.p1 ?? '').trim();
          const to = String(obj.to ?? obj.p2 ?? '').trim();
          if (from && to) {
            parsedSegments.push({
              from,
              to,
              dashed: Boolean(obj.dashed),
              label:
                typeof obj.label === 'string' && obj.label.trim()
                  ? obj.label.trim()
                  : undefined,
            });
          }
        }
      }
  
      const rawTangents = Array.isArray(spec.tangents) ? spec.tangents : [];
      const rawAngles = Array.isArray(spec.angles) ? spec.angles : [];
  
      const centerNeighbors = parsedSegments
        .filter((s) => s.from === centerLabel || s.to === centerLabel)
        .map((s) => (s.from === centerLabel ? s.to : s.from))
        .map((name) => pointMap[name])
        .filter((p): p is CirclePt => Boolean(p));
  
      let centerLabelX = cx - 13;
      let centerLabelY = cy + 4;
      if (centerNeighbors.length > 0) {
        let sumX = 0;
        let sumY = 0;
        for (const nb of centerNeighbors) {
          const dx = nb.x - cx;
          const dy = nb.y - cy;
          const len = Math.hypot(dx, dy) || 1;
          sumX += dx / len;
          sumY += dy / len;
        }
        const norm = Math.hypot(sumX, sumY);
        if (norm > 0.15) {
          centerLabelX = cx - (sumX / norm) * 14;
          centerLabelY = cy - (sumY / norm) * 14 + 4;
        }
      }
  
      return (
        <div className="my-3 flex justify-center">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-60 w-full max-w-sm rounded-xl border border-slate-200 bg-white p-2"
          >
            <circle
              cx={cx}
              cy={cy}
              r={R}
              fill="#f8fafc"
              stroke="#312e81"
              strokeWidth={2}
            />
  
            {rawTangents.map((tItem, idx) => {
              if (!tItem || typeof tItem !== 'object') return null;
              const obj = tItem as Record<string, unknown>;
              const atKey = String(obj.at ?? obj.point ?? '').trim();
              const pt = pointMap[atKey];
              if (!pt || pt.rad === undefined) return null;
              const tx = -Math.sin(pt.rad);
              const ty = -Math.cos(pt.rad);
              const halfLen = Number(obj.length ?? 72);
              return (
                <g key={`tan-${idx}`}>
                  <line
                    x1={pt.x - tx * halfLen}
                    y1={pt.y - ty * halfLen}
                    x2={pt.x + tx * halfLen}
                    y2={pt.y + ty * halfLen}
                    stroke="#475569"
                    strokeWidth={1.75}
                  />
                  {typeof obj.label === 'string' && obj.label.trim() && (
                    <text
                      x={pt.x + tx * (halfLen - 8)}
                      y={pt.y + ty * (halfLen - 8) - 6}
                      fontSize="11.5"
                      fontWeight="bold"
                      fill="#334155"
                    >
                      {obj.label.trim()}
                    </text>
                  )}
                </g>
              );
            })}
  
            {parsedSegments.map((seg, idx) => {
              const p1 = pointMap[seg.from];
              const p2 = pointMap[seg.to];
              if (!p1 || !p2) return null;
              const isRadius =
                seg.from === centerLabel ||
                seg.to === centerLabel ||
                seg.from === 'O' ||
                seg.to === 'O';
              return (
                <g key={`seg-${idx}`}>
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={isRadius ? '#4f46e5' : '#1e293b'}
                    strokeWidth={isRadius ? 1.75 : 2}
                    strokeDasharray={seg.dashed ? '4 3' : undefined}
                  />
                  {seg.label && (
                    <text
                      x={(p1.x + p2.x) / 2 + 6}
                      y={(p1.y + p2.y) / 2 - 5}
                      fontSize="11.5"
                      fontWeight="bold"
                      fill="#1e293b"
                    >
                      {seg.label}
                    </text>
                  )}
                </g>
              );
            })}
  
            {rawAngles.map((angItem, idx) => {
              if (!angItem || typeof angItem !== 'object') return null;
              const obj = angItem as Record<string, unknown>;
              const vKey = String(obj.vertex ?? '').trim();
              const label = String(obj.label ?? '').trim();
              const vPt = pointMap[vKey];
              if (!vPt) return null;
  
              let fromKey = String(obj.from ?? '').trim();
              let toKey = String(obj.to ?? '').trim();
  
              if (!fromKey || !toKey) {
                const connected = parsedSegments
                  .filter((s) => s.from === vKey || s.to === vKey)
                  .map((s) => (s.from === vKey ? s.to : s.from));
                if (connected.length >= 2) {
                  fromKey = fromKey || connected[0];
                  toKey = toKey || connected[1];
                }
              }
  
              const pFrom = pointMap[fromKey];
              const pTo = pointMap[toKey];
              if (!pFrom || !pTo) return null;
  
              const dx1 = pFrom.x - vPt.x;
              const dy1 = pFrom.y - vPt.y;
              const len1 = Math.hypot(dx1, dy1) || 1;
              const u1 = { x: dx1 / len1, y: dy1 / len1 };
  
              const dx2 = pTo.x - vPt.x;
              const dy2 = pTo.y - vPt.y;
              const len2 = Math.hypot(dx2, dy2) || 1;
              const u2 = { x: dx2 / len2, y: dy2 / len2 };
  
              const a1 = Math.atan2(u1.y, u1.x);
              const a2 = Math.atan2(u2.y, u2.x);
              let diff = a2 - a1;
              while (diff <= -Math.PI) diff += 2 * Math.PI;
              while (diff > Math.PI) diff -= 2 * Math.PI;
  
              const arcR = 22;
              const sx = vPt.x + arcR * u1.x;
              const sy = vPt.y + arcR * u1.y;
              const ex = vPt.x + arcR * u2.x;
              const ey = vPt.y + arcR * u2.y;
              const sweepFlag = diff >= 0 ? 1 : 0;
  
              const bx = u1.x + u2.x;
              const by = u1.y + u2.y;
              const bLen = Math.hypot(bx, by) || 1;
              const bis = { x: bx / bLen, y: by / bLen };
              const lx = vPt.x + bis.x * (arcR + 15);
              const ly = vPt.y + bis.y * (arcR + 15) + 4;
  
              return (
                <g key={`ang-${idx}`}>
                  <path
                    d={`M ${sx.toFixed(1)} ${sy.toFixed(1)} A ${arcR} ${arcR} 0 0 ${sweepFlag} ${ex.toFixed(1)} ${ey.toFixed(1)}`}
                    fill="none"
                    stroke="#4f46e5"
                    strokeWidth={1.6}
                  />
                  {label && (
                    <text
                      x={lx}
                      y={ly}
                      textAnchor="middle"
                      fontSize="11.5"
                      fontWeight="bold"
                      fill="#4f46e5"
                      stroke="#f8fafc"
                      strokeWidth={3.5}
                      strokeLinejoin="round"
                      style={{ paintOrder: 'stroke' }}
                    >
                      {label}
                    </text>
                  )}
                </g>
              );
            })}
  
            {showCenter && (
              <g>
                <circle cx={cx} cy={cy} r={3.5} fill="#1e1b4b" />
                <text
                  x={centerLabelX}
                  y={centerLabelY}
                  textAnchor="middle"
                  fontSize="12.5"
                  fontWeight="bold"
                  fill="#1e1b4b"
                  stroke="#f8fafc"
                  strokeWidth={3.5}
                  strokeLinejoin="round"
                  style={{ paintOrder: 'stroke' }}
                >
                  {centerLabel}
                </text>
              </g>
            )}
  
            {circumferencePoints.map((pt) => {
              const lx = pt.x + Math.cos(pt.rad) * 16;
              const ly = pt.y - Math.sin(pt.rad) * 16 + 4;
              return (
                <g key={`pt-${pt.label}`}>
                  <circle cx={pt.x} cy={pt.y} r={3.5} fill="#312e81" />
                  <text
                    x={lx}
                    y={ly}
                    textAnchor="middle"
                    fontSize="12.5"
                    fontWeight="bold"
                    fill="#1e1b4b"
                  >
                    {pt.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      );
    }
    if (spec.type === 'histogram') {
      const bins = Array.isArray(spec.bins)
        ? (spec.bins as Array<{ label?: string; from?: number; to?: number; value: number }>)
        : [];
      const xLabel = String(spec.xLabel ?? '');
      const yLabel = String(spec.yLabel ?? 'Frekvens');
      const showValues = Boolean(spec.showValues);
      const showGrid = spec.grid !== false;

      if (bins.length === 0) return null;

      const maxVal = Math.max(
        1,
        Number(spec.yMax) > 0
          ? Number(spec.yMax)
          : Math.max(...bins.map((b) => Number(b.value) || 0))
      );

      // Beräkna ett snyggt steg på y-axeln
      const niceStep = (max: number) => {
        const rough = max / 5;
        const mag = Math.pow(10, Math.floor(Math.log10(rough)));
        const norm = rough / mag;
        if (norm <= 1.2) return 1 * mag;
        if (norm <= 2.5) return 2 * mag;
        if (norm <= 6) return 5 * mag;
        return 10 * mag;
      };

      const yStep = Number(spec.yStep) > 0 ? Number(spec.yStep) : niceStep(maxVal);
      const yTop = Math.ceil(maxVal / yStep) * yStep;

      const yTicks: number[] = [];
      for (let v = 0; v <= yTop + 1e-9; v += yStep) {
        yTicks.push(Number(v.toFixed(4)));
      }

      const W = 400;
      const H = 260;
      const padLeft = 52;
      const padRight = 24;
      const padTop = 26;
      const padBottom = 52;
      const plotW = W - padLeft - padRight;
      const plotH = H - padTop - padBottom;
      const barW = plotW / bins.length;

      const toY = (val: number) => padTop + plotH - (val / yTop) * plotH;

      return (
        <div className="my-3 flex justify-center">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-64 w-full max-w-md rounded-xl border border-slate-200 bg-white p-2"
          >
            {/* Horisontellt rutnät och y-axelgradering */}
            {yTicks.map((t) => {
              const sy = toY(t);
              return (
                <g key={`yt-${t}`}>
                  {showGrid && t > 0 && (
                    <line
                      x1={padLeft}
                      y1={sy}
                      x2={W - padRight}
                      y2={sy}
                      stroke="#e2e8f0"
                      strokeWidth={1}
                      strokeDasharray="3 3"
                    />
                  )}
                  <line
                    x1={padLeft - 4}
                    y1={sy}
                    x2={padLeft}
                    y2={sy}
                    stroke="#475569"
                    strokeWidth={1.3}
                  />
                  <text
                    x={padLeft - 8}
                    y={sy + 3.5}
                    textAnchor="end"
                    fontSize="10.5"
                    fill="#475569"
                  >
                    {String(t).replace('.', ',')}
                  </text>
                </g>
              );
            })}

            {/* Staplar (utan mellanrum, som i ett äkta histogram) */}
            {bins.map((bin, idx) => {
              const val = Math.max(0, Number(bin.value) || 0);
              const bx = padLeft + idx * barW;
              const by = toY(val);
              const bh = padTop + plotH - by;
              const labelText =
                bin.label ??
                (bin.from !== undefined && bin.to !== undefined
                  ? `${bin.from}–${bin.to}`
                  : '');

              return (
                <g key={`bin-${idx}`}>
                  <rect
                    x={bx}
                    y={by}
                    width={barW}
                    height={bh}
                    fill="#c7d2fe"
                    stroke="#4338ca"
                    strokeWidth={1.6}
                  />
                  {showValues && val > 0 && (
                    <text
                      x={bx + barW / 2}
                      y={by - 6}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="bold"
                      fill="#312e81"
                    >
                      {String(val).replace('.', ',')}
                    </text>
                  )}
                  {labelText && (
                    <text
                      x={bx + barW / 2}
                      y={padTop + plotH + 16}
                      textAnchor="middle"
                      fontSize="10"
                      fill="#334155"
                    >
                      {labelText}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Axlar */}
            <line
              x1={padLeft}
              y1={padTop + plotH}
              x2={W - padRight + 6}
              y2={padTop + plotH}
              stroke="#334155"
              strokeWidth={1.6}
            />
            <line
              x1={padLeft}
              y1={padTop - 4}
              x2={padLeft}
              y2={padTop + plotH}
              stroke="#334155"
              strokeWidth={1.6}
            />

            {/* Axeltitlar */}
            {xLabel && (
              <text
                x={padLeft + plotW / 2}
                y={H - 10}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="bold"
                fill="#1e293b"
              >
                {xLabel}
              </text>
            )}
            {yLabel && (
              <text
                x={16}
                y={padTop + plotH / 2}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="bold"
                fill="#1e293b"
                transform={`rotate(-90 16 ${padTop + plotH / 2})`}
              >
                {yLabel}
              </text>
            )}
          </svg>
        </div>
      );
    }
  
    if (spec.type === 'triangle') {
      const sas =
        (spec.sas as {
          a?: number;
          b?: number;
          c?: number;
          angleA?: number;
          angleB?: number;
          angleC?: number;
        }) ?? {};
      const sss = (spec.sss as { a?: number; b?: number; c?: number }) ?? {};
      const sideLabels =
        (spec.sideLabels as { a?: string; b?: string; c?: string }) ?? {};
      const rawAngles = Array.isArray(spec.angles)
        ? (spec.angles as Array<{ vertex?: string; label?: string }>)
        : [];
  
      let bLen = Number(sas.b ?? sss.b) || 0;
      let cLen = Number(sas.c ?? sss.c) || 0;
      const aLen = Number(sas.a ?? sss.a) || 0;
      let angleARad = ((Number(sas.angleA) || 52) * Math.PI) / 180;
  
      if (aLen > 0 && bLen > 0 && cLen > 0) {
        const cosA = Math.max(
          -0.96,
          Math.min(0.96, (bLen * bLen + cLen * cLen - aLen * aLen) / (2 * bLen * cLen))
        );
        angleARad = Math.acos(cosA);
      } else if (aLen > 0 && cLen > 0 && sas.angleB !== undefined) {
        const angleBRad = (Number(sas.angleB) * Math.PI) / 180;
        bLen = Math.sqrt(
          Math.max(1e-4, aLen * aLen + cLen * cLen - 2 * aLen * cLen * Math.cos(angleBRad))
        );
        const cosA = Math.max(
          -0.96,
          Math.min(0.96, (bLen * bLen + cLen * cLen - aLen * aLen) / (2 * bLen * cLen))
        );
        angleARad = Math.acos(cosA);
      } else if (aLen > 0 && bLen > 0 && sas.angleC !== undefined) {
        const angleCRad = (Number(sas.angleC) * Math.PI) / 180;
        cLen = Math.sqrt(
          Math.max(1e-4, aLen * aLen + bLen * bLen - 2 * aLen * bLen * Math.cos(angleCRad))
        );
        const cosA = Math.max(
          -0.96,
          Math.min(0.96, (bLen * bLen + cLen * cLen - aLen * aLen) / (2 * bLen * cLen))
        );
        angleARad = Math.acos(cosA);
      }
  
      if (bLen <= 0) bLen = 8;
      if (cLen <= 0) cLen = 9;
      // Om vinkeln vid B är 90° men sidlängder saknas, rita en rätvinklig triangel
      const hasRightAngleAtB =
        Number(sas.angleB) === 90 ||
        rawAngles.some(
          (ang) =>
            String(ang.vertex ?? '').toUpperCase() === 'B' &&
            String(ang.label ?? '').includes('90')
        );

        if (hasRightAngleAtB) {
          if (aLen > 0 && cLen > 0) {
            bLen = Math.hypot(aLen, cLen);
            angleARad = Math.atan2(aLen, cLen);
          } else if (aLen <= 0) {
            bLen = cLen * Math.SQRT2;
            angleARad = Math.PI / 4;
          }
        }
  
      const W = 330;
      const H = 250;
      const rawBx = cLen;
      const rawCx = bLen * Math.cos(angleARad);
      const rawCy = -bLen * Math.sin(angleARad);
  
      const minRawX = Math.min(0, rawBx, rawCx);
      const maxRawX = Math.max(0, rawBx, rawCx);
      const minRawY = Math.min(0, rawCy);
      const maxRawY = Math.max(0, rawCy);
  
      const rawW = Math.max(maxRawX - minRawX, 1e-3);
      const rawH = Math.max(maxRawY - minRawY, 1e-3);
      const scale = Math.min(185 / rawW, 155 / rawH);
  
      const drawnW = rawW * scale;
      const drawnH = rawH * scale;
      const offsetX = (W - drawnW) / 2 - minRawX * scale;
      const offsetY = (H - drawnH) / 2 - minRawY * scale + 4;
  
      const Ax = offsetX;
      const Ay = offsetY;
      const Bx = offsetX + rawBx * scale;
      const By = offsetY;
      const Cx = offsetX + rawCx * scale;
      const Cy = offsetY + rawCy * scale;
  
      type Pt = { x: number; y: number };
      const pts: Record<'A' | 'B' | 'C', Pt> = {
        A: { x: Ax, y: Ay },
        B: { x: Bx, y: By },
        C: { x: Cx, y: Cy },
      };
  
      const outwardNormal = (p1: Pt, p2: Pt, opp: Pt): Pt => {
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const len = Math.hypot(dx, dy) || 1;
        let nx = -dy / len;
        let ny = dx / len;
        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;
        if (nx * (opp.x - midX) + ny * (opp.y - midY) > 0) {
          nx = -nx;
          ny = -ny;
        }
        return { x: nx, y: ny };
      };
  
      const inwardBisector = (v: Pt, u: Pt, w: Pt): Pt => {
        const ux = u.x - v.x;
        const uy = u.y - v.y;
        const uLen = Math.hypot(ux, uy) || 1;
        const wx = w.x - v.x;
        const wy = w.y - v.y;
        const wLen = Math.hypot(wx, wy) || 1;
        const bx = ux / uLen + wx / wLen;
        const by = uy / uLen + wy / wLen;
        const bLenNorm = Math.hypot(bx, by) || 1;
        return { x: bx / bLenNorm, y: by / bLenNorm };
      };
  
      const rawSplitA = parseSplitSideLabel(sideLabels.a);
      const rawSplitB = parseSplitSideLabel(sideLabels.b);
      const rawSplitC = parseSplitSideLabel(sideLabels.c);
  
      // Om en etikett t.ex. anger "AD=4, DB=6" vet vi att den hör till AB (sida c)
      // även om AI:n råkade lägga den i sideLabels.b
      const edgeToSideKey = (edge: string): 'a' | 'b' | 'c' | null => {
        const sorted = edge.toUpperCase().split('').sort().join('');
        if (sorted === 'BC') return 'a';
        if (sorted === 'AC') return 'b';
        if (sorted === 'AB') return 'c';
        return null;
      };
  
      let splitA: ParsedSplitSideLabel | null = null;
      let splitB: ParsedSplitSideLabel | null = null;
      let splitC: ParsedSplitSideLabel | null = null;
      const reassignedSides = new Set<'a' | 'b' | 'c'>();
  
      for (const [origKey, parsed] of [
        ['a', rawSplitA],
        ['b', rawSplitB],
        ['c', rawSplitC],
      ] as const) {
        if (!parsed) continue;
        const targetKey = edgeToSideKey(parsed.edgeName) ?? origKey;
        if (targetKey !== origKey) {
          reassignedSides.add(origKey);
        }
        if (targetKey === 'a') splitA = parsed;
        else if (targetKey === 'b') splitB = parsed;
        else splitC = parsed;
      }
  
      // Läs även ut eventuell parallell transversal och sträckor ur uppgiftstexten
      const cleanPromptForTri = (fullPrompt ?? '')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
        .replace(/\$/g, '')
        .replace(/\\text\{([^}]*)\}/g, '$1');
  
      const parallelMatch =
        cleanPromptForTri.match(
          /\b([A-Z]{2})\s*(?:\\parallel|\|\|)\s*([A-Z]{2})\b/
        ) ??
        cleanPromptForTri.match(
          /sträckan\s+([A-Z]{2})\s+(?:är\s+)?parallell\s+med\s+(?:basen|sidan)?\s*([A-Z]{2})\b/i
        );
  
      let promptTransSeg = '';
      let promptBaseOppSide: 'a' | 'b' | 'c' | null = null;
      if (parallelMatch) {
        const s1 = parallelMatch[1].toUpperCase();
        const s2 = parallelMatch[2].toUpperCase();
        const k1 = edgeToSideKey(s1);
        const k2 = edgeToSideKey(s2);
        if (k2 && !k1) {
          promptTransSeg = s1;
          promptBaseOppSide = k2;
        } else if (k1 && !k2) {
          promptTransSeg = s2;
          promptBaseOppSide = k1;
        }
      }
  
      const extractPromptSegLen = (segName: string): string | null => {
        if (!segName || segName.length !== 2) return null;
        const rev = `${segName[1]}${segName[0]}`;
        const re = new RegExp(
          `\\b(?:${segName}|${rev})\\s*=\\s*([0-9]+(?:[.,][0-9]+)?(?:\\s*(?:cm|mm|dm|m|km|l\\.e\\.?))?|[a-zA-Z])(?![a-zA-Z0-9])`,
          'i'
        );
        const m = cleanPromptForTri.match(re);
        return m ? m[1].trim() : null;
      };
  
      const promptTransLabel = promptTransSeg
        ? extractPromptSegLen(promptTransSeg)
        : null;
  
      interface TransversalDraw {
        apex: 'A' | 'B' | 'C';
        p1: Pt;
        p2: Pt;
        label1: string;
        label2: string;
        seg1A: string;
        seg1B: string;
        seg2A: string;
        seg2B: string;
        transversalLabel?: string;
        oppSide: 'a' | 'b' | 'c';
      }
  
      let autoTransversal: TransversalDraw | null = null;
  
      const buildTransversalForApex = (
        apex: 'A' | 'B' | 'C',
        leg1Split: ParsedSplitSideLabel | null,
        leg2Split: ParsedSplitSideLabel | null
      ): TransversalDraw => {
        const oppSide: 'a' | 'b' | 'c' =
          apex === 'A' ? 'a' : apex === 'B' ? 'b' : 'c';
        const apexPt = pts[apex];
        const end1Pt = apex === 'A' ? pts.B : apex === 'B' ? pts.A : pts.A;
        const end2Pt = apex === 'A' ? pts.C : apex === 'B' ? pts.C : pts.B;
  
        // För apex = B är leg1 = AB (där A är före B i alfabetet), så part1 är vid A och part2 vid B
        const leg1PartFromApex =
          apex === 'B' ? leg1Split?.part2 ?? '' : leg1Split?.part1 ?? '';
        const leg1PartToEnd =
          apex === 'B' ? leg1Split?.part1 ?? '' : leg1Split?.part2 ?? '';
        const leg1NumFromApex =
          apex === 'B' ? leg1Split?.num2 ?? null : leg1Split?.num1 ?? null;
        const leg1NumToEnd =
          apex === 'B' ? leg1Split?.num1 ?? null : leg1Split?.num2 ?? null;
  
        // För apex = C är leg2 = BC (där B är före C i alfabetet), så part1 är vid B och part2 vid C
        const leg2PartFromApex =
          apex === 'C' ? leg2Split?.part2 ?? '' : leg2Split?.part1 ?? '';
        const leg2PartToEnd =
          apex === 'C' ? leg2Split?.part1 ?? '' : leg2Split?.part2 ?? '';
        const leg2NumFromApex =
          apex === 'C' ? leg2Split?.num2 ?? null : leg2Split?.num1 ?? null;
        const leg2NumToEnd =
          apex === 'C' ? leg2Split?.num1 ?? null : leg2Split?.num2 ?? null;
  
        const rawT =
          leg1NumFromApex !== null && leg1NumToEnd !== null
            ? leg1NumFromApex / (leg1NumFromApex + leg1NumToEnd)
            : leg2NumFromApex !== null && leg2NumToEnd !== null
              ? leg2NumFromApex / (leg2NumFromApex + leg2NumToEnd)
              : 0.56;
        const t = Math.max(0.22, Math.min(0.78, rawT));
  
        const unit = leg1Split?.unit || leg2Split?.unit || '';
        const fmt = (val: string) => {
          if (!val) return '';
          return unit && !val.toLowerCase().includes(unit.toLowerCase())
            ? `${val} ${unit}`
            : val;
        };
  
        let label1 = leg1Split?.splitPointName || '';
        let label2 = leg2Split?.splitPointName || '';
        if (promptTransSeg.length === 2) {
          const [ch1, ch2] = promptTransSeg.split('');
          if (!label1 && !label2) {
            label1 = ch1;
            label2 = ch2;
          } else if (label1 && !label2) {
            label2 = label1 === ch1 ? ch2 : ch1;
          } else if (!label1 && label2) {
            label1 = label2 === ch1 ? ch2 : ch1;
          }
        }
        if (!label1) label1 = label2 === 'D' ? 'E' : 'D';
        if (!label2) label2 = label1 === 'E' ? 'D' : 'E';
  
        return {
          apex,
          p1: {
            x: apexPt.x + t * (end1Pt.x - apexPt.x),
            y: apexPt.y + t * (end1Pt.y - apexPt.y),
          },
          p2: {
            x: apexPt.x + t * (end2Pt.x - apexPt.x),
            y: apexPt.y + t * (end2Pt.y - apexPt.y),
          },
          label1,
          label2,
          seg1A: fmt(leg1PartFromApex),
          seg1B: fmt(leg1PartToEnd),
          seg2A: fmt(leg2PartFromApex),
          seg2B: fmt(leg2PartToEnd),
          transversalLabel: promptTransLabel ?? undefined,
          oppSide,
        };
      };
  
      const splitSidesCount = [splitA, splitB, splitC].filter(Boolean).length;
  
      if (splitSidesCount === 2) {
        if (splitB && splitC && !splitA) {
          autoTransversal = buildTransversalForApex('A', splitC, splitB);
        } else if (splitA && splitC && !splitB) {
          autoTransversal = buildTransversalForApex('B', splitC, splitA);
        } else if (splitA && splitB && !splitC) {
          autoTransversal = buildTransversalForApex('C', splitB, splitA);
        }
      } else if (splitSidesCount === 1) {
        if (splitC) {
          const apex = promptBaseOppSide === 'b' ? 'B' : 'A';
          autoTransversal =
            apex === 'A'
              ? buildTransversalForApex('A', splitC, null)
              : buildTransversalForApex('B', splitC, null);
        } else if (splitB) {
          const apex = promptBaseOppSide === 'c' ? 'C' : 'A';
          autoTransversal =
            apex === 'A'
              ? buildTransversalForApex('A', null, splitB)
              : buildTransversalForApex('C', splitB, null);
        } else if (splitA) {
          const apex = promptBaseOppSide === 'c' ? 'C' : 'B';
          autoTransversal =
            apex === 'B'
              ? buildTransversalForApex('B', null, splitA)
              : buildTransversalForApex('C', null, splitA);
        }
      } else if (promptBaseOppSide && promptTransSeg.length === 2) {
        // Reserv: om sträckorna bara står i uppgiftstexten och inte i sideLabels
        const apex: 'A' | 'B' | 'C' =
          promptBaseOppSide === 'a'
            ? 'A'
            : promptBaseOppSide === 'b'
              ? 'B'
              : 'C';
        const end1Char = apex === 'A' ? 'B' : 'A';
        const end2Char = apex === 'C' ? 'B' : 'C';
        const [p1Name, p2Name] = promptTransSeg.split('');
  
        const s1A = extractPromptSegLen(`${apex}${p1Name}`) ?? '';
        const s1B = extractPromptSegLen(`${p1Name}${end1Char}`) ?? '';
        const s2A = extractPromptSegLen(`${apex}${p2Name}`) ?? '';
        const s2B = extractPromptSegLen(`${p2Name}${end2Char}`) ?? '';
  
        const n1A = s1A ? Number(s1A.replace(/[^\d.,]/g, '').replace(',', '.')) : NaN;
        const n1B = s1B ? Number(s1B.replace(/[^\d.,]/g, '').replace(',', '.')) : NaN;
        const n2A = s2A ? Number(s2A.replace(/[^\d.,]/g, '').replace(',', '.')) : NaN;
        const n2B = s2B ? Number(s2B.replace(/[^\d.,]/g, '').replace(',', '.')) : NaN;
  
        const rawT =
          Number.isFinite(n1A) && Number.isFinite(n1B) && n1A + n1B > 0
            ? n1A / (n1A + n1B)
            : Number.isFinite(n2A) && Number.isFinite(n2B) && n2A + n2B > 0
              ? n2A / (n2A + n2B)
              : 0.56;
        const t = Math.max(0.22, Math.min(0.78, rawT));
  
        const apexPt = pts[apex];
        const end1Pt = pts[end1Char];
        const end2Pt = pts[end2Char];
  
        autoTransversal = {
          apex,
          p1: {
            x: apexPt.x + t * (end1Pt.x - apexPt.x),
            y: apexPt.y + t * (end1Pt.y - apexPt.y),
          },
          p2: {
            x: apexPt.x + t * (end2Pt.x - apexPt.x),
            y: apexPt.y + t * (end2Pt.y - apexPt.y),
          },
          label1: p1Name,
          label2: p2Name,
          seg1A: s1A,
          seg1B: s1B,
          seg2A: s2A,
          seg2B: s2B,
          transversalLabel: promptTransLabel ?? undefined,
          oppSide: promptBaseOppSide,
        };
      }
      const sanitizeVertexLabel = (val: unknown): string | undefined => {
        if (typeof val !== 'string') return undefined;
        const trimmed = val.trim();
        // Ignorera koordinatpar som "0,0", "(12, 8.09)" eller rena siffror
        if (
          !trimmed ||
          /^-?\d+(?:[.,]\d+)?(?:\s*,\s*-?\d+(?:[.,]\d+)?)*$/.test(
            trimmed.replace(/[()[\]]/g, '')
          )
        ) {
          return undefined;
        }
        return trimmed;
      };
      
      const vertexNames: Partial<Record<'A' | 'B' | 'C', string>> = {};
      if (Array.isArray(spec.vertices)) {
        vertexNames.A = sanitizeVertexLabel(spec.vertices[0]);
        vertexNames.B = sanitizeVertexLabel(spec.vertices[1]);
        vertexNames.C = sanitizeVertexLabel(spec.vertices[2]);
      } else if (spec.vertices && typeof spec.vertices === 'object') {
        const vObj = spec.vertices as Record<string, unknown>;
        vertexNames.A = sanitizeVertexLabel(vObj.A);
        vertexNames.B = sanitizeVertexLabel(vObj.B);
        vertexNames.C = sanitizeVertexLabel(vObj.C);
      }
  
      const angleLabels: Array<{ vertex: 'A' | 'B' | 'C'; label: string }> = [];
      for (const item of rawAngles) {
        const vKey = String(item.vertex ?? '').toUpperCase() as 'A' | 'B' | 'C';
        const lbl = String(item.label ?? '').trim();
        if (!lbl || !['A', 'B', 'C'].includes(vKey)) continue;
        if (lbl.toUpperCase() === vKey) {
          vertexNames[vKey] = lbl;
        } else {
          let targetVertex = vKey;
          // Om etiketten säger 90° – se till att den alltid hamnar i det faktiska 90°-hörnet
          if (/90/.test(lbl)) {
            const candidates: Array<'A' | 'B' | 'C'> = ['A', 'B', 'C'];
            for (const c of candidates) {
              const vPt = pts[c];
              const [u, w] =
                c === 'A'
                  ? [pts.B, pts.C]
                  : c === 'B'
                    ? [pts.A, pts.C]
                    : [pts.A, pts.B];
              const uLen = Math.hypot(u.x - vPt.x, u.y - vPt.y) || 1;
              const wLen = Math.hypot(w.x - vPt.x, w.y - vPt.y) || 1;
              const dot =
                ((u.x - vPt.x) / uLen) * ((w.x - vPt.x) / wLen) +
                ((u.y - vPt.y) / uLen) * ((w.y - vPt.y) / wLen);
              if (Math.abs(dot) < 0.08) {
                targetVertex = c;
                break;
              }
            }
          }
          angleLabels.push({ vertex: targetVertex, label: lbl });
        }
      }
  
      const allSideText = `${sideLabels.a ?? ''} ${sideLabels.b ?? ''} ${sideLabels.c ?? ''}`;
      if (autoTransversal || /\b(?:AB|BC|AC)\b/i.test(allSideText)) {
        vertexNames.A = vertexNames.A ?? 'A';
        vertexNames.B = vertexNames.B ?? 'B';
        vertexNames.C = vertexNames.C ?? 'C';
      }
  
      const renderSideLabel = (
        sideKey: 'a' | 'b' | 'c',
        rawLabel: string | undefined,
        p1: Pt,
        p2: Pt,
        opp: Pt
      ) => {
        if (!rawLabel) return null;
        const trimmed = rawLabel.trim();
        if (/^(?:AB|BA|BC|CB|AC|CA)$/i.test(trimmed)) {
          return null;
        }
        if (
          reassignedSides.has(sideKey) ||
          (autoTransversal && autoTransversal.oppSide !== sideKey)
        ) {
          return null;
        }
        const n = outwardNormal(p1, p2, opp);
        const midX = (p1.x + p2.x) / 2 + n.x * 16;
        const midY = (p1.y + p2.y) / 2 + n.y * 16 + 4;
        const anchor =
          Math.abs(n.x) < 0.25 ? 'middle' : n.x > 0 ? 'start' : 'end';
  
        return (
          <text
            key={sideKey}
            x={midX}
            y={midY}
            textAnchor={anchor}
            fontSize="12"
            fontWeight="bold"
            fill="#1e293b"
          >
            {trimmed}
          </text>
        );
      };
  
      const renderSubSegment = (
        pStart: Pt,
        pEnd: Pt,
        opp: Pt,
        text: string,
        offset = 15
      ) => {
        const n = outwardNormal(pStart, pEnd, opp);
        const mx = (pStart.x + pEnd.x) / 2 + n.x * offset;
        const my = (pStart.y + pEnd.y) / 2 + n.y * offset + 4;
        const anchor =
          Math.abs(n.x) < 0.25 ? 'middle' : n.x > 0 ? 'start' : 'end';
  
        return (
          <text
            x={mx}
            y={my}
            textAnchor={anchor}
            fontSize="11.5"
            fontWeight="bold"
            fill="#1e293b"
          >
            {text}
          </text>
        );
      };
  
      const heightSpec =
        (spec.height as { from?: string; label?: string } | undefined) ??
        (spec.altitude as { from?: string; label?: string } | undefined);
  
      let heightDraw: {
        fromPt: Pt;
        footPt: Pt;
        label?: string;
      } | null = null;
  
      if (heightSpec) {
        const fromKey = String(heightSpec.from ?? 'C').toUpperCase() as
          | 'A'
          | 'B'
          | 'C';
        const fromPt = pts[fromKey] ?? pts.C;
        const [base1, base2] =
          fromKey === 'A'
            ? [pts.B, pts.C]
            : fromKey === 'B'
              ? [pts.A, pts.C]
              : [pts.A, pts.B];
        const bx = base2.x - base1.x;
        const by = base2.y - base1.y;
        const lenSq = bx * bx + by * by || 1;
        const proj =
          ((fromPt.x - base1.x) * bx + (fromPt.y - base1.y) * by) / lenSq;
        heightDraw = {
          fromPt,
          footPt: { x: base1.x + proj * bx, y: base1.y + proj * by },
          label: heightSpec.label ? String(heightSpec.label) : undefined,
        };
      }
  
      const vertexOrder: Array<'A' | 'B' | 'C'> = ['A', 'B', 'C'];
  
      return (
        <div className="my-3 flex justify-center">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-60 w-full max-w-sm rounded-xl border border-slate-200 bg-white p-2"
          >
            <polygon
              points={`${Ax.toFixed(1)},${Ay.toFixed(1)} ${Bx.toFixed(1)},${By.toFixed(1)} ${Cx.toFixed(1)},${Cy.toFixed(1)}`}
              fill="#eef2ff"
              stroke="#312e81"
              strokeWidth={2}
            />
  
            {heightDraw && (
              <g>
                <line
                  x1={heightDraw.fromPt.x}
                  y1={heightDraw.fromPt.y}
                  x2={heightDraw.footPt.x}
                  y2={heightDraw.footPt.y}
                  stroke="#64748b"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                />
                {heightDraw.label && (
                  <text
                    x={(heightDraw.fromPt.x + heightDraw.footPt.x) / 2 + 8}
                    y={(heightDraw.fromPt.y + heightDraw.footPt.y) / 2}
                    fontSize="11.5"
                    fontWeight="bold"
                    fill="#334155"
                  >
                    {heightDraw.label}
                  </text>
                )}
              </g>
            )}
  
  {autoTransversal && (() => {
              const {
                apex,
                p1,
                p2,
                label1,
                label2,
                seg1A,
                seg1B,
                seg2A,
                seg2B,
                transversalLabel,
              } = autoTransversal;
              const apexPt = pts[apex];
              const end1Pt = apex === 'A' ? pts.B : pts.A;
              const end2Pt = apex === 'C' ? pts.B : pts.C;
  
              const n1 = outwardNormal(apexPt, end1Pt, end2Pt);
              const n2 = outwardNormal(apexPt, end2Pt, end1Pt);
              const baseMid = {
                x: (end1Pt.x + end2Pt.x) / 2,
                y: (end1Pt.y + end2Pt.y) / 2,
              };
              const tNorm = outwardNormal(p1, p2, baseMid);
              const tMidX = (p1.x + p2.x) / 2 + tNorm.x * 13;
              const tMidY = (p1.y + p2.y) / 2 + tNorm.y * 13 + 4;
  
              return (
                <g>
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="#4f46e5"
                    strokeWidth={2}
                  />
                  <circle cx={p1.x} cy={p1.y} r={3.5} fill="#4f46e5" />
                  <circle cx={p2.x} cy={p2.y} r={3.5} fill="#4f46e5" />
  
                  <text
                    x={p1.x + n1.x * 14}
                    y={p1.y + n1.y * 14 + 4}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="bold"
                    fill="#4f46e5"
                  >
                    {label1}
                  </text>
                  <text
                    x={p2.x + n2.x * 14}
                    y={p2.y + n2.y * 14 + 4}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="bold"
                    fill="#4f46e5"
                  >
                    {label2}
                  </text>
                  {transversalLabel && (
                    <text
                      x={tMidX}
                      y={tMidY}
                      textAnchor="middle"
                      fontSize="11.5"
                      fontWeight="bold"
                      fill="#1e293b"
                      stroke="#eef2ff"
                      strokeWidth={3.5}
                      strokeLinejoin="round"
                      style={{ paintOrder: 'stroke' }}
                    >
                      {transversalLabel}
                    </text>
                  )}
  
                  {renderSubSegment(apexPt, p1, end2Pt, seg1A)}
                  {renderSubSegment(p1, end1Pt, end2Pt, seg1B)}
                  {renderSubSegment(apexPt, p2, end1Pt, seg2A)}
                  {renderSubSegment(p2, end2Pt, end1Pt, seg2B)}
                </g>
              );
            })()}
  
            {renderSideLabel('c', sideLabels.c, pts.A, pts.B, pts.C)}
            {renderSideLabel('b', sideLabels.b, pts.A, pts.C, pts.B)}
            {renderSideLabel('a', sideLabels.a, pts.B, pts.C, pts.A)}
  
            {vertexOrder.map((vKey) => {
              const label = vertexNames[vKey];
              if (!label) return null;
              const v = pts[vKey];
              const [u, w] =
                vKey === 'A'
                  ? [pts.B, pts.C]
                  : vKey === 'B'
                    ? [pts.A, pts.C]
                    : [pts.A, pts.B];
              const bis = inwardBisector(v, u, w);
              const lx = v.x - bis.x * 15;
              const ly = v.y - bis.y * 15 + 4;
              return (
                <text
                  key={`vertex-${vKey}`}
                  x={lx}
                  y={ly}
                  textAnchor="middle"
                  fontSize="12.5"
                  fontWeight="bold"
                  fill="#1e1b4b"
                >
                  {label}
                </text>
              );
            })}
  
            {angleLabels.map(({ vertex, label }) => {
              const v = pts[vertex];
              const [u, w] =
                vertex === 'A'
                  ? [pts.B, pts.C]
                  : vertex === 'B'
                    ? [pts.A, pts.C]
                    : [pts.A, pts.B];
              const bis = inwardBisector(v, u, w);
                
              const uLen = Math.hypot(u.x - v.x, u.y - v.y) || 1;
              const wLen = Math.hypot(w.x - v.x, w.y - v.y) || 1;
              const u1 = { x: (u.x - v.x) / uLen, y: (u.y - v.y) / uLen };
              const u2 = { x: (w.x - v.x) / wLen, y: (w.y - v.y) / wLen };
              let diff = Math.atan2(u2.y, u2.x) - Math.atan2(u1.y, u1.x);
              while (diff <= -Math.PI) diff += 2 * Math.PI;
              while (diff > Math.PI) diff -= 2 * Math.PI;
              const absDiffDeg = Math.abs((diff * 180) / Math.PI);
              const isSmallAngle = absDiffDeg < 22;

              // Gör bågen större och knuffa ut etiketten vid spetsiga vinklar (t.ex. 4,8°)
              const arcR = isSmallAngle ? 36 : 22;
              const labelDist = isSmallAngle ? arcR + 20 : 40;
              const lx = v.x + bis.x * labelDist;
              const ly = v.y + bis.y * labelDist + 4;

              // Kontrollera både att etiketten säger 90° OCH att vinkeln faktiskt är ~90° geometriskt
              const dot = u1.x * u2.x + u1.y * u2.y;
              const isActuallyRight = Math.abs(dot) < 0.08;
              const isRightAngle = /90/.test(label) && isActuallyRight;

              // Skala ner 90°-kvadraten snyggt på väldigt platta trianglar
              const sideLimit = Math.min(uLen, wLen);
              const sq = Math.min(13, Math.max(6, sideLimit * 0.45));

              return (
                <g key={`angle-${vertex}`}>
                  {isRightAngle ? (
                    <path
                      d={`M ${(v.x + sq * u1.x).toFixed(1)} ${(v.y + sq * u1.y).toFixed(1)} L ${(v.x + sq * u1.x + sq * u2.x).toFixed(1)} ${(v.y + sq * u1.y + sq * u2.y).toFixed(1)} L ${(v.x + sq * u2.x).toFixed(1)} ${(v.y + sq * u2.y).toFixed(1)}`}
                      fill="none"
                      stroke="#4f46e5"
                      strokeWidth={1.5}
                    />
                  ) : (
                    <>
                      <path
                        d={`M ${(v.x + arcR * u1.x).toFixed(1)} ${(v.y + arcR * u1.y).toFixed(1)} A ${arcR} ${arcR} 0 0 ${diff >= 0 ? 1 : 0} ${(v.x + arcR * u2.x).toFixed(1)} ${(v.y + arcR * u2.y).toFixed(1)}`}
                        fill="none"
                        stroke="#4f46e5"
                        strokeWidth={1.5}
                      />
                      <text
                        x={lx}
                        y={ly}
                        textAnchor="middle"
                        fontSize="11.5"
                        fontWeight="bold"
                        fill="#4f46e5"
                        stroke="#ffffff"
                        strokeWidth={4}
                        strokeLinejoin="round"
                        style={{ paintOrder: 'stroke' }}
                      >
                        {label}
                      </text>
                    </>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      );
    }
  
    if (spec.type === 'graph') {
      const xMin = Number(spec.xMin ?? -5);
      const xMax = Number(spec.xMax ?? 5);
      const yMin = Number(spec.yMin ?? -5);
      const yMax = Number(spec.yMax ?? 5);
      const xLabel = typeof spec.xLabel === 'string' ? spec.xLabel : 'x';
      const yLabel = typeof spec.yLabel === 'string' ? spec.yLabel : 'y';
      const showGrid = spec.grid !== false;

      const rawFnList: unknown[] = Array.isArray(spec.functions)
        ? spec.functions
        : Array.isArray(spec.curves)
          ? spec.curves
          : Array.isArray(spec.graphs)
            ? spec.graphs
            : spec.fn !== undefined
              ? [spec.fn]
              : spec.function !== undefined
                ? [spec.function]
                : [];

      const functions = rawFnList
        .map((entry) => {
          if (typeof entry === 'string') {
            return { fn: entry };
          }
          if (entry && typeof entry === 'object') {
            const obj = entry as Record<string, unknown>;
            const expr =
              obj.fn ?? obj.expr ?? obj.formula ?? obj.equation ?? obj.f;
            if (typeof expr === 'string') {
              return {
                fn: expr,
                label: typeof obj.label === 'string' ? obj.label : undefined,
                color: typeof obj.color === 'string' ? obj.color : undefined,
              };
            }
          }
          return null;
        })
        .filter(
          (item): item is { fn: string; label?: string; color?: string } =>
            item !== null
        );

      const shaded = Array.isArray(spec.shaded)
        ? (spec.shaded as Array<{
            upper: string;
            lower?: string;
            from: number;
            to: number;
          }>)
        : [];
      const rawPoints = Array.isArray(spec.points) ? spec.points : [];
      const rawLines = Array.isArray(spec.lines)
        ? spec.lines
        : Array.isArray(spec.segments)
          ? spec.segments
          : [];

      const W = 380;
      const H = 260;
      const pad = 36;
      const toSvgX = (x: number) =>
        pad + ((x - xMin) / Math.max(xMax - xMin, 0.001)) * (W - 2 * pad);
      const toSvgY = (y: number) =>
        H - pad - ((y - yMin) / Math.max(yMax - yMin, 0.001)) * (H - 2 * pad);

      const xAxisY = yMin <= 0 && yMax >= 0 ? toSvgY(0) : H - pad;
      const yAxisX = xMin <= 0 && xMax >= 0 ? toSvgX(0) : pad;

      // Beräkna ett snyggt, jämnt steg för rutnät och graderingar
      const niceStep = (min: number, max: number, targetTicks: number) => {
        const span = Math.max(max - min, 0.001);
        const rough = span / targetTicks;
        const mag = Math.pow(10, Math.floor(Math.log10(rough)));
        const norm = rough / mag;
        if (norm <= 1.2) return 1 * mag;
        if (norm <= 2.5) return 2 * mag;
        if (norm <= 6) return 5 * mag;
        return 10 * mag;
      };

      const buildTicks = (min: number, max: number, step: number) => {
        const ticks: number[] = [];
        const start = Math.ceil(min / step) * step;
        for (let v = start; v <= max + step * 1e-6; v += step) {
          const rounded = Number(v.toFixed(6));
          if (rounded >= min - 1e-6 && rounded <= max + 1e-6) {
            ticks.push(rounded);
          }
        }
        return ticks;
      };

      const xStep =
        Number(spec.xStep) > 0
          ? Number(spec.xStep)
          : niceStep(xMin, xMax, 8);
      const yStep =
        Number(spec.yStep) > 0
          ? Number(spec.yStep)
          : niceStep(yMin, yMax, 6);

      const xTicks = buildTicks(xMin, xMax, xStep);
      const yTicks = buildTicks(yMin, yMax, yStep);

      const formatTick = (v: number) => {
        if (Math.abs(v) < 1e-9) return '0';
        return String(Number(v.toFixed(2))).replace('.', ',');
      };

      const colors = ['#4f46e5', '#059669', '#d97706'];

      const parsedPoints = rawPoints
        .map((item) => {
          if (Array.isArray(item) && item.length >= 2) {
            return {
              x: Number(item[0]),
              y: Number(item[1]),
              label: item[2] !== undefined ? String(item[2]) : undefined,
            };
          }
          if (item && typeof item === 'object') {
            const obj = item as Record<string, unknown>;
            if (Array.isArray(obj.coords) && obj.coords.length >= 2) {
              return {
                x: Number(obj.coords[0]),
                y: Number(obj.coords[1]),
                label: obj.label !== undefined ? String(obj.label) : undefined,
              };
            }
            return {
              x: Number(obj.x),
              y: Number(obj.y),
              label: obj.label !== undefined ? String(obj.label) : undefined,
            };
          }
          return null;
        })
        .filter(
          (p): p is { x: number; y: number; label: string | undefined } =>
            p !== null && Number.isFinite(p.x) && Number.isFinite(p.y)
        );

      return (
        <div className="my-3 flex justify-center">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-64 w-full max-w-md rounded-xl border border-slate-200 bg-white p-1"
          >
            <defs>
              <clipPath id={clipId}>
                <rect
                  x={pad}
                  y={pad}
                  width={W - 2 * pad}
                  height={H - 2 * pad}
                />
              </clipPath>
            </defs>

            {/* Bakgrundsram */}
            <rect
              x={pad}
              y={pad}
              width={W - 2 * pad}
              height={H - 2 * pad}
              fill="#fcfdff"
              stroke="#e2e8f0"
              strokeWidth={1}
            />

            {/* Rutnät */}
            {showGrid && (
              <g>
                {xTicks.map((xVal) => {
                  const sx = toSvgX(xVal);
                  return (
                    <line
                      key={`gx-${xVal}`}
                      x1={sx}
                      y1={pad}
                      x2={sx}
                      y2={H - pad}
                      stroke="#e2e8f0"
                      strokeWidth={1}
                    />
                  );
                })}
                {yTicks.map((yVal) => {
                  const sy = toSvgY(yVal);
                  return (
                    <line
                      key={`gy-${yVal}`}
                      x1={pad}
                      y1={sy}
                      x2={W - pad}
                      y2={sy}
                      stroke="#e2e8f0"
                      strokeWidth={1}
                    />
                  );
                })}
              </g>
            )}

            {/* Skuggad area (integraler) */}
            <g clipPath={`url(#${clipId})`}>
              {shaded.map((sh, idx) => {
                const upFn = compileMathFn(sh.upper);
                const lowFn = compileMathFn(sh.lower ?? '0');
                if (!upFn || !lowFn) return null;
                const steps = 60;
                const pts: string[] = [];
                for (let i = 0; i <= steps; i++) {
                  const x = sh.from + ((sh.to - sh.from) * i) / steps;
                  pts.push(`${toSvgX(x).toFixed(1)},${toSvgY(upFn(x)).toFixed(1)}`);
                }
                for (let i = steps; i >= 0; i--) {
                  const x = sh.from + ((sh.to - sh.from) * i) / steps;
                  pts.push(`${toSvgX(x).toFixed(1)},${toSvgY(lowFn(x)).toFixed(1)}`);
                }
                return (
                  <polygon
                    key={idx}
                    points={pts.join(' ')}
                    fill="rgba(79, 70, 229, 0.18)"
                  />
                );
              })}
            </g>

            {/* Koordinataxlar med pilspetsar */}
            <line
              x1={pad}
              y1={xAxisY}
              x2={W - pad + 4}
              y2={xAxisY}
              stroke="#475569"
              strokeWidth={1.6}
            />
            <polygon
              points={`${W - pad + 9},${xAxisY} ${W - pad + 2},${xAxisY - 3.5} ${W - pad + 2},${xAxisY + 3.5}`}
              fill="#475569"
            />
            <line
              x1={yAxisX}
              y1={H - pad}
              x2={yAxisX}
              y2={pad - 4}
              stroke="#475569"
              strokeWidth={1.6}
            />
            <polygon
              points={`${yAxisX},${pad - 9} ${yAxisX - 3.5},${pad - 2} ${yAxisX + 3.5},${pad - 2}`}
              fill="#475569"
            />

            {/* Graderingar och siffror längs x-axeln */}
            {xTicks.map((xVal) => {
              if (Math.abs(xVal) < 1e-9 && xMin <= 0 && xMax >= 0) return null;
              const sx = toSvgX(xVal);
              const labelY =
                xAxisY > H - pad - 14 ? xAxisY + 13 : xAxisY + 14;
              return (
                <g key={`tx-${xVal}`}>
                  <line
                    x1={sx}
                    y1={xAxisY - 3}
                    x2={sx}
                    y2={xAxisY + 3}
                    stroke="#475569"
                    strokeWidth={1.2}
                  />
                  <text
                    x={sx}
                    y={labelY}
                    textAnchor="middle"
                    fontSize="9.5"
                    fill="#475569"
                    stroke="#ffffff"
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                    style={{ paintOrder: 'stroke' }}
                  >
                    {formatTick(xVal)}
                  </text>
                </g>
              );
            })}

            {/* Graderingar och siffror längs y-axeln */}
            {yTicks.map((yVal) => {
              if (Math.abs(yVal) < 1e-9 && yMin <= 0 && yMax >= 0) return null;
              const sy = toSvgY(yVal);
              const labelX = yAxisX < pad + 14 ? yAxisX - 6 : yAxisX - 6;
              return (
                <g key={`ty-${yVal}`}>
                  <line
                    x1={yAxisX - 3}
                    y1={sy}
                    x2={yAxisX + 3}
                    y2={sy}
                    stroke="#475569"
                    strokeWidth={1.2}
                  />
                  <text
                    x={labelX}
                    y={sy + 3}
                    textAnchor="end"
                    fontSize="9.5"
                    fill="#475569"
                    stroke="#ffffff"
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                    style={{ paintOrder: 'stroke' }}
                  >
                    {formatTick(yVal)}
                  </text>
                </g>
              );
            })}

            {/* Axelnammn */}
            <text
              x={W - pad + 14}
              y={xAxisY + 4}
              fontSize="11.5"
              fontWeight="bold"
              fill="#334155"
            >
              {xLabel}
            </text>
            <text
              x={yAxisX}
              y={pad - 13}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="bold"
              fill="#334155"
            >
              {yLabel}
            </text>

            {/* Stödlinjer / streckade segment */}
            <g clipPath={`url(#${clipId})`}>
              {rawLines.map((item, idx) => {
                if (!item || typeof item !== 'object') return null;
                const ln = item as Record<string, unknown>;
                const from = Array.isArray(ln.from) ? ln.from : [ln.x1, ln.y1];
                const to = Array.isArray(ln.to) ? ln.to : [ln.x2, ln.y2];
                const x1 = Number(from[0]);
                const y1 = Number(from[1]);
                const x2 = Number(to[0]);
                const y2 = Number(to[1]);
                if (
                  !Number.isFinite(x1) ||
                  !Number.isFinite(y1) ||
                  !Number.isFinite(x2) ||
                  !Number.isFinite(y2)
                ) {
                  return null;
                }
                return (
                  <line
                    key={idx}
                    x1={toSvgX(x1)}
                    y1={toSvgY(y1)}
                    x2={toSvgX(x2)}
                    y2={toSvgY(y2)}
                    stroke="#64748b"
                    strokeWidth={1.5}
                    strokeDasharray={ln.dashed === false ? undefined : '4 3'}
                  />
                );
              })}
            </g>

            {/* Kurvor */}
            {functions.map((item, idx) => {
              const fn = compileMathFn(item.fn);
              if (!fn) return null;
              const samples = 240;
              const ySpan = Math.max(yMax - yMin, 1);
              const dParts: string[] = [];
              let penDown = false;
              for (let i = 0; i <= samples; i++) {
                const x = xMin + ((xMax - xMin) * i) / samples;
                const y = fn(x);
                if (
                  !Number.isFinite(y) ||
                  y < yMin - ySpan * 20 ||
                  y > yMax + ySpan * 20
                ) {
                  penDown = false;
                  continue;
                }
                const sx = toSvgX(x).toFixed(1);
                const sy = toSvgY(y).toFixed(1);
                dParts.push(`${penDown ? 'L' : 'M'} ${sx} ${sy}`);
                penDown = true;
              }
              const strokeColor = item.color || colors[idx % colors.length];
              return (
                <g key={idx}>
                  <g clipPath={`url(#${clipId})`}>
                    <path
                      d={dParts.join(' ')}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={2.2}
                    />
                  </g>
                  {item.label && (
                    <text
                      x={W - pad - 6}
                      y={pad + 14 + idx * 16}
                      textAnchor="end"
                      fontSize="11"
                      fontWeight="bold"
                      fill={strokeColor}
                      stroke="#ffffff"
                      strokeWidth={4}
                      strokeLinejoin="round"
                      style={{ paintOrder: 'stroke' }}
                    >
                      {item.label}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Markerade punkter */}
            {parsedPoints.map((pt, idx) => {
              const sx = toSvgX(pt.x);
              const sy = toSvgY(pt.y);
              const nearRight = pt.x > xMin + (xMax - xMin) * 0.7;
              const nearTop = pt.y > yMin + (yMax - yMin) * 0.85;
              return (
                <g key={idx}>
                  <circle
                    cx={sx}
                    cy={sy}
                    r={4}
                    fill="#dc2626"
                    stroke="#ffffff"
                    strokeWidth={1.5}
                  />
                  {pt.label && (
                    <text
                      x={sx + (nearRight ? -7 : 7)}
                      y={sy + (nearTop ? 14 : -7)}
                      textAnchor={nearRight ? 'end' : 'start'}
                      fontSize="11"
                      fontWeight="bold"
                      fill="#1e293b"
                      stroke="#ffffff"
                      strokeWidth={4}
                      strokeLinejoin="round"
                      style={{ paintOrder: 'stroke' }}
                    >
                      {pt.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      );
    }
    if (spec.type === 'trapezoid' || spec.type === 'parallelltrapets') {
      const a = Number(spec.base ?? spec.bottom ?? spec.a ?? 14);
      const b = Number(spec.top ?? spec.b ?? 8);
      const leftSide = Number(spec.leftSide ?? spec.side ?? spec.c ?? 7);
      const angleADeg = Number(spec.angleA ?? spec.angle ?? 65);
      const angleARad = (angleADeg * Math.PI) / 180;

      const sideLabels = (spec.sideLabels as Record<string, string>) ?? {};
      const vertices = Array.isArray(spec.vertices)
        ? (spec.vertices as string[])
        : ['A', 'B', 'C', 'D'];
      const vA = vertices[0] ?? 'A';
      const vB = vertices[1] ?? 'B';
      const vC = vertices[2] ?? 'C';
      const vD = vertices[3] ?? 'D';

      const diagonal = spec.diagonal as
        | string
        | { from?: string; to?: string; label?: string }
        | undefined;
      const showHeight = Boolean(spec.height || spec.showHeight);
      const heightLabel =
        typeof spec.height === 'string'
          ? spec.height
          : typeof spec.heightLabel === 'string'
            ? spec.heightLabel
            : 'h';

      // Räkna ut koordinater i matematiskt plan (origo i A)
      const dx = leftSide * Math.cos(angleARad);
      const h = leftSide * Math.sin(angleARad);

      const rawA = { x: 0, y: 0 };
      const rawB = { x: a, y: 0 };
      const rawD = { x: dx, y: -h };
      const rawC = { x: dx + b, y: -h };

      const minX = Math.min(rawA.x, rawB.x, rawC.x, rawD.x);
      const maxX = Math.max(rawA.x, rawB.x, rawC.x, rawD.x);
      const minY = Math.min(rawA.y, rawB.y, rawC.y, rawD.y);
      const maxY = Math.max(rawA.y, rawB.y, rawC.y, rawD.y);

      const W = 360;
      const H = 230;
      const padX = 52;
      const padY = 44;

      const scale = Math.min(
        (W - 2 * padX) / Math.max(maxX - minX, 0.001),
        (H - 2 * padY) / Math.max(maxY - minY, 0.001)
      );

      const drawW = (maxX - minX) * scale;
      const drawH = (maxY - minY) * scale;
      const offX = (W - drawW) / 2 - minX * scale;
      const offY = (H - drawH) / 2 - minY * scale + 6;

      const pt = (p: { x: number; y: number }) => ({
        x: offX + p.x * scale,
        y: offY + p.y * scale,
      });

      const A = pt(rawA);
      const B = pt(rawB);
      const C = pt(rawC);
      const D = pt(rawD);

      // Diagonal (standard B–D om diagonal anges)
      let diagP1: { x: number; y: number } | null = null;
      let diagP2: { x: number; y: number } | null = null;
      let diagLabel = '';

      if (diagonal) {
        if (typeof diagonal === 'string') {
          diagP1 = B;
          diagP2 = D;
          diagLabel = diagonal;
        } else {
          const from = String(diagonal.from ?? 'B').toUpperCase();
          const to = String(diagonal.to ?? 'D').toUpperCase();
          const map: Record<string, { x: number; y: number }> = {
            A,
            B,
            C,
            D,
            [vA.toUpperCase()]: A,
            [vB.toUpperCase()]: B,
            [vC.toUpperCase()]: C,
            [vD.toUpperCase()]: D,
          };
          diagP1 = map[from] ?? B;
          diagP2 = map[to] ?? D;
          diagLabel = diagonal.label ?? 'd';
        }
      }

      // Vinkelbåge vid A
      const arcR = 28;
      const arcEndX = A.x + arcR * Math.cos(angleARad);
      const arcEndY = A.y - arcR * Math.sin(angleARad);

      return (
        <div className="my-3 flex justify-center">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-56 w-full max-w-md rounded-xl border border-slate-200 bg-white p-2"
          >
            {/* Parallelltrapets */}
            <polygon
              points={`${A.x.toFixed(1)},${A.y.toFixed(1)} ${B.x.toFixed(1)},${B.y.toFixed(1)} ${C.x.toFixed(1)},${C.y.toFixed(1)} ${D.x.toFixed(1)},${D.y.toFixed(1)}`}
              fill="#eef2ff"
              stroke="#312e81"
              strokeWidth={2.2}
              strokeLinejoin="round"
            />

            {/* Valfri höjdlinje från D rakt ner på AB */}
            {showHeight && (
              <g>
                <line
                  x1={D.x}
                  y1={D.y}
                  x2={D.x}
                  y2={A.y}
                  stroke="#64748b"
                  strokeWidth={1.6}
                  strokeDasharray="4 3"
                />
                <rect
                  x={D.x}
                  y={A.y - 9}
                  width={9}
                  height={9}
                  fill="none"
                  stroke="#64748b"
                  strokeWidth={1.2}
                />
                <text
                  x={D.x + 8}
                  y={(D.y + A.y) / 2 + 4}
                  fontSize="11.5"
                  fontWeight="bold"
                  fill="#475569"
                >
                  {heightLabel}
                </text>
              </g>
            )}

            {/* Valfri diagonal */}
            {diagP1 && diagP2 && (
              <g>
                <line
                  x1={diagP1.x}
                  y1={diagP1.y}
                  x2={diagP2.x}
                  y2={diagP2.y}
                  stroke="#4f46e5"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                />
                {diagLabel && (
                  <text
                    x={(diagP1.x + diagP2.x) / 2 + 8}
                    y={(diagP1.y + diagP2.y) / 2 - 6}
                    fontSize="12.5"
                    fontWeight="bold"
                    fill="#4f46e5"
                    stroke="#eef2ff"
                    strokeWidth={3.5}
                    strokeLinejoin="round"
                    style={{ paintOrder: 'stroke' }}
                  >
                    {diagLabel}
                  </text>
                )}
              </g>
            )}

            {/* Vinkelbåge vid A */}
            <path
              d={`M ${(A.x + arcR).toFixed(1)} ${A.y.toFixed(1)} A ${arcR} ${arcR} 0 0 0 ${arcEndX.toFixed(1)} ${arcEndY.toFixed(1)}`}
              fill="none"
              stroke="#4f46e5"
              strokeWidth={1.8}
            />
            <text
              x={A.x + arcR + 10}
              y={A.y - 11}
              fontSize="11.5"
              fontWeight="bold"
              fill="#4f46e5"
            >
              {angleADeg}°
            </text>

            {/* Hörnetiketter */}
            <text x={A.x - 14} y={A.y + 8} fontSize="13" fontWeight="bold" fill="#1e1b4b">
              {vA}
            </text>
            <text x={B.x + 8} y={B.y + 8} fontSize="13" fontWeight="bold" fill="#1e1b4b">
              {vB}
            </text>
            <text x={C.x + 8} y={C.y - 6} fontSize="13" fontWeight="bold" fill="#1e1b4b">
              {vC}
            </text>
            <text x={D.x - 14} y={D.y - 6} fontSize="13" fontWeight="bold" fill="#1e1b4b">
              {vD}
            </text>

            {/* Sidetiketter */}
            <text
              x={(A.x + B.x) / 2}
              y={A.y + 20}
              textAnchor="middle"
              fontSize="12"
              fontWeight="bold"
              fill="#1e293b"
            >
              {sideLabels.base ?? sideLabels.bottom ?? sideLabels.a ?? `${String(a).replace('.', ',')} cm`}
            </text>
            <text
              x={(D.x + C.x) / 2}
              y={D.y - 11}
              textAnchor="middle"
              fontSize="12"
              fontWeight="bold"
              fill="#1e293b"
            >
              {sideLabels.top ?? sideLabels.b ?? `${String(b).replace('.', ',')} cm`}
            </text>
            <text
              x={(A.x + D.x) / 2 - 12}
              y={(A.y + D.y) / 2 + 4}
              textAnchor="end"
              fontSize="12"
              fontWeight="bold"
              fill="#1e293b"
            >
              {sideLabels.leftSide ?? sideLabels.left ?? sideLabels.c ?? `${String(leftSide).replace('.', ',')} cm`}
            </text>
          </svg>
        </div>
      );
    }
  
    return null;
  }
  
  
  export function PromptContent({
    prompt,
    className = 'text-[15px] leading-relaxed text-slate-900',
  }: {
    prompt: string;
    className?: string;
  }) {
    const segments = useMemo(() => {
      if (!prompt) return [];
      const out: Array<{ kind: 'text' | 'figure' | 'svg'; content: string }> = [];
      const regex =
        /```figur(?:e)?[ \t]*\r?\n([\s\S]*?)```|```(?:json)?[ \t]*\r?\n(\{[\s\S]*?\})\s*```|```svg[ \t]*\r?\n([\s\S]*?)```|(<svg\b[\s\S]*?<\/svg>)/gi;
      let lastIndex = 0;
      let match: RegExpExecArray | null;
  
      while ((match = regex.exec(prompt)) !== null) {
        if (match.index > lastIndex) {
          out.push({
            kind: 'text',
            content: prompt.slice(lastIndex, match.index).trim(),
          });
        }
  
        if (match[1] !== undefined) {
          out.push({ kind: 'figure', content: match[1].trim() });
        } else if (match[2] !== undefined) {
          out.push({ kind: 'figure', content: match[2].trim() });
        } else if (match[3] !== undefined) {
          out.push({ kind: 'svg', content: match[3].trim() });
        } else if (match[4] !== undefined) {
          out.push({ kind: 'svg', content: match[4].trim() });
        }
  
        lastIndex = regex.lastIndex;
      }
  
      if (lastIndex < prompt.length) {
        out.push({ kind: 'text', content: prompt.slice(lastIndex).trim() });
      }
      return out;
    }, [prompt]);
  
    return (
      <div className={`space-y-2 ${className}`}>
        {segments.map((seg, i) => {
          if (seg.kind === 'figure') {
            return (
              <FigureBlock
                key={i}
                rawJson={seg.content}
                fullPrompt={prompt}
              />
            );
          }
          if (seg.kind === 'svg') {
            return <RawSvgBlock key={i} rawSvg={seg.content} />;
          }
          return <MathText key={i} text={seg.content} />;
        })}
      </div>
    );
  }
  
  export function CheckboxOptionsGrid({
    options = [],
    columns = 1,
    selectedValues = [],
    onToggle,
    disabled = false,
    status = 'idle',
  }: {
    options: CheckboxOption[];
    columns: 1 | 2;
    selectedValues: string[];
    onToggle: (value: string) => void;
    disabled?: boolean;
    status?: 'idle' | 'correct' | 'wrong';
  }) {
    return (
      <div
        role="group"
        aria-label="Svarsalternativ"
        className={`my-3 grid gap-2.5 ${
          columns === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {options.map((opt) => {
          const isChecked = selectedValues.includes(opt.value);
  
          let cardStyle =
            'border-slate-200 bg-white text-slate-900 hover:border-indigo-300 hover:bg-indigo-50/40';
          if (disabled) {
            cardStyle = isChecked
              ? 'border-indigo-300 bg-indigo-50/60 text-slate-900 cursor-default'
              : 'border-slate-200 bg-slate-50/60 text-slate-800 cursor-default';
          } else if (isChecked && status === 'correct') {
            cardStyle =
              'border-emerald-400 bg-emerald-50/80 text-emerald-950 ring-1 ring-emerald-400/40';
          } else if (isChecked && status === 'wrong') {
            cardStyle =
              'border-rose-300 bg-rose-50/60 text-rose-950 ring-1 ring-rose-300/40';
          } else if (isChecked) {
            cardStyle =
              'border-indigo-500 bg-indigo-50/80 text-indigo-950 ring-1 ring-indigo-500/30';
          }
  
          return (
            <button
              key={opt.id}
              type="button"
              role="checkbox"
              aria-checked={isChecked}
              disabled={disabled}
              onClick={() => onToggle?.(opt.value)}
              className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-[15px] shadow-2xs transition ${cardStyle}`}
            >
              {isChecked ? (
                <CheckSquare
                  className={`h-4 w-4 shrink-0 ${
                    status === 'correct'
                      ? 'text-emerald-600'
                      : status === 'wrong'
                        ? 'text-rose-600'
                        : 'text-indigo-600'
                  }`}
                />
              ) : (
                <Square className="h-4 w-4 shrink-0 text-slate-400" />
              )}
              <MathText text={opt.label} inline className="leading-snug" />
            </button>
          );
        })}
      </div>
    );
  }