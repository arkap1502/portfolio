/* ==========================================================================
   Hero particle field
   --------------------------------------------------------------------------
   The home portrait is rebuilt from ~90,000 GPU points sampled from the same
   photograph and the same `object-fit: cover` crop, so the dot field keeps the
   figure, colour and framing of the original image.

   The cursor blows a soft hole through the field: points near the swept cursor
   segment receive an outward impulse and spring back with damping. Physics runs
   on the CPU over typed arrays, rendering is a single drawArrays call, and the
   loop sleeps whenever the field is at rest.

   Nothing here touches layout, the intro, the scroll motion layer or any other
   page: the canvas is clipped by the portrait's existing circle, and the
   photograph is only faded out after the first particle frame is drawn.
   ========================================================================== */

(function () {
  'use strict';

  var canvas = document.getElementById('heroParticles');
  if (!canvas) return;

  var portrait = canvas.parentNode;
  if (!portrait || !portrait.classList || !portrait.classList.contains('home-hero__portrait')) return;

  var img = portrait.querySelector('img');
  if (!img) return;

  var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  if (motionQuery && motionQuery.matches) return;

  var VERT_SRC = [
    'attribute vec2 a_base;',
    'attribute vec2 a_disp;',
    'attribute vec3 a_color;',
    'attribute vec2 a_meta;',
    'uniform float u_dpr;',
    'uniform float u_size;',
    'varying vec3 v_color;',
    'varying float v_alpha;',
    'void main() {',
    '  float depth = 0.9 + a_meta.x * 0.2;',
    '  gl_Position = vec4(a_base + a_disp * depth, 0.0, 1.0);',
    '  gl_PointSize = u_size * u_dpr * (0.94 + a_meta.x * 0.12);',
    '  v_color = a_color;',
    '  v_alpha = 0.86 + a_meta.y * 0.14;',
    '}'
  ].join('\n');

  var FRAG_SRC = [
    'precision mediump float;',
    'varying vec3 v_color;',
    'varying float v_alpha;',
    'uniform float u_opacity;',
    'void main() {',
    '  vec2 p = gl_PointCoord - 0.5;',
    '  float r = dot(p, p) * 4.0;',
    '  float core = 1.0 - smoothstep(0.30, 0.90, r);',
    '  float halo = (1.0 - smoothstep(0.0, 1.0, r)) * 0.25;',
    '  float alpha = (core + halo) * v_alpha * u_opacity;',
    '  if (alpha < 0.015) discard;',
    '  vec3 tint = v_color * (0.95 + halo * 0.35);',
    '  gl_FragColor = vec4(tint * alpha, alpha);',
    '}'
  ].join('\n');

  /* ------------------------------------------------------------- device tier */

  function pickCount() {
    var w = window.innerWidth || 1200;
    var cores = navigator.hardwareConcurrency || 8;
    var memory = navigator.deviceMemory || 8;
    var weak = cores <= 4 || memory <= 4;

    if (w >= 1024) return weak ? 54000 : 90000;
    if (w >= 700) return weak ? 32000 : 54000;
    return (cores <= 4 || memory <= 2) ? 18000 : 30000;
  }

  function mulberry32(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ------------------------------------------------------------------ state */

  var gl = null;
  var program = null;
  var uniforms = {};
  var buffers = {};
  var count = 0;
  var base = null;
  var disp = null;
  var vel = null;
  var active = null;
  var alive = null;
  var activeCount = 0;

  var pointSize = 1.5;
  var dpr = 1;
  var started = false;
  var disposed = false;
  var running = false;
  var rafId = 0;
  var lastFrame = 0;
  var resizeObserver = null;
  var introObserver = null;
  var introTimer = 0;

  var pointer = {
    x: 0,
    y: 0,
    frameX: 0,
    frameY: 0,
    over: false,
    down: false,
    moved: false
  };

  /* -------------------------------------------------------------- particles */

  function build() {
    count = pickCount();

    base = new Float32Array(count * 2);
    disp = new Float32Array(count * 2);
    vel = new Float32Array(count * 2);
    alive = new Uint8Array(count);
    active = new Uint32Array(count);

    var colors = new Uint8Array(count * 3);
    var meta = new Uint8Array(count * 2);

    var naturalW = img.naturalWidth || img.width;
    var naturalH = img.naturalHeight || img.height;
    if (!naturalW || !naturalH) return false;

    /* Reproduce the CSS crop: square frame, object-fit cover, 50% 18%. */
    var side = Math.min(naturalW, naturalH);
    var cropX = (naturalW - side) * 0.5;
    var cropY = (naturalH - side) * 0.18;

    var sample = 768;
    var offscreen = document.createElement('canvas');
    offscreen.width = sample;
    offscreen.height = sample;
    var ctx = offscreen.getContext('2d', { willReadFrequently: true });
    if (!ctx) return false;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    var pixels;
    try {
      ctx.drawImage(img, cropX, cropY, side, side, 0, 0, sample, sample);
      pixels = ctx.getImageData(0, 0, sample, sample).data;
    } catch (error) {
      return false;
    }

    var rand = mulberry32(0x9e3779b9);
    var target = count;
    var grid = Math.max(2, Math.round(Math.sqrt(target / (Math.PI / 4))));
    var cell = 1 / grid;
    var edge = 0.497;
    var edgeSq = edge * edge;
    var index = 0;
    var row;
    var col;

    function addAt(u, v) {
      var px = Math.min(sample - 1, Math.max(0, (u * sample) | 0));
      var py = Math.min(sample - 1, Math.max(0, (v * sample) | 0));

      /* Average a 3x3 neighbourhood so the photo keeps its tones without
         high-frequency sampling noise. */
      var rSum = 0;
      var gSum = 0;
      var bSum = 0;
      for (var oy = -1; oy <= 1; oy++) {
        var rowY = py + oy;
        if (rowY < 0) rowY = 0;
        else if (rowY > sample - 1) rowY = sample - 1;
        for (var ox = -1; ox <= 1; ox++) {
          var rowX = px + ox;
          if (rowX < 0) rowX = 0;
          else if (rowX > sample - 1) rowX = sample - 1;
          var offset = (rowY * sample + rowX) * 4;
          rSum += pixels[offset];
          gSum += pixels[offset + 1];
          bSum += pixels[offset + 2];
        }
      }

      var r = rSum / 9;
      var g = gSum / 9;
      var b = bSum / 9;
      var lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      var lift = 0.95 + lum * 0.07;
      var at = index * 3;

      colors[at] = Math.min(255, (r * lift) | 0);
      colors[at + 1] = Math.min(255, (g * lift) | 0);
      colors[at + 2] = Math.min(255, (b * lift) | 0);

      base[index * 2] = u * 2 - 1;
      base[index * 2 + 1] = 1 - v * 2;

      meta[index * 2] = (Math.min(1, lum * 0.5 + rand() * 0.5) * 255) | 0;
      meta[index * 2 + 1] = (rand() * 255) | 0;

      index++;
    }

    for (row = 0; row < grid && index < target; row++) {
      for (col = 0; col < grid && index < target; col++) {
        var cu = (col + 0.5) / grid - 0.5;
        var cv = (row + 0.5) / grid - 0.5;
        if (cu * cu + cv * cv > edgeSq) continue;

        /* Jittered grid: even coverage like a dot matrix, organic spacing like
           a sampled image, with no clumps or empty patches. */
        var u = (col + 0.5) / grid + (rand() - 0.5) * cell * 0.92;
        var v = (row + 0.5) / grid + (rand() - 0.5) * cell * 0.92;
        addAt(u, v);
      }
    }

    /* The circle clips a few grid cells, so top the field back up to the
       requested count with evenly random points inside the same circle. */
    var attempts = 0;
    while (index < target && attempts < target * 4) {
      var radius = Math.sqrt(rand()) * edge;
      var angle = rand() * Math.PI * 2;
      addAt(0.5 + 0.5 * radius * Math.cos(angle), 0.5 + 0.5 * radius * Math.sin(angle));
      attempts++;
    }

    if (index < 2) return false;
    count = index;

    buildColors = colors;
    buildMeta = meta;
    return true;
  }

  /* Filled by build(); kept out of the hot path once uploaded. */
  var buildColors = null;
  var buildMeta = null;

  /* ---------------------------------------------------------------- webgl -- */

  function makeShader(type, source) {
    var shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  function setupResources() {
    var vs = makeShader(gl.VERTEX_SHADER, VERT_SRC);
    var fs = makeShader(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return false;
    }

    program = gl.createProgram();
    if (!program) return false;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      program = null;
      return false;
    }

    gl.useProgram(program);

    var aBase = gl.getAttribLocation(program, 'a_base');
    var aDisp = gl.getAttribLocation(program, 'a_disp');
    var aColor = gl.getAttribLocation(program, 'a_color');
    var aMeta = gl.getAttribLocation(program, 'a_meta');

    uniforms.dpr = gl.getUniformLocation(program, 'u_dpr');
    uniforms.size = gl.getUniformLocation(program, 'u_size');
    uniforms.opacity = gl.getUniformLocation(program, 'u_opacity');

    buffers.base = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.base);
    gl.bufferData(gl.ARRAY_BUFFER, base, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(aBase);
    gl.vertexAttribPointer(aBase, 2, gl.FLOAT, false, 0, 0);

    buffers.disp = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.disp);
    gl.bufferData(gl.ARRAY_BUFFER, disp, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(aDisp);
    gl.vertexAttribPointer(aDisp, 2, gl.FLOAT, false, 0, 0);

    buffers.color = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.color);
    gl.bufferData(gl.ARRAY_BUFFER, buildColors, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(aColor);
    gl.vertexAttribPointer(aColor, 3, gl.UNSIGNED_BYTE, true, 0, 0);

    buffers.meta = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.meta);
    gl.bufferData(gl.ARRAY_BUFFER, buildMeta, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(aMeta);
    gl.vertexAttribPointer(aMeta, 2, gl.UNSIGNED_BYTE, true, 0, 0);

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    return true;
  }

  function getContext() {
    try {
      return canvas.getContext('webgl', {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: true,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance'
      }) || canvas.getContext('experimental-webgl');
    } catch (error) {
      return null;
    }
  }

  /* ----------------------------------------------------------------- sizing */

  function resize() {
    if (!gl || !program) return;
    var rect = portrait.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    dpr = Math.min(window.devicePixelRatio || 1, 2);
    var width = Math.max(1, Math.round(rect.width * dpr));
    var height = Math.max(1, Math.round(rect.height * dpr));

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    var spacing = Math.sqrt((Math.PI * rect.width * rect.height * 0.25) / count);
    pointSize = Math.max(1.35, Math.min(2.25, spacing * 1.9));

    gl.viewport(0, 0, width, height);
    gl.uniform1f(uniforms.dpr, dpr);
    gl.uniform1f(uniforms.size, pointSize);
    gl.uniform1f(uniforms.opacity, 1);

    draw();
  }

  /* ----------------------------------------------------------------- render */

  function draw() {
    if (!gl || !program) return;
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, count);
  }

  function uploadDisplacement() {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.disp);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, disp);
  }

  /* ------------------------------------------------------------ interaction */

  function applyPointerForce() {
    pointer.moved = false;

    var x = pointer.x;
    var y = pointer.y;
    var fromX = pointer.frameX;
    var fromY = pointer.frameY;
    pointer.frameX = x;
    pointer.frameY = y;

    if (!pointer.over) return;

    var segX = x - fromX;
    var segY = y - fromY;
    var segLength = Math.sqrt(segX * segX + segY * segY);
    if (segLength < 0.001) return;

    var segSq = segLength * segLength;
    var speed = Math.min(segLength / 0.11, 1);
    var radius = 0.32 + speed * 0.1;
    var radiusSq = radius * radius;
    var power = 0.0026 + 0.034 * Math.pow(speed, 1.15);
    var windX = (segX / segLength) * speed * 0.0022;
    var windY = (segY / segLength) * speed * 0.0022;
    var i;

    for (i = 0; i < count; i++) {
      var ix = i * 2;
      var bx = base[ix];
      var by = base[ix + 1];

      /* Distance from the particle to the segment the cursor swept. Fast
         passes therefore push a band of dots instead of tunnelling through. */
      var t = ((bx - fromX) * segX + (by - fromY) * segY) / segSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;

      var dx = bx - (fromX + segX * t);
      var dy = by - (fromY + segY * t);
      var distSq = dx * dx + dy * dy;
      if (distSq >= radiusSq) continue;

      var dist = Math.sqrt(distSq) + 0.00001;
      var fall = 1 - dist / radius;
      var force = power * fall * fall;

      vel[ix] += (dx / dist) * force + windX * fall;
      vel[ix + 1] += (dy / dist) * force + windY * fall;

      if (!alive[i]) {
        alive[i] = 1;
        active[activeCount++] = i;
      }
    }
  }

  function integrate(dt) {
    var stiffness = 0.045;
    var damping = 0.2;
    var i = 0;

    while (i < activeCount) {
      var index = active[i];
      var ix = index * 2;
      var x = disp[ix];
      var y = disp[ix + 1];
      var vx = vel[ix];
      var vy = vel[ix + 1];

      vx += (-stiffness * x - damping * vx) * dt;
      vy += (-stiffness * y - damping * vy) * dt;
      x += vx * dt;
      y += vy * dt;

      if (x > 0.32) x = 0.32;
      else if (x < -0.32) x = -0.32;
      if (y > 0.32) y = 0.32;
      else if (y < -0.32) y = -0.32;

      disp[ix] = x;
      disp[ix + 1] = y;
      vel[ix] = vx;
      vel[ix + 1] = vy;

      if (x * x + y * y < 0.0000004 && vx * vx + vy * vy < 0.000003) {
        disp[ix] = 0;
        disp[ix + 1] = 0;
        vel[ix] = 0;
        vel[ix + 1] = 0;
        alive[index] = 0;
        active[i] = active[--activeCount];
      } else {
        i++;
      }
    }
  }

  function frame(now) {
    rafId = 0;
    if (!running) return;

    var elapsed = lastFrame ? now - lastFrame : 16.7;
    if (elapsed > 50) elapsed = 50;
    lastFrame = now;

    var dt = elapsed / 16.7;
    if (dt < 0.35) dt = 0.35;
    else if (dt > 2) dt = 2;

    if (pointer.moved) applyPointerForce();
    if (activeCount) {
      integrate(dt);
      uploadDisplacement();
    }

    draw();

    if (activeCount) {
      rafId = window.requestAnimationFrame(frame);
    } else {
      running = false;
      lastFrame = 0;
    }
  }

  function kick() {
    if (running || disposed || !started || document.hidden) return;
    running = true;
    lastFrame = 0;
    rafId = window.requestAnimationFrame(frame);
  }

  /* ----------------------------------------------------------------- events */

  function readPoint(event) {
    var rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    var x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    var y = 1 - ((event.clientY - rect.top) / rect.height) * 2;
    return { x: x, y: y };
  }

  function onPointerMove(event) {
    if (disposed) return;
    if (event.pointerType === 'touch' && !pointer.down) return;

    var point = readPoint(event);
    if (!point) return;

    if (point.x * point.x + point.y * point.y > 1.08) {
      pointer.over = false;
      pointer.moved = false;
      return;
    }

    if (!pointer.over) {
      pointer.frameX = point.x;
      pointer.frameY = point.y;
      pointer.over = true;
    }

    pointer.x = point.x;
    pointer.y = point.y;
    pointer.moved = true;
    kick();
  }

  function onPointerDown(event) {
    if (event.pointerType !== 'touch') return;
    var point = readPoint(event);
    if (!point) return;
    pointer.down = true;
    pointer.over = true;
    pointer.x = point.x;
    pointer.y = point.y;
    pointer.frameX = point.x;
    pointer.frameY = point.y;
  }

  function onPointerUp() {
    pointer.down = false;
    pointer.moved = false;
  }

  function onPointerLeave() {
    pointer.over = false;
    pointer.moved = false;
    pointer.down = false;
  }

  function onVisibility() {
    if (document.hidden) {
      running = false;
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = 0;
      lastFrame = 0;
    } else if (activeCount) {
      kick();
    }
  }

  function onResize() {
    resize();
  }

  function onContextLost(event) {
    event.preventDefault();
    running = false;
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
    portrait.classList.remove('is-particle-live');
    gl = null;
    program = null;
  }

  function onContextRestored() {
    if (disposed) return;
    gl = getContext();
    if (!gl || !setupResources()) return;

    disp.fill(0);
    vel.fill(0);
    alive.fill(0);
    activeCount = 0;

    resize();
    draw();

    if (document.documentElement.classList.contains('intro-play')) {
      revealWhenIntroDone();
    } else {
      portrait.classList.add('is-particle-live');
    }
  }

  function onMotionChange() {
    if (motionQuery.matches) destroy();
  }

  function bind() {
    canvas.addEventListener('pointerenter', onPointerMove);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('webglcontextlost', onContextLost, false);
    canvas.addEventListener('webglcontextrestored', onContextRestored, false);
    document.addEventListener('visibilitychange', onVisibility);

    if ('ResizeObserver' in window) {
      resizeObserver = new ResizeObserver(onResize);
      resizeObserver.observe(portrait);
    }
    window.addEventListener('resize', onResize, { passive: true });

    if (motionQuery) {
      if (motionQuery.addEventListener) motionQuery.addEventListener('change', onMotionChange);
      else if (motionQuery.addListener) motionQuery.addListener(onMotionChange);
    }
  }

  function destroy() {
    if (disposed) return;
    disposed = true;
    running = false;
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;

    portrait.classList.remove('is-particle-live');
    canvas.style.display = 'none';

    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }

    if (introObserver) {
      introObserver.disconnect();
      introObserver = null;
    }
    if (introTimer) {
      window.clearTimeout(introTimer);
      introTimer = 0;
    }

    canvas.removeEventListener('pointerenter', onPointerMove);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    canvas.removeEventListener('webglcontextlost', onContextLost, false);
    canvas.removeEventListener('webglcontextrestored', onContextRestored, false);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('resize', onResize);

    if (motionQuery) {
      if (motionQuery.removeEventListener) motionQuery.removeEventListener('change', onMotionChange);
      else if (motionQuery.removeListener) motionQuery.removeListener(onMotionChange);
    }

    if (gl) {
      var lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
    }
    gl = null;
    program = null;
  }

  /* --------------------------------------------------------------- bootstrap */

  var initQueued = false;

  function goLive() {
    if (disposed || !started) return;
    portrait.classList.add('is-particle-live');
  }

  /* The opening sequence owns the portrait until it cleans up. Sampling and
     the first draw happen behind the overlay, but the cross-fade to dots only
     starts once `intro-play` is gone, so the intro reveals the same photo it
     always did. Skip, reduced motion and later visits all pass through here. */
  function revealWhenIntroDone() {
    var root = document.documentElement;

    if (!root.classList.contains('intro-play')) {
      window.requestAnimationFrame(goLive);
      return;
    }

    var finish = function () {
      if (disposed || root.classList.contains('intro-play')) return;
      if (introObserver) {
        introObserver.disconnect();
        introObserver = null;
      }
      if (introTimer) {
        window.clearTimeout(introTimer);
        introTimer = 0;
      }
      window.requestAnimationFrame(goLive);
    };

    if ('MutationObserver' in window) {
      introObserver = new MutationObserver(finish);
      introObserver.observe(root, { attributes: true, attributeFilter: ['class'] });
    }
    introTimer = window.setTimeout(finish, 6000);
  }

  function init() {
    if (started || disposed) return;
    if (!img.complete || !img.naturalWidth) return;

    gl = getContext();
    if (!gl) return;

    if (!build()) return;
    if (!setupResources()) return;

    started = true;
    bind();
    resize();
    draw();
    revealWhenIntroDone();

    window.__heroParticles = {
      get count() { return count; },
      get active() { return activeCount; },
      get pointSize() { return pointSize; },
      get live() { return portrait.classList.contains('is-particle-live'); },
      maxDisplacement: function () {
        var max = 0;
        for (var i = 0; i < count; i++) {
          var x = disp[i * 2];
          var y = disp[i * 2 + 1];
          var d = x * x + y * y;
          if (d > max) max = d;
        }
        return Math.sqrt(max);
      }
    };
  }

  function queueInit() {
    if (initQueued || disposed) return;
    initQueued = true;

    /* Sampling and shader compilation run once; keep them off the critical
       path so first paint (and the intro, when present) is never delayed. */
    var run = function () {
      initQueued = false;
      if (disposed || started) return;
      init();
    };

    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(run, { timeout: 1800 });
    } else {
      window.setTimeout(run, 220);
    }
  }

  if (img.complete && img.naturalWidth) {
    queueInit();
  } else {
    img.addEventListener('load', queueInit, { once: true });
    img.addEventListener('error', function () { disposed = true; }, { once: true });
  }
})();
