import { Suspense, useEffect, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import clsx from 'clsx';
import { AlertTriangle, ArrowRight, CheckCircle2, Compass, FileStack, ListTodo, Loader2, MessageSquareText, Send, Sparkles } from 'lucide-react';
import { useL10n } from '@/lib/l10n';
import type { CaseDetail } from '@/lib/types';
import { Panel } from '@/components/admin/ui';
import { StageStrip } from '@/components/admin/case/WorkflowStepper'; // the client's eight stages
import type { CaseStages } from '@/components/admin/types';
import { useBallLine } from '@/components/clientProcess/Ball';
import type { BallInCourt } from '@/components/clientProcess/api';
import { Spinner } from '@/components/ui/Spinner';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { toastError } from '@/components/admin/labels';
import { useCaseRefresh } from '@/components/admin/case/shared';
import { reasonText } from '@/components/aiCase/api';
import { ReviewDrawer } from './ReviewDrawer';
import { RecordPaymentDialog } from './RecordPaymentDialog'; // "Ödəniş alındı": amount + currency + plan
import {
  fetchNextStep,
  fetchNextStepAi,
  nextStepAiKey,
  nextStepKey,
  openPackage,
  ruleText,
  runCall,
  scrollToSection,
  type NextAction,
  type NextStep,
} from './api';
import { planActions, turnOf, type StepTurn } from './stepPlan';

const ICON: Partial<Record<NextAction['kind'], typeof Send>> = { message: MessageSquareText, task: ListTodo, package: FileStack, review: CheckCircle2, request: Send };
const TURN_STYLE: Record<StepTurn, string> = { STAFF: 'bg-warning-bg text-warning-fg', CLIENT: 'bg-info-bg text-info-fg', EMBASSY: 'bg-accent-bg text-accent-fg' };
const TONE_DOT: Record<NextStep['tone'], string> = { urgent: 'bg-danger', action: 'bg-warning', info: 'bg-info' };

/**
 * "Next step" card at the very top of the admin case page: the first rule large, with exactly ONE primary button
 * (stepPlan.ts); its other actions and the further steps follow as quiet buttons. When it is the client's (or the
 * embassy's) turn the card says so and offers the reminder / message. Every button runs through an existing endpoint;
 * the AI adds a short explanation and a client message draft.
 */
export const NextStepCard = ({ c, stages, ball }: { c: CaseDetail; stages?: CaseStages | null; ball?: BallInCourt | null }) => {
  const { t } = useTranslation();
  const { tr } = useL10n();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const ballLine = useBallLine('staff');
  const refreshCase = useCaseRefresh(c.id);
  // Re-evaluated whenever the case changes (status, documents, events).
  const version = `${c.status}:${c.events[0]?.id ?? ''}:${c.requirements.reduce((a, r) => a + r.documents.map((d) => d.status[0]).join(''), '')}:${c.messages.length}`;
  const { data, isLoading } = useQuery({ queryKey: [...nextStepKey(c.id), version], queryFn: () => fetchNextStep(c.id), staleTime: 15_000, refetchOnWindowFocus: true, placeholderData: keepPreviousData }); // keep the card while a changed case (new `version`) is re-evaluated: it must never vanish (the page would jump)
  const ai = useQuery({ queryKey: nextStepAiKey(c.id, data ? `${data.status}:${data.steps.map((s) => `${s.code}${JSON.stringify(s.params)}`).join('|')}` : ''), queryFn: () => fetchNextStepAi(c.id), enabled: !!data && data.steps.length > 0, staleTime: 10 * 60_000, retry: false, placeholderData: keepPreviousData });

  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ step: NextStep; action: Extract<NextAction, { kind: 'transition' }> } | null>(null);
  const [review, setReview] = useState<string[] | null>(null);
  const [message, setMessage] = useState<{ action: Extract<NextAction, { kind: 'message' }>; body: string; source: 'ai' | 'rules'; where: string } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [payStep, setPayStep] = useState<NextStep | null>(null);

  // The message editor starts from the AI draft (top step) when there is one, else from the step's template.
  useEffect(() => setMessage(null), [data?.generatedAt]);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: nextStepKey(c.id) });
    void refreshCase();
  };

  const runAction = async (step: NextStep, a: NextAction) => {
    const key = `${step.code}:${a.id}`;
    if (a.kind === 'review') return setReview(a.documentIds);
    if (a.kind === 'package') return openPackage(c.id);
    if (a.kind === 'scroll') return scrollToSection(a.target);
    if (a.kind === 'link') return navigate(a.href);
    if (a.id === 'RECORD_PAYMENT') return setPayStep(step);
    if (a.kind === 'transition') return setConfirm({ step, action: a });
    if (a.kind === 'message') {
      const aiDraft = step === data?.steps[0] && ai.data?.draft ? ai.data.draft.body : null;
      return setMessage({ action: a, body: aiDraft ?? a.draft, source: aiDraft ? 'ai' : 'rules', where: step.code });
    }
    setBusy(key);
    try {
      if (a.kind === 'request') {
        const res = await runCall<{ requested: unknown[] }>(a.request);
        toast.success(t('caseNext.card.requested', { count: res.requested.length }));
      } else if (a.kind === 'task') {
        const res = await runCall<{ task: { number: number } }>(a.request);
        toast.success(t('caseNext.card.taskCreated', { key: `T-${String(res.task.number).padStart(4, '0')}` }));
        void qc.invalidateQueries({ queryKey: ['tasks'] });
      }
      refresh();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(null);
    }
  };

  const sendMessage = async () => {
    if (!message) return;
    setBusy('message');
    try {
      await runCall(message.action.request, { body: message.body.trim() });
      toast.success(t('caseNext.card.sent'));
      setMessage(null);
      refresh();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(null);
    }
  };

  const doTransition = async () => {
    if (!confirm) return;
    setBusy('transition');
    try {
      await runCall(confirm.action.request);
      toast.success(t('caseNext.card.done'));
      setConfirm(null);
      refresh();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(null);
    }
  };

  // The review panel lives outside the card's own loading state, so it never closes under the reviewer's hands.
  // Own Suspense boundary: the drawer's lazily loaded copy / parts must not suspend up to the route boundary, which
  // swapped the whole case page for its fallback for a moment and dropped the scroll position to the top.
  const drawer = review ? (
    <Suspense fallback={null}>
      <ReviewDrawer open onClose={() => setReview(null)} c={c} documentIds={review} onChanged={refresh} />
    </Suspense>
  ) : null;
  if (isLoading || !data) return drawer;
  const steps = data.steps;
  const visible = showAll ? [...steps, ...data.rest] : steps;
  // The AI draft can always be sent as a plain case message, also when the top step needs nothing from the client.
  const topHasMessage = !!steps[0]?.actions.some((a) => a.kind === 'message');
  const openAiDraft = () =>
    ai.data?.draft &&
    setMessage({
      action: { id: 'SEND_MESSAGE', kind: 'message', request: { method: 'POST', path: `/admin/cases/${c.id}/messages`, body: {} }, draft: ai.data.draft.body, locale: ai.data.draft.locale },
      body: ai.data.draft.body,
      source: 'ai',
      where: 'ai',
    });
  const editor = message && (
    <div className="mt-3 rounded-lg bg-card p-3 text-ink dark:bg-card">
      <label htmlFor="next-msg" className="label flex flex-wrap items-center justify-between gap-2">
        <span>{t('caseNext.card.draftTitle', { lang: t(`caseNext.card.lang.${message.action.locale}`) })}</span>
        <span className="text-[11px] font-normal text-muted">{message.source === 'ai' ? t('caseNext.card.draftAi') : t('caseNext.card.draftRules')}</span>
      </label>
      <textarea id="next-msg" className="input min-h-40 text-sm" value={message.body} onChange={(e) => setMessage({ ...message, body: e.target.value })} />
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-secondary btn-sm" onClick={() => setMessage(null)} disabled={busy === 'message'}>
          {t('admin.common.cancel')}
        </button>
        <button type="button" className="btn-primary btn-sm" disabled={busy === 'message' || !message.body.trim()} onClick={() => void sendMessage()}>
          {busy === 'message' ? <Spinner className="size-3.5" /> : <Send className="size-3.5" aria-hidden />} {t('caseNext.card.send')}
        </button>
      </div>
    </div>
  );

  const [top, ...others] = visible;
  const plan = top ? planActions(top) : null;
  const turn = top ? turnOf(top.code) : null;
  const actionLabel = (s: NextStep, a: NextAction) => t(`caseNext.actionFor.${s.code}.${a.id}`, { defaultValue: t(`caseNext.action.${a.id}`, { defaultValue: a.id }) });
  const button = (s: NextStep, a: NextAction, i: number, cls: string) => {
    const I = ICON[a.kind] ?? (a.id === 'OPEN_MESSAGES' ? MessageSquareText : ArrowRight);
    return (
      <button key={`${a.id}-${i}`} type="button" className={cls} disabled={!!busy} onClick={() => void runAction(s, a)}>
        {busy === `${s.code}:${a.id}` ? <Spinner className="size-3.5" /> : <I className="size-3.5" aria-hidden />}
        {actionLabel(s, a)}
      </button>
    );
  };
  const itemsLine = (s: NextStep) => (s.items.length > 0 ? `${s.items.slice(0, 5).map((x) => tr(x)).join(' · ')}${s.items.length > 5 ? ' …' : ''}` : null);
  const strip = <StageStrip stages={stages} status={c.status} visaType={c.visaType} />;

  return (
    <Panel title={t('caseNext.card.title')} icon={Compass} id="case-next-step" bodyClassName="p-4 sm:p-5">
      {!top || !plan || !turn ? (
        <div className="space-y-4">
          <p className="flex items-start gap-2 text-sm text-ink">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success-fg" aria-hidden />
            <span>
              {t('caseNext.card.nothing')}
              {ball && ball.side !== 'NONE' && <span className="text-muted"> {ballLine(ball)}</span>}
            </span>
          </p>
          {strip}
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <span className={clsx('rounded-md px-1.5 py-0.5 font-semibold', top.tone === 'urgent' ? 'bg-danger-bg text-danger-fg' : TURN_STYLE[turn])}>{t(`caseNext.turn.${turn}`)}</span>
              {data.typicalDays > 0 && <span className="text-muted">{t('caseNext.card.inStatus', { days: data.daysInStatus, typical: data.typicalDays })}</span>}
            </p>
            <p className="mt-2 text-base leading-snug font-semibold text-ink sm:text-lg">{ruleText(t, top)}</p>
            {itemsLine(top) && <p className="mt-1 text-sm text-muted">{itemsLine(top)}</p>}
            {(plan.primary || plan.secondary.length > 0) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {plan.primary && button(top, plan.primary, 0, 'btn-primary max-sm:w-full')}
                {plan.secondary.map((a, i) => button(top, a, i + 1, 'btn-secondary max-sm:w-full'))}
              </div>
            )}
            {message?.where === top.code && editor}
          </div>

          {strip}

          {/* AI explanation (optional) */}
          <div aria-live="polite" className="min-h-0 empty:hidden">
            {ai.isLoading ? (
              <p className="flex items-center gap-2 text-xs text-muted">
                <Loader2 className="size-3.5 animate-spin" aria-hidden /> {t('caseNext.card.aiLoading')}
              </p>
            ) : ai.data?.explanation ? (
              <div className="rounded-lg bg-sunken px-3 py-2.5 text-sm text-ink/85">
                <p className="flex items-start gap-2">
                  <Sparkles className="mt-0.5 size-3.5 shrink-0 text-link" aria-hidden />
                  <span>{ai.data.explanation}</span>
                </p>
                {ai.data.risk && (
                  <p className="mt-1.5 flex items-start gap-2 text-xs text-warning-fg dark:text-amber-300">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    <span>
                      <span className="font-semibold">{t('caseNext.card.risk')}:</span> {ai.data.risk}
                    </span>
                  </p>
                )}
                {ai.data.draft && !topHasMessage && message?.where !== 'ai' && (
                  <button type="button" className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-link hover:underline" onClick={openAiDraft}>
                    <MessageSquareText className="size-3.5" aria-hidden /> {t('caseNext.card.draftTitle', { lang: t(`caseNext.card.lang.${ai.data.draft.locale}`) })}
                  </button>
                )}
                {message?.where === 'ai' && editor}
              </div>
            ) : ai.data?.ai.status === 'skipped' && ai.data.ai.reason ? (
              <p className="text-[11px] text-muted">{t('caseNext.card.aiUnavailable', { reason: reasonText(t, ai.data.ai.reason) })}</p>
            ) : null}
          </div>

          {(others.length > 0 || data.rest.length > 0) && (
            <div className="border-t border-line pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-muted">{t('caseNext.card.others')}</h3>
                {data.rest.length > 0 && (
                  <button type="button" className="text-xs font-semibold text-link hover:underline" onClick={() => setShowAll((v) => !v)}>
                    {showAll ? t('caseNext.card.showLess') : t('caseNext.card.more', { count: data.rest.length })}
                  </button>
                )}
              </div>
              <ul className="divide-y divide-line">
                {others.map((s) => (
                  <li key={s.code} className="py-2.5 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                      <div className="min-w-0 flex-[1_1_18rem]">
                        <p className="flex items-start gap-2 text-sm text-ink">
                          <span className={clsx('mt-1.5 size-2 shrink-0 rounded-full', TONE_DOT[s.tone])} aria-hidden />
                          <span className="min-w-0">{ruleText(t, s)}</span>
                        </p>
                        {itemsLine(s) && <p className="mt-0.5 pl-4 text-xs text-muted">{itemsLine(s)}</p>}
                      </div>
                      <div className="flex flex-wrap gap-2 pl-4 sm:pl-0">{s.actions.map((a, i) => button(s, a, i, 'btn-secondary btn-sm'))}</div>
                    </div>
                    {message?.where === s.code && editor}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {drawer}
      {payStep && (
        <RecordPaymentDialog
          open
          caseId={c.id}
          onClose={() => setPayStep(null)}
          onDone={refresh}
          openCents={typeof payStep.params.amount === 'number' ? Math.round(payStep.params.amount * 100) : null}
          openCurrency={typeof payStep.params.currency === 'string' ? payStep.params.currency : null}
        />
      )}
      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={() => void doTransition()}
        title={t('caseNext.confirm.title')}
        tone="primary"
        loading={busy === 'transition'}
        confirmLabel={confirm ? t(`caseNext.action.${confirm.action.id}`) : undefined}
        message={confirm ? t(`caseNext.confirm.${confirm.action.id}`, { defaultValue: ruleText(t, confirm.step) }) : undefined}
      >
        {confirm?.action.note && <pre className="max-h-48 overflow-auto rounded-lg bg-sunken p-3 text-xs whitespace-pre-wrap">{confirm.action.note}</pre>}
      </ConfirmDialog>
    </Panel>
  );
};

export default NextStepCard;
