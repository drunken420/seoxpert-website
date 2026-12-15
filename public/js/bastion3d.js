(function () {
  'use strict';
  var d = document;
  var mqRM = matchMedia('(prefers-reduced-motion: reduce)');
  var mqPhone = matchMedia('(max-width:900px), (pointer:coarse)');

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  var u = {
    clamp: clamp,
    lerp: function (a, b, k) { return a + (b - a) * k; },
    smooth: function (p, a, b) { var k = clamp((p - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); },
    outCubic: function (k) { return 1 - Math.pow(1 - k, 3); },
    outBack: function (k) { var c = 1.55; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); },
    rng: function (seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  };

  /* The logo's petal: a square with one fully rounded corner (a quarter disc). */
  function petalShape(T, s) {
    var sh = new T.Shape();
    sh.moveTo(0, 0); sh.lineTo(s, 0); sh.absarc(0, 0, s, 0, Math.PI / 2, false); sh.lineTo(0, 0);
    return sh;
  }

  /* A small drawn "Example" website for the browser window. Bars only, no words. */
  function siteTexture(T, W, H) {
    var c = d.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d');
    function rr(px, py, w, h, r, f) { x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r); x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath(); x.fillStyle = f; x.fill(); }
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);
    var bar = H * .115;
    x.fillStyle = '#efe4fb'; x.fillRect(0, 0, W, bar);
    ['#b06cff', '#d9b8ff', '#cdb6ea'].forEach(function (col, i) { x.beginPath(); x.arc(W * .035 + i * W * .032, bar / 2, H * .022, 0, 7); x.fillStyle = col; x.fill(); });
    rr(W * .16, bar * .22, W * .56, bar * .56, bar * .28, '#ffffff');
    /* page */
    var g = x.createLinearGradient(0, bar, W, H); g.addColorStop(0, '#fcfaff'); g.addColorStop(1, '#f0e4fc');
    x.fillStyle = g; x.fillRect(0, bar, W, H - bar);
    rr(W * .06, H * .22, W * .13, H * .035, H * .017, '#7b18c1');
    rr(W * .06, H * .31, W * .40, H * .07, H * .02, '#1a1026');
    rr(W * .06, H * .41, W * .31, H * .07, H * .02, '#1a1026');
    rr(W * .06, H * .53, W * .36, H * .028, H * .014, '#a99bbb');
    rr(W * .06, H * .585, W * .29, H * .028, H * .014, '#a99bbb');
    rr(W * .06, H * .67, W * .17, H * .09, H * .028, '#7b18c1');
    rr(W * .25, H * .67, W * .15, H * .09, H * .028, '#ffffff');
    /* art block with a white petal */
    var g2 = x.createLinearGradient(W * .56, H * .2, W * .94, H * .8); g2.addColorStop(0, '#d9b8ff'); g2.addColorStop(1, '#9a35e8');
    rr(W * .56, H * .2, W * .38, H * .56, H * .05, g2);
    x.fillStyle = 'rgba(255,255,255,.92)'; x.beginPath(); var px = W * .69, py = H * .58, s = H * .2;
    x.moveTo(px, py); x.lineTo(px + s, py); x.arc(px, py, s, 0, -Math.PI / 2, true); x.closePath(); x.fill();
    /* three small cards */
    for (var i = 0; i < 3; i++) { rr(W * (.06 + i * .3), H * .84, W * .28, H * .12, H * .03, '#ffffff'); rr(W * (.08 + i * .3), H * .875, W * .12, H * .025, H * .012, '#b06cff'); rr(W * (.08 + i * .3), H * .915, W * .2, H * .02, H * .01, '#d5c8e4'); }
    var tex = new T.CanvasTexture(c); tex.anisotropy = 4; return tex;
  }

  /* A soft round glow or shadow as a texture. */
  function blobTexture(T, rgb, a0) {
    var c = d.createElement('canvas'); c.width = c.height = 128; var x = c.getContext('2d');
    var g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(' + rgb + ',' + a0 + ')'); g.addColorStop(.55, 'rgba(' + rgb + ',' + (a0 * .38) + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return new T.CanvasTexture(c);
  }


  var pause = d.querySelector('.xb-pause');
  var stories = d.querySelector('.xb-stories');
  var paused = false;
  pause.hidden = mqRM.matches;
  pause.addEventListener('click', function () {
    paused = !paused;
    pause.setAttribute('aria-pressed', String(paused));
    stories.classList.toggle('xb-paused', paused);
    var previous = pause.getBoundingClientRect().top;
    d.documentElement.toggleAttribute('data-xb-still', paused);
    d.dispatchEvent(new Event('xb-layout'));
    if (pause.getBoundingClientRect().bottom < 0) {
      scrollBy({ top: pause.getBoundingClientRect().top - previous, behavior: 'instant' });
    }
  });
  mqRM.addEventListener('change', function () { pause.hidden = mqRM.matches; });

  // Both sections share the site's r128 download. Each has its own camera and visibility state.
  function three() {
    if (window.THREE) return Promise.resolve(window.THREE);
    if (!window.__pm3dThree) window.__pm3dThree = new Promise(function (resolve, reject) {
      var script = d.createElement('script');
      script.src = '/vendor/three-r128.min.js';
      script.onload = function () { resolve(window.THREE); };
      script.onerror = reject;
      d.head.appendChild(script);
    });
    return window.__pm3dThree;
  }

  function storyScene(selector, opts) {
    var root = d.querySelector(selector);
    var story = root.querySelector('.story'), pin = root.querySelector('.pin');
    var box = root.querySelector('.scene'), anchor = root.querySelector('[data-anchor]');
    var renderer, api, frameId = 0, visible = false, loading = false, failed = false;
    // Keep expanded copy steady if the reader has already scrolled to it.
    var staticCopy = root.querySelector('.steps') || root.querySelector('.clist li');
    function readingStory() {
      return window.scrollY > 0 && story.getBoundingClientRect().bottom > 0 &&
        staticCopy.getBoundingClientRect().top < innerHeight;
    }
    var readingStill = d.documentElement.classList.contains('xb-pin') && readingStory();
    var pinned = false;
    var progress = 0, elapsed = 0, last = 0;
    var mouse = { x: 0, y: 0, sx: 0, sy: 0 };

    function scrollProgress() {
      var distance = story.offsetHeight - pin.offsetHeight;
      var top = parseFloat(getComputedStyle(pin).top) || 0;
      return distance > 0 ? u.clamp((top - story.getBoundingClientRect().top) / distance, 0, 1) : 0;
    }

    function sizeScene() {
      if (!api || failed) return;
      var w = box.clientWidth, h = box.clientHeight;
      if (!w || !h) return;
      var boxRect = box.getBoundingClientRect(), a = anchor.getBoundingClientRect();
      renderer.setSize(w, h, false);
      api.resize(w, h, pinned ? { cx: a.left + a.width / 2 - boxRect.left,
        cy: a.top + a.height / 2 - boxRect.top, w: a.width, h: a.height } : null);
    }

    function frame(now) {
      frameId = 0;
      var dt = Math.min(.05, (now - last) / 1000);
      last = now;
      elapsed += dt;
      var target = pinned ? scrollProgress() : u.clamp(elapsed / opts.autoSec, 0, 1);
      progress = u.lerp(progress, target, Math.min(1, dt * (pinned ? 7 : 30)));
      mouse.sx = u.lerp(mouse.sx, mouse.x, dt * 3);
      mouse.sy = u.lerp(mouse.sy, mouse.y, dt * 3);
      api.update(progress, elapsed, dt, mouse);
      renderer.render(api.scene, api.camera);
      root.classList.add('xb-ready');
      if (pinned || progress < .999) frameId = requestAnimationFrame(frame);
    }

    function sync() {
      var active = visible && !readingStill && !d.hidden && !mqRM.matches && !paused && !failed;
      if (!active) {
        cancelAnimationFrame(frameId);
        frameId = 0;
        return;
      }
      if (renderer) {
        if (!frameId) { last = performance.now(); frameId = requestAnimationFrame(frame); }
      } else if (!loading) {
        loading = true;
        three().then(function (T) {
          loading = false;
          if (!visible || d.hidden || mqRM.matches || paused) return;
          renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
          renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mqPhone.matches ? 1.5 : 2));
          renderer.setClearColor(0x000000, 0);
          api = opts.build(T, { small: mqPhone.matches, u: u, petalShape: petalShape, siteTexture: siteTexture, blobTexture: blobTexture });
          renderer.domElement.setAttribute('aria-hidden','true');
          renderer.domElement.addEventListener('webglcontextlost', fallback);
          box.appendChild(renderer.domElement);
          layout();
        }).catch(fallback);
      }
    }

    function fallback() {
      failed = true;
      d.documentElement.setAttribute('data-xb-failed', '');
      d.dispatchEvent(new Event('xb-layout'));
    }

    function layout() {
      var desktop = d.documentElement.classList.contains('xb-pin');
      readingStill = readingStill && desktop && readingStory();
      root.classList.toggle('xb-scroll-ready', !readingStill);
      pinned = desktop && !readingStill;
      if (mqRM.matches || paused || failed) root.classList.remove('xb-ready');
      opts.dom(pinned ? scrollProgress() : null, pin);
      sizeScene();
      sync();
    }

    // Scroll drives the words even when the 3D library is still downloading.
    addEventListener('scroll', function () {
      if (readingStill && !readingStory()) layout();
      else if (pinned) opts.dom(scrollProgress(), pin);
    }, { passive: true });
    addEventListener('resize', layout);
    d.addEventListener('xb-layout', layout);
    pin.addEventListener('pointermove', function (e) {
      mouse.x = e.clientX / innerWidth * 2 - 1;
      mouse.y = e.clientY / innerHeight * 2 - 1;
    });
    mqRM.addEventListener('change', layout);
    d.addEventListener('visibilitychange', sync);
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      sync();
    }).observe(box);
  }

/* Concept 1: the bastion tower.
   A round purple tower is built block by block behind an Example website window as the page scrolls.
   Its battlements are the logo's petal shape. Scroll story: 0 = foundations, 1 = finished and on guard. */
(function () {
  'use strict';

  /* where each step starts (share of the scroll) */
  var B = [.10, .26, .42, .56, .70, .84];
  var lis = null, heroEl = null, stepsEl = null, lastA = -2;

  storyScene('.xb-tower', {
    autoSec: 7,
    /* p = scroll progress in the pinned layout, or null in the simple stacked layout (phones, reduce motion) */
    dom: function (p, pin) {
      if (!lis) { lis = [].slice.call(pin.querySelectorAll('.slist li')); heroEl = pin.querySelector('.herocopy'); stepsEl = pin.querySelector('.steps'); }
      if (p == null) {
        if (lastA !== -1) { lastA = -1; lis.forEach(function (li) { li.classList.remove('on', 'done'); }); heroEl.style.cssText = ''; stepsEl.style.cssText = ''; }
        return;
      }
      var ho = 1 - u.smooth(p, .035, .095), so = u.smooth(p, .085, .15);
      heroEl.style.opacity = ho.toFixed(3); heroEl.style.transform = 'translateY(calc(-50% - ' + ((1 - ho) * 34).toFixed(1) + 'px))'; heroEl.style.visibility = ho < .01 ? 'hidden' : 'visible';
      stepsEl.style.opacity = so.toFixed(3); stepsEl.style.transform = 'translateY(calc(-50% + ' + ((1 - so) * 34).toFixed(1) + 'px))'; stepsEl.style.visibility = so < .01 ? 'hidden' : 'visible';
      var a = 0; for (var i = 0; i < B.length; i++) if (p >= B[i]) a = i + 1;
      var fin = p > .975;
      var key = a + (fin ? 10 : 0);
      if (key !== lastA) { lastA = key; lis.forEach(function (li, i) { li.classList.toggle('on', i + 1 === a); li.classList.toggle('done', i + 1 < a || fin); }); }
    },

    build: function (T, ctx) {
      var rnd = u.rng(7), seg = ctx.small ? 4 : 7;
      var scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 90);
      scene.add(new T.HemisphereLight(0xffffff, 0xc9aef0, .8));
      var sun = new T.DirectionalLight(0xffffff, .5); sun.position.set(5, 9, 7); scene.add(sun);
      var rim = new T.DirectionalLight(0xd9b8ff, .32); rim.position.set(-7, 4, -5); scene.add(rim);
      var world = new T.Group(); scene.add(world);

      var pal = [0x5a0f98, 0x6a12ad, 0x7b18c1, 0x8a26d4, 0x9a35e8, 0xa855f2];
      var mats = pal.map(function (c) { return new T.MeshStandardMaterial({ color: c, roughness: .52, metalness: .04 }); });
      var pale = new T.MeshStandardMaterial({ color: 0xdcc4fb, roughness: .45 });
      var glowM = new T.MeshStandardMaterial({ color: 0xead9ff, roughness: .35, emissive: 0xb06cff, emissiveIntensity: .2 });

      function arcBrick(rIn, rOut, a, h) {
        var b = .028, s = new T.Shape();
        s.absarc(0, 0, rOut - b, -a / 2, a / 2, false); s.absarc(0, 0, rIn + b, a / 2, -a / 2, true); s.closePath();
        var g = new T.ExtrudeGeometry(s, { depth: h - 2 * b - .02, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: seg });
        g.rotateX(-Math.PI / 2); g.translate(0, b, 0); return g;
      }
      function petalGeo(s, depth) {
        var g = new T.ExtrudeGeometry(ctx.petalShape(T, s), { depth: depth - .04, bevelEnabled: true, bevelThickness: .02, bevelSize: .02, bevelSegments: 2, curveSegments: ctx.small ? 8 : 14 });
        g.translate(-s / 2, 0, -(depth - .04) / 2); return g;
      }

      /* ---- pieces that fly into place ---- */
      var pieces = [];
      function add(obj, t0, dur, off, spin, sc0, cloud) {
        world.add(obj);
        pieces.push({ o: obj, hx: obj.position.x, hy: obj.position.y, hz: obj.position.z, hr: obj.rotation.y, t0: t0, dur: dur, off: off, spin: spin, sc0: sc0, cloud: cloud, s: rnd(), k: -1 });
      }
      function span(list, a, b, dur) { list.forEach(function (it, i) { it.t0 = a + (list.length > 1 ? i / (list.length - 1) : 0) * Math.max(0, b - a - dur); it.dur = dur; }); }

      var TC = { x: 0, z: -1.25 }, CC = { x: 0, z: .55 }, FRONT = -Math.PI / 2;
      var TH = .4, TN = 12, TRO = 1.45, TRI = 1.0, COURSES = 9;
      var gT = arcBrick(TRI, TRO, Math.PI * 2 / TN - .035, TH);
      var s1 = [], s3 = [], allT = [];
      for (var c = 0; c < COURSES; c++) for (var i = 0; i < TN; i++) {
        var m = new T.Mesh(gT, rnd() < .07 ? pale : mats[Math.min(5, Math.floor(c / COURSES * 4.2 + rnd() * 1.7))]);
        m.position.set(TC.x, c * TH, TC.z); m.rotation.y = (i + (c % 2) * .5) * Math.PI * 2 / TN;
        var it = { m: m, t0: -1, dur: .05 };              /* the first three courses are the foundations: always in place */
        allT.push(it);
        if (c >= 3 && c <= 5) s1.push(it); else if (c >= 6) s3.push(it);
      }
      span(s1, B[0] + .005, B[1] - .01, .055); span(s3, B[2] + .005, B[3] - .05, .05);
      /* blocks still to be placed wait above the tower in a slowly turning spiral, then drop into their course */
      var hi = 0;
      allT.forEach(function (it) {
        var wait = it.t0 >= 0 ? hi++ : 0;
        add(it.m, it.t0, it.dur, { x: 0, y: 4.05 + wait * .034 - it.m.position.y, z: 0 }, 0, .7, 1);
      });

      /* curtain wall that wraps round the website */
      var WN = 28, WRO = 2.78, WRI = 2.46, WH = .36, WMID = (WRO + WRI) / 2;
      var gW = arcBrick(WRI, WRO, Math.PI * 2 / WN - .022, WH), gM = petalGeo(.3, .24), gMT = petalGeo(.5, .4);
      var s2 = [], s2m = [], s5 = [], s5m = [];
      function angd(a, b) { var x = Math.atan2(Math.sin(a - b), Math.cos(a - b)); return Math.abs(x); }
      for (c = 0; c < 2; c++) for (i = 0; i < WN; i++) {
        var phi = (i + (c % 2) * .5) * Math.PI * 2 / WN;
        var wx = CC.x + WMID * Math.cos(phi), wz = CC.z - WMID * Math.sin(phi);
        if (Math.hypot(wx - TC.x, wz - TC.z) < TRO + .1) continue;      /* the tower stands here */
        var gate = angd(phi, FRONT) < .6;
        if (gate && c === 1) continue;                                   /* the gate is one course high, so the website stays in view */
        var w = new T.Mesh(gW, mats[Math.min(5, 1 + c * 2 + Math.floor(rnd() * 2.4))]);
        w.position.set(CC.x, c * WH, CC.z); w.rotation.y = phi;
        (gate ? s5 : s2).push({ m: w, y: c });
        if ((c === 1 && i % 2 === 0) || (gate && i % 2 === 1)) {
          var pv = new T.Group(); pv.position.set(CC.x, (c + 1) * WH, CC.z); pv.rotation.y = phi;
          var pm = new T.Mesh(gM, gate ? pale : mats[4]); pm.position.set(WMID, 0, 0); pm.rotation.y = Math.PI / 2; pv.add(pm);
          (gate ? s5m : s2m).push({ m: pv });
        }
      }
      span(s2, B[1] + .005, B[2] - .05, .05); span(s2m, B[2] - .06, B[2] - .01, .04);
      span(s5, B[4] + .01, B[5] - .06, .05); span(s5m, B[5] - .06, B[5] - .015, .04);
      s2.forEach(function (it, i) { add(it.m, it.t0, it.dur, { x: 0, y: 3.9 + i * .05 - it.m.position.y, z: TC.z - CC.z }, i * .42, .6, -1); });
      s2m.forEach(function (it) { add(it.m, it.t0, it.dur, { x: 0, y: 1.4, z: 0 }, 0, 0, false); });
      s5.forEach(function (it) { add(it.m, it.t0, it.dur, { x: 0, y: -.45, z: 0 }, 0, 0, false); });       /* the gate rises out of the ground */
      s5m.forEach(function (it) { add(it.m, it.t0, it.dur, { x: 0, y: .9, z: 0 }, 0, 0, false); });

      /* petal battlements on the tower */
      var s4 = [];
      for (i = 0; i < 6; i++) {
        var tp = new T.Group(); tp.position.set(TC.x, COURSES * TH, TC.z); tp.rotation.y = i * Math.PI / 3 + .26;
        var tm = new T.Mesh(gMT, mats[i % 2 ? 4 : 2]); tm.position.set((TRO + TRI) / 2, 0, 0); tm.rotation.y = Math.PI / 2; tp.add(tm);
        s4.push({ m: tp });
      }
      span(s4, B[3] + .005, B[3] + .075, .045);
      s4.forEach(function (it) { add(it.m, it.t0, it.dur, { x: 0, y: 2.2, z: 0 }, 1.2, 0, false); });

      /* keystone: a pale petal set into the front of the tower (the locked-away secrets) */
      var kp = new T.Group(); kp.position.set(TC.x, 2.42, TC.z); kp.rotation.y = FRONT;
      var km = new T.Mesh(petalGeo(.62, .16), glowM); km.position.set(TRO + .03, 0, 0); km.rotation.y = Math.PI / 2; kp.add(km);
      add(kp, B[3] - .05, .045, { x: 0, y: .5, z: 3.2 }, 0, .2, false);

      /* beacon: the logo's light petal, floating over the tower */
      var beacon = new T.Group(); beacon.position.set(TC.x, COURSES * TH + 1.0, TC.z);
      var bg = petalGeo(.82, .14); bg.translate(0, -.41, 0);
      var bm = new T.Mesh(bg, new T.MeshStandardMaterial({ color: 0xa45cf5, roughness: .3, emissive: 0x7b18c1, emissiveIntensity: .3 }));
      bm.rotation.z = Math.PI / 4; beacon.add(bm);
      var halo = new T.Sprite(new T.SpriteMaterial({ map: ctx.blobTexture(T, '190,140,255', .75), transparent: true, depthWrite: false }));
      halo.scale.set(3.4, 3.4, 1); beacon.add(halo); world.add(beacon);

      /* the Example website window */
      var win = new T.Group(); win.position.set(0, 1.2, .62);
      var white = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .6 });
      var face = new T.MeshBasicMaterial({ map: ctx.siteTexture(T, ctx.small ? 512 : 768, ctx.small ? 332 : 498) });
      win.add(new T.Mesh(new T.BoxGeometry(2.7, 1.75, .08), [white, white, white, white, face, white]));
      var rimM = new T.Mesh(new T.BoxGeometry(2.82, 1.87, .05), new T.MeshStandardMaterial({ color: 0xe9dcfb, roughness: .5 })); rimM.position.z = -.03; win.add(rimM);
      world.add(win);

      /* ground: a soft lavender disc and two soft shadows */
      function flat(tex, size, x, z, y) { var m = new T.Mesh(new T.PlaneGeometry(size, size), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); world.add(m); return m; }
      flat(ctx.blobTexture(T, '206,172,246', .95), 12.5, 0, .3, -.02);
      var shT = ctx.blobTexture(T, '70,20,120', .5);
      flat(shT, 5.2, TC.x, TC.z, .0); var shW = flat(shT, 3.6, 0, .7, .005); shW.scale.set(1, .42, 1);

      /* petals drifting up (a few always, more at the end) */
      var petals = [], pg = new T.ShapeGeometry(ctx.petalShape(T, 1), 10); pg.translate(-.5, -.5, 0);
      var PN = ctx.small ? 16 : 30;
      for (i = 0; i < PN; i++) {
        var pmat = new T.MeshBasicMaterial({ color: [0xb06cff, 0x9a35e8, 0xd9b8ff, 0x7b18c1][i % 4], transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false });
        var pp = new T.Mesh(pg, pmat); var ang = rnd() * 6.28, rad = 1.6 + rnd() * 3.4;
        pp.userData = { x: Math.cos(ang) * rad, z: Math.sin(ang) * rad * .7 + .2, ph: rnd(), sp: .035 + rnd() * .04, sz: .1 + rnd() * .16, amb: i < 8 };
        world.add(pp); petals.push(pp);
      }

      var view = { w: 1, h: 1, a: null, dist: 13 };
      function resize(w, h, a) {
        view.w = w; view.h = h; view.a = a; cam.aspect = w / h;
        var tan = Math.tan(15 * Math.PI / 180);
        if (a) { view.dist = Math.max(15, 3.55 * h / (a.w * tan)); cam.setViewOffset(w, h, Math.round(w / 2 - a.cx), 0, w, h); }
        else { cam.clearViewOffset(); view.dist = Math.max(15.2, 3.7 / (tan * (w / h))); }
        cam.updateProjectionMatrix();
      }

      function update(p, t, dt, mouse) {
        for (var i = 0; i < pieces.length; i++) {
          var pc = pieces[i], k = u.clamp((p - pc.t0) / pc.dur, 0, 1);
          if (k === 1 && pc.k === 1) continue;
          pc.k = k;
          var e = u.outCubic(k), inv = 1 - e, o = pc.o;
          o.position.set(pc.hx + pc.off.x * inv, pc.hy + pc.off.y * inv + (pc.cloud ? Math.sin(t * .9 + pc.hy * 3) * .05 * inv : 0), pc.hz + pc.off.z * inv);
          o.rotation.y = pc.hr + inv * (pc.spin + (pc.cloud ? t * .22 * pc.cloud : 0));
          var sc = pc.sc0 + (1 - pc.sc0) * (k <= 0 ? 0 : u.outBack(k));
          o.scale.setScalar(Math.max(.0001, sc)); o.visible = sc > .001;
        }
        var bk = u.clamp((p - (B[3] + .07)) / .06, 0, 1), bs = bk <= 0 ? 0 : u.outBack(bk);
        beacon.visible = bs > .001; beacon.scale.setScalar(Math.max(.0001, bs));
        bm.rotation.y = t * .7; beacon.position.y = COURSES * TH + 1.0 + Math.sin(t * 1.1) * .07;
        var fin = u.smooth(p, B[5], .95);
        halo.material.opacity = .55 + .25 * Math.sin(t * 1.6) + fin * .2; var hs = 3.2 + fin * 1.6 + Math.sin(t * 1.6) * .15; halo.scale.set(hs, hs, 1);
        glowM.emissiveIntensity = .18 + .1 * Math.sin(t * 2) + fin * .12;
        win.position.y = 1.2 + Math.sin(t * .8) * .035;
        for (i = 0; i < petals.length; i++) {
          var q = petals[i], d = q.userData, uu = (t * d.sp + d.ph) % 1, vis = (d.amb ? .5 : 0) + fin * (d.amb ? .35 : .8);
          q.position.set(d.x + Math.sin(uu * 6 + d.ph * 9) * .35, uu * 6.4 - .2, d.z);
          q.rotation.set(uu * 5 + d.ph, uu * 7, uu * 4); q.scale.setScalar(d.sz);
          q.material.opacity = Math.sin(Math.PI * uu) * vis;
        }
        /* camera: a slow quarter turn round the tower as it rises */
        var ep = u.smooth(p, 0, 1);
        var az = u.lerp(.46, -.34, ep) + Math.sin(t * .22) * .03 + (mouse.sx || 0) * .07;
        var el = u.lerp(.27, .2, ep) - (mouse.sy || 0) * .03;
        var ty = u.lerp(2.6, 2.0, ep), dist = view.dist * u.lerp(1.1, .96, ep);
        cam.position.set(Math.sin(az) * Math.cos(el) * dist, ty + Math.sin(el) * dist, -.2 + Math.cos(az) * Math.cos(el) * dist);
        cam.lookAt(0, ty, -.2);
      }
      return { scene: scene, camera: cam, update: update, resize: resize };
    }
  });
})();

/* Concept 2: the website armouring itself.
   An Example website window floats in the middle with its armour parts hovering around it.
   As the page scrolls, each part flies in and snaps on. The corner guards are the logo's petal shape.
   Scroll story: 0 = parts apart, 1 = fully armoured. */
(function () {
  'use strict';

  var B = [.10, .25, .40, .55, .70, .84];   /* where each layer starts (share of the scroll) */
  var LAND = .095;                          /* how long a part takes to fly in */
  var els = null, lastA = -2;

  storyScene('.xb-armour', {
    autoSec: 7,
    dom: function (p, pin) {
      if (!els) els = { lis: [].slice.call(pin.querySelectorAll('.clist li')), seal: pin.querySelector('.sealed') };
      if (p == null) {
        if (lastA !== -1) { lastA = -1; els.lis.forEach(function (li) { li.classList.remove('in', 'on'); }); els.seal.classList.remove('in'); }
        return;
      }
      var a = 0; for (var i = 0; i < B.length; i++) if (p >= B[i] + LAND * .55) a = i + 1;
      var fin = p > .955, key = a + (fin ? 10 : 0);
      if (key !== lastA) {
        lastA = key;
        els.lis.forEach(function (li, i) { li.classList.toggle('in', i + 1 <= a); li.classList.toggle('on', i + 1 === a && !fin); });
        els.seal.classList.toggle('in', fin);
      }
    },

    build: function (T, ctx) {
      var rnd = u.rng(11);
      var scene = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, .1, 90);
      scene.add(new T.HemisphereLight(0xffffff, 0xc9aef0, .78));
      var sun = new T.DirectionalLight(0xffffff, .5); sun.position.set(3, 6, 9); scene.add(sun);
      var rim = new T.DirectionalLight(0xd9b8ff, .35); rim.position.set(-7, 2, -4); scene.add(rim);
      var rig = new T.Group(); scene.add(rig);

      function mat(c, extra) { var o = { color: c, roughness: .42, metalness: .06, emissive: 0xb06cff, emissiveIntensity: 0 }; for (var k in extra) o[k] = extra[k]; return new T.MeshStandardMaterial(o); }
      function rrShape(w, h, tl, tr, br, bl) {
        var x = -w / 2, y = -h / 2, s = new T.Shape();
        s.moveTo(x + bl, y); s.lineTo(x + w - br, y); s.absarc(x + w - br, y + br, br, -Math.PI / 2, 0, false);
        s.lineTo(x + w, y + h - tr); s.absarc(x + w - tr, y + h - tr, tr, 0, Math.PI / 2, false);
        s.lineTo(x + tl, y + h); s.absarc(x + tl, y + h - tl, tl, Math.PI / 2, Math.PI, false);
        s.lineTo(x, y + bl); s.absarc(x + bl, y + bl, bl, Math.PI, Math.PI * 1.5, false);
        return s;
      }
      function slab(shape, depth, bevel) {
        return new T.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: ctx.small ? 8 : 16 });
      }

      /* ---- the Example website window ---- */
      var WW = 3.6, WH = 2.3;
      var white = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .6 });
      var face = new T.MeshBasicMaterial({ map: ctx.siteTexture(T, ctx.small ? 512 : 1024, ctx.small ? 327 : 654) });
      rig.add(new T.Mesh(new T.BoxGeometry(WW, WH, .09), [white, white, white, white, face, white]));

      /* ---- armour parts ---- */
      var parts = [];
      function part(obj, step, home, away, opt) {
        rig.add(obj);
        var o = { o: obj, h: home, a: away, t0: B[step] + (opt && opt.delay || 0), dur: (opt && opt.dur) || LAND, s: rnd(), mats: (opt && opt.mats) || [], turn: opt && opt.turn };
        parts.push(o); return o;
      }

      /* 1. backplate: two big rounded corners, like the logo's petals */
      var mBack = mat(0x7b18c1);
      var gBack = slab(rrShape(3.98, 2.68, .14, .74, .14, .74), .12, .03); gBack.translate(0, 0, -.21);
      part(new T.Mesh(gBack, mBack), 0, { p: [0, 0, 0], r: [0, 0, 0], s: 1 }, { p: [-.5, .15, -3.4], r: [.25, .55, -.12], s: 1 }, { mats: [mBack] });

      /* 2. edge rails */
      var mRail = mat(0xa45cf5);
      var led = mat(0xf1e4ff, { emissive: 0xb06cff });
      [[0, 1.2, 2.84, .13, 0, 1.5], [0, -1.2, 2.84, .13, 0, -1.2], [-1.85, 0, .13, 1.54, -2.0, 0], [1.85, 0, .13, 1.54, 2.0, 0]].forEach(function (r, i) {
        var g = new T.Group(); g.add(new T.Mesh(new T.BoxGeometry(r[2], r[3], .22), mRail));
        if (i === 0) { var l = new T.Mesh(new T.BoxGeometry(.34, .07, .05), led); l.position.set(1.0, 0, .12); g.add(l); }
        part(g, 1, { p: [r[0], r[1], 0], r: [0, 0, 0], s: 1 }, { p: [r[0] + r[4], r[1] + r[5], .5 + i * .22], r: [i % 2 ? .5 : -.4, .3, r[4] ? .5 : .16], s: 1 }, { mats: [mRail], delay: i * .012, dur: LAND - .03 });
      });

      /* 3. corner guards: four petals, right angle on the corner, round side facing in */
      var mGuard = mat(0x5f10a0);
      var gGuard = slab(ctx.petalShape(T, .56), .3, .025); gGuard.translate(0, 0, -.15);
      [[1, 1, Math.PI], [-1, 1, -Math.PI / 2], [-1, -1, 0], [1, -1, Math.PI / 2]].forEach(function (c, i) {
        var hx = c[0] * (WW / 2 + .12), hy = c[1] * (WH / 2 + .12);
        part(new T.Mesh(gGuard, mGuard), 2, { p: [hx, hy, 0], r: [0, 0, c[2]], s: 1 }, { p: [hx + c[0] * 1.25, hy + c[1] * .95, 1.5 + (i % 2) * .5], r: [.5 * c[1], -.6 * c[0], c[2] + 1.5], s: 1 }, { mats: [mGuard], delay: i * .014, dur: LAND - .035 });
      });

      /* 4. the secrets chip: flies into the backplate and is gone */
      var chip = new T.Group(), mChip = mat(0xf3e9ff, { emissiveIntensity: .25 });
      var gChip = slab(rrShape(.66, .42, .09, .09, .09, .09), .06, .015); gChip.translate(0, 0, -.03); chip.add(new T.Mesh(gChip, mChip));
      var cp = new T.Mesh(slab(ctx.petalShape(T, .2), .03, .008), mat(0x7b18c1)); cp.position.set(-.1, -.1, .04); chip.add(cp);
      var chipGlow = new T.Sprite(new T.SpriteMaterial({ map: ctx.blobTexture(T, '176,108,255', .8), transparent: true, depthWrite: false })); chipGlow.scale.set(1.5, 1.5, 1); chipGlow.position.z = -.1; chip.add(chipGlow);
      var chipPart = part(chip, 3, { p: [.95, -.25, -.12], r: [0, 0, 0], s: .02 }, { p: [2.95, 1.2, 1.5], r: [.3, -.55, .25], s: 1 }, { mats: [], dur: LAND + .01 });

      /* 5. privacy glass over the right side of the page */
      var mGlass = new T.MeshStandardMaterial({ color: 0xe9d9fc, transparent: true, opacity: .74, roughness: .15, metalness: 0, emissive: 0xb06cff, emissiveIntensity: 0 });
      var glass = new T.Group();
      var gGlass = slab(rrShape(1.56, 1.9, .12, .12, .12, .12), .025, .01); glass.add(new T.Mesh(gGlass, mGlass));
      var gp = new T.Mesh(slab(ctx.petalShape(T, .24), .04, .01), mat(0x7b18c1)); gp.position.set(-.6, .55, .04); glass.add(gp);
      [.2, .02, -.16].forEach(function (y, i) { var b = new T.Mesh(new T.BoxGeometry(i === 2 ? .7 : 1.2, .08, .02), mat(0xc4a6ea)); b.position.set(i === 2 ? -.25 : 0, y, .045); glass.add(b); });
      part(glass, 4, { p: [.93, -.13, .06], r: [0, 0, 0], s: 1 }, { p: [2.1, -.5, 2.0], r: [.1, -.2, .12], s: 1 }, { mats: [mGlass] });

      /* 6. the latch: turns and locks at the bottom */
      var mLatch = mat(0x7b18c1), latch = new T.Group();
      var disc = new T.Mesh(new T.CylinderGeometry(.33, .33, .13, ctx.small ? 24 : 40), mLatch); disc.rotation.x = Math.PI / 2; latch.add(disc);
      var lp = new T.Mesh(slab(ctx.petalShape(T, .3), .03, .008), mat(0xffffff, { emissiveIntensity: .15 })); lp.position.set(-.15, -.15, .07); latch.add(lp);
      part(latch, 5, { p: [0, -1.2, .14], r: [0, 0, 0], s: 1 }, { p: [0, -2.75, 1.3], r: [.5, .3, -Math.PI / 2], s: 1 }, { mats: [mLatch], turn: true });

      /* soft glow behind, soft shadow below, petals drifting up */
      var back = new T.Sprite(new T.SpriteMaterial({ map: ctx.blobTexture(T, '200,160,255', .7), transparent: true, depthWrite: false }));
      back.scale.set(9, 7, 1); back.position.z = -2.2; scene.add(back);
      var sh = new T.Mesh(new T.PlaneGeometry(6.4, 2.2), new T.MeshBasicMaterial({ map: ctx.blobTexture(T, '70,20,120', .34), transparent: true, depthWrite: false }));
      sh.rotation.x = -Math.PI / 2; sh.position.y = -2.05; scene.add(sh);
      var petals = [], pg = new T.ShapeGeometry(ctx.petalShape(T, 1), 10); pg.translate(-.5, -.5, 0);
      var PN = ctx.small ? 14 : 28;
      for (var i = 0; i < PN; i++) {
        var pm = new T.MeshBasicMaterial({ color: [0xb06cff, 0x9a35e8, 0xd9b8ff, 0x7b18c1][i % 4], transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false });
        var q = new T.Mesh(pg, pm);
        q.userData = { x: (rnd() * 2 - 1) * 5.2, z: -1.5 + rnd() * 2.6, ph: rnd(), sp: .03 + rnd() * .04, sz: .09 + rnd() * .15, amb: i < 9 };
        scene.add(q); petals.push(q);
      }

      var view = { w: 1, h: 1, a: null, dist: 11 };
      function resize(w, h, a) {
        view.w = w; view.h = h; view.a = a; cam.aspect = w / h;
        var k = 2 * Math.tan(14 * Math.PI / 180);
        if (a) view.dist = Math.max(3.3 / (k * .62), 3.85 * h / (k * a.w));
        else view.dist = Math.max(3.4 / (k * .7), 4.6 / (k * (w / h) * .93));
      }

      function update(p, t, dt, mouse) {
        var fin = u.smooth(p, .9, .97), pulse = fin * (.07 + .05 * Math.sin(t * 2.2));
        for (var i = 0; i < parts.length; i++) {
          var pc = parts[i], k = u.clamp((p - pc.t0) / pc.dur, 0, 1), e = u.outCubic(k), inv = 1 - e, o = pc.o, h = pc.h, a = pc.a;
          var bob = inv * Math.sin(t * .8 + pc.s * 30);
          o.position.set(u.lerp(a.p[0], h.p[0], e), u.lerp(a.p[1], h.p[1], e) + bob * .09, u.lerp(a.p[2], h.p[2], e));
          o.rotation.set(u.lerp(a.r[0], h.r[0], e) + bob * .06, u.lerp(a.r[1], h.r[1], e) + inv * Math.sin(t * .5 + pc.s * 20) * .12, pc.turn ? a.r[2] * (1 - (k < .55 ? 0 : u.outBack((k - .55) / .45))) : u.lerp(a.r[2], h.r[2], e));
          var sc = u.lerp(a.s, h.s, k < 1 ? e * e : 1); o.scale.setScalar(sc); o.visible = sc > .03;
          /* a short flash as the part lands */
          var fl = k >= 1 ? Math.max(0, 1 - (p - (pc.t0 + pc.dur)) / .03) : 0;
          for (var m = 0; m < pc.mats.length; m++) pc.mats[m].emissiveIntensity = fl * .4 + pulse;
        }
        var ck = u.clamp((p - chipPart.t0) / chipPart.dur, 0, 1);
        chipGlow.material.opacity = (1 - ck) * (.55 + .25 * Math.sin(t * 2));
        led.emissiveIntensity = u.smooth(p, chipPart.t0 + chipPart.dur - .01, chipPart.t0 + chipPart.dur + .02) * (.75 + .25 * Math.sin(t * 3));
        var ep = u.smooth(p, .04, .96);
        rig.rotation.y = u.lerp(-.52, .34, ep) + Math.sin(t * .3) * .04 + (mouse.sx || 0) * .09;
        rig.rotation.x = u.lerp(.16, .06, ep) + (mouse.sy || 0) * .05;
        rig.position.y = Math.sin(t * .8) * .04;
        back.material.opacity = .75 + fin * .25; var bs = 1 + fin * .18 + Math.sin(t * 1.4) * .02; back.scale.set(9 * bs, 7 * bs, 1);
        for (i = 0; i < petals.length; i++) {
          var q = petals[i], d = q.userData, uu = (t * d.sp + d.ph) % 1, vis = (d.amb ? .5 : 0) + fin * (d.amb ? .35 : .8);
          q.position.set(d.x + Math.sin(uu * 6 + d.ph * 9) * .3, uu * 6 - 3, d.z);
          q.rotation.set(uu * 5 + d.ph, uu * 7, uu * 4); q.scale.setScalar(d.sz);
          q.material.opacity = Math.sin(Math.PI * uu) * vis;
        }
        /* camera: further back and lower on screen under the headline, then closer and centred for the story */
        var hk = view.a ? 1 - u.smooth(p, .02, .12) : 0;
        var dist = view.dist * (1 + hk * .2 + (view.a ? 0 : (1 - u.smooth(p, 0, .9)) * .16));
        cam.position.set(0, .1, dist); cam.lookAt(0, 0, 0);
        if (view.a) cam.setViewOffset(view.w, view.h, Math.round(view.w / 2 - view.a.cx), Math.round(view.h / 2 - view.a.cy - hk * view.h * .22), view.w, view.h);
        else { cam.clearViewOffset(); cam.updateProjectionMatrix(); }
      }
      return { scene: scene, camera: cam, update: update, resize: resize };
    }
  });
})();

  // Both scroll handlers are installed. Measure the animated layout at the current scroll position.
  d.documentElement.setAttribute('data-xb-interactive', '');
  d.dispatchEvent(new Event('xb-layout'));
})();
