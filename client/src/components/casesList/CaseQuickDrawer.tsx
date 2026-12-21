import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppointmentWhen } from '@/components/appointment/AppointmentWhen'; // date + time + countdown
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import clsx from 'clsx';
import { ArrowUpRight, Ban, CalendarClock, ChevronDown, ChevronUp, Compass, FileText, Mail, MessageSquare, MoreHorizontal, Phone, Send, UserRound } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useL10n } from '@/lib/l10n';
import { DELAY_TEXT, delayTone } from '@/lib/caseDelay';
import { FINAL } from '@/lib/caseStatus';
import { registerCopy } from '@/i18n';
import { pagesCasesList } from '@/i18n/pagesCasesList';
import { pagesAdminUx } from '@/i18n/pagesAdminUx';
import { releaseSoon, useAttachments, type Attachment } from '@/components/messaging/attachments';
import { AttachArea, AttachButton, useAttachPanel } from '@/components/messaging/AttachBar';
import { MessageFiles } from '@/components/messaging/MessageFiles';
import { ClientAvatar } from '@/components/ui/ClientAvatar';
import { Drawer } from '@/components/ui/Drawer';
import { IconButton } from '@/components/ui/Button';
import { Menu } from '@/components/ui/Menu';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorBlock } from '@/components/admin/ui';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { fmtDateTime, fmtRelative, fullName, toastError } from '@/components/admin/labels';
import type { AdminCaseListItem } from '@/components/admin/types';
import { caseKey, type CaseDetailResponse } from '@/components/admin/case/shared';
import { ActionPanel } from '@/components/admin/case/ActionPanel';
import { StageStrip } from '@/components/admin/case/WorkflowStepper'; // the client's eight stages
import { fetchNextStep, nextStepKey } from '@/components/caseNext/api';
import { AppointmentEditButton } from '@/components/admin/case/AppointmentForm';
import { useStaffOptions } from '@/components/inline/CaseInlineCells';
import { NextStepChip } from '@/components/caseNext/NextStepChip';
import { PartnerChip } from '@/components/partners/CasesPartnerTools';
import { BallChip } from '@/components/clientProcess/Ball';
import { PresenceAvatars } from '@/components/presence/PresenceAvatars';
import { usePresence } from '@/components/presence/usePresence';
import { useCannedComposer } from '@/components/staffDesk/CannedReplies';
import { AssignHint } from '@/components/staffDesk/AssignHint';
import { clientHref } from '@/components/staffDesk/api';

const CancelCaseDialog = lazy(() => import('@/components/admin/case/CancelCaseDialog'));

registerCopy(pagesCasesList);
registerCopy(pagesAdminUx);

const Section = ({ title, icon: Icon, action, children, className }: { title: string; icon?: typeof FileText; action?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={clsx('rounded-xl border border-line bg-card p-4', className)}>
    <div className="mb-2.5 flex items-center justify-between gap-2">
      <h3 className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted uppercase">
        {Icon && <Icon className="size-3.5" aria-hidden />} {title}
      </h3>
      {action}
    </div>
    {children}
  </section>
);

const linkClass = 'text-xs font-semibold text-link hover:underline';

/**
 * Preview of a case in a right-side drawer (cases list, ?open=<id>): next step, status and the client's eight stages,
 * documents summary, last messages with a reply box, owner, appointment, the workflow step form, contact; the full page
 * ("Müraciəti aç") is one click away and the list stays where it was. Cancelling the case: "…" menu.
 * Uses the same query as the case page, so opening the full page afterwards is instant.
 */
export const CaseQuickDrawer = ({
  id,
  row,
  onClose,
  onPrev,
  onNext,
  autoFocusReply = false,
}: {
  id: string | null;
  /** Focus the reply box once the case is loaded ("Mesaj yaz" row action). */
  autoFocusReply?: boolean;
  row?: AdminCaseListItem;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
}) => {
  const { t } = useTranslation();
  const { tr } = useL10n();
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: caseKey(id ?? ''),
    queryFn: async () => (await api.get<CaseDetailResponse>(`/admin/cases/${id}`)).data,
    enabled: !!id,
    staleTime: 30_000,
    refetchOnWindowFocus: true, // the client may have signed meanwhile
  });
  // Opened by link for a case that is not on this page of the list: the row (with its next step) is missing.
  const { data: fetchedStep } = useQuery({ queryKey: nextStepKey(id ?? ''), queryFn: () => fetchNextStep(id!), enabled: !!id && !row, staleTime: 30_000 });
  const [cancelling, setCancelling] = useState(false);
  const presence = usePresence('case', id, { enabled: !!id });
  const { data: staff } = useStaffOptions();
  const c = data?.case;
  const stats = data?.stats;
  const [reply, setReply] = useState('');
  const replyRef = useRef<HTMLTextAreaElement>(null);
  const canned = useCannedComposer({ value: reply, setValue: setReply, ref: replyRef, context: { caseId: id ?? undefined } }); // "/" canned replies
  const { user } = useAuth();
  const att = useAttachments({ caseId: id ?? '', base: '/admin/cases', meId: user?.id ?? '' });
  const attachPanel = useAttachPanel();
  const canSend = (!!reply.trim() || att.ready) && !att.blocked;
  const { clear: clearFiles } = att;
  const { setOpen: setAttachOpen } = attachPanel;
  useEffect(() => {
    setReply('');
    setAttachOpen(false);
    return clearFiles; // another case or closed: unsent files are dropped with the text
  }, [id, clearFiles, setAttachOpen]);
  const loaded = !!data;
  useEffect(() => {
    if (!autoFocusReply || !loaded) return;
    const h = window.setTimeout(() => replyRef.current?.focus(), 320); // after the slide-in
    return () => window.clearTimeout(h);
  }, [autoFocusReply, loaded, id]);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: caseKey(id ?? '') });
    void qc.invalidateQueries({ queryKey: ['admin-cases'] });
    void qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
  };
  const assign = useMutation({
    mutationFn: async (staffId: string | null) => api.patch(`/admin/cases/${id}`, { assignedStaffId: staffId }),
    onSuccess: (_r, staffId) => {
      const s = staff?.find((x) => x.id === staffId);
      toast.success(s ? t('cl.drawer.assigneeSaved', { name: fullName(s) }) : t('cl.drawer.unassignedSaved'));
      refresh();
    },
    onError: (err) => toastError(err),
  });
  const send = useMutation({
    mutationFn: async ({ body, files }: { body: string; files: Attachment[] }) => api.post(`/admin/cases/${id}/messages`, { body, fileIds: files.map((a) => a.info!.id) }),
    onSuccess: (_r, { files }) => {
      releaseSoon(files);
      setReply('');
      toast.success(t('cl.drawer.sent'));
      refresh();
    },
    onError: (err, { files }) => {
      att.restore(files);
      toastError(err);
    },
  });
  const submitReply = () => {
    if (canSend && !send.isPending) send.mutate({ body: reply.trim(), files: att.take() });
  };

  // The last three, oldest first (as in a chat).
  const lastMessages = c ? [...c.messages].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(-3) : [];
  const top = fetchedStep?.steps[0];
  const nextStep = row ? row.nextStep : top ? { code: top.code, tone: top.tone, params: top.params, more: (fetchedStep?.total ?? 1) - 1 } : null;
  const number = c?.number ?? row?.number ?? '';
  const name = c ? fullName(c.client) : row ? fullName(row.client) : '';
  const full = `/admin/cases/${id}`;
  const docs = stats?.documents;
  const delay = c && stats ? delayTone({ status: c.status, daysInStatus: stats.daysInStatus, typicalDays: stats.typicalDays, appointmentAt: c.appointmentAt }) : 'neutral';
  const pct = docs && docs.requiredTotal > 0 ? Math.round((docs.requiredAccepted / docs.requiredTotal) * 100) : null;

  return (
    <Drawer
      open={!!id}
      onClose={onClose}
      width="lg"
      title={
        <span className="flex min-w-0 items-center gap-2">
          <span className="code-id shrink-0 text-sm font-semibold text-link">{number}</span>
          {(c ?? row) && <ClientAvatar client={(c ?? row)!.client} size="sm" className="max-sm:hidden!" />}
          <span className="truncate">{name || <Skeleton className="h-4 w-40" />}</span>
          {(c ?? row) && <PartnerChip c={(c ?? row)!} className="hidden sm:inline-flex" />}
        </span>
      }
      description={c ? [c.profession, c.visaCategory ? `${c.visaCategory.visaLabel} · ${tr(c.visaCategory.title)}` : null].filter(Boolean).join(' · ') : row?.profession}
      headerActions={
        <>
          <PresenceAvatars viewers={presence.others} max={3} className="mr-1 hidden sm:flex" />
          {onPrev && <IconButton icon={ChevronUp} label={t('cl.drawer.prev')} onClick={onPrev} size="sm" />}
          {onNext && <IconButton icon={ChevronDown} label={t('cl.drawer.next')} onClick={onNext} size="sm" />}
          {c && (
            <Menu
              label={t('cl.drawer.quick')}
              widthClassName="min-w-56"
              trigger={<IconButton icon={MoreHorizontal} label={t('cl.drawer.quick')} size="sm" />}
              items={[
                { label: t('cl.drawer.toDocuments'), icon: FileText, to: `${full}?tab=documents` },
                { label: t('sd.c360.open'), icon: UserRound, to: clientHref(c.client.id) },
                ...(!FINAL.includes(c.status) ? ['separator' as const, { label: t('admin.case.action.cancelCase'), icon: Ban, danger: true, onSelect: () => setCancelling(true) }] : []),
              ]}
            />
          )}
        </>
      }
      bodyClassName="space-y-4 bg-surface/40"
      footer={
        <>
          <Link to={`${full}?tab=documents`} className="btn-secondary btn-sm">
            <FileText className="size-3.5" aria-hidden /> {t('cl.drawer.toDocuments')}
          </Link>
          <Link to={full} className="btn-primary btn-sm">
            <ArrowUpRight className="size-3.5" aria-hidden /> {t('cl.drawer.openFull')}
          </Link>
        </>
      }
    >
      {isLoading ? (
        <div className="space-y-4" aria-busy>
          <Skeleton className="h-20 w-full" rounded="xl" />
          <Skeleton className="h-28 w-full" rounded="xl" />
          <Skeleton className="h-36 w-full" rounded="xl" />
        </div>
      ) : error || !c || !stats ? (
        <ErrorBlock error={error} onRetry={() => refetch()} />
      ) : (
        <>
          {presence.editors.length > 0 && (
            <p role="status" className="rounded-lg border border-warning-border bg-warning-bg px-3 py-2 text-xs text-warning-fg">
              {t('ux.presence.banner', {
                name: `${presence.editors[0].firstName} ${presence.editors[0].lastName}`.trim(),
                section: t(`ux.presence.sections.${presence.editors[0].editing}`, { defaultValue: t('ux.presence.sections.generic') }),
              })}
            </p>
          )}

          {/* Next step, then status + stages */}
          {(nextStep || row?.ballInCourt) && (
            <Section title={t('cl.drawer.nextStep')} icon={Compass}>
              <div className="flex flex-wrap items-center gap-2">
                {nextStep && <NextStepChip step={nextStep} className="!text-xs" />}
                {row?.ballInCourt && <BallChip ball={row.ballInCourt} />}
              </div>
            </Section>
          )}
          <Section title={t('cl.drawer.status')}>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={c.status} />
              <span className={clsx('text-xs tabular-nums', DELAY_TEXT[delay] || 'text-muted')}>
                {t('cl.drawer.inStatus', { count: stats.daysInStatus })}
              </span>
            </div>
            <StageStrip stages={stats.stages} status={c.status} visaType={c.visaType} className="mt-3" />
          </Section>

          {/* Documents */}
          <Section
            title={t('cl.drawer.documents')}
            icon={FileText}
            action={
              <Link to={`${full}?tab=documents`} className={linkClass}>
                {t('cl.drawer.toDocuments')}
              </Link>
            }
          >
            {docs && docs.total === 0 && docs.requiredTotal === 0 ? (
              <p className="text-sm text-muted">{t('cl.drawer.noDocs')}</p>
            ) : (
              docs && (
                <>
                  {pct !== null && (
                    <>
                      <p className="text-sm text-ink">{t('cl.drawer.required', { done: docs.requiredAccepted, total: docs.requiredTotal })}</p>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t('cl.drawer.documents')}>
                        <span className={clsx('block h-full rounded-full', pct === 100 ? 'bg-success' : 'bg-primary')} style={{ width: `${pct}%` }} />
                      </div>
                    </>
                  )}
                  <p className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                    {docs.pending > 0 && <span className="rounded-md bg-warning-bg px-1.5 py-0.5 text-warning-fg">{t('cl.drawer.pending', { count: docs.pending })}</span>}
                    {docs.accepted > 0 && <span className="rounded-md bg-success-bg px-1.5 py-0.5 text-success-fg">{t('cl.drawer.accepted', { count: docs.accepted })}</span>}
                    {docs.rejected > 0 && <span className="rounded-md bg-danger-bg px-1.5 py-0.5 text-danger-fg">{t('cl.drawer.rejected', { count: docs.rejected })}</span>}
                  </p>
                </>
              )
            )}
          </Section>

          {/* Last messages + reply */}
          <Section
            title={t('cl.drawer.lastMessage')}
            icon={MessageSquare}
            action={
              <Link to={`${full}#case-messages`} className={linkClass}>
                {t('cl.drawer.allMessages')}
              </Link>
            }
          >
            {lastMessages.length ? (
              <ul className="space-y-2">
                {lastMessages.map((last, i) => (
                  <li key={last.id} className="rounded-lg bg-sunken/70 px-3 py-2.5">
                    <p className="flex flex-wrap items-center gap-x-2 text-[11px] text-muted">
                      <span className="font-semibold text-ink/80">{last.author.role === 'CLIENT' ? t('cl.drawer.fromClient') : t('cl.drawer.fromStaff')}</span>
                      <span>{fullName(last.author)}</span>
                      <span title={fmtDateTime(last.createdAt)}>· {fmtRelative(last.createdAt)}</span>
                      {i === lastMessages.length - 1 && stats.messages.awaitingStaffReply && <span className="rounded bg-danger-bg px-1.5 font-semibold text-danger-fg">{t('cl.drawer.awaitingReply')}</span>}
                    </p>
                    {last.body && <p className="mt-1 line-clamp-3 text-sm whitespace-pre-line text-ink">{last.body}</p>}
                    {!!last.files?.length && (
                      <div className="mt-1.5 text-ink">
                        <MessageFiles files={last.files} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">{t('cl.drawer.noMessages')}</p>
            )}
            <AttachArea panel={attachPanel} att={att} className="mt-3" hint={t('chatFiles.staffHint')} onAdded={() => replyRef.current?.focus({ preventScroll: true })} />
            <form
              className="mt-3 flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                submitReply();
              }}
            >
              <AttachButton panel={attachPanel} />
              <label className="relative min-w-0 flex-1">
                <span className="sr-only">{t('cl.drawer.replyLabel')}</span>
                {canned.popover}
                <textarea
                  ref={replyRef}
                  rows={2}
                  maxLength={4000}
                  className="input min-h-10 resize-y py-2 text-sm"
                  placeholder={t('cl.drawer.reply')}
                  value={reply}
                  {...canned.aria}
                  onChange={(e) => {
                    setReply(e.target.value);
                    canned.onInput(e.currentTarget);
                  }}
                  onClick={(e) => canned.onInput(e.currentTarget)}
                  onKeyDown={(e) => {
                    if (canned.onKeyDown(e)) return;
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      submitReply();
                    }
                  }}
                />
              </label>
              <IconButton type="submit" icon={Send} label={t('cl.drawer.send')} variant="primary" loading={send.isPending} disabled={!canSend} />
            </form>
          </Section>

          <div className="grid gap-3 sm:grid-cols-2">
            <Section title={t('cl.drawer.assignee')} icon={UserRound}>
              <select
                className="input min-h-10 py-1.5 text-sm sm:min-h-9"
                aria-label={t('cl.drawer.assignee')}
                value={c.assignedStaff?.id ?? ''}
                disabled={assign.isPending}
                onChange={(e) => assign.mutate(e.target.value || null)}
              >
                <option value="">{t('ux.inline.unassigned')}</option>
                {(staff ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {fullName(s)}
                  </option>
                ))}
              </select>
              <AssignHint caseId={c.id} currentId={c.assignedStaff?.id ?? null} disabled={assign.isPending} onPick={(sid) => assign.mutate(sid)} />
            </Section>

            <Section title={t('cl.drawer.appointment')} icon={CalendarClock} action={<AppointmentEditButton c={c} />}>
              {c.appointmentAt ? (
                <p className="text-sm">
                  <AppointmentWhen at={c.appointmentAt} tz={c.appointmentTz} className="text-ink" />
                  {c.appointmentPlace && <span className="mt-0.5 block text-xs text-muted">{c.appointmentPlace}</span>}
                </p>
              ) : (
                <p className="text-sm text-muted">{t('cl.drawer.noAppointment')}</p>
              )}
            </Section>
          </div>

          {/* Workflow step (status change): the same form as on the case page */}
          <ActionPanel c={c} quickContracts />

          <Section
            title={t('cl.drawer.contact')}
            action={
              <Link to={clientHref(c.client.id)} className={linkClass}>
                {t('sd.c360.open')}
              </Link>
            }
          >
            <p className="flex flex-col gap-1 text-sm">
              <a href={`mailto:${c.client.email}`} className="inline-flex min-w-0 items-center gap-1.5 text-link hover:underline">
                <Mail className="size-3.5 shrink-0" aria-hidden /> <span className="truncate">{c.client.email}</span>
              </a>
              {c.client.phone && (
                <a href={`tel:${c.client.phone}`} className="inline-flex items-center gap-1.5 text-link hover:underline">
                  <Phone className="size-3.5 shrink-0" aria-hidden /> {c.client.phone}
                </a>
              )}
            </p>
          </Section>
        </>
      )}
      {cancelling && c && (
        <Suspense fallback={null}>
          <CancelCaseDialog caseId={c.id} open onClose={() => setCancelling(false)} onDone={refresh} />
        </Suspense>
      )}
    </Drawer>
  );
};
