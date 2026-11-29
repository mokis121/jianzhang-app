/**
 * Safely evaluates simple arithmetic expressions (`+`, `-`, `*`, `/`)
 * typed on the mobile calculator keypad or desktop keyboard.
 * Returns null if the expression cannot produce a valid positive/zero number.
 */
export function evaluateExpression(rawExpr: string): number | null {
  const cleaned = rawExpr.replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/');
  if (!cleaned) return null;

  // Strip trailing operator for live evaluation preview (e.g., "12.5+" -> "12.5")
  const normalized = cleaned.replace(/[+\-*/.]+$/, '');
  if (!normalized) return null;

  // Tokenize numbers and operators
  const tokens: Array<number | '+' | '-' | '*' | '/'> = [];
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i];
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let numStr = '';
      let dotCount = 0;
      while (
        i < normalized.length &&
        ((normalized[i] >= '0' && normalized[i] <= '9') || normalized[i] === '.')
      ) {
        if (normalized[i] === '.') dotCount += 1;
        if (dotCount > 1) return null;
        numStr += normalized[i];
        i += 1;
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) return null;
      tokens.push(val);
    } else if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      // Handle leading unary minus
      if (tokens.length === 0 && ch === '-') {
        tokens.push(0);
      }
      const prev = tokens[tokens.length - 1];
      if (typeof prev !== 'number') return null;
      tokens.push(ch);
      i += 1;
    } else {
      return null;
    }
  }

  if (tokens.length === 0) return null;

  // First pass: * and /
  const pass1: Array<number | '+' | '-'> = [];
  let idx = 0;
  while (idx < tokens.length) {
    const token = tokens[idx];
    if (token === '*' || token === '/') {
      const left = pass1.pop();
      const right = tokens[idx + 1];
      if (typeof left !== 'number' || typeof right !== 'number') return null;
      if (token === '/' && right === 0) return null;
      pass1.push(token === '*' ? left * right : left / right);
      idx += 2;
    } else {
      pass1.push(token);
      idx += 1;
    }
  }

  // Second pass: + and -
  let result = pass1[0];
  if (typeof result !== 'number') return null;

  for (let j = 1; j < pass1.length; j += 2) {
    const op = pass1[j];
    const right = pass1[j + 1];
    if (typeof right !== 'number') return null;
    if (op === '+') result += right;
    else if (op === '-') result -= right;
  }

  if (!Number.isFinite(result)) return null;
  return Math.round(result * 100) / 100;
}

export function expressionToCents(rawExpr: string): number | null {
  const val = evaluateExpression(rawExpr);
  if (val === null || val <= 0) return null;
  return Math.round(val * 100);
}

export function hasPendingOperator(rawExpr: string): boolean {
  return /[+\-*/]/.test(rawExpr.replace(/^-/, ''));
}
