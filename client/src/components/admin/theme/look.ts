import { useLayoutEffect } from 'react';
import { useStaffNav, type StaffAccent, type StaffTextSize } from '@/components/command/navPrefs';
import './accents.css';

/** Accent presets of "Görünüş" (server: lib/staffUi STAFF_ACCENTS); colours in accents.css, `swatch` = light primary. */
export const ACCENTS: { id: StaffAccent; swatch: string }[] = [
  { id: 'default', swatch: 'var(--tv-primary, #0b1f44)' },
  { id: 'blue', swatch: '#1550b5' },
  { id: 'teal', swatch: '#0f5f5c' },
  { id: 'violet', swatch: '#4b3596' },
  { id: 'plum', swatch: '#7d2450' },
  { id: 'graphite', swatch: '#2b3442' },
];
export const TEXT_SIZES: StaffTextSize[] = ['normal', 'large', 'xlarge'];

/** Applies the own accent and text size while the staff shell is mounted (never on the public site or the cabinet). */
export const useStaffLook = () => {
  const { ui } = useStaffNav();
  const accent = ui.accent && ui.accent !== 'default' ? ui.accent : null;
  const text = ui.textSize && ui.textSize !== 'normal' ? ui.textSize : null;
  useLayoutEffect(() => {
    const html = document.documentElement;
    if (accent) html.setAttribute('data-staff-accent', accent);
    if (text) html.setAttribute('data-staff-text', text);
    return () => {
      html.removeAttribute('data-staff-accent');
      html.removeAttribute('data-staff-text');
    };
  }, [accent, text]);
};
