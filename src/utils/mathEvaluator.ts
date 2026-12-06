// Pure TypeScript Safe Mathematical Expression Evaluator & Solver Engine
// Uses a deterministic Tokenizer + Shunting-Yard Parser + RPN Evaluator (ZERO eval/Function).

import { normalizeSuperscriptsToCaret } from './mathNotation';

export type AngleUnit = 'DEG' | 'RAD' | 'GRAD';

export interface EvalContext {
  angleUnit?: AngleUnit;
  ans?: number;
  x?: number;
  vars?: Record<string, number>;
}

export interface EvalResult {
  ok: boolean;
  value?: number;
  formatted?: string;
  error?: string;
}

export interface FractionResult {
  numerator: number;
  denominator: number;
  formatted: string;
}

type Token =
  | { type: 'number'; value: number }
  | { type: 'ident'; name: string }
  | { type: 'op'; op: string }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' };

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  π: Math.PI,
  e: Math.E,
  phi: (1 + Math.sqrt(5)) / 2,
  φ: (1 + Math.sqrt(5)) / 2,
  tau: Math.PI * 2,
  τ: Math.PI * 2,
};

const FUNCTION_ARITY: Record<string, { min: number; max: number }> = {
  sin: { min: 1, max: 1 },
  cos: { min: 1, max: 1 },
  tan: { min: 1, max: 1 },
  asin: { min: 1, max: 1 },
  acos: { min: 1, max: 1 },
  atan: { min: 1, max: 1 },
  sinh: { min: 1, max: 1 },
  cosh: { min: 1, max: 1 },
  tanh: { min: 1, max: 1 },
  asinh: { min: 1, max: 1 },
  acosh: { min: 1, max: 1 },
  atanh: { min: 1, max: 1 },
  sqrt: { min: 1, max: 1 },
  cbrt: { min: 1, max: 1 },
  ln: { min: 1, max: 1 },
  log: { min: 1, max: 2 },
  log2: { min: 1, max: 1 },
  abs: { min: 1, max: 1 },
  floor: { min: 1, max: 1 },
  ceil: { min: 1, max: 1 },
  round: { min: 1, max: 1 },
  exp: { min: 1, max: 1 },
  deg: { min: 1, max: 1 },
  rad: { min: 1, max: 1 },
  ncr: { min: 2, max: 2 },
  npr: { min: 2, max: 2 },
  gcd: { min: 2, max: 2 },
  lcm: { min: 2, max: 2 },
  mean: { min: 1, max: 64 },
  stdev: { min: 1, max: 64 },
  min: { min: 1, max: 64 },
  max: { min: 1, max: 64 },
};

function toRadians(val: number, unit: AngleUnit): number {
  if (unit === 'DEG') return (val * Math.PI) / 180;
  if (unit === 'GRAD') return (val * Math.PI) / 200;
  return val;
}

function fromRadians(rad: number, unit: AngleUnit): number {
  if (unit === 'DEG') return (rad * 180) / Math.PI;
  if (unit === 'GRAD') return (rad * 200) / Math.PI;
  return rad;
}

function factorial(n: number): number {
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
    throw new Error('Factorial requires a non-negative integer');
  }
  if (n > 170) throw new Error('Factorial overflow');
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
}

function combinations(n: number, r: number): number {
  if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0 || r > n) {
    throw new Error('nCr requires integers with 0 <= r <= n');
  }
  const k = Math.min(r, n - r);
  let res = 1;
  for (let i = 1; i <= k; i++) {
    res = (res * (n - k + i)) / i;
  }
  return Math.round(res);
}

function permutations(n: number, r: number): number {
  if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0 || r > n) {
    throw new Error('nPr requires integers with 0 <= r <= n');
  }
  let res = 1;
  for (let i = 0; i < r; i++) {
    res *= n - i;
  }
  return res;
}

function gcdInt(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
}

function lcmInt(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return Math.abs(Math.round(a) * Math.round(b)) / gcdInt(a, b);
}

function preprocessExpression(raw: string): string {
  return normalizeSuperscriptsToCaret(raw)
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/√/g, 'sqrt')
    .replace(/\*\*/g, '^')
    .trim();
}

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Number literal (including scientific notation e.g. 1.5e-3)
    if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < expr.length && /[0-9]/.test(expr[i + 1]))) {
      let numStr = '';
      let hasDot = false;
      while (i < expr.length && (/[0-9]/.test(expr[i]) || (expr[i] === '.' && !hasDot))) {
        if (expr[i] === '.') hasDot = true;
        numStr += expr[i];
        i++;
      }
      if (i < expr.length && (expr[i] === 'e' || expr[i] === 'E')) {
        const next = expr[i + 1];
        const afterNext = expr[i + 2];
        if (
          (next && /[0-9]/.test(next)) ||
          ((next === '+' || next === '-') && afterNext && /[0-9]/.test(afterNext))
        ) {
          numStr += expr[i++];
          if (expr[i] === '+' || expr[i] === '-') numStr += expr[i++];
          while (i < expr.length && /[0-9]/.test(expr[i])) {
            numStr += expr[i++];
          }
        }
      }
      const parsed = Number(numStr);
      if (Number.isNaN(parsed)) throw new Error(`Invalid number "${numStr}"`);
      tokens.push({ type: 'number', value: parsed });
      continue;
    }

    // Identifiers (functions, constants, variables, mod)
    if (/[a-zA-Zπφτ_]/.test(ch)) {
      let ident = '';
      while (i < expr.length && /[a-zA-Z0-9πφτ_]/.test(expr[i])) {
        ident += expr[i++];
      }
      const lower = ident.toLowerCase();
      if (lower === 'mod') {
        tokens.push({ type: 'op', op: 'mod' });
      } else {
        tokens.push({ type: 'ident', name: lower });
      }
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }

    if (['+', '-', '*', '/', '^', '!', '%'].includes(ch)) {
      tokens.push({ type: 'op', op: ch });
      i++;
      continue;
    }

    throw new Error(`Unsupported symbol "${ch}"`);
  }

  // Insert implicit multiplication where appropriate
  const out: Token[] = [];
  for (let idx = 0; idx < tokens.length; idx++) {
    const curr = tokens[idx];
    const prev = out[out.length - 1];

    if (prev) {
      const prevProducesValue =
        prev.type === 'number' ||
        prev.type === 'rparen' ||
        (prev.type === 'ident' && !(prev.name in FUNCTION_ARITY)) ||
        (prev.type === 'op' && (prev.op === '!' || prev.op === '%'));

      const currStartsValue =
        curr.type === 'number' ||
        curr.type === 'lparen' ||
        curr.type === 'ident';

      // Never multiply `func(` as `func * (`
      const isFunctionCall =
        prev.type === 'ident' && prev.name in FUNCTION_ARITY && curr.type === 'lparen';

      if (prevProducesValue && currStartsValue && !isFunctionCall) {
        out.push({ type: 'op', op: '*' });
      }
    }

    out.push(curr);
  }

  return out;
}

type RpnItem =
  | { type: 'number'; value: number }
  | { type: 'var'; name: string }
  | { type: 'op'; op: string }
  | { type: 'func'; name: string; argc: number };

const PRECEDENCE: Record<string, number> = {
  '+': 1,
  '-': 1,
  '*': 2,
  '/': 2,
  mod: 2,
  'u+': 3,
  'u-': 3,
  '^': 4,
  '!': 5,
  '%': 5,
};

const RIGHT_ASSOC = new Set(['^', 'u+', 'u-']);

function toRpn(tokens: Token[]): RpnItem[] {
  const output: RpnItem[] = [];
  const opStack: Array<{ type: 'op'; op: string } | { type: 'func'; name: string } | { type: 'lparen' }> = [];
  const argCountStack: number[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const prev = i > 0 ? tokens[i - 1] : null;

    if (tok.type === 'number') {
      output.push({ type: 'number', value: tok.value });
      continue;
    }

    if (tok.type === 'ident') {
      const next = tokens[i + 1];
      if (tok.name in FUNCTION_ARITY && next?.type === 'lparen') {
        opStack.push({ type: 'func', name: tok.name });
        continue;
      }
      if (tok.name in FUNCTION_ARITY) {
        throw new Error(`Function "${tok.name}" requires parentheses, e.g. ${tok.name}(x)`);
      }
      output.push({ type: 'var', name: tok.name });
      continue;
    }

    if (tok.type === 'lparen') {
      opStack.push({ type: 'lparen' });
      const prevOp = opStack[opStack.length - 2];
      if (prevOp?.type === 'func') {
        const nextTok = tokens[i + 1];
        argCountStack.push(nextTok?.type === 'rparen' ? 0 : 1);
      }
      continue;
    }

    if (tok.type === 'comma') {
      while (opStack.length > 0 && opStack[opStack.length - 1].type !== 'lparen') {
        const top = opStack.pop()!;
        if (top.type === 'op') output.push({ type: 'op', op: top.op });
      }
      if (opStack.length === 0 || argCountStack.length === 0) {
        throw new Error('Unexpected comma');
      }
      argCountStack[argCountStack.length - 1] += 1;
      continue;
    }

    if (tok.type === 'rparen') {
      while (opStack.length > 0 && opStack[opStack.length - 1].type !== 'lparen') {
        const top = opStack.pop()!;
        if (top.type === 'op') output.push({ type: 'op', op: top.op });
      }
      if (opStack.length === 0) throw new Error('Mismatched parentheses');
      opStack.pop(); // pop lparen
      const maybeFunc = opStack[opStack.length - 1];
      if (maybeFunc?.type === 'func') {
        opStack.pop();
        const argc = argCountStack.pop() ?? 1;
        const spec = FUNCTION_ARITY[maybeFunc.name];
        if (argc < spec.min || argc > spec.max) {
          throw new Error(
            `${maybeFunc.name}() expects ${spec.min === spec.max ? spec.min : `${spec.min}-${spec.max}`} arguments`
          );
        }
        output.push({ type: 'func', name: maybeFunc.name, argc });
      }
      continue;
    }

    if (tok.type === 'op') {
      // Determine unary vs binary for + / -
      const isUnary =
        (tok.op === '+' || tok.op === '-') &&
        (!prev ||
          prev.type === 'lparen' ||
          prev.type === 'comma' ||
          (prev.type === 'op' && prev.op !== '!' && prev.op !== '%'));

      const actualOp = isUnary ? (tok.op === '-' ? 'u-' : 'u+') : tok.op;

      if (actualOp === '!' || actualOp === '%') {
        // Postfix operators bind immediately on top of existing higher/equal prec
        while (opStack.length > 0) {
          const top = opStack[opStack.length - 1];
          if (top.type === 'op' && PRECEDENCE[top.op] >= PRECEDENCE[actualOp]) {
            opStack.pop();
            output.push({ type: 'op', op: top.op });
          } else {
            break;
          }
        }
        output.push({ type: 'op', op: actualOp });
        continue;
      }

      while (opStack.length > 0) {
        const top = opStack[opStack.length - 1];
        if (top.type !== 'op') break;
        const pTop = PRECEDENCE[top.op] ?? 0;
        const pCurr = PRECEDENCE[actualOp] ?? 0;
        if (pTop > pCurr || (pTop === pCurr && !RIGHT_ASSOC.has(actualOp))) {
          opStack.pop();
          output.push({ type: 'op', op: top.op });
        } else {
          break;
        }
      }
      opStack.push({ type: 'op', op: actualOp });
    }
  }

  while (opStack.length > 0) {
    const top = opStack.pop()!;
    if (top.type === 'lparen') throw new Error('Mismatched parentheses');
    if (top.type === 'op') output.push({ type: 'op', op: top.op });
  }

  return output;
}

function evalRpn(rpn: RpnItem[], ctx: EvalContext): number {
  const angleUnit: AngleUnit = ctx.angleUnit || 'DEG';
  const stack: number[] = [];

  for (const item of rpn) {
    if (item.type === 'number') {
      stack.push(item.value);
      continue;
    }

    if (item.type === 'var') {
      if (item.name === 'ans' && typeof ctx.ans === 'number') {
        stack.push(ctx.ans);
      } else if (item.name === 'x' && typeof ctx.x === 'number') {
        stack.push(ctx.x);
      } else if (ctx.vars && item.name in ctx.vars) {
        stack.push(ctx.vars[item.name]);
      } else if (item.name in CONSTANTS) {
        stack.push(CONSTANTS[item.name]);
      } else {
        throw new Error(`Unknown identifier "${item.name}"`);
      }
      continue;
    }

    if (item.type === 'op') {
      if (item.op === 'u-') {
        if (stack.length < 1) throw new Error('Invalid unary minus');
        stack.push(-stack.pop()!);
        continue;
      }
      if (item.op === 'u+') {
        if (stack.length < 1) throw new Error('Invalid unary plus');
        continue;
      }
      if (item.op === '!') {
        if (stack.length < 1) throw new Error('Invalid factorial');
        stack.push(factorial(stack.pop()!));
        continue;
      }
      if (item.op === '%') {
        if (stack.length < 1) throw new Error('Invalid percent');
        stack.push(stack.pop()! / 100);
        continue;
      }

      if (stack.length < 2) throw new Error(`Missing operand for "${item.op}"`);
      const b = stack.pop()!;
      const a = stack.pop()!;

      switch (item.op) {
        case '+':
          stack.push(a + b);
          break;
        case '-':
          stack.push(a - b);
          break;
        case '*':
          stack.push(a * b);
          break;
        case '/':
          if (b === 0) throw new Error('Division by zero');
          stack.push(a / b);
          break;
        case 'mod':
          if (b === 0) throw new Error('Modulo by zero');
          stack.push(a % b);
          break;
        case '^':
          stack.push(Math.pow(a, b));
          break;
        default:
          throw new Error(`Unknown operator "${item.op}"`);
      }
      continue;
    }

    if (item.type === 'func') {
      if (stack.length < item.argc) throw new Error(`Not enough arguments for ${item.name}()`);
      const args = stack.splice(stack.length - item.argc, item.argc);
      const a0 = args[0];

      switch (item.name) {
        case 'sin':
          stack.push(Math.sin(toRadians(a0, angleUnit)));
          break;
        case 'cos':
          stack.push(Math.cos(toRadians(a0, angleUnit)));
          break;
        case 'tan': {
          const rad = toRadians(a0, angleUnit);
          if (Math.abs(Math.cos(rad)) < 1e-12) throw new Error('Undefined tan value');
          stack.push(Math.tan(rad));
          break;
        }
        case 'asin':
          stack.push(fromRadians(Math.asin(a0), angleUnit));
          break;
        case 'acos':
          stack.push(fromRadians(Math.acos(a0), angleUnit));
          break;
        case 'atan':
          stack.push(fromRadians(Math.atan(a0), angleUnit));
          break;
        case 'sinh':
          stack.push(Math.sinh(a0));
          break;
        case 'cosh':
          stack.push(Math.cosh(a0));
          break;
        case 'tanh':
          stack.push(Math.tanh(a0));
          break;
        case 'asinh':
          stack.push(Math.asinh(a0));
          break;
        case 'acosh':
          stack.push(Math.acosh(a0));
          break;
        case 'atanh':
          stack.push(Math.atanh(a0));
          break;
        case 'sqrt':
          if (a0 < 0) throw new Error('Square root of negative number');
          stack.push(Math.sqrt(a0));
          break;
        case 'cbrt':
          stack.push(Math.cbrt(a0));
          break;
        case 'ln':
          if (a0 <= 0) throw new Error('ln domain error');
          stack.push(Math.log(a0));
          break;
        case 'log':
          if (args.length === 2) {
            if (a0 <= 0 || args[1] <= 0 || args[1] === 1) throw new Error('log base domain error');
            stack.push(Math.log(a0) / Math.log(args[1]));
          } else {
            if (a0 <= 0) throw new Error('log domain error');
            stack.push(Math.log10(a0));
          }
          break;
        case 'log2':
          if (a0 <= 0) throw new Error('log2 domain error');
          stack.push(Math.log2(a0));
          break;
        case 'abs':
          stack.push(Math.abs(a0));
          break;
        case 'floor':
          stack.push(Math.floor(a0));
          break;
        case 'ceil':
          stack.push(Math.ceil(a0));
          break;
        case 'round':
          stack.push(Math.round(a0));
          break;
        case 'exp':
          stack.push(Math.exp(a0));
          break;
        case 'deg':
          stack.push((a0 * 180) / Math.PI);
          break;
        case 'rad':
          stack.push((a0 * Math.PI) / 180);
          break;
        case 'ncr':
          stack.push(combinations(a0, args[1]));
          break;
        case 'npr':
          stack.push(permutations(a0, args[1]));
          break;
        case 'gcd':
          stack.push(gcdInt(a0, args[1]));
          break;
        case 'lcm':
          stack.push(lcmInt(a0, args[1]));
          break;
        case 'mean':
          stack.push(args.reduce((s, v) => s + v, 0) / args.length);
          break;
        case 'stdev': {
          const m = args.reduce((s, v) => s + v, 0) / args.length;
          const v = args.reduce((s, val) => s + (val - m) ** 2, 0) / args.length;
          stack.push(Math.sqrt(v));
          break;
        }
        case 'min':
          stack.push(Math.min(...args));
          break;
        case 'max':
          stack.push(Math.max(...args));
          break;
        default:
          throw new Error(`Unknown function "${item.name}"`);
      }
    }
  }

  if (stack.length !== 1) throw new Error('Malformed expression');
  const finalVal = stack[0];
  if (typeof finalVal !== 'number' || Number.isNaN(finalVal) || !Number.isFinite(finalVal)) {
    throw new Error('Result is undefined');
  }
  return Math.abs(finalVal) < 1e-12 ? 0 : finalVal;
}

export function formatMathNumber(val: number): string {
  if (!Number.isFinite(val)) return 'Error';
  if (Math.abs(val) < 1e-12) return '0';
  if (Math.abs(val) >= 1e12 || (Math.abs(val) > 0 && Math.abs(val) < 1e-7)) {
    return val.toExponential(6).replace(/\.?0+e/, 'e');
  }
  return Number(val.toFixed(10)).toString();
}

export function evaluateMathExpression(rawExpression: string, ctx: EvalContext = {}): EvalResult {
  const cleaned = preprocessExpression(rawExpression);
  if (!cleaned) {
    return { ok: false, error: 'Empty expression' };
  }
  try {
    const tokens = tokenize(cleaned);
    const rpn = toRpn(tokens);
    const value = evalRpn(rpn, ctx);
    return {
      ok: true,
      value,
      formatted: formatMathNumber(value),
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Syntax error',
    };
  }
}

export function compileMathExpression(
  rawExpression: string
): ((x: number, angleUnit?: AngleUnit) => number | null) | null {
  const cleaned = preprocessExpression(rawExpression);
  if (!cleaned) return null;
  try {
    const tokens = tokenize(cleaned);
    const rpn = toRpn(tokens);
    return (x: number, angleUnit: AngleUnit = 'RAD') => {
      try {
        return evalRpn(rpn, { x, angleUnit });
      } catch {
        return null;
      }
    };
  } catch {
    return null;
  }
}

export function toExactFraction(value: number, maxDenominator = 10000): FractionResult | null {
  if (!Number.isFinite(value)) return null;
  if (Number.isInteger(value)) {
    return { numerator: value, denominator: 1, formatted: `${value}` };
  }

  const sign = value < 0 ? -1 : 1;
  const x = Math.abs(value);

  let h1 = 1;
  let h0 = 0;
  let k1 = 0;
  let k0 = 1;
  let b = x;

  for (let iter = 0; iter < 32; iter++) {
    const a = Math.floor(b);
    const h2 = a * h1 + h0;
    const k2 = a * k1 + k0;
    if (k2 > maxDenominator) break;

    h0 = h1;
    h1 = h2;
    k0 = k1;
    k1 = k2;

    const frac = b - a;
    if (frac < 1e-12) break;
    b = 1 / frac;
  }

  if (k1 === 0) return null;
  const approx = h1 / k1;
  if (Math.abs(x - approx) > 1e-7) return null;

  const numerator = sign * h1;
  const denominator = k1;
  return {
    numerator,
    denominator,
    formatted: denominator === 1 ? `${numerator}` : `${numerator}/${denominator}`,
  };
}

export interface QuadraticSolution {
  isValid: boolean;
  error?: string;
  discriminant: number;
  nature: 'two_real' | 'one_real' | 'complex';
  rootsFormatted: [string, string];
  realRoots?: [number, number];
  vertex: { x: number; y: number };
}

export function solveQuadratic(a: number, b: number, c: number): QuadraticSolution {
  if (![a, b, c].every(Number.isFinite) || a === 0) {
    return {
      isValid: false,
      error: 'Coefficient "a" must be a non-zero finite number.',
      discriminant: 0,
      nature: 'one_real',
      rootsFormatted: ['N/A', 'N/A'],
      vertex: { x: 0, y: c || 0 },
    };
  }
  const disc = b * b - 4 * a * c;
  const vx = -b / (2 * a);
  const vy = a * vx * vx + b * vx + c;

  if (disc > 1e-12) {
    const sqrtD = Math.sqrt(disc);
    const r1 = (-b + sqrtD) / (2 * a);
    const r2 = (-b - sqrtD) / (2 * a);
    return {
      isValid: true,
      discriminant: disc,
      nature: 'two_real',
      rootsFormatted: [formatMathNumber(r1), formatMathNumber(r2)],
      realRoots: [r1, r2],
      vertex: { x: vx, y: vy },
    };
  }

  if (Math.abs(disc) <= 1e-12) {
    const r = -b / (2 * a);
    return {
      isValid: true,
      discriminant: 0,
      nature: 'one_real',
      rootsFormatted: [formatMathNumber(r), formatMathNumber(r)],
      realRoots: [r, r],
      vertex: { x: vx, y: vy },
    };
  }

  const realPart = formatMathNumber(-b / (2 * a));
  const imagPart = formatMathNumber(Math.sqrt(-disc) / Math.abs(2 * a));
  return {
    isValid: true,
    discriminant: disc,
    nature: 'complex',
    rootsFormatted: [`${realPart} + ${imagPart}i`, `${realPart} - ${imagPart}i`],
    vertex: { x: vx, y: vy },
  };
}

export interface Linear2x2Solution {
  status: 'unique' | 'infinite' | 'none';
  x?: number;
  y?: number;
  message: string;
}

export function solveLinear2x2(
  a1: number,
  b1: number,
  c1: number,
  a2: number,
  b2: number,
  c2: number
): Linear2x2Solution {
  const det = a1 * b2 - a2 * b1;
  const detX = c1 * b2 - c2 * b1;
  const detY = a1 * c2 - a2 * c1;

  if (Math.abs(det) > 1e-12) {
    const x = detX / det;
    const y = detY / det;
    return {
      status: 'unique',
      x,
      y,
      message: `Unique intersection at x = ${formatMathNumber(x)}, y = ${formatMathNumber(y)}`,
    };
  }

  if (Math.abs(detX) <= 1e-12 && Math.abs(detY) <= 1e-12) {
    return { status: 'infinite', message: 'Coincident lines: infinitely many solutions.' };
  }
  return { status: 'none', message: 'Parallel lines: no solution exists.' };
}

export interface StatsSummary {
  count: number;
  sum: number;
  mean: number;
  median: number;
  mode: string;
  min: number;
  max: number;
  range: number;
  variance: number;
  stdDev: number;
}

export function computeStatsSummary(values: number[]): StatsSummary | null {
  const nums = values.filter((n) => Number.isFinite(n));
  if (nums.length === 0) return null;

  const sorted = [...nums].sort((a, b) => a - b);
  const count = nums.length;
  const sum = nums.reduce((s, n) => s + n, 0);
  const mean = sum / count;
  const median =
    count % 2 === 1
      ? sorted[(count - 1) / 2]
      : (sorted[count / 2 - 1] + sorted[count / 2]) / 2;

  const freq = new Map<number, number>();
  let maxFreq = 0;
  for (const n of nums) {
    const c = (freq.get(n) || 0) + 1;
    freq.set(n, c);
    if (c > maxFreq) maxFreq = c;
  }
  const modes = Array.from(freq.entries())
    .filter(([, c]) => c === maxFreq)
    .map(([v]) => formatMathNumber(v));
  const mode = maxFreq <= 1 ? 'No mode' : modes.slice(0, 3).join(', ');

  const min = sorted[0];
  const max = sorted[count - 1];
  const range = max - min;
  const variance = nums.reduce((acc, n) => acc + (n - mean) ** 2, 0) / count;
  const stdDev = Math.sqrt(variance);

  return { count, sum, mean, median, mode, min, max, range, variance, stdDev };
}

export type UnitCategory =
  | 'length'
  | 'mass'
  | 'temperature'
  | 'energy'
  | 'pressure'
  | 'speed'
  | 'data'
  | 'angle';

export const UNIT_DEFINITIONS: Record<
  UnitCategory,
  { label: string; units: Array<{ id: string; name: string; toBase: number }> }
> = {
  length: {
    label: 'Length',
    units: [
      { id: 'm', name: 'Meter (m)', toBase: 1 },
      { id: 'km', name: 'Kilometer (km)', toBase: 1000 },
      { id: 'cm', name: 'Centimeter (cm)', toBase: 0.01 },
      { id: 'mm', name: 'Millimeter (mm)', toBase: 0.001 },
      { id: 'mi', name: 'Mile (mi)', toBase: 1609.344 },
      { id: 'ft', name: 'Foot (ft)', toBase: 0.3048 },
      { id: 'in', name: 'Inch (in)', toBase: 0.0254 },
    ],
  },
  mass: {
    label: 'Mass',
    units: [
      { id: 'kg', name: 'Kilogram (kg)', toBase: 1 },
      { id: 'g', name: 'Gram (g)', toBase: 0.001 },
      { id: 'mg', name: 'Milligram (mg)', toBase: 1e-6 },
      { id: 'lb', name: 'Pound (lb)', toBase: 0.45359237 },
      { id: 'oz', name: 'Ounce (oz)', toBase: 0.028349523125 },
    ],
  },
  temperature: {
    label: 'Temperature',
    units: [
      { id: 'C', name: 'Celsius (°C)', toBase: 1 },
      { id: 'F', name: 'Fahrenheit (°F)', toBase: 1 },
      { id: 'K', name: 'Kelvin (K)', toBase: 1 },
    ],
  },
  energy: {
    label: 'Energy',
    units: [
      { id: 'J', name: 'Joule (J)', toBase: 1 },
      { id: 'kJ', name: 'Kilojoule (kJ)', toBase: 1000 },
      { id: 'cal', name: 'Calorie (cal)', toBase: 4.184 },
      { id: 'kcal', name: 'Kilocalorie (kcal)', toBase: 4184 },
      { id: 'Wh', name: 'Watt-hour (Wh)', toBase: 3600 },
      { id: 'kWh', name: 'Kilowatt-hour (kWh)', toBase: 3.6e6 },
      { id: 'eV', name: 'Electronvolt (eV)', toBase: 1.602176634e-19 },
    ],
  },
  pressure: {
    label: 'Pressure',
    units: [
      { id: 'Pa', name: 'Pascal (Pa)', toBase: 1 },
      { id: 'kPa', name: 'Kilopascal (kPa)', toBase: 1000 },
      { id: 'bar', name: 'Bar', toBase: 1e5 },
      { id: 'atm', name: 'Atmosphere (atm)', toBase: 101325 },
      { id: 'psi', name: 'PSI', toBase: 6894.757 },
    ],
  },
  speed: {
    label: 'Velocity',
    units: [
      { id: 'm/s', name: 'Meters/sec (m/s)', toBase: 1 },
      { id: 'km/h', name: 'Km/hour (km/h)', toBase: 1 / 3.6 },
      { id: 'mph', name: 'Miles/hour (mph)', toBase: 0.44704 },
      { id: 'kt', name: 'Knot (kt)', toBase: 0.514444 },
    ],
  },
  data: {
    label: 'Digital Data',
    units: [
      { id: 'B', name: 'Byte (B)', toBase: 1 },
      { id: 'KB', name: 'Kilobyte (KB)', toBase: 1024 },
      { id: 'MB', name: 'Megabyte (MB)', toBase: 1024 ** 2 },
      { id: 'GB', name: 'Gigabyte (GB)', toBase: 1024 ** 3 },
      { id: 'TB', name: 'Terabyte (TB)', toBase: 1024 ** 4 },
    ],
  },
  angle: {
    label: 'Angle',
    units: [
      { id: 'deg', name: 'Degrees (°)', toBase: Math.PI / 180 },
      { id: 'rad', name: 'Radians (rad)', toBase: 1 },
      { id: 'grad', name: 'Gradians (grad)', toBase: Math.PI / 200 },
    ],
  },
};

export function convertUnit(
  value: number,
  category: UnitCategory,
  fromId: string,
  toId: string
): number | null {
  if (!Number.isFinite(value)) return null;
  if (fromId === toId) return value;

  if (category === 'temperature') {
    let celsius = value;
    if (fromId === 'F') celsius = ((value - 32) * 5) / 9;
    else if (fromId === 'K') celsius = value - 273.15;

    if (toId === 'C') return celsius;
    if (toId === 'F') return (celsius * 9) / 5 + 32;
    if (toId === 'K') return celsius + 273.15;
    return null;
  }

  const list = UNIT_DEFINITIONS[category].units;
  const fromUnit = list.find((u) => u.id === fromId);
  const toUnit = list.find((u) => u.id === toId);
  if (!fromUnit || !toUnit) return null;
  const baseVal = value * fromUnit.toBase;
  return baseVal / toUnit.toBase;
}

export function convertNumberBase(
  input: string,
  fromBase: 10 | 16 | 8 | 2
): { ok: boolean; dec: string; hex: string; oct: string; bin: string } {
  const clean = input.trim().replace(/^0[xob]/i, '');
  if (!clean) {
    return { ok: true, dec: '0', hex: '0', oct: '0', bin: '0' };
  }
  const validators: Record<10 | 16 | 8 | 2, RegExp> = {
    10: /^-?[0-9]+$/,
    16: /^-?[0-9a-fA-F]+$/,
    8: /^-?[0-7]+$/,
    2: /^-?[01]+$/,
  };
  if (!validators[fromBase].test(clean)) {
    return { ok: false, dec: 'Invalid', hex: 'Invalid', oct: 'Invalid', bin: 'Invalid' };
  }
  const num = parseInt(clean, fromBase);
  if (!Number.isSafeInteger(num)) {
    return { ok: false, dec: 'Overflow', hex: 'Overflow', oct: 'Overflow', bin: 'Overflow' };
  }
  return {
    ok: true,
    dec: num.toString(10),
    hex: num.toString(16).toUpperCase(),
    oct: num.toString(8),
    bin: num.toString(2),
  };
}
