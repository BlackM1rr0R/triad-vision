import { useEffect, useState, type ComponentType } from 'react';
import { afterLoad } from '@/lib/idle';

/**
 * Home page: small ticker of anonymised recent successes (visa approved / arrived). Loaded on the client only, once the
 * page has loaded and the browser is idle: nothing of it is server-rendered or in the first bundle, so it cannot affect
 * the LCP, and it renders nothing while there is nothing to show (the API returns [] below 3 events).
 */
export const SuccessTicker = () => {
  const [View, setView] = useState<ComponentType | null>(null);
  useEffect(() => {
    let alive = true;
    afterLoad(() => {
      void import('./SuccessTickerView').then((m) => alive && setView(() => m.default));
    });
    return () => {
      alive = false;
    };
  }, []);
  return View ? <View /> : null;
};
