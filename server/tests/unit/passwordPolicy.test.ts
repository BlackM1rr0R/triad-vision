import { describe, expect, it } from 'vitest';
import { isCommonPassword, isGuessablePassword } from '../../src/lib/passwordPolicy.js';

describe('password policy (lib/passwordPolicy)', () => {
  it.each(['Password123', 'password1', 'QWERTY123', 'P@ssw0rd', 'Passw0rd1', 'Password123!', 'Baku2026', 'TriadVision1', '1q2w3e4r', 'Sifre123'])(
    'refuses the breached / guessable password %s',
    (p) => {
      expect(isCommonPassword(p)).toBe(true);
      expect(isGuessablePassword(p)).toBe(true);
    },
  );

  it.each(['aaaaaaa1', '11111111a', '1a1a1a1a'])('refuses the trivial pattern %s', (p) => {
    expect(isGuessablePassword(p)).toBe(true);
  });

  // The passwords the e2e suites register / reset with must stay valid.
  it.each(['Caspian-Wave-48', 'NewPassword123!', 'Fresh12345', 'BrandNew789', 'StaffPass123', 'ResetPass999', 'Sicher123', 'geheim123', 'MyNewPass123', 'Chosen-Pass-2026', 'Old-password-1'])(
    'accepts the reasonable password %s',
    (p) => {
      expect(isGuessablePassword(p)).toBe(false);
    },
  );
});
