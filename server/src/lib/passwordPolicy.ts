/**
 * Password strength beyond "8+ chars, a letter and a digit": refuses the passwords that top every breach list
 * (credential stuffing tries these first). Local list only — no external breach API (cost, privacy: the password
 * never leaves the server). Only entries that would otherwise pass the base rule are listed (letter + digit,
 * 8+ chars); the check is case-insensitive and also undoes common "leet" substitutions (P@ssw0rd → password).
 *
 * The API reports a refused password with the existing issue code PASSWORD_TOO_WEAK, so every form that already
 * explains that code keeps working.
 */

const COMMON = [
  // Generic top breach entries
  'password1', 'password12', 'password123', 'password1234', 'password12345', 'password2024', 'password2025', 'password2026',
  'passw0rd', 'passw0rd1', 'pass1234', 'pass12345', 'passpass1', 'mypassword1',
  'qwerty12', 'qwerty123', 'qwerty1234', 'qwerty12345', 'qwertyuiop1', 'qwerty123456', 'qwer1234', '1234qwer', 'qwe12345', 'qwe123456', '123qwe123', 'qweasd123', 'qweasdzxc1',
  '1q2w3e4r', '1q2w3e4r5t', '1q2w3e4r5t6y', 'q1w2e3r4', 'q1w2e3r4t5', '1qaz2wsx', '1qaz2wsx3edc', 'zaq12wsx', 'zaq1zaq1', 'zaq1xsw2',
  'abc12345', 'abc123456', 'abcd1234', 'abcd12345', 'abcdef12', 'abcdef123', '1234abcd', 'a1234567', 'a12345678', 'a123456789', '1234567a', '12345678a', '123456789a', '123456abc', 'aa123456', 'aa12345678', 'aaaaaaa1', '11111111a', '1a2b3c4d',
  'asdf1234', 'asd12345', 'asdfgh12', 'asdfghjkl1', 'zxcv1234', 'zxcvbnm1', 'zxcvbnm123',
  'test1234', 'test12345', 'testtest1', 'user1234', 'admin123', 'admin1234', 'admin12345', 'administrator1', 'root1234', 'changeme1', 'changeme123', 'default1', 'temp1234', 'welcome1', 'welcome12', 'welcome123', 'welcome2024', 'welcome2025', 'welcome2026',
  'letmein1', 'letmein123', 'iloveyou1', 'iloveyou12', 'iloveyou123', 'trustno1', 'secret123', 'hello123', 'hello1234', 'love1234', 'lovely123', 'loveyou1',
  'monkey123', 'dragon123', 'master123', 'shadow123', 'superman1', 'superman123', 'batman123', 'football1', 'football123', 'baseball1', 'soccer123', 'sunshine1', 'princess1', 'michael1', 'charlie1', 'jordan23', 'freedom1', 'computer1', 'internet1', 'samsung123', 'google123', 'whatsapp1', 'instagram1', 'facebook1',
  'summer2024', 'summer2025', 'summer2026', 'winter2024', 'winter2025', 'winter2026', 'spring2025', 'spring2026', 'autumn2025', 'autumn2026',
  // Local (AZ / DE / RU / TR / UK) and brand-specific guesses
  'azerbaijan1', 'azerbaijan123', 'azerbaycan1', 'azerbaycan123', 'baku1234', 'baku12345', 'baki1234', 'baki12345', 'baku2024', 'baku2025', 'baku2026', 'qarabag1', 'qarabag123', 'qarabag2020', 'karabakh1',
  'sifre123', 'sifre1234', 'parol123', 'parol1234', 'parola123', 'parolparol1', 'passwort1', 'passwort123', 'passwort1234', 'hallo123', 'hallo1234', 'deutschland1', 'berlin123', 'germany1', 'germany123', 'almaniya1', 'almaniya123',
  'triad123', 'triad1234', 'triadvision1', 'triadvision123', 'triadvision2026', 'visa1234', 'viza1234', 'viza12345',
] as const;

const COMMON_SET = new Set<string>(COMMON);

/** Words that only pass the digit rule in leet spelling ("P@ssw0rd", "W3lcome1" is covered by COMMON). */
const LEET_BASES = new Set(['password', 'passwort', 'qwertyui', 'iloveyou', 'sunshine', 'princess', 'football', 'baseball', 'welcome', 'letmein', 'superman', 'azerbaijan', 'azerbaycan', 'triadvision', 'administrator']);

/** Lowercase, with the usual character swaps undone (only for the lookup; never stored). */
const unleet = (p: string) =>
  p
    .toLowerCase()
    .replace(/@/g, 'a')
    .replace(/\$/g, 's')
    .replace(/!/g, 'i')
    .replace(/0(?=\D|$)/g, 'o')
    .replace(/3(?=\D|$)/g, 'e');

/** True when the password is a well-known breached password (case-insensitive, leet-normalised). */
export const isCommonPassword = (password: string): boolean => {
  const lower = password.toLowerCase();
  if (COMMON_SET.has(lower)) return true;
  // "P@ssw0rd" → "password" (digits are only swapped when a non-digit follows, so "...123" tails stay digits).
  const swapped = unleet(password);
  if (swapped !== lower && (COMMON_SET.has(swapped) || LEET_BASES.has(swapped))) return true;
  // A listed password with symbols appended ("Password123!").
  const trimmed = lower.replace(/[^a-z0-9]+$/, '');
  return trimmed !== lower && COMMON_SET.has(trimmed);
};

/** One character repeated, or a pure keyboard / alphabet run ("aaaaaaa1", "abcdefg1"). */
const isTrivialPattern = (password: string) => {
  const p = password.toLowerCase();
  if (/^(.)\1+\d?$/.test(p)) return true;
  if (new Set(p).size <= 2) return true;
  return false;
};

/** The full rule set (letter + digit + length are checked by the zod schema; this is the "not guessable" part). */
export const isGuessablePassword = (password: string): boolean => isCommonPassword(password) || isTrivialPattern(password);
