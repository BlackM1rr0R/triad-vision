import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Ban, CalendarClock, CheckCircle2, CreditCard, FileText, Paperclip, Trash2, Truck, Undo2 } from 'lucide-react';
import { api, fileUrl, formatBytes } from '@/lib/api';
import { optimizeImage } from '@/lib/imageCompress';
import { registerCopy } from '@/i18n';
import { pagesAdminCode95 } from '@/i18n/pagesAdminCode95';
import { useConfirm } from '@/components/ui/ConfirmHost';
import { Spinner } from '@/components/ui/Spinner';
import { fmtDateTime, toLocalInput } from '@/components/admin/labels';
import { code95Keys, fmtMoney, useAdminCode95, useCode95Error, type Code95View } from './api';

registerCopy(pagesAdminCode95);

const MAX_FILES = 5;
const ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif';

/**
 * Case page, tab "Gəlişdən sonra" (#case-code95): the client's Cod 95 application. Staff record the payment
 * ("Ödəniş alındı": amount + AZN/EUR → a payment of the case in Finance), the appointment in Lithuania (date, time,
 * place, note, files — the same fields as the embassy appointment form), change / cancel it, and after the time
 * "Tamamlandı" with the optional certificate (→ the Code 95 document / drive folder). Server: lib/code95.
 */
export const AdminCode95Panel = ({ caseId, caseStatus }: { caseId: string; caseStatus: string }) => {
  const { t, i18n } = useTranslation();
  const k = (key: string, opts?: Record<string, unknown>) => t(`adminCode95.${key}`, opts);
  const qc = useQueryClient();
  const confirm = useConfirm();
  const onError = useCode95Error('adminCode95');
  const { data: v, isLoading } = useAdminCode95(caseId);
  const a = v?.application ?? null;

  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<'AZN' | 'EUR'>('AZN');
  const [payNote, setPayNote] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('09:00');
  const [place, setPlace] = useState('');
  const [note, setNote] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [cert, setCert] = useState<File | null>(null);
  const [reason, setReason] = useState('');
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDate(toLocalInput(a?.appointmentAt ?? null).slice(0, 10));
    setTime(toLocalInput(a?.appointmentAt ?? null).slice(11, 16) || '09:00');
    setPlace(a?.appointmentPlace ?? '');
    setNote(a?.appointmentNote ?? '');
    setFiles([]);
    setRemoved([]);
  }, [a?.status, a?.appointmentAt, a?.appointmentPlace, a?.appointmentNote]);

  const run = useMutation({
    mutationFn: async ({ path, body }: { path: string; body?: unknown }) => (await api.post<{ code95: Code95View }>(`/admin/cases/${caseId}/code95${path}`, body ?? {})).data.code95,
    onSuccess: (next) => {
      qc.setQueryData(code95Keys.admin(caseId), next);
      toast.success(k('saved'));
      setCert(null);
      setReason('');
    },
    onError,
  });
  const busy = run.isPending;

  if (isLoading || !v) return null;
  if (!v.visible) return null; // truck driver case after the visa, or an application exists

  const existing = v.files.filter((f) => !removed.includes(f.id));
  const total = existing.length + files.length;
  const atFull = date ? `${date}T${time || '09:00'}` : '';
  const apptOk = !!atFull && !Number.isNaN(new Date(atFull).getTime()) && place.trim().length >= 3 && total <= MAX_FILES;

  const saveAppointment = async () => {
    const at = new Date(atFull).toISOString();
    if (!files.length) return run.mutate({ path: '/appointment', body: { at, place: place.trim(), note: note.trim() || undefined, removeDocumentIds: removed.length ? removed : undefined } });
    const fd = new FormData();
    fd.append('at', at);
    fd.append('place', place.trim());
    if (note.trim()) fd.append('note', note.trim());
    if (removed.length) fd.append('removeDocumentIds', JSON.stringify(removed));
    for (const f of files) fd.append('files', await optimizeImage(f));
    run.mutate({ path: '/appointment', body: fd });
  };

  const complete = () => {
    if (!cert) return run.mutate({ path: '/complete' });
    const fd = new FormData();
    fd.append('file', cert);
    run.mutate({ path: '/complete', body: fd });
  };

  const active = a && a.status !== 'CANCELLED' && a.status !== 'COMPLETED';

  return (
    <section id="case-code95" className="card scroll-mt-24 space-y-4 p-5" aria-labelledby="case-code95-title" data-testid="admin-code95">
      <h2 id="case-code95-title" className="flex items-center gap-2 text-base font-semibold text-ink">
        <Truck className="size-5 text-primary" aria-hidden /> {k('title')}
        {a && <span className="ml-auto rounded-full bg-sunken px-2.5 py-0.5 text-xs font-semibold text-muted">{k(`status.${a.status}`)}</span>}
      </h2>

      {(!a || a.status === 'CANCELLED') && (
        <div className="space-y-2 text-sm">
          {a?.cancelledAt ? <p className="text-muted">{k('cancelled', { when: fmtDateTime(a.cancelledAt) })}{a.cancelReason ? ` — ${a.cancelReason}` : ''}</p> : <p className="text-muted">{k('none')}</p>}
          {caseStatus === 'APPROVED' && v.eligible && (
            <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => run.mutate({ path: '' })}>
              {k('open')}
            </button>
          )}
        </div>
      )}

      {a && a.status !== 'CANCELLED' && (
        <ul className="space-y-1 text-sm text-muted">
          <li>{k('requestedAt', { when: fmtDateTime(a.requestedAt) })}</li>
          {v.visit && <li className="font-semibold text-ink">{k('visit', { when: fmtDateTime(v.visit.startsAt) })}</li>}
          {a.paidAt && <li>{k('paid', { amount: fmtMoney(a.amountCents, a.currency, i18n.language), when: fmtDateTime(a.paidAt) })}</li>}
          {a.status === 'SCHEDULED' && a.appointmentAt && <li className="font-semibold text-link">{k('current', { when: fmtDateTime(a.appointmentAt), place: a.appointmentPlace })}</li>}
          {a.completedAt && <li className="font-semibold text-success-fg">{k('completed', { when: fmtDateTime(a.completedAt) })}</li>}
        </ul>
      )}

      {a && (a.status === 'REQUESTED' || a.status === 'PAYMENT_DUE') && (
        <form
          className="space-y-3 rounded-xl border border-line p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const cents = Math.round(Number(amount.replace(',', '.')) * 100);
            if (cents > 0) run.mutate({ path: '/payment', body: { amountCents: cents, currency, note: payNote.trim() || undefined } });
          }}
        >
          <p className="text-sm font-semibold text-ink">{k('payTitle')}</p>
          <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
            <div>
              <label htmlFor="c95-amount" className="label">{k('amount')}</label>
              <input id="c95-amount" className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div>
              <label htmlFor="c95-cur" className="label">{k('currency')}</label>
              <select id="c95-cur" className="input" value={currency} onChange={(e) => setCurrency(e.target.value as 'AZN' | 'EUR')}>
                <option value="AZN">AZN</option>
                <option value="EUR">EUR</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="c95-pnote" className="label">{k('note')}</label>
            <input id="c95-pnote" className="input" value={payNote} onChange={(e) => setPayNote(e.target.value)} maxLength={300} />
          </div>
          <button type="submit" className="btn-primary btn-sm" disabled={busy || !(Number(amount.replace(',', '.')) > 0)}>
            {busy ? <Spinner className="size-3.5" /> : <CreditCard className="size-3.5" aria-hidden />} {k('record')}
          </button>
        </form>
      )}

      {a && (a.status === 'PAID' || a.status === 'SCHEDULED') && (
        <div className="space-y-3 rounded-xl border border-line p-4">
          <p className="text-sm font-semibold text-ink">{k('apptTitle')}</p>
          <p className="text-xs text-muted">{k('apptHint')}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="c95-date" className="label">{k('date')}</label>
              <div className="flex gap-2">
                <input id="c95-date" type="date" className="input min-w-0 flex-1" value={date} onChange={(e) => setDate(e.target.value)} />
                <input id="c95-time" type="time" className="input w-28" value={time} onChange={(e) => setTime(e.target.value)} aria-label={k('time')} />
              </div>
            </div>
            <div>
              <label htmlFor="c95-place" className="label">{k('place')}</label>
              <input id="c95-place" className="input" value={place} onChange={(e) => setPlace(e.target.value)} placeholder={k('placePlaceholder')} maxLength={300} />
            </div>
          </div>
          <div>
            <label htmlFor="c95-note" className="label">{k('note')}</label>
            <textarea id="c95-note" className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <div>
            <p className="label">{k('files')}</p>
            {(v.files.length > 0 || files.length > 0) && (
              <ul className="mb-2 divide-y divide-line rounded-lg border border-line">
                {v.files.map((d) => {
                  const gone = removed.includes(d.id);
                  return (
                    <li key={d.id} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                      <FileText className="size-4 shrink-0 text-muted" aria-hidden />
                      <a href={fileUrl(d.id)} target="_blank" rel="noreferrer" className={`min-w-0 flex-1 truncate ${gone ? 'text-muted line-through' : 'hover:text-link'}`}>
                        {d.name} <span className="text-[11px] text-muted">{formatBytes(d.size)}</span>
                      </a>
                      {gone ? (
                        <button type="button" className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-link" onClick={() => setRemoved(removed.filter((x) => x !== d.id))}>
                          <Undo2 className="size-3.5" aria-hidden /> {k('undo')}
                        </button>
                      ) : (
                        <button type="button" className="grid size-8 place-items-center rounded-lg text-muted hover:bg-danger-bg hover:text-danger-fg" aria-label={k('remove')} title={k('remove')} onClick={() => setRemoved([...removed, d.id])}>
                          <Trash2 className="size-3.5" aria-hidden />
                        </button>
                      )}
                    </li>
                  );
                })}
                {files.map((f, i) => (
                  <li key={`${f.name}-${i}`} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                    <Paperclip className="size-4 shrink-0 text-link" aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{f.name}</span>
                    <button type="button" className="grid size-8 place-items-center rounded-lg text-muted hover:bg-danger-bg hover:text-danger-fg" aria-label={k('remove')} title={k('remove')} onClick={() => setFiles(files.filter((_, j) => j !== i))}>
                      <Trash2 className="size-3.5" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <input
              ref={input}
              type="file"
              multiple
              hidden
              accept={ACCEPT}
              onChange={(e) => {
                const list = Array.from(e.target.files ?? []);
                setFiles([...files, ...list].slice(0, Math.max(0, MAX_FILES - existing.length)));
                if (input.current) input.current.value = '';
              }}
            />
            <button type="button" className="btn-secondary btn-sm" disabled={busy || total >= MAX_FILES} onClick={() => input.current?.click()}>
              <Paperclip className="size-3.5" aria-hidden /> {k('addFiles')}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary btn-sm" disabled={!apptOk || busy} onClick={() => void saveAppointment()}>
              {busy ? <Spinner className="size-3.5" /> : <CalendarClock className="size-3.5" aria-hidden />} {a.status === 'SCHEDULED' ? k('change') : k('save')}
            </button>
            {a.status === 'SCHEDULED' && (
              <button
                type="button"
                className="btn-secondary btn-sm"
                disabled={busy}
                onClick={async () => {
                  if (await confirm({ message: k('cancelApptConfirm'), confirmLabel: k('cancelAppt') })) run.mutate({ path: '/appointment/cancel' });
                }}
              >
                {k('cancelAppt')}
              </button>
            )}
          </div>
        </div>
      )}

      {a?.status === 'SCHEDULED' && a.passed && (
        <div className="space-y-3 rounded-xl border border-warning-border bg-warning-bg/40 p-4">
          <p className="text-sm text-ink">{k('passed')}</p>
          <div>
            <label htmlFor="c95-cert" className="label">{k('certificate')}</label>
            <input id="c95-cert" type="file" accept={ACCEPT} className="block text-sm" onChange={(e) => setCert(e.target.files?.[0] ?? null)} />
          </div>
          <button type="button" className="btn-primary btn-sm" disabled={busy} onClick={complete}>
            <CheckCircle2 className="size-3.5" aria-hidden /> {k('complete')}
          </button>
        </div>
      )}

      {active && (
        <div className="flex flex-wrap items-end gap-2 border-t border-line pt-3">
          <div className="min-w-0 flex-1">
            <label htmlFor="c95-reason" className="label">{k('cancelReason')}</label>
            <input id="c95-reason" className="input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
          </div>
          <button
            type="button"
            className="btn-secondary btn-sm"
            disabled={busy || reason.trim().length < 3}
            onClick={async () => {
              if (await confirm({ message: k('cancel'), confirmLabel: k('cancel') })) run.mutate({ path: '/cancel', body: { reason: reason.trim() } });
            }}
          >
            <Ban className="size-3.5" aria-hidden /> {k('cancel')}
          </button>
        </div>
      )}
    </section>
  );
};

export default AdminCode95Panel;
