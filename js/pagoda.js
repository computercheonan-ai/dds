(() => {
  const section = document.querySelector('#pagoda');
  const levels = window.PAGODA_LEVELS;
  const buttons = [...section.querySelectorAll('.levels button')];
  if (levels?.length !== buttons.length) return;

  const controls = section.querySelector('.levels');
  const pill = controls.querySelector('.levels-pill');
  const tower = section.querySelector('.tower-image');
  const marker = tower.querySelector('.pagoda-marker');
  const band = marker.querySelector('.pagoda-band');
  const leader = marker.querySelector('.pagoda-leader');
  const panel = section.querySelector('#pagoda-detail');
  const image = panel.querySelector('.asset-image');
  const imagePath = panel.querySelector('.asset-path');
  const caption = panel.querySelector('figcaption');
  const title = panel.querySelector('h3');
  const english = title.querySelector('[lang="en"]');
  const description = panel.querySelector('p');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const easing = 'cubic-bezier(.65, 0, .35, 1)';
  // Dimensions and alpha bounds come from the supplied tower.webp.
  const towerWidth = 886;
  const towerHeight = 1600;

  let selected = 0;
  let activeAnimation;
  const labels = levels.map((level) => {
    const label = document.createElement('span');
    label.className = 'pagoda-level-label';
    label.textContent = level.name;
    marker.append(label);
    return label;
  });

  const preloaded = levels.map((level) => {
    const photo = new Image();
    photo.src = level.img;
    photo.decode().catch(() => {});
    return photo;
  });

  function findBand(level, scale, imageX, imageY) {
    const [start, end] = level.band;
    const [left, right] = level.silhouette;
    const x = Math.max(0, imageX + left * scale - 8);
    const rightEdge = Math.min(tower.clientWidth, imageX + right * scale + 8);
    const y = imageY + towerHeight * scale * start / 100;
    const height = towerHeight * scale * (end - start) / 100;
    return { x, y, width: rightEdge - x, height, middle: y + height / 2 };
  }

  function moveIndicators() {
    const button = buttons[selected];
    const buttonRect = button.getBoundingClientRect();
    const controlsRect = controls.getBoundingClientRect();
    pill.style.translate = `${buttonRect.left - controlsRect.left}px ${buttonRect.top - controlsRect.top}px`;
    pill.style.width = buttonRect.width + 'px';
    pill.style.height = buttonRect.height + 'px';

    const width = tower.clientWidth;
    const height = tower.clientHeight;
    if (!width || !height) return;
    const scale = Math.min(width / towerWidth, height / towerHeight);
    const imageX = (width - towerWidth * scale) / 2;
    const imageY = height - towerHeight * scale;
    const bounds = levels.map((level) => findBand(level, scale, imageX, imageY));
    const labelRight = Math.max(66, bounds[0].x - 24);
    for (const [index, label] of labels.entries()) {
      label.style.right = width - labelRight + 'px';
      label.style.top = bounds[index].middle + 'px';
      label.classList.toggle('is-selected', index === selected);
    }
    const box = bounds[selected];
    band.style.translate = `${box.x}px ${box.y}px`;
    band.style.width = box.width + 'px';
    band.style.height = box.height + 'px';

    const lineStart = labelRight + 5;
    leader.style.translate = `${lineStart}px ${box.middle}px`;
    leader.style.width = Math.max(8, box.x - lineStart) + 'px';
  }

  function showLevel(index) {
    const level = levels[index];
    if (image.getAttribute('src') !== level.img) {
      const photo = preloaded[index];
      image.parentElement.classList.toggle('is-loaded', photo.complete && photo.naturalWidth > 0);
      image.src = level.img;
    }
    image.alt = '경천사 십층석탑 ' + level.caption;
    imagePath.textContent = level.img;
    caption.textContent = level.caption;
    title.firstChild.data = level.name + ' ';
    english.textContent = level.en;
    description.textContent = level.description;
  }

  function select(index) {
    if (selected === index) return;
    selected = index;
    section.classList.add('is-animated');
    for (const [buttonIndex, button] of buttons.entries()) {
      button.setAttribute('aria-pressed', String(buttonIndex === index));
    }
    moveIndicators();

    if (motion.matches || !panel.animate) {
      activeAnimation?.cancel();
      showLevel(index);
      return;
    }

    const style = getComputedStyle(panel);
    const visible = { opacity: style.opacity, filter: style.filter };
    const dark = { opacity: 0, filter: 'brightness(.3)' };
    activeAnimation?.cancel();
    const animation = panel.animate([
      { ...visible, easing },
      { ...dark, offset: .5, easing },
      { opacity: 1, filter: 'brightness(1)' },
    ], { duration: 500, fill: 'both' });
    activeAnimation = animation;

    let frame;
    let switched = false;
    function switchAtMidpoint() {
      if (activeAnimation !== animation) return;
      if (animation.currentTime < 250) {
        frame = requestAnimationFrame(switchAtMidpoint);
        return;
      }
      showLevel(index);
      switched = true;
    }
    frame = requestAnimationFrame(switchAtMidpoint);

    animation.finished.then(() => {
      cancelAnimationFrame(frame);
      if (activeAnimation !== animation) return;
      if (!switched) showLevel(index);
      animation.cancel();
      activeAnimation = undefined;
    }, () => cancelAnimationFrame(frame));
  }

  for (const [index, button] of buttons.entries()) {
    button.disabled = false;
    button.addEventListener('click', () => select(index));
  }

  motion.addEventListener('change', () => {
    if (!motion.matches) return;
    activeAnimation?.cancel();
    activeAnimation = undefined;
    showLevel(selected);
  });

  section.classList.add('pagoda-enhanced');
  moveIndicators();
  const observer = new ResizeObserver(moveIndicators);
  observer.observe(controls);
  observer.observe(tower);
  for (const button of buttons) observer.observe(button);
})();
