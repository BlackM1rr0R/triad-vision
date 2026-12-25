import { registerJob } from '../lib/scheduler.js';
import { runCaseNeedsStaff } from '../lib/caseNext/needsStaff.js';

/**
 * "A case needs you" (lib/caseNext/needsStaff): every 5 minutes cases that entered a state the team has to act on
 * (documents to review, a contract to sign, visa granted → plan arrival / Cod 95 …) notify the assigned staff member
 * (admins when unassigned) once per case, step and status.
 */
registerJob({
  name: 'case-needs-staff',
  everyMs: 5 * 60 * 1000,
  firstRunAfterMs: 4 * 60 * 1000,
  run: async () => {
    await runCaseNeedsStaff();
  },
});
