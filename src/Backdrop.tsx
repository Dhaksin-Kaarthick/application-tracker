import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { SceneHandle } from './scene.ts';

// The person's own choice wins; otherwise follow their device's "reduce motion" setting.
const KEY = 'background-motion';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const listeners = new Set<() => void>();
const isMoving = () => {
  const choice = localStorage.getItem(KEY);
  return choice ? choice === 'on' : !reduced.matches;
};
function setMotion(on: boolean) {
  localStorage.setItem(KEY, on ? 'on' : 'off');
  for (const tell of listeners) tell();
}
export const useMotion = () =>
  useSyncExternalStore((tell) => {
    listeners.add(tell);
    reduced.addEventListener('change', tell);
    return () => {
      listeners.delete(tell);
      reduced.removeEventListener('change', tell);
    };
  }, isMoving);

export function Backdrop() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<SceneHandle>(null);
  const [ready, setReady] = useState(false);
  const [slow, setSlow] = useState(false);
  const moving = useMotion() && !slow;

  useEffect(() => {
    let gone = false;
    // Loaded separately so the page itself appears first. Without WebGL the drawn background stays.
    import('./scene.ts').then(({ startScene }) => {
      if (gone || !canvas.current) return;
      scene.current = startScene(canvas.current, () => setSlow(true));
      setReady(true);
    }).catch(() => {});
    return () => {
      gone = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.motion = moving ? 'on' : 'off';
    if (ready) scene.current?.setMoving(moving);
  }, [moving, ready]);

  return <canvas ref={canvas} className={`backdrop ${ready ? 'ready' : ''}`} aria-hidden="true" />;
}

export function MotionToggle() {
  const moving = useMotion();
  return <button className="link" onClick={() => setMotion(!moving)}>{moving ? 'Pause animation' : 'Play animation'}</button>;
}
