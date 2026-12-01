import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { hasMinRole } from '@/lib/types';
import { useCpError } from './api';

/**
 * "Mənim iş vaxtım": weekly office hours of a staff member (Asia/Baku) + blocked days / hours. Clients booking an office
 * visit (payment, originals …) get free times generated from this. Admins edit anyone and choose who receives the visits.
 * Server: /api/admin/availability (lib/officeAvailability).
 */
interface Interval {
  from: number;
  to: number;
}
interface Availability {
  userId: string;
  name?: string;
  custom: boolean;
  weekly: Record<string, Interval[]>;
  slotMinutes: number;
  slotChoices: number[];
  timeOff: { id: string; day: string; fromMin: number | null; toMin: number | null; note: string | null }[];
}
interface OfficeStaff {
  userIds: string[];
  effective: string[];
  staff: { id: string; firstName: string; lastName: string }[];
}

const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const toMin = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
const bakuToday = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Baku' }).format(new Date());
const DAYS = ['1', '2', '3', '4', '5', '6', '7'];

const key = (id: string) => ['office-availability', id] as const;

export default function MyOfficeHours() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const onError = useCpError('admin');
  const isAdmin = hasMinRole(user?.role, 'ADMIN');
  const [target, setTarget] = useState('me');
  const [weekly, setWeekly] = useState<Record<string, Interval[]>>({});
  const [slotMinutes, setSlotMinutes] = useState(30);
  const [blk, setBlk] = useState({ day: bakuToday(), from: '', to: '', note: '' });

  const avail = useQuery({ queryKey: key(target), queryFn: async () => (await api.get<Availability>(`/admin/availability/${target}`)).data });
  const office = useQuery({ queryKey: ['office-staff'], enabled: isAdmin, queryFn: async () => (await api.get<OfficeStaff>('/admin/availability/office-staff')).data });
  const [chosen, setChosen] = useState<string[]>([]);
  useEffect(() => {
    if (avail.data) {
      setWeekly(avail.data.weekly);
      setSlotMinutes(avail.data.slotMinutes);
    }
  }, [avail.data]);
  useEffect(() => {
    if (office.data) setChosen(office.data.userIds);
  }, [office.data]);

  const dayName = (d: string) => new Intl.DateTimeFormat(i18n.language, { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, Number(d))));
  const refresh = () => void qc.invalidateQueries({ queryKey: key(target) });

  const save = useMutation({
    mutationFn: () => api.put(`/admin/availability/${target}`, { weekly, slotMinutes }),
    onSuccess: () => {
      toast.success(t('cp.office.hours.saved'));
      refresh();
      void qc.invalidateQueries({ queryKey: ['office-staff'] });
    },
    onError,
  });
  const addBlock = useMutation({
    mutationFn: (b: { day: string; fromMin?: number; toMin?: number; note?: string }) => api.post(`/admin/availability/${target}/time-off`, b),
    onSuccess: refresh,
    onError,
  });
  const delBlock = useMutation({ mutationFn: (id: string) => api.delete(`/admin/availability/${target}/time-off/${id}`), onSuccess: refresh, onError });
  const saveStaff = useMutation({
    mutationFn: () => api.put('/admin/availability/office-staff', { userIds: chosen }),
    onSuccess: () => {
      toast.success(t('cp.office.hours.saved'));
      void qc.invalidateQueries({ queryKey: ['office-staff'] });
    },
    onError,
  });

  const setRange = (d: string, i: number, patch: Partial<Interval>) =>
    setWeekly((w) => ({ ...w, [d]: (w[d] ?? []).map((x, j) => (j === i ? { ...x, ...patch } : x)) }));
  const fmtBlock = (b: Availability['timeOff'][number]) => (b.fromMin == null || b.toMin == null ? t('cp.office.hours.wholeDay') : `${toTime(b.fromMin)}–${toTime(b.toMin)}`);

  return (
    <div className="space-y-6" data-testid="my-office-hours">
      <div>
        <h2 className="text-lg font-semibold text-ink">{t('cp.office.hours.title')}</h2>
        <p className="mt-1 text-sm text-muted">{t('cp.office.hours.subtitle')}</p>
      </div>

      {isAdmin && office.data && (
        <section className="card space-y-3 p-4">
          <h3 className="font-semibold text-ink">{t('cp.office.hours.whoTitle')}</h3>
          <p className="text-sm text-muted">{t('cp.office.hours.whoHint')}</p>
          <div className="flex flex-wrap gap-3">
            {office.data.staff.map((s) => (
              <label key={s.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={chosen.includes(s.id)} onChange={(e) => setChosen((c) => (e.target.checked ? [...c, s.id] : c.filter((x) => x !== s.id)))} />
                {`${s.firstName} ${s.lastName}`.trim()}
              </label>
            ))}
          </div>
          <button type="button" className="btn-primary btn-sm" disabled={saveStaff.isPending} onClick={() => saveStaff.mutate()}>
            {t('cp.office.hours.save')}
          </button>
          <label className="block pt-2">
            <span className="label">{t('cp.office.hours.editFor')}</span>
            <select className="input max-w-xs" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="me">{t('cp.office.hours.me')}</option>
              {office.data.staff
                .filter((s) => s.id !== user?.id)
                .map((s) => (
                  <option key={s.id} value={s.id}>{`${s.firstName} ${s.lastName}`.trim()}</option>
                ))}
            </select>
          </label>
        </section>
      )}

      <section className="card space-y-3 p-4">
        <h3 className="font-semibold text-ink">{t('cp.office.hours.weekTitle')}</h3>
        {!avail.data?.custom && <p className="text-xs text-muted">{t('cp.office.hours.defaultHint')}</p>}
        <ul className="space-y-2">
          {DAYS.map((d) => {
            const ranges = weekly[d] ?? [];
            const on = ranges.length > 0;
            return (
              <li key={d} className="flex flex-wrap items-center gap-3">
                <label className="flex w-40 items-center gap-2 text-sm font-semibold capitalize">
                  <input type="checkbox" checked={on} onChange={(e) => setWeekly((w) => ({ ...w, [d]: e.target.checked ? [{ from: 540, to: 1080 }] : [] }))} />
                  {dayName(d)}
                </label>
                {ranges.map((r, i) => (
                  <span key={i} className="flex items-center gap-1">
                    <input type="time" step={900} aria-label={t('cp.office.hours.from')} className="input w-28" value={toTime(r.from)} onChange={(e) => setRange(d, i, { from: toMin(e.target.value) })} />
                    <span>–</span>
                    <input type="time" step={900} aria-label={t('cp.office.hours.to')} className="input w-28" value={toTime(r.to)} onChange={(e) => setRange(d, i, { to: toMin(e.target.value) })} />
                    <button type="button" className="btn-ghost btn-sm" aria-label={t('cp.office.hours.remove')} onClick={() => setWeekly((w) => ({ ...w, [d]: (w[d] ?? []).filter((_, j) => j !== i) }))}>
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </span>
                ))}
                {on && ranges.length < 4 && (
                  <button type="button" className="btn-ghost btn-sm" onClick={() => setWeekly((w) => ({ ...w, [d]: [...(w[d] ?? []), { from: 840, to: 1080 }] }))}>
                    +
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <label className="block">
          <span className="label">{t('cp.office.hours.slotLength')}</span>
          <select className="input max-w-[10rem]" value={slotMinutes} onChange={(e) => setSlotMinutes(Number(e.target.value))}>
            {(avail.data?.slotChoices ?? [15, 20, 30, 45, 60]).map((m) => (
              <option key={m} value={m}>
                {t('cp.office.hours.minutes', { count: m })}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>
          {t('cp.office.hours.save')}
        </button>
      </section>

      <section className="card space-y-3 p-4">
        <h3 className="font-semibold text-ink">{t('cp.office.hours.busyTitle')}</h3>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-outline btn-sm" disabled={addBlock.isPending} onClick={() => addBlock.mutate({ day: bakuToday() })}>
            {t('cp.office.hours.busyToday')}
          </button>
        </div>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const ranged = blk.from && blk.to;
            if ((blk.from || blk.to) && !ranged) return toast.error(t('cp.office.hours.rangeNeeded'));
            addBlock.mutate({ day: blk.day, ...(ranged ? { fromMin: toMin(blk.from), toMin: toMin(blk.to) } : {}), ...(blk.note ? { note: blk.note } : {}) });
          }}
        >
          <label>
            <span className="label">{t('cp.office.hours.day')}</span>
            <input type="date" className="input" required value={blk.day} onChange={(e) => setBlk({ ...blk, day: e.target.value })} />
          </label>
          <label>
            <span className="label">{t('cp.office.hours.from')}</span>
            <input type="time" className="input w-28" value={blk.from} onChange={(e) => setBlk({ ...blk, from: e.target.value })} />
          </label>
          <label>
            <span className="label">{t('cp.office.hours.to')}</span>
            <input type="time" className="input w-28" value={blk.to} onChange={(e) => setBlk({ ...blk, to: e.target.value })} />
          </label>
          <label className="min-w-40 flex-1">
            <span className="label">{t('cp.office.hours.note')}</span>
            <input className="input" maxLength={200} value={blk.note} onChange={(e) => setBlk({ ...blk, note: e.target.value })} />
          </label>
          <button type="submit" className="btn-primary btn-sm" disabled={addBlock.isPending}>
            {t('cp.office.hours.busyAdd')}
          </button>
        </form>
        <p className="text-xs text-muted">{t('cp.office.hours.busyHint')}</p>
        {avail.data?.timeOff.length ? (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {avail.data.timeOff.map((b) => (
              <li key={b.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="font-semibold tabular-nums">{b.day}</span>
                <span className="text-muted">{fmtBlock(b)}</span>
                {b.note && <span className="min-w-0 flex-1 truncate text-muted">{b.note}</span>}
                <button type="button" className="btn-ghost btn-sm ml-auto" aria-label={t('cp.office.hours.remove')} onClick={() => delBlock.mutate(b.id)}>
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">{t('cp.office.hours.noBusy')}</p>
        )}
      </section>
    </div>
  );
}
