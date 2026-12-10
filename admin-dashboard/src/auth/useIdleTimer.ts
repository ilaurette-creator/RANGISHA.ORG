import { useEffect, useRef, useState } from 'react';

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'mousemove'] as const;

/**
 * Tracks user inactivity. Returns the seconds left before `onIdle` fires once
 * the warning window has started (null while the user is active).
 * Activity in other tabs of the dashboard counts too (BroadcastChannel).
 */
export function useIdleTimer(opts: {
  enabled: boolean;
  timeoutMs: number;
  warningMs: number;
  onIdle: () => void;
  channel: BroadcastChannel | null;
}): { secondsLeft: number | null; stayActive: () => void } {
  const { enabled, timeoutMs, warningMs, onIdle, channel } = opts;
  const lastActivity = useRef(Date.now());
  const onIdleRef = useRef(onIdle);
  onIdleRef.current = onIdle;
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    lastActivity.current = Date.now();
    let lastBroadcast = 0;
    const markActive = () => {
      const now = Date.now();
      lastActivity.current = now;
      if (channel && now - lastBroadcast > 10_000) {
        lastBroadcast = now;
        channel.postMessage({ type: 'activity', at: now });
      }
    };
    const onMessage = (e: MessageEvent<{ type: string; at?: number }>) => {
      if (e.data?.type === 'activity' && e.data.at) lastActivity.current = Math.max(lastActivity.current, e.data.at);
    };
    ACTIVITY_EVENTS.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));
    channel?.addEventListener('message', onMessage);
    const tick = setInterval(() => {
      const remaining = timeoutMs - (Date.now() - lastActivity.current);
      if (remaining <= 0) {
        setSecondsLeft(null);
        onIdleRef.current();
      } else if (remaining <= warningMs) {
        setSecondsLeft(Math.ceil(remaining / 1000));
      } else {
        setSecondsLeft(null);
      }
    }, 1000);
    return () => {
      ACTIVITY_EVENTS.forEach((ev) => window.removeEventListener(ev, markActive));
      channel?.removeEventListener('message', onMessage);
      clearInterval(tick);
    };
  }, [enabled, timeoutMs, warningMs, channel]);

  return {
    secondsLeft,
    stayActive: () => {
      lastActivity.current = Date.now();
      channel?.postMessage({ type: 'activity', at: lastActivity.current });
      setSecondsLeft(null);
    },
  };
}
