(() => {
  const section = document.querySelector('#puzzle');
  const stage = section.querySelector('.puzzle-stage');
  const board = stage.querySelector('.puzzle-board');
  const artwork = board.querySelector('img');
  const reset = section.querySelector('.puzzle-reset');
  const announce = section.querySelector('.puzzle-announcement');
  const markers = stage.querySelector('.puzzle-markers');
  const clock = section.querySelector('.puzzle-time');
  const moveCount = section.querySelector('.puzzle-moves');
  const solvedCount = section.querySelector('.puzzle-solved');
  const columns = 4;
  const rows = 3;
  const total = columns * rows;
  const stageBreakpoint = 1024;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (number, min, max) => Math.min(Math.max(min, max), Math.max(min, number));

  let pieces = [];
  let geometry;
  let drag;
  let keyboard;
  let moves = 0;
  let solved = 0;
  let startedAt;
  let timer;
  let front = 3;

  const artworkMarkers = [
    ['달', 17.6, 15.2], ['다섯 봉우리', 30.3, 14.7], ['폭포', 36.8, 51],
    ['물결', 58.1, 75.6], ['해', 82.9, 15.2], ['소나무', 87.2, 68.7],
  ];

  for (const [index, [name, x, y]] of artworkMarkers.entries()) {
    const marker = document.createElement('span');
    marker.className = 'puzzle-marker';
    marker.style.left = x + '%';
    marker.style.top = y + '%';
    marker.style.setProperty('--marker-delay', 150 + index * 80 + 'ms');
    marker.textContent = name;
    markers.append(marker);
  }

  function geometryForStage() {
    const stageRect = stage.getBoundingClientRect();
    const boardRect = board.getBoundingClientRect();
    return {
      width: stageRect.width, height: stageRect.height,
      boardX: boardRect.left - stageRect.left, boardY: boardRect.top - stageRect.top,
      boardWidth: boardRect.width, boardHeight: boardRect.height,
      tileWidth: boardRect.width / columns, tileHeight: boardRect.height / rows,
      below: innerWidth <= stageBreakpoint,
    };
  }

  function home(piece) {
    return [
      geometry.boardX + (piece.index % columns) * geometry.tileWidth,
      geometry.boardY + Math.floor(piece.index / columns) * geometry.tileHeight,
    ];
  }

  function place(piece, x, y, angle = 0, padding = 0) {
    piece.x = clamp(x, padding, geometry.width - geometry.tileWidth - padding);
    piece.y = clamp(y, padding, geometry.height - geometry.tileHeight - padding);
    piece.angle = angle;
    piece.element.style.translate = `${piece.x}px ${piece.y}px`;
    piece.element.style.rotate = angle + 'deg';
  }

  function rotationPadding(angle) {
    const { tileWidth: w, tileHeight: h } = geometry;
    const rad = Math.abs(angle) * Math.PI / 180;
    return 10 + Math.max(0, (w * Math.cos(rad) + h * Math.sin(rad) - w) / 2, (h * Math.cos(rad) + w * Math.sin(rad) - h) / 2);
  }

  function refreshCounts() {
    moveCount.textContent = '이동 ' + moves;
    solvedCount.textContent = '맞춘 조각 ' + solved + '/' + total;
  }

  function updateTime() {
    if (startedAt === undefined) return;
    const seconds = Math.floor((performance.now() - startedAt) / 1000);
    const minutes = String(Math.floor(seconds / 60)).padStart(2, '0');
    clock.textContent = `시간 ${minutes}:${String(seconds % 60).padStart(2, '0')}`;
  }

  function startTime() {
    if (startedAt !== undefined) return;
    startedAt = performance.now();
    timer = setInterval(updateTime, 250);
  }

  function notify() {
    section.dispatchEvent(new Event('puzzle:change', { bubbles: true }));
  }

  function shuffle(animate) {
    if (drag) finishPointer(drag.id, true);
    if (keyboard) finishKeyboard(true);
    clearInterval(timer);
    startedAt = undefined;
    clock.textContent = '시간 00:00';
    moves = 0;
    solved = 0;
    front = 3;
    refreshCounts();
    section.classList.remove('is-complete');
    markers.hidden = true;
    announce.textContent = animate ? '퍼즐 조각을 다시 섞었습니다.' : '';
    arrangePieces(animate);
    notify();
  }

  function arrangePieces(animate, keepPlaced = false) {
    stage.classList.toggle('is-shuffling', animate);
    const slots = Array.from({ length: total }, (_, index) => index);
    for (let i = slots.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }

    for (const piece of pieces) {
      if (keepPlaced && piece.locked) {
        piece.element.classList.remove('is-snapping');
        place(piece, ...home(piece));
        continue;
      }
      const slot = slots[piece.index];
      const { tileWidth: w, tileHeight: h, boardX, boardWidth, boardHeight, width, below } = geometry;
      let x;
      let y;
      let sideStart = 0;
      let sideEnd = width;
      if (below) {
        x = (slot % columns) * w;
        y = boardHeight + 24 + Math.floor(slot / columns) * h;
      } else {
        const side = slot < 6 ? 0 : 1;
        const col = slot % 2;
        const row = Math.floor((slot % 6) / 2);
        sideStart = side ? boardX + boardWidth : 0;
        sideEnd = side ? width : boardX;
        const sideWidth = sideEnd - sideStart;
        x = sideStart + (col + .5) * sideWidth / 2 - w / 2;
        y = row * h;
      }
      piece.locked = false;
      piece.element.classList.remove('is-placed', 'is-snapping');
      piece.element.disabled = false;
      piece.element.style.zIndex = String(2 + slot);
      const angle = Math.random() * 12 - 6;
      const padding = rotationPadding(angle);
      const scatteredX = clamp(x + (Math.random() - .5) * w * .2, sideStart + padding, sideEnd - w - padding);
      place(piece, scatteredX, y + (Math.random() - .5) * h * .2, angle, padding);
    }
  }

  function bringForward(piece) {
    stage.classList.remove('is-shuffling');
    piece.element.style.zIndex = String(++front + total);
  }

  function drop(piece) {
    moves++;
    const [x, y] = home(piece);
    if (Math.hypot(piece.x - x, piece.y - y) <= 40) {
      const wasFocused = document.activeElement === piece.element;
      piece.locked = true;
      piece.element.classList.add('is-placed', 'is-snapping');
      piece.element.style.zIndex = '1';
      piece.element.disabled = true;
      place(piece, x, y);
      solved++;
      announce.textContent = `조각을 맞췄습니다. ${solved}/${total}`;
      if (wasFocused) (pieces.find((item) => !item.locked)?.element || reset).focus({ preventScroll: true });
    } else {
      announce.textContent = '조각을 놓았습니다. 다른 위치로 옮길 수 있습니다.';
    }
    refreshCounts();
    if (solved === total) {
      updateTime();
      clearInterval(timer);
      section.classList.add('is-complete');
      markers.hidden = false;
      announce.textContent = '퍼즐 완성. 그림 위에 여섯 가지 소재 이름이 나타났습니다.';
    }
    notify();
  }

  function startPointer(event, piece) {
    if (event.button !== 0 || drag || keyboard || piece.locked) return;
    event.preventDefault();
    piece.element.setPointerCapture(event.pointerId);
    drag = {
      id: event.pointerId, piece, moved: false,
      clientX: event.clientX, clientY: event.clientY,
      scrollX: scrollX, scrollY: scrollY, x: piece.x, y: piece.y, angle: piece.angle,
    };
  }

  function movePointer(event) {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.clientX + scrollX - drag.scrollX;
    const dy = event.clientY - drag.clientY + scrollY - drag.scrollY;
    if (!drag.moved && Math.hypot(dx, dy) < 3) return;
    if (!drag.moved) {
      drag.moved = true;
      bringForward(drag.piece);
      drag.piece.element.classList.add('is-dragging');
      section.classList.add('is-dragging');
      startTime();
      notify();
    }
    place(drag.piece, drag.x + dx, drag.y + dy);
  }

  function finishPointer(id, cancelled) {
    if (drag?.id !== id) return;
    const finished = drag;
    drag = undefined;
    const { piece } = finished;
    if (piece.element.hasPointerCapture(id)) piece.element.releasePointerCapture(id);
    if (!finished.moved) return;
    piece.element.classList.remove('is-dragging');
    section.classList.remove('is-dragging');
    if (cancelled) {
      place(piece, finished.x, finished.y, finished.angle);
      notify();
    } else {
      drop(piece);
    }
  }

  function finishKeyboard(cancelled) {
    const held = keyboard;
    keyboard = undefined;
    held.piece.element.classList.remove('is-dragging');
    section.classList.remove('is-dragging');
    if (cancelled) place(held.piece, held.x, held.y, held.angle);
    if (!cancelled && held.moved) drop(held.piece);
    else notify();
  }

  function handleKey(event, piece) {
    if (drag || piece.locked) return;
    if (event.key === 'Escape' && keyboard?.piece === piece) {
      event.preventDefault();
      finishKeyboard(true);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (event.repeat) return;
      if (keyboard?.piece === piece) {
        finishKeyboard(false);
        return;
      }
      if (keyboard) finishKeyboard(true);
      keyboard = { piece, x: piece.x, y: piece.y, angle: piece.angle, moved: false };
      bringForward(piece);
      piece.element.classList.add('is-dragging');
      section.classList.add('is-dragging');
      announce.textContent = '방향키로 옮긴 뒤 Enter를 눌러 놓으세요.';
      notify();
      return;
    }
    if (keyboard?.piece !== piece) return;
    const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!direction) return;
    event.preventDefault();
    const step = event.shiftKey ? 32 : 12;
    keyboard.moved = true;
    startTime();
    place(piece, piece.x + direction[0] * step, piece.y + direction[1] * step);
  }

  function resize() {
    const next = geometryForStage();
    if (!next.tileWidth || !next.tileHeight) return;
    if (!geometry) {
      geometry = next;
      shuffle(false);
      return;
    }
    const previous = geometry;
    if (previous.width === next.width && previous.height === next.height && previous.below === next.below) return;
    if (drag) finishPointer(drag.id, true);
    if (keyboard) finishKeyboard(true);
    stage.classList.remove('is-shuffling');
    geometry = next;
    if (previous.below !== next.below) {
      arrangePieces(false, true);
      return;
    }
    for (const piece of pieces) {
      piece.element.classList.remove('is-snapping');
      if (piece.locked) place(piece, ...home(piece));
      else place(piece, piece.x * next.width / previous.width, piece.y * next.height / previous.height, piece.angle, piece.angle ? rotationPadding(piece.angle) : 0);
    }
  }

  function enable() {
    stage.style.setProperty('--puzzle-art', 'url("' + artwork.src + '")');
    const fragment = document.createDocumentFragment();
    pieces = Array.from({ length: total }, (_, index) => {
      const element = document.createElement('button');
      element.type = 'button';
      element.className = 'puzzle-piece';
      element.setAttribute('aria-label', '퍼즐 조각 ' + (index + 1));
      element.style.backgroundPosition = `${index % columns / (columns - 1) * 100}% ${Math.floor(index / columns) / (rows - 1) * 100}%`;
      const piece = { index, element, x: 0, y: 0, angle: 0, locked: false };
      element.addEventListener('pointerdown', (event) => startPointer(event, piece));
      element.addEventListener('pointermove', movePointer);
      element.addEventListener('pointerup', (event) => { movePointer(event); finishPointer(event.pointerId, false); });
      element.addEventListener('pointercancel', (event) => finishPointer(event.pointerId, true));
      element.addEventListener('lostpointercapture', (event) => finishPointer(event.pointerId, true));
      element.addEventListener('keydown', (event) => handleKey(event, piece));
      element.addEventListener('blur', () => { if (keyboard?.piece === piece) finishKeyboard(true); });
      fragment.append(element);
      return piece;
    });
    stage.append(fragment);
    stage.classList.add('is-playable');
    reset.disabled = false;
    reset.addEventListener('click', () => shuffle(true));
    resize();
    new ResizeObserver(resize).observe(stage);
  }

  if (artwork.complete && artwork.naturalWidth) enable();
  else artwork.addEventListener('load', enable, { once: true });
})();
