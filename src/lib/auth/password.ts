// Password rules, shared by the browser (live checklist) and the server
// (enforcement). Pure functions only: no Node or browser APIs.

export const MIN_LENGTH = 10;
export const MAX_LENGTH = 128;

// The most common passwords and patterns; anything containing one of these is refused.
const COMMON = [
  "password", "passw0rd", "123456", "12345678", "123456789", "1234567890", "qwerty", "qwertyuiop", "azerty",
  "abc123", "111111", "000000", "iloveyou", "letmein", "welcome", "admin", "monkey", "dragon", "football",
  "baseball", "sunshine", "princess", "master", "shadow", "trustno1", "superman", "starwars", "whatever",
  "freedom", "login", "secret", "changeme", "default", "motdepasse", "jobhunter", "hunter2",
];

export interface PasswordRule {
  id: string;
  label: string;
  ok: boolean;
}

/** Each rule and whether the password meets it. `email` lets us refuse passwords containing your name. */
export function checkPassword(password: string, email = ""): PasswordRule[] {
  const lower = password.toLowerCase();
  const emailName = email.split("@")[0]?.toLowerCase() ?? "";
  return [
    { id: "length", label: `At least ${MIN_LENGTH} characters`, ok: password.length >= MIN_LENGTH && password.length <= MAX_LENGTH },
    { id: "upper", label: "An uppercase letter (A–Z)", ok: /\p{Lu}/u.test(password) },
    { id: "lower", label: "A lowercase letter (a–z)", ok: /\p{Ll}/u.test(password) },
    { id: "digit", label: "A number (0–9)", ok: /\d/.test(password) },
    { id: "symbol", label: "A symbol (! ? # @ …)", ok: /[^\p{L}\p{N}\s]/u.test(password) },
    {
      id: "common",
      label: "Not a common password or your email name",
      ok: password.length > 0 && !COMMON.some((c) => lower.includes(c)) && !(emailName.length >= 3 && lower.includes(emailName)),
    },
    { id: "repeat", label: "No character repeated 4+ times in a row", ok: password.length > 0 && !/(.)\1{3,}/u.test(password) },
  ];
}

export function passwordProblems(password: string, email = ""): string[] {
  return checkPassword(password, email)
    .filter((r) => !r.ok)
    .map((r) => r.label);
}

/** 0–4 strength estimate for the meter: length and variety beyond the minimum. */
export function passwordStrength(password: string, email = ""): 0 | 1 | 2 | 3 | 4 {
  if (!password) return 0;
  const rules = checkPassword(password, email);
  const passed = rules.filter((r) => r.ok).length;
  if (passed < rules.length) return passed >= rules.length - 2 ? 1 : 0;
  const classes = [/\p{Lu}/u, /\p{Ll}/u, /\d/, /[^\p{L}\p{N}\s]/u].filter((re) => re.test(password)).length;
  const unique = new Set(password).size;
  if (password.length >= 16 && unique >= 10 && classes === 4) return 4;
  if (password.length >= 13 && unique >= 8) return 3;
  return 2;
}

export const STRENGTH_LABELS = ["Too weak", "Weak", "Good", "Strong", "Very strong"] as const;
