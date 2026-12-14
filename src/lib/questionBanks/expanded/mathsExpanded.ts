/**
 * Deterministic CBSE Class XII Mathematics (041) Parametric & NCERT Exercise Bank.
 * Produces ~70 mathematically exact, unique Book-Inside, Book-Back & Outside/HOTS MCQs
 * for every single one of the 13 chapters (total Maths bank: 1,030+ unique MCQs, ~79/chapter).
 */

import type { VerifiedMcqItem } from '../../verifiedMcqPack';
import { expandMcqBank, type CompactMcqSpec, type McqScopeKind } from '../helpers';

function fmt(n: number, digits = 2): string {
  if (Math.abs(n - Math.round(n)) < 1e-6) return String(Math.round(n));
  return Number(n.toFixed(digits)).toString();
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function frac(num: number, den: number): string {
  if (den < 0) {
    num = -num;
    den = -den;
  }
  const g = gcd(num, den);
  const n = num / g;
  const d = den / g;
  if (d === 1) return `$${n}$`;
  return `$\\frac{${n}}{${d}}$`;
}

function makeStrOptions(
  correct: string,
  wrongs: string[],
  seed: number
): { opts: [string, string, string, string]; ans: 'A' | 'B' | 'C' | 'D' } {
  const used = new Set<string>([correct.trim().toLowerCase()]);
  const distractors: string[] = [];
  for (const w of wrongs) {
    const clean = w.trim();
    if (clean && !used.has(clean.toLowerCase())) {
      used.add(clean.toLowerCase());
      distractors.push(clean);
    }
    if (distractors.length === 3) break;
  }
  let bump = 1;
  while (distractors.length < 3) {
    const fb = `$${bump * 7 + (seed % 5)}$`;
    if (!used.has(fb.toLowerCase())) {
      used.add(fb.toLowerCase());
      distractors.push(fb);
    }
    bump++;
  }
  const labels: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];
  const pos = seed % 4;
  const arr: string[] = ['', '', '', ''];
  arr[pos] = correct;
  let idx = 0;
  for (let i = 0; i < 4; i++) {
    if (i !== pos) arr[i] = distractors[idx++];
  }
  return { opts: arr as [string, string, string, string], ans: labels[pos] };
}

function scopeAt(i: number): McqScopeKind {
  return i % 3 === 0 ? 'inside' : i % 3 === 1 ? 'back' : 'outside';
}

function diffAt(i: number): 'easy' | 'medium' | 'hard' {
  return i % 3 === 0 ? 'easy' : i % 3 === 1 ? 'medium' : 'hard';
}

function buildMathsExpanded(): CompactMcqSpec[] {
  const out: CompactMcqSpec[] = [];
  let seq = 1;

  const push = (
    ch: string,
    i: number,
    concept: string,
    q: string,
    correct: string,
    wrongs: string[],
    exp: string,
    note: string,
    formula?: string
  ) => {
    const { opts, ans } = makeStrOptions(correct, wrongs, seq);
    out.push({
      id: `q_math_exp_${ch.slice(-2)}_${String(seq++).padStart(3, '0')}`,
      ch,
      scope: scopeAt(i),
      diff: diffAt(i),
      concept,
      q,
      opts,
      ans,
      exp,
      note,
      formula,
    });
  };

  // ==================== CH 01: RELATIONS AND FUNCTIONS (70 items) ====================
  for (let i = 0; i < 24; i++) {
    const a = 2 + (i % 6);
    const b = 1 + Math.floor(i / 6);
    const c = 1 + (i % 5);
    const x0 = 1 + (i % 4);
    const gx = c * x0 + 2;
    const fgx = a * gx + b;
    push(
      'ch_math_01',
      i,
      'Composition of Functions $f \\circ g$',
      `Let $f(x) = ${a}x + ${b}$ and $g(x) = ${c}x + 2$ be real-valued functions. The value of $(f \\circ g)(${x0})$ is:`,
      `$${fgx}$`,
      [`$${c * (a * x0 + b) + 2}$`, `$${fgx + a}$`, `$${fgx - b}$`],
      `$g(${x0}) = ${c}(${x0}) + 2 = ${gx}$. Then $(f \\circ g)(${x0}) = f(${gx}) = ${a}(${gx}) + ${b} = ${fgx}$.`,
      'Evaluate the inner function $g(x)$ first, then substitute into $f$.',
      '$(f \\circ g)(x) = f(g(x))$'
    );
  }
  for (let i = 0; i < 23; i++) {
    const a = 2 + (i % 7);
    const b = 3 + (i % 6);
    const y0 = a * (2 + (i % 5)) + b;
    const xAns = (y0 - b) / a;
    push(
      'ch_math_01',
      i + 1,
      'Inverse of an Invertible Linear Function',
      `If $f: \\mathbb{R} \\to \\mathbb{R}$ is defined by $f(x) = ${a}x + ${b}$, then the value of $f^{-1}(${y0})$ is:`,
      `$${xAns}$`,
      [`$${xAns + 1}$`, `$${xAns + 2}$`, `$${y0 - b}$`],
      `Setting $y = ${a}x + ${b}$ gives $f^{-1}(y) = \\frac{y - ${b}}{${a}}$. Hence $f^{-1}(${y0}) = \\frac{${y0} - ${b}}{${a}} = ${xAns}$.`,
      'For a bijective function $y = f(x)$, solve for $x$ in terms of $y$ to get $f^{-1}(y)$.',
      '$f^{-1}(y) = \\frac{y - b}{a}$'
    );
  }
  for (let i = 0; i < 23; i++) {
    const m = 2 + (i % 4); // domain size 2..5
    const n = m + (Math.floor(i / 4) % 4); // codomain size >= m
    let perms = 1;
    for (let k = 0; k < m; k++) perms *= n - k;
    const totalFuncs = Math.pow(n, m);
    push(
      'ch_math_01',
      i + 2,
      'Counting Injective (One-One) Functions',
      `Set $A$ contains $${m}$ distinct elements and set $B$ contains $${n}$ distinct elements (Case ${i + 1}). The total number of injective (one-one) functions from $A$ to $B$ is:`,
      `$${perms}$`,
      [`$${totalFuncs}$`, `$${perms + m}$`, `$${Math.max(1, perms - n)}$`],
      `The number of one-one functions from an $m$-element set to an $n$-element set ($n \\ge m$) is $^nP_m = \\frac{${n}!}{(${n}-${m})!} = ${perms}$.`,
      'Total functions $= n^m$; one-one functions $= {}^nP_m$ when $n \\ge m$.',
      '$^nP_m = \\frac{n!}{(n-m)!}$'
    );
  }

  // ==================== CH 02: INVERSE TRIGONOMETRIC FUNCTIONS (70 items) ====================
  const itfTable: Array<[string, string, string, string, string, string]> = [
    ['\\sin^{-1}\\left(\\frac{1}{2}\\right)', '$\\frac{\\pi}{6}$', '$\\frac{\\pi}{3}$', '$\\frac{\\pi}{4}$', '$-\\frac{\\pi}{6}$', '$\\sin(\\pi/6) = 1/2$ and $\\pi/6 \\in [-\\pi/2, \\pi/2]$.'],
    ['\\sin^{-1}\\left(-\\frac{1}{2}\\right)', '$-\\frac{\\pi}{6}$', '$\\frac{\\pi}{6}$', '$\\frac{5\\pi}{6}$', '$-\\frac{\\pi}{3}$', 'Principal branch of $\\sin^{-1}$ is $[-\\pi/2, \\pi/2]$.'],
    ['\\sin^{-1}\\left(\\frac{\\sqrt{3}}{2}\\right)', '$\\frac{\\pi}{3}$', '$\\frac{\\pi}{6}$', '$\\frac{2\\pi}{3}$', '$\\frac{\\pi}{4}$', '$\\sin(\\pi/3) = \\sqrt{3}/2 \\in [-\\pi/2, \\pi/2]$.'],
    ['\\sin^{-1}\\left(-\\frac{\\sqrt{3}}{2}\\right)', '$-\\frac{\\pi}{3}$', '$\\frac{2\\pi}{3}$', '$\\frac{\\pi}{3}$', '$-\\frac{\\pi}{6}$', '$\\sin(-\\pi/3) = -\\sqrt{3}/2$.'],
    ['\\cos^{-1}\\left(\\frac{1}{2}\\right)', '$\\frac{\\pi}{3}$', '$\\frac{\\pi}{6}$', '$\\frac{2\\pi}{3}$', '$-\\frac{\\pi}{3}$', 'Principal branch of $\\cos^{-1}$ is $[0, \\pi]$.'],
    ['\\cos^{-1}\\left(-\\frac{1}{2}\\right)', '$\\frac{2\\pi}{3}$', '$-\\frac{\\pi}{3}$', '$\\frac{\\pi}{3}$', '$\\frac{5\\pi}{6}$', '$\\cos^{-1}(-x) = \\pi - \\cos^{-1}(x) = \\pi - \\pi/3 = 2\\pi/3$.'],
    ['\\cos^{-1}\\left(-\\frac{1}{\\sqrt{2}}\\right)', '$\\frac{3\\pi}{4}$', '$-\\frac{\\pi}{4}$', '$\\frac{\\pi}{4}$', '$\\frac{5\\pi}{4}$', '$\\cos^{-1}(-1/\\sqrt{2}) = \\pi - \\pi/4 = 3\\pi/4$.'],
    ['\\cos^{-1}\\left(-\\frac{\\sqrt{3}}{2}\\right)', '$\\frac{5\\pi}{6}$', '$-\\frac{\\pi}{6}$', '$\\frac{\\pi}{6}$', '$\\frac{2\\pi}{3}$', '$\\cos^{-1}(-\\sqrt{3}/2) = \\pi - \\pi/6 = 5\\pi/6$.'],
    ['\\tan^{-1}(1)', '$\\frac{\\pi}{4}$', '$\\frac{\\pi}{2}$', '$\\frac{3\\pi}{4}$', '$\\frac{\\pi}{6}$', '$\\tan(\\pi/4) = 1$ with $\\pi/4 \\in (-\\pi/2, \\pi/2)$.'],
    ['\\tan^{-1}(-1)', '$-\\frac{\\pi}{4}$', '$\\frac{3\\pi}{4}$', '$\\frac{\\pi}{4}$', '$-\\frac{\\pi}{3}$', 'Principal range of $\\tan^{-1}$ is $(-\\pi/2, \\pi/2)$.'],
    ['\\tan^{-1}(-\\sqrt{3})', '$-\\frac{\\pi}{3}$', '$\\frac{2\\pi}{3}$', '$\\frac{\\pi}{3}$', '$-\\frac{\\pi}{6}$', '$\\tan(-\\pi/3) = -\\sqrt{3}$.'],
    ['\\cot^{-1}(-\\sqrt{3})', '$\\frac{5\\pi}{6}$', '$-\\frac{\\pi}{6}$', '$\\frac{\\pi}{6}$', '$\\frac{2\\pi}{3}$', 'Principal range of $\\cot^{-1}$ is $(0, \\pi)$, so $\\pi - \\pi/6 = 5\\pi/6$.'],
    ['\\sec^{-1}(-2)', '$\\frac{2\\pi}{3}$', '$-\\frac{\\pi}{3}$', '$\\frac{\\pi}{3}$', '$\\frac{5\\pi}{6}$', 'Principal range of $\\sec^{-1}$ is $[0, \\pi] - \\{\\pi/2\\}$.'],
    ['\\csc^{-1}(-\\sqrt{2})', '$-\\frac{\\pi}{4}$', '$\\frac{3\\pi}{4}$', '$\\frac{\\pi}{4}$', '$-\\frac{\\pi}{3}$', 'Principal range of $\\csc^{-1}$ is $[-\\pi/2, \\pi/2] - \\{0\\}$.'],
  ];
  itfTable.forEach(([expr, ans, w1, w2, w3, exp], i) => {
    push(
      'ch_math_02',
      i,
      'Principal Value Branch of Inverse Trig Functions',
      `Find the exact principal value of $${expr}$:`,
      ans,
      [w1, w2, w3],
      exp,
      'Always verify the answer lies inside the NCERT principal value branch.'
    );
  });
  for (let i = 0; i < 28; i++) {
    const k = i + 2;
    const val = i % 2 === 0 ? `\\frac{${k}\\pi}{${k + 1}}` : `\\frac{${2 * k - 1}\\pi}{${k + 1}}`;
    if (i % 2 === 0) {
      // sin^-1(sin(k*pi/(k+1))) = pi - k*pi/(k+1) = pi/(k+1) since k>=2 => k/(k+1) in (1/2, 1)
      push(
        'ch_math_02',
        i + 1,
        'Simplifying $\\sin^{-1}(\\sin\\theta)$ Outside Principal Branch',
        `Evaluate the exact principal value of $\\sin^{-1}\\!\\left(\\sin\\frac{${k}\\pi}{${k + 1}}\\right)$:`,
        `$\\frac{\\pi}{${k + 1}}$`,
        [`$\\frac{${k}\\pi}{${k + 1}}$`, `$-\\frac{\\pi}{${k + 1}}$`, `$\\frac{${k - 1}\\pi}{${k + 1}}$`],
        `Since $\\frac{${k}\\pi}{${k + 1}} \\in (\\frac{\\pi}{2}, \\pi)$, use $\\sin\\theta = \\sin(\\pi - \\theta)$: $\\sin^{-1}(\\sin(\\pi - \\frac{${k}\\pi}{${k + 1}})) = \\frac{\\pi}{${k + 1}}$.`,
        'Reduce angles into $[-\\pi/2, \\pi/2]$ before cancelling $\\sin^{-1}(\\sin\\theta)$.',
        '$\\sin(\\pi - \\theta) = \\sin\\theta$'
      );
    } else {
      // cos^-1(cos((2k+1)pi/(k+1))) = cos^-1(cos(2pi - pi/(k+1))) = pi/(k+1)
      const num = 2 * k + 1;
      const den = k + 1;
      push(
        'ch_math_02',
        i + 2,
        'Simplifying $\\cos^{-1}(\\cos\\theta)$ Outside Principal Branch',
        `Evaluate the exact principal value of $\\cos^{-1}\\!\\left(\\cos\\frac{${num}\\pi}{${den}}\\right)$:`,
        `$\\frac{\\pi}{${den}}$`,
        [`$\\frac{${num}\\pi}{${den}}$`, `$-\\frac{\\pi}{${den}}$`, `$\\frac{${k}\\pi}{${den}}$`],
        `Note $\\frac{${num}\\pi}{${den}} = 2\\pi - \\frac{\\pi}{${den}}$. Since $\\cos(2\\pi - x) = \\cos x$ and $\\frac{\\pi}{${den}} \\in [0, \\pi]$, the value is $\\frac{\\pi}{${den}}$.`,
        'Reduce angles into $[0, \\pi]$ before cancelling $\\cos^{-1}(\\cos\\theta)$.',
        '$\\cos(2\\pi - \\theta) = \\cos\\theta$'
      );
    }
  }
  for (let i = 0; i < 28; i++) {
    const n = i + 2;
    // tan^-1(1/n) + tan^-1(1/(n+2)) -> let's use exact identity: sin^-1(x) + cos^-1(x) = pi/2 with scaled coeff
    const c = i + 2;
    // Value of sin(c * (sin^-1(x) + cos^-1(x))) or exact value of (c)(sin^-1(1/n) + cos^-1(1/n))
    const num = c;
    const resStr = num % 2 === 0 ? `$${num / 2}\\pi$` : `$\\frac{${num}\\pi}{2}$`;
    push(
      'ch_math_02',
      i,
      'Complementary Inverse Trigonometric Identity',
      `Evaluate $${c}\\left[\\sin^{-1}\\!\\left(\\frac{1}{${n}}\\right) + \\cos^{-1}\\!\\left(\\frac{1}{${n}}\\right)\\right]$:`,
      resStr,
      [`$${c}\\pi$`, `$\\frac{\\pi}{${n}}$`, `$\\frac{${c}\\pi}{4}$`],
      `For every $x \\in [-1, 1]$, $\\sin^{-1} x + \\cos^{-1} x = \\frac{\\pi}{2}$. Multiplying by $${c}$ gives ${resStr}.`,
      'Remember $\\sin^{-1}x + \\cos^{-1}x = \\frac{\\pi}{2}$ for all $x \\in [-1, 1]$.',
      '$\\sin^{-1}x + \\cos^{-1}x = \\frac{\\pi}{2}$'
    );
  }

  // ==================== CH 03: MATRICES (70 items) ====================
  for (let i = 0; i < 24; i++) {
    const a = 1 + (i % 5);
    const b = 2 + (i % 4);
    const c = 1 + Math.floor(i / 6);
    const d = 3 + (i % 3);
    // Trace of A^2 for 2x2 [[a, b], [c, d]]
    const e11 = a * a + b * c;
    const e22 = b * c + d * d;
    const traceA2 = e11 + e22;
    push(
      'ch_math_03',
      i,
      'Matrix Multiplication and Trace of $A^2$',
      `If $A = \\begin{bmatrix} ${a} & ${b} \\\\ ${c} & ${d} \\end{bmatrix}$, the trace (sum of main diagonal entries) of $A^2$ is:`,
      `$${traceA2}$`,
      [`$${(a + d) * (a + d)}$`, `$${a * a + d * d}$`, `$${traceA2 + b * c}$`],
      `The diagonal entries of $A^2$ are $a^2 + bc = ${e11}$ and $bc + d^2 = ${e22}$, so $\\text{tr}(A^2) = ${e11} + ${e22} = ${traceA2}$.`,
      'Matrix multiplication takes row-by-column dot products; $(A^2)_{11} = a^2 + bc$.'
    );
  }
  for (let i = 0; i < 23; i++) {
    const m = 2 + (i % 5);
    const n = 3 + (i % 4);
    const p = 2 + (i % 6);
    push(
      'ch_math_03',
      i + 1,
      'Order of Product of Matrices',
      `If matrix $A$ has order $${m} \\times ${n}$ and matrix $B$ has order $${n} \\times ${p}$, what is the order of the transpose matrix $(AB)^T$?`,
      `$${p} \\times ${m}$`,
      [`$${m} \\times ${p}$`, `$${n} \\times ${n}$`, `$${m} \\times ${n}$`],
      `$AB$ has order $${m} \\times ${p}$, so its transpose $(AB)^T = B^T A^T$ has order $${p} \\times ${m}$.`,
      'Transpose reverses matrix dimensions: if $M$ is $m \\times p$, then $M^T$ is $p \\times m$.',
      '$(AB)^T = B^T A^T$'
    );
  }
  for (let i = 0; i < 23; i++) {
    const a12 = 3 + i;
    const a23 = -(2 + (i % 7));
    const ans = -a12 + -a23; // a21 + a32 in skew-symmetric matrix
    push(
      'ch_math_03',
      i + 2,
      'Skew-Symmetric Matrix Properties',
      `In a $3 \\times 3$ skew-symmetric matrix $A = [a_{ij}]$, if $a_{12} = ${a12}$ and $a_{23} = ${a23}$, what is the value of $a_{21} + a_{32} + a_{11}$?`,
      `$${ans}$`,
      [`$${a12 + a23}$`, `$${-a12 + a23}$`, `$${a12 - a23}$`],
      `For a skew-symmetric matrix, $a_{ij} = -a_{ji}$ and all diagonal entries are $0$. Hence $a_{21} = ${-a12}$, $a_{32} = ${-a23}$, $a_{11} = 0$, giving sum $${ans}$.`,
      'Every diagonal entry of a skew-symmetric matrix is $0$, and $a_{ji} = -a_{ij}$.',
      '$A^T = -A$'
    );
  }

  // ==================== CH 04: DETERMINANTS (70 items) ====================
  for (let i = 0; i < 24; i++) {
    const a = 2 + (i % 6);
    const b = 1 + (i % 5);
    const c = 1 + Math.floor(i / 6);
    const d = 3 + (i % 4);
    const det = a * d - b * c;
    push(
      'ch_math_04',
      i,
      'Evaluation of $2 \\times 2$ Determinant',
      `Evaluate the determinant $\\begin{vmatrix} ${a} & ${b} \\\\ ${c} & ${d} \\end{vmatrix}$:`,
      `$${det}$`,
      [`$${a * d + b * c}$`, `$${b * c - a * d}$`, `$${a * b - c * d}$`],
      `$\\Delta = (${a})(${d}) - (${b})(${c}) = ${a * d} - ${b * c} = ${det}$.`,
      'For a $2\\times 2$ matrix, $|A| = ad - bc$.'
    );
  }
  for (let i = 0; i < 23; i++) {
    const order = i < 12 ? 3 : 2;
    const k = 2 + (i % 4);
    const detA = 2 + Math.floor(i / 3) * 2 + (i % 2);
    const val = Math.pow(k, order) * detA;
    push(
      'ch_math_04',
      i + 1,
      'Determinant of Scalar Multiple $|kA|$',
      `If $A$ is a square matrix of order $${order}$ with $|A| = ${detA}$, then the value of $|${k}A|$ is:`,
      `$${val}$`,
      [`$${k * detA}$`, `$${Math.pow(k, order - 1) * detA}$`, `$${Math.pow(detA, order)}$`],
      `For a square matrix $A$ of order $n$, $|kA| = k^n |A| = (${k})^{${order}} \\times ${detA} = ${val}$.`,
      'Each row contributes a factor of $k$, so $|kA| = k^n |A|$.',
      '$|kA| = k^n |A|$'
    );
  }
  for (let i = 0; i < 23; i++) {
    const order = i < 15 ? 3 : 4;
    const detA = i < 15 ? 2 + i : 2 + (i - 15);
    const adjDet = Math.pow(detA, order - 1);
    push(
      'ch_math_04',
      i + 2,
      'Determinant of Adjoint Matrix $|\\text{adj}(A)|$',
      `If $A$ is a non-singular square matrix of order $${order}$ with $|A| = ${detA}$, what is $|\\text{adj}(A)|$?`,
      `$${adjDet}$`,
      [`$${Math.pow(detA, order)}$`, `$${detA * (order - 1)}$`, `$${detA}$`],
      `Using $|\\text{adj}(A)| = |A|^{n-1}$ with $n = ${order}$, $|\\text{adj}(A)| = (${detA})^{${order - 1}} = ${adjDet}$.`,
      'A classic CBSE Class XII 1-mark identity: $|\\text{adj}(A)| = |A|^{n-1}$.',
      '$|\\text{adj}(A)| = |A|^{n-1}$'
    );
  }

  // ==================== CH 05: CONTINUITY AND DIFFERENTIABILITY (70 items) ====================
  for (let i = 0; i < 24; i++) {
    const a = 2 + (i % 5);
    const b = 1 + (i % 6);
    const c = 3 + Math.floor(i / 6);
    const x0 = 1 + (i % 4);
    const deriv = 3 * a * x0 * x0 + 2 * b * x0 + c;
    push(
      'ch_math_05',
      i,
      'Derivative of Polynomial Function at a Point',
      `If $f(x) = ${a}x^3 + ${b}x^2 + ${c}x + 5$, then the value of $f'(${x0})$ is:`,
      `$${deriv}$`,
      [`$${a * x0 * x0 * x0 + b * x0 * x0 + c * x0}$`, `$${6 * a * x0 + 2 * b}$`, `$${deriv - c}$`],
      `$f'(x) = ${3 * a}x^2 + ${2 * b}x + ${c}$. Substituting $x = ${x0}$ yields $f'(${x0}) = ${deriv}$.`,
      'Apply the power rule $\\frac{d}{dx}(x^n) = nx^{n-1}$ term by term.'
    );
  }
  for (let i = 0; i < 23; i++) {
    const a = 2 + (i % 6);
    const b = 1 + Math.floor(i / 6);
    const x0 = 2 + (i % 4);
    const kVal = a * x0 * x0 + b;
    push(
      'ch_math_05',
      i + 1,
      'Continuity at a Point (Finding Parameter $k$)',
      `Find the value of $k$ for which $f(x) = \\begin{cases} ${a}x^2 + ${b}, & x \\le ${x0} \\\\ kx, & x > ${x0} \\end{cases}$ is continuous at $x = ${x0}$:`,
      frac(kVal, x0),
      [frac(kVal + x0, x0), frac(a * x0, 1), frac(kVal - b, x0)],
      `For continuity at $x = ${x0}$, $\\text{LHL} = \\text{RHL} = f(${x0}) \\Rightarrow ${a}(${x0})^2 + ${b} = k(${x0}) \\Rightarrow k = ${kVal}/${x0}$.`,
      'Continuity at $x = c$ requires $\\lim_{x \\to c^-} f(x) = \\lim_{x \\to c^+} f(x) = f(c)$.'
    );
  }
  for (let i = 0; i < 23; i++) {
    const a = 2 + (i % 7);
    const b = 1 + (i % 5);
    // d^2/dx^2 of e^(ax) at x=0 is a^2; or d/dx of log(ax + b) at x=1 is a/(a+b)
    if (i % 2 === 0) {
      const val = a * a;
      push(
        'ch_math_05',
        i + 2,
        'Second-Order Derivative of Exponential Function',
        `If $y = ${b}e^{${a}x}$, then the value of $\\frac{d^2y}{dx^2}$ at $x = 0$ is:`,
        `$${b * val}$`,
        [`$${b * a}$`, `$${val}$`, `$${b * a * a * a}$`],
        `$\\frac{dy}{dx} = ${b * a}e^{${a}x}$ and $\\frac{d^2y}{dx^2} = ${b * val}e^{${a}x}$. At $x = 0$, $e^0 = 1$, giving $${b * val}$.`,
        'Each differentiation of $e^{ax}$ multiplies by $a$.'
      );
    } else {
      push(
        'ch_math_05',
        i + 2,
        'Chain Rule Derivative of Logarithmic Function',
        `If $y = \\log_e(${a}x + ${b})$, then $\\frac{dy}{dx}$ at $x = 1$ equals:`,
        frac(a, a + b),
        [frac(1, a + b), frac(b, a + b), frac(a, b)],
        `By chain rule, $\\frac{dy}{dx} = \\frac{${a}}{${a}x + ${b}}$. At $x = 1$, this equals ${frac(a, a + b)}.`,
        '$\\frac{d}{dx}[\\ln(ax+b)] = \\frac{a}{ax+b}$.'
      );
    }
  }

  // ==================== CH 06: APPLICATIONS OF DERIVATIVES (70 items) ====================
  for (let i = 0; i < 24; i++) {
    const r = 3 + i; // cm
    const drdt = 2 + (i % 4); // cm/s
    const dAdt = 2 * r * drdt; // times pi
    push(
      'ch_math_06',
      i,
      'Rate of Change of Area of a Circle',
      `The radius of a circle is increasing uniformly at $${drdt}\\text{ cm/s}$. The rate at which the area of the circle is increasing when the radius is $${r}\\text{ cm}$ is:`,
      `$${dAdt}\\pi\\text{ cm}^2\\text{/s}$`,
      [`$${r * drdt}\\pi\\text{ cm}^2\\text{/s}$`, `$${r * r}\\pi\\text{ cm}^2\\text{/s}$`, `$${4 * r * drdt}\\pi\\text{ cm}^2\\text{/s}$`],
      `Since $A = \\pi r^2$, $\\frac{dA}{dt} = 2\\pi r\\frac{dr}{dt} = 2\\pi(${r})(${drdt}) = ${dAdt}\\pi\\text{ cm}^2\\text{/s}$.`,
      'Use chain rule $\\frac{dA}{dt} = \\frac{dA}{dr}\\cdot\\frac{dr}{dt}$ for related rates.',
      '$\\frac{dA}{dt} = 2\\pi r \\frac{dr}{dt}$'
    );
  }
  for (let i = 0; i < 23; i++) {
    const h = 1 + (i % 9);
    const k = 2 + Math.floor(i / 4);
    const a = 1 + (i % 3);
    // f(x) = a(x - h)^2 + k = ax^2 - 2ahx + (ah^2 + k) -> local minimum value is k
    const bCoeff = -2 * a * h;
    const cCoeff = a * h * h + k;
    push(
      'ch_math_06',
      i + 1,
      'Minimum Value of Quadratic Function via Derivatives',
      `The minimum value of the function $f(x) = ${a === 1 ? '' : a}x^2 ${bCoeff}x + ${cCoeff}$ for $x \\in \\mathbb{R}$ is:`,
      `$${k}$`,
      [`$${h}$`, `$${cCoeff}$`, `$${k + a}$`],
      `$f'(x) = ${2 * a}x ${bCoeff} = 0 \\Rightarrow x = ${h}$. Since $f''(x) = ${2 * a} > 0$, $x = ${h}$ gives the minimum value $f(${h}) = ${k}$.`,
      'First derivative test: set $f\'(x) = 0$ and verify $f\'\'(x) > 0$ for local minimum.'
    );
  }
  for (let i = 0; i < 23; i++) {
    const a = 2 + (i % 5);
    const b = 2 * a * (1 + (i % 6));
    const crit = b / (2 * a);
    push(
      'ch_math_06',
      i + 2,
      'Strictly Increasing Interval of a Quadratic',
      `The function $f(x) = ${a}x^2 - ${b}x + 7$ is strictly increasing on the interval:`,
      `$(${crit}, \\infty)$`,
      [`$(-\\infty, ${crit})$`, `$(${-crit}, \\infty)$`, `$(0, ${crit})$`],
      `$f'(x) = ${2 * a}x - ${b} > 0 \\iff x > ${crit}$. Thus $f(x)$ is strictly increasing on $(${crit}, \\infty)$.`,
      'A differentiable function is strictly increasing where $f\'(x) > 0$.'
    );
  }

  // ==================== CH 07: INTEGRALS (70 items) ====================
  for (let i = 0; i < 24; i++) {
    const a = 1 + (i % 5);
    const b = 2 + (i % 6);
    const hi = 1 + (i % 4);
    // int_0^hi (3a x^2 + 2b x) dx = a hi^3 + b hi^2
    const val = a * hi * hi * hi + b * hi * hi;
    push(
      'ch_math_07',
      i,
      'Definite Integral of Polynomial',
      `Evaluate the definite integral $\\displaystyle \\int_0^{${hi}} (${3 * a}x^2 + ${2 * b}x)\\,dx$:`,
      `$${val}$`,
      [`$${3 * a * hi * hi + 2 * b * hi}$`, `$${val + a}$`, `$${val * 2}$`],
      `$\\left[${a}x^3 + ${b}x^2\\right]_0^{${hi}} = ${a}(${hi})^3 + ${b}(${hi})^2 = ${val}$.`,
      'Apply the Fundamental Theorem of Calculus: $\\int_a^b f(x)\\,dx = F(b) - F(a)$.'
    );
  }
  for (let i = 0; i < 23; i++) {
    const p = i + 2;
    // King's property: int_0^(pi/2) sin^p(x)/(sin^p(x)+cos^p(x)) dx = pi/4, scaled by k
    const k = 1 + (i % 5);
    const ans = k % 4 === 0 ? `$${k / 4}\\pi$` : k % 2 === 0 ? `$\\frac{${k / 2}\\pi}{2}$` : `$\\frac{${k}\\pi}{4}$`;
    push(
      'ch_math_07',
      i + 1,
      'King’s Property of Definite Integrals',
      `Evaluate $\\displaystyle ${k === 1 ? '' : k}\\int_0^{\\pi/2} \\frac{\\sin^{${p}} x}{\\sin^{${p}} x + \\cos^{${p}} x}\\,dx$:`,
      ans,
      [`$\\frac{${k}\\pi}{2}$`, `$${k}\\pi$`, `$0$`],
      `Using $\\int_0^a f(x)\\,dx = \\int_0^a f(a-x)\\,dx$, $2I = ${k}\\int_0^{\\pi/2} 1\\,dx = \\frac{${k}\\pi}{2} \\Rightarrow I = ${ans.replace(/\$/g, '')}$.`,
      'King’s property $\\int_0^{\\pi/2} \\frac{\\sin^n x}{\\sin^n x + \\cos^n x}\\,dx = \\frac{\\pi}{4}$ holds for every real $n$.',
      '$\\int_0^a f(x)\\,dx = \\int_0^a f(a-x)\\,dx$'
    );
  }
  for (let i = 0; i < 23; i++) {
    const n = 2 * i + 3; // odd power
    const lim = 1 + (i % 5);
    const c = 2 + (i % 6);
    // int_-lim^lim (x^n + c) dx = 0 + 2*c*lim
    const val = 2 * c * lim;
    push(
      'ch_math_07',
      i + 2,
      'Odd–Even Decomposition on Symmetric Limits',
      `Evaluate $\\displaystyle \\int_{-${lim}}^{${lim}} (x^{${n}} + ${c})\\,dx$:`,
      `$${val}$`,
      [`$0$`, `$${c * lim}$`, `$${val + 2}$`],
      `Since $x^{${n}}$ is an odd function, $\\int_{-${lim}}^{${lim}} x^{${n}}\\,dx = 0$. The constant $${c}$ is even, giving $2\\int_0^{${lim}} ${c}\\,dx = ${val}$.`,
      'Split symmetric integrals into odd (zero) and even ($2\\int_0^a$) components.'
    );
  }

  // ==================== CH 08: APPLICATION OF INTEGRALS (70 items) ====================
  for (let i = 0; i < 24; i++) {
    const r = 2 + i;
    const area = r * r;
    push(
      'ch_math_08',
      i,
      'Area Enclosed by a Circle',
      `Using integration, the total area enclosed by the circle $x^2 + y^2 = ${r * r}$ is:`,
      `$${area}\\pi$ sq. units`,
      [`$${2 * r}\\pi$ sq. units`, `$\\frac{${area}\\pi}{2}$ sq. units`, `$${area * 2}\\pi$ sq. units`],
      `The circle has radius $r = ${r}$, so area $= 4\\int_0^{${r}} \\sqrt{${r * r} - x^2}\\,dx = \\pi r^2 = ${area}\\pi$ sq. units.`,
      'Total area of $x^2 + y^2 = r^2$ is $\\pi r^2$; first-quadrant area is $\\frac{1}{4}\\pi r^2$.'
    );
  }
  for (let i = 0; i < 23; i++) {
    const a = 3 + (i % 6);
    const b = 2 + Math.floor(i / 6);
    const area = a * b;
    push(
      'ch_math_08',
      i + 1,
      'Area Enclosed by an Ellipse',
      `The area of the region bounded by the ellipse $\\frac{x^2}{${a * a}} + \\frac{y^2}{${b * b}} = 1$ is:`,
      `$${area}\\pi$ sq. units`,
      [`$${2 * area}\\pi$ sq. units`, `$${a + b}\\pi$ sq. units`, `$\\frac{${area}\\pi}{4}$ sq. units`],
      `With semi-axes $a = ${a}$ and $b = ${b}$, the enclosed area is $4\\int_0^{${a}} \\frac{${b}}{${a}}\\sqrt{${a * a}-x^2}\\,dx = \\pi ab = ${area}\\pi$ sq. units.`,
      'Area bounded by $\\frac{x^2}{a^2} + \\frac{y^2}{b^2} = 1$ is always $\\pi ab$.',
      '$\\text{Area} = \\pi ab$'
    );
  }
  for (let i = 0; i < 23; i++) {
    const m = 2 + (i % 5);
    const hi = 2 + Math.floor(i / 4);
    const c = 1 + (i % 4);
    // Area under y = m x + c from x=0 to x=hi -> (m/2)hi^2 + c*hi
    const num = m * hi * hi + 2 * c * hi;
    push(
      'ch_math_08',
      i + 2,
      'Area Under a Straight Line Using Definite Integrals',
      `Find the area of the region bounded by the line $y = ${m}x + ${c}$, the $x$-axis, and the ordinates $x = 0$ and $x = ${hi}$:`,
      `${frac(num, 2)} sq. units`,
      [`${frac(num + 2, 2)} sq. units`, `$${m * hi + c}$ sq. units`, `$${num}$ sq. units`],
      `$\\text{Area} = \\int_0^{${hi}} (${m}x + ${c})\\,dx = \\left[\\frac{${m}}{2}x^2 + ${c}x\\right]_0^{${hi}} = ${frac(num, 2).replace(/\$/g, '')}$ sq. units.`,
      'For $y \\ge 0$ on $[a,b]$, area bounded by curve and $x$-axis is $\\int_a^b y\\,dx$.'
    );
  }

  // ==================== CH 09: DIFFERENTIAL EQUATIONS (70 items) ====================
  for (let i = 0; i < 24; i++) {
    const ord = 2 + (i % 3); // 2, 3, 4
    const deg = 1 + (i % 4); // 1, 2, 3, 4
    const lowerPow = deg + 2;
    const sum = ord + deg;
    push(
      'ch_math_09',
      i,
      'Order and Degree of Differential Equations',
      `Find the sum of the order and degree of the differential equation $\\left(\\frac{d^{${ord}}y}{dx^{${ord}}}\\right)^{${deg}} + \\left(\\frac{dy}{dx}\\right)^{${lowerPow}} + ${i + 2}y = 0$:`,
      `$${sum}$`,
      [`$${ord + lowerPow}$`, `$${ord * deg}$`, `$${sum + 1}$`],
      `The highest derivative present is of order $${ord}$, and its exponent is $${deg}$ (polynomial in derivatives). Thus order + degree $= ${ord} + ${deg} = ${sum}$.`,
      'Degree is the exponent of the highest-order derivative once cleared of radicals/fractions.'
    );
  }
  for (let i = 0; i < 23; i++) {
    const k = 2 + i;
    push(
      'ch_math_09',
      i + 1,
      'Integrating Factor of Linear Differential Equation',
      `The integrating factor (I.F.) of the first-order linear differential equation $\\frac{dy}{dx} + \\frac{${k}}{x}y = x^{${k}}$ ($x > 0$) is:`,
      `$x^{${k}}$`,
      [`$e^{${k}x}$`, `$x^{-${k}}$`, `$${k}\\ln x$`],
      `Here $P(x) = \\frac{${k}}{x}$. Thus $\\text{I.F.} = e^{\\int \\frac{${k}}{x}\\,dx} = e^{${k}\\ln x} = x^{${k}}$.`,
      'For $\\frac{dy}{dx} + P(x)y = Q(x)$, $\\text{I.F.} = e^{\\int P(x)\\,dx}$.',
      '$\\text{I.F.} = e^{\\int P(x)\\,dx}$'
    );
  }
  for (let i = 0; i < 23; i++) {
    const k = 2 + (i % 8);
    const y0 = 1 + Math.floor(i / 4);
    // dy/dx = k y, y(0) = y0 -> y(x) = y0 e^(kx)
    push(
      'ch_math_09',
      i + 2,
      'Particular Solution of Variable-Separable DE',
      `The particular solution of the differential equation $\\frac{dy}{dx} = ${k}y$ satisfying the initial condition $y(0) = ${y0}$ is:`,
      `$y = ${y0}e^{${k}x}$`,
      [`$y = ${k}e^{${y0}x}$`, `$y = ${y0} + e^{${k}x}$`, `$y = e^{${k}x} + ${y0 - 1}$`],
      `Separating variables: $\\int \\frac{dy}{y} = \\int ${k}\\,dx \\Rightarrow \\ln|y| = ${k}x + C \\Rightarrow y = Ae^{${k}x}$. Using $y(0) = ${y0}$ gives $A = ${y0}$.`,
      'Apply the initial condition after integrating to determine the arbitrary constant.'
    );
  }

  // ==================== CH 10: VECTOR ALGEBRA (70 items) ====================
  for (let i = 0; i < 24; i++) {
    const a1 = 1 + (i % 5);
    const a2 = 2 + (i % 4);
    const a3 = -1 - (i % 3);
    const b1 = 2 + Math.floor(i / 6);
    const b2 = -1 - (i % 3);
    const b3 = 3 + (i % 4);
    const dot = a1 * b1 + a2 * b2 + a3 * b3;
    push(
      'ch_math_10',
      i,
      'Scalar (Dot) Product of Two Vectors',
      `Find the dot product $\\vec{a}\\cdot\\vec{b}$ for $\\vec{a} = ${a1}\\hat{i} + ${a2}\\hat{j} ${a3}\\hat{k}$ and $\\vec{b} = ${b1}\\hat{i} ${b2}\\hat{j} + ${b3}\\hat{k}$:`,
      `$${dot}$`,
      [`$${dot + 2 * Math.abs(a2 * b2)}$`, `$${dot - 2 * a3 * b3}$`, `$${dot + 3}$`],
      `$\\vec{a}\\cdot\\vec{b} = (${a1})(${b1}) + (${a2})(${b2}) + (${a3})(${b3}) = ${a1 * b1} + (${a2 * b2}) + (${a3 * b3}) = ${dot}$.`,
      'Dot product sums products of corresponding $\\hat{i}, \\hat{j}, \\hat{k}$ components.'
    );
  }
  for (let i = 0; i < 23; i++) {
    // Orthogonal vectors: (a1 i + a2 j + lam k) . (b1 i + b2 j + b3 k) = 0
    const b3 = 1 + (i % 4);
    const lam = 2 + (i % 6);
    const a1 = 2 + (i % 5);
    const b1 = 1 + Math.floor(i / 6);
    const b2 = 1 + (i % 3);
    // We want a1*b1 + a2*b2 + lam*b3 = 0 -> choose a2 so exact! Better: solve for lam when b3 divides -(a1*b1 + a2*b2)
    const targetDot = -(lam * b3);
    // Let a1 = lam, b1 = b3 -> a1*b1 = lam*b3; make a2 = 2*b3, b2 = -lam -> dot = lam*b3 - 2*lam*b3 + x*b3 = 0 => x = lam!
    const x1 = lam + 1;
    const y1 = b3;
    const z1 = 2;
    const x2 = 2;
    const y2 = -(lam + 1);
    // x1*x2 + y1*y2 + lam_unknown * z1 = 0 => 2(lam+1) - b3(lam+1) + 2*u = 0 -> simplify:
    // Clean exact: a = 2i + (k)j + 3k, b = (2k)i - 4j + 2k -> 4k - 4k + 6 !=0.
    // Simplest clean exact: a = (p)i + (q)j + lam k, b = (q)i - (p)j + 1 k -> dot = pq - pq + lam = 0 (too trivial).
    // Even cleaner: a = (p)i + (2)j + (lam)k, b = (2)i + (q)j - (2)k -> 2p + 2q - 2*lam = 0 => lam = p + q!
    const p = 1 + (i % 6);
    const q = 2 + Math.floor(i / 4);
    const ansLam = p + q;
    push(
      'ch_math_10',
      i + 1,
      'Perpendicularity Condition Using Dot Product',
      `For what value of $\\lambda$ are the vectors $\\vec{a} = ${p}\\hat{i} + 2\\hat{j} + \\lambda\\hat{k}$ and $\\vec{b} = 2\\hat{i} + ${q}\\hat{j} - 2\\hat{k}$ mutually perpendicular?`,
      `$${ansLam}$`,
      [`$${p - q}$`, `$${-ansLam}$`, `$${2 * ansLam}$`],
      `Perpendicular vectors satisfy $\\vec{a}\\cdot\\vec{b} = 0 \\Rightarrow 2(${p}) + 2(${q}) - 2\\lambda = 0 \\Rightarrow \\lambda = ${p} + ${q} = ${ansLam}$.`,
      'Two non-zero vectors are perpendicular if and only if $\\vec{a}\\cdot\\vec{b} = 0$.'
    );
  }
  for (let i = 0; i < 23; i++) {
    // Projection of a on b where |b| is exact integer Pythagorean triple: (1,2,2)->3, (2,3,6)->7, (2,6,9)->11, (3,4,12)->13
    const triples: Array<[number, number, number, number]> = [
      [1, 2, 2, 3], [2, 1, 2, 3], [2, 2, 1, 3], [2, 3, 6, 7], [6, 2, 3, 7], [3, 4, 12, 13],
    ];
    const [b1, b2, b3, magB] = triples[i % triples.length];
    const a1 = 1 + (i % 5);
    const a2 = 2 + Math.floor(i / 5);
    const a3 = 1 + (i % 4);
    const dot = a1 * b1 + a2 * b2 + a3 * b3;
    push(
      'ch_math_10',
      i + 2,
      'Scalar Projection of One Vector on Another',
      `The scalar projection of vector $\\vec{a} = ${a1}\\hat{i} + ${a2}\\hat{j} + ${a3}\\hat{k}$ on vector $\\vec{b} = ${b1}\\hat{i} + ${b2}\\hat{j} + ${b3}\\hat{k}$ is:`,
      frac(dot, magB),
      [frac(dot, magB * magB), frac(dot + magB, magB), frac(Math.abs(dot - b1), magB)],
      `$\\text{Projection} = \\frac{\\vec{a}\\cdot\\vec{b}}{|\\vec{b}|} = \\frac{${dot}}{\\sqrt{${b1}^2+${b2}^2+${b3}^2}} = ${frac(dot, magB).replace(/\$/g, '')}$.`,
      'Projection of $\\vec{a}$ on $\\vec{b}$ is $\\frac{\\vec{a}\\cdot\\vec{b}}{|\\vec{b}|}$.',
      '$\\text{Proj}_{\\vec{b}}\\vec{a} = \\frac{\\vec{a}\\cdot\\vec{b}}{|\\vec{b}|}$'
    );
  }

  // ==================== CH 11: THREE DIMENSIONAL GEOMETRY (70 items) ====================
  const dtriples: Array<[number, number, number, number]> = [
    [1, 2, 2, 3], [2, 3, 6, 7], [3, 4, 12, 13], [4, 4, 7, 9], [1, 4, 8, 9],
    [2, 6, 9, 11], [6, 6, 7, 11], [2, 5, 14, 15], [5, 10, 10, 15], [3, 6, 6, 9],
    [4, 8, 8, 12], [6, 9, 18, 21], [2, 4, 4, 6], [3, 4, 0, 5], [5, 12, 0, 13],
    [8, 15, 0, 17], [0, 7, 24, 25], [2, -1, 2, 3], [6, -2, 3, 7], [-3, 4, 12, 13],
    [4, -4, 7, 9], [1, -4, 8, 9], [-2, 6, 9, 11], [6, -6, 7, 11],
  ];
  dtriples.forEach(([a, b, c, r], i) => {
    push(
      'ch_math_11',
      i,
      'Direction Cosines from Direction Ratios',
      `A line in space has direction ratios $\\langle ${a}, ${b}, ${c} \\rangle$. Its direction cosines $(l, m, n)$ are:`,
      `$\\left(${frac(a, r).replace(/\$/g, '')},\\; ${frac(b, r).replace(/\$/g, '')},\\; ${frac(c, r).replace(/\$/g, '')}\\right)$`,
      [
        `$\\left(${frac(a, r * r).replace(/\$/g, '')},\\; ${frac(b, r * r).replace(/\$/g, '')},\\; ${frac(c, r * r).replace(/\$/g, '')}\\right)$`,
        `$\\left(${a},\\; ${b},\\; ${c}\\right)$`,
        `$\\left(${frac(b, r).replace(/\$/g, '')},\\; ${frac(c, r).replace(/\$/g, '')},\\; ${frac(a, r).replace(/\$/g, '')}\\right)$`,
      ],
      `$\\sqrt{(${a})^2 + (${b})^2 + (${c})^2} = ${r}$. Dividing each direction ratio by $${r}$ gives the direction cosines.`,
      'Direction cosines always satisfy $l^2 + m^2 + n^2 = 1$.',
      '$l = \\frac{a}{\\sqrt{a^2+b^2+c^2}}$'
    );
  });
  for (let i = 0; i < 23; i++) {
    const a1 = 2 + (i % 5);
    const b1 = 1 + (i % 4);
    const a2 = 3 + Math.floor(i / 5);
    const b2 = 2 + (i % 3);
    const c2 = 2;
    // a1*a2 + b1*b2 + k*c2 = 0 -> make numerator even by multiplying a1,b1 by 2
    const A1 = 2 * a1;
    const B1 = 2 * b1;
    const kAns = -(a1 * a2 + b1 * b2);
    push(
      'ch_math_11',
      i + 1,
      'Perpendicular Lines in 3D Cartesian Form',
      `Find the value of $k$ if the lines $\\frac{x - 1}{${A1}} = \\frac{y + 2}{${B1}} = \\frac{z - 3}{k}$ and $\\frac{x + 4}{${a2}} = \\frac{y - 1}{${b2}} = \\frac{z}{2}$ are mutually perpendicular:`,
      `$${kAns}$`,
      [`$${-kAns}$`, `$${2 * kAns}$`, `$${a1 * a2 - b1 * b2}$`],
      `For perpendicular lines, $a_1 a_2 + b_1 b_2 + c_1 c_2 = 0 \\Rightarrow (${A1})(${a2}) + (${B1})(${b2}) + 2k = 0 \\Rightarrow k = ${kAns}$.`,
      'Two lines with direction ratios $\\langle a_1,b_1,c_1\\rangle$ and $\\langle a_2,b_2,c_2\\rangle$ are perpendicular iff $a_1a_2+b_1b_2+c_1c_2=0$.'
    );
  }
  for (let i = 0; i < 23; i++) {
    // Distance between two points in 3D using exact Pythagorean triples
    const [dx, dy, dz, dist] = dtriples[i % dtriples.length];
    const x1 = 1 + (i % 4);
    const y1 = 2 + (i % 3);
    const z1 = -1 + (i % 5);
    const x2 = x1 + dx;
    const y2 = y1 + dy;
    const z2 = z1 + dz;
    push(
      'ch_math_11',
      i + 2,
      'Distance Between Two Points in 3D Space',
      `Find the Euclidean distance between the points $P(${x1}, ${y1}, ${z1})$ and $Q(${x2}, ${y2}, ${z2})$ in 3D space:`,
      `$${dist}$ units`,
      [`$${dist * dist}$ units`, `$${Math.abs(dx) + Math.abs(dy) + Math.abs(dz)}$ units`, `$${dist + 2}$ units`],
      `$PQ = \\sqrt{(${x2}-${x1})^2 + (${y2}-${y1})^2 + (${z2}-${z1})^2} = \\sqrt{${dx * dx} + ${dy * dy} + ${dz * dz}} = ${dist}$ units.`,
      'Use $d = \\sqrt{(x_2-x_1)^2 + (y_2-y_1)^2 + (z_2-z_1)^2}$.'
    );
  }

  // ==================== CH 12: LINEAR PROGRAMMING (70 items) ====================
  for (let i = 0; i < 35; i++) {
    const a = 3 + (i % 7);
    const b = 4 + (i % 6);
    const x1 = 2 + (i % 4);
    const y1 = 5 + (i % 3);
    const x2 = 6 + (i % 4);
    const y2 = 1 + (i % 3);
    const pts: Array<[number, number]> = [[0, 0], [0, y1 + 2], [x1, y1], [x2, y2], [x2 + 2, 0]];
    const vals = pts.map(([x, y]) => a * x + b * y);
    const maxVal = Math.max(...vals);
    const secondMax = [...new Set(vals)].sort((u, v) => v - u)[1] ?? maxVal - 4;
    push(
      'ch_math_12',
      i,
      'Corner-Point Method for Maximising Objective Function',
      `The bounded feasible region of an LPP has corner points $(0,0)$, $(0,${y1 + 2})$, $(${x1},${y1})$, $(${x2},${y2})$, and $(${x2 + 2},0)$. The maximum value of the objective function $Z = ${a}x + ${b}y$ is:`,
      `$${maxVal}$`,
      [`$${secondMax}$`, `$${maxVal + a}$`, `$${a * (x2 + 2) + b * (y1 + 2)}$`],
      `Evaluating $Z = ${a}x + ${b}y$ at all corner points yields $\\{${vals.join(', ')}\\}$, so $Z_{\\max} = ${maxVal}$.`,
      'By the Fundamental Theorem of LPP, optimal values on a bounded feasible region occur at corner points.'
    );
  }
  for (let i = 0; i < 35; i++) {
    const a = 4 + (i % 6);
    const b = 5 + (i % 5);
    const p1: [number, number] = [0, 8 + (i % 4)];
    const p2: [number, number] = [2 + (i % 3), 4 + (i % 3)];
    const p3: [number, number] = [5 + (i % 3), 2 + (i % 2)];
    const p4: [number, number] = [9 + (i % 4), 0];
    const pts = [p1, p2, p3, p4];
    const vals = pts.map(([x, y]) => a * x + b * y);
    const minVal = Math.min(...vals);
    const secondMin = [...new Set(vals)].sort((u, v) => u - v)[1] ?? minVal + 5;
    push(
      'ch_math_12',
      i + 1,
      'Corner-Point Method for Minimising Objective Function',
      `A bounded LPP feasible polygon has vertices $(${p1[0]},${p1[1]})$, $(${p2[0]},${p2[1]})$, $(${p3[0]},${p3[1]})$, and $(${p4[0]},${p4[1]})$. The minimum value of $Z = ${a}x + ${b}y$ is:`,
      `$${minVal}$`,
      [`$${secondMin}$`, `$${Math.max(...vals)}$`, `$${Math.max(1, minVal - a)}$`],
      `Evaluating $Z$ at each vertex gives $\\{${vals.join(', ')}\\}$, whose minimum value is $Z_{\\min} = ${minVal}$.`,
      'Always evaluate $Z$ at every single corner point of the feasible region.'
    );
  }

  // ==================== CH 13: PROBABILITY (70 items) ====================
  for (let i = 0; i < 24; i++) {
    const pA = 0.2 + (i % 6) * 0.1; // 0.2..0.7
    const pB = 0.3 + Math.floor(i / 6) * 0.1; // 0.3..0.6
    const pUnion = pA + pB - pA * pB;
    push(
      'ch_math_13',
      i,
      'Union of Two Independent Events',
      `If $A$ and $B$ are independent events with $P(A) = ${fmt(pA, 1)}$ and $P(B) = ${fmt(pB, 1)}$, then $P(A \\cup B)$ equals:`,
      `$${fmt(pUnion, 2)}$`,
      [`$${fmt(pA + pB, 2)}$`, `$${fmt(pA * pB, 2)}$`, `$${fmt(1 - pUnion, 2)}$`],
      `For independent events, $P(A \\cap B) = P(A)P(B) = ${fmt(pA * pB, 2)}$. Thus $P(A \\cup B) = ${fmt(pA, 1)} + ${fmt(pB, 1)} - ${fmt(pA * pB, 2)} = ${fmt(pUnion, 2)}$.`,
      'Independent events satisfy $P(A \\cap B) = P(A)\\cdot P(B)$, NOT $P(A \\cap B) = 0$.',
      '$P(A\\cup B) = P(A)+P(B)-P(A)P(B)$'
    );
  }
  for (let i = 0; i < 23; i++) {
    const numInter = 1 + (i % 5);
    const den = 10 + (i % 6) * 2;
    const numB = numInter + 2 + (i % 4);
    // P(A|B) = (numInter/den) / (numB/den) = numInter / numB
    push(
      'ch_math_13',
      i + 1,
      'Conditional Probability $P(A \\mid B)$',
      `For two events $A$ and $B$ in a sample space, $P(B) = \\frac{${numB}}{${den}}$ and $P(A \\cap B) = \\frac{${numInter}}{${den}}$. The conditional probability $P(A \\mid B)$ is:`,
      frac(numInter, numB),
      [frac(numB, den), frac(numInter, den), frac(numB - numInter, numB)],
      `$P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{${numInter}/${den}}{${numB}/${den}} = ${frac(numInter, numB).replace(/\$/g, '')}$.`,
      'Conditional probability restricts the sample space to event $B$: $P(A|B) = P(A\\cap B)/P(B)$.',
      '$P(A\\mid B) = \\frac{P(A\\cap B)}{P(B)}$'
    );
  }
  for (let i = 0; i < 23; i++) {
    // Expected value E(X) of a 3-outcome discrete probability distribution with denominator 10
    const p1 = 1 + (i % 4); // 1..4 (/10)
    const p2 = 2 + Math.floor(i / 6); // 2..5 (/10)
    const p3 = 10 - p1 - p2; // 1..7 (/10)
    const x1 = 1 + (i % 5);
    const x2 = 6 + Math.floor(i / 5);
    const x3 = 12 + (i % 7);
    const ex = (x1 * p1 + x2 * p2 + x3 * p3) / 10;
    push(
      'ch_math_13',
      i + 2,
      'Mean (Expectation) of a Discrete Random Variable',
      `A discrete random variable $X$ takes values $${x1}, ${x2}, ${x3}$ with probabilities $${fmt(p1 / 10, 1)}, ${fmt(p2 / 10, 1)}, ${fmt(p3 / 10, 1)}$ respectively. Its mean $E(X)$ is:`,
      `$${fmt(ex, 1)}$`,
      [`$${fmt((x1 + x2 + x3) / 3, 2)}$`, `$${fmt(ex + 0.5, 1)}$`, `$${fmt(ex - 0.6, 1)}$`],
      `$E(X) = \\sum x_i p_i = (${x1})(${fmt(p1 / 10, 1)}) + (${x2})(${fmt(p2 / 10, 1)}) + (${x3})(${fmt(p3 / 10, 1)}) = ${fmt(ex, 1)}$.`,
      'The expectation of a discrete random variable is the probability-weighted sum $\\sum x_i p_i$.',
      '$E(X) = \\sum x_i p_i$'
    );
  }

  return out;
}

export const MATHS_EXPANDED_BANK: VerifiedMcqItem[] = expandMcqBank(buildMathsExpanded());
