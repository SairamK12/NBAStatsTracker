/**
 * Home page motion. Each [data-piece] swings into place as it scrolls up the
 * screen, and back out when you scroll the other way. Each [data-tilt] leans
 * toward the mouse on a spring; its value is the most it turns, in degrees.
 */
const clamp = v => Math.max(0, Math.min(1, v));

export const wantsMotion = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function startMotion(root) {
  if (!wantsMotion()) return () => {};
  const states = new Map();
  let frame = 0;

  const find = () => {
    for (const el of root.querySelectorAll('[data-piece], [data-tilt]')) {
      if (states.has(el)) continue;
      states.set(el, {
        piece: 'piece' in el.dataset, turn: Number(el.dataset.tilt) || 0,
        p: 0, x: 0, y: 0, on: 0, vx: 0, vy: 0, to: { x: 0, y: 0, on: 0 },
      });
    }
    for (const el of states.keys()) if (!el.isConnected) states.delete(el);
  };

  /** 0 when a piece is just below the screen, 1 once it's well inside. */
  function progress(el) {
    const vh = window.innerHeight;
    const parent = el.parentElement;
    // Measured from the parent, whose place isn't affected by the piece's own movement.
    const top = parent.getBoundingClientRect().top + el.offsetTop - parent.offsetTop;
    // Pieces to the right follow a moment later.
    const lag = ((el.offsetLeft - parent.offsetLeft) / parent.offsetWidth) * vh * 0.1;
    const below = document.documentElement.scrollHeight - (top + window.scrollY);
    // Near the end of the page there's less room to scroll, so finish sooner.
    return clamp((vh - top - lag) / Math.min(vh * 0.36, Math.max(1, below - lag - 10)));
  }

  function tick() {
    frame = 0;
    let moving = false;
    // Measure everything first, then write, so the browser lays the page out once.
    const goals = [...states].map(([el, s]) => (s.piece ? progress(el) : 1));
    [...states].forEach(([el, s], i) => {
      if (s.settled && goals[i] === s.p && !s.to.on) return;
      const before = s.p + s.x + s.y + s.on;
      s.p += (goals[i] - s.p) * 0.14;
      if (Math.abs(goals[i] - s.p) < 0.002) s.p = goals[i];
      for (const k of ['x', 'y']) {
        const v = `v${k}`;
        s[v] = (s[v] + (s.to[k] - s[k]) * 0.14) * 0.74;
        s[k] += s[v];
      }
      s.on += (s.to.on - s.on) * 0.14;
      if (Math.abs(before - s.p - s.x - s.y - s.on) + Math.abs(s.vx) + Math.abs(s.vy) < 0.0004) {
        if (!s.to.on && s.on < 0.01) Object.assign(s, { x: 0, y: 0, on: 0, vx: 0, vy: 0 });
        s.settled = !s.to.on && s.p === goals[i];
      } else {
        s.settled = false;
        moving = true;
      }

      const out = 1 - s.p;
      const still = out === 0 && s.on === 0 && s.x === 0 && s.y === 0;
      el.style.transform = still ? '' : `perspective(1100px) translateY(${(out * 110).toFixed(1)}px) `
        + `rotateX(${(-out * 38 - s.y * s.turn).toFixed(2)}deg) rotateY(${(s.x * s.turn * 1.2).toFixed(2)}deg) `
        + `scale(${(1 - out * 0.08 + s.on * 0.02).toFixed(4)})`;
      if (s.piece) {
        el.style.opacity = s.p === 1 ? '' : clamp(s.p * 1.4).toFixed(3);
        el.style.setProperty('--out', out.toFixed(3));
      }
      for (const k of ['x', 'y', 'on']) el.style.setProperty(`--${k}`, s[k].toFixed(3));
    });
    if (moving) wake();
  }
  const wake = () => { if (!frame) frame = requestAnimationFrame(tick); };

  const lean = e => {
    if (e.pointerType === 'touch') return;
    const over = e.type === 'pointerleave' ? null : e.target.closest?.('[data-tilt]');
    for (const [el, s] of states) {
      if (el !== over) { s.to = { x: 0, y: 0, on: 0 }; continue; }
      const box = el.getBoundingClientRect();
      s.to = { x: (clamp((e.clientX - box.left) / box.width) - 0.5) * 2,
        y: (clamp((e.clientY - box.top) / box.height) - 0.5) * 2, on: 1 };
    }
    wake();
  };

  // Games and leaders arrive after the page does.
  const added = new MutationObserver(() => { find(); wake(); });
  added.observe(root, { childList: true, subtree: true });
  find();
  tick();
  root.addEventListener('pointermove', lean);
  root.addEventListener('pointerleave', lean);
  window.addEventListener('scroll', wake, { passive: true });
  window.addEventListener('resize', wake);
  return () => {
    cancelAnimationFrame(frame);
    frame = -1;
    added.disconnect();
    root.removeEventListener('pointermove', lean);
    root.removeEventListener('pointerleave', lean);
    window.removeEventListener('scroll', wake);
    window.removeEventListener('resize', wake);
  };
}
