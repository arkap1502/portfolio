/* ==========================================================================
   PEACOCK HERO — Home page only
   Sequence: the film starts muted, the giant word rises behind the bird, the
   interface arrives when the bird lands, and the word leaves when the train
   opens. Isolated from site.js; nothing outside .pk-hero is controlled here
   except the root classes that time the fixed navigation reveal.
   ========================================================================== */

(function () {
  'use strict';

  var REVEAL_AT = 6.0;   /* seconds — the bird has landed */
  var FAN_OPEN = 7.0;    /* seconds — the train starts to open */
  var FALLBACK_REVEAL = 12; /* seconds — the interface must never stay hidden */
  var HELLO_KEY = 'helloIntroShown'; /* sessionStorage flag for the word */

  var hero = document.querySelector('.pk-hero');
  if (!hero) return;

  /* One controller per page, even if the script is loaded twice. */
  if (hero.getAttribute('data-pk-ready')) return;
  hero.setAttribute('data-pk-ready', '1');

  var root = document.documentElement;
  var video = hero.querySelector('.pk-hero__video');
  var word = hero.querySelector('.pk-hero__word');
  var thumbs = Array.prototype.slice.call(hero.querySelectorAll('[data-pk-thumb]'));
  var replayBtn = hero.querySelector('[data-pk-replay]');
  var playBtn = hero.querySelector('[data-pk-play]');
  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');

  var timers = [];
  var sequenceId = 0;
  var helloAllowed = !readHelloFlag(); /* only the first visit gets the word */
  var started = false;
  var fanned = false;
  var sampled = false;
  var metaSeeked = false;

  /* ------------------------------------------------------------ helpers -- */

  /* The flag lives in sessionStorage, so it lasts for the tab session and no
     longer: a fresh tab shows HELLO again, a reload or a replay does not. */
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

  function reveal() {
    hero.classList.add('is-revealed');
    root.classList.add('pk-revealed');
  }

  function showPlayButton() {
    if (playBtn) playBtn.hidden = false;
  }

  function hidePlayButton() {
    if (playBtn) playBtn.hidden = true;
  }

  /* ------------------------------------------------------ film sampling -- */

  /* One 4% × 4% patch at x 94%, y 12% is averaged into a 1×1 pixel and becomes
     the hero's own --bg / --ghost. Nothing global is written, and a
     cross-origin canvas error simply keeps the CSS fallback colours. */
  function sampleBackground() {
    if (sampled || !video) return;
    sampled = true;

    try {
      var vw = video.videoWidth;
      var vh = video.videoHeight;
      if (!vw || !vh) return;

      var patchW = Math.max(1, vw * 0.04);
      var patchH = Math.max(1, vh * 0.04);
      var patchX = Math.min(vw - patchW, vw * 0.94);
      var patchY = Math.min(vh - patchH, vh * 0.12);

      var canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;

      var ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(video, patchX, patchY, patchW, patchH, 0, 0, 1, 1);

      var pixel = ctx.getImageData(0, 0, 1, 1).data;
      if (!pixel[3]) return;

      var r = pixel[0];
      var g = pixel[1];
      var b = pixel[2];

      hero.style.setProperty('--bg', 'rgb(' + r + ', ' + g + ', ' + b + ')');
      hero.style.setProperty(
        '--ghost',
        'rgb(' +
          Math.round(r * 0.8) + ', ' +
          Math.round(g * 0.8) + ', ' +
          Math.round(b * 0.8) +
        ')'
      );
    } catch (error) {
      /* Tainted canvas or no 2D context: the fallback colours stay. */
    }
  }

  /* -------------------------------------------------------- thumbnails -- */

  function captureThumbs() {
    if (!video || video.readyState < 2) return;

    var vw = video.videoWidth;
    var vh = video.videoHeight;
    if (!vw || !vh) return;

    var side = Math.min(vw, vh);
    var sx = (vw - side) / 2;
    var sy = (vh - side) / 2;

    thumbs.forEach(function (canvas) {
      var ctx = canvas.getContext('2d');
      if (!ctx) return;
      try {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(video, sx, sy, side, side, 0, 0, canvas.width, canvas.height);
        canvas.setAttribute('data-captured', '1');
      } catch (error) {
        canvas.removeAttribute('data-captured');
      }
    });
  }

  function clearThumbs() {
    thumbs.forEach(function (canvas) {
      canvas.removeAttribute('data-captured');
      var ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    });
  }

  /* --------------------------------------------------------- the fan ---- */

  function fan() {
    if (fanned) return;
    fanned = true;
    hero.classList.add('is-fanned');
    captureThumbs();
  }

  /* --------------------------------------------------------- sequence --- */

  function startSequence() {
    if (started) return;
    started = true;

    var token = sequenceId;
    var animated = !motion.matches;

    /* The word appears once per session, and the flag is saved with it. Every
       later run skips the word but keeps the same reveal timings. */
    if (animated && helloAllowed) {
      hero.classList.add('is-word');
      saveHelloFlag();
    }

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
      if (video && video.ended) fan();
    }, FALLBACK_REVEAL * 1000);
  }

  /* Put the hero back to its first frame: interface hidden, word at its
     opening opacity and tracking, film at zero. The no-transition flush keeps
     the word from easing backwards before it rises again. */
  function resetHero() {
    clearTimers();
    sequenceId += 1;
    started = false;
    fanned = false;

    hero.classList.add('is-resetting');
    hero.classList.remove('is-revealed', 'is-fanned', 'is-word');
    helloAllowed = false; /* a replay is never a first visit */
    /* The navigation is not part of the replay: it stays in place and
       clickable, so a visitor who scrolls back never faces a blank bar. */
    root.classList.add('pk-revealed');
    clearThumbs();
    hidePlayButton();

    if (word) void word.offsetWidth;

    hero.classList.remove('is-resetting');
  }

  /* The film drives the choreography: the sequence starts from the `playing`
     event, or from the Play Intro button if autoplay is refused. */
  function restartSequence() {
    if (motion.matches) {
      quiet();
      return;
    }

    resetHero();

    if (!video) {
      startSequence();
      return;
    }

    try {
      video.pause();
    } catch (error) {}
    try {
      video.currentTime = 0;
    } catch (error) {}

    attemptPlay();

    /* A refused autoplay usually shows the button through the rejected
       promise; this covers the browser that stalls without an error. */
    later(function () {
      if (!started) showPlayButton();
    }, 2000);
  }

  /* ------------------------------------------------------------ re-entry -- */

  /* The observer fires on threshold crossings only: the hero is marked as
     left once it is fully out of view, and the sequence restarts when half of
     it is back on screen. A hero that never left is never reset. */
  function watchReturn() {
    if (!('IntersectionObserver' in window)) return;

    var left = false;

    var watcher = new window.IntersectionObserver(function (entries) {
      var entry = entries[0];
      if (!entry) return;

      if (!entry.isIntersecting) {
        left = true;
        return;
      }

      if (left && entry.intersectionRatio >= 0.5) {
        left = false;
        restartSequence();
      }
    }, { threshold: [0, 0.5, 1] });

    watcher.observe(hero);
  }

  /* ------------------------------------------------------ final frame --- */

  function seekToFinalFrame() {
    if (!video) return;
    if (!metaSeeked && video.readyState < 1) {
      video.addEventListener('loadedmetadata', seekToFinalFrame, { once: true });
      return;
    }
    metaSeeked = true;

    var duration = video.duration;
    try {
      if (isFinite(duration) && duration > 0.2) {
        video.currentTime = duration - 0.06;
      } else {
        video.currentTime = 0;
      }
    } catch (error) {
      /* Seeking is a nicety; the poster still shows. */
    }
    if (!video.paused) video.pause();
  }

  /* -------------------------------------------------------- quiet path -- */

  function quiet() {
    clearTimers();
    sequenceId += 1;
    started = true;
    fanned = true;
    root.classList.remove('pk-armed');
    root.classList.add('pk-revealed');
    hero.classList.add('is-revealed', 'is-fanned', 'is-quiet');
    hero.classList.remove('is-word');
    hidePlayButton();
    seekToFinalFrame();
    window.requestAnimationFrame(captureThumbs);
    if (word) word.setAttribute('aria-hidden', 'true');
  }

  /* -------------------------------------------------------- playback ---- */

  function attemptPlay() {
    if (!video || motion.matches) return;

    /* Muted must be set in script too: some browsers ignore the attribute
       when the element is created before the policy check. */
    video.muted = true;
    video.loop = false;

    var attempt = video.play();
    if (attempt && typeof attempt.catch === 'function') {
      attempt.catch(function () {
        /* Autoplay refused: offer the frosted button, keep the UI alive. */
        showPlayButton();
      });
    }
  }

  function bindVideo() {
    if (!video) {
      reveal();
      return;
    }

    video.muted = true;
    video.loop = false;

    video.addEventListener('loadeddata', function () {
      sampleBackground();
      if (video.readyState >= 2) startSequence();
    });

    video.addEventListener('playing', function () {
      hidePlayButton();
      startSequence();
    });

    video.addEventListener('seeked', function () {
      if (motion.matches) captureThumbs();
    });

    video.addEventListener('ended', function () {
      /* The train is fully open: reveal, retire the word and keep the last
         frame in both thumbnails. */
      reveal();
      fanned = true;
      hero.classList.add('is-fanned');
      captureThumbs();
    });

    video.addEventListener('error', function () {
      reveal();
      fan();
    });

    /* Paused by the browser (low power, tab switch): offer a way back in,
       but never start a second playback on top of a running one. */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden || motion.matches || !video.paused || video.ended) return;
      attemptPlay();
    });
  }

  /* ------------------------------------------------------------ start --- */

  bindVideo();

  if (motion.matches) {
    quiet();
  } else {
    root.classList.add('pk-armed');
    attemptPlay();

    /* The choreography is timed from the film, not from the document: start
       as soon as the first frames are ready, otherwise when playback begins,
       and after 2.5s regardless so a silent film still reveals the page. */
    if (video && video.readyState >= 2) startSequence();
    later(startSequence, 2500);
  }

  if (replayBtn) {
    replayBtn.addEventListener('click', function () {
      restartSequence();
    });
  }

  if (playBtn) {
    playBtn.addEventListener('click', function () {
      hidePlayButton();
      attemptPlay();
      startSequence();
    });
  }

  if (motion.addEventListener) {
    motion.addEventListener('change', function () {
      if (motion.matches) {
        quiet();
      } else if (!started) {
        startSequence();
      }
    });
  }

  watchReturn();

  /* ---------------------------------------------------------- cleanup --- */

  window.addEventListener('pagehide', function () {
    clearTimers();
    if (video) {
      try {
        video.pause();
      } catch (error) {}
    }
  });
})();
