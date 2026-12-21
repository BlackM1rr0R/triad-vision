import { Navigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { LoadingBlock } from '@/components/admin/ui';
import { STAFF_LANDING_PATH, useStaffNav } from '@/components/command/navPrefs';
import { isVisible, navItemById } from '@/components/command/navRegistry';

/**
 * /admin: the own start page when one is chosen ("Görünüş" → "Başlanğıc səhifə" or "Bu günüm", kept by GET/PUT
 * /admin/me/nav; the last answer is cached, so the redirect is instant on reload). Without a choice everybody starts on
 * "Bu gün" (/admin/today); whoever may not open it gets the dashboard.
 */
export default function AdminIndex() {
  const { user } = useAuth();
  const { landing, modules, settled } = useStaffNav();
  if (!settled) return <LoadingBlock />; // first visit on this device: a saved choice must not be skipped
  const today = navItemById('today');
  return <Navigate to={STAFF_LANDING_PATH[landing ?? (today && isVisible(today, user?.role, modules) ? 'today' : 'dashboard')]} replace />;
}
