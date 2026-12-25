import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { MonitorUp, PhoneCall } from 'lucide-react';
import { api, errorCode } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { registerCopy } from '@/i18n';
import { pagesScreenHelp } from '@/i18n/pagesScreenHelp';
import { useBrand } from '@/lib/brand';
import { useRealtime } from '@/lib/realtime';
import { CONNECT_TIMEOUT_MS, CandidateBuffer, ICE_SERVERS, candidatePayload, linkState, parseRelay, screenShareSupported, type SignalType } from '@/lib/screenHelp/signal';

registerCopy(pagesScreenHelp);

const BASE = '/account/help-sessions';
type Phase = 'idle' | 'consent' | 'waiting' | 'joined' | 'connecting' | 'sharing' | 'ended' | 'blocked';

/**
 * "Ekranımı göstər": the client asks staff to look at their screen. Consent first, then the request waits for a staff member;
 * only after staff joined and the client pressed "Ekranı seç və paylaş" does the browser ask for a screen (getDisplayMedia).
 * One-way video over WebRTC (free STUN, no TURN); never recorded. Shown only after mount, in browsers that can capture a
 * screen, and not in automated browsers (so server render and visual baselines do not change).
 */
export function ShareScreenCard({ caseId }: { caseId?: string }) {
  const { t } = useTranslation();
  const { phone } = useBrand();
  const [show, setShow] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [busy, setBusy] = useState(false);
  const sid = useRef<string | null>(null);
  const pc = useRef<RTCPeerConnection | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const buffer = useRef<CandidateBuffer<RTCIceCandidateInit> | null>(null);
  const timer = useRef(0);

  useEffect(() => {
    setShow(screenShareSupported() && !navigator.webdriver);
  }, []);

  const post = useCallback(async (type: SignalType, data?: Record<string, unknown>) => {
    if (!sid.current) return;
    await api.post(`${BASE}/${sid.current}/signal`, { type, data });
  }, []);

  const teardown = useCallback(() => {
    window.clearTimeout(timer.current);
    stream.current?.getTracks().forEach((tr) => tr.stop());
    stream.current = null;
    pc.current?.close();
    pc.current = null;
    buffer.current = null;
  }, []);

  const finish = useCallback(
    (next: Phase) => {
      teardown();
      sid.current = null;
      setPhase(next);
    },
    [teardown],
  );

  /** Ends the session on the server too (best effort), then shows the end message. */
  const stop = useCallback(
    async (next: Phase = 'ended') => {
      const id = sid.current;
      finish(next);
      if (id) await api.post(`${BASE}/${id}/end`).catch(() => undefined);
    },
    [finish],
  );

  // Page opened again with a session still open: pick it up.
  useEffect(() => {
    if (!show) return;
    void api.get<{ session: { id: string; status: string } | null }>(`${BASE}/current`).then(({ data }) => {
      if (data.session) {
        sid.current = data.session.id;
        setPhase(data.session.status === 'ACTIVE' ? 'joined' : 'waiting');
      }
    }).catch(() => undefined);
  }, [show]);

  // While waiting, ask now and then (the realtime stream may be down); a closed / expired request returns to the start.
  useEffect(() => {
    if (phase !== 'waiting') return;
    const id = window.setInterval(() => {
      void api.get<{ session: { id: string; status: string } | null }>(`${BASE}/current`).then(({ data }) => {
        if (!data.session) {
          finish('idle');
          toast.message(t('screenHelp.expired'));
        } else if (data.session.status === 'ACTIVE') setPhase('joined');
      }).catch(() => undefined);
    }, 6000);
    return () => window.clearInterval(id);
  }, [phase, finish, t]);

  useEffect(
    () => () => {
      const id = sid.current;
      teardown();
      if (id) void api.post(`${BASE}/${id}/end`).catch(() => undefined);
    },
    [teardown],
  );

  useRealtime('help.session', (p) => {
    if (p.id === sid.current && p.status === 'ACTIVE') setPhase('joined');
  });
  useRealtime('help.signal', (p) => {
    const m = parseRelay(p, sid.current);
    if (!m) return;
    if (m.type === 'end') {
      finish('ended');
      if (m.reason === 'EXPIRED') toast.message(t('screenHelp.expired'));
    } else if (m.type === 'answer' && pc.current && m.data) {
      void pc.current
        .setRemoteDescription({ type: 'answer', sdp: String(m.data.sdp) })
        .then(() => buffer.current?.open())
        .catch(() => setPhase('blocked'));
    } else if (m.type === 'candidate' && m.data?.candidate) buffer.current?.push(m.data as unknown as RTCIceCandidateInit);
  });

  const request = async () => {
    setBusy(true);
    try {
      const { data } = await api.post<{ session: { id: string; status: string } }>(BASE, caseId ? { caseId } : {});
      sid.current = data.session.id;
      setPhase(data.session.status === 'ACTIVE' ? 'joined' : 'waiting');
    } catch (e) {
      const code = errorCode(e);
      toast.error(code === 'IMPERSONATION_READ_ONLY' ? t('screenHelp.readOnly') : t('screenHelp.failed', { phone }));
      setPhase('idle');
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    let media: MediaStream;
    try {
      media = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    } catch {
      toast.message(t('screenHelp.denied'));
      return;
    }
    stream.current = media;
    setPhase('connecting');
    try {
      const conn = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pc.current = conn;
      buffer.current = new CandidateBuffer<RTCIceCandidateInit>((c) => conn.addIceCandidate(c).catch(() => undefined));
      media.getTracks().forEach((tr) => conn.addTrack(tr, media));
      media.getVideoTracks()[0]?.addEventListener('ended', () => void stop()); // stopped with the browser's own "Stop sharing" bar
      conn.onicecandidate = (e) => {
        const c = candidatePayload(e.candidate);
        if (c) void post('candidate', c).catch(() => undefined);
      };
      conn.onconnectionstatechange = () => {
        const s = linkState(conn.connectionState);
        if (s === 'connected') {
          window.clearTimeout(timer.current);
          setPhase('sharing');
        } else if (s === 'blocked') void stop('blocked');
      };
      timer.current = window.setTimeout(() => {
        if (conn.connectionState !== 'connected') void stop('blocked');
      }, CONNECT_TIMEOUT_MS);
      await conn.setLocalDescription(await conn.createOffer());
      await post('offer', { type: 'offer', sdp: conn.localDescription?.sdp ?? '' });
    } catch {
      toast.error(t('screenHelp.failed', { phone }));
      void stop('blocked');
    }
  };

  if (!show) return null;
  const active = phase === 'connecting' || phase === 'sharing';

  // Collapsed: one compact row (icon, one line of help, the button). The consent and the status open only after the click.
  if (phase === 'idle' || phase === 'ended' || phase === 'blocked') {
    return (
      <div className="rounded-xl border border-line bg-card px-3.5 py-2.5 shadow-[var(--tv-shadow-card)]" data-testid="share-screen-compact">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <MonitorUp className="size-4 shrink-0 text-link" aria-hidden />
          <p className="min-w-0 flex-1 basis-56 text-sm text-muted">
            <span className="font-semibold text-ink">{t('screenHelp.title')}</span> · {t('screenHelp.short')}
          </p>
          <Button size="sm" variant="secondary" icon={MonitorUp} onClick={() => setPhase('consent')}>
            {t('screenHelp.start')}
          </Button>
        </div>
        {phase === 'ended' && (
          <p role="status" className="mt-2 text-sm font-medium text-ink">
            {t('screenHelp.ended')}
          </p>
        )}
        {phase === 'blocked' && (
          <p role="alert" className="mt-2 flex items-start gap-2 text-sm text-danger-fg">
            <PhoneCall className="mt-0.5 size-4 shrink-0" aria-hidden /> {t('screenHelp.blocked', { phone })}
          </p>
        )}
      </div>
    );
  }

  return (
    <Card title={t('screenHelp.title')}>
      <div className="space-y-3">
        {phase === 'consent' && (
          <div role="group" aria-labelledby="screen-help-consent" className="space-y-3">
            <h3 id="screen-help-consent" className="font-semibold">{t('screenHelp.consentTitle')}</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
              {(t('screenHelp.consent', { returnObjects: true }) as string[]).map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
            <p className="text-sm text-muted">{t('screenHelp.privacy')}</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void request()} loading={busy}>
                {t('screenHelp.consentBtn')}
              </Button>
              <Button variant="ghost" onClick={() => setPhase('idle')}>
                {t('screenHelp.cancel')}
              </Button>
            </div>
          </div>
        )}
        {phase === 'waiting' && (
          <div className="space-y-3" role="status">
            <p className="text-sm text-muted">{t('screenHelp.waiting')}</p>
            <Button variant="ghost" onClick={() => void stop('idle')}>
              {t('screenHelp.cancel')}
            </Button>
          </div>
        )}
        {phase === 'joined' && (
          <div className="space-y-3">
            <p className="text-sm font-medium text-ink" role="status">{t('screenHelp.joined')}</p>
            <div className="flex flex-wrap gap-2">
              <Button icon={MonitorUp} onClick={() => void share()}>
                {t('screenHelp.shareBtn')}
              </Button>
              <Button variant="ghost" onClick={() => void stop('idle')}>
                {t('screenHelp.cancel')}
              </Button>
            </div>
          </div>
        )}
        {active && (
          <div className="space-y-3">
            <p role="status" className="text-sm font-medium text-ink">{phase === 'sharing' ? t('screenHelp.sharing') : t('screenHelp.connecting')}</p>
            <p className="text-sm text-muted">{t('screenHelp.privacy')}</p>
            <Button variant="danger" onClick={() => void stop()}>
              {t('screenHelp.stop')}
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
