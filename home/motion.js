// Smoke from the chimney and Tommy's tail. Moved by hand 15 times a second, because letting the screen do it would redraw 300 times a
// second and keep the fans busy. Nothing moves in Game mode, on battery saver, when he's asked for less motion, or when it can't be seen.
window.jarvisMotion = (() => {
  const puffs = [...document.querySelectorAll('.puff')], tail = document.querySelector('.tail'), calm = matchMedia('(prefers-reduced-motion: reduce)'); let clock = 0, still = true;
  const step = () => {
    const t = performance.now() / 1000;
    puffs.forEach((p, i) => { const k = ((t / 6) + i / puffs.length) % 1, e = 1 - (1 - k) * (1 - k); p.setAttribute('transform', `translate(${(46 * e).toFixed(1)} ${(-130 * e).toFixed(1)}) translate(919 430) scale(${(0.5 + 1.4 * e).toFixed(2)}) translate(-919 -430)`); p.setAttribute('opacity', (0.9 * (1 - k)).toFixed(2)); });
    tail.setAttribute('transform', `rotate(${(-7 + 7 * Math.cos(t * 4 * Math.PI)).toFixed(1)} 1288 466)`);
  };
  const go = () => { const on = !still && !calm.matches && !document.hidden; if (on && !clock) { step(); clock = setInterval(step, 66); } else if (!on) { clearInterval(clock); clock = 0; for (const p of puffs) p.setAttribute('opacity', 0); tail.removeAttribute('transform'); } };
  document.addEventListener('visibilitychange', go); calm.addEventListener('change', go); go();
  return { still: (x) => { if (x !== still) { still = x; go(); } }, get moving() { return !!clock; } };
})();
