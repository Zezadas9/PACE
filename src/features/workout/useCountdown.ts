/**
 * Uma contagem para trás, medida pelo relógio e não por quantas vezes o
 * temporizador disparou: um telemóvel que adormeceu a meio volta com o tempo
 * certo, e sem apitar de uma vez os segundos que passaram.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

const POLL_MS = 100;

export function useCountdown({ seconds, running = true, onSecond, onDone }: {
  seconds: number;
  running?: boolean;
  onSecond?: (left: number) => void;
  onDone: () => void;
}): { left: number; add: (seconds: number) => void; finish: () => void } {
  const [left, setLeft] = useState(seconds);
  const remaining = useRef(seconds * 1000);
  const endsAt = useRef(0);
  const shown = useRef(seconds);
  const over = useRef(false);
  const calls = useRef({ onSecond, onDone });
  calls.current = { onSecond, onDone };

  const finish = useCallback(() => {
    if (over.current) return;
    over.current = true;
    calls.current.onDone();
  }, []);

  useEffect(() => {
    if (!running) return;
    endsAt.current = Date.now() + remaining.current;
    if (remaining.current === seconds * 1000) calls.current.onSecond?.(seconds);
    const id = window.setInterval(() => {
      remaining.current = Math.max(0, endsAt.current - Date.now());
      const now = Math.ceil(remaining.current / 1000);
      if (now === shown.current) return;
      const followed = shown.current - now === 1;
      shown.current = now;
      setLeft(now);
      if (now === 0) finish();
      else if (followed) calls.current.onSecond?.(now);
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [running, seconds, finish]);

  const add = useCallback((extra: number) => {
    endsAt.current += extra * 1000;
    remaining.current += extra * 1000;
    shown.current += extra;
    setLeft((current) => current + extra);
  }, []);

  return { left, add, finish };
}
