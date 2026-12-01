(() => {
  const hero = document.querySelector('#hero');
  const stage = hero.querySelector('.hero-image');
  const fallback = stage.querySelector('.hero-placeholder');
  const canvas = stage.querySelector('.hero-canvas');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const radians = Math.PI / 180;
  const dragPitchLimit = 20 * radians;
  const cursorYawAngle = 48 * radians;
  const cursorPitchAngle = 33.6 * radians;
  const cursorYawLimit = 52 * radians;
  const viewPitchLimit = 36 * radians;
  const turnSpeed = .55 * radians;
  const pitchSpeed = .25 * radians;
  const maxCoastSpeed = 400 * radians;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  const motion = {
    yaw: 0,
    pitch: 0,
    coast: 0,
    hoverYaw: 0,
    hoverPitch: 0,
    hoverYawSpeed: 0,
    hoverPitchSpeed: 0,
    targetYaw: 0,
    targetPitch: 0,
    floatPhase: 0,
    floatAmplitude: 1,
  };

  let pointer = null;
  let cursorPresent = false;
  let inView = false;
  let contextLost = false;
  let frame = 0;
  let previousFrame = 0;
  let ready = false;

  async function initialize() {
    if (!window.HeroThree || !window.pensiveBodhisattvaGLB) {
      document.dispatchEvent(new Event('hero3d:fail'));
      return;
    }
    const { THREE, GLTFLoader, RoomEnvironment } = window.HeroThree;
    let renderer;
    try {
      const context = canvas.getContext('webgl2', { alpha: true, antialias: true, depth: true });
      if (!context) {
        document.dispatchEvent(new Event('hero3d:fail'));
        return;
      }
      renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
      renderer.setClearColor(0, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;

      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 12);
      camera.position.z = 4;
      const tilt = new THREE.Group();
      const turn = new THREE.Group();
      tilt.add(turn);
      scene.add(tilt);

      const key = new THREE.DirectionalLight(0xffe8cf, 2.2);
      key.position.set(-2, 3, 4);
      const rim = new THREE.DirectionalLight(0xffddc2, 1.5);
      rim.position.set(2, 2, -3);
      scene.add(key, rim);

      let environmentTarget;
      function setEnvironment() {
        environmentTarget?.dispose();
        const room = new RoomEnvironment();
        const generator = new THREE.PMREMGenerator(renderer);
        environmentTarget = generator.fromScene(room, .04);
        scene.environment = environmentTarget.texture;
        room.dispose();
        generator.dispose();
      }

      const encoded = window.pensiveBodhisattvaGLB;
      delete window.pensiveBodhisattvaGLB;
      const bytes = decodeModel(encoded);
      const gltf = await new GLTFLoader().parseAsync(bytes.buffer, '');
      // The scan faces away from the camera after the Z-up to Y-up conversion.
      gltf.scene.rotation.y = Math.PI;
      turn.add(gltf.scene);
      const geometry = gltf.scene.getObjectByProperty('isMesh', true).geometry;
      const bounds = getPitchBounds(geometry.attributes.position);

      let worldUnitsPerPixel = 0;
      let centerY = 0;
      let currentWidth = 0;
      let currentHeight = 0;

      function resize() {
        const { width, height } = stage.getBoundingClientRect();
        if (width <= 12 || height <= 16) return;
        currentWidth = width;
        currentHeight = height;
        const framing = Math.max(1 / .92, (bounds.top + bounds.bottom) / (1 - 16 / height));
        worldUnitsPerPixel = Math.max(framing / height, 2 * bounds.radius / (width - 12));
        const halfHeight = height * worldUnitsPerPixel / 2;
        const halfWidth = width * worldUnitsPerPixel / 2;
        centerY = halfHeight - bounds.bottom - 6 * worldUnitsPerPixel;
        camera.left = -halfWidth;
        camera.right = halfWidth;
        camera.top = halfHeight;
        camera.bottom = -halfHeight;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5, Math.sqrt(1200000 / (width * height))));
        renderer.setSize(width, height, false);
        schedule();
      }

      function draw(now) {
        frame = 0;
        if (!canDraw() || !currentWidth || !currentHeight) return;
        const dt = previousFrame ? Math.min((now - previousFrame) / 1000, .033) : 0;
        previousFrame = now;
        advance(dt);
        const reduce = reducedMotion.matches;
        const floatPixels = reduce ? 0 : 3 * (1 - Math.cos(motion.floatPhase)) * motion.floatAmplitude;
        tilt.position.y = -centerY + floatPixels * worldUnitsPerPixel;
        tilt.rotation.x = clamp(motion.pitch + motion.hoverPitch, -viewPitchLimit, viewPitchLimit);
        tilt.rotation.y = motion.hoverYaw;
        turn.rotation.y = motion.yaw;
        renderer.render(scene, camera);
        if (!reduce) schedule();
      }

      function schedule() {
        if (canDraw() && !frame) frame = requestAnimationFrame(draw);
      }

      function stop() {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        previousFrame = 0;
      }

      function canDraw() {
        return ready && inView && !document.hidden && !contextLost;
      }

      function setCanvasVisible(visible) {
        canvas.hidden = !visible;
        fallback.hidden = visible;
        stage.classList.toggle('has-model', visible);
      }

      function resetHover() {
        cursorPresent = false;
        motion.targetYaw = 0;
        motion.targetPitch = 0;
        motion.hoverYawSpeed = 0;
        motion.hoverPitchSpeed = 0;
      }

      function followCursor(event) {
        if (reducedMotion.matches || event.pointerType !== 'mouse' || !inView) return;
        if (!pointer && !hero.contains(event.target)) {
          if (cursorPresent) resetHover();
          return;
        }
        if (pointer) return;
        cursorPresent = true;
        motion.targetYaw = clamp(event.clientX / innerWidth * 2 - 1, -1, 1) * cursorYawAngle;
        motion.targetPitch = clamp(event.clientY / innerHeight * 2 - 1, -1, 1) * cursorPitchAngle;
      }

      function releasePointer(event, allowCoast) {
        if (!pointer || pointer.id !== event.pointerId) return;
        motion.coast = allowCoast && !reducedMotion.matches &&
          event.timeStamp - pointer.time < 80 ? pointer.speed : 0;
        pointer = null;
        if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
        if (allowCoast) followCursor(event);
        schedule();
      }

      canvas.addEventListener('pointerdown', (event) => {
        if (pointer || event.button !== 0) return;
        event.preventDefault();
        canvas.setPointerCapture(event.pointerId);
        pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp, speed: 0 };
        motion.coast = 0;
        schedule();
      });

      canvas.addEventListener('pointermove', (event) => {
        if (!pointer || pointer.id !== event.pointerId) return;
        const dx = event.clientX - pointer.x;
        const dy = event.clientY - pointer.y;
        const elapsed = Math.max(.004, (event.timeStamp - pointer.time) / 1000);
        const speed = clamp(dx * turnSpeed / elapsed, -maxCoastSpeed, maxCoastSpeed);
        motion.yaw += dx * turnSpeed;
        motion.pitch = clamp(motion.pitch + dy * pitchSpeed, -dragPitchLimit, dragPitchLimit);
        pointer.speed += (speed - pointer.speed) * (1 - Math.exp(-elapsed / .035));
        pointer.x = event.clientX;
        pointer.y = event.clientY;
        pointer.time = event.timeStamp;
        schedule();
      });

      canvas.addEventListener('pointerup', (event) => releasePointer(event, true));
      canvas.addEventListener('pointercancel', (event) => releasePointer(event, false));
      canvas.addEventListener('lostpointercapture', (event) => releasePointer(event, false));
      canvas.addEventListener('keydown', (event) => {
        const step = 10 * radians;
        switch (event.key) {
          case 'ArrowLeft': motion.yaw -= step; break;
          case 'ArrowRight': motion.yaw += step; break;
          case 'ArrowUp': motion.pitch = clamp(motion.pitch - step, -dragPitchLimit, dragPitchLimit); break;
          case 'ArrowDown': motion.pitch = clamp(motion.pitch + step, -dragPitchLimit, dragPitchLimit); break;
          case 'Home': motion.yaw = 0; motion.pitch = 0; break;
          default: return;
        }
        event.preventDefault();
        motion.coast = 0;
        schedule();
      });

      window.addEventListener('pointermove', followCursor, { passive: true });
      document.documentElement.addEventListener('pointerleave', (event) => {
        if (event.pointerType === 'mouse' && cursorPresent) resetHover();
      });
      window.addEventListener('blur', resetHover);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          motion.coast = 0;
          resetHover();
          stop();
        } else {
          schedule();
        }
      });

      reducedMotion.addEventListener('change', () => {
        resetHover();
        motion.hoverYaw = 0;
        motion.hoverPitch = 0;
        motion.coast = 0;
        schedule();
      });

      canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        contextLost = true;
        stop();
        setCanvasVisible(false);
      });
      canvas.addEventListener('webglcontextrestored', () => {
        contextLost = false;
        setEnvironment();
        setCanvasVisible(true);
        resize();
      });

      setEnvironment();
      ready = true;
      setCanvasVisible(true);
      new ResizeObserver(resize).observe(stage);
      new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        if (inView) {
          schedule();
        } else {
          motion.coast = 0;
          resetHover();
          stop();
        }
      }).observe(stage);
      resize();
      document.dispatchEvent(new Event('hero3d:ready'));
    } catch (error) {
      renderer?.dispose();
      document.dispatchEvent(new Event('hero3d:fail'));
      console.warn('반가사유상 3D를 불러오지 못했습니다.', error);
    }
  }

  function decodeModel(encoded) {
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(encoded);
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  // Bound all horizontal angles and both pitch extremes before framing the model.
  function getPitchBounds(positions) {
    let top = 0;
    let bottom = 0;
    let radius = 0;
    for (let i = 0; i < positions.count; i++) {
      const y = positions.getY(i);
      const radial = Math.hypot(positions.getX(i), positions.getZ(i));
      const topAngle = clamp(Math.atan2(radial, y), 0, viewPitchLimit);
      const bottomAngle = clamp(Math.atan2(radial, -y), 0, viewPitchLimit);
      top = Math.max(top, y * Math.cos(topAngle) + radial * Math.sin(topAngle));
      bottom = Math.max(bottom, -y * Math.cos(bottomAngle) + radial * Math.sin(bottomAngle));
      radius = Math.max(radius, Math.hypot(radial, y * Math.sin(viewPitchLimit)));
    }
    return { top, bottom, radius };
  }

  function advance(dt) {
    if (reducedMotion.matches) return;

    // Integrate short substeps to keep the spring stable at lower frame rates.
    const steps = Math.max(1, Math.ceil(dt * 120));
    const h = dt / steps;
    const stiffness = cursorPresent ? 34 : 14;
    const damping = 2 * Math.sqrt(stiffness) * (cursorPresent ? .66 : 1);
    for (let step = 0; step < steps; step++) {
      motion.hoverYawSpeed += (stiffness * (motion.targetYaw - motion.hoverYaw) - damping * motion.hoverYawSpeed) * h;
      motion.hoverPitchSpeed += (stiffness * (motion.targetPitch - motion.hoverPitch) - damping * motion.hoverPitchSpeed) * h;
      motion.hoverYaw = clamp(motion.hoverYaw + motion.hoverYawSpeed * h, -cursorYawLimit, cursorYawLimit);
      motion.hoverPitch = clamp(motion.hoverPitch + motion.hoverPitchSpeed * h, -viewPitchLimit, viewPitchLimit);
      if (!pointer && motion.coast) {
        const speed = Math.abs(motion.coast);
        const next = Math.max(0, speed - (3 * speed + 150 * radians) * h);
        motion.yaw += Math.sign(motion.coast) * (speed + next) / 2 * h;
        motion.coast = Math.sign(motion.coast) * next;
      }
    }
    motion.floatPhase = (motion.floatPhase + dt * 2 * Math.PI / 5.2) % (2 * Math.PI);
    motion.floatAmplitude += ((pointer ? .3 : 1) - motion.floatAmplitude) * (1 - Math.exp(-dt / .22));
  }

  initialize();
})();
