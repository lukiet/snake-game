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
    let obstaclesRef = null;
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
    let obstacleMesh = null;
    let obstacleMat = null;
    let cubeGroup = null;
    let foodBeam = null;
    let isCubeMode = false;
    let size = 0;
    const camPos = new THREE.Vector3();
    const camUp = new THREE.Vector3(0, 1, 0);
    const camLook = new THREE.Vector3();
    const tmpB = new THREE.Vector3();
    const tmpN = new THREE.Vector3();
    const tmpD = new THREE.Vector3();
    const zAxis = new THREE.Vector3(0, 0, 1);
    const yAxis = new THREE.Vector3(0, 1, 0);
    let camReady = false;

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

    // Any cell (flat {x,y} or cube {x,y,z,nx,ny,nz}) → world position, lifted off the surface.
    function cellWorld(c, out, lift) {
      const l = lift || 0;
      if (c.nx !== undefined) {
        const h = (size - 1) / 2;
        return out.set(c.x - h + c.nx * (0.5 + l), c.y - h + c.ny * (0.5 + l), c.z - h + c.nz * (0.5 + l));
      }
      return world(c.x, c.y, out).setY(l);
    }

    function normalOf(c, out) {
      return c.nx !== undefined ? out.set(c.nx, c.ny, c.nz) : out.set(0, 1, 0);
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
      obstacleMat = track(new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.1, emissiveIntensity: 0.25 }));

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

      // light beam above the food (cube mode: visible over the edges of other faces)
      foodBeam = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.06, 6, 8, 1, true)),
        track(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, depthWrite: false })));
      foodBeam.visible = false;
      scene.add(foodBeam);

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
      obstaclesRef = state.obstacles;
      isCubeMode = mode === 'cube';
      size = state.size || 0;
      camReady = false;
      [boardGroup, cubeGroup].forEach(function (g) {
        if (g) {
          scene.remove(g);
          g.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
        }
      });
      boardGroup = cubeGroup = null;
      [bodyMesh, ghostBody, obstacleMesh].forEach(function (m) { if (m) { scene.remove(m); m.geometry.dispose(); } });
      obstacleMesh = null;
      [headMesh, ghostHead].forEach(function (m) { if (m) scene.remove(m); });

      if (isCubeMode) {
        buildCube();
      } else {
        buildFlat();
      }
      buildSnakeMeshes(isCubeMode ? 6 * size * size : cols * rows);
      sun.castShadow = !isCubeMode;
      fitCamera();
    }

    function buildCube() {
      cubeGroup = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), boardMat);
      body.receiveShadow = true;
      cubeGroup.add(body);
      // grid lines on all six faces, slightly above the surface
      const pts = [];
      const h = size / 2 + 0.003;
      for (let i = 0; i <= size; i++) {
        const t = i - size / 2;
        // faces ±x
        [h, -h].forEach(function (fx) {
          pts.push(fx, t, -size / 2, fx, t, size / 2, fx, -size / 2, t, fx, size / 2, t);
          pts.push(t, fx, -size / 2, t, fx, size / 2, -size / 2, fx, t, size / 2, fx, t);
          pts.push(t, -size / 2, fx, t, size / 2, fx, -size / 2, t, fx, size / 2, t, fx);
        });
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      cubeGroup.add(new THREE.LineSegments(g, gridMat));
      // glowing edges
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(size + 0.04, size + 0.04, size + 0.04)),
        new THREE.LineBasicMaterial({ color: theme ? theme.border : 0xffffff }));
      edges.userData.isEdge = true;
      cubeGroup.add(edges);
      scene.add(cubeGroup);
    }

    function buildFlat() {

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

      // obstacles: one InstancedMesh of raised blocks
      const obs = obstaclesRef || [];
      if (obs.length) {
        obstacleMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.94, 0.8, 0.94), obstacleMat, obs.length);
        obstacleMesh.castShadow = true;
        obstacleMesh.receiveShadow = true;
        for (let i = 0; i < obs.length; i++) {
          world(obs[i].x, obs[i].y, tmpA);
          dummy.position.set(tmpA.x, 0.4, tmpA.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          obstacleMesh.setMatrixAt(i, dummy.matrix);
        }
        obstacleMesh.instanceMatrix.needsUpdate = true;
        scene.add(obstacleMesh);
      }

      // light & shadow frustum fitted to the board
      const half = Math.max(cols, rows) * 0.75;
      sun.position.set(-cols * 0.35, Math.max(cols, rows) * 1.1, rows * 0.55);
      sun.target.position.set(0, 0, 0);
      const sc = sun.shadow.camera;
      sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half;
      sc.near = 0.5; sc.far = Math.max(cols, rows) * 4;
      sc.updateProjectionMatrix();
    }

    function buildSnakeMeshes(cap) {
      // snake body: one InstancedMesh (one draw call at any length)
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
      if (isCubeMode) {
        camera.aspect = viewW / viewH;
        camera.fov = viewW / viewH < 0.8 ? 62 : 50;
        camera.updateProjectionMatrix();
        return;
      }
      camera.fov = FOV;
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
      foodBeam.material.color = color(theme.food);
      obstacleMat.color = color(theme.grid);
      obstacleMat.emissive = color(theme.border);
      if (cubeGroup) {
        cubeGroup.traverse(function (o) { if (o.userData.isEdge) o.material.color = color(theme.border); });
      }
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
    function burst(cell, count, hex, speed) {
      if (reducedMotion || !cols || !cell) return;
      cellWorld(cell, tmpA, 0.4);
      normalOf(cell, tmpN);
      const c = color(hex);
      for (let i = 0; i < count && particles.length < MAX_PARTICLES; i++) {
        const s = (1.5 + Math.random() * 2.5) * (speed || 1);
        // random direction, pushed outward along the surface normal
        tmpB.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(s);
        tmpB.addScaledVector(tmpN, 2 + Math.random() * 3);
        particles.push({
          x: tmpA.x, y: tmpA.y, z: tmpA.z, vx: tmpB.x, vy: tmpB.y, vz: tmpB.z,
          nx: tmpN.x, ny: tmpN.y, nz: tmpN.z,
          life: 0.5 + Math.random() * 0.3, max: 0.8, color: c
        });
      }
    }

    function popup(cell, text, hex, big) {
      if (reducedMotion || !popupLayer || !cols || !cell) return;
      const el = document.createElement('div');
      el.textContent = text;
      el.style.cssText = 'position:absolute;transform:translate(-50%,-50%);font-weight:900;white-space:nowrap;' +
        'text-shadow:0 2px 6px rgba(0,0,0,.7);color:' + hex + ';font-size:' + (big ? 26 : 18) + 'px;';
      popupLayer.appendChild(el);
      cellWorld(cell, tmpA, 0.8);
      normalOf(cell, tmpN);
      popups.push({ el: el, x: tmpA.x, y: tmpA.y, z: tmpA.z, nx: tmpN.x, ny: tmpN.y, nz: tmpN.z, life: big ? 1 : 0.7, max: big ? 1 : 0.7 });
    }

    function shake(mag, dur) {
      if (reducedMotion) return;
      shakeMag = Math.max(shakeMag, mag);
      shakeTime = Math.max(shakeTime, dur);
    }

    function onEvent(ev) {
      if (!ev || !theme) return;
      const cell = ev.cell || (ev.x !== undefined ? { x: ev.x, y: ev.y } : null);
      const head = lastState && lastState.snake[0];
      switch (ev.type) {
        case 'ate':
          burst(cell, 12, theme.particle, 1);
          popup(cell, '+' + (ev.points || 10), (ev.combo || 1) >= 3 ? theme.bonusPopup : theme.popup, (ev.combo || 1) >= 4);
          if ((ev.combo || 1) >= 3) shake(0.08, 0.12);
          break;
        case 'bonusEaten':
          burst(cell, 22, theme.bonus, 1.4);
          popup(cell, '+' + (ev.points || 100), theme.bonusPopup, true);
          shake(0.14, 0.16);
          flash = 0.6;
          break;
        case 'bonusExpired':
          burst(cell, 6, theme.grid, 0.6);
          break;
        case 'levelUp':
          flash = 1;
          shake(0.1, 0.18);
          break;
        case 'died':
          burst(head, 30, theme.head, 1.8);
          shake(0.3, 0.32);
          break;
        case 'won':
          burst(head, 40, theme.bonus, 2);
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
        p.vx -= p.nx * 12 * dt; p.vy -= p.ny * 12 * dt; p.vz -= p.nz * 12 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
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
        p.x += p.nx * dt * 1.6; p.y += p.ny * dt * 1.6; p.z += p.nz * dt * 1.6;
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

    function lerpCell(curr, prev, alpha, out, lift) {
      cellWorld(curr, out, lift);
      if (!prev || alpha <= 0) return out;
      if (curr.nx !== undefined) {
        cellWorld(prev, tmpB, lift);
        return out.lerpVectors(tmpB, out, alpha);
      }
      if (Math.abs(prev.x - curr.x) + Math.abs(prev.y - curr.y) === 1) {
        // skip interpolation for wrap-mode jumps across the board
        out.x += (prev.x - curr.x) * (1 - alpha);
        out.z += (prev.y - curr.y) * (1 - alpha);
      }
      return out;
    }

    function drawSnake(snake, prev, dir, alpha, body, head, nowSec, dirVec) {
      if (!snake || !snake.length) {
        body.count = 0;
        head.visible = false;
        return;
      }
      const lerp = !reducedMotion && prev && prev.length;
      const len = snake.length;
      let n = 0;
      for (let i = 1; i < len; i++) {
        const t = len > 1 ? i / (len - 1) : 0;
        const s = 1 - t * 0.28;
        const wobble = reducedMotion ? 0 : Math.sin(nowSec * 8 - i * 0.6) * 0.025;
        lerpCell(snake[i], lerp && i < prev.length ? prev[i] : null, alpha, tmpA, 0.31 * s + wobble);
        dummy.position.copy(tmpA);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        body.setMatrixAt(n++, dummy.matrix);
      }
      body.count = n;
      body.instanceMatrix.needsUpdate = true;

      lerpCell(snake[0], lerp ? prev[0] : null, alpha, tmpA, 0.36);
      head.visible = true;
      head.position.copy(tmpA);
      if (snake[0].nx !== undefined && dirVec) {
        // cube: face the heading with the face normal as "up"; eyes are on local -z
        normalOf(snake[0], tmpN);
        head.up.copy(tmpN);
        tmpB.copy(tmpA).sub(tmpD.set(dirVec.x, dirVec.y, dirVec.z));
        head.lookAt(tmpB);
        return;
      }
      head.up.set(0, 1, 0);
      head.rotation.x = 0;
      head.rotation.z = 0;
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

      drawSnake(state.snake, prevSnake || state.prevSnake, state.dir, alpha || 0, bodyMesh, headMesh, nowSec, state.dirVec);

      const ghost = options && options.ghost;
      if (ghost && ghost.snake) {
        drawSnake(ghost.snake, ghost.prevSnake, ghost.dir, alpha || 0, ghostBody, ghostHead, nowSec, ghost.dirVec);
      } else {
        ghostBody.count = 0;
        ghostHead.visible = false;
      }

      // food
      if (state.food) {
        const bob = reducedMotion ? 0 : Math.sin(nowSec * 3) * 0.08;
        normalOf(state.food, tmpN);
        foodMesh.visible = foodRing.visible = true;
        cellWorld(state.food, tmpA, 0.42 + bob);
        foodMesh.position.copy(tmpA);
        foodMesh.quaternion.setFromUnitVectors(yAxis, tmpN);
        if (!reducedMotion) foodMesh.rotateY(nowSec * 1.5);
        cellWorld(state.food, tmpA, 0.01);
        foodRing.position.copy(tmpA);
        foodRing.quaternion.setFromUnitVectors(zAxis, tmpN);
        const pulse = reducedMotion ? 1 : 1 + Math.sin(nowSec * 5) * 0.08;
        foodRing.scale.set(pulse, pulse, pulse);
        foodBeam.visible = isCubeMode;
        if (isCubeMode) {
          cellWorld(state.food, tmpA, 3);
          foodBeam.position.copy(tmpA);
          foodBeam.quaternion.setFromUnitVectors(yAxis, tmpN);
        }
      } else {
        foodMesh.visible = foodRing.visible = foodBeam.visible = false;
      }

      // bonus
      if (state.bonus) {
        normalOf(state.bonus, tmpN);
        bonusMesh.visible = bonusRing.visible = true;
        cellWorld(state.bonus, tmpA, 0.5 + (reducedMotion ? 0 : Math.sin(nowSec * 4) * 0.1));
        bonusMesh.position.copy(tmpA);
        bonusMesh.quaternion.setFromUnitVectors(yAxis, tmpN);
        if (!reducedMotion) bonusMesh.rotateY(nowSec * 2.5);
        cellWorld(state.bonus, tmpA, 0.012);
        bonusRing.position.copy(tmpA);
        bonusRing.quaternion.setFromUnitVectors(zAxis, tmpN);
        const k = Math.max(0.05, state.bonus.ticksLeft / state.bonus.lifetime);
        bonusRing.scale.set(k, k, k);
      } else {
        bonusMesh.visible = bonusRing.visible = false;
      }

      updateEffects(dt);

      if (isCubeMode && state.snake[0]) {
        updateCubeCamera(state, dt);
      } else {
        // camera: fixed tabletop view + shake
        camera.up.set(0, 1, 0);
        camera.position.copy(camBase);
        if (shakeTime > 0) {
          camera.position.x += (Math.random() - 0.5) * shakeMag * 2;
          camera.position.y += (Math.random() - 0.5) * shakeMag * 2;
        }
        camera.lookAt(camTarget);
      }
      hemi.intensity = 1.6 + flash;

      renderer.render(scene, camera);
    }

    // Cube: chase camera above and behind the head. Up = face normal, so the heading is
    // always "up" on screen; it swings smoothly when the snake crosses an edge.
    function updateCubeCamera(state, dt) {
      const head = state.snake[0];
      const d = state.dirVec || { x: 0, y: 0, z: -1 };
      normalOf(head, tmpN);
      tmpD.set(d.x, d.y, d.z);
      cellWorld(head, tmpA, 0);
      const height = size * 0.95 + 3;
      const back = size * 0.55 + 1;
      tmpB.copy(tmpA).addScaledVector(tmpN, height).addScaledVector(tmpD, -back);
      const k = camReady && !reducedMotion ? 1 - Math.exp(-dt * 4) : 1;
      camPos.lerp(tmpB, k);
      camUp.lerp(tmpN, k).normalize();
      tmpB.copy(tmpA).addScaledVector(tmpD, 1.5);
      camLook.lerp(tmpB, k);
      camReady = true;
      camera.position.copy(camPos);
      if (shakeTime > 0) {
        camera.position.x += (Math.random() - 0.5) * shakeMag * 2;
        camera.position.y += (Math.random() - 0.5) * shakeMag * 2;
      }
      camera.up.copy(camUp);
      camera.lookAt(camLook);
      // headlight: light the faces the camera is looking at
      sun.position.copy(camera.position);
      sun.target.position.copy(camLook);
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
