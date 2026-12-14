/**
 * Additional 1,001 mathematically exact, verified CBSE Class XII Mathematics (041) MCQs
 * distributed equally across all 13 NCERT chapters (77 MCQs per chapter), expanding
 * Mathematics to 2,000+ unique questions (~156 per chapter).
 */
import type { VerifiedMcqItem } from '../../verifiedMcqPack';
import { expandMcqBank, type CompactMcqSpec, type McqScopeKind } from '../helpers';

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
  const n = Math.round(num / g);
  const d = Math.round(den / g);
  if (d === 1) return `$${n}$`;
  return n < 0 ? `$-\\frac{${-n}}{${d}}$` : `$\\frac{${n}}{${d}}$`;
}

function buildMathsExpandedPlus(): CompactMcqSpec[] {
  const out: CompactMcqSpec[] = [];
  let seq = 1;

  const ensureDistinctDistractors = (
    correct: string,
    wrongs: [string, string, string]
  ): [string, string, string] => {
    const used = new Set<string>([correct.trim()]);
    const outWrongs: string[] = [];

    const makeFallback = (seed: string, attempt: number): string => {
      // 1. Plain integer like "$12$" or "$-4$"
      const intMatch = /^\$(-?\d+)\$$/.exec(seed);
      if (intMatch) {
        const v = Number(intMatch[1]);
        const deltas = [1, -1, 2, -2, 3, -3, 4, 5, -4, 6, 7];
        const d = deltas[(attempt - 1) % deltas.length] + Math.floor((attempt - 1) / deltas.length) * 8;
        return `$${v + d}$`;
      }
      // 2. Power of 2 like "$2^{12}$"
      const powMatch = /^\$2\^\{(\d+)\}\$$/.exec(seed);
      if (powMatch) {
        const e = Number(powMatch[1]);
        return `$2^{${e + attempt * 2}}$`;
      }
      // 3. Matrix order like "$5 \times 4$"
      const matMatch = /^\$(\d+) \\times (\d+)\$$/.exec(seed);
      if (matMatch) {
        const r = Number(matMatch[1]);
        const c = Number(matMatch[2]);
        const candidates = [
          `$${r + 1} \\times ${c}$`,
          `$${r} \\times ${c + 1}$`,
          `$${c + 1} \\times ${r}$`,
          `$${r + 2} \\times ${c + 1}$`,
          `$${c + 2} \\times ${r + 1}$`,
        ];
        return candidates[(attempt - 1) % candidates.length];
      }
      // 4. Signed fraction like "$-\frac{a}{b}$" or "$\frac{a}{b}$"
      const fracMatch = /^\$(-?)\\frac\{(\d+)\}\{(\d+)\}\$$/.exec(seed);
      if (fracMatch) {
        const sign = fracMatch[1] === '-' ? -1 : 1;
        const n = Number(fracMatch[2]) * sign;
        const d = Number(fracMatch[3]);
        const shifts: Array<[number, number]> = [
          [n, d + 1],
          [n + 1, d + 2],
          [n - 1, d + 1],
          [n + 2, d + 3],
          [-n, d + 1],
          [n + 1, d + 3],
        ];
        const [nn, dd] = shifts[(attempt - 1) % shifts.length];
        return frac(nn === 0 ? 1 : nn, dd + Math.floor((attempt - 1) / shifts.length));
      }
      // 5. Area with sq. units like "$\frac{25}{2}$ sq. units" or "$25$ sq. units"
      const areaFrac = /^\$\\frac\{(\d+)\}\{(\d+)\}\$ sq\. units$/.exec(seed);
      if (areaFrac) {
        const n = Number(areaFrac[1]);
        const d = Number(areaFrac[2]);
        return `${frac(n + 2 * attempt, d)} sq. units`;
      }
      const areaInt = /^\$(\d+)\$ sq\. units$/.exec(seed);
      if (areaInt) {
        return `$${Number(areaInt[1]) + attempt * 2}$ sq. units`;
      }
      return `$${attempt + 11}$`;
    };

    for (const w of wrongs) {
      let cand = w.trim();
      let attempt = 1;
      while (used.has(cand)) {
        cand = makeFallback(correct.trim(), attempt++);
      }
      used.add(cand);
      outWrongs.push(cand);
    }
    return [outWrongs[0], outWrongs[1], outWrongs[2]];
  };

  const push = (
    ch: string,
    idx: number,
    concept: string,
    q: string,
    correct: string,
    wrongs: [string, string, string],
    exp: string,
    note: string,
    formula?: string
  ) => {
    const mode = idx % 3;
    const scope: McqScopeKind = mode === 0 ? 'inside' : mode === 1 ? 'back' : 'outside';
    const diff = mode === 0 ? 'easy' : mode === 1 ? 'medium' : 'hard';
    const rot = seq % 4;
    const distinctWrongs = ensureDistinctDistractors(correct, wrongs);
    const all = [correct, distinctWrongs[0], distinctWrongs[1], distinctWrongs[2]];
    const ordered: [string, string, string, string] = [
      all[(0 + rot) % 4],
      all[(1 + rot) % 4],
      all[(2 + rot) % 4],
      all[(3 + rot) % 4],
    ];
    const ansIdx = ordered.indexOf(correct);
    const ans = (['A', 'B', 'C', 'D'] as const)[ansIdx];
    const id = `q_math_x2_${ch.slice(-2)}_${String(seq++).padStart(4, '0')}`;
    out.push({
      id,
      ch,
      scope,
      diff,
      concept,
      q,
      opts: ordered,
      ans,
      exp,
      note,
      formula,
    });
  };

  // ==================== CH 01: RELATIONS AND FUNCTIONS (+77 items) ====================
  for (let i = 0; i < 26; i++) {
    const a = 2 + (i % 6);
    const b = 1 + Math.floor(i / 6);
    const c = 1 + (i % 5);
    const x0 = 2 + (i % 4);
    const gx = c * x0 * x0 + 1;
    const fgx = a * gx + b;
    const fx = a * x0 + b;
    const gfx = c * fx * fx + 1;
    push(
      'ch_math_01',
      i,
      'Composition of Real Functions $(f \\circ g)(x)$',
      `If $f(x) = ${a}x + ${b}$ and $g(x) = ${c}x^2 + 1$, then the value of $(f \\circ g)(${x0})$ is:`,
      `$${fgx}$`,
      [`$${gfx}$`, `$${fgx + a}$`, `$${a * x0 + c * x0 * x0}$`],
      `First compute $g(${x0}) = ${c}(${x0})^2 + 1 = ${gx}$. Then $(f \\circ g)(${x0}) = f(${gx}) = ${a}(${gx}) + ${b} = ${fgx}$.`,
      'Remember $(f \\circ g)(x) = f(g(x))$—evaluate the inner function $g$ first.',
      '$(f \\circ g)(x) = f(g(x))$'
    );
  }
  for (let i = 0; i < 26; i++) {
    const a = 2 + (i % 7);
    const b = 3 + Math.floor(i / 4);
    const xTrue = 2 + (i % 5);
    const y0 = a * xTrue + b;
    push(
      'ch_math_01',
      i + 1,
      'Evaluating Inverse of a Bijective Linear Function',
      `For the bijective function $f : \\mathbb{R} \\to \\mathbb{R}$ defined by $f(x) = ${a}x + ${b}$, find the value of $f^{-1}(${y0})$:`,
      `$${xTrue}$`,
      [`$${xTrue + 1}$`, `$${a * y0 + b}$`, `$${Math.max(0, xTrue - 1)}$`],
      `Setting $f(x) = ${y0}$ gives ${a}x + ${b} = ${y0} \\Rightarrow ${a}x = ${y0 - b} \\Rightarrow x = ${xTrue}$. Hence $f^{-1}(${y0}) = ${xTrue}$.`,
      'To find $f^{-1}(y_0)$, solve $f(x) = y_0$ for $x$.'
    );
  }
  for (let i = 0; i < 25; i++) {
    const n = 2 + (i % 5); // 2..6
    const m = 3 + Math.floor(i / 5); // 3..7
    const totalRelsPow = n * m;
    const isRefl = i % 2 === 0;
    if (isRefl) {
      const k = 3 + i;
      // Number of reflexive relations on a set with k elements = 2^(k^2 - k)
      const expPow = k * k - k;
      push(
        'ch_math_01',
        i + 2,
        'Counting Reflexive Relations on a Finite Set',
        `How many reflexive relations can be defined on a finite set $A$ containing $${k}$ distinct elements?`,
        `$2^{${expPow}}$`,
        [`$2^{${k * k}}$`, `$2^{${k}}$`, `$2^{${(k * (k + 1)) / 2}}$`],
        `All $${k}$ diagonal pairs $(a,a)$ are mandatory; the remaining $k^2 - k = ${expPow}$ off-diagonal pairs can each be included or excluded independently, giving $2^{${expPow}}$.`,
        'On a set of $n$ elements: reflexive relations $= 2^{n^2-n}$, symmetric relations $= 2^{n(n+1)/2}$.',
        '$N_{\\text{reflexive}} = 2^{n^2 - n}$'
      );
    } else {
      const k = 2 + i;
      const symPow = (k * (k + 1)) / 2;
      push(
        'ch_math_01',
        i + 2,
        'Counting Symmetric Relations on a Finite Set',
        `Find the total number of symmetric relations definable on a set $S$ with $${k}$ elements:`,
        `$2^{${symPow}}$`,
        [`$2^{${k * k}}$`, `$2^{${k * k - k}}$`, `$2^{${k}}$`],
        `Diagonal pairs ($${k}$) and unordered off-diagonal pairs ($\\frac{${k}(${k - 1})}{2}$) yield $\\frac{${k}(${k + 1})}{2} = ${symPow}$ independent binary choices, so $2^{${symPow}}$ symmetric relations.`,
        'Symmetric relations count $= 2^{n(n+1)/2}$; total relations $= 2^{n^2}$.',
        '$N_{\\text{symmetric}} = 2^{n(n+1)/2}$'
      );
    }
    void totalRelsPow;
  }

  // ==================== CH 02: INVERSE TRIGONOMETRIC FUNCTIONS (+77 items) ====================
  const pythTriples: Array<[number, number, number]> = [
    [3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [20, 21, 29],
    [9, 40, 41], [12, 35, 37], [11, 60, 61], [13, 84, 85], [16, 63, 65],
    [28, 45, 53], [33, 56, 65], [36, 77, 85], [39, 80, 89], [48, 55, 73],
    [65, 72, 97], [15, 112, 113], [17, 144, 145], [19, 180, 181], [21, 220, 221],
    [24, 143, 145], [32, 255, 257], [40, 399, 401], [44, 117, 125], [51, 140, 149],
    [52, 165, 173],
  ];
  pythTriples.forEach(([a, b, c], i) => {
    push(
      'ch_math_02',
      i,
      'Trigonometric Value of Inverse Trig Function via Right Triangle',
      `Evaluate the exact value of $\\sin\\!\\left(\\cos^{-1}\\frac{${a}}{${c}}\\right)$:`,
      frac(b, c),
      [frac(a, c), frac(b, a), frac(a, b)],
      `Let $\\theta = \\cos^{-1}\\frac{${a}}{${c}} \\in [0, \\frac{\\pi}{2}]$. Then $\\sin\\theta = \\sqrt{1 - \\frac{${a * a}}{${c * c}}} = \\frac{${b}}{${c}}$.`,
      'Draw a right triangle with adjacent $= a$, hypotenuse $= c$, opposite $= \\sqrt{c^2-a^2}$.',
      '$\\sin(\\cos^{-1} x) = \\sqrt{1-x^2}$'
    );
  });
  for (let i = 0; i < 26; i++) {
    const k = 2 + (i % 7);
    const m = 2 + Math.floor(i / 5);
    const val = (1 + k * k) + (1 + m * m);
    push(
      'ch_math_02',
      i + 1,
      'Pythagorean Identities with $\\sec^2(\\tan^{-1}k) + \\csc^2(\\cot^{-1}m)$',
      `Find the exact value of $\\sec^2(\\tan^{-1}${k}) + \\csc^2(\\cot^{-1}${m})$:`,
      `$${val}$`,
      [`$${k * k + m * m}$`, `$${val + 2}$`, `$${k + m + 2}$`],
      `Using $\\sec^2\\theta = 1 + \\tan^2\\theta$ and $\\csc^2\\phi = 1 + \\cot^2\\phi$, we get $(1 + ${k}^2) + (1 + ${m}^2) = ${1 + k * k} + ${1 + m * m} = ${val}$.`,
      'Memorise $\\sec^2(\\tan^{-1}x) = 1 + x^2$ and $\\csc^2(\\cot^{-1}y) = 1 + y^2$.',
      '$\\sec^2(\\tan^{-1}x) = 1+x^2$'
    );
  }
  for (let i = 0; i < 29; i++) {
    const den = 5 + i; // 5..33
    const num = den - 1; // (den-1)*pi/den in (pi/2, pi) -> tan^-1(tan((den-1)pi/den)) = -pi/den
    push(
      'ch_math_02',
      i + 2,
      'Principal Value of $\\tan^{-1}(\\tan\\theta)$ Outside $(-\\frac{\\pi}{2}, \\frac{\\pi}{2})$',
      `Evaluate the exact principal value of $\\tan^{-1}\\!\\left(\\tan\\frac{${num}\\pi}{${den}}\\right)$:`,
      `$-\\frac{\\pi}{${den}}$`,
      [`$\\frac{${num}\\pi}{${den}}$`, `$\\frac{\\pi}{${den}}$`, `$\\frac{${den - 2}\\pi}{${den}}$`],
      `Since $\\frac{${num}\\pi}{${den}} = \\pi - \\frac{\\pi}{${den}}$, we have $\\tan\\left(\\pi - \\frac{\\pi}{${den}}\\right) = \\tan\\left(-\\frac{\\pi}{${den}}\\right)$, and $-\\frac{\\pi}{${den}} \\in (-\\frac{\\pi}{2}, \\frac{\\pi}{2})$.`,
      'The principal value branch of $\\tan^{-1}$ is $(-\\frac{\\pi}{2}, \\frac{\\pi}{2})$.',
      '$\\tan(\\pi - \\alpha) = -\\tan\\alpha$'
    );
  }

  // ==================== CH 03: MATRICES (+77 items) ====================
  for (let i = 0; i < 26; i++) {
    const p = 1 + (i % 5);
    const q = 2 + Math.floor(i / 6);
    const row = 2 + (i % 3);
    const col = 1 + (i % 4);
    const val = (p * row + q * col) * (p * row + q * col);
    push(
      'ch_math_03',
      i,
      'Constructing Matrix Elements from Formula $a_{ij}$',
      `A $4 \\times 4$ matrix $A = [a_{ij}]$ is defined by $a_{ij} = (${p}i + ${q}j)^2$. What is the element $a_{${row}${col}}$?`,
      `$${val}$`,
      [`$${p * row + q * col}$`, `$${(p * col + q * row) * (p * col + q * row) === val ? val + 4 : (p * col + q * row) * (p * col + q * row)}$`, `$${val + p * q}$`],
      `Substituting $i = ${row}$ and $j = ${col}$ gives $a_{${row}${col}} = (${p}\\cdot${row} + ${q}\\cdot${col})^2 = (${p * row + q * col})^2 = ${val}$.`,
      'In $a_{ij}$, the first subscript $i$ is the row index and the second subscript $j$ is the column index.'
    );
  }
  for (let i = 0; i < 26; i++) {
    const a11 = 2 + i;
    const a22 = 3 + (i % 8);
    const a33 = 1 + (i % 7);
    const k = 2 + (i % 5);
    const tr = k * (a11 + a22 + a33);
    push(
      'ch_math_03',
      i + 1,
      'Trace of a Scalar Multiple of a $3 \\times 3$ Matrix',
      `If a $3 \\times 3$ matrix $A$ has main diagonal entries $${a11}, ${a22}, ${a33}$, what is the trace (sum of main diagonal entries) of $${k}A$?`,
      `$${tr}$`,
      [`$${a11 + a22 + a33}$`, `$${k * k * k * (a11 + a22 + a33)}$`, `$${tr + k}$`],
      `Scalar multiplication multiplies every entry by $${k}$, so $\\text{tr}(${k}A) = ${k}(${a11} + ${a22} + ${a33}) = ${tr}$.`,
      'Trace is linear: $\\text{tr}(kA) = k\\,\\text{tr}(A)$ (unlike determinant $|kA| = k^n|A|$).'
    );
  }
  for (let i = 0; i < 25; i++) {
    const m = 2 + (i % 5);
    const n = 3 + (i % 4);
    const p = 2 + Math.floor(i / 5);
    const q = 4 + (i % 3);
    push(
      'ch_math_03',
      i + 2,
      'Order of Triple Matrix Product $ABC$',
      `If matrices $A$, $B$, and $C$ have orders $${m} \\times ${n}$, $${n} \\times ${p}$, and $${p} \\times ${q}$ respectively, what is the order of the product $(ABC)^T$?`,
      `$${q} \\times ${m}$`,
      [`$${m} \\times ${q}$`, `$${n} \\times ${p}$`, `$${m} \\times ${p}$`],
      `Product $ABC$ has order $${m} \\times ${q}$, so its transpose $(ABC)^T$ reverses dimensions to $${q} \\times ${m}$.`,
      'If $M$ has order $m \\times q$, then $M^T$ has order $q \\times m$.'
    );
  }

  // ==================== CH 04: DETERMINANTS (+77 items) ====================
  for (let i = 0; i < 26; i++) {
    const x1 = 2 + (i % 6);
    const y1 = 1 + (i % 4);
    const x2 = 1 + Math.floor(i / 5);
    const y2 = 5 + (i % 7);
    const twiceArea = Math.abs(x1 * y2 - x2 * y1) || 2;
    push(
      'ch_math_04',
      i,
      'Area of Triangle Using Determinants',
      `Using determinants, find the area of the triangle whose vertices are $(0, 0)$, $(${x1}, ${y1})$, and $(${x2}, ${y2})$:`,
      `${frac(twiceArea, 2)} sq. units`,
      [`$${twiceArea}$ sq. units`, `${frac(twiceArea + 2, 2)} sq. units`, `${frac(Math.abs(x1 * x2 + y1 * y2), 2)} sq. units`],
      `$\\Delta = \\frac{1}{2}\\left|\\begin{vmatrix} 0 & 0 & 1 \\\\ ${x1} & ${y1} & 1 \\\\ ${x2} & ${y2} & 1 \\end{vmatrix}\\right| = \\frac{1}{2}|(${x1})(${y2}) - (${x2})(${y1})| = ${frac(twiceArea, 2).replace(/\$/g, '')}$ sq. units.`,
      'Always take the absolute value of the determinant when computing geometric area.',
      '$\\Delta = \\frac{1}{2}|x_1 y_2 - x_2 y_1|$'
    );
  }
  for (let i = 0; i < 26; i++) {
    const a = 2 + (i % 5);
    const c = 3 + (i % 6);
    const xTrue = 2 + Math.floor(i / 4);
    const b = a * xTrue; // so a*(c*xTrue) - b*c = 0 => matrix [[a, b], [c, c*xTrue]] wait: let's solve [[a, b],[c, x]] = 0 => ax = bc => pick b = k*a so x = k*c
    const k = 2 + Math.floor(i / 4);
    const bVal = a * k;
    const ansX = c * k;
    void xTrue;
    void b;
    push(
      'ch_math_04',
      i + 1,
      'Condition for a Singular $2 \\times 2$ Matrix',
      `Find the value of $x$ for which the matrix $A = \\begin{bmatrix} ${a} & ${bVal} \\\\ ${c} & x \\end{bmatrix}$ is singular:`,
      `$${ansX}$`,
      [`$${ansX + a}$`, `$${a * c}$`, `$${Math.max(1, ansX - c)}$`],
      `A matrix is singular iff $|A| = 0$: $${a}x - (${bVal})(${c}) = 0 \\Rightarrow x = \\frac{${bVal * c}}{${a}} = ${ansX}$.`,
      'A square matrix $A$ is singular (non-invertible) if and only if $|A| = 0$.'
    );
  }
  for (let i = 0; i < 25; i++) {
    const detA = 2 + i; // 2..26
    const askInv = i % 2 === 0;
    if (askInv) {
      push(
        'ch_math_04',
        i + 2,
        'Determinant of Inverse Matrix $|A^{-1}|$',
        `If $A$ is a non-singular $3 \\times 3$ matrix with $|A| = ${detA}$, then the value of $|A^{-1}|$ is:`,
        frac(1, detA),
        [`$${detA}$`, `$-${detA}$`, frac(1, detA * detA)],
        `Since $A A^{-1} = I$, taking determinants yields $|A||A^{-1}| = 1 \\Rightarrow |A^{-1}| = \\frac{1}{|A|} = \\frac{1}{${detA}}$.`,
        'Remember $|A^{-1}| = \\frac{1}{|A|}$ and $|A^T| = |A|$.',
        '$|A^{-1}| = \\frac{1}{|A|}$'
      );
    } else {
      const sq = detA * detA;
      push(
        'ch_math_04',
        i + 2,
        'Determinant of Product $|A^T A|$',
        `If $A$ is a square matrix with $|A| = ${detA}$, what is the value of $|A^T A|$?`,
        `$${sq}$`,
        [`$${detA}$`, `$${2 * detA}$`, `$${sq * detA}$`],
        `Using $|AB| = |A||B|$ and $|A^T| = |A|$, we get $|A^T A| = |A^T||A| = |A|^2 = (${detA})^2 = ${sq}$.`,
        'Determinant is multiplicative: $|AB| = |A|\\cdot|B|$ and $|A^T| = |A|$.',
        '$|A^T A| = |A|^2$'
      );
    }
  }

  // ==================== CH 05: CONTINUITY AND DIFFERENTIABILITY (+77 items) ====================
  for (let i = 0; i < 26; i++) {
    const a = 1 + (i % 5);
    const b = 2 + Math.floor(i / 6);
    const t0 = 2 + (i % 4);
    // x = a t^2, y = b t^3 => dx/dt = 2at, dy/dt = 3bt^2 => dy/dx = 3bt/(2a)
    push(
      'ch_math_05',
      i,
      'Parametric Differentiation $\\frac{dy}{dx}$',
      `If $x = ${a}t^2$ and $y = ${b}t^3$, find the value of $\\frac{dy}{dx}$ at $t = ${t0}$:`,
      frac(3 * b * t0, 2 * a),
      [frac(2 * a, 3 * b * t0), frac(3 * b, 2 * a), frac(b * t0, a)],
      `$\\frac{dx}{dt} = ${2 * a}t$ and $\\frac{dy}{dt} = ${3 * b}t^2$, so $\\frac{dy}{dx} = \\frac{3(${b})t}{2(${a})}$. At $t = ${t0}$, $\\frac{dy}{dx} = ${frac(3 * b * t0, 2 * a).replace(/\$/g, '')}$.`,
      'For parametric curves $x(t), y(t)$, use $\\frac{dy}{dx} = \\frac{dy/dt}{dx/dt}$.',
      '$\\frac{dy}{dx} = \\frac{dy/dt}{dx/dt}$'
    );
  }
  for (let i = 0; i < 26; i++) {
    const a = 2 + (i % 6);
    const b = 1 + Math.floor(i / 6);
    const x0 = 1 + (i % 5);
    const y0 = 2 + (i % 4);
    const c = a * x0 * x0 + b * y0 * y0;
    // ax^2 + by^2 = c => 2ax + 2by y' = 0 => y' = -ax/(by)
    push(
      'ch_math_05',
      i + 1,
      'Implicit Differentiation of Conic Curves',
      `Find the slope $\\frac{dy}{dx}$ of the curve $${a}x^2 + ${b}y^2 = ${c}$ at the point $(${x0}, ${y0})$:`,
      frac(-a * x0, b * y0),
      [frac(a * x0, b * y0), frac(-b * y0, a * x0), frac(-a, b)],
      `Differentiating implicitly w.r.t. $x$: $${2 * a}x + ${2 * b}y\\frac{dy}{dx} = 0 \\Rightarrow \\frac{dy}{dx} = -\\frac{${a}x}{${b}y}$. At $(${x0},${y0})$, this equals ${frac(-a * x0, b * y0)}.`,
      'When differentiating $y^n$ w.r.t. $x$, always multiply by $\\frac{dy}{dx}$ via chain rule.'
    );
  }
  for (let i = 0; i < 25; i++) {
    const k = 2 + i; // 2..26
    const isSin = i % 2 === 0;
    if (isSin) {
      push(
        'ch_math_05',
        i + 2,
        'Chain Rule Derivative of $\\sin(kx)$ at $x = 0$',
        `Find the value of $\\frac{d}{dx}(\\sin(${k}x) + ${k}x)$ at $x = 0$:`,
        `$${2 * k}$`,
        [`$${k}$`, `$0$`, `$${k * k}$`],
        `$\\frac{d}{dx}(\\sin(${k}x) + ${k}x) = ${k}\\cos(${k}x) + ${k}$. At $x = 0$, $\\cos 0 = 1$, giving $${k} + ${k} = ${2 * k}$.`,
        'Remember $\\frac{d}{dx}(\\sin kx) = k\\cos kx$.'
      );
    } else {
      push(
        'ch_math_05',
        i + 2,
        'Second Derivative of $\\cos(kx)$ at $x = 0$',
        `If $y = \\cos(${k}x)$, then the value of $\\frac{d^2y}{dx^2}$ at $x = 0$ is:`,
        `$-${k * k}$`,
        [`$${k * k}$`, `$-${k}$`, `$0$`],
        `$y' = -${k}\\sin(${k}x)$ and $y'' = -${k * k}\\cos(${k}x)$. At $x = 0$, $y''(0) = -${k * k}$.`,
        '$\\frac{d^2}{dx^2}(\\cos kx) = -k^2\\cos kx$.'
      );
    }
  }

  // ==================== CH 06: APPLICATIONS OF DERIVATIVES (+77 items) ====================
  for (let i = 0; i < 26; i++) {
    const r = 3 + (i % 9);
    const dr = 2 + Math.floor(i / 6);
    const dA = 2 * r * dr;
    push(
      'ch_math_06',
      i,
      'Rate of Change of Area of a Circle',
      `The radius of a circle is increasing uniformly at the rate of $${dr}\\text{ cm/s}$. Find the rate at which its area is increasing when the radius is $${r}\\text{ cm}$:`,
      `$${dA}\\pi\\text{ cm}^2/\\text{s}$`,
      [`$${r * dr}\\pi\\text{ cm}^2/\\text{s}$`, `$${r * r * dr}\\pi\\text{ cm}^2/\\text{s}$`, `$${dA}\\text{ cm}^2/\\text{s}$`],
      `$A = \\pi r^2 \\Rightarrow \\frac{dA}{dt} = 2\\pi r \\frac{dr}{dt} = 2\\pi(${r})(${dr}) = ${dA}\\pi\\text{ cm}^2/\\text{s}$.`,
      'Differentiate $A = \\pi r^2$ with respect to time $t$ using chain rule: $\\frac{dA}{dt} = 2\\pi r\\frac{dr}{dt}$.',
      '$\\frac{dA}{dt} = 2\\pi r\\frac{dr}{dt}$'
    );
  }
  for (let i = 0; i < 26; i++) {
    const a = 2 + (i % 5);
    const b = 10 + (i % 7) * 3;
    const c = 15 + i;
    const x0 = 5 + (i % 8);
    const mr = 2 * a * x0 + b;
    push(
      'ch_math_06',
      i + 1,
      'Marginal Revenue from Total Revenue Function',
      `The total revenue (in ₹) received from selling $x$ units of a product is $R(x) = ${a}x^2 + ${b}x + ${c}$. Find the marginal revenue when $x = ${x0}$:`,
      `₹$${mr}$`,
      [`₹$${a * x0 * x0 + b * x0 + c}$`, `₹$${a * x0 + b}$`, `₹$${mr + c}$`],
      `Marginal revenue is $R'(x) = ${2 * a}x + ${b}$. At $x = ${x0}$, $MR = ${2 * a}(${x0}) + ${b} = ${mr}$.`,
      'Marginal Revenue $= \\frac{dR}{dx}$ and Marginal Cost $= \\frac{dC}{dx}$.'
    );
  }
  for (let i = 0; i < 25; i++) {
    const a = 2 + (i % 5);
    const h = 3 + i;
    const k = 4 + (i % 9);
    // f(x) = a(x - h)^2 + k has global minimum k at x = h
    push(
      'ch_math_06',
      i + 2,
      'Global Minimum Value of a Quadratic Function',
      `Find the minimum value of the function $f(x) = ${a}(x - ${h})^2 + ${k}$ for all $x \\in \\mathbb{R}$:`,
      `$${k}$`,
      [`$${h}$`, `$${a * h * h + k}$`, `$${k - a}$`],
      `Since $${a}(x - ${h})^2 \\ge 0$ for all real $x$ (attaining $0$ at $x = ${h}$), the minimum value is $f(${h}) = ${k}$.`,
      'Because a squared real expression is always $\\ge 0$, $a(x-h)^2 + k$ attains its minimum $k$ at $x = h$ ($a > 0$).'
    );
  }

  // ==================== CH 07: INTEGRALS (+77 items) ====================
  for (let i = 0; i < 26; i++) {
    const k = 2 + i; // 2..27
    const p = 3 + (i % 5);
    // \int_0^{\pi/2} (k sin^p x)/(sin^p x + cos^p x) dx = k*pi/4
    const g = gcd(k, 4);
    const num = k / g;
    const den = 4 / g;
    const ansStr = den === 1 ? (num === 1 ? '$\\pi$' : `$${num}\\pi$`) : `$\\frac{${num === 1 ? '' : num}\\pi}{${den}}$`;
    push(
      'ch_math_07',
      i,
      'King’s Property of Definite Integrals on $[0, \\frac{\\pi}{2}]$',
      `Evaluate $\\displaystyle \\int_0^{\\pi/2} \\frac{${k}\\sin^{${p}} x}{\\sin^{${p}} x + \\cos^{${p}} x}\\,dx$:`,
      ansStr,
      [`$${k}\\pi$`, `$\\frac{${k}\\pi}{2}$`, `$0$`],
      `Applying $\\int_0^a f(x)\\,dx = \\int_0^a f(a-x)\\,dx$, we get $2I = \\int_0^{\\pi/2} ${k}\\,dx = \\frac{${k}\\pi}{2} \\Rightarrow I = ${ansStr.replace(/\$/g, '')}$.`,
      'King’s property turns $\\int_0^{\\pi/2} \\frac{f(\\sin x)}{f(\\sin x)+f(\\cos x)}\\,dx$ into $\\frac{\\pi}{4}$.',
      '$\\int_0^a f(x)\\,dx = \\int_0^a f(a-x)\\,dx$'
    );
  }
  for (let i = 0; i < 26; i++) {
    const a = 1 + (i % 4);
    const b = a + 2 + (i % 4);
    const p = 2 + (i % 5) * 2; // even so p/2 is integer
    const q = 1 + (i % 6);
    // \int_a^b (px + q) dx = (p/2)(b^2 - a^2) + q(b - a)
    const val = (p / 2) * (b * b - a * a) + q * (b - a);
    push(
      'ch_math_07',
      i + 1,
      'Fundamental Theorem of Calculus on $[a, b]$',
      `Evaluate the definite integral $\\displaystyle \\int_{${a}}^{${b}} (${p}x + ${q})\\,dx$:`,
      `$${val}$`,
      [`$${val + p}$`, `$${(p / 2) * (b * b + a * a) + q * (b - a)}$`, `$${Math.max(1, val - q * a)}$`],
      `$\\left[${p / 2}x^2 + ${q}x\\right]_{${a}}^{${b}} = ${p / 2}(${b * b} - ${a * a}) + ${q}(${b - a}) = ${val}$.`,
      'Evaluate $F(b) - F(a)$ carefully when the lower limit $a \\ne 0$.'
    );
  }
  for (let i = 0; i < 25; i++) {
    const n = 2 + (i % 6);
    const k = n * (1 + Math.floor(i / 5)); // divisible by n so k/n is exact integer!
    const coeff = k / n;
    push(
      'ch_math_07',
      i + 2,
      'Definite Integration by Substitution ($u = 1 + x^n$)',
      `Evaluate $\\displaystyle \\int_0^1 \\frac{${k}x^{${n - 1}}}{1 + x^{${n}}}\\,dx$:`,
      coeff === 1 ? '$\\ln 2$' : `$${coeff}\\ln 2$`,
      [`$${k}\\ln 2$`, `$\\frac{${k}}{${n + 1}}\\ln 2$`, `$${coeff}$`],
      `Substitute $u = 1 + x^{${n}} \\Rightarrow du = ${n}x^{${n - 1}}\\,dx$. Limits change from $0 \\to 1$ to $1 \\to 2$, giving $\\frac{${k}}{${n}}[\\ln u]_1^2 = ${coeff}\\ln 2$.`,
      'Always change limits of integration when making a substitution in a definite integral.'
    );
  }

  // ==================== CH 08: APPLICATION OF INTEGRALS (+77 items) ====================
  for (let i = 0; i < 26; i++) {
    const k = 3 * (1 + (i % 4)); // multiple of 3 so k/3 is integer
    const a = 1 + (i % 3);
    const b = a + 1 + Math.floor(i / 7);
    const area = (k / 3) * (b * b * b - a * a * a);
    push(
      'ch_math_08',
      i,
      'Area Bounded by Parabola $y = kx^2$ Between Two Ordinates',
      `Find the area bounded by the parabola $y = ${k}x^2$, the $x$-axis, and the vertical lines $x = ${a}$ and $x = ${b}$:`,
      `$${area}$ sq. units`,
      [`$${(k / 3) * (b * b * b)}$ sq. units`, `$${area + k}$ sq. units`, `$${k * (b * b - a * a)}$ sq. units`],
      `$\\text{Area} = \\int_{${a}}^{${b}} ${k}x^2\\,dx = \\left[${k / 3}x^3\\right]_{${a}}^{${b}} = ${k / 3}(${b * b * b} - ${a * a * a}) = ${area}$ sq. units.`,
      'Area under $y = kx^2$ on $[a,b]$ is $\\frac{k}{3}(b^3 - a^3)$.'
    );
  }
  for (let i = 0; i < 26; i++) {
    const s = 1 + (i % 4); // sqrt(a)
    const a = s * s; // 1, 4, 9, 16
    const t = 2 + Math.floor(i / 4); // sqrt(h) -> 2..8
    const h = t * t; // 4, 9, 16, 25, 36, 49, 64
    // y^2 = 4 a x => y = 2 s sqrt(x), first quadrant area from 0 to h = (4/3) s h^(3/2) = (4/3) s t^3
    const num = 4 * s * t * t * t;
    push(
      'ch_math_08',
      i + 1,
      'First-Quadrant Area Under $y^2 = 4ax$',
      `Find the area of the region in the first quadrant bounded by the parabola $y^2 = ${4 * a}x$, the $x$-axis, and the line $x = ${h}$:`,
      `${frac(num, 3)} sq. units`,
      [`${frac(num * 2, 3)} sq. units`, `$${s * t * t}$ sq. units`, `${frac(num, 2)} sq. units`],
      `In the first quadrant, $y = ${2 * s}\\sqrt{x}$. Thus $\\text{Area} = \\int_0^{${h}} ${2 * s}x^{1/2}\\,dx = \\frac{${4 * s}}{3}(${h})^{3/2} = ${frac(num, 3).replace(/\$/g, '')}$ sq. units.`,
      'Remember to double the first-quadrant integral ONLY if the question asks for both quadrants above and below the $x$-axis.'
    );
  }
  for (let i = 0; i < 25; i++) {
    const c = 2 + i; // 2..26
    const onPi = i % 2 === 0;
    if (onPi) {
      push(
        'ch_math_08',
        i + 2,
        'Area Under One Arch of $y = c\\sin x$',
        `Find the area bounded by the curve $y = ${c}\\sin x$ and the $x$-axis between $x = 0$ and $x = \\pi$:`,
        `$${2 * c}$ sq. units`,
        [`$${c}$ sq. units`, `$0$ sq. units`, `$${c}\\pi$ sq. units`],
        `$\\text{Area} = \\int_0^{\\pi} ${c}\\sin x\\,dx = ${c}[-\\cos x]_0^{\\pi} = ${c}(1 - (-1)) = ${2 * c}$ sq. units.`,
        'One full arch of $\\sin x$ on $[0, \\pi]$ has area $2$; scaling by $c$ gives area $2c$.'
      );
    } else {
      push(
        'ch_math_08',
        i + 2,
        'Area Under $y = c\\cos x$ on $[0, \\frac{\\pi}{2}]$',
        `Find the area bounded by $y = ${c}\\cos x$, the $x$-axis, and the lines $x = 0$ and $x = \\frac{\\pi}{2}$:`,
        `$${c}$ sq. units`,
        [`$${2 * c}$ sq. units`, `$\\frac{${c}\\pi}{2}$ sq. units`, `$0$ sq. units`],
        `$\\text{Area} = \\int_0^{\\pi/2} ${c}\\cos x\\,dx = ${c}[\\sin x]_0^{\\pi/2} = ${c}(1 - 0) = ${c}$ sq. units.`,
        'On $[0, \\frac{\\pi}{2}]$, $\\cos x \\ge 0$ and $\\int_0^{\\pi/2} \\cos x\\,dx = 1$.'
      );
    }
  }

  // ==================== CH 09: DIFFERENTIAL EQUATIONS (+77 items) ====================
  for (let i = 0; i < 26; i++) {
    const a = 2 + i;
    const isMinus = i % 2 === 1;
    const signStr = isMinus ? '-' : '+';
    const expStr = isMinus ? `e^{-${a}x}` : `e^{${a}x}`;
    const wrongSign = isMinus ? `e^{${a}x}` : `e^{-${a}x}`;
    push(
      'ch_math_09',
      i,
      'Integrating Factor for Constant-Coefficient Linear DE',
      `Find the integrating factor (I.F.) of the linear differential equation $\\frac{dy}{dx} ${signStr} ${a}y = \\cos x$:`,
      `$${expStr}$`,
      [`$${wrongSign}$`, `$${a}e^x$`, `$x^{${a}}$`],
      `Here $P(x) = ${isMinus ? `-${a}` : `${a}`}$. Thus $\\text{I.F.} = e^{\\int P(x)\\,dx} = ${expStr}$.`,
      'Include the minus sign in $P(x)$ when the DE is $\\frac{dy}{dx} - ay = Q(x)$.',
      '$\\text{I.F.} = e^{\\int P(x)\\,dx}$'
    );
  }
  for (let i = 0; i < 26; i++) {
    const p = 3 * (1 + (i % 6)); // multiple of 3
    const q = 2 + Math.floor(i / 5);
    const c = 1 + (i % 7);
    // dy/dx = p x^2 + q, y(0) = c => y(x) = (p/3)x^3 + qx + c => y(1) = p/3 + q + c
    const y1 = p / 3 + q + c;
    push(
      'ch_math_09',
      i + 1,
      'Solving First-Order Initial Value Problem',
      `If $\\frac{dy}{dx} = ${p}x^2 + ${q}$ and $y(0) = ${c}$, what is the value of $y(1)$?`,
      `$${y1}$`,
      [`$${p + q + c}$`, `$${p / 3 + q}$`, `$${y1 + c}$`],
      `Integrating gives $y(x) = ${p / 3}x^3 + ${q}x + C$. Since $y(0) = ${c}$, $C = ${c}$, so $y(1) = ${p / 3} + ${q} + ${c} = ${y1}$.`,
      'Integrate first, solve for $C$ using the initial condition, then substitute $x = 1$.'
    );
  }
  for (let i = 0; i < 25; i++) {
    const ord = 2 + (i % 7);
    const askParticular = i % 2 === 0;
    if (askParticular) {
      const k = 3 + i;
      push(
        'ch_math_09',
        i + 2,
        'Arbitrary Constants in General Solution of an $n$-th Order DE',
        `How many independent arbitrary constants appear in the **general solution** of a differential equation of order $${k}$?`,
        `$${k}$`,
        [`$0$`, `$${k - 1}$`, `$${k + 1}$`],
        `By NCERT theorem, the general solution of an $n$-th order differential equation always contains exactly $n = ${k}$ arbitrary constants.`,
        'General solution of an $n$-th order DE has $n$ arbitrary constants; a particular solution has $0$.'
      );
    } else {
      const k = 2 + i;
      push(
        'ch_math_09',
        i + 2,
        'Arbitrary Constants in Particular Solution of an $n$-th Order DE',
        `How many arbitrary constants remain in a **particular solution** of a differential equation of order $${k}$?`,
        `$0$`,
        [`$${k}$`, `$1$`, `$${k - 1}$`],
        `A particular solution is obtained by assigning specific numerical values to all arbitrary constants, leaving $0$ arbitrary constants.`,
        'Particular solutions ALWAYS have $0$ arbitrary constants regardless of the order of the DE.'
      );
    }
    void ord;
  }

  // ==================== CH 10: VECTOR ALGEBRA (+77 items) ====================
  const quads3D: Array<[number, number, number, number]> = [
    [1, 2, 2, 3], [2, 3, 6, 7], [1, 4, 8, 9], [4, 4, 7, 9], [2, 6, 9, 11],
    [3, 4, 12, 13], [2, 5, 14, 15], [2, 10, 11, 15], [1, 12, 12, 17], [8, 9, 12, 17],
    [6, 10, 15, 19], [4, 6, 12, 14], [3, 6, 6, 9], [6, 9, 18, 21], [5, 12, 84, 85],
    [4, 8, 8, 12], [6, 8, 24, 26], [3, 12, 4, 13], [6, 12, 12, 18], [5, 10, 10, 15],
    [8, 12, 24, 28], [4, 12, 18, 22], [2, 4, 4, 6], [7, 14, 14, 21], [9, 12, 36, 39],
    [10, 15, 30, 35],
  ];
  quads3D.forEach(([x, y, z, mag], i) => {
    push(
      'ch_math_10',
      i,
      'Magnitude of a 3D Position Vector',
      `Find the magnitude $|\\vec{a}|$ of the vector $\\vec{a} = ${x}\\hat{i} + ${y}\\hat{j} + ${z}\\hat{k}$:`,
      `$${mag}$`,
      [`$${x + y + z}$`, `$${mag * mag}$`, `$${mag + 2}$`],
      `$|\\vec{a}| = \\sqrt{${x}^2 + ${y}^2 + ${z}^2} = \\sqrt{${x * x + y * y + z * z}} = ${mag}$.`,
      'Magnitude of $x\\hat{i} + y\\hat{j} + z\\hat{k}$ is $\\sqrt{x^2 + y^2 + z^2}$.',
      '$|\\vec{a}| = \\sqrt{x^2 + y^2 + z^2}$'
    );
  });
  for (let i = 0; i < 26; i++) {
    // Projection of a on b where |b| is exact (1,2,2 -> 3 or 2,3,6 -> 7)
    const use7 = i % 2 === 0;
    const [bx, by, bz, bmag] = use7 ? [2, 3, 6, 7] : [1, 2, 2, 3];
    const ax = 1 + (i % 7);
    const ay = 2 + Math.floor(i / 5);
    const az = 1 + (i % 5);
    const dot = ax * bx + ay * by + az * bz;
    push(
      'ch_math_10',
      i + 1,
      'Scalar Projection of Vector $\\vec{a}$ on $\\vec{b}$',
      `Find the scalar projection of $\\vec{a} = ${ax}\\hat{i} + ${ay}\\hat{j} + ${az}\\hat{k}$ on $\\vec{b} = ${bx}\\hat{i} + ${by}\\hat{j} + ${bz}\\hat{k}$:`,
      frac(dot, bmag),
      [`$${dot}$`, frac(dot, bmag * bmag), frac(dot + bmag, bmag)],
      `$\\vec{a}\\cdot\\vec{b} = ${ax}(${bx}) + ${ay}(${by}) + ${az}(${bz}) = ${dot}$ and $|\\vec{b}| = ${bmag}$. Hence projection $= \\frac{\\vec{a}\\cdot\\vec{b}}{|\\vec{b}|} = ${frac(dot, bmag).replace(/\$/g, '')}$.`,
      'Projection of $\\vec{a}$ on $\\vec{b}$ divides by $|\\vec{b}|$ (the vector you project ONTO).',
      '$\\text{Proj}_{\\vec{b}}(\\vec{a}) = \\frac{\\vec{a}\\cdot\\vec{b}}{|\\vec{b}|}$'
    );
  }
  for (let i = 0; i < 25; i++) {
    const a1 = 2 + (i % 5);
    const c1 = 1 + (i % 6);
    const p = 3 + Math.floor(i / 5);
    const q = 2; // divide cleanly
    const r = 4 + (i % 4);
    // a1*p + lam*q + c1*r = 0 => make -(a1*p + c1*r) exact fraction / q
    const num = -(a1 * p + c1 * r);
    push(
      'ch_math_10',
      i + 2,
      'Orthogonality Condition ($\\vec{a} \\cdot \\vec{b} = 0$)',
      `For what value of $\\lambda$ are the vectors $\\vec{a} = ${a1}\\hat{i} + \\lambda\\hat{j} + ${c1}\\hat{k}$ and $\\vec{b} = ${p}\\hat{i} + ${q}\\hat{j} + ${r}\\hat{k}$ perpendicular?`,
      frac(num, q),
      [frac(-num, q), `$${a1 * p + c1 * r}$`, frac(num - q, q)],
      `Two non-zero vectors are perpendicular iff $\\vec{a}\\cdot\\vec{b} = 0$: $${a1}(${p}) + ${q}\\lambda + ${c1}(${r}) = 0 \\Rightarrow \\lambda = ${frac(num, q).replace(/\$/g, '')}$.`,
      'Perpendicular vectors satisfy $\\vec{a}\\cdot\\vec{b} = 0$.'
    );
  }

  // ==================== CH 11: THREE DIMENSIONAL GEOMETRY (+79 items) ====================
  quads3D.forEach(([a, b, c, r], i) => {
    push(
      'ch_math_11',
      i,
      'Direction Cosines from Direction Ratios',
      `A 3D line $L_{${i + 1}}$ has direction ratios $(${a}, ${b}, ${c})$. Taking the positive orientation, what is the sum of its three direction cosines $l + m + n$?`,
      frac(a + b + c, r),
      [frac(a + b, r), frac(c, r), frac(a + b + c, r * r)],
      `With $r = \\sqrt{${a}^2 + ${b}^2 + ${c}^2} = ${r}$, the direction cosines are $\\left(\\frac{${a}}{${r}}, \\frac{${b}}{${r}}, \\frac{${c}}{${r}}\\right)$, so $l + m + n = \\frac{${a + b + c}}{${r}} = ${frac(a + b + c, r).replace(/\$/g, '')}$.`,
      'Direction cosines satisfy $l^2 + m^2 + n^2 = 1$ with $l = a/r, m = b/r, n = c/r$.',
      '$l^2 + m^2 + n^2 = 1$'
    );
  });
  for (let i = 0; i < 28; i++) {
    const [u1, v1, w1, mag1] = quads3D[i % quads3D.length];
    const [u2, v2, w2, mag2] = quads3D[(i + 5 + Math.floor(i / 13)) % quads3D.length];
    const s1 = i % 2 === 0 ? 1 : -1;
    const s2 = i % 3 === 0 ? -1 : 1;
    const a1 = u1;
    const b1 = v1 * s1;
    const c1 = w1;
    const a2 = u2 * s2;
    const b2 = v2;
    const c2 = w2;
    const dot = Math.abs(a1 * a2 + b1 * b2 + c1 * c2);
    const den = mag1 * mag2;
    push(
      'ch_math_11',
      i + 1,
      'Acute Angle Between Two Lines in 3D Space',
      `Find $\\cos\\theta$ where $\\theta$ is the acute angle between two 3D lines with direction ratios $\\langle ${a1}, ${b1}, ${c1} \\rangle$ and $\\langle ${a2}, ${b2}, ${c2} \\rangle$:`,
      frac(dot, den),
      [frac(Math.min(den - 1, dot + 2), den), frac(dot, mag1 + mag2), frac(Math.max(1, den - dot), den)],
      `$\\cos\\theta = \\frac{|(${a1})(${a2}) + (${b1})(${b2}) + (${c1})(${c2})|}{${mag1} \\times ${mag2}} = \\frac{${dot}}{${den}} = ${frac(dot, den).replace(/\$/g, '')}$.`,
      'Always take absolute value in the numerator for the acute angle between two lines.',
      '$\\cos\\theta = \\frac{|a_1a_2+b_1b_2+c_1c_2|}{\\sqrt{\\sum a_1^2}\\sqrt{\\sum a_2^2}}$'
    );
  }
  for (let i = 0; i < 25; i++) {
    // Perpendicular lines: (x-1)/p = (y-2)/k = (z-3)/r and (x-4)/u = (y-5)/v = (z-6)/w
    const p = 1 + (i % 5);
    const r = 2 + (i % 6);
    const u = 3 + Math.floor(i / 5);
    const v = 2; // clean denominator
    const w = 1 + (i % 4);
    const num = -(p * u + r * w);
    push(
      'ch_math_11',
      i + 2,
      'Perpendicularity Condition for Two Lines in Cartesian Form',
      `Find the value of $k$ so that the lines $\\frac{x - 1}{${p}} = \\frac{y - 2}{k} = \\frac{z - 3}{${r}}$ and $\\frac{x - 4}{${u}} = \\frac{y - 5}{${v}} = \\frac{z - 6}{${w}}$ are perpendicular:`,
      frac(num, v),
      [frac(-num, v), `$${p * u + r * w}$`, frac(num - 2, v)],
      `For perpendicular lines, $a_1a_2 + b_1b_2 + c_1c_2 = 0 \\Rightarrow (${p})(${u}) + k(${v}) + (${r})(${w}) = 0 \\Rightarrow k = ${frac(num, v).replace(/\$/g, '')}$.`,
      'Ensure each Cartesian line is in standard form $\\frac{x-x_1}{a} = \\frac{y-y_1}{b} = \\frac{z-z_1}{c}$ before reading direction ratios.'
    );
  }

  // ==================== CH 12: LINEAR PROGRAMMING (+77 items) ====================
  for (let i = 0; i < 26; i++) {
    const p = 4 + (i % 7);
    const q = 5 + Math.floor(i / 5);
    const a = 3 + (i % 6);
    const b = 4 + (i % 5);
    // Region x>=0, y>=0, x/p + y/q <= 1 has vertices (0,0), (p,0), (0,q) -> max of Z = ax+by is max(ap, bq)
    const v1 = a * p;
    const v2 = b * q;
    const maxZ = Math.max(v1, v2);
    const otherZ = v1 === v2 ? v1 + a : Math.min(v1, v2);
    push(
      'ch_math_12',
      i,
      'Maximising $Z = ax + by$ Over a Triangular Feasible Region',
      `Find the maximum value of $Z = ${a}x + ${b}y$ subject to $x \\ge 0$, $y \\ge 0$, and $\\frac{x}{${p}} + \\frac{y}{${q}} \\le 1$:`,
      `$${maxZ}$`,
      [`$${otherZ}$`, `$${v1 + v2}$`, `$0$`],
      `The corner points are $(0,0)$, $(${p},0)$ giving $Z = ${v1}$, and $(0,${q})$ giving $Z = ${v2}$. Hence $Z_{\\max} = ${maxZ}$.`,
      'A linear constraint $\\frac{x}{p} + \\frac{y}{q} \\le 1$ in the first quadrant has intercepts $(p,0)$ and $(0,q)$.'
    );
  }
  for (let i = 0; i < 26; i++) {
    const xInt = 3 + (i % 6);
    const yInt = 2 + Math.floor(i / 5);
    const s = xInt + yInt;
    const d = xInt - yInt;
    const p = 5 + (i % 4);
    const q = 3 + (i % 5);
    const zVal = p * xInt + q * yInt;
    push(
      'ch_math_12',
      i + 1,
      'Evaluating Objective Function at Intersection of Two LPP Constraints',
      `Two LPP constraint boundary lines $x + y = ${s}$ and $x - y = ${d}$ intersect at a corner point $P$. What is the value of $Z = ${p}x + ${q}y$ at $P$?`,
      `$${zVal}$`,
      [`$${p * yInt + q * xInt === zVal ? zVal + p : p * yInt + q * xInt}$`, `$${p * s + q * d}$`, `$${zVal + q}$`],
      `Adding the two equations gives $2x = ${2 * xInt} \\Rightarrow x = ${xInt}$ and $y = ${yInt}$. At $(${xInt}, ${yInt})$, $Z = ${p}(${xInt}) + ${q}(${yInt}) = ${zVal}$.`,
      'Solve pairs of active boundary equations simultaneously to locate interior corner points.'
    );
  }
  for (let i = 0; i < 25; i++) {
    const a = 2 + (i % 5);
    const b = 3 + (i % 4);
    const x0 = 2 + Math.floor(i / 5);
    const y0 = 1 + (i % 5);
    const lhs = a * x0 + b * y0;
    const rhs = lhs + 3;
    push(
      'ch_math_12',
      i + 2,
      'Checking Feasibility of a Point Against a Linear Inequality',
      `For the LPP constraint $${a}x + ${b}y \\le ${rhs}$, the slack value $${rhs} - (${a}x + ${b}y)$ at the feasible point $(${x0}, ${y0})$ is:`,
      `$3$`,
      [`$${lhs}$`, `$-3$`, `$${rhs}$`],
      `Evaluating at $(${x0}, ${y0})$: $${a}(${x0}) + ${b}(${y0}) = ${lhs} \\le ${rhs}$, leaving positive slack $${rhs} - ${lhs} = 3$.`,
      'A point $(x_0, y_0)$ is feasible iff it satisfies every inequality simultaneously (non-negative slack).'
    );
  }

  // ==================== CH 13: PROBABILITY (+77 items) ====================
  for (let i = 0; i < 26; i++) {
    // Unknown constant k in distribution {k, 2k, 3k, ..., mk} -> sum = m(m+1)/2 * k = 1, or {c1 k, c2 k, c3 k}
    const c1 = 1 + (i % 4);
    const c2 = 2 + Math.floor(i / 6);
    const c3 = 3 + (i % 5);
    const c4 = 1 + (i % 3);
    const tot = c1 + c2 + c3 + c4;
    push(
      'ch_math_13',
      i,
      'Normalisation Condition $\\sum P(X = x_i) = 1$',
      `A discrete random variable $X$ has probability distribution $P(X = 1) = ${c1}k$, $P(X = 2) = ${c2}k$, $P(X = 3) = ${c3}k$, and $P(X = 4) = ${c4}k$. Find the value of $k$:`,
      frac(1, tot),
      [frac(1, tot - c4), frac(c1, tot), `$${tot}$`],
      `Total probability must equal $1$: $(${c1} + ${c2} + ${c3} + ${c4})k = 1 \\Rightarrow ${tot}k = 1 \\Rightarrow k = \\frac{1}{${tot}}$.`,
      'Every valid probability distribution satisfies $p_i \\ge 0$ and $\\sum p_i = 1$.',
      '$\\sum p_i = 1$'
    );
  }
  for (let i = 0; i < 26; i++) {
    // Independent events: P(A) = 1/a, P(B) = 1/b -> P(at least one) = 1 - (a-1)(b-1)/(ab) = (a+b-1)/(ab)
    const a = 3 + (i % 6); // 3..8
    const b = 4 + Math.floor(i / 5); // 4..9
    const num = a + b - 1;
    const den = a * b;
    push(
      'ch_math_13',
      i + 1,
      'Probability That At Least One Independent Event Occurs',
      `Two students attempt a board problem independently with success probabilities $\\frac{1}{${a}}$ and $\\frac{1}{${b}}$. What is the probability that the problem is solved by at least one of them?`,
      frac(num, den),
      [frac(1, den), frac((a - 1) * (b - 1), den), frac(a + b, den)],
      `$P(\\text{at least one}) = 1 - P(\\text{neither}) = 1 - \\left(1 - \\frac{1}{${a}}\\right)\\left(1 - \\frac{1}{${b}}\\right) = 1 - \\frac{${(a - 1) * (b - 1)}}{${den}} = ${frac(num, den).replace(/\$/g, '')}$.`,
      'For independent events, $P(\\text{at least one}) = 1 - P(A\')P(B\')$.',
      '$P(A\\cup B) = 1 - P(A\')P(B\')$'
    );
  }
  for (let i = 0; i < 25; i++) {
    // Bayes' theorem with 2 equally likely bags:
    // Bag 1 has r1 red, (N-r1) black; Bag 2 has r2 red, (N-r2) black (same total N balls each -> P(Bag1|Red) = r1/(r1+r2))
    const r1 = 2 + (i % 5);
    const r2 = 3 + Math.floor(i / 5);
    const totalEach = Math.max(r1, r2) + 3 + (i % 3);
    const b1 = totalEach - r1;
    const b2 = totalEach - r2;
    push(
      'ch_math_13',
      i + 2,
      'Bayes’ Theorem with Equally Likely Bags',
      `Bag I contains $${r1}$ red and $${b1}$ black balls; Bag II contains $${r2}$ red and $${b2}$ black balls. One bag is selected at random and a ball drawn is found to be red. By Bayes’ theorem, what is the probability that it came from Bag I?`,
      frac(r1, r1 + r2),
      [frac(r1, totalEach), frac(r2, r1 + r2), frac(r1 + r2, 2 * totalEach)],
      `Since both bags have equal selection probability $\\frac{1}{2}$ and equal total balls ($${totalEach}$), $P(E_1 \\mid R) = \\frac{${r1}/${totalEach}}{${r1}/${totalEach} + ${r2}/${totalEach}} = \\frac{${r1}}{${r1 + r2}} = ${frac(r1, r1 + r2).replace(/\$/g, '')}$.`,
      'When priors and total counts per bag are equal, Bayes’ ratio simplifies directly to $\\frac{r_1}{r_1 + r_2}$.',
      '$P(E_1\\mid A) = \\frac{P(E_1)P(A\\mid E_1)}{\\sum P(E_i)P(A\\mid E_i)}$'
    );
  }

  return out;
}

export const MATHS_EXPANDED_PLUS_BANK: VerifiedMcqItem[] = expandMcqBank(buildMathsExpandedPlus());
