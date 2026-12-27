(() => {
  // one scroll is one screen no crumbs
  const sections = [...document.querySelectorAll('main > section[id]')].map(el => ({ el, pieces: [...el.querySelectorAll(':scope > .project[id], :scope > [data-part]')] }));
  if (!sections.length) return;
  const split = () => sections.flatMap(({ el: section, pieces }) => pieces.length && section.offsetHeight > innerHeight * 1.2 ? pieces.map((el, i) => ({ el, section, id: i ? el.id : section.id, first: !i })) : [{ el: section, section, id: section.id }]);
  let parts = split();
  const partOf = hash => { const el = hash.length > 1 && document.getElementById(hash.slice(1)); return el ? parts.findIndex(part => part.id === el.id || part.el.contains(el)) : -1; };
  const root = document.documentElement;
  const links = [...document.querySelectorAll('.header nav a')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const desktop = matchMedia('(min-width: 1024px) and (pointer: fine)');
  const motionButton = document.querySelector('.motion-toggle');
  let bounds = [], active = 0, frame = 0, wheelTime = 0, wheelAmount = 0, consumed = false;
  let unlockAt = 0, focusTarget = null;
  let paused = false;
  try { paused = localStorage.getItem('portfolio-motion') === 'paused'; } catch {}
  document.body.classList.add('js-enhanced');
  function motionState() {
    window.portfolioMotionPaused = paused || reduced.matches;
    root.dataset.motion = window.portfolioMotionPaused ? 'paused' : 'playing';
    if (motionButton) {
      motionButton.setAttribute('aria-pressed', String(paused));
      motionButton.setAttribute('aria-label', paused ? 'Resume animations' : 'Pause animations');
      motionButton.textContent = paused ? 'Play' : 'Pause';
    }
    document.dispatchEvent(new Event('portfolio:motion'));
  }
  motionButton?.addEventListener('click', () => {
    paused = !paused;
    try { localStorage.setItem('portfolio-motion', paused ? 'paused' : 'playing'); } catch {}
    motionState();
  });
  motionState();
  function measure() {
    const now = parts[active]?.el;
    parts = split();
    if (now) active = Math.max(0, parts.findIndex(part => part.el === now || part.el.contains(now) || now.contains(part.el)));
    bounds = parts.map(({ el, section, first }) => {
      const top = section.offsetTop + (el === section || first ? 0 : el.offsetTop), end = section.offsetTop + (el === section ? 0 : el.offsetTop) + el.offsetHeight;
      return { top, height: end - top };
    });
  }
  function setActive(index) {
    active = index;
    const { section } = parts[index];
    document.body.dataset.sectionTheme = section.id;
    links.forEach(link => {
      const selected = link.hash === '#' + section.id;
      link.classList.toggle('active', selected);
      if (selected) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => { if (!entry.isIntersecting || frame) return; const index = parts.findIndex(part => part.el === entry.target); if (index >= 0) setActive(index); });
  }, { rootMargin: '-35% 0px -35% 0px', threshold: 0 });
  sections.forEach(({ el, pieces }) => [el, ...pieces].forEach(part => observer.observe(part)));
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    root.classList.remove('is-section-scrolling');
    focusTarget = null;
  }
  function nearest() {
    const point = scrollY + innerHeight * .4;
    const found = bounds.findIndex(box => point >= box.top && point < box.top + box.height);
    return found < 0 ? active : found;
  }
  function go(index, keyboard = false, historyMode = 'push') {
    if (index < 0 || index >= parts.length) return;
    stop();
    const { el: target, id } = parts[index];
    const top = Math.min(bounds[index].top, document.documentElement.scrollHeight - innerHeight);
    const from = scrollY, distance = top - from;
    const duration = reduced.matches ? 0 : Math.min(1150, 760 + Math.abs(distance) * .12);
    const start = performance.now();
    focusTarget = keyboard ? target : null;
    setActive(index);
    root.classList.add('is-section-scrolling');
    function settle() {
      frame = 0;
      root.classList.remove('is-section-scrolling');
      unlockAt = performance.now() + 100;
      if (historyMode !== 'none' && location.hash !== '#' + id) history[historyMode === 'replace' ? 'replaceState' : 'pushState'](null, '', '#' + id);
      if (focusTarget) {
        focusTarget.setAttribute('tabindex', '-1');
        focusTarget.focus({ preventScroll: true });
        focusTarget = null;
      }
    }
    if (!duration || Math.abs(distance) < 2) { scrollTo(0, top); settle(); return; }
    function travel(now) {
      const progress = Math.min(1, (now - start) / duration);
      const eased = progress < .5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
      scrollTo(0, from + distance * eased);
      if (progress < 1) frame = requestAnimationFrame(travel);
      else settle();
    }
    frame = requestAnimationFrame(travel);
  }
  function atEdge(index, direction) {
    const box = bounds[index];
    return direction > 0 ? scrollY + innerHeight >= box.top + box.height - 4 : scrollY <= box.top + 4;
  }
  function nestedScroll(target, direction) {
    for (let node = target instanceof Element ? target : null; node && node !== document.body; node = node.parentElement) {
      if (node.scrollHeight > node.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(node).overflowY)) {
        if (direction > 0 ? node.scrollTop + node.clientHeight < node.scrollHeight - 2 : node.scrollTop > 2) return true;
      }
    }
    return false;
  }
  addEventListener('wheel', event => {
    if (!desktop.matches || reduced.matches || root.classList.contains('intro-active') || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const now = performance.now(), gap = now - wheelTime;
    wheelTime = now;
    if (frame || now < unlockAt || (consumed && gap < 190)) { event.preventDefault(); return; }
    if (gap >= 190) { consumed = false; wheelAmount = 0; }
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
    const direction = Math.sign(delta), index = nearest();
    if (!direction || nestedScroll(event.target, direction) || !atEdge(index, direction)) return;
    const next = index + direction;
    if (next < 0 || next >= parts.length) return;
    event.preventDefault();
    if (Math.sign(wheelAmount) !== direction) wheelAmount = 0;
    wheelAmount += delta;
    if (Math.abs(wheelAmount) >= 34) { consumed = true; wheelAmount = 0; go(next, false, 'replace'); }
  }, { passive: false });
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const link = event.target.closest('a[href^="#"]');
    const index = link ? partOf(link.hash) : -1;
    if (index < 0) return;
    event.preventDefault();
    measure();
    go(index, event.detail === 0);
  });
  addEventListener('keydown', event => {
    if (event.key === 'Escape') { stop(); return; }
    if (event.defaultPrevented || root.classList.contains('intro-active') || !desktop.matches || reduced.matches || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target.closest('input,textarea,select,button,a,[contenteditable="true"]')) return;
    const direction = ['ArrowDown', 'PageDown', ' '].includes(event.key) ? (event.shiftKey ? -1 : 1) : ['ArrowUp', 'PageUp'].includes(event.key) ? -1 : 0;
    const index = nearest();
    if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); go(event.key === 'Home' ? 0 : parts.length - 1, true); }
    else if (direction && atEdge(index, direction) && index + direction >= 0 && index + direction < parts.length) {
      event.preventDefault();
      if (!frame) go(index + direction, true);
    }
  });
  addEventListener('touchstart', stop, { passive: true });
  addEventListener('pointerdown', stop, { passive: true });
  addEventListener('popstate', () => {
    measure();
    const index = partOf(location.hash);
    go(index < 0 ? 0 : index, false, 'none');
  });
  // window got resized nobody panic
  let aligned = true;
  addEventListener('scroll', () => { if (!frame) aligned = Math.abs(scrollY - (bounds[nearest()]?.top ?? 0)) < 5; }, { passive: true });
  addEventListener('resize', () => {
    stop(); measure();
    if (aligned && desktop.matches && !root.classList.contains('intro-active')) scrollTo({ top: bounds[active].top, behavior: 'instant' });
  }, { passive: true });
  new ResizeObserver(measure).observe(document.querySelector('main'));
  document.fonts.ready.then(measure);
  document.addEventListener('portfolio:ready', () => { measure(); setActive(nearest()); });
  reduced.addEventListener('change', () => { stop(); motionState(); });
  addEventListener('pagehide', stop);
  measure();
  setActive(nearest());
})();
