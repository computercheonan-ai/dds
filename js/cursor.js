(() => {
  const root = document.documentElement;
  const cursor = document.querySelector('.exhibit-cursor');
  const ring = cursor.querySelector('.exhibit-cursor-ring');
  const dot = cursor.querySelector('.exhibit-cursor-dot');
  const hint = cursor.querySelector('.exhibit-cursor-hint');
  const puzzleHint = cursor.querySelector('.exhibit-cursor-puzzle-hint');
  const hero = document.querySelector('#hero');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const clickable = 'a[href], button, [role="button"], label, summary, input, select, textarea';
  let active = false;
  let frame = 0;
  let previous = 0;
  let x = 0, y = 0, ringX = 0, ringY = 0;
  let contextDirty = true;
  let hintStarted = false;

  function hide() {
    active = false;
    root.classList.remove('has-exhibit-cursor');
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    previous = 0;
  }

  function updateContext() {
    contextDirty = false;
    const target = document.elementFromPoint(x, y);
    const bounds = hero.getBoundingClientRect();
    const onHero = y >= bounds.top && y < bounds.bottom;
    const onDarkMenu = Boolean(target?.closest('.site-header nav:not([inert])'));
    const inLoader = root.classList.contains('is-loading');
    const overControl = target?.closest(clickable);
    const puzzle = target?.closest('#puzzle');
    const onPuzzle = Boolean(target?.closest('.puzzle-board, .puzzle-piece'));
    cursor.dataset.puzzleHint = String(onPuzzle && Boolean(puzzle?.querySelector('.puzzle-stage.is-playable')) &&
      !puzzle.classList.contains('is-complete') && !puzzle.classList.contains('is-dragging'));
    cursor.dataset.hero = String(onHero && !inLoader && !onDarkMenu);
    cursor.dataset.darkInk = String(inLoader || (onHero && !onDarkMenu));
    cursor.dataset.expanded = String(inLoader || onHero || Boolean(overControl && !overControl.matches(':disabled, [aria-disabled="true"]')));

    if (onHero && !onDarkMenu && !inLoader && !hintStarted) {
      hintStarted = true;
      cursor.classList.add('is-hint-active');
      setTimeout(() => cursor.classList.remove('is-hint-active'), 5000);
    }
  }

  function render(now) {
    frame = 0;
    if (!active) return;
    if (contextDirty) updateContext();
    const seconds = previous ? Math.min((now - previous) / 1000, .05) : 1 / 60;
    previous = now;
    const ease = reducedMotion.matches ? 1 : 1 - Math.exp(-14 * seconds);
    ringX += (x - ringX) * ease;
    ringY += (y - ringY) * ease;
    const moving = Math.hypot(x - ringX, y - ringY) > .15;
    if (!moving) {
      ringX = x;
      ringY = y;
    }
    ring.style.translate = `${ringX}px ${ringY}px`;
    dot.style.translate = `${x}px ${y}px`;
    if (cursor.classList.contains('is-hint-active')) positionHint(hint, 38);
    if (cursor.dataset.puzzleHint === 'true') positionHint(puzzleHint, cursor.dataset.expanded === 'true' ? 40 : 24);
    root.classList.add('has-exhibit-cursor');
    if (moving) schedule();
    else previous = 0;
  }

  function positionHint(label, offset) {
    const width = label.offsetWidth;
    const height = label.offsetHeight;
    const posX = ringX + offset + width < innerWidth - 8 ? ringX + offset : ringX - offset - width;
    const posY = ringY + offset + height < innerHeight - 8 ? ringY + offset : ringY - offset - height;
    label.style.translate = `${Math.max(8, posX)}px ${Math.max(8, posY)}px`;
  }

  function schedule() {
    if (active && !frame) frame = requestAnimationFrame(render);
  }

  function update() {
    contextDirty = true;
    schedule();
  }

  window.addEventListener('pointermove', (event) => {
    if (!finePointer.matches || event.pointerType !== 'mouse') {
      hide();
      return;
    }
    x = event.clientX;
    y = event.clientY;
    if (!active) {
      ringX = x;
      ringY = y;
      active = true;
    }
    update();
  }, { passive: true });
  window.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse') hide();
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', hide);
  window.addEventListener('blur', hide);
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  document.addEventListener('click', update);
  document.addEventListener('loader:leave', update);
  document.addEventListener('puzzle:change', update);
  finePointer.addEventListener('change', hide);
  reducedMotion.addEventListener('change', update);
})();
