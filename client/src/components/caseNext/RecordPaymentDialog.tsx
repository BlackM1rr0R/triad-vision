import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { CreditCard, ShieldAlert } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Modal } from '@/components/ui/Modal';
import { Spinner } from '@/components/ui/Spinner';
import { toastError } from '@/components/admin/labels';

/**
 * "Ödəniş alındı" (staff, case next step AWAIT_PAYMENT): amount, currency (AZN default) and payment plan —
 * "Hamısı indi" / "Yarısı indi, yarısı vizadan sonra" / "Hamısı vizadan sonra". Server: POST /admin/cases/:id/payment
 * (lib/casePayment recordCasePayment → billing payment plan, invoice + payment for the "now" part, an instalment due
 * on APPROVED for the rest). The case is not moved: "Davam et — səfirlik sənədlərini aç" comes next.
 * ADMIN / SUPER_ADMIN may open the embassy documents without a payment (reason, audited): POST …/embassy-unlock { force }.
 */
export type PaymentPlan = 'NOW' | 'HALF' | 'AFTER_VISA';
export const PLANS: PaymentPlan[] = ['NOW', 'HALF', 'AFTER_VISA'];

/** Pure: the "now" / "after visa" parts in cents (same split as the server's planInstallments). */
export const splitPlan = (totalCents: number, plan: PaymentPlan) => {
  if (plan === 'NOW') return { now: totalCents, later: 0 };
  if (plan === 'AFTER_VISA') return { now: 0, later: totalCents };
  const now = Math.ceil(totalCents / 2);
  return { now, later: totalCents - now };
};

/** Pure: "2000", "2 000,50" → cents (null when not a positive amount). */
export const parseAmount = (raw: string): number | null => {
  const n = Number(raw.replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 && n <= 1_000_000 ? Math.round(n * 100) : null;
};

export const RecordPaymentDialog = ({
  caseId,
  open,
  onClose,
  onDone,
  openCents,
  openCurrency,
}: {
  caseId: string;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
  openCents?: number | null;
  openCurrency?: string | null;
}) => {
  const { t, i18n } = useTranslation();
  const role = useAuth().user?.role;
  const canOverride = role === 'ADMIN' || role === 'SUPER_ADMIN';
  const [amount, setAmount] = useState(openCents ? String(openCents / 100) : '2000');
  const [currency, setCurrency] = useState<'AZN' | 'EUR'>(openCurrency === 'EUR' ? 'EUR' : 'AZN');
  const [plan, setPlan] = useState<PaymentPlan>('NOW');
  const [note, setNote] = useState('');
  const [override, setOverride] = useState(false);
  const [reason, setReason] = useState('');
  const [waive, setWaive] = useState(false);
  const [waiveReason, setWaiveReason] = useState('');
  const [busy, setBusy] = useState(false);
  const cents = parseAmount(amount);
  const money = (c: number) => new Intl.NumberFormat(i18n.language, { style: 'currency', currency }).format(c / 100);
  const parts = cents ? splitPlan(cents, plan) : null;

  const save = async () => {
    if (!cents) return;
    setBusy(true);
    try {
      await api.post(`/admin/cases/${caseId}/payment`, { amountCents: cents, currency, plan, ...(note.trim() ? { note: note.trim() } : {}) });
      toast.success(t('caseNext.pay.saved'), { description: t('caseNext.pay.nextHint') });
      onDone();
      onClose();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  };

  const unlock = async () => {
    setBusy(true);
    try {
      await api.post(`/admin/cases/${caseId}/embassy-unlock`, { force: true, reason: reason.trim() });
      toast.success(t('caseNext.pay.unlocked'));
      onDone();
      onClose();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  };

  // "Ödənişsiz qəbul et" (ADMIN+): the payment step without money, reason audited — the process continues with "Davam et".
  const doWaive = async () => {
    setBusy(true);
    try {
      await api.post(`/admin/cases/${caseId}/payment/waive`, { reason: waiveReason.trim() });
      toast.success(t('caseNext.pay.waived'), { description: t('caseNext.pay.nextHint') });
      onDone();
      onClose();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={busy}
      title={t('caseNext.pay.title')}
      icon={<CreditCard className="size-5" aria-hidden />}
      footer={
        <>
          <button type="button" className="btn-secondary btn-sm" onClick={onClose} disabled={busy}>
            {t('admin.common.cancel')}
          </button>
          <button type="button" className="btn-primary btn-sm" onClick={() => void save()} disabled={busy || !cents} data-testid="record-payment-save">
            {busy && <Spinner className="size-3.5" />} {t('caseNext.pay.save')}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {!!openCents && <p className="text-xs text-muted">{t('caseNext.pay.openInvoice', { amount: new Intl.NumberFormat(i18n.language, { style: 'currency', currency: openCurrency || 'EUR' }).format(openCents / 100) })}</p>}
        <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
          <label className="block">
            <span className="label">{t('caseNext.pay.amount')}</span>
            <input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!cents} data-testid="record-payment-amount" />
            {!cents && <span className="mt-1 block text-xs text-danger-fg">{t('caseNext.pay.invalidAmount')}</span>}
          </label>
          <label className="block">
            <span className="label">{t('caseNext.pay.currency')}</span>
            <select className="input" value={currency} onChange={(e) => setCurrency(e.target.value as 'AZN' | 'EUR')}>
              <option value="AZN">AZN</option>
              <option value="EUR">EUR</option>
            </select>
          </label>
        </div>
        <fieldset>
          <legend className="label">{t('caseNext.pay.plan')}</legend>
          <div className="space-y-2">
            {PLANS.map((p) => (
              <label key={p} className="flex cursor-pointer items-start gap-2 rounded-lg border border-line p-2.5 text-sm has-[:checked]:border-primary">
                <input type="radio" name="pay-plan" className="mt-0.5" checked={plan === p} onChange={() => setPlan(p)} value={p} />
                <span>
                  <span className="font-semibold text-ink">{t(`caseNext.pay.plans.${p}`)}</span>
                  <span className="block text-xs text-muted">{t(`caseNext.pay.planHint.${p}`)}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {parts && (
          <p className="text-sm text-ink/80" data-testid="record-payment-parts">
            {t('caseNext.pay.nowPart', { amount: money(parts.now) })} · {t('caseNext.pay.laterPart', { amount: money(parts.later) })}
          </p>
        )}
        <label className="block">
          <span className="label">{t('caseNext.pay.note')}</span>
          <textarea className="input" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <p className="text-xs text-muted">{t('caseNext.pay.nextHint')}</p>

        {canOverride && (
          <div className="rounded-lg border border-warning-border p-3" data-testid="record-payment-waive">
            <label className="flex items-center gap-2 text-sm font-semibold text-warning-fg">
              <input type="checkbox" checked={waive} onChange={(e) => setWaive(e.target.checked)} />
              <ShieldAlert className="size-4" aria-hidden /> {t('caseNext.pay.waive')}
            </label>
            {waive && (
              <div className="mt-2 space-y-2">
                <p className="text-xs text-muted">{t('caseNext.pay.waiveHint')}</p>
                <label className="block">
                  <span className="label">{t('caseNext.pay.reason')}</span>
                  <textarea className="input" rows={2} maxLength={500} value={waiveReason} onChange={(e) => setWaiveReason(e.target.value)} />
                </label>
                <button type="button" className="btn-danger btn-sm" disabled={busy || waiveReason.trim().length < 3} onClick={() => void doWaive()}>
                  {t('caseNext.pay.waiveConfirm')}
                </button>
              </div>
            )}
          </div>
        )}
        {canOverride && (
          <div className="rounded-lg border border-warning-border p-3">
            <label className="flex items-center gap-2 text-sm font-semibold text-warning-fg">
              <input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} />
              <ShieldAlert className="size-4" aria-hidden /> {t('caseNext.pay.override')}
            </label>
            {override && (
              <div className="mt-2 space-y-2">
                <p className="text-xs text-muted">{t('caseNext.pay.overrideHint')}</p>
                <label className="block">
                  <span className="label">{t('caseNext.pay.reason')}</span>
                  <textarea className="input" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
                </label>
                <button type="button" className="btn-danger btn-sm" disabled={busy || reason.trim().length < 3} onClick={() => void unlock()}>
                  {t('caseNext.pay.overrideConfirm')}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};

export default RecordPaymentDialog;
