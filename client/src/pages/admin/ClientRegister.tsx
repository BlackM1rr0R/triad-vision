import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import clsx from 'clsx';
import { ArrowDown, ArrowUp, Columns3, CornerDownRight, ExternalLink, FileDown, Loader2, Plus, RefreshCw, Save, Search, Sheet as SheetIcon, Trash2, X } from 'lucide-react';
import { api, errorCode } from '@/lib/api';
import { usePageTitle } from '@/lib/usePageTitle';
import { Spinner } from '@/components/ui/Spinner';
import { Modal } from '@/components/ui/Modal';
import { Drawer } from '@/components/ui/Drawer';
import { SensitiveValue } from '@/components/privacyTools/SensitiveValue';
import { registerCopy } from '@/i18n';
import { pagesSheet } from '@/i18n/pagesSheet';
import { confirmDialog } from '@/components/ui/ConfirmHost';

registerCopy(pagesSheet);

type ColType = 'TEXT' | 'NUMBER' | 'DATE' | 'SELECT' | 'CHECKBOX';
type Value = string | number | boolean | null;
type PayState = 'none' | 'paid' | 'partly' | 'open';

interface CustomColumn {
  id: string;
  label: string;
  type: ColType;
  options: string[];
  width: number;
  sortOrder: number;
}

interface Payment {
  currency: string;
  totalCents: number;
  paidCents: number;
  outstandingCents: number;
  state: PayState;
  overdue: boolean;
  mixed: boolean;
}

interface Row {
  id: string;
  number: string;
  kind: 'main' | 'member';
  parentNumber: string | null;
  firstName: string;
  lastName: string;
  visaType: string;
  category: string | null;
  status: string;
  companyName: string | null;
  partnerName: string | null;
  referrerName: string | null;
  updatedAt: string;
  _note: string;
  data: Record<string, string | number | boolean>;
  payment?: Payment;
}

interface RegisterResponse {
  rows: Row[];
  truncated: boolean;
  columns: CustomColumn[];
  options: { visaTypes: string[] };
  canManageColumns: boolean;
}

interface Person {
  caseId: string;
  number: string;
  kind: 'main' | 'member';
  clientId: string | null;
  firstName: string;
  lastName: string;
  birthDate: string | null;
  passportNumber: string | null;
  email: string | null;
  phone: string | null;
}

const PAGE = 100;
const PAY_STATES: PayState[] = ['paid', 'partly', 'open', 'none'];

const dmy = (iso: string | null | undefined) => {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return d && m && y ? `${d}.${m}.${y}` : iso;
};
const money = (cents: number, currency: string) => `${(cents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
const fullName = (r: Row) => `${r.firstName} ${r.lastName}`.trim();

/**
 * Client register (/admin/register): every application as one readable table row. Personal data (birth date,
 * passport, e-mail, phone) is not in the table: the TV number opens a side panel that loads it masked per the
 * viewer's policy. Billing figures come from the server (lib/register/payments.ts).
 */
export default function AdminClientRegister() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  usePageTitle(t('register.title'));
  const query = useQuery({
    queryKey: ['admin', 'register'],
    queryFn: async () => (await api.get<RegisterResponse>('/admin/register')).data,
    refetchOnWindowFocus: false,
  });
  const data = query.data;
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => setQ(search.trim().toLocaleLowerCase()), search ? 150 : 0);
    return () => window.clearTimeout(timer);
  }, [search]);
  const [status, setStatus] = useState('');
  const [visa, setVisa] = useState('');
  const [pay, setPay] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [openId, setOpenId] = useState<string | null>(null);
  const [manageOpen, setManageOpen] = useState(false);

  useEffect(() => setLimit(PAGE), [q, status, visa, pay]);

  const statuses = useMemo(() => [...new Set((data?.rows ?? []).map((r) => r.status))], [data]);
  const filtered = useMemo(() => {
    if (!data) return [];
    return data.rows.filter((r) => {
      if (status && r.status !== status) return false;
      if (visa && r.visaType !== visa) return false;
      if (pay && (r.payment?.state ?? 'none') !== pay) return false;
      if (!q) return true;
      return [r.number, fullName(r), r.partnerName, r.referrerName, r.companyName].some((v) => v && v.toLocaleLowerCase().includes(q));
    });
  }, [data, q, status, visa, pay]);
  const shown = filtered.slice(0, limit);
  const filterActive = !!(q || status || visa || pay);

  const exportXlsx = () => {
    const a = document.createElement('a');
    a.href = '/api/admin/register/export.xlsx';
    a.download = '';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const th = 'sticky top-0 z-10 border-b border-line bg-surface px-4 py-3 text-left text-xs font-bold tracking-wide whitespace-nowrap text-muted uppercase';

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 type-page-title">
            <SheetIcon className="text-success-fg" size={24} /> {t('register.title')}
          </h1>
          <p className="text-sm text-muted">{t('register.subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => void query.refetch()} className="btn-secondary btn-sm" title={t('register.refresh')}>
            <RefreshCw size={15} className={query.isFetching ? 'animate-spin' : undefined} /> {t('register.refresh')}
          </button>
          <button type="button" onClick={exportXlsx} className="btn-secondary btn-sm">
            <FileDown size={15} /> {t('register.export')}
          </button>
          {data?.canManageColumns && (
            <button type="button" onClick={() => setManageOpen(true)} className="btn-secondary btn-sm">
              <Columns3 size={15} /> {t('register.manageColumns')}
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-sm">
          <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
          <input className="input py-2.5 pl-10" placeholder={t('register.search')} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t('register.search')} />
          {search && (
            <button type="button" onClick={() => setSearch('')} className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink" aria-label={t('register.grid.reset')}>
              <X size={14} />
            </button>
          )}
        </div>
        <select className="input w-auto py-2.5" value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('register.grid.status')}>
          <option value="">{t('register.grid.allStatuses')}</option>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {t(`register.statuses.${s}`, { defaultValue: s })}
            </option>
          ))}
        </select>
        <select className="input w-auto py-2.5" value={visa} onChange={(e) => setVisa(e.target.value)} aria-label={t('register.grid.visa')}>
          <option value="">{t('register.grid.allVisa')}</option>
          {(data?.options.visaTypes ?? []).map((v) => (
            <option key={v} value={v}>
              {t(`register.visaTypes.${v}`, { defaultValue: v })}
            </option>
          ))}
        </select>
        <select className="input w-auto py-2.5" value={pay} onChange={(e) => setPay(e.target.value)} aria-label={t('register.grid.payment')}>
          <option value="">{t('register.grid.allPay')}</option>
          {PAY_STATES.map((p) => (
            <option key={p} value={p}>
              {t(`register.grid.pay_${p}`)}
            </option>
          ))}
        </select>
        {filterActive && (
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={() => {
              setSearch('');
              setStatus('');
              setVisa('');
              setPay('');
            }}
          >
            {t('register.grid.reset')}
          </button>
        )}
        <span className="ml-auto text-sm text-muted">
          {t('register.grid.shown', { shown: filtered.length, total: data?.rows.length ?? 0 })}
          {data?.truncated ? ` · ${t('register.truncated')}` : ''}
        </span>
      </div>

      <div className="card overflow-hidden p-0">
        {query.isLoading || !data ? (
          <div className="grid h-64 place-items-center">{query.isError ? <p className="text-sm text-danger-fg">{t('register.errors.generic')}</p> : <Spinner />}</div>
        ) : !filtered.length ? (
          <p className="p-10 text-center text-muted">{t('register.grid.empty')}</p>
        ) : (
          <div className="max-h-[calc(100dvh-17rem)] min-h-[320px] overflow-auto">
            <table className="w-full min-w-[1000px] border-separate border-spacing-0 text-[15px]">
              <thead>
                <tr>
                  <th className={th}>{t('register.grid.number')}</th>
                  <th className={th}>{t('register.grid.name')}</th>
                  <th className={th}>{t('register.grid.partner')}</th>
                  <th className={th}>{t('register.grid.visa')}</th>
                  <th className={th}>{t('register.grid.status')}</th>
                  <th className={clsx(th, 'text-right')}>{t('register.grid.payment')}</th>
                  <th className={th}>{t('register.grid.updated')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const p = r.payment;
                  const td = 'border-b border-line/60 px-4 py-3.5 align-top';
                  return (
                    <tr key={r.id} className="hover:bg-sunken/60">
                      <td className={clsx(td, 'whitespace-nowrap')}>
                        <button type="button" onClick={() => setOpenId(r.id)} className="flex items-center gap-1.5 font-semibold text-link hover:underline" title={t('register.grid.pTitle')}>
                          {r.kind === 'member' && <CornerDownRight size={13} className="shrink-0 text-muted" aria-label={t('register.member')} />}
                          {r.number}
                        </button>
                      </td>
                      <td className={clsx(td, 'font-medium')}>{fullName(r) || '—'}</td>
                      <td className={td}>
                        <div>{r.partnerName ?? r.companyName ?? '—'}</div>
                        {r.partnerName && r.companyName && <div className="text-xs text-muted">{r.companyName}</div>}
                        {r.referrerName && (
                          <div className="text-xs text-muted">
                            {t('register.grid.ref')}: {r.referrerName}
                          </div>
                        )}
                      </td>
                      <td className={td}>
                        <div>{t(`register.visaTypes.${r.visaType}`, { defaultValue: r.visaType })}</div>
                        {r.category && <div className="text-xs text-muted">{r.category}</div>}
                      </td>
                      <td className={clsx(td, 'whitespace-nowrap')}>
                        <span className="inline-block rounded-full bg-sunken px-2.5 py-1 text-xs font-semibold">{t(`register.statuses.${r.status}`, { defaultValue: r.status })}</span>
                      </td>
                      <td className={clsx(td, 'text-right whitespace-nowrap tabular-nums')}>
                        {!p || p.state === 'none' ? (
                          <span className="text-muted">{t('register.grid.pay_none')}</span>
                        ) : (
                          <div className="space-y-0.5" title={p.mixed ? t('register.grid.mixed') : undefined}>
                            <div className="text-xs text-muted">
                              {t('register.grid.total')}: <b className="text-ink">{money(p.totalCents, p.currency)}</b>
                            </div>
                            <div className={clsx('text-xs', p.paidCents > 0 ? 'text-success-fg' : 'text-muted')}>
                              {t('register.grid.paid')}: <b>{money(p.paidCents, p.currency)}</b>
                            </div>
                            <div className={clsx('font-semibold', p.outstandingCents === 0 ? 'text-success-fg' : p.overdue || p.state === 'open' ? 'text-danger-fg' : 'text-warning-fg')}>
                              {t('register.grid.outstanding')}: {money(p.outstandingCents, p.currency)}
                              {p.overdue && <span className="ml-1.5 text-xs">· {t('register.grid.overdue')}</span>}
                              {p.mixed && ' *'}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className={clsx(td, 'whitespace-nowrap text-muted')}>{dmy(r.updatedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filtered.length > shown.length && (
              <div className="border-t border-line p-3 text-center">
                <button type="button" className="btn-secondary btn-sm" onClick={() => setLimit((l) => l + PAGE * 2)}>
                  {t('register.grid.more', { count: filtered.length - shown.length })}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <PersonalPanel row={data?.rows.find((r) => r.id === openId) ?? null} columns={data?.columns ?? []} onClose={() => setOpenId(null)} onSaved={() => void qc.invalidateQueries({ queryKey: ['admin', 'register'] })} />

      {manageOpen && data && <ManageColumns columns={data.columns} onClose={() => setManageOpen(false)} onChanged={() => void qc.invalidateQueries({ queryKey: ['admin', 'register'] })} />}
    </div>
  );
}

/** Side panel of one row: personal data (loaded masked per policy) + internal note and extra columns. */
function PersonalPanel({ row, columns, onClose, onSaved }: { row: Row | null; columns: CustomColumn[]; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation();
  const person = useQuery({
    queryKey: ['admin', 'register', 'personal', row?.id],
    enabled: !!row,
    queryFn: async () => (await api.get<{ person: Person }>(`/admin/register/${row!.id}/personal`)).data.person,
    staleTime: 0,
    gcTime: 0,
  });
  const p = person.data;
  const [draft, setDraft] = useState<Record<string, Value>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!row) return;
    const d: Record<string, Value> = { _note: row._note };
    for (const c of columns) d[c.id] = row.data[c.id] ?? (c.type === 'CHECKBOX' ? false : '');
    setDraft(d);
  }, [row, columns]);

  const initial = (field: string, type?: ColType): Value => (field === '_note' ? (row?._note ?? '') : (row?.data[field] ?? (type === 'CHECKBOX' ? false : '')));
  const changes = row
    ? [{ field: '_note' as string, type: undefined as ColType | undefined }, ...columns.map((c) => ({ field: c.id, type: c.type as ColType | undefined }))].filter((f) => (draft[f.field] ?? '') !== initial(f.field, f.type))
    : [];

  const save = async () => {
    if (!row || !changes.length) return;
    setSaving(true);
    try {
      const body = changes.map((c) => {
        const v = draft[c.field];
        return { caseId: row.id, field: c.field, value: c.type === 'NUMBER' ? (v === '' || v === null ? null : Number(v)) : c.type === 'DATE' && v === '' ? null : v };
      });
      const res = await api.patch<{ saved: number; failed: number; results: { ok: boolean; error?: string }[] }>('/admin/register', { changes: body });
      const bad = res.data.results.find((r) => !r.ok);
      if (bad) toast.error(t(`register.errors.${bad.error}`, { defaultValue: t('register.errors.generic') }));
      else toast.success(t('register.saved', { count: res.data.saved }));
      onSaved();
    } catch (err) {
      toast.error(t(`register.errors.${errorCode(err)}`, { defaultValue: t('register.errors.generic') }));
    } finally {
      setSaving(false);
    }
  };

  const item = (label: string, value: React.ReactNode) => (
    <div>
      <dt className="text-xs font-bold tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-0.5 text-[15px] break-words">{value || '—'}</dd>
    </div>
  );

  return (
    <Drawer
      open={!!row}
      onClose={onClose}
      width="md"
      title={
        <span className="flex items-center gap-2">
          {row?.number} {row?.kind === 'member' && <span className="text-sm font-normal text-muted">· {t('register.grid.pMember')}</span>}
        </span>
      }
      description={t('register.grid.pTitle')}
      closeLabel={t('register.grid.reset')}
    >
      {person.isLoading ? (
        <div className="grid h-32 place-items-center">
          <Spinner />
        </div>
      ) : person.isError || !p ? (
        <p className="text-sm text-danger-fg">{t('register.errors.generic')}</p>
      ) : (
        <div className="space-y-6">
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {item(t('register.grid.pFirst'), p.firstName)}
            {item(t('register.grid.pLast'), p.lastName)}
            {item(t('register.grid.pBirth'), p.birthDate && !p.birthDate.includes('•') ? dmy(p.birthDate) : p.birthDate)}
            {item(t('register.grid.pPassport'), p.clientId ? <SensitiveValue value={p.passportNumber} entity="user" id={p.clientId} field="passportNumber" /> : p.passportNumber)}
            {item(t('register.grid.pEmail'), p.email)}
            {item(t('register.grid.pPhone'), p.phone)}
          </dl>
          <Link to={`/admin/cases/${p.caseId}`} className="btn-primary btn-sm inline-flex">
            <ExternalLink size={14} /> {t('register.grid.pOpen')}
          </Link>

          <section className="border-t border-line pt-5">
            <h3 className="mb-3 text-sm font-bold">{t('register.grid.xTitle')}</h3>
            <div className="space-y-3">
              <label className="block text-sm">
                <span className="mb-1 block font-semibold">{t('register.grid.xNote')}</span>
                <textarea className="input min-h-20" rows={3} value={String(draft._note ?? '')} onChange={(e) => setDraft({ ...draft, _note: e.target.value })} />
              </label>
              {columns.map((c) => (
                <label key={c.id} className="block text-sm">
                  <span className="mb-1 block font-semibold">{c.label}</span>
                  {c.type === 'CHECKBOX' ? (
                    <input type="checkbox" checked={!!draft[c.id]} onChange={(e) => setDraft({ ...draft, [c.id]: e.target.checked })} />
                  ) : c.type === 'SELECT' ? (
                    <select className="input" value={String(draft[c.id] ?? '')} onChange={(e) => setDraft({ ...draft, [c.id]: e.target.value })}>
                      <option value="" />
                      {c.options.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input className="input" type={c.type === 'NUMBER' ? 'number' : c.type === 'DATE' ? 'date' : 'text'} value={String(draft[c.id] ?? '')} onChange={(e) => setDraft({ ...draft, [c.id]: e.target.value })} />
                  )}
                </label>
              ))}
              <button type="button" className="btn-primary btn-sm disabled:opacity-50" disabled={!changes.length || saving} onClick={() => void save()}>
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} {t('register.grid.xSave')}
              </button>
            </div>
          </section>
        </div>
      )}
    </Drawer>
  );
}

const TYPES: ColType[] = ['TEXT', 'NUMBER', 'DATE', 'SELECT', 'CHECKBOX'];

/** ADMIN+: add, rename, retype, reorder and delete the register's extra columns. */
function ManageColumns({ columns, onClose, onChanged }: { columns: CustomColumn[]; onClose: () => void; onChanged: () => void }) {
  const { t } = useTranslation();
  const [list, setList] = useState(columns);
  const [draft, setDraft] = useState<{ label: string; type: ColType; options: string }>({ label: '', type: 'TEXT', options: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => setList(columns), [columns]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      onChanged();
    } catch (err) {
      toast.error(t(`register.errors.${errorCode(err)}`, { defaultValue: t('register.errors.generic') }));
    } finally {
      setBusy(false);
    }
  };
  const opts = (s: string) => s.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);

  const add = () =>
    run(async () => {
      const res = await api.post<{ column: CustomColumn }>('/admin/register/columns', {
        label: draft.label.trim(),
        type: draft.type,
        ...(draft.type === 'SELECT' ? { options: opts(draft.options) } : {}),
      });
      setList((l) => [...l, res.data.column]);
      setDraft({ label: '', type: 'TEXT', options: '' });
    });

  const update = (c: CustomColumn, patch: Partial<{ label: string; type: ColType; options: string[]; width: number }>) =>
    run(async () => {
      const res = await api.patch<{ column: CustomColumn }>(`/admin/register/columns/${c.id}`, patch);
      setList((l) => l.map((x) => (x.id === c.id ? res.data.column : x)));
    });

  const remove = async (c: CustomColumn) => {
    if (!(await confirmDialog({ message: t('register.manage.confirmDelete', { label: c.label }), confirmLabel: t('ui.confirmDlg.delete') }))) return;
    void run(async () => {
      await api.delete(`/admin/register/columns/${c.id}`);
      setList((l) => l.filter((x) => x.id !== c.id));
    });
  };

  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    const next = list.slice();
    [next[i], next[j]] = [next[j], next[i]];
    setList(next);
    void run(() => api.put('/admin/register/columns/order', { ids: next.map((c) => c.id) }));
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      zIndex={90}
      closeLabel={t('sheet.close')}
      title={
        <span className="flex items-center gap-2">
          <Columns3 size={18} /> {t('register.manageColumns')}
        </span>
      }
      footer={
        <div className="w-full">
          <div className="mb-2 text-xs font-bold tracking-wide text-muted uppercase">{t('register.manage.add')}</div>
          <div className="flex flex-wrap items-start gap-2">
            <input className="input w-48 py-2" placeholder={t('register.manage.label')} value={draft.label} maxLength={80} onChange={(e) => setDraft({ ...draft, label: e.target.value })} />
            <select className="input w-36 py-2" value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as ColType })} aria-label={t('register.manage.type')}>
              {TYPES.map((ty) => (
                <option key={ty} value={ty}>
                  {t(`register.types.${ty}`)}
                </option>
              ))}
            </select>
            {draft.type === 'SELECT' && <textarea className="input min-h-10 w-56 py-2" rows={2} placeholder={t('register.manage.options')} value={draft.options} onChange={(e) => setDraft({ ...draft, options: e.target.value })} />}
            <button type="button" disabled={busy || !draft.label.trim() || (draft.type === 'SELECT' && !opts(draft.options).length)} onClick={() => void add()} className="btn-primary btn-sm disabled:opacity-50">
              <Plus size={14} /> {t('register.manage.addButton')}
            </button>
          </div>
        </div>
      }
    >
          <p className="mb-3 text-sm text-muted">{t('register.manage.hint')}</p>
          {!list.length && <p className="rounded-lg border border-dashed border-line p-4 text-center text-sm text-muted">{t('register.manage.empty')}</p>}
          <ul className="space-y-2">
            {list.map((c, i) => (
              <ColumnRow key={c.id} column={c} first={i === 0} last={i === list.length - 1} busy={busy} onUp={() => move(i, -1)} onDown={() => move(i, 1)} onSave={(p) => void update(c, p)} onDelete={() => remove(c)} />
            ))}
          </ul>
    </Modal>
  );
}

function ColumnRow({
  column,
  first,
  last,
  busy,
  onUp,
  onDown,
  onSave,
  onDelete,
}: {
  column: CustomColumn;
  first: boolean;
  last: boolean;
  busy: boolean;
  onUp: () => void;
  onDown: () => void;
  onSave: (p: Partial<{ label: string; type: ColType; options: string[]; width: number }>) => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const [label, setLabel] = useState(column.label);
  const [type, setType] = useState<ColType>(column.type);
  const [options, setOptions] = useState(column.options.join('\n'));
  const [width, setWidth] = useState(column.width);
  const optList = options.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
  const changed = label.trim() !== column.label || type !== column.type || width !== column.width || (type === 'SELECT' && optList.join('\n') !== column.options.join('\n'));
  return (
    <li className="flex flex-wrap items-start gap-2 rounded-xl border border-line p-2.5">
      <div className="flex flex-col">
        <button type="button" disabled={first || busy} onClick={onUp} className="rounded p-0.5 text-muted hover:bg-sunken disabled:opacity-30" aria-label={t('register.manage.up')}>
          <ArrowUp size={14} />
        </button>
        <button type="button" disabled={last || busy} onClick={onDown} className="rounded p-0.5 text-muted hover:bg-sunken disabled:opacity-30" aria-label={t('register.manage.down')}>
          <ArrowDown size={14} />
        </button>
      </div>
      <input className="input w-44 py-1.5" value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} aria-label={t('register.manage.label')} />
      <select className="input w-32 py-1.5" value={type} onChange={(e) => setType(e.target.value as ColType)} aria-label={t('register.manage.type')}>
        {TYPES.map((ty) => (
          <option key={ty} value={ty}>
            {t(`register.types.${ty}`)}
          </option>
        ))}
      </select>
      <input type="number" min={60} max={800} step={10} className="input w-20 py-1.5" value={width} onChange={(e) => setWidth(Number(e.target.value) || 160)} aria-label={t('register.manage.width')} title={t('register.manage.width')} />
      {type === 'SELECT' && <textarea className="input min-h-9 w-48 py-1.5 text-xs" rows={2} value={options} onChange={(e) => setOptions(e.target.value)} placeholder={t('register.manage.options')} />}
      <div className="ml-auto flex gap-1">
        <button
          type="button"
          disabled={!changed || busy || !label.trim() || (type === 'SELECT' && !optList.length)}
          onClick={() => onSave({ label: label.trim(), type, width: Math.max(60, Math.min(800, width)), ...(type === 'SELECT' ? { options: optList } : {}) })}
          className="btn-primary btn-sm disabled:opacity-40"
        >
          <Save size={13} /> {t('register.manage.save')}
        </button>
        <button type="button" disabled={busy} onClick={onDelete} className="rounded-lg p-2 text-danger-fg hover:bg-danger-bg" aria-label={t('register.manage.delete')}>
          <Trash2 size={15} />
        </button>
      </div>
    </li>
  );
}
