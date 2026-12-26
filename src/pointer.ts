/** Lets glass panels catch the light under the pointer, and tilts the ones marked `data-tilt`. */
export function trackPointer() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  let queued = false;
  let last: PointerEvent;
  let tilted: HTMLElement | null = null;

  const level = () => {
    tilted?.style.removeProperty('--tilt-x');
    tilted?.style.removeProperty('--tilt-y');
    tilted = null;
  };
  addEventListener('pointermove', (event) => {
    last = event;
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const target = last.target instanceof Element ? last.target : null;
      const panel = target?.closest<HTMLElement>('[data-tilt], .panel, .due, .timeline, .topbar, .feature');
      if (panel !== tilted) level();
      if (!panel) return;
      const box = panel.getBoundingClientRect();
      const x = last.clientX - box.left;
      const y = last.clientY - box.top;
      panel.style.setProperty('--light-x', `${x}px`);
      panel.style.setProperty('--light-y', `${y}px`);
      // Keep still while someone is typing in it.
      if ('tilt' in panel.dataset && !panel.contains(document.activeElement)) {
        tilted = panel;
        panel.style.setProperty('--tilt-x', `${(0.5 - y / box.height) * 7}deg`);
        panel.style.setProperty('--tilt-y', `${(x / box.width - 0.5) * 9}deg`);
      } else level();
    });
  }, { passive: true });
  document.addEventListener('focusin', level);
  document.documentElement.addEventListener('pointerleave', level);
}
