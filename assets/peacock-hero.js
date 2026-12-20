/* ==========================================================================
   CINEMATIC PORTRAIT HERO — Home page only
   Sequence: particles gather from the hero field toward the portrait, the
   portrait emerges through a soft feathered reveal, then quiet particles
   keep drifting in the background. Isolated from site.js; nothing outside
   .pk-hero is controlled here except the root classes that time the fixed
   navigation reveal.
   ========================================================================== */

(function () {
  'use strict';

  var REVEAL_AT = 2.6;      /* seconds — interface arrives as portrait settles */
  var FAN_OPEN = 3.4;       /* seconds — word leaves, hero settles */
  var FALLBACK_REVEAL = 8;  /* seconds — the interface must never stay hidden */
  var GATHER_MS = 3200;     /* particle gather and portrait reveal duration */
  var HELLO_KEY = 'helloIntroShown';

  var hero = document.querySelector('.pk-hero');
  if (!hero) return;

  /* One controller per page, even if the script is loaded twice. */
  if (hero.getAttribute('data-pk-ready')) return;
  hero.setAttribute('data-pk-ready', '1');

  var root = document.documentElement;
  var portrait = hero.querySelector('.pk-hero__portrait');
  var media = hero.querySelector('.pk-hero__media');
  var canvas = hero.querySelector('.pk-hero__particles');
  var word = hero.querySelector('.pk-hero__word');
  var replayBtn = hero.querySelector('[data-pk-replay]');
  var playBtn = hero.querySelector('[data-pk-play]');
  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;

  var timers = [];
  var sequenceId = 0;
  var helloAllowed = !readHelloFlag();
  var started = false;
  var fanned = false;
  var quietMode = false;

  var rafId = 0;
  var phase = 'idle';           /* idle | gather | ambient */
  var gatherStart = 0;
  var lastTime = 0;
  var inView = true;
  var particles = [];
  var ambient = [];
  var width = 0;
  var height = 0;
  var dpr = 1;
  var focal = { x: 0, y: 0, rx: 100, ry: 100 };
  var resizeTimer = 0;

  /* ------------------------------------------------------------ helpers -- */

  function readHelloFlag() {
    try {
      return !!window.sessionStorage.getItem(HELLO_KEY);
    } catch (error) {
      return false;
    }
  }

  function saveHelloFlag() {
    helloAllowed = false;
    try {
      window.sessionStorage.setItem(HELLO_KEY, '1');
    } catch (error) {}
  }

  function later(fn, ms) {
    timers.push(window.setTimeout(fn, ms));
  }

  function clearTimers() {
    for (var i = 0; i < timers.length; i += 1) window.clearTimeout(timers[i]);
    timers = [];
  }

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  function smoothstep(edge0, edge1, x) {
    var t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function reveal() {
    hero.classList.add('is-revealed');
    root.classList.add('pk-revealed');
  }

  function hidePlayButton() {
    if (playBtn) playBtn.hidden = true;
  }

  function setPortrait(value) {
    hero.style.setProperty('--pk-rv', value.toFixed(3));
  }

  /* ------------------------------------------------------------ canvas --- */

  function measure() {
    if (!media || !ctx) return;

    var rect = media.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);

    var cap = width <= 900 ? 1.25 : 1.5;
    dpr = Math.min(window.devicePixelRatio || 1, cap);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    /* Focal zone follows the portrait element. It covers the whole hero, so
       particles gather toward the full frame as the photograph reveals. */
    if (portrait) {
      var p = portrait.getBoundingClientRect();
      focal.x = p.left - rect.left + p.width * 0.5;
      focal.y = p.top - rect.top + p.height * 0.5;
      focal.rx = p.width * 0.46;
      focal.ry = p.height * 0.62;
    } else {
      focal.x = width * 0.65;
      focal.y = height * 0.45;
      focal.rx = width * 0.2;
      focal.ry = height * 0.3;
    }
  }

  function particleCount() {
    if (width <= 900) return 24;
    return clamp(Math.round((width * height) / 17000), 42, 92);
  }

  var TONES = [
    [18, 40, 31],    /* deep green ink */
    [176, 132, 60],  /* muted gold */
    [244, 239, 228]  /* warm cream highlight */
  ];

  function initGather() {
    particles = [];
    var count = particleCount();
    for (var i = 0; i < count; i += 1) {
      var angle = Math.random() * Math.PI * 2;
      var radius = Math.sqrt(Math.random());
      var tone = TONES[Math.random() < 0.45 ? 0 : Math.random() < 0.72 ? 1 : 2];
      particles.push({
        sx: rand(width * 0.04, width * 0.96),
        sy: rand(height * 0.04, height * 0.88),
        tx: focal.x + Math.cos(angle) * radius * focal.rx,
        ty: focal.y + Math.sin(angle) * radius * focal.ry,
        delay: rand(0, 0.32),
        size: rand(0.7, 2.1),
        alpha: rand(0.22, 0.62),
        drift: rand(0, Math.PI * 2),
        speed: rand(0.75, 1.3),
        tone: tone
      });
    }
  }

  function ambientZone() {
    return {
      x0: clamp(focal.x - focal.rx * 1.9, 0, width),
      x1: clamp(focal.x + focal.rx * 1.9, 0, width),
      y0: clamp(focal.y - focal.ry * 1.7, 0, height),
      y1: clamp(focal.y + focal.ry * 1.7, 0, height)
    };
  }

  function initAmbient() {
    ambient = [];
    var count = width <= 900 ? 12 : Math.round(particleCount() * 0.55);
    var zone = ambientZone();
    for (var i = 0; i < count; i += 1) {
      var tone = TONES[Math.random() < 0.5 ? 0 : Math.random() < 0.8 ? 1 : 2];
      ambient.push({
        x: rand(zone.x0, zone.x1),
        y: rand(zone.y0, zone.y1),
        x0: zone.x0,
        x1: zone.x1,
        y0: zone.y0,
        y1: zone.y1,
        vx: rand(-4, 4),
        vy: rand(-7, -2),
        size: rand(0.55, 1.5),
        alpha: rand(0.07, 0.22),
        phase: rand(0, Math.PI * 2),
        twinkle: rand(0.0004, 0.0011),
        tone: tone
      });
    }
  }

  function clearCanvas() {
    if (!ctx || !canvas) return;
    ctx.clearRect(0, 0, width, height);
  }

  function drawGather(now) {
    var progress = clamp((now - gatherStart) / GATHER_MS, 0, 1);

    /* Portrait emerges as particles arrive, then stays visible. */
    setPortrait(smoothstep(0.16, 0.78, progress));

    clearCanvas();
    for (var i = 0; i < particles.length; i += 1) {
      var p = particles[i];
      var local = clamp((progress - p.delay) / (1 - p.delay), 0, 1);
      var eased = easeInOutCubic(local) * p.speed;
      eased = clamp(eased, 0, 1);

      var x = p.sx + (p.tx - p.sx) * eased;
      var y = p.sy + (p.ty - p.sy) * eased;
      var sway = (1 - eased) * 9;
      x += Math.cos(p.drift + now * 0.0007) * sway;
      y += Math.sin(p.drift + now * 0.0006) * sway;

      /* Fade in on start, dissolve as each particle reaches the portrait. */
      var fadeIn = clamp(local / 0.18, 0, 1);
      var fadeOut = local > 0.78 ? 1 - (local - 0.78) / 0.22 : 1;
      var alpha = p.alpha * fadeIn * fadeOut;
      if (alpha <= 0.004) continue;

      ctx.beginPath();
      ctx.fillStyle = 'rgba(' + p.tone[0] + ',' + p.tone[1] + ',' + p.tone[2] + ',' + alpha.toFixed(3) + ')';
      ctx.arc(x, y, p.size * (0.9 + 0.25 * (1 - eased)), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawAmbient(now, dt) {
    clearCanvas();
    for (var i = 0; i < ambient.length; i += 1) {
      var p = ambient[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.y < p.y0) {
        p.y = p.y1;
        p.x = rand(p.x0, p.x1);
      } else if (p.y > p.y1) {
        p.y = p.y0;
      }
      if (p.x < p.x0) p.x = p.x1;
      else if (p.x > p.x1) p.x = p.x0;

      var twinkle = 0.65 + 0.35 * Math.sin(p.phase + now * p.twinkle);
      var alpha = p.alpha * twinkle;
      ctx.beginPath();
      ctx.fillStyle = 'rgba(' + p.tone[0] + ',' + p.tone[1] + ',' + p.tone[2] + ',' + alpha.toFixed(3) + ')';
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function tick(now) {
    rafId = 0;
    if (quietMode || motion.matches) return;
    if (!inView || document.hidden) {
      lastTime = 0;
      return; /* paused; visibilitychange or observer resumes the loop */
    }

    var dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0;
    lastTime = now;

    if (phase === 'gather') {
      drawGather(now);
      if (now - gatherStart >= GATHER_MS) {
        phase = 'ambient';
        setPortrait(1);
        initAmbient();
        clearCanvas();
      }
    } else if (phase === 'ambient') {
      drawAmbient(now, dt);
    }

    if (phase !== 'idle') rafId = window.requestAnimationFrame(tick);
  }

  function startLoop() {
    if (rafId || quietMode || motion.matches || !ctx) return;
    if (phase === 'idle') return;
    lastTime = 0;
    rafId = window.requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function startPortraitReveal() {
    if (!portrait) return;

    if (motion.matches || !ctx) {
      setPortrait(1);
      clearCanvas();
      return;
    }

    measure();
    phase = 'gather';
    gatherStart = performance.now();
    setPortrait(0);
    initGather();
    stopLoop();
    startLoop();
  }

  /* --------------------------------------------------------- sequence --- */

  function fan() {
    if (fanned) return;
    fanned = true;
    hero.classList.add('is-fanned');
  }

  function startSequence() {
    if (started) return;
    started = true;

    var token = sequenceId;
    var animated = !motion.matches;

    if (animated && helloAllowed) {
      hero.classList.add('is-word');
      saveHelloFlag();
    }

    startPortraitReveal();

    later(function () {
      if (token !== sequenceId) return;
      reveal();
    }, REVEAL_AT * 1000);

    later(function () {
      if (token !== sequenceId) return;
      reveal();
      fan();
    }, FAN_OPEN * 1000);

    /* Safety net: an interface that never arrives is worse than a late one. */
    later(function () {
      if (token !== sequenceId) return;
      reveal();
      fan();
    }, FALLBACK_REVEAL * 1000);
  }

  function resetHero() {
    clearTimers();
    sequenceId += 1;
    started = false;
    fanned = false;

    hero.classList.add('is-resetting');
    hero.classList.remove('is-revealed', 'is-fanned', 'is-word');
    helloAllowed = false; /* a replay is never a first visit */
    root.classList.add('pk-revealed');
    hidePlayButton();

    if (word) void word.offsetWidth;

    hero.classList.remove('is-resetting');
  }

  function restartSequence() {
    if (motion.matches) {
      quiet();
      return;
    }

    resetHero();
    stopLoop();
    phase = 'idle';
    setPortrait(0);
    clearCanvas();

    later(startSequence, 60);
  }

  /* -------------------------------------------------------- quiet path -- */

  function quiet() {
    clearTimers();
    sequenceId += 1;
    started = true;
    fanned = true;
    quietMode = true;

    root.classList.remove('pk-armed');
    root.classList.add('pk-revealed');
    hero.classList.add('is-revealed', 'is-fanned', 'is-quiet');
    hero.classList.remove('is-word');
    hidePlayButton();

    stopLoop();
    phase = 'idle';
    setPortrait(1);
    clearCanvas();
    if (word) word.setAttribute('aria-hidden', 'true');
  }

  /* ------------------------------------------------------------ start --- */

  bindEvents();

  if (motion.matches) {
    quiet();
  } else {
    root.classList.add('pk-armed');
    startSequence();
  }

  function bindEvents() {
    if (replayBtn) {
      replayBtn.addEventListener('click', function () {
        restartSequence();
      });
    }

    if (playBtn) {
      playBtn.addEventListener('click', function () {
        hidePlayButton();
        startSequence();
      });
    }

    if (motion.addEventListener) {
      motion.addEventListener('change', function () {
        if (motion.matches) {
          quiet();
        } else if (!started) {
          quietMode = false;
          startSequence();
        }
      });
    }

    /* Pause the canvas when the tab is hidden, resume when it returns. */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stopLoop();
      } else if (!quietMode && phase !== 'idle') {
        lastTime = 0;
        startLoop();
      }
    });

    /* Pause when the hero scrolls out of view. */
    if ('IntersectionObserver' in window) {
      new window.IntersectionObserver(function (entries) {
        var entry = entries[0];
        if (!entry) return;
        inView = entry.isIntersecting;
        if (inView) {
          lastTime = 0;
          startLoop();
        } else {
          stopLoop();
        }
      }, { threshold: 0.02 }).observe(hero);
    }

    /* Re-measure the canvas after a debounced resize. */
    window.addEventListener('resize', function () {
      if (quietMode || motion.matches || phase === 'idle') return;
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(function () {
        if (phase === 'idle' || quietMode) return;
        measure();
        if (phase === 'gather') initGather();
        else initAmbient();
      }, 160);
    });

    window.addEventListener('pagehide', function () {
      clearTimers();
      stopLoop();
    });
  }
})();
