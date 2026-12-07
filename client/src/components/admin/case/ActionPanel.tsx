import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  Ban,
  CalendarClock,
  CalendarX2,
  CheckCircle2,
  FileSignature,
  Gavel,
  Hourglass,
  Info,
  Landmark,
  MessageSquareWarning,
  RotateCcw,
  Undo2,
  Zap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { FINAL } from '@/lib/caseStatus';
import { useL10n } from '@/lib/l10n';
import type { CaseDetail, Requirement } from '@/lib/types';
import { Spinner } from '@/components/ui/Spinner';
import { ConfirmDialog } from '../ConfirmDialog';
import { statusLabel } from '../labels';
import { Panel } from '../ui';
import { AppointmentForm } from './AppointmentForm';
import { goToCaseSection } from './sections';
import { actionsFor, situationKey, type ActionKey } from './actionRules'; // V2-aware actions of the status
import { missingAccepted, useCaseAction, useCaseRefresh, type ActionBody } from './shared';
import { staffKey } from '@/components/caseContracts/api';
import { registerCopy } from '@/i18n';
import { pagesCaseContracts } from '@/i18n/pagesCaseContracts';

registerCopy(pagesCaseContracts);

// The contract upload dialog (pdf.js) loads only when it is opened outside the case page (quick drawer of the list).
const UploadDialog = lazy(() => import('@/components/caseContracts/UploadDialog'));
// Triad signature / return / approve of the contract steps in the quick drawer (same dialogs as the case page).
const QuickContractActions = lazy(() => import('@/components/caseContracts/QuickContractActions'));

const ACTION_ICON: Record<ActionKey, LucideIcon> = {
  SEND_CONTRACT: FileSignature,
  REQUEST_CHANGES: MessageSquareWarning,
  CONFIRM_CONTRACT: CheckCircle2,
  REJECT_SIGNATURE: Undo2,
  SCHEDULE: CalendarClock,
  CANCEL_APPOINTMENT: CalendarX2,
  MARK_LODGED: Landmark,
  DECIDE: Gavel,
  REOPEN: RotateCcw,
};

const Hint = ({ tone = 'warning', children }: { tone?: 'warning' | 'info' | 'ok'; children: ReactNode }) => (
  <div
    className={clsx(
      'flex items-start gap-2 rounded-lg px-3 py-2 text-xs',
      tone === 'warning' && 'bg-warning-bg text-warning-fg',
      tone === 'info' && 'bg-primary/[0.06] text-link',
      tone === 'ok' && 'bg-success-bg text-success-fg',
    )}
  >
    {tone === 'ok' ? <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" aria-hidden /> : <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />}
    <div>{children}</div>
  </div>
);

const MissingHint = ({ missing, what }: { missing: Requirement[]; what: string }) => {
  const { t } = useTranslation();
  const { tr } = useL10n();
  return missing.length === 0 ? (
    <Hint tone="ok">{t('admin.case.action.allAccepted')}</Hint>
  ) : (
    <Hint>
      <p className="font-semibold">{t('admin.case.action.missing', { what, count: missing.length })}</p>
      <ul className="mt-1 list-disc pl-4">
        {missing.map((r) => (
          <li key={r.id}>{tr(r.title)}</li>
        ))}
      </ul>
    </Hint>
  );
};

const Field = ({ label, htmlFor, children, hint }: { label: string; htmlFor: string; children: ReactNode; hint?: string }) => (
  <div>
    <label htmlFor={htmlFor} className="label">
      {label}
    </label>
    {children}
    {hint && <p className="mt-1 text-[11px] text-muted">{hint}</p>}
  </div>
);

interface PendingConfirm {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  tone: 'danger' | 'primary';
  body: ActionBody;
}

export const ActionPanel = ({ c, quickContracts }: { c: CaseDetail; quickContracts?: boolean }) => {
  const { t } = useTranslation();
  const { dateTime } = useL10n();
  const actions = actionsFor(c);
  const [selected, setSelected] = useState<ActionKey | null>(actions[0] ?? null);
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);
  const [showCancel, setShowCancel] = useState(false);
  const mutation = useCaseAction(c.id);

  // form state
  const [note, setNote] = useState('');
  const [decision, setDecision] = useState<'APPROVED' | 'REJECTED'>('APPROVED');
  const [reason, setReason] = useState('');
  const [validFrom, setValidFrom] = useState('');
  const [validTo, setValidTo] = useState('');
  const [reopenTo, setReopenTo] = useState<'DOCUMENTS_PENDING' | 'EMBASSY_DOCUMENTS'>('EMBASSY_DOCUMENTS');
  const [cancelReason, setCancelReason] = useState('');
  // "Göndər: Əmək müqaviləsi" where no case page is open (quick drawer of the cases list): the upload dialog right here.
  const [uploading, setUploading] = useState(false);
  const qc = useQueryClient();
  const refreshCase = useCaseRefresh(c.id);

  // Reset forms whenever the status changes (an action succeeded or someone else moved the case).
  useEffect(() => {
    setSelected(actionsFor(c)[0] ?? null);
    setNote('');
    setReason('');
    setValidFrom('');
    setValidTo('');
    setCancelReason('');
    setShowCancel(false);
  }, [c.status, c.contractV2, c.contractResend]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => setNote(''), [selected]);

  const run = (body: ActionBody) =>
    mutation.mutate(body, {
      onSuccess: () => setConfirm(null),
    });

  const missingInitial = missingAccepted(c, 'INITIAL');
  const missingEmbassy = missingAccepted(c, 'EMBASSY');
  const noteOk = note.trim().length >= 3;
  const busy = mutation.isPending;
  const isFinal = FINAL.includes(c.status);
  const a = (key: string, opts?: Record<string, unknown>) => t(`admin.case.action.${key}`, opts);

  const renderForm = (key: ActionKey) => {
    switch (key) {
      case 'SEND_CONTRACT':
        return (
          <div className="space-y-3">
            {c.status === 'CONTRACT_SENT' ? null : <p className="text-sm text-ink/80">{a('sendContractText', { status: statusLabel('CONTRACT_SENT') })}</p>}
            {c.status === 'CONTRACT_SENT' ? null : <MissingHint missing={missingInitial} what={a('sendContractWhat')} />}
            {/* Əmək müqaviləsi is sent from the two-step contracts panel (documents tab): Triad Vision signs first, no employer. */}
            {/* On the case page: scroll to the contracts panel. Elsewhere (quick drawer): open the same upload dialog here. */}
            <button type="button" className="btn-primary btn-sm" disabled={c.status !== 'CONTRACT_SENT' && missingInitial.length > 0} onClick={() => !goToCaseSection('case-contract') && setUploading(true)}>
              <FileSignature className="size-3.5" /> {c.status === 'CONTRACT_SENT' ? t('caseContracts.resend') : `${t('caseContracts.send')}: ${t('caseContracts.steps.LABOUR.name')}`}
            </button>
          </div>
        );

      case 'REQUEST_CHANGES':
        return (
          <div className="space-y-3">
            <Field label={a('noteLabel')} htmlFor="ap-note" hint={a('noteHint')}>
              <textarea id="ap-note" className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={a('notePlaceholder')} />
            </Field>
            <button
              type="button"
              className="btn-secondary btn-sm"
              disabled={!noteOk || busy}
              onClick={() =>
                setConfirm({
                  title: a('requestChangesTitle'),
                  message: a('requestChangesMsg', { status: statusLabel(c.status === 'EMBASSY_REVIEW' ? 'EMBASSY_DOCUMENTS' : 'DOCUMENTS_PENDING') }),
                  confirmLabel: a('label.REQUEST_CHANGES'),
                  tone: 'danger',
                  body: { action: 'REQUEST_CHANGES', note: note.trim() },
                })
              }
            >
              <MessageSquareWarning className="size-3.5" /> {a('label.REQUEST_CHANGES')}
            </button>
          </div>
        );

      case 'CONFIRM_CONTRACT':
        return (
          <div className="space-y-3">
            <p className="text-sm text-ink/80">{a('confirmText')}</p>
            {!c.contract?.signedFile && <Hint>{a('noSignedFile')}</Hint>}
            <button type="button" className="btn-primary btn-sm" disabled={busy} onClick={() => run({ action: 'CONFIRM_CONTRACT' })}>
              {busy ? <Spinner className="size-3.5" /> : <CheckCircle2 className="size-3.5" />} {a('label.CONFIRM_CONTRACT')}
            </button>
          </div>
        );

      case 'REJECT_SIGNATURE':
        return (
          <div className="space-y-3">
            {/* E-signed (two-step) contract: the server voids the completed request; a new version is sent from the contracts panel. */}
            {c.contract?.signatureRequestId && <Hint tone="info">{a('rejectSigEsign')}</Hint>}
            <Field label={a('reasonLabel')} htmlFor="ap-sig" hint={a('min3')}>
              <textarea id="ap-sig" className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={a('sigPlaceholder')} />
            </Field>
            <button
              type="button"
              className="btn-danger btn-sm"
              disabled={!noteOk || busy}
              onClick={() =>
                setConfirm({
                  title: a('rejectSigTitle'),
                  message: a('rejectSigMsg'),
                  confirmLabel: a('label.REJECT_SIGNATURE'),
                  tone: 'danger',
                  body: { action: 'REJECT_SIGNATURE', note: note.trim() },
                })
              }
            >
              <Undo2 className="size-3.5" /> {a('label.REJECT_SIGNATURE')}
            </button>
          </div>
        );

      case 'SCHEDULE': {
        // The form (date, time, place, note, confirmation files; prefilled when the appointment is already recorded) is shared with the "Düzəlt" dialog.
        if (c.status === 'APPOINTMENT_SCHEDULED') return <AppointmentForm c={c} />;
        // First recording waits for the main contract (German documents) sent from Drive "Fertig" (server: 409 MAIN_CONTRACT_NOT_SENT).
        const mainSent = !!c.mainContractSentAt;
        return (
          <AppointmentForm
            c={c}
            hint={
              <>
                {!mainSent && (
                  <Hint>
                    {a('mainNotSent')}{' '}
                    <Link to="/workspace/drive" className="font-semibold underline">
                      {a('mainNotSentLink')}
                    </Link>
                  </Hint>
                )}
                <MissingHint missing={missingEmbassy} what={a('scheduleWhat')} />
              </>
            }
            canSave={mainSent && missingEmbassy.length === 0}
          />
        );
      }

      case 'CANCEL_APPOINTMENT':
        // Only the appointment is cancelled: the case goes back to EMBASSY_REVIEW, the files stay, the client is notified.
        return (
          <div className="space-y-3">
            <p className="text-sm text-ink/80">{a('cancelApptText', { status: statusLabel('EMBASSY_REVIEW') })}</p>
            <Field label={a('noteOptional')} htmlFor="ap-cancel-appt">
              <textarea id="ap-cancel-appt" className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={a('cancelApptPlaceholder')} />
            </Field>
            <button
              type="button"
              className="btn-secondary btn-sm"
              disabled={busy}
              onClick={() =>
                setConfirm({
                  title: a('cancelApptTitle'),
                  message: a('cancelApptMsg', { status: statusLabel('EMBASSY_REVIEW') }),
                  confirmLabel: a('label.CANCEL_APPOINTMENT'),
                  tone: 'primary',
                  body: { action: 'CANCEL_APPOINTMENT', note: note.trim() || undefined },
                })
              }
            >
              <CalendarX2 className="size-3.5" /> {a('label.CANCEL_APPOINTMENT')}
            </button>
          </div>
        );

      case 'MARK_LODGED':
        return (
          <div className="space-y-3">
            <p className="text-sm text-ink/80">{a('lodgedText', { status: statusLabel('DECISION_PENDING') })}</p>
            <button
              type="button"
              className="btn-primary btn-sm"
              disabled={busy}
              onClick={() =>
                setConfirm({
                  title: a('lodgedTitle'),
                  message: a('lodgedMsg'),
                  confirmLabel: t('admin.common.confirm'),
                  tone: 'primary',
                  body: { action: 'MARK_LODGED' },
                })
              }
            >
              <Landmark className="size-3.5" /> {a('label.MARK_LODGED')}
            </button>
          </div>
        );

      case 'DECIDE': {
        const reasonOk = decision === 'APPROVED' || reason.trim().length > 0;
        const datesOk = !validFrom || !validTo || validFrom <= validTo;
        return (
          <div className="space-y-3">
            <fieldset>
              <legend className="label">{a('decision')}</legend>
              <div className="grid grid-cols-2 gap-2">
                {(['APPROVED', 'REJECTED'] as const).map((d) => (
                  <label
                    key={d}
                    className={clsx(
                      'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold transition',
                      decision === d
                        ? d === 'APPROVED'
                          ? 'border-success bg-success-bg text-success-fg'
                          : 'border-danger bg-danger-bg text-danger-fg'
                        : 'border-line text-muted hover:border-line-strong',
                    )}
                  >
                    <input type="radio" name="decision" value={d} checked={decision === d} onChange={() => setDecision(d)} className="accent-current" />
                    {d === 'APPROVED' ? a('approved') : a('rejected')}
                  </label>
                ))}
              </div>
            </fieldset>
            {decision === 'APPROVED' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={a('validFrom')} htmlFor="ap-vf">
                  <input id="ap-vf" type="date" className="input" value={validFrom} onChange={(e) => setValidFrom(e.target.value)} />
                </Field>
                <Field label={a('validTo')} htmlFor="ap-vt">
                  <input id="ap-vt" type="date" className="input" value={validTo} onChange={(e) => setValidTo(e.target.value)} />
                </Field>
              </div>
            )}
            {!datesOk && <Hint>{a('datesInvalid')}</Hint>}
            <Field label={decision === 'REJECTED' ? a('rejectReasonRequired') : a('noteOptionalShort')} htmlFor="ap-reason" hint={decision === 'REJECTED' ? a('reasonShown') : undefined}>
              <textarea id="ap-reason" className="input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
            <button
              type="button"
              className={decision === 'APPROVED' ? 'btn-primary btn-sm' : 'btn-danger btn-sm'}
              disabled={!reasonOk || !datesOk || busy}
              onClick={() =>
                setConfirm({
                  title: decision === 'APPROVED' ? a('approveTitle') : a('rejectTitle'),
                  message: decision === 'APPROVED' ? a('approveMsg') : a('rejectMsg'),
                  confirmLabel: a('label.DECIDE'),
                  tone: decision === 'APPROVED' ? 'primary' : 'danger',
                  body: {
                    action: 'DECIDE',
                    decision,
                    reason: reason.trim() || undefined,
                    validFrom: decision === 'APPROVED' && validFrom ? new Date(`${validFrom}T00:00:00`).toISOString() : undefined,
                    validTo: decision === 'APPROVED' && validTo ? new Date(`${validTo}T00:00:00`).toISOString() : undefined,
                  },
                })
              }
            >
              <Gavel className="size-3.5" /> {a('label.DECIDE')}
            </button>
          </div>
        );
      }

      case 'REOPEN':
        return (
          <div className="space-y-3">
            <fieldset>
              <legend className="label">{a('reopenFrom')}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(['DOCUMENTS_PENDING', 'EMBASSY_DOCUMENTS'] as const).map((s) => (
                  <label
                    key={s}
                    className={clsx(
                      'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm transition',
                      reopenTo === s ? 'border-primary bg-primary/[0.06] font-semibold text-link' : 'border-line text-muted hover:border-line-strong',
                    )}
                  >
                    <input type="radio" name="reopen" value={s} checked={reopenTo === s} onChange={() => setReopenTo(s)} />
                    {statusLabel(s)}
                  </label>
                ))}
              </div>
            </fieldset>
            <Field label={a('noteOptional')} htmlFor="ap-reopen">
              <textarea id="ap-reopen" className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <button
              type="button"
              className="btn-primary btn-sm"
              disabled={busy}
              onClick={() =>
                setConfirm({
                  title: a('reopenTitle'),
                  message: a('reopenMsg', { status: statusLabel(reopenTo) }),
                  confirmLabel: a('label.REOPEN'),
                  tone: 'primary',
                  body: { action: 'REOPEN', to: reopenTo, note: note.trim() || undefined },
                })
              }
            >
              <RotateCcw className="size-3.5" /> {a('label.REOPEN')}
            </button>
          </div>
        );
    }
  };

  return (
    <Panel title={t('caseLayout.actionsTitle')} icon={Zap} className="border-line-strong ring-1 ring-focus/10">
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-lg bg-sunken px-3 py-2.5 text-sm text-ink/85">
          {actions.length === 0 && !isFinal ? (
            <Hourglass className="mt-0.5 size-4 shrink-0 text-warning-fg" aria-hidden />
          ) : (
            <Info className="mt-0.5 size-4 shrink-0 text-link" aria-hidden />
          )}
          <p>{a(`situation.${situationKey(c)}`)}</p>
        </div>

        {/* The recorded embassy appointment, prominent, with "Vaxtı dəyiş" (prefilled form) and "Görüşü ləğv et" next to it. */}
        {c.status === 'APPOINTMENT_SCHEDULED' && c.appointmentAt && (
          <div className="rounded-lg border border-info-border bg-info-bg px-3 py-2.5" data-testid="appointment-summary">
            <p className="flex items-center gap-2 text-sm font-semibold text-ink">
              <CalendarClock className="size-4 shrink-0 text-link" aria-hidden />
              {a('appointmentBox', { when: dateTime(c.appointmentAt) })}
              {c.appointmentPlace ? ` · ${c.appointmentPlace}` : ''}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {actions.includes('SCHEDULE') && (
                <button type="button" className="btn-secondary btn-sm" onClick={() => setSelected('SCHEDULE')} aria-pressed={selected === 'SCHEDULE'}>
                  <CalendarClock className="size-3.5" aria-hidden /> {a('changeTime')}
                </button>
              )}
              {actions.includes('CANCEL_APPOINTMENT') && (
                <button type="button" className="btn-secondary btn-sm" onClick={() => setSelected('CANCEL_APPOINTMENT')} aria-pressed={selected === 'CANCEL_APPOINTMENT'}>
                  <CalendarX2 className="size-3.5" aria-hidden /> {a('label.CANCEL_APPOINTMENT')}
                </button>
              )}
            </div>
          </div>
        )}

        {c.staffNote && !isFinal && (
          <p className="rounded-lg border border-line px-3 py-2 text-xs text-muted">
            <span className="font-semibold text-ink/80">{a('lastNote')}</span> {c.staffNote}
          </p>
        )}

        {actions.length > 1 && (
          <div role="tablist" aria-label={a('actionsAria')} className="flex flex-wrap gap-2">
            {actions.map((k) => {
              const Icon = ACTION_ICON[k];
              return (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={selected === k}
                  onClick={() => setSelected(k)}
                  className={clsx(
                    'inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition lg:min-h-9',
                    selected === k ? 'border-line-strong bg-sunken text-ink shadow-[inset_0_0_0_1px_var(--color-line-strong)]' : 'border-line bg-card text-muted hover:border-line-strong',
                  )}
                >
                  <Icon className="size-3.5" aria-hidden />
                  {k === 'SCHEDULE' && c.status === 'APPOINTMENT_SCHEDULED' ? a('changeTime') : a(`label.${k}`)}
                </button>
              );
            })}
          </div>
        )}

        {selected && actions.includes(selected) && <div>{renderForm(selected)}</div>}

        {/* Quick drawer only (`quickContracts`); the case page has the full contracts panel. */}
        {quickContracts && !isFinal && c.status !== 'DOCUMENTS_PENDING' && (
          <Suspense fallback={null}>
            <QuickContractActions caseId={c.id} />
          </Suspense>
        )}

        {!isFinal && (
          // The WHOLE application (not only the appointment): kept apart below a divider, in danger colours.
          <div className="mt-2 border-t-2 border-danger-border pt-4">
            {!showCancel ? (
              <button
                type="button"
                className="-my-2 inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-danger-fg transition hover:underline"
                onClick={() => setShowCancel(true)}
              >
                <Ban className="size-3.5" /> {a('cancelCase')}
              </button>
            ) : (
              <div className="space-y-3 rounded-lg border border-danger-border bg-danger-bg/50 p-4">
                <label htmlFor="ap-cancel" className="label text-danger-fg">
                  {a('cancelReasonLabel')}
                </label>
                <textarea id="ap-cancel" className="input" rows={2} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn-danger btn-sm"
                    disabled={cancelReason.trim().length < 3 || busy}
                    onClick={() =>
                      setConfirm({
                        title: a('cancelTitle'),
                        message: a('cancelMsg'),
                        confirmLabel: a('cancelBtn'),
                        tone: 'danger',
                        body: { action: 'CANCEL', reason: cancelReason.trim() },
                      })
                    }
                  >
                    <Ban className="size-3.5" /> {a('cancelBtn')}
                  </button>
                  <button type="button" className="btn-secondary btn-sm" onClick={() => setShowCancel(false)}>
                    {t('admin.common.close')}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {uploading && (
        <Suspense fallback={null}>
          <UploadDialog
            caseId={c.id}
            step="LABOUR"
            onClose={() => setUploading(false)}
            onDone={async () => {
              setUploading(false);
              await Promise.all([qc.invalidateQueries({ queryKey: staffKey(c.id) }), qc.invalidateQueries({ queryKey: ['esign'] }), refreshCase()]);
            }}
          />
        </Suspense>
      )}

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm && run(confirm.body)}
        title={confirm?.title ?? ''}
        message={confirm?.message}
        confirmLabel={confirm?.confirmLabel}
        tone={confirm?.tone}
        loading={busy}
      />
    </Panel>
  );
};
