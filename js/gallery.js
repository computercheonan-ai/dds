(() => {
  const gallery = document.querySelector('#gallery');
  const cards = Array.from(gallery.children);
  if (!cards.length) return;

  const section = gallery.closest('section');
  const panel = document.querySelector('#collection-detail');
  const closeButton = panel.querySelector('.collection-detail-close');
  const detailInfo = panel.querySelector('.collection-detail-info');
  const title = panel.querySelector('h3');
  const description = panel.querySelector('.collection-detail-description');
  const detailNumber = panel.querySelector('.collection-detail-number');
  const source = panel.querySelector('.collection-detail-source');
  let detail;
  let detailFrame = 0;
  let anchorX, anchorY, focusX, focusY;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const xAngle = -26 * Math.PI / 180;
  const yAngle = -32 * Math.PI / 180;
  const directionX = -Math.sin(yAngle);
  const directionY = Math.sin(xAngle) * Math.cos(yAngle);
  const directionLength = Math.hypot(directionX, directionY);
  const dx = directionX / directionLength;
  const dy = directionY / directionLength;

  let spacing;
  let loopLength;
  let wrapStart;
  let current = 0;
  let target = 0;
  let frame = 0;
  let lastTime = 0;
  let touch;
  let dragged = false;

  function getOffset(index) {
    const distance = index * spacing - current - wrapStart;
    return ((distance % loopLength) + loopLength) % loopLength + wrapStart;
  }

  function draw() {
    const selectedOffset = detail && getOffset(detail.index);
    cards.forEach((card, index) => {
      let offset = getOffset(index);
      const layer = cards.length - Math.round((offset - wrapStart) / spacing);
      const isSelected = detail?.index === index;
      let xCorrection = 0;
      let yCorrection = 0;
      if (detail) {
        if (isSelected) {
          xCorrection = (focusX - anchorX - dx * offset) * detail.progress;
          yCorrection = (focusY - anchorY - dy * offset) * detail.progress;
          const angle = 1 - detail.progress;
          card.firstElementChild.style.transform =
            'rotateX(' + -26 * angle + 'deg) rotateY(' + -32 * angle + 'deg) scale(' + (1 + .15 * detail.progress) + ')';
        } else {
          offset += Math.sign(offset - selectedOffset) * 480 * detail.progress;
        }
      }
      card.style.transform = 'translate3d(' + (dx * offset + xCorrection) + 'px,' + (dy * offset + yCorrection) + 'px,0)';
      card.style.zIndex = String(isSelected ? cards.length + 1 : layer);
    });
  }

  function animate(time) {
    frame = 0;
    const seconds = (time - lastTime) / 1000;
    lastTime = time;
    if (motion.matches || Math.abs(target - current) < .1) {
      current = target;
      draw();
      return;
    }
    current += (target - current) * (1 - Math.exp(-12 * seconds));
    draw();
    frame = requestAnimationFrame(animate);
  }

  function shift(distance) {
    if (!distance) return;
    target += distance;
    if (motion.matches) {
      current = target;
      draw();
    } else if (!frame) {
      lastTime = performance.now();
      frame = requestAnimationFrame(animate);
    }
  }

  function measure() {
    const width = cards[0].offsetWidth;
    if (!width) return;
    const newSpacing = width * Math.cos(yAngle) / (2 * dx);
    if (spacing) {
      current *= newSpacing / spacing;
      target *= newSpacing / spacing;
      if (detail) detail.fromPosition *= newSpacing / spacing;
    }
    spacing = newSpacing;
    loopLength = spacing * cards.length;
    wrapStart = -Math.hypot(gallery.clientWidth, gallery.clientHeight) * .75;
    anchorX = cards[0].offsetLeft + cards[0].offsetWidth / 2;
    anchorY = cards[0].offsetTop + cards[0].offsetHeight / 2;
    const p = getComputedStyle(section);
    focusX = gallery.clientWidth * parseFloat(p.getPropertyValue('--detail-x')) / 100;
    focusY = gallery.clientHeight * parseFloat(p.getPropertyValue('--detail-y')) / 100;
    if (detail && !detail.closing) {
      detail.destination = getDetailPosition(detail.index);
      if (detail.progress === 1) current = target = detail.destination;
    }
    draw();
  }

  function getDetailPosition(index) {
    const projection = (focusX - anchorX) * dx + (focusY - anchorY) * dy;
    const position = index * spacing - projection;
    return position + Math.round((current - position) / loopLength) * loopLength;
  }

  function easeInOut(t) {
    return t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
  }

  function updateDetail(now) {
    detailFrame = 0;
    const elapsed = motion.matches ? 700 : now - detail.started;
    const closeDelay = detail.closing ? 100 : 0;
    const progress = easeInOut(Math.min(1, Math.max(0, (elapsed - closeDelay) / 600)));
    detail.progress = detail.closing ? detail.fromProgress * (1 - progress) : progress;
    if (!detail.closing) {
      current = detail.fromPosition + (detail.destination - detail.fromPosition) * progress;
      target = current;
      if (elapsed >= 450 && !detail.focused) {
        detail.focused = true;
        closeButton.focus({ preventScroll: true });
      }
    }
    draw();
    if (elapsed < 700) {
      detailFrame = requestAnimationFrame(updateDetail);
    } else if (detail.closing) {
      panel.hidden = true;
      section.classList.remove('is-detail-active');
      const link = cards[detail.index].firstElementChild;
      link.style.removeProperty('transform');
      link.setAttribute('aria-expanded', 'false');
      gallery.inert = false;
      link.focus({ preventScroll: true });
      detail = undefined;
      draw();
    }
  }

  function openDetail(index) {
    cancelAnimationFrame(frame);
    frame = 0;
    const item = window.ITEMS[index];
    const link = cards[index].firstElementChild;
    detailNumber.textContent = 'No. ' + item.n;
    title.textContent = item.name;
    const fields = [
      ['시대', item.era],
      ['소장품 번호', item.no],
      ['크기', item.size || '공식 소장품 정보에서 확인'],
      ['분류', item.cat],
      ['지정', item.des === '–' ? '' : item.des],
    ];
    detailInfo.replaceChildren();
    for (const [label, value] of fields) {
      if (!value) continue;
      const term = document.createElement('dt');
      const definition = document.createElement('dd');
      term.textContent = label;
      definition.textContent = value;
      detailInfo.append(term, definition);
    }
    description.textContent = item.description || '';
    description.hidden = !item.description;
    source.href = link.href;
    link.setAttribute('aria-expanded', 'true');
    const bounds = section.getBoundingClientRect();
    if (Math.abs(bounds.top) > 4) {
      section.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    detail = {
      index,
      fromPosition: current,
      destination: getDetailPosition(index),
      started: performance.now(),
      progress: 0,
    };
    section.classList.add('is-detail-active');
    panel.hidden = false;
    panel.inert = false;
    panel.scrollTop = 0;
    panel.getBoundingClientRect();
    panel.classList.add('is-open');
    gallery.inert = true;
    if (motion.matches) updateDetail(detail.started);
    else detailFrame = requestAnimationFrame(updateDetail);
  }

  function closeDetail() {
    if (!detail || detail.closing) return;
    cancelAnimationFrame(detailFrame);
    panel.classList.remove('is-open');
    panel.inert = true;
    detail.closing = true;
    detail.started = performance.now();
    detail.fromProgress = detail.progress;
    if (motion.matches) updateDetail(detail.started);
    else detailFrame = requestAnimationFrame(updateDetail);
  }

  closeButton.addEventListener('click', closeDetail);
  document.addEventListener('click', (event) => {
    if (detail && !panel.contains(event.target) && !gallery.contains(event.target)) closeDetail();
  });
  document.addEventListener('keydown', (event) => {
    if (detail && event.key === 'Escape') closeDetail();
  });

  function sampleEdges(image, frame) {
    if (!image.naturalWidth) return;
    const width = 28;
    const height = 38;
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const drawnWidth = image.naturalWidth * scale;
    const drawnHeight = image.naturalHeight * scale;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.drawImage(image, (width - drawnWidth) / 2, (height - drawnHeight) / 2, drawnWidth, drawnHeight);

    function edgeColor(x, y, w, h) {
      const { data } = context.getImageData(x, y, w, h);
      const sum = [0, 0, 0];
      for (let i = 0; i < data.length; i += 4) {
        for (let channel = 0; channel < 3; channel++) sum[channel] += data[i + channel];
      }
      return 'rgb(' + sum.map((total) => Math.round(total * .72 / (w * h))).join(',') + ')';
    }

    frame.style.setProperty('--card-top', edgeColor(0, 0, width, 2));
    frame.style.setProperty('--card-side', edgeColor(width - 2, 0, 2, height));
  }

  for (const card of cards) {
    const link = card.firstElementChild;
    const image = card.querySelector('img');
    const picture = image.parentElement;
    const name = card.querySelector('.card-name');
    const meta = card.querySelector('.card-meta');
    const caption = document.createElement('span');
    caption.className = 'gallery-caption';
    caption.setAttribute('aria-hidden', 'true');
    caption.append(name, meta);
    picture.append(caption);
    link.setAttribute('aria-label', name.textContent + ', ' + meta.textContent);
    link.setAttribute('aria-haspopup', 'dialog');
    link.setAttribute('aria-controls', panel.id);
    link.setAttribute('aria-expanded', 'false');
    link.addEventListener('click', (event) => {
      if (event.defaultPrevented || dragged || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openDetail(cards.indexOf(card));
    });
    image.draggable = false;
    image.loading = 'eager';
    if (image.complete) sampleEdges(image, picture);
    else image.addEventListener('load', () => sampleEdges(image, picture), { once: true });

    link.addEventListener('focus', () => {
      if (detail || !link.matches(':focus-visible')) return;
      cancelAnimationFrame(frame);
      frame = 0;
      const position = cards.indexOf(card) * spacing;
      target = position + Math.round((current - position) / loopLength) * loopLength;
      current = target;
      draw();
      const { top, bottom } = link.getBoundingClientRect();
      if (top < 0 || bottom > window.innerHeight) {
        section.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    });
  }

  section.classList.add('has-diagonal-gallery');
  gallery.classList.add('is-diagonal');
  measure();
  new ResizeObserver(measure).observe(gallery);

  gallery.addEventListener('wheel', (event) => {
    const mode = event.deltaMode;
    if (detail || !event.target.closest('a') || !event.deltaY || event.ctrlKey) return;
    event.preventDefault();
    const unit = mode === 1 ? 16 : mode === 2 ? gallery.clientHeight : 1;
    shift(event.deltaY * unit);
  }, { passive: false });

  gallery.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary) return;
    dragged = false;
    if (detail || event.pointerType !== 'touch' || !event.target.closest('a')) return;
    touch = { id: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX };
  });

  gallery.addEventListener('pointermove', (event) => {
    if (touch?.id !== event.pointerId) return;
    if (!dragged) {
      const x = Math.abs(event.clientX - touch.x);
      const y = Math.abs(event.clientY - touch.y);
      if (y > 8 && y >= x) {
        touch = undefined;
        return;
      }
      if (x <= 8) return;
      dragged = true;
      gallery.setPointerCapture(event.pointerId);
    }
    shift(touch.lastX - event.clientX);
    touch.lastX = event.clientX;
  });

  for (const type of ['pointerup', 'pointercancel']) {
    gallery.addEventListener(type, (event) => {
      if (touch?.id === event.pointerId) touch = undefined;
    });
  }

  gallery.addEventListener('click', (event) => {
    if (dragged && event.detail > 0) event.preventDefault();
    dragged = false;
  }, true);
})();
