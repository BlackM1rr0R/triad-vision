/*
 * "Do this now" of the partner and employer cabinets (pure): turns figures the cabinet already receives into an
 * ordered list of things to do. A caller passes a figure only when the login may see AND act on it; `undefined`
 * means "not known / not allowed" and never produces a task.
 */
export type CompanyTaskKind = 'candidates' | 'sign' | 'forms' | 'quotes' | 'drafts' | 'first';
export type PartnerTaskKind = 'candidates' | 'upload' | 'submit' | 'first';
export type AgentTaskKind = 'iban' | 'first';
export interface PanelTask {
  /** Copy key: panels.<key>.{title,text,action}. */
  key: `company.${CompanyTaskKind}` | `partner.${PartnerTaskKind}` | `agent.${AgentTaskKind}`;
  count: number;
  to: string;
}

const task = (key: PanelTask['key'], count: number | undefined, to: string): PanelTask[] => (count ? [{ key, count, to }] : []);

export const companyTasks = (f: { candidates?: number; sign?: number; forms?: number; quotes?: number; drafts?: number; vacancies?: number }): PanelTask[] => [
  ...task('company.candidates', f.candidates, '/company/candidates'),
  ...task('company.sign', f.sign, '/company/contracts'),
  ...task('company.forms', f.forms, '/company/forms'),
  ...task('company.quotes', f.quotes, '/company/quotes'),
  ...task('company.drafts', f.drafts, '/company/vacancies'),
  ...(f.vacancies === 0 ? task('company.first', 1, '/company/vacancies/new') : []),
];

type CaseRow = { id: string; nextAction?: string | null };
const caseTask = (key: PanelTask['key'], rows: CaseRow[]) => task(key, rows.length, rows.length === 1 ? `/partner/clients/${rows[0].id}` : '/partner/clients');

export const partnerTasks = (f: { candidates?: number; cases?: CaseRow[]; canUpload?: boolean; canSubmit?: boolean; clients?: number; canAdd?: boolean }): PanelTask[] => [
  ...task('partner.candidates', f.candidates, '/partner/candidates'),
  ...(f.canUpload ? caseTask('partner.upload', (f.cases ?? []).filter((c) => c.nextAction === 'UPLOAD_DOCUMENTS')) : []),
  ...(f.canSubmit ? caseTask('partner.submit', (f.cases ?? []).filter((c) => c.nextAction === 'SUBMIT_DOCUMENTS')) : []),
  ...(f.canAdd && f.clients === 0 ? task('partner.first', 1, '/partner/people') : []),
];

/** Agent cabinet: only from the agent's own profile and dashboard figures (nothing about clients beyond the counts already shown). */
export const agentTasks = (f: { active: boolean; hasIban: boolean; earnings: number; referrals: number }): PanelTask[] => [
  ...(f.active && !f.hasIban && f.earnings > 0 ? task('agent.iban', 1, '/agent/profile') : []),
  ...(f.active && f.referrals === 0 ? task('agent.first', 1, '/agent/leads') : []),
];

/** Visible sections: the `max` most important ones (paths in `order`) in menu order, the rest behind "More" (never just one). */
export const splitTabs = <T extends { to: string }>(tabs: T[], order: readonly string[], max: number): { main: T[]; rest: T[] } => {
  if (tabs.length <= max + 1) return { main: tabs, rest: [] };
  const rank = (t: T) => (order.includes(t.to) ? order.indexOf(t.to) : order.length + tabs.indexOf(t));
  const picked = new Set([...tabs].sort((a, b) => rank(a) - rank(b)).slice(0, max));
  return { main: tabs.filter((t) => picked.has(t)), rest: tabs.filter((t) => !picked.has(t)) };
};
