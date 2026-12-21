import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FolderKanban, ListChecks, MessagesSquare, Search } from 'lucide-react';
import { BottomNav, type BottomNavItem } from '@/components/nav/BottomNav';
import { useMyWork } from '@/components/today/api';
import { useCasesAttention } from '@/components/admin/CasesNavBadge';
import { openCommandPalette } from '@/components/command/CommandPaletteHost';
import { isVisible, navItemById } from '@/components/command/navRegistry';
import { useStaffNav } from '@/components/command/navPrefs';
import { useAuth } from '@/lib/auth';
import { registerCopy } from '@/i18n';
import { pagesStaffMobile } from '@/i18n/pagesStaffMobile';
import { useIsPhone } from './useIsPhone';

registerCopy(pagesStaffMobile);

/**
 * Staff tab bar on phones (< 768 px, components/nav/BottomNav): Today · Cases · Messages · Search (the Ctrl+K palette,
 * which reaches every other page; the full menu stays behind the menu button of the top bar). A tab whose page the
 * staff member may not open is left out (same rule as the sidebar). Badges use the counts the sidebar already loads:
 * urgent work, cases waiting for staff, unanswered client messages.
 */
export function StaffBottomNav() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { modules } = useStaffNav();
  const phone = useIsPhone();
  const may = (id: string) => {
    const item = navItemById(id);
    return !!item && isVisible(item, user?.role, modules);
  };
  const { data } = useMyWork('mine', phone);
  const { data: attention } = useCasesAttention(phone && may('cases'));
  if (!phone) return null;
  const at = (p: string) => pathname === p || pathname.startsWith(`${p}/`);
  const items: BottomNavItem[] = [];
  if (may('today')) items.push({ key: 'staff-today', label: t('smob.nav.today'), icon: ListChecks, to: '/admin/today', active: at('/admin/today') || at('/admin/my-day'), badge: data?.counts.urgent || undefined });
  if (may('cases')) items.push({ key: 'staff-cases', label: t('smob.nav.cases'), icon: FolderKanban, to: '/admin/cases', active: at('/admin/cases'), badge: attention || undefined });
  if (may('inbox')) items.push({ key: 'staff-messages', label: t('smob.nav.messages'), icon: MessagesSquare, to: '/admin/inbox', active: at('/admin/inbox'), badge: data?.counts.byKind.client_message || undefined });
  items.push({ key: 'staff-search', label: t('smob.nav.search'), icon: Search, onClick: openCommandPalette });
  return <BottomNav items={items} />;
}
