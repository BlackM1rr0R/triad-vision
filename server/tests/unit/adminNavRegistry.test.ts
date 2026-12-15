import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { DESKS as SERVER_DESKS, MODULE_KEYS as SERVER_MODULES, normalizeModules, defaultDesk } from '../../src/lib/navModules.js';

/**
 * Admin navigation registry (client/src/components/command/navRegistry.ts): every admin page sits in exactly
 * one hub, desks point at existing pages, module keys match the server, every route exists in App.tsx and
 * every new label exists in all four languages. The client has no test runner; the modules are loaded by URL.
 */

type Role = 'CLIENT' | 'COMPANY' | 'AGENT' | 'STAFF' | 'ADMIN' | 'SUPER_ADMIN';
interface Item {
  id: string;
  to: string;
  labelKey: string;
  area: 'admin' | 'workspace';
  adminOnly?: boolean;
  superOnly?: boolean;
  module?: string;
  ownerOnly?: boolean;
}
interface Registry {
  STAFF_NAV: Item[];
  HUB_NAV: Item[];
  HUBS: { key: string; tabs: string[] }[];
  DESKS: readonly string[];
  DESK_ITEMS: Record<string, string[]>;
  MODULE_KEYS: readonly string[];
  hubOf: (id: string) => string | undefined;
  hubTabs: (key: string, role: Role, modules: Record<string, boolean> | undefined) => Item[];
  isVisible: (item: Item, role: Role, modules: Record<string, boolean> | undefined) => boolean;
  setOwnerInstance: (v: boolean) => void;
  setStaffPermissions: (p: { matrix: Record<string, string[]>; manageAccess: boolean } | null) => void;
  activeNavItem: (pathname: string, items?: Item[]) => Item | undefined;
  defaultDeskFor: (role: Role) => string;
}
type Copy = Record<'az' | 'de' | 'en' | 'ru', { anav: Record<string, unknown>; admin: { nav: Record<string, string> } }>;

const clientSrc = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../client/src');
let r: Registry;
let copy: Copy;
beforeAll(async () => {
  r = (await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'components/command/navRegistry.ts')).href)) as Registry;
  copy = ((await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'i18n/adminNav.ts')).href)) as { adminNavCopy: Copy }).adminNavCopy;
}, 60_000); // loading the client modules can be slow under a full parallel run

describe('admin navigation registry', () => {
  it('puts every admin page in exactly one hub (the workspace link aside)', () => {
    const admin = r.STAFF_NAV.filter((i) => i.area === 'admin' && i.id !== 'workspace').map((i) => i.id);
    const inHubs = r.HUBS.flatMap((h) => h.tabs);
    expect(new Set(inHubs).size).toBe(inHubs.length);
    expect([...inHubs].sort()).toEqual([...admin].sort());
    expect(r.HUBS.length).toBe(12);
    expect(r.hubOf('invoices')).toBe('finance');
    expect(r.hubOf('hub.site')).toBe('site');
  });

  it('desks and modules match the server', () => {
    expect([...r.DESKS]).toEqual([...SERVER_DESKS]);
    expect([...r.MODULE_KEYS].sort()).toEqual([...SERVER_MODULES].sort());
    for (const role of ['STAFF', 'ADMIN', 'SUPER_ADMIN'] as const) expect(r.defaultDeskFor(role)).toBe(defaultDesk(role));
    const ids = new Set([...r.STAFF_NAV, ...r.HUB_NAV].map((i) => i.id));
    for (const desk of r.DESKS) for (const id of r.DESK_ITEMS[desk]) expect(ids.has(id), `${desk}: ${id}`).toBe(true);
    for (const i of r.STAFF_NAV) if (i.module) expect(r.MODULE_KEYS, i.id).toContain(i.module);
    expect(normalizeModules({ campaigns: false, bogus: false, calls: 'no' })).toMatchObject({ campaigns: false, calls: true });
  });

  it('hides switched-off modules and pages above the role; a hub stays while one tab is visible', () => {
    const campaigns = r.STAFF_NAV.find((i) => i.id === 'campaigns')!;
    expect(r.isVisible(campaigns, 'ADMIN', {})).toBe(true);
    expect(r.isVisible(campaigns, 'ADMIN', { campaigns: false })).toBe(false);
    expect(r.isVisible(campaigns, 'STAFF', {})).toBe(false);
    const ai = r.HUB_NAV.find((i) => i.id === 'hub.ai')!;
    expect(r.isVisible(ai, 'SUPER_ADMIN', {})).toBe(true);
    expect(r.isVisible(ai, 'SUPER_ADMIN', { aiAssistant: false })).toBe(false);
    expect(r.isVisible(ai, 'STAFF', {})).toBe(false);
    expect(r.hubTabs('finance', 'STAFF', {}).map((i) => i.id)).toEqual(['settlements', 'quarterlyReport']);
    // Finance: the client money pages first; duplicate report pages are hidden from the menus (routes stay).
    expect(r.hubTabs('finance', 'ADMIN', {}).map((i) => i.id).slice(0, 3)).toEqual(['clientInvoices', 'settlements', 'finance']);
    for (const id of ['profitability', 'reports', 'bizAnalytics']) expect(r.isVisible(r.STAFF_NAV.find((i) => i.id === id)!, 'SUPER_ADMIN', {}), id).toBe(false);
    expect(r.activeNavItem('/admin/cases/abc')?.id).toBe('cases');
    expect(r.activeNavItem('/admin/system/modules')?.id).toBe('modules');
  });

  it('STAFF see the pages their server routes let them read; ADMIN-only routers stay hidden', () => {
    const item = (id: string) => r.STAFF_NAV.find((i) => i.id === id)!;
    r.setStaffPermissions(null);
    // GET is STAFF+ (quarterly-report, contract-templates, own calendar feed on integrations)
    for (const id of ['quarterlyReport', 'contractTemplates', 'integrations']) expect(r.isVisible(item(id), 'STAFF', {}), id).toBe(true);
    // routers behind requireMinRole('ADMIN') (finance, profitability, reports, agents, privacy, settings, guides, cover letters)
    for (const id of ['finance', 'profitability', 'reports', 'agents', 'privacyRequests', 'settings', 'guides', 'coverLetterTemplates']) expect(r.isVisible(item(id), 'STAFF', {}), id).toBe(false);
  });

  it('every admin page has a route in App.tsx', () => {
    const app = fs.readFileSync(path.join(clientSrc, 'App.tsx'), 'utf8');
    for (const i of r.STAFF_NAV.filter((x) => x.area === 'admin' && x.to.startsWith('/admin/'))) {
      const rest = i.to.slice('/admin/'.length);
      const route = rest.startsWith('content/') ? 'content/:resource' : rest;
      const found = app.includes(`path="${route}"`) || app.includes(`path="${route}/*"`);
      expect(found, `${i.id} → ${i.to}`).toBe(true);
    }
  });

  it('white-label pages: brand + license for the super admin, customers only on the owner instance', async () => {
    const admin = ((await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'i18n/admin.ts')).href)) as { adminCopy: Record<string, { admin: { nav: Record<string, string> } }> }).adminCopy;
    for (const l of ['az', 'de', 'en', 'ru']) for (const id of ['brand', 'license', 'customers']) expect(admin[l].admin.nav[id], `${l} nav ${id}`).toBeTruthy();
    const item = (id: string) => r.STAFF_NAV.find((i) => i.id === id)!;
    expect(r.hubOf('brand')).toBe('system');
    expect(r.isVisible(item('brand'), 'SUPER_ADMIN', {})).toBe(true);
    expect(r.isVisible(item('license'), 'ADMIN', {})).toBe(false);
    r.setOwnerInstance(false);
    expect(r.isVisible(item('customers'), 'SUPER_ADMIN', {})).toBe(false);
    r.setOwnerInstance(true);
    expect(r.isVisible(item('customers'), 'SUPER_ADMIN', {})).toBe(true);
    expect(r.isVisible(item('customers'), 'ADMIN', {})).toBe(false);
    r.setOwnerInstance(false);
  });

  it('Access Center + staff permissions: managers only, areas without view hidden (cosmetic; the API enforces)', async () => {
    const item = (id: string) => r.STAFF_NAV.find((i) => i.id === id)!;
    expect(r.hubOf('accessCenter')).toBe('system');
    expect(item('accessCenter').to).toBe('/admin/access');
    r.setStaffPermissions(null);
    expect(r.isVisible(item('accessCenter'), 'SUPER_ADMIN', {})).toBe(true);
    expect(r.isVisible(item('accessCenter'), 'ADMIN', {})).toBe(false);
    expect(r.isVisible(item('accessCenter'), 'STAFF', {})).toBe(false);
    // unknown permissions (not loaded) = everything as before
    expect(r.isVisible(item('invoices'), 'ADMIN', {})).toBe(true);
    r.setStaffPermissions({ matrix: { finance: ['view'], cases: [] }, manageAccess: true });
    expect(r.isVisible(item('accessCenter'), 'ADMIN', {})).toBe(true);
    expect(r.isVisible(item('invoices'), 'ADMIN', {})).toBe(true);
    expect(r.isVisible(item('cases'), 'STAFF', {})).toBe(false);
    expect(r.isVisible(item('cases'), 'SUPER_ADMIN', {})).toBe(true);
    expect(r.isVisible(item('today'), 'STAFF', {})).toBe(true); // personal pages stay
    expect(r.hubTabs('cases', 'STAFF', {}).map((i) => i.id)).not.toContain('cases');
    r.setStaffPermissions(null);
    const admin = ((await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'i18n/admin.ts')).href)) as { adminCopy: Record<string, { admin: { nav: Record<string, string> } }> }).adminCopy;
    for (const l of ['az', 'de', 'en', 'ru']) expect(admin[l].admin.nav.accessCenter, `${l} nav accessCenter`).toBeTruthy();
  });

  it('labels hubs, desks, modules and the new pages in all four languages', () => {
    for (const l of ['az', 'de', 'en', 'ru'] as const) {
      const a = copy[l].anav as { hubs: Record<string, string>; desks: Record<string, string>; modules: Record<string, { title: string; desc: string }> };
      for (const h of r.HUBS) expect(a.hubs[h.key], `${l} hub ${h.key}`).toBeTruthy();
      for (const d of r.DESKS) expect(a.desks[d], `${l} desk ${d}`).toBeTruthy();
      for (const m of r.MODULE_KEYS) expect(a.modules[m]?.title && a.modules[m]?.desc, `${l} module ${m}`).toBeTruthy();
      for (const id of ['modules', 'usage', 'desks']) expect(copy[l].admin.nav[id], `${l} nav ${id}`).toBeTruthy();
    }
  });

  it('work profiles of the simple sidebar: pages sit in a hub (or the workspace), labels in all four languages', async () => {
    const wp = (await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'components/command/workProfiles.ts')).href)) as {
      WORK_PROFILES: readonly string[];
      PROFILE_PAGES: Record<string, string[]>;
    };
    const simple = ((await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'i18n/adminSimple.ts')).href)) as {
      adminSimpleCopy: Record<string, { wprof: { names: Record<string, string>; descs: Record<string, string> } }>;
    }).adminSimpleCopy;
    for (const p of wp.WORK_PROFILES) {
      for (const id of wp.PROFILE_PAGES[p]) expect(!!r.hubOf(id) || id.startsWith('ws.'), `${p}: ${id} has no hub`).toBe(true);
      for (const l of ['az', 'de', 'en', 'ru']) expect(simple[l].wprof.names[p] && simple[l].wprof.descs[p], `${l} profile ${p}`).toBeTruthy();
    }
  });
});
