import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { MonitorPlay } from 'lucide-react';
import { api, errorCode } from '@/lib/api';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { registerCopy } from '@/i18n';
import { pagesScreenHelp } from '@/i18n/pagesScreenHelp';
import { useBrand } from '@/lib/brand';
import { useRealtime } from '@/lib/realtime';
import { usePageTitle } from '@/lib/usePageTitle';
import { CONNECT_TIMEOUT_MS, CandidateBuffer, ICE_SERVERS, candidatePayload, linkState, parseRelay, type SignalType } from '@/lib/screenHelp/signal';

registerCopy(pagesScreenHelp);

/** Admin → Ekran yardımı (/admin/screen-help): waiting "Ekranımı göstər" requests inside the staff member's case scope; join and watch (view only, never recorded). */
interface Item {
  id: string;
  status: string;
  firstName: string;
  lastInitial: string;
  createdAt: string;
}
interface Data {
  waiting: Item[];
  active: Item[];
}
const BASE = '/admin/screen-help';
type View = 'waiting' | 'connecting' | 'live' | 'blocked' | 'ended';

const Viewer = ({ item, onClose }: { item: Item; onClose: () => void }) => {
  const { t } = useTranslation();
  const { phone } = useBrand();
  const video = useRef<HTMLVideoElement>(null);
  const pc = useRef<RTCPeerConnection | null>(null);
  const buffer = useRef<CandidateBuffer<RTCIceCandidateInit> | null>(null);
  const timer = useRef(0);
  const [view, setView] = useState<View>('waiting');

  const post = useCallback(async (type: SignalType, data?: Record<string, unknown>) => {
    await api.post(`${BASE}/${item.id}/signal`, { type, data });
  }, [item.id]);

  const close = useCallback(() => {
    window.clearTimeout(timer.current);
    pc.current?.close();
    pc.current = null;
    buffer.current = null;
    if (video.current) video.current.srcObject = null;
  }, []);

  const end = async () => {
    close();
    await api.post(`${BASE}/${item.id}/end`).catch(() => undefined);
    onClose();
  };

  useEffect(() => close, [close]);

  useRealtime('help.signal', (p) => {
    const m = parseRelay(p, item.id);
    if (!m) return;
    if (m.type === 'end') {
      close();
      setView('ended');
    } else if (m.type === 'offer' && m.data) {
      close(); // a new offer (the client shared again): start over
      setView('connecting');
      const conn = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pc.current = conn;
      buffer.current = new CandidateBuffer<RTCIceCandidateInit>((c) => conn.addIceCandidate(c).catch(() => undefined));
      conn.ontrack = (e) => {
        if (video.current && e.streams[0]) video.current.srcObject = e.streams[0];
      };
      conn.onicecandidate = (e) => {
        const c = candidatePayload(e.candidate);
        if (c) void post('candidate', c).catch(() => undefined);
      };
      conn.onconnectionstatechange = () => {
        const s = linkState(conn.connectionState);
        if (s === 'connected') {
          window.clearTimeout(timer.current);
          setView('live');
        } else if (s === 'blocked') setView('blocked');
      };
      timer.current = window.setTimeout(() => {
        if (conn.connectionState !== 'connected') setView('blocked');
      }, CONNECT_TIMEOUT_MS);
      void (async () => {
        try {
          await conn.setRemoteDescription({ type: 'offer', sdp: String(m.data!.sdp) });
          buffer.current?.open();
          await conn.setLocalDescription(await conn.createAnswer());
          await post('answer', { type: 'answer', sdp: conn.localDescription?.sdp ?? '' });
        } catch {
          setView('blocked');
        }
      })();
    } else if (m.type === 'candidate' && m.data?.candidate) buffer.current?.push(m.data as unknown as RTCIceCandidateInit);
  });

  return (
    <Card title={`${item.firstName} ${item.lastInitial}.`} subtitle={t('adminScreenHelp.viewOnly')} actions={<Button variant="danger" size="sm" onClick={() => void end()}>{t('adminScreenHelp.end')}</Button>}>
      <div className="relative overflow-hidden rounded-xl bg-black">
        {/* View only: no controls, no recording; a plain <video> of the incoming stream. */}
        <video ref={video} autoPlay playsInline muted aria-label={t('adminScreenHelp.title')} className="aspect-video w-full object-contain" />
        {view !== 'live' && (
          <p role="status" className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-white/90">
            {view === 'waiting' && t('adminScreenHelp.waitingVideo')}
            {view === 'connecting' && t('adminScreenHelp.connecting')}
            {view === 'blocked' && t('adminScreenHelp.blocked', { phone })}
            {view === 'ended' && t('adminScreenHelp.ended')}
          </p>
        )}
      </div>
    </Card>
  );
};

const AdminScreenHelp = () => {
  const { t } = useTranslation();
  usePageTitle(t('adminScreenHelp.title'));
  const qc = useQueryClient();
  const [viewing, setViewing] = useState<Item | null>(null);
  const q = useQuery({ queryKey: ['admin-screen-help'], refetchInterval: 6_000, queryFn: async () => (await api.get<Data>(BASE)).data });
  useRealtime('help.session', () => void qc.invalidateQueries({ queryKey: ['admin-screen-help'] }));
  const join = useMutation({
    mutationFn: async (item: Item) => {
      await api.post(`${BASE}/${item.id}/join`);
      return item;
    },
    onSuccess: (item) => setViewing(item),
    onError: (e: unknown) => {
      toast.error(errorCode(e) === 'SESSION_NOT_WAITING' ? t('adminScreenHelp.full') : t('adminScreenHelp.failed'));
      void qc.invalidateQueries({ queryKey: ['admin-screen-help'] });
    },
  });
  const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Baku' });
  const waiting = q.data?.waiting ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title={t('adminScreenHelp.title')} subtitle={t('adminScreenHelp.intro')} />
      {viewing && (
        <Viewer
          item={viewing}
          onClose={() => {
            setViewing(null);
            void qc.invalidateQueries({ queryKey: ['admin-screen-help'] });
          }}
        />
      )}
      <Card title={t('adminScreenHelp.waitingTitle')}>
        {waiting.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted">{t('adminScreenHelp.empty')}</p>
        ) : (
          <ul className="divide-y divide-line">
            {waiting.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-3">
                  <MonitorPlay className="size-5 text-muted" aria-hidden />
                  <span className="font-medium">
                    {i.firstName} {i.lastInitial}.
                  </span>
                  <Badge tone="warning">{t('adminScreenHelp.since', { time: time(i.createdAt) })}</Badge>
                </div>
                <Button size="sm" onClick={() => join.mutate(i)} loading={join.isPending && join.variables?.id === i.id} disabled={!!viewing}>
                  {t('adminScreenHelp.join')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
};

export default AdminScreenHelp;
