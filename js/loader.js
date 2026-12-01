(() => {
  const loader = document.querySelector('.site-loader');
  const number = loader.querySelector('.loader-number');
  const root = document.documentElement;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const minimumDuration = 2000;
  const maximumDuration = 12000;
  const started = performance.now();
  const pending = new Map([
    ['hero-engine', 10],
    ['hero-model', 60],
    ['hero-poster', 15],
    ['hero-scene', 15],
  ]);
  const inertElements = [];
  let displayed = 0;
  let previous = started;
  let cleanedUp = false;

  function returnToTop() {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }

  function trackResource(event) {
    if (event.target instanceof Element) pending.delete(event.target.id);
  }

  function settleScene() {
    pending.delete('hero-scene');
    pending.delete('hero-engine');
    pending.delete('hero-model');
  }

  function prepareContent() {
    if (cleanedUp) return;
    for (const element of document.querySelectorAll('body > header, body > main, body > footer')) {
      if (element.inert) continue;
      element.inert = true;
      inertElements.push(element);
    }
    const poster = document.querySelector('#hero-poster');
    if (!poster || poster.complete) pending.delete('hero-poster');
  }

  function cleanup() {
    if (cleanedUp) return;
    cleanedUp = true;
    loader.remove();
    root.classList.remove('is-loading', 'is-revealing');
    for (const element of inertElements) element.inert = false;
    document.dispatchEvent(new Event('loader:leave'));
  }

  function reveal() {
    document.removeEventListener('load', trackResource, true);
    document.removeEventListener('error', trackResource, true);
    document.removeEventListener('hero3d:ready', settleScene);
    document.removeEventListener('hero3d:fail', settleScene);
    returnToTop();

    setTimeout(() => {
      if (reduceMotion.matches) {
        cleanup();
        return;
      }
      root.classList.add('is-revealing');
      loader.addEventListener('transitionend', (event) => {
        if (event.target === loader && event.propertyName === 'transform') cleanup();
      });
      setTimeout(cleanup, 1000);
    }, 150);
  }

  function update(now) {
    const elapsed = now - started;
    const seconds = Math.min((now - previous) / 1000, .1);
    previous = now;
    const received = 100 - [...pending.values()].reduce((total, weight) => total + weight, 0);
    const target = Math.min(received, elapsed / minimumDuration * 100);
    const speed = Math.max((target - displayed) * 10, 75);
    displayed = elapsed >= maximumDuration ? 100 : Math.min(target, displayed + speed * seconds);
    const percent = Math.floor(displayed);
    number.textContent = String(percent).padStart(3, '0');
    if (percent === 100) reveal();
    else requestAnimationFrame(update);
  }

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  root.classList.add('is-loading');
  document.addEventListener('load', trackResource, true);
  document.addEventListener('error', trackResource, true);
  document.addEventListener('hero3d:ready', settleScene);
  document.addEventListener('hero3d:fail', settleScene);
  document.addEventListener('DOMContentLoaded', prepareContent, { once: true });
  returnToTop();
  requestAnimationFrame(update);
})();
