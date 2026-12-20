/*
 * Snake 3D renderer ("tabletop" view) using Three.js r159 (vendor/three.min.js, global THREE).
 * Same interface as js/render2d.js, so main.js can swap between them:
 *   init(container, theme), render(state, prevSnake, alpha, options), onEvent(ev),
 *   setTheme(theme), setReducedMotion(bool), resize(w, h), dispose()
 * Game rules are unchanged: the snake still moves on the flat grid. Grid x → world X,
 * grid y → world Z (screen-up = grid-up, so arrow keys never need mental rotation).
 */
(function (root) {
  'use strict';

  const TILT = 56 * Math.PI / 180; // camera angle above the board
  const FOV = 38;
  const MAX_PARTICLES = 90;

  function isSupported() {
    if (!root.THREE) return false;
    try {
      const c = document.createElement('canvas');
      return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
    } catch (e) {
      return false;
    }
  }

  function create() {
    const THREE = root.THREE;
    let container = null;
    let renderer = null;
    let scene = null;
    let camera = null;
    let theme = null;
    let reducedMotion = false;
    let viewW = 600;
    let viewH = 400;
    let cols = 0;
    let rows = 0;
    let mode = null;
    let lastState = null;
    let lastTime = performance.now();

    // scene objects
    let hemi = null;
    let sun = null;
    let boardGroup = null;
    let boardMat = null;
    let rimMat = null;
    let gridMat = null;
    let bodyMesh = null;
    let bodyMat = null;
    let headMesh = null;
    let headMat = null;
    let ghostBody = null;
    let ghostHead = null;
    let ghostMat = null;
    let foodMesh = null;
    let foodMat = null;
    let foodRing = null;
    let bonusMesh = null;
    let bonusMat = null;
    let bonusRing = null;
    let particleMesh = null;
    let particleMat = null;
    let popupLayer = null;

    const dummy = new THREE.Object3D();
    const tmpA = new THREE.Vector3();
    const camBase = new THREE.Vector3();
    const camTarget = new THREE.Vector3();
    const particles = [];
    const popups = [];
    let shakeTime = 0;
    let shakeMag = 0;
    let flash = 0;
    const disposables = [];

    function track(obj) {
      disposables.push(obj);
      return obj;
    }

    function color(hex) {
      return new THREE.Color(hex);
    }

    // grid cell → world position (centre of the tile)
    function world(x, y, out) {
      return out.set(x - (cols - 1) / 2, 0, y - (rows - 1) / 2);
    }

    function init(targetContainer, initialTheme) {
      container = targetContainer;
      theme = initialTheme;

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.setClearColor(0x000000, 0);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      const canvas = renderer.domElement;
      canvas.className = 'game-canvas';
      canvas.setAttribute('aria-label', 'Python Rush game board (3D view)');
      canvas.setAttribute('role', 'img');
      canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); });

      container.innerHTML = '';
      if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
      container.appendChild(canvas);

      popupLayer = document.createElement('div');
      popupLayer.className = 'popup-layer-3d';
      popupLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;';
      container.appendChild(popupLayer);

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 400);

      hemi = new THREE.HemisphereLight(0xffffff, 0x222233, 1.6);
      scene.add(hemi);
      sun = new THREE.DirectionalLight(0xffffff, 2.4);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.bias = -0.0008;
      sun.shadow.normalBias = 0.02;
      scene.add(sun);
      scene.add(sun.target);

      // shared materials
      boardMat = track(new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05 }));
      rimMat = track(new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.2, emissiveIntensity: 0.6, transparent: true }));
      gridMat = track(new THREE.LineBasicMaterial({ transparent: true, opacity: 0.55 }));
      bodyMat = track(new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.1 }));
      headMat = track(new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1 }));
      ghostMat = track(new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.28, depthWrite: false }));
      foodMat = track(new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.1, emissiveIntensity: 0.35 }));
      bonusMat = track(new THREE.MeshStandardMaterial({ roughness: 0.2, metalness: 0.3, emissiveIntensity: 0.5, flatShading: true }));
      particleMat = track(new THREE.MeshBasicMaterial({ transparent: true }));

      // food: sphere + stem + glowing floor ring (so the tile is always clear in perspective)
      foodMesh = new THREE.Group();
      const sphere = new THREE.Mesh(track(new THREE.SphereGeometry(0.3, 20, 14)), foodMat);
      sphere.castShadow = true;
      const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 6)), foodMat);
      stem.position.y = 0.34;
      stem.rotation.z = -0.4;
      foodMesh.add(sphere, stem);
      scene.add(foodMesh);
      foodRing = new THREE.Mesh(track(new THREE.RingGeometry(0.34, 0.46, 32)),
        track(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })));
      foodRing.rotation.x = -Math.PI / 2;
      scene.add(foodRing);

      // bonus: spinning diamond + shrinking countdown ring
      bonusMesh = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.36)), bonusMat);
      bonusMesh.castShadow = true;
      scene.add(bonusMesh);
      bonusRing = new THREE.Mesh(track(new THREE.RingGeometry(0.4, 0.48, 32)),
        track(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })));
      bonusRing.rotation.x = -Math.PI / 2;
      scene.add(bonusRing);

      // particles
      particleMesh = new THREE.InstancedMesh(track(new THREE.BoxGeometry(0.12, 0.12, 0.12)), particleMat, MAX_PARTICLES);
      particleMesh.count = 0;
      particleMesh.frustumCulled = false;
      scene.add(particleMesh);

      setTheme(theme);
      resize(container.clientWidth || 600, container.clientHeight || 400);
      return canvas;
    }

    // Board slab, rim, grid and snake meshes depend on the board size: rebuild when it changes.
    function buildBoard(state) {
      cols = state.cols;
      rows = state.rows;
      mode = state.mode;
      if (boardGroup) {
        scene.remove(boardGroup);
        boardGroup.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
      }
      [bodyMesh, ghostBody].forEach(function (m) { if (m) { scene.remove(m); m.geometry.dispose(); } });
      [headMesh, ghostHead].forEach(function (m) { if (m) scene.remove(m); });

      boardGroup = new THREE.Group();
      const slab = new THREE.Mesh(new THREE.BoxGeometry(cols + 0.5, 0.6, rows + 0.5), boardMat);
      slab.position.y = -0.3;
      slab.receiveShadow = true;
      boardGroup.add(slab);

      // rim: four bars (dimmer in wrap mode, where edges are open)
      const t = 0.18;
      const h = mode === 'wrap' ? 0.08 : 0.32;
      const bars = [
        [cols + 0.5 + t * 2, t, 0, -(rows + 0.5 + t) / 2],
        [cols + 0.5 + t * 2, t, 0, (rows + 0.5 + t) / 2],
        [t, rows + 0.5, -(cols + 0.5 + t) / 2, 0],
        [t, rows + 0.5, (cols + 0.5 + t) / 2, 0]
      ];
      bars.forEach(function (b) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(b[0], h, b[1]), rimMat);
        bar.position.set(b[2], h / 2 - 0.02, b[3]);
        bar.castShadow = true;
        boardGroup.add(bar);
      });
      rimMat.opacity = mode === 'wrap' ? 0.55 : 1;

      // grid lines
      const pts = [];
      const hx = cols / 2;
      const hz = rows / 2;
      for (let x = 0; x <= cols; x++) pts.push(x - hx, 0.002, -hz, x - hx, 0.002, hz);
      for (let z = 0; z <= rows; z++) pts.push(-hx, 0.002, z - hz, hx, 0.002, z - hz);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      boardGroup.add(new THREE.LineSegments(g, gridMat));
      scene.add(boardGroup);

      // snake body: one InstancedMesh (one draw call at any length)
      const cap = cols * rows;
      const segGeo = new THREE.BoxGeometry(0.82, 0.62, 0.82);
      bodyMesh = new THREE.InstancedMesh(segGeo, bodyMat, cap);
      bodyMesh.castShadow = true;
      bodyMesh.count = 0;
      bodyMesh.frustumCulled = false;
      scene.add(bodyMesh);
      ghostBody = new THREE.InstancedMesh(segGeo.clone(), ghostMat, cap);
      ghostBody.count = 0;
      ghostBody.frustumCulled = false;
      scene.add(ghostBody);

      headMesh = makeHead(headMat, true);
      scene.add(headMesh);
      ghostHead = makeHead(ghostMat, false);
      scene.add(ghostHead);

      // light & shadow frustum fitted to the board
      const half = Math.max(cols, rows) * 0.75;
      sun.position.set(-cols * 0.35, Math.max(cols, rows) * 1.1, rows * 0.55);
      sun.target.position.set(0, 0, 0);
      const sc = sun.shadow.camera;
      sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half;
      sc.near = 0.5; sc.far = Math.max(cols, rows) * 4;
      sc.updateProjectionMatrix();

      fitCamera();
    }

    function makeHead(mat, withEyes) {
      const head = new THREE.Group();
      const box = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.72, 0.92)), mat);
      box.castShadow = withEyes;
      head.add(box);
      if (withEyes) {
        const eyeGeo = track(new THREE.SphereGeometry(0.13, 12, 8));
        const pupilGeo = track(new THREE.SphereGeometry(0.065, 10, 6));
        const eyeMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }));
        const pupilMat = track(new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3 }));
        [-0.22, 0.22].forEach(function (side) {
          const eye = new THREE.Mesh(eyeGeo, eyeMat);
          eye.position.set(side, 0.2, -0.38);
          const pupil = new THREE.Mesh(pupilGeo, pupilMat);
          pupil.position.set(0, 0.02, -0.1);
          eye.add(pupil);
          head.add(eye);
        });
      }
      return head;
    }

    function fitCamera() {
      if (!camera || !cols) return;
      const aspect = viewW / viewH;
      const vHalf = (FOV * Math.PI / 180) / 2;
      const hHalf = Math.atan(Math.tan(vHalf) * aspect);
      const margin = 1.6;
      const distW = (cols / 2 + margin) / Math.tan(hHalf);
      const distH = ((rows / 2 + margin) * Math.sin(TILT) + 0.6) / Math.tan(vHalf);
      const dist = Math.max(distW, distH) * 1.04;
      camTarget.set(0, 0, 0.35);
      camBase.set(0, Math.sin(TILT) * dist, Math.cos(TILT) * dist + 0.35);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      camera.position.copy(camBase);
      camera.lookAt(camTarget);
    }

    function setTheme(next) {
      theme = next;
      if (!boardMat) return;
      boardMat.color = color(theme.board);
      rimMat.color = color(theme.border);
      rimMat.emissive = color(theme.border);
      gridMat.color = color(theme.grid);
      bodyMat.color = color(theme.body);
      headMat.color = color(theme.head);
      ghostMat.color = color(theme.food);
      foodMat.color = color(theme.food);
      foodMat.emissive = color(theme.food);
      foodRing.material.color = color(theme.food);
      bonusMat.color = color(theme.bonus);
      bonusMat.emissive = color(theme.bonus);
      bonusRing.material.color = color(theme.bonus);
      hemi.groundColor = color(theme.board);
      // Retro (light board) needs a softer key light
      sun.intensity = theme.isDark === false ? 1.4 : 2.4;
    }

    function setReducedMotion(val) {
      reducedMotion = Boolean(val);
      if (reducedMotion) {
        particles.length = 0;
        shakeTime = 0;
        flash = 0;
      }
    }

    function resize(width, height) {
      if (!renderer) return;
      viewW = Math.max(120, Math.floor(width));
      viewH = Math.max(120, Math.floor(height));
      renderer.setSize(viewW, viewH, true);
      fitCamera();
    }

    // ------------------------------------------------------------------ effects
    function burst(gx, gy, count, hex, speed) {
      if (reducedMotion || !cols) return;
      world(gx, gy, tmpA);
      const c = color(hex);
      for (let i = 0; i < count && particles.length < MAX_PARTICLES; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = (1.5 + Math.random() * 2.5) * (speed || 1);
        particles.push({
          x: tmpA.x, y: 0.4, z: tmpA.z,
          vx: Math.cos(a) * s, vy: 2 + Math.random() * 3, vz: Math.sin(a) * s,
          life: 0.5 + Math.random() * 0.3, max: 0.8, color: c
        });
      }
    }

    function popup(gx, gy, text, hex, big) {
      if (reducedMotion || !popupLayer || !cols) return;
      const el = document.createElement('div');
      el.textContent = text;
      el.style.cssText = 'position:absolute;transform:translate(-50%,-50%);font-weight:900;white-space:nowrap;' +
        'text-shadow:0 2px 6px rgba(0,0,0,.7);color:' + hex + ';font-size:' + (big ? 26 : 18) + 'px;';
      popupLayer.appendChild(el);
      world(gx, gy, tmpA);
      popups.push({ el: el, x: tmpA.x, y: 0.8, z: tmpA.z, life: big ? 1 : 0.7, max: big ? 1 : 0.7 });
    }

    function shake(mag, dur) {
      if (reducedMotion) return;
      shakeMag = Math.max(shakeMag, mag);
      shakeTime = Math.max(shakeTime, dur);
    }

    function onEvent(ev) {
      if (!ev || !theme) return;
      switch (ev.type) {
        case 'ate':
          burst(ev.x, ev.y, 12, theme.particle, 1);
          popup(ev.x, ev.y, '+' + (ev.points || 10), (ev.combo || 1) >= 3 ? theme.bonusPopup : theme.popup, (ev.combo || 1) >= 4);
          if ((ev.combo || 1) >= 3) shake(0.08, 0.12);
          break;
        case 'bonusEaten':
          burst(ev.x, ev.y, 22, theme.bonus, 1.4);
          popup(ev.x, ev.y, '+' + (ev.points || 100), theme.bonusPopup, true);
          shake(0.14, 0.16);
          flash = 0.6;
          break;
        case 'bonusExpired':
          burst(ev.x, ev.y, 6, theme.grid, 0.6);
          break;
        case 'levelUp':
          flash = 1;
          shake(0.1, 0.18);
          break;
        case 'died':
          if (lastState && lastState.snake[0]) burst(lastState.snake[0].x, lastState.snake[0].y, 30, theme.head, 1.8);
          shake(0.3, 0.32);
          break;
        case 'won':
          if (lastState && lastState.snake[0]) burst(lastState.snake[0].x, lastState.snake[0].y, 40, theme.bonus, 2);
          flash = 1.2;
          break;
        default:
          break;
      }
    }

    function updateEffects(dt) {
      let n = 0;
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) { particles.splice(i, 1); continue; }
        p.vy -= 12 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < 0.06) { p.y = 0.06; p.vy *= -0.4; p.vx *= 0.7; p.vz *= 0.7; }
      }
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.life * 9, p.life * 7, 0);
        dummy.scale.setScalar(Math.max(0.05, p.life / p.max));
        dummy.updateMatrix();
        particleMesh.setMatrixAt(n, dummy.matrix);
        particleMesh.setColorAt(n, p.color);
        n++;
      }
      particleMesh.count = n;
      particleMesh.instanceMatrix.needsUpdate = true;
      if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;

      for (let i = popups.length - 1; i >= 0; i--) {
        const p = popups[i];
        p.life -= dt;
        if (p.life <= 0) { p.el.remove(); popups.splice(i, 1); continue; }
        p.y += dt * 1.6;
        tmpA.set(p.x, p.y, p.z).project(camera);
        p.el.style.left = ((tmpA.x + 1) / 2 * viewW) + 'px';
        p.el.style.top = ((1 - tmpA.y) / 2 * viewH) + 'px';
        p.el.style.opacity = String(Math.min(1, p.life / p.max * 1.6));
      }

      if (shakeTime > 0) {
        shakeTime = Math.max(0, shakeTime - dt);
        if (shakeTime === 0) shakeMag = 0;
      }
      flash = Math.max(0, flash - dt * 2.2);
    }

    // ------------------------------------------------------------------ snake
    const YAW = { up: 0, left: Math.PI / 2, down: Math.PI, right: -Math.PI / 2 };

    function lerpCell(curr, prev, alpha, out) {
      world(curr.x, curr.y, out);
      if (prev && alpha > 0 && Math.abs(prev.x - curr.x) + Math.abs(prev.y - curr.y) === 1) {
        // skip interpolation for wrap-mode jumps across the board
        out.x += (prev.x - curr.x) * (1 - alpha);
        out.z += (prev.y - curr.y) * (1 - alpha);
      }
      return out;
    }

    function drawSnake(snake, prev, dir, alpha, body, head, nowSec) {
      if (!snake || !snake.length) {
        body.count = 0;
        head.visible = false;
        return;
      }
      const lerp = !reducedMotion && prev && prev.length;
      const len = snake.length;
      let n = 0;
      for (let i = 1; i < len; i++) {
        lerpCell(snake[i], lerp && i < prev.length ? prev[i] : null, alpha, tmpA);
        const t = len > 1 ? i / (len - 1) : 0;
        const s = 1 - t * 0.28;
        const wobble = reducedMotion ? 0 : Math.sin(nowSec * 8 - i * 0.6) * 0.025;
        dummy.position.set(tmpA.x, 0.31 * s + wobble, tmpA.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        body.setMatrixAt(n++, dummy.matrix);
      }
      body.count = n;
      body.instanceMatrix.needsUpdate = true;

      lerpCell(snake[0], lerp ? prev[0] : null, alpha, tmpA);
      head.visible = true;
      head.position.set(tmpA.x, 0.36, tmpA.z);
      // smooth turn towards the travel direction
      const target = YAW[dir] || 0;
      let diff = target - head.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      head.rotation.y += reducedMotion ? diff : diff * 0.35;
    }

    // ------------------------------------------------------------------ render
    function render(state, prevSnake, alpha, options) {
      if (!renderer || !state) return;
      const now = performance.now();
      const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.1);
      lastTime = now;
      const nowSec = now / 1000;
      lastState = state;

      if (state.cols !== cols || state.rows !== rows || state.mode !== mode) buildBoard(state);

      drawSnake(state.snake, prevSnake || state.prevSnake, state.dir, alpha || 0, bodyMesh, headMesh, nowSec);

      const ghost = options && options.ghost;
      if (ghost && ghost.snake) {
        drawSnake(ghost.snake, ghost.prevSnake, ghost.dir, alpha || 0, ghostBody, ghostHead, nowSec);
      } else {
        ghostBody.count = 0;
        ghostHead.visible = false;
      }

      // food
      if (state.food) {
        world(state.food.x, state.food.y, tmpA);
        const bob = reducedMotion ? 0 : Math.sin(nowSec * 3) * 0.08;
        foodMesh.visible = foodRing.visible = true;
        foodMesh.position.set(tmpA.x, 0.42 + bob, tmpA.z);
        foodMesh.rotation.y = reducedMotion ? 0 : nowSec * 1.5;
        foodRing.position.set(tmpA.x, 0.01, tmpA.z);
        const pulse = reducedMotion ? 1 : 1 + Math.sin(nowSec * 5) * 0.08;
        foodRing.scale.set(pulse, pulse, pulse);
      } else {
        foodMesh.visible = foodRing.visible = false;
      }

      // bonus
      if (state.bonus) {
        world(state.bonus.x, state.bonus.y, tmpA);
        bonusMesh.visible = bonusRing.visible = true;
        bonusMesh.position.set(tmpA.x, 0.5 + (reducedMotion ? 0 : Math.sin(nowSec * 4) * 0.1), tmpA.z);
        bonusMesh.rotation.y = reducedMotion ? 0 : nowSec * 2.5;
        bonusRing.position.set(tmpA.x, 0.012, tmpA.z);
        const k = Math.max(0.05, state.bonus.ticksLeft / state.bonus.lifetime);
        bonusRing.scale.set(k, k, k);
      } else {
        bonusMesh.visible = bonusRing.visible = false;
      }

      updateEffects(dt);

      // camera: fixed tabletop view + shake
      camera.position.copy(camBase);
      if (shakeTime > 0) {
        camera.position.x += (Math.random() - 0.5) * shakeMag * 2;
        camera.position.y += (Math.random() - 0.5) * shakeMag * 2;
      }
      camera.lookAt(camTarget);
      hemi.intensity = 1.6 + flash;

      renderer.render(scene, camera);
    }

    function dispose() {
      popups.forEach(function (p) { p.el.remove(); });
      popups.length = 0;
      particles.length = 0;
      if (scene) {
        scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
      }
      disposables.forEach(function (d) { if (d && d.dispose) d.dispose(); });
      if (renderer) {
        renderer.dispose();
        if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
      if (popupLayer && popupLayer.parentNode) popupLayer.parentNode.removeChild(popupLayer);
      renderer = scene = camera = null;
      cols = rows = 0;
    }

    return {
      init: init,
      render: render,
      onEvent: onEvent,
      setTheme: setTheme,
      setReducedMotion: setReducedMotion,
      resize: resize,
      dispose: dispose
    };
  }

  root.SnakeRender3D = { create: create, isSupported: isSupported };
}(window));
