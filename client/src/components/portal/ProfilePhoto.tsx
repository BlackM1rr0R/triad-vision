import { useEffect, useId, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Camera, Trash2 } from 'lucide-react';
import { api, getImpersonation } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { optimizeImage } from '@/lib/imageCompress';
import type { User } from '@/lib/types';
import { registerCopy } from '@/i18n';
import { pagesMessageFiles } from '@/i18n/pagesMessageFiles';
import { ClientAvatar } from '@/components/ui/ClientAvatar';
import { Spinner } from '@/components/ui/Spinner';
import { MAX_FILE_SIZE } from './FileDrop';
import { useApiError } from './useApiError';

registerCopy(pagesMessageFiles);

/** The client's optional profile photo: add, change, remove. Seen by the client and the team only (server lib/avatar). */
export const ProfilePhoto = ({ user, className }: { user: User; className?: string }) => {
  const { t } = useTranslation();
  const { setUser } = useAuth();
  const qc = useQueryClient();
  const onError = useApiError();
  const uid = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState<'save' | 'remove' | null>(null);
  const has = !!user.avatarUpdatedAt;
  const locked = !!busy || getImpersonation() !== null; // "view as client" is read only
  // The remove button disappears with the photo: the focus stays in the panel.
  const refocus = useRef(false);
  const addRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (busy || !refocus.current) return;
    refocus.current = false;
    addRef.current?.focus();
  }, [busy]);

  const store = (avatarUpdatedAt: string | null) => {
    const now = qc.getQueryData<User | null>(['me']) ?? user; // another panel may have saved meanwhile
    setUser({ ...now, avatarUpdatedAt });
  };

  const upload = async (picked: File) => {
    setBusy('save');
    try {
      const file = await optimizeImage(picked);
      if (file.size > MAX_FILE_SIZE) {
        toast.error(t('chatFiles.err.size'));
        return;
      }
      const form = new FormData();
      form.append('file', file, file.name);
      store((await api.post<{ avatarUpdatedAt: string }>('/avatars/me', form)).data.avatarUpdatedAt);
      toast.success(t('avatarPhoto.saved'));
    } catch (err) {
      onError(err);
    } finally {
      setBusy(null);
    }
  };
  const remove = async () => {
    setBusy('remove');
    try {
      await api.delete('/avatars/me');
      refocus.current = true;
      store(null);
      toast.success(t('avatarPhoto.removed'));
    } catch (err) {
      onError(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className={className} aria-labelledby={`${uid}-title`}>
      <div className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:gap-5 sm:p-6">
        <span className="shrink-0" {...(has ? { role: 'img', 'aria-label': t('avatarPhoto.yours') } : {})}>
          <ClientAvatar client={user} size="xl" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`${uid}-title`} className="type-card-title flex flex-wrap items-center gap-x-2 gap-y-1">
            {t('avatarPhoto.title')}
            <span className="badge bg-sunken text-xs font-semibold text-muted">{t('avatarPhoto.optional')}</span>
          </h2>
          <p className="mt-1 text-sm text-ink">{t('avatarPhoto.text')}</p>
          <p className="mt-1 text-sm text-muted">{t('avatarPhoto.notBiometric')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button ref={addRef} type="button" className="btn-secondary min-h-11" disabled={locked} onClick={() => inputRef.current?.click()} aria-describedby={`${uid}-limits`}>
              {busy === 'save' ? <Spinner className="size-4" /> : <Camera className="size-4 shrink-0" aria-hidden />} {t(has ? 'avatarPhoto.change' : 'avatarPhoto.add')}
            </button>
            {has && (
              <button type="button" className="btn-ghost min-h-11 text-danger-fg" disabled={locked} onClick={() => void remove()}>
                {busy === 'remove' ? <Spinner className="size-4" /> : <Trash2 className="size-4 shrink-0" aria-hidden />} {t('avatarPhoto.remove')}
              </button>
            )}
          </div>
          <p id={`${uid}-limits`} className="mt-2 text-xs text-muted">
            {t('avatarPhoto.limits')}
          </p>
          <input
            ref={inputRef}
            type="file"
            hidden
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
            data-testid="avatar-input"
            onChange={(e) => {
              const f = e.currentTarget.files?.[0];
              e.currentTarget.value = '';
              if (f) void upload(f);
            }}
          />
        </div>
      </div>
    </section>
  );
};
