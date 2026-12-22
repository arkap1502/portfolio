/* ==========================================================================
   HERO EDITORIAL — Home page only
   Controls the opening sequence overlay and the Replay Intro button. It only
   touches the foreground: the Hero background (portrait, particles, wash) is
   never reset or restarted. The CSS in hero-editorial.css runs the visuals;
   this controller times the curtain, unlocks scrolling, and replays.
   ========================================================================== */

(function () {
  'use strict';

  var hero = document.querySelector('.pk-hero');
  var overlay = document.getElementById('heroIntro');
  if (!hero || !overlay) return;

  /* One controller per page, even if the script is loaded twice. */
  if (hero.getAttribute('data-hero-editorial')) return;
  hero.setAttribute('data-hero-editorial', '1');

  var root = document.documentElement;
  var skipBtn = document.getElementById('introSkip');
  var replayBtns = hero.querySelectorAll('[data-pk-replay]');
  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* Timeline (ms): hold for monogram + name, then part the curtain while the
     Hero foreground enters underneath, unlock scrolling, and clear the layer. */
  var HOLD = 2800;
  var UNLOCK_AT = 720;
  var DONE_AT = 1180;
  var SKIP_UNLOCK_AT = 220;
  var SKIP_DONE_AT = 520;

  var timers = [];
  var runId = 0;
  var active = false;
  var revealed = false;

  function later(fn, ms) {
    timers.push(window.setTimeout(fn, ms));
  }

  function clearTimers() {
    for (var i = 0; i < timers.length; i += 1) window.clearTimeout(timers[i]);
    timers = [];
  }

  function reduced() {
    return motion.matches;
  }

  /* Reserve the scrollbar width while the page is locked, so the layout never
     shifts sideways when scrolling comes back. */
  function setScrollbar() {
    try {
      var probe = document.createElement('div');
      probe.style.cssText =
        'position:absolute;top:-9999px;left:-9999px;width:100px;height:100px;overflow:scroll;';
      document.body.appendChild(probe);
      var width = probe.offsetWidth - probe.clientWidth;
      document.body.removeChild(probe);
      root.style.setProperty('--intro-scrollbar', Math.max(width, 0) + 'px');
    } catch (error) {}
  }

  function showHero() {
    hero.classList.add('hero-enter');
  }

  function hideHero() {
    hero.classList.remove('hero-enter');
  }

  function clearLayer() {
    overlay.classList.remove('is-leaving', 'is-skip');
    root.classList.remove('intro-play', 'intro-reveal', 'intro-unlocked');
    root.style.removeProperty('--intro-scrollbar');
    active = false;
    revealed = false;
  }

  function beginExit(token, fast) {
    if (token !== runId || !active || revealed) return;
    revealed = true;

    overlay.classList.add('is-leaving');
    if (fast) overlay.classList.add('is-skip');
    root.classList.add('intro-reveal');
    showHero();

    later(function () {
      if (token === runId) root.classList.add('intro-unlocked');
    }, fast ? SKIP_UNLOCK_AT : UNLOCK_AT);

    later(function () {
      if (token === runId) clearLayer();
    }, fast ? SKIP_DONE_AT : DONE_AT);
  }

  function play() {
    runId += 1;
    var token = runId;
    clearTimers();
    active = true;
    revealed = false;

    hideHero();
    setScrollbar();
    root.classList.remove('intro-reveal', 'intro-unlocked');
    overlay.classList.remove('is-leaving', 'is-skip');
    root.classList.add('intro-play');

    /* Flush styles so the overlay animations and the hidden foreground are
       both the starting point of the sequence. */
    void overlay.offsetWidth;
    void hero.offsetHeight;

    later(function () { beginExit(token, false); }, HOLD);
  }

  function interrupt() {
    if (!active || revealed) return;
    beginExit(runId, true);
  }

  /* ------------------------------------------------------------ events -- */

  if (skipBtn) {
    skipBtn.addEventListener('click', function (event) {
      event.preventDefault();
      interrupt();
    });
  }

  document.addEventListener('keydown', function (event) {
    if (!active || revealed) return;
    if (event.key === 'Escape') {
      interrupt();
      return;
    }
    interrupt();
  }, true);

  document.addEventListener('click', function (event) {
    if (!active || revealed) return;
    if (event.target && event.target.closest && event.target.closest('#introSkip')) return;
    interrupt();
  }, true);

  Array.prototype.forEach.call(replayBtns, function (button) {
    button.addEventListener('click', function (event) {
      event.preventDefault();
      if (reduced()) return;
      if (active) return;
      play();
    });
  });

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && active && !revealed) interrupt();
  });

  function motionChanged() {
    if (!reduced()) return;
    clearTimers();
    runId += 1;
    active = false;
    revealed = false;
    showHero();
    clearLayer();
  }

  if (motion.addEventListener) {
    motion.addEventListener('change', motionChanged);
  } else if (motion.addListener) {
    motion.addListener(motionChanged);
  }

  window.addEventListener('pagehide', function () {
    clearTimers();
  });

  /* ------------------------------------------------------------- start -- */

  if (reduced()) {
    clearLayer();
    showHero();
  } else if (root.classList.contains('intro-play')) {
    play();
  } else {
    /* Return visit in this session: no opening overlay, only the Hero
       foreground entrance. Two frames let the hidden state paint first. */
    hideHero();
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(showHero);
    });
  }
})();
