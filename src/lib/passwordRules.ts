export interface PasswordRule {
  id: 'minLength' | 'uppercase' | 'lowercase' | 'number' | 'symbol';
  label: string;
  check: (password: string) => boolean;
}

export const PASSWORD_RULES: PasswordRule[] = [
  {
    id: 'minLength',
    label: 'At least 8 characters',
    check: (password) => password.length >= 8,
  },
  {
    id: 'uppercase',
    label: 'An uppercase letter',
    check: (password) => /[A-Z]/.test(password),
  },
  {
    id: 'lowercase',
    label: 'A lowercase letter',
    check: (password) => /[a-z]/.test(password),
  },
  {
    id: 'number',
    label: 'A number',
    check: (password) => /[0-9]/.test(password),
  },
  {
    id: 'symbol',
    label: 'A symbol',
    check: (password) => /[^A-Za-z0-9]/.test(password),
  },
];

export function checkPasswordRules(password: string): { met: PasswordRule[]; unmet: PasswordRule[] } {
  const met: PasswordRule[] = [];
  const unmet: PasswordRule[] = [];
  for (const rule of PASSWORD_RULES) {
    if (rule.check(password)) met.push(rule);
    else unmet.push(rule);
  }
  return { met, unmet };
}

export function allRulesMet(password: string): boolean {
  return PASSWORD_RULES.every((rule) => rule.check(password));
}

/* eslint-disable @typescript-eslint/no-explicit-any */
// Cryptographically secure random source (NOT Math.random).
export function generateSecurePassword(length = 12): string {
  const array = new Uint32Array(length);
  crypto.getRandomValues(array);

  const LOWER = 'abcdefghijklmnopqrstuvwxyz';
  const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const DIGITS = '0123456789';
  const SYMBOLS = '!@#$%^&*()_+-=[]{}|;:,.<>?/';

  const pw: string[] = [
    LOWER[array[0] % LOWER.length],
    UPPER[array[1] % UPPER.length],
    DIGITS[array[2] % DIGITS.length],
    SYMBOLS[array[3] % SYMBOLS.length],
  ];
  const ALL = LOWER + UPPER + DIGITS + SYMBOLS;
  for (let i = pw.length; i < length; i++) {
    pw.push(ALL[array[i] % ALL.length]);
  }
  // Shuffle so the required classes are not always in fixed positions.
  for (let i = pw.length - 1; i > 0; i--) {
    const j = array[i + length] % (i + 1);
    [pw[i], pw[j]] = [pw[j], pw[i]];
  }
  return pw.join('');
}
// eslint-enable @typescript-eslint/no-explicit-any

// supabase/config.toml does not contain password rules (it only has verify_jwt
// settings), so we fall back to hardcoded defaults. Keep this note here so a
// future migration to config.toml-driven rules is obvious.
