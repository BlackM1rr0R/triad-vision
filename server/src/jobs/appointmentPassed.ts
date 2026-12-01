import { registerJob } from '../lib/scheduler.js';
import { runAppointmentPassed } from '../lib/caseAppointment/passed.js';

/** Embassy appointment time passed: ask the assigned staff (or the case editors) to confirm the hand-in (lib/caseAppointment/passed). */
registerJob({ name: 'appointment-passed', everyMs: 15 * 60 * 1000, firstRunAfterMs: 3 * 60 * 1000, run: async () => void (await runAppointmentPassed()) });
