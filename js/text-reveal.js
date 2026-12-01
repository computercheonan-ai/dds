(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  if (reducedMotion.matches || !CSS.highlights || !window.IntersectionObserver || !Element.prototype.animate) return;

  const selector = [
    'h1', 'h2', 'h3', 'p', 'dt', 'dd', 'figcaption > strong', 'figcaption',
    'button', 'summary', 'li', '.puzzle-status > span',
    '.site-header a', '.hero-links > a', '.card-number', '.card-name', '.card-meta',
  ].join(', ');
  const scope = 'main > section, footer, .site-header';
  const animationDuration = 600;
  const coveredOffset = 280 / animationDuration;
  const releaseOffset = 320 / animationDuration;
  const ease = 'cubic-bezier(.76, 0, .24, 1)';
  const hiddenText = new Highlight();
  const pending = new Map();
  const running = new Set();
  const layers = new Map();
  const hosts = new Set();
  let stopped = false;

  function rangeOf(node, start = 0, end = node.length) {
    const range = new Range();
    range.setStart(node, start);
    range.setEnd(node, end);
    return range;
  }

  function sameLine(a, b) {
    const overlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return overlap > Math.min(a.height, b.height) * .55;
  }

  function addFragments(node, lines) {
    const { fontSize, lineHeight } = getComputedStyle(node.parentElement);
    const maxHeight = Math.min(parseFloat(fontSize), Math.max(1, parseFloat(lineHeight) - 2) || Infinity);
    const getRects = (range) => Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
    let start = 0;

    while (start < node.length) {
      let end = node.length;
      let range = rangeOf(node, start);
      let rects = getRects(range);
      const first = rects[0];
      if (!first) break;

      if (!rects.every((rect) => sameLine(first, rect))) {
        // Find the last character the browser placed on this visual line.
        let low = start + 1;
        let high = end - 1;
        while (low < high) {
          const middle = Math.ceil((low + high) / 2);
          const probe = getRects(rangeOf(node, start, middle));
          if (probe.every((rect) => sameLine(first, rect))) low = middle;
          else high = middle - 1;
        }
        end = low;
        range = rangeOf(node, start, end);
        rects = getRects(range);
      }

      for (const rect of rects) {
        const height = Math.min(rect.height, maxHeight || rect.height);
        const top = rect.top + (rect.height - height) / 2;
        const bottom = top + height;
        let line = lines.find((item) => sameLine(item, rect));
        if (!line) {
          line = {
            top: rect.top, bottom: rect.bottom, height: rect.height,
            left: rect.left, right: rect.right,
            boxTop: top, boxBottom: bottom,
            ranges: new Set(),
          };
          lines.push(line);
        } else {
          line.left = Math.min(line.left, rect.left);
          line.right = Math.max(line.right, rect.right);
          line.boxTop = Math.min(line.boxTop, top);
          line.boxBottom = Math.max(line.boxBottom, bottom);
        }
        line.ranges.add(range);
      }
      start = end;
    }
  }

  function getLayer(element) {
    const host = element.closest('.site-header nav') || element.closest(scope);
    const underModel = host.id === 'hero' && Boolean(element.closest('.heading'));
    const key = underModel ? element.closest('.heading') : host;
    let layer = layers.get(key);
    if (!layer) {
      layer = document.createElement('div');
      layer.className = underModel ? 'reveal-layer reveal-layer--under' : 'reveal-layer';
      if (!host.matches('.site-header, #hero, #puzzle')) {
        layer.classList.add('reveal-layer--dark');
      }
      layer.setAttribute('aria-hidden', 'true');
      host.classList.add('reveal-host');
      hosts.add(host);
      host.append(layer);
      layers.set(key, layer);
    }
    return layer;
  }

  function playLine(line, delay) {
    const { layer, ranges } = line;
    const origin = layer.getBoundingClientRect();
    const left = Math.round(line.left - origin.left);
    const right = Math.round(line.right - origin.left);
    const top = Math.round(line.boxTop - origin.top);
    const bottom = Math.round(line.boxBottom - origin.top);
    const box = document.createElement('span');
    box.className = 'reveal-box';
    box.style.left = left + 'px';
    box.style.top = top + 'px';
    box.style.width = Math.max(1, right - left) + 'px';
    box.style.height = Math.max(1, bottom - top) + 'px';
    const darkHeader = layer.parentElement.matches('.site-header') &&
      (line.element.closest('nav') || layer.parentElement.dataset.tone !== 'accent');
    if (darkHeader) box.classList.add('reveal-box--dark');
    layer.append(box);

    const animation = box.animate([
      { offset: 0, transform: 'scaleX(0)', transformOrigin: 'left', easing: ease },
      { offset: coveredOffset, transform: 'scaleX(1)', transformOrigin: 'left' },
      { offset: releaseOffset, transform: 'scaleX(1)', transformOrigin: 'right', easing: ease },
      { offset: 1, transform: 'scaleX(0)', transformOrigin: 'right' },
    ], { delay, duration: animationDuration, fill: 'both' });

    const show = () => {
      for (const range of ranges) hiddenText.delete(range);
    };
    const showTimer = setTimeout(show, delay + 300);
    const complete = () => {
      if (!running.delete(complete)) return;
      animation.onfinish = null;
      animation.oncancel = null;
      animation.cancel();
      clearTimeout(showTimer);
      show();
      box.remove();
    };
    running.add(complete);
    animation.onfinish = complete;
    animation.oncancel = complete;
  }

  function playBatch(elements) {
    const lines = [];
    for (const element of elements) {
      const nodes = pending.get(element);
      if (!nodes) continue;
      observer.unobserve(element);
      pending.delete(element);
      const elementLines = [];
      for (const [node, wholeRange] of nodes) {
        hiddenText.delete(wholeRange);
        if (element.contains(node)) addFragments(node, elementLines);
      }
      if (!elementLines.length) continue;

      const layer = getLayer(element);
      for (const line of elementLines) {
        for (const range of line.ranges) hiddenText.add(range);
        lines.push({ ...line, layer, element });
      }
    }
    // Text on each row enters left to right before the following row.
    lines.sort((a, b) => sameLine(a, b) ? a.left - b.left : a.top - b.top);
    const stagger = Math.min(50, 380 / Math.max(1, lines.length - 1));
    for (const [index, line] of lines.entries()) playLine(line, index * stagger);
  }

  const observer = new IntersectionObserver((entries) => {
    playBatch(entries.filter((entry) => entry.intersectionRatio >= .01).map((entry) => entry.target));
  }, { threshold: .01 });

  function prepare() {
    CSS.highlights.set('exhibition-reveal', hiddenText);
    for (const host of document.querySelectorAll(scope)) {
      const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const parent = node.parentElement;
        if (!node.data.trim() || parent.closest('[aria-hidden="true"], .intro-photo-caption, .gallery.is-diagonal, .collection-detail')) continue;
        const group = parent.closest(selector);
        if (!group) continue;
        const range = rangeOf(node);
        if (!pending.has(group)) pending.set(group, []);
        pending.get(group).push([node, range]);
        hiddenText.add(range);
      }
    }
  }

  function clearActive() {
    for (const complete of running) complete();
  }

  function start() {
    if (stopped) return;
    const firstScreen = [];
    for (const element of pending.keys()) {
      if (element.closest('#hero') || element.matches('.site-header > a')) {
        firstScreen.push(element);
      } else {
        observer.observe(element);
      }
    }
    playBatch(firstScreen);
  }

  reducedMotion.addEventListener('change', () => {
    if (!reducedMotion.matches) return;
    stopped = true;
    observer.disconnect();
    clearActive();
    pending.clear();
    for (const layer of layers.values()) layer.remove();
    for (const host of hosts) host.classList.remove('reveal-host');
    CSS.highlights.delete('exhibition-reveal');
  });
  window.addEventListener('resize', clearActive);
  document.fonts?.addEventListener('loadingdone', clearActive);

  prepare();
  if (document.documentElement.classList.contains('is-loading')) {
    document.addEventListener('loader:leave', start, { once: true });
  } else {
    start();
  }
})();
