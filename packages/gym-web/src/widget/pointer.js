/** Drag to turn, pinch or Ctrl-scroll to zoom. view() returns the current renderer. */
export function dragToOrbit(cv, view) {
  const P = new Map();
  cv.onpointerdown = (e) => {
    cv.setPointerCapture(e.pointerId);
    P.set(e.pointerId, [e.clientX, e.clientY]);
  };
  cv.onpointerup = cv.onpointercancel = (e) => P.delete(e.pointerId);
  cv.onpointermove = (e) => {
    const p = P.get(e.pointerId);
    const v = view();
    if (!p || !v?.orbit) return;
    const dx = (e.clientX - p[0]) / cv.clientWidth;
    const dy = (e.clientY - p[1]) / cv.clientHeight;
    if (P.size === 2) {
      const q = [...P].find(([k]) => k !== e.pointerId)[1];
      v.zoom(
        Math.hypot(p[0] - q[0], p[1] - q[1]) /
          Math.max(1, Math.hypot(e.clientX - q[0], e.clientY - q[1])),
      );
      v.orbit(0, dy / 2);
    } else v.orbit(dx, e.pointerType === 'touch' ? 0 : dy);
    P.set(e.pointerId, [e.clientX, e.clientY]);
  };
  // Plain scrolling belongs to the host page.
  cv.addEventListener(
    'wheel',
    (e) => {
      if ((e.ctrlKey || e.metaKey) && view()?.zoom) {
        e.preventDefault();
        view()?.zoom(Math.exp(e.deltaY * 0.004));
      }
    },
    { passive: false },
  );
}
