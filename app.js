/* ==========================================================================
   Rameshwaram Juice Bar — scene + scroll choreography

   Three layers, all optional and independently degradable:
     1. A WebGL fruit scene painted behind the page (needs THREE).
     2. Lenis smooth scroll, with a plain scroll listener as fallback.
     3. Scroll-triggered reveals, count-ups and the gallery parallax.

   Everything honours prefers-reduced-motion.
   ========================================================================== */

(function () {
  'use strict';

  var CONFIG = {
    motion: 'full',      // 'full' | 'calm'
    density: 1,          // 0.4 – 1.6, scales the droplet count
    accent: '#f6a41b'
  };

  var reduced = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  var scroll = { p: 0, v: 0 };
  var start = performance.now();

  /* ------------------------------------------------------------------------
     Reveals
     ------------------------------------------------------------------------ */

  function offsetFor(kind) {
    switch (kind) {
      case 'left':      return 'translate3d(-64px,0,0)';
      case 'right':     return 'translate3d(64px,0,0)';
      case 'far-left':  return 'translate3d(-78vw,0,0)';
      case 'far-right': return 'translate3d(78vw,0,0)';
      case 'scale':     return 'scale(.9)';
      default:          return 'translate3d(0,52px,0)';
    }
  }

  function countUp(el) {
    var target = parseFloat(el.getAttribute('data-count'));
    var suffix = el.getAttribute('data-suffix') || '';
    var dur = 1300;
    var t0 = performance.now();

    (function step(now) {
      var k = Math.min(1, (now - t0) / dur);
      var eased = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(target * eased) + suffix;
      if (k < 1) requestAnimationFrame(step);
      else el.textContent = target + suffix;
    })(t0);
  }

  function initReveals() {
    var els = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));

    els.forEach(function (el) {
      el.style.opacity = '0';
      el.style.transform = offsetFor(el.getAttribute('data-reveal'));
      el.style.transition =
        'opacity .95s cubic-bezier(.22,.61,.36,1), transform .95s cubic-bezier(.22,.61,.36,1)';
      var delay = el.getAttribute('data-reveal-delay');
      if (delay) el.style.transitionDelay = delay + 'ms';
      el.style.willChange = 'opacity, transform';
    });

    if (reduced) {
      els.forEach(function (el) {
        el.style.opacity = '1';
        el.style.transform = 'none';
      });
      return;
    }

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.style.opacity = '1';
        entry.target.style.transform = 'none';
        if (entry.target.hasAttribute('data-count')) countUp(entry.target);
        io.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });

    els.forEach(function (el) { io.observe(el); });
  }

  /* ------------------------------------------------------------------------
     Gallery parallax — the track drifts as the section crosses the viewport,
     with a kick proportional to scroll velocity.
     ------------------------------------------------------------------------ */

  function initGalleryParallax() {
    if (reduced) return;

    var track = document.getElementById('gallery-track');
    var wrap = track && track.parentElement;
    if (!track || !wrap) return;

    var section = wrap.closest('section');
    var current = 0;
    var lastY = window.scrollY;

    (function loop() {
      requestAnimationFrame(loop);

      var rect = section.getBoundingClientRect();
      var vh = window.innerHeight;
      var progress = Math.max(0, Math.min(1, (vh - rect.top) / (vh + rect.height)));
      var maxShift = Math.max(0, track.scrollWidth - wrap.clientWidth);

      var y = window.scrollY;
      var velocity = y - lastY;
      lastY = y;

      var target = -progress * maxShift - velocity * 7;
      current += (target - current) * 0.07;
      current = Math.max(-maxShift - 140, Math.min(140, current));

      track.style.transform = 'translate3d(' + current.toFixed(2) + 'px,0,0)';
    })();
  }

  /* ------------------------------------------------------------------------
     Scroll source — Lenis if available, otherwise the native scroll event.
     ------------------------------------------------------------------------ */

  function initSmoothScroll() {
    if (window.Lenis && !reduced) {
      try {
        var lenis = new window.Lenis({ lerp: 0.09, wheelMultiplier: 1, smoothWheel: true });

        (function raf(t) {
          lenis.raf(t);
          requestAnimationFrame(raf);
        })(performance.now());

        lenis.on('scroll', function (e) {
          scroll.v = e.velocity || 0;
          var max = document.documentElement.scrollHeight - window.innerHeight;
          scroll.p = max > 0 ? (e.scroll || 0) / max : 0;
        });
        return;
      } catch (err) {
        console.warn('Lenis failed to start, falling back to native scroll', err);
      }
    }

    var last = window.scrollY;
    window.addEventListener('scroll', function () {
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var y = window.scrollY;
      scroll.v = y - last;
      last = y;
      scroll.p = max > 0 ? y / max : 0;
    }, { passive: true });
  }

  /* ------------------------------------------------------------------------
     Procedural fruit textures — everything is drawn to a canvas at runtime,
     so the scene ships with zero texture downloads.
     ------------------------------------------------------------------------ */

  function makeTexture(draw, size) {
    var s = size || 512;
    var canvas = document.createElement('canvas');
    canvas.width = canvas.height = s;
    draw(canvas.getContext('2d'), s);

    var tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    return tex;
  }

  function texPeel(base, fleck) {
    return makeTexture(function (ctx, s) {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, s, s);
      ctx.globalAlpha = 0.42;
      for (var i = 0; i < 2600; i++) {
        ctx.beginPath();
        ctx.arc(Math.random() * s, Math.random() * s, Math.random() * 1.6 + 0.4, 0, 7);
        ctx.fillStyle = Math.random() > 0.35 ? fleck : 'rgba(255,240,210,0.18)';
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    });
  }

  function texWatermelon() {
    return makeTexture(function (ctx, s) {
      ctx.fillStyle = '#3f8f36';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#1f5e24';
      ctx.lineWidth = 8;
      for (var i = 0; i < 14; i++) {
        var x = (i / 14) * s;
        ctx.beginPath();
        for (var y = 0; y <= s; y += 8) {
          var xx = x + Math.sin(y * 0.05 + i) * 10;
          if (y === 0) ctx.moveTo(xx, y); else ctx.lineTo(xx, y);
        }
        ctx.stroke();
      }
    });
  }

  function texCitrusFace(rim, pulp) {
    return makeTexture(function (ctx, s) {
      var c = s / 2;
      ctx.fillStyle = rim;
      ctx.beginPath(); ctx.arc(c, c, c, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff6e0';
      ctx.beginPath(); ctx.arc(c, c, c * 0.9, 0, 7); ctx.fill();

      var segments = 10;
      var gap = 0.055;
      for (var i = 0; i < segments; i++) {
        ctx.beginPath();
        ctx.moveTo(c, c);
        ctx.arc(c, c, c * 0.82, (i / segments) * Math.PI * 2 + gap, ((i + 1) / segments) * Math.PI * 2 - gap);
        ctx.closePath();
        ctx.fillStyle = pulp;
        ctx.fill();
      }

      ctx.fillStyle = '#fff6e0';
      ctx.beginPath(); ctx.arc(c, c, c * 0.12, 0, 7); ctx.fill();
    });
  }

  function texPomFace() {
    return makeTexture(function (ctx, s) {
      var c = s / 2;
      var arilColours = ['#b01e2e', '#8f1524', '#c62b3a', '#9a1826'];

      ctx.fillStyle = '#7d1420';
      ctx.beginPath(); ctx.arc(c, c, c, 0, 7); ctx.fill();
      ctx.fillStyle = '#f2ddc4';
      ctx.beginPath(); ctx.arc(c, c, c * 0.86, 0, 7); ctx.fill();

      for (var i = 0; i < 620; i++) {
        var a = Math.random() * 7;
        var r = Math.random() * c * 0.82;
        ctx.beginPath();
        ctx.arc(c + Math.cos(a) * r, c + Math.sin(a) * r, Math.random() * 6 + 3.5, 0, 7);
        ctx.fillStyle = arilColours[i % 4];
        ctx.fill();
      }
    });
  }

  /* ------------------------------------------------------------------------
     Scene
     ------------------------------------------------------------------------ */

  var scene, camera, renderer, group, rimLight;
  var fruits = [];
  var splits = [];
  var droplets = null;   // { mesh, data, dummy }

  function material(opts) {
    return new THREE.MeshPhysicalMaterial(Object.assign({
      roughness: 0.58,
      clearcoat: 0.35,
      clearcoatRoughness: 0.6,
      reflectivity: 0.35,
      envMapIntensity: 0.35
    }, opts));
  }

  /* A tiny vertical gradient stands in for an HDRI — warm above, dark below. */
  function makeEnvironment(rendererRef) {
    var canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 128;

    var ctx = canvas.getContext('2d');
    var grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#fff3d0');
    grad.addColorStop(0.5, '#f6c25a');
    grad.addColorStop(1, '#4a3312');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 128);

    var tex = new THREE.CanvasTexture(canvas);
    tex.mapping = THREE.EquirectangularReflectionMapping;

    var pmrem = new THREE.PMREMGenerator(rendererRef);
    var env = pmrem.fromEquirectangular(tex).texture;
    pmrem.dispose();
    tex.dispose();
    return env;
  }

  function initScene() {
    var canvas = document.getElementById('scene');
    if (!canvas) return;

    var w = window.innerWidth;
    var h = window.innerHeight;

    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;

    scene = new THREE.Scene();
    scene.environment = makeEnvironment(renderer);

    camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
    camera.position.set(0, 0, 9.5);

    scene.add(new THREE.HemisphereLight(0xffe9c2, 0x2a1d08, 0.45));

    var key = new THREE.DirectionalLight(0xfff4df, 1.15);
    key.position.set(4, 6, 5);
    scene.add(key);

    rimLight = new THREE.PointLight(new THREE.Color(CONFIG.accent), 30, 46, 2);
    rimLight.position.set(-5, -2, -3);
    scene.add(rimLight);

    var fill = new THREE.PointLight(0xffc98f, 8, 40, 2);
    fill.position.set(6, -4, 4);
    scene.add(fill);

    group = new THREE.Group();
    scene.add(group);

    // --- textures ---
    var orangeTex = texPeel('#e86f10', 'rgba(150,70,0,0.5)');
    var mangoTex = texPeel('#ef9410', 'rgba(180,110,0,0.4)');
    var melonTex = texWatermelon();
    var citrusFace = texCitrusFace('#f0851c', '#ffb43e');
    var pomFace = texPomFace();

    var geoSphere = new THREE.SphereGeometry(1, 48, 40);
    var geoHalf = new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2);
    var geoDisc = new THREE.CircleGeometry(0.985, 48);

    // --- whole fruits ---
    function addWhole(opts) {
      var mesh = new THREE.Mesh(geoSphere, opts.mat);
      mesh.scale.set(opts.r * (opts.sx || 1), opts.r * (opts.sy || 1), opts.r);

      var holder = new THREE.Group();
      holder.add(mesh);
      holder.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
      group.add(holder);

      fruits.push({
        group: holder,
        spin: opts.spin || 0.3,
        baseY: opts.pos[1],
        phase: Math.random() * 7,
        amp: 0.12 + Math.random() * 0.12
      });
      return holder;
    }

    addWhole({ mat: material({ map: orangeTex, color: 0xffffff, roughness: 0.62, clearcoat: 0.5 }), r: 0.95, pos: [-3.1, 1.5, -1.2], spin: 0.25 });
    var mango = addWhole({ mat: material({ map: mangoTex, color: 0xffffff, roughness: 0.55 }), r: 0.9, sx: 1.18, sy: 0.82, pos: [3.2, 2.0, -1.6], spin: 0.2 });
    addWhole({ mat: material({ color: 0xb01e2e, roughness: 0.42, clearcoat: 0.8 }), r: 0.78, pos: [2.6, -1.7, -0.6], spin: 0.35 });
    addWhole({ mat: material({ map: melonTex, color: 0xffffff, roughness: 0.6 }), r: 1.05, pos: [-3.4, -1.9, -2.2], spin: 0.18 });
    var apple = addWhole({ mat: material({ color: 0x9cc23c, roughness: 0.5, clearcoat: 0.5 }), r: 0.6, pos: [4.3, -0.2, -2.8], spin: 0.4 });
    addWhole({ mat: material({ color: 0xf2d024, roughness: 0.55 }), r: 0.62, sx: 1.15, sy: 0.85, pos: [-4.6, 0.4, -3.2], spin: 0.45 });
    addWhole({ mat: material({ color: 0x8e3b6b, roughness: 0.45 }), r: 0.5, pos: [1.3, 2.6, -2.6], spin: 0.5 });
    addWhole({ mat: material({ map: orangeTex, color: 0xffffff, roughness: 0.62 }), r: 0.66, pos: [0.2, -2.7, -2.4], spin: 0.3 });

    // --- split fruits: a peel dome capped with a printed cut face ---
    function makeHalf(faceTex, peelMat, pos) {
      var half = new THREE.Group();
      half.add(new THREE.Mesh(geoHalf, peelMat));

      var face = new THREE.Mesh(geoDisc, material({
        map: faceTex, color: 0xffffff, roughness: 0.35, clearcoat: 0.9, clearcoatRoughness: 0.15
      }));
      face.rotation.x = -Math.PI / 2;
      face.position.y = -0.002;
      half.add(face);

      half.position.set(pos[0], pos[1], pos[2]);
      group.add(half);
      return half;
    }

    var orangePeel = material({ map: orangeTex, color: 0xffffff, roughness: 0.62 });
    var splitOrange = {
      origin: [-1.4, 0.1, 1.3],
      gap: [0, 1.15, 0],
      counterSpin: 0.15,
      top: makeHalf(citrusFace, orangePeel, [-1.4, 0.1, 1.3]),
      bottom: makeHalf(citrusFace, orangePeel, [-1.4, 0.1, 1.3])
    };
    splitOrange.top.scale.setScalar(0.92);
    splitOrange.bottom.scale.setScalar(0.92);
    splitOrange.bottom.rotation.x = Math.PI;
    splits.push(splitOrange);

    var pomPeel = material({ color: 0x8f1622, roughness: 0.45, clearcoat: 0.5 });
    var splitPom = {
      origin: [3.0, 0.6, 1.0],
      gap: [0, 0.94, 0.34],
      counterSpin: 0,
      top: makeHalf(pomFace, pomPeel, [3.0, 0.6, 1.0]),
      bottom: makeHalf(pomFace, pomPeel, [3.0, 0.6, 1.0])
    };
    splitPom.top.scale.setScalar(0.8);
    splitPom.bottom.scale.setScalar(0.8);
    splitPom.top.rotation.set(0.4, 0, 0);
    splitPom.bottom.rotation.set(Math.PI + 0.4, 0, 0);
    splits.push(splitPom);

    // --- stems, leaves and a pomegranate crown, so these read as fruit ---
    var stemMat = new THREE.MeshStandardMaterial({ color: 0x6f4a1c, roughness: 0.9 });
    var leafMat = new THREE.MeshStandardMaterial({ color: 0x559030, roughness: 0.65, side: THREE.DoubleSide });

    function addStemLeaf(holder, r) {
      var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * r, 0.075 * r, 0.42 * r, 8), stemMat);
      stem.position.y = r * 0.94;
      stem.rotation.z = 0.12;
      holder.add(stem);

      var leaf = new THREE.Mesh(new THREE.SphereGeometry(0.26 * r, 12, 8), leafMat);
      leaf.scale.set(1, 0.22, 0.55);
      leaf.position.set(0.28 * r, r * 1.02, 0);
      leaf.rotation.z = -0.5;
      holder.add(leaf);
    }

    addStemLeaf(mango, 0.9);
    addStemLeaf(apple, 0.6);

    var crownMat = new THREE.MeshStandardMaterial({ color: 0x6f1018, roughness: 0.85 });
    for (var c = 0; c < 6; c++) {
      var spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.32, 6), crownMat);
      var angle = (c / 6) * Math.PI * 2;
      spike.position.set(Math.cos(angle) * 0.18, 0.94, Math.sin(angle) * 0.18);
      spike.rotation.z = -Math.cos(angle) * 0.6;
      spike.rotation.x = Math.sin(angle) * 0.6;
      splitPom.top.add(spike);
    }

    // --- droplet vortex ---
    var count = Math.round(150 * Math.max(0.3, Math.min(2, CONFIG.density)));
    var dropMat = material({
      color: new THREE.Color(CONFIG.accent),
      roughness: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: 0.9,
      emissive: new THREE.Color(0x7a2c00),
      emissiveIntensity: 0.15
    });

    var mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), dropMat, count);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);

    var palette = [0xf6a41b, 0xe2740b, 0xb01e2e, 0xf2c230].map(function (hex) {
      return new THREE.Color(hex);
    });

    var data = [];
    for (var i = 0; i < count; i++) {
      data.push({
        rad: 2.2 + Math.random() * 4.5,
        ang: Math.random() * Math.PI * 2,
        y: (Math.random() - 0.5) * 8,
        yv: (Math.random() - 0.5) * 0.15,
        sp: 0.1 + Math.random() * 0.35,
        s: 0.05 + Math.random() * 0.14
      });
      mesh.setColorAt(i, palette[i % palette.length]);
    }
    scene.add(mesh);
    droplets = { mesh: mesh, data: data, dummy: new THREE.Object3D() };

    window.addEventListener('resize', function () {
      var W = window.innerWidth;
      var H = window.innerHeight;
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
      renderer.setSize(W, H, false);
    });

    animate();
  }

  function animate() {
    requestAnimationFrame(animate);

    var t = (performance.now() - start) / 1000;
    var dt = 0.016;
    var vel = scroll.v || 0;
    var p = scroll.p || 0;
    var speed = reduced ? 0 : (CONFIG.motion === 'calm' ? 0.35 : 1);

    mouse.x += (mouse.tx - mouse.x) * 0.05;
    mouse.y += (mouse.ty - mouse.y) * 0.05;

    if (group) {
      group.rotation.y += (0.04 + Math.abs(vel) * 0.0008) * speed * dt;
      group.rotation.y += mouse.x * 0.0006;
      group.rotation.x += (mouse.y * 0.15 - group.rotation.x) * 0.04;
      group.position.y = p * 3.2;
    }

    if (camera) {
      camera.position.z = 9.5 - p * 2.4;
      camera.position.x += (mouse.x * 0.5 - camera.position.x) * 0.04;
      camera.position.y += ((-p * 1.2 - mouse.y * 0.3) - camera.position.y) * 0.05;
      camera.lookAt(0, p * 1.4, 0);
    }

    fruits.forEach(function (f) {
      f.group.rotation.y += f.spin * speed * dt;
      f.group.rotation.x += f.spin * 0.4 * speed * dt;
      f.group.position.y = f.baseY + Math.sin(t * 0.6 + f.phase) * f.amp * (reduced ? 0 : 1);
    });

    // The halves part over the first ~18% of the page, then hold open.
    var open = Math.max(0, Math.min(1, (p - 0.02) / 0.18));
    var eased = open * open * (3 - 2 * open);

    splits.forEach(function (s) {
      var dx = s.gap[0] * eased;
      var dy = s.gap[1] * eased;
      var dz = s.gap[2] * eased;
      s.top.position.set(s.origin[0] + dx, s.origin[1] + dy, s.origin[2] + dz);
      s.bottom.position.set(s.origin[0] - dx, s.origin[1] - dy, s.origin[2] - dz);
      if (s.counterSpin) {
        s.top.rotation.y += s.counterSpin * speed * dt;
        s.bottom.rotation.y -= s.counterSpin * speed * dt;
      }
    });

    if (droplets) {
      var dummy = droplets.dummy;
      var swirl = (0.25 + Math.abs(vel) * 0.004) * speed;

      droplets.data.forEach(function (d, i) {
        d.ang += d.sp * swirl * dt * 4;
        d.y += d.yv * dt * (0.5 + Math.abs(vel) * 0.01);
        if (d.y > 5) d.y = -5;
        else if (d.y < -5) d.y = 5;

        var r = d.rad * (0.9 + Math.sin(t * 0.5 + i) * 0.05);
        dummy.position.set(
          Math.cos(d.ang) * r,
          d.y + Math.sin(t * 0.4 + i) * 0.2,
          Math.sin(d.ang) * r - 1
        );
        dummy.scale.setScalar(d.s);
        dummy.rotation.set(d.ang, d.ang * 0.7, 0);
        dummy.updateMatrix();
        droplets.mesh.setMatrixAt(i, dummy.matrix);
      });

      droplets.mesh.instanceMatrix.needsUpdate = true;
    }

    if (renderer) renderer.render(scene, camera);

    scroll.v *= 0.9;   // decay, so the native-scroll fallback settles
  }

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */

  window.addEventListener('pointermove', function (e) {
    mouse.tx = (e.clientX / window.innerWidth - 0.5) * 2;
    mouse.ty = (e.clientY / window.innerHeight - 0.5) * 2;
  });

  initReveals();
  initSmoothScroll();
  initGalleryParallax();

  if (window.THREE) {
    try {
      initScene();
    } catch (err) {
      console.warn('WebGL scene unavailable — the page renders without it.', err);
    }
  } else {
    console.warn('three.js did not load — the page renders without the scene.');
  }
})();
