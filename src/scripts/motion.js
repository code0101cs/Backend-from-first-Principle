// Site-wide motion. Nothing is hidden in the HTML or CSS: every effect starts
// from here, so without JS or with reduced motion the page is simply static.
const SVG_NS = 'http://www.w3.org/2000/svg';
const EASE = 'cubic-bezier(0.2, 0.7, 0.3, 1)';

const REVEAL = [
  '.prose h2',
  '.prose .codeblock',
  '.prose > pre',
  '.prose table',
  '.prose .callout',
  '.prose .step',
  '.home .part-head',
  '.home .card',
  '.home .contribute-inner',
].join(',');

// ---- Scroll reveal ----

function revealOnScroll() {
  const observer = new IntersectionObserver((entries) => {
    let order = 0;

    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);

      // Items that arrive together follow one another
      entry.target.animate(
        [{ opacity: 0, transform: 'translateY(16px)' }, {}],
        { duration: 480, delay: Math.min(order++, 6) * 60, easing: EASE, fill: 'backwards' }
      );
    }
  });

  for (const el of document.querySelectorAll(REVEAL)) {
    // Whatever is on screen at load stays put
    if (el.getBoundingClientRect().top > innerHeight) observer.observe(el);
  }
}

// ---- Diagrams ----

function setUpDiagram(figure) {
  const svg = figure.querySelector('.diagram-frame svg');
  if (!svg) return null;

  const parts = [...svg.querySelectorAll('rect,circle,ellipse,path,line,polyline,polygon,text')]
    .filter((el) => !el.closest('defs,marker,clipPath,mask,pattern,symbol'));

  const arrows = parts
    .filter((el) => el.hasAttribute('marker-end') || el.hasAttribute('marker-start'))
    .map((el) => ({ el, length: el.getTotalLength() }))
    .filter((arrow) => arrow.length > 8);

  let visible = false;
  let playing = true;
  let built = false;
  let frame = 0;
  let running = [];

  const dot = document.createElementNS(SVG_NS, 'circle');
  const ring = document.createElementNS(SVG_NS, 'circle');
  dot.setAttribute('class', 'flow-dot');
  ring.setAttribute('class', 'flow-ring');

  // Shapes appear in drawing order, arrows draw themselves
  function build() {
    running.forEach((a) => a.cancel());
    const gap = Math.min(45, 1500 / parts.length);
    const lengths = new Map(arrows.map((a) => [a.el, a.length]));

    running = parts.map((el, i) => {
      const length = lengths.get(el);
      const timing = { duration: 380, delay: i * gap, easing: 'ease-out', fill: 'backwards' };

      if (length && getComputedStyle(el).strokeDasharray === 'none') {
        const dash = `${length} ${length}`;
        return el.animate(
          [
            { opacity: 0, strokeDasharray: dash, strokeDashoffset: length },
            { opacity: 1, offset: 0.2 },
            { strokeDasharray: dash, strokeDashoffset: 0 },
          ],
          { ...timing, duration: 560 }
        );
      }

      return el.animate([{ opacity: 0 }, {}], timing);
    });

    return parts.length * gap + 560;
  }

  // One dot follows the arrows, one after another
  let index = 0;
  let startAt = 0;

  function hideFlow() {
    dot.style.display = 'none';
    ring.style.display = 'none';
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (now < startAt) return;

    const { el, length } = arrows[index];
    const travel = Math.min(1500, Math.max(500, length * 6));
    const t = (now - startAt) / travel;

    if (dot.parentNode !== el.parentNode) {
      el.parentNode.append(ring, dot); // same parent, same transform
    }

    const stroke = getComputedStyle(el).stroke;
    const backwards = !el.hasAttribute('marker-end');
    const at = (p) => el.getPointAtLength(length * (backwards ? 1 - p : p));

    if (t < 1) {
      const eased = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2;
      const point = at(eased);
      dot.setAttribute('cx', point.x);
      dot.setAttribute('cy', point.y);
      dot.style.fill = stroke;
      dot.style.display = 'block';
      ring.style.display = 'none';
      return;
    }

    // Arrived: a short ripple, then the next arrow
    const ripple = (t - 1) * travel / 320;

    if (ripple < 1) {
      const point = at(1);
      ring.setAttribute('cx', point.x);
      ring.setAttribute('cy', point.y);
      ring.setAttribute('r', 4 + ripple * 11);
      ring.style.stroke = stroke;
      ring.style.opacity = 1 - ripple;
      ring.style.display = 'block';
      dot.style.display = 'none';
      return;
    }

    hideFlow();
    index = (index + 1) % arrows.length;
    startAt = now + (index === 0 ? 1200 : 60);
  }

  function update() {
    cancelAnimationFrame(frame);

    if (visible && !built) {
      built = true;
      startAt = performance.now() + build();
    }

    if (visible && playing && arrows.length) {
      // Restart the current arrow instead of jumping to where it would have been
      startAt = Math.max(startAt, performance.now());
      frame = requestAnimationFrame(tick);
    } else {
      hideFlow();
    }
  }

  // Controls
  const controls = document.createElement('div');
  controls.className = 'diagram-controls';

  const replay = document.createElement('button');
  replay.type = 'button';
  replay.textContent = 'Replay';
  replay.addEventListener('click', () => {
    index = 0;
    playing = true;
    toggle.textContent = 'Pause';
    hideFlow();
    startAt = performance.now() + build();
    update();
  });

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.textContent = 'Pause';
  toggle.addEventListener('click', () => {
    playing = !playing;
    toggle.textContent = playing ? 'Pause' : 'Play';
    update();
  });

  controls.append(replay);
  if (arrows.length) controls.append(toggle);
  figure.querySelector('.diagram-frame').after(controls);

  hideFlow();

  return (isVisible) => {
    visible = isVisible;
    update();
  };
}

function animateDiagrams() {
  const views = new Map();

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      // Set up on first sight: a chapter can hold two dozen diagrams
      if (!views.has(entry.target)) {
        if (!entry.isIntersecting) continue;
        views.set(entry.target, setUpDiagram(entry.target));
      }

      views.get(entry.target)?.(entry.isIntersecting);
    }
  }, { threshold: 0.2 });

  document.querySelectorAll('.diagram').forEach((el) => observer.observe(el));
}

if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  revealOnScroll();
  animateDiagrams();
}
