/* ==========================================================================
   ARKA PATRA — small interaction layer
   Mobile menu · skills readout · contact form. No theme logic, no libraries.
   ========================================================================== */

(function () {
  'use strict';

  /* ------------------------------------------------------- scroll motion */

  /* Reveals, stagger and pointer depth. This runs first so a later failure in
     the interaction layer can never leave content hidden; the head script
     keeps a second failsafe for the case where this file never arrives. */

  (function () {
    var root = document.documentElement;
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

    try {
      if (root.classList.contains('motion-fallback') || reduced.matches) {
        root.classList.remove('motion-ready');
        window.__apMotion = true;
        return;
      }

      if (!('IntersectionObserver' in window)) {
        root.classList.add('motion-fallback');
        window.__apMotion = true;
        return;
      }

      var revealNodes = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
      var compact = window.matchMedia('(max-width: 767px)');

      /* `data-stagger` turns a group into measured delays on its direct reveal
         children. A `data-delay` on the child still wins. On small screens the
         step and the ceiling are shortened so a group never trails the scroll. */
      Array.prototype.forEach.call(document.querySelectorAll('[data-stagger]'), function (group) {
        var step = parseFloat(group.getAttribute('data-stagger')) || 80;
        var index = 0;

        Array.prototype.forEach.call(group.children, function (child) {
          if (!child.hasAttribute('data-reveal')) return;
          var scaled = compact.matches ? step * 0.6 : step;
          var ceiling = compact.matches ? 380 : 700;
          child.style.setProperty('--reveal-delay', Math.round(Math.min(index * scaled, ceiling)) + 'ms');
          index += 1;
        });
      });

      revealNodes.forEach(function (node) {
        var delay = node.getAttribute('data-delay');
        if (delay) node.style.setProperty('--reveal-delay', delay + 'ms');
      });

      /* Section headings marked `mask` split into single words, so the existing
         clip reveal reads as a staggered line. Only text nodes are wrapped, so
         the wording, inline tags, weight and wrapping stay as written. The
         Hero has its own opening sequence and is never touched. */
      var wordNodes = Array.prototype.slice.call(document.querySelectorAll('[data-reveal="mask"]'))
        .filter(function (node) { return !node.closest('.pk-hero'); });

      wordNodes.forEach(function (node) {
        var walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null);
        var texts = [];
        while (walker.nextNode()) texts.push(walker.currentNode);

        var count = 0;

        texts.forEach(function (textNode) {
          var value = textNode.nodeValue;
          if (!value || !/\S/.test(value)) return;

          var parts = value.split(/(\s+)/);
          var fragment = document.createDocumentFragment();

          parts.forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) {
              fragment.appendChild(document.createTextNode(part));
              return;
            }
            var word = document.createElement('span');
            word.className = count % 2 ? 'ap-word ap-word--even' : 'ap-word';
            word.style.setProperty('--w', String(count));
            word.textContent = part;
            fragment.appendChild(word);
            count += 1;
          });

          textNode.parentNode.replaceChild(fragment, textNode);
        });

        if (count) node.classList.add('has-words');
      });

      var observer;

      function reveal(node) {
        if (node.classList.contains('is-revealed')) return;
        observer.unobserve(node);
        node.style.willChange = 'opacity, transform';
        node.addEventListener('animationend', function (event) {
          if (event.target !== node) return;
          node.style.willChange = '';
          /* The reveal fills forwards, and an animation's transform outranks
             the element's own declarations — so a card would stay pinned to
             the keyframe and its tilt could never run. Once the entrance has
             played, hand the transform back to the element. */
          node.classList.add('is-settled');
        }, { once: true });
        node.classList.add('is-revealed');
      }

      observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) reveal(entry.target);
        });
      }, { rootMargin: '0px 0px 2% 0px', threshold: 0.01 });

      /* Keyboard focus can land inside a card before it has scrolled into the
         reveal zone; bring it in rather than leaving a focused blank. */
      document.addEventListener('focusin', function (event) {
        var target = event.target && event.target.closest ? event.target.closest('[data-reveal]') : null;
        if (target) reveal(target);
      });

      var started = false;

      function start() {
        if (started) return;
        started = true;
        window.requestAnimationFrame(function () {
          revealNodes.forEach(function (node) { observer.observe(node); });
        });
      }

      /* The opening sequence keeps the scroll locked, and nothing below the
         hero may animate until its curtain has lifted. */
      if (!root.classList.contains('intro-play') || root.classList.contains('intro-reveal') || root.classList.contains('intro-unlocked')) {
        start();
      } else {
        var introWatch = new MutationObserver(function () {
          if (root.classList.contains('intro-reveal') || root.classList.contains('intro-unlocked') || !root.classList.contains('intro-play')) {
            introWatch.disconnect();
            start();
          }
        });
        introWatch.observe(root, { attributes: true, attributeFilter: ['class'] });

        /* If the opening controller ever fails to hand back, the sections
           still become visible rather than staying masked. */
        window.setTimeout(function () {
          if (started) return;
          introWatch.disconnect();
          start();
        }, 6000);
      }

      if (reduced.addEventListener) {
        reduced.addEventListener('change', function () {
          if (!reduced.matches) return;
          observer.disconnect();
          root.classList.remove('motion-ready');
          revealNodes.forEach(function (node) {
            node.style.removeProperty('--reveal-delay');
            node.style.willChange = '';
            node.classList.add('is-revealed', 'is-settled');
          });
        });
      }

      /* Subtle depth on the featured project card. Coarse pointers and
         reduced motion never bind it. */
      var tiltNodes = Array.prototype.slice.call(document.querySelectorAll('[data-tilt]'));
      var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

      tiltNodes.forEach(function (node) {
        var frame = 0;
        var nextX = 0;
        var nextY = 0;

        function paintTilt() {
          frame = 0;
          node.style.setProperty('--tilt-y', nextX.toFixed(2) + 'deg');
          node.style.setProperty('--tilt-x', nextY.toFixed(2) + 'deg');
        }

        node.addEventListener('pointermove', function (event) {
          if (!finePointer.matches || reduced.matches || event.buttons) return;
          if (node.hasAttribute('data-reveal') && !node.classList.contains('is-settled')) return;

          var box = node.getBoundingClientRect();
          if (!box.width || !box.height) return;

          var px = (event.clientX - box.left) / box.width - 0.5;
          var py = (event.clientY - box.top) / box.height - 0.5;
          nextX = px * 3.2;
          nextY = -py * 2.6;

          if (!node.classList.contains('is-tilting')) node.classList.add('is-tilting');
          if (!frame) frame = window.requestAnimationFrame(paintTilt);
        });

        node.addEventListener('pointerleave', function () {
          if (frame) {
            window.cancelAnimationFrame(frame);
            frame = 0;
          }
          node.classList.remove('is-tilting');
          node.style.setProperty('--tilt-x', '0deg');
          node.style.setProperty('--tilt-y', '0deg');
        });
      });

      window.__apMotion = true;
    } catch (error) {
      root.classList.add('motion-fallback');
      window.__apMotion = true;
    }
  })();

  /* --------------------------------------------------------- opening intro */

  /* The stylesheet runs the sequence; this controller only unlocks the page,
     handles Skip/Escape, and removes the overlay when the reveal is done. */

  var introOverlay = document.getElementById('intro');
  var introRoot = document.documentElement;

  if (introOverlay && introRoot.classList.contains('intro-play')) {
    var introSkip = document.getElementById('introSkip');
    var introTimers = [];
    var introRevealed = false;
    var introCleaned = false;
    var introReduced = window.matchMedia('(prefers-reduced-motion: reduce)');

    function introLater(callback, delay) {
      introTimers.push(window.setTimeout(callback, delay));
    }

    function introClearTimers() {
      introTimers.forEach(function (timer) { window.clearTimeout(timer); });
      introTimers = [];
    }

    function introMeasureScrollbar() {
      var probe = document.createElement('div');
      probe.style.cssText =
        'position:absolute;top:-9999px;left:-9999px;width:100px;height:100px;overflow:scroll;';
      document.body.appendChild(probe);
      var width = probe.offsetWidth - probe.clientWidth;
      document.body.removeChild(probe);
      introRoot.style.setProperty('--intro-scrollbar', Math.max(width, 0) + 'px');
    }

    function introRemoveOverlay() {
      if (introOverlay.parentNode) introOverlay.parentNode.removeChild(introOverlay);
      introRoot.classList.add('intro-unlocked');
    }

    function introCleanup() {
      if (introCleaned) return;
      introCleaned = true;
      introClearTimers();
      introRemoveOverlay();
      introRoot.classList.remove('intro-play', 'intro-reveal', 'intro-skip', 'intro-unlocked');
      introRoot.style.removeProperty('--intro-scrollbar');
    }

    function introReveal(instant) {
      if (introRevealed) return;
      introRevealed = true;

      introClearTimers();
      introRoot.classList.add('intro-reveal');
      introOverlay.classList.add('is-leaving');

      if (instant) {
        introRoot.classList.add('intro-skip');
        introOverlay.classList.add('is-skipping');
        introLater(introRemoveOverlay, 450);
      } else {
        introLater(introRemoveOverlay, 1000);
      }

      introLater(introCleanup, 1600);
    }

    /* The curtain is a visual surface only. Nothing inside the page is made
       inert while it plays, because a dropped click reads as a dead button
       and the visitor has to press again. */
    introMeasureScrollbar();
    introLater(function () { introReveal(false); }, 2000);

    if (introSkip) {
      introSkip.addEventListener('click', function () { introReveal(true); });
    }

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !introRevealed) introReveal(true);
    });

    /* Any interaction lifts the curtain at once, and the interaction itself is
       never cancelled: a click on a navigation link is allowed to finish its
       navigation while the intro gets out of the way. Passive visitors still
       see the full sequence. */
    function introInterrupt(event) {
      if (introRevealed) return;
      if (event && event.target && event.target.closest && event.target.closest('#introSkip')) return;
      introReveal(true);
    }

    /* A click, not a pointerdown: the click's target has already been decided,
       so revealing here can never arm a button the visitor did not mean to
       press. */
    document.addEventListener('click', introInterrupt, { capture: true });
    document.addEventListener('keydown', introInterrupt, { capture: true });

    /* Background tabs throttle timers to roughly once a minute. Returning to
       the tab must not find the curtain still hanging, so the reveal is
       triggered directly the moment the page is visible again. */
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && !introRevealed) introReveal(true);
    });

    function introMotionChanged() {
      if (introReduced.matches) introReveal(true);
    }

    if (introReduced.addEventListener) {
      introReduced.addEventListener('change', introMotionChanged);
    } else if (introReduced.addListener) {
      introReduced.addListener(introMotionChanged);
    }

    window.addEventListener('pageshow', function () {
      if (introRevealed && !introCleaned) introCleanup();
    });
  }

  /* ----------------------------------------------------------------- menu */

  var head = document.querySelector('.site-head');
  var toggle = document.getElementById('menuToggle');
  var menu = document.getElementById('mobileMenu');

  if (head && toggle && menu) {
    function setMenu(open) {
      head.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    }

    toggle.addEventListener('click', function () {
      setMenu(toggle.getAttribute('aria-expanded') !== 'true');
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && head.classList.contains('is-open')) {
        setMenu(false);
        toggle.focus();
      }
    });

    /* Rotating a phone or widening a window turns the desktop bar back on at
       1024px (the cinematic breakpoint). Closing the sheet here stops an
       orphaned overlay from sitting above the page and swallowing the first
       click. */
    window.addEventListener('resize', function () {
      if (head.classList.contains('is-open') && window.innerWidth >= 1024) setMenu(false);
    }, { passive: true });

    /* Following an in-page chapter link leaves the menu open otherwise.
       Defer closing until the current click dispatch finishes so mobile
       browsers never drop navigation when the menu hides. */
    menu.addEventListener('click', function (event) {
      if (event.target.closest && event.target.closest('a')) {
        window.setTimeout(function () { setMenu(false); }, 0);
      }
    });
  }

  /* ------------------------------------------------------ nav over hero */

  /* On the home page the bar floats over the photograph and turns into the
     cream light-mode bar once the dark hero is behind it. Other pages are
     already light, so nothing binds there. */

  if (head && document.body.classList.contains('has-dark-hero')) {
    var navQueued = false;

    function paintNav() {
      navQueued = false;
      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      head.classList.toggle('is-scrolled', y > 18);
    }

    function queueNav() {
      if (document.hidden) {
        paintNav();
        return;
      }
      if (navQueued) return;
      navQueued = true;
      window.requestAnimationFrame(paintNav);
    }

    window.addEventListener('scroll', queueNav, { passive: true });
    window.addEventListener('resize', queueNav);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) paintNav();
    });

    paintNav();
  }

  /* ---------------------------------------------------------- hero scroll */

  /* The hero is pinned behind the flow on large screens; its content drifts up
     and fades as the first section slides over it. Everything is scrubbed by
     scroll position, so scrolling back up reverses it exactly. */

  var hero = document.querySelector('.home-hero');

  if (hero && head) {
    var heroInner = hero.querySelector('.home-hero__grid');
    var flow = document.querySelector('.home-flow');
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    var heroHeight = 0;
    var coverDistance = 0;
    var queued = false;

    function measureHero() {
      heroHeight = hero.offsetHeight || window.innerHeight;
      /* Distance the page scrolls before the next section's sheet reaches the
         top of the viewport and has fully covered the hero. */
      coverDistance = flow
        ? flow.getBoundingClientRect().top + window.scrollY
        : heroHeight;
    }

    function paintHero() {
      queued = false;
      var max = Math.max(heroHeight, 1);
      var travel = Math.max(coverDistance, 1);
      var progress = Math.min(Math.max(window.scrollY, 0) / travel, 1);

      /* The copy stays on screen until the sheet is on its way up, then fades
         out as it is covered — never leaving an empty stretch of pine. */
      var fade = Math.min(Math.max((progress - 0.45) / 0.5, 0), 1);

      heroInner.style.transform =
        'translate3d(0, ' + (-progress * max * 0.3).toFixed(2) + 'px, 0)' +
        ' scale(' + (1 - progress * 0.035).toFixed(3) + ')';
      heroInner.style.opacity = (1 - fade).toFixed(3);

      /* Same frame, one extra custom property: the portrait and rings drift
         against the copy for a little depth. At the top it resolves to zero. */
      hero.style.setProperty('--hero-depth', progress.toFixed(3));
    }

    function queueHero() {
      /* Background tabs neither fire rAF nor reliably deliver scroll events, so
         paint straight away there to keep the state truthful on return. */
      if (document.hidden) {
        paintHero();
        return;
      }
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(paintHero);
    }

    if (heroInner && !reduced.matches) {
      document.documentElement.classList.add('hero-scroll');
      measureHero();
      paintHero();

      window.addEventListener('scroll', queueHero, { passive: true });
      window.addEventListener('resize', function () { measureHero(); queueHero(); });
      window.addEventListener('orientationchange', function () { measureHero(); queueHero(); });
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) { measureHero(); paintHero(); }
      });

      /* Switching on reduced motion mid-session returns the hero to normal flow. */
      if (reduced.addEventListener) {
        reduced.addEventListener('change', function () {
          if (reduced.matches) {
            document.documentElement.classList.remove('hero-scroll');
            heroInner.style.transform = '';
            heroInner.style.opacity = '';
          } else {
            document.documentElement.classList.add('hero-scroll');
            measureHero();
            paintHero();
          }
        });
      }
    }
  }

  /* ---------------------------------------------------------- hero video */

  /* The film plays only when motion is welcome. Autoplay is retried on return
     to the tab because some mobile browsers pause muted video while hidden.
     If playback is refused, the poster stays up as the static fallback. */

  var heroVideo = document.getElementById('heroVideo');

  if (heroVideo) {
    var videoMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    function syncHeroVideo() {
      if (videoMotion.matches) {
        heroVideo.removeAttribute('autoplay');
        heroVideo.pause();
        return;
      }
      if (!heroVideo.hasAttribute('autoplay')) heroVideo.setAttribute('autoplay', '');
      var playing = heroVideo.play();
      if (playing && playing.catch) {
        playing.catch(function () {
          /* Refused autoplay leaves the poster in place. */
        });
      }
    }

    syncHeroVideo();
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) syncHeroVideo();
    });
    if (videoMotion.addEventListener) {
      videoMotion.addEventListener('change', syncHeroVideo);
    }
  }

  /* ------------------------------------------------------- ledger shuffle */

  /* The six project rows on the Work page start as a slightly overlapped
     deck and fan into the exact ledger as it rises into view. Progress comes
     from scroll position, so scrolling back up reverses the shuffle exactly.
     Only transforms are written — flow height, links and type stay put. */

  var workLedger = document.querySelector('.work-ledger');

  if (workLedger) {
    var ledgerRows = Array.prototype.slice.call(workLedger.querySelectorAll('.ledger__row'));
    var ledgerDeck = workLedger.querySelector('.ledger__rows');
    var deckReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    var deckWide = window.matchMedia('(min-width: 901px)');
    var deckMetrics = [];
    var deckQueued = false;
    var deckProgress = -1;
    var deckSettled = false;
    var deckBound = false;
    /* Last value written per row, so a frame that changes nothing writes
       nothing — each write costs a style recalculation on scroll. */
    var deckLastY = [];
    var deckLastPlane = null;

    function measureDeck() {
      deckMetrics = ledgerRows.map(function (row) {
        return { row: row, height: row.offsetHeight || 78 };
      });
      deckProgress = -1;
      deckLastY = [];
      deckLastPlane = null;
    }

    function paintDeck() {
      deckQueued = false;

      var viewport = window.innerHeight || 1;
      var box = workLedger.getBoundingClientRect();
      /* A shorter travel distance lands the deck sooner: same motion, less
         scrolling, so it never feels like it is dragging behind the wheel. */
      var span = Math.max(viewport * 0.16, 1);
      var progress = Math.min(Math.max((viewport - box.top) / span, 0), 1);

      if (progress === deckProgress) return;
      deckProgress = progress;

      var wide = deckWide.matches;

      if (ledgerDeck) {
        var planeLocal = Math.min(Math.max(progress / 0.85, 0), 1);
        var planeEase = planeLocal * planeLocal * (3 - 2 * planeLocal);
        var plane = Math.round((wide ? 2.2 : 0) * (1 - planeEase) * 100) / 100;

        if (plane !== deckLastPlane) {
          deckLastPlane = plane;
          ledgerDeck.style.setProperty('--deck-plane', plane.toFixed(2) + 'deg');
        }
      }

      deckMetrics.forEach(function (item, index) {
        /* Each row starts its own settle a little later than the one above,
           so the deck fans from the top instead of moving as one block. */
        var local = Math.min(Math.max((progress - 0.05 - index * 0.03) / 0.7, 0), 1);
        var eased = local * local * (3 - 2 * local);
        var rest = 1 - eased;

        var overlap = Math.min(18, item.height * 0.26);
        /* Half-pixel steps: finer moves are invisible, and skipping them keeps
           fast scrolling off the style recalculation path. */
        var y = rest ? Math.round(-(index * overlap * rest) * 2) / 2 : 0;

        if (deckLastY[index] === y) return;
        deckLastY[index] = y;

        item.row.style.setProperty('--deck-y', y + 'px');
      });

      var finished = progress > 0.994;
      if (finished !== deckSettled) {
        deckSettled = finished;
        workLedger.classList.toggle('is-settled', finished);
      }
    }

    function queueDeck() {
      if (document.hidden) {
        paintDeck();
        return;
      }
      if (deckQueued) return;
      deckQueued = true;
      window.requestAnimationFrame(paintDeck);
    }

    function clearDeck() {
      workLedger.classList.remove('has-deck');
      workLedger.classList.remove('is-settled');
      if (ledgerDeck) ledgerDeck.style.removeProperty('--deck-plane');
      ledgerRows.forEach(function (row) {
        row.style.removeProperty('--deck-layer');
        row.style.removeProperty('--deck-y');
      });
      deckProgress = -1;
      deckSettled = false;
      deckLastY = [];
      deckLastPlane = null;
    }

    function enableDeck() {
      if (deckReduced.matches) return;

      workLedger.classList.add('has-deck');
      ledgerRows.forEach(function (row, index) {
        row.style.setProperty('--deck-layer', String(index + 1));
      });

      measureDeck();
      paintDeck();

      if (deckBound) return;
      deckBound = true;

      window.addEventListener('scroll', queueDeck, { passive: true });
      window.addEventListener('resize', function () { measureDeck(); queueDeck(); });
      window.addEventListener('orientationchange', function () { measureDeck(); queueDeck(); });
      window.addEventListener('load', function () { measureDeck(); queueDeck(); });
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () { measureDeck(); queueDeck(); });
      }
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) { measureDeck(); paintDeck(); }
      });
    }

    if (ledgerRows.length) {
      enableDeck();

      if (deckReduced.addEventListener) {
        deckReduced.addEventListener('change', function () {
          if (deckReduced.matches) {
            clearDeck();
          } else {
            enableDeck();
          }
        });
      }
    }
  }

  /* --------------------------------------------------------- skill readout */

  /* Builds that exist on the Work page carry an href, so the readout can link
     to them. Everything else is plain text. */
  var builds = {
    unibridge: { title: 'UniBridge', href: 'projects.html#project-unibridge' },
    nexvault: { title: 'NexVault', href: 'projects.html#project-nexvault' },
    humanize: { title: 'Humanize AI', href: 'projects.html#project-humanize' },
    urlScanner: { title: 'URL Scanner', href: 'projects.html#project-url-scanner' },
    assembly: { title: 'Assembly', href: 'projects.html#project-assembly' }
  };

  /* Which builds each skill chip points at. A chip with no entry falls back to
     its column's USED IN builds (the data-used attribute). */
  var skillBuilds = {
    'Threat detection': ['nexvault', 'urlScanner'],
    'Password audit': ['unibridge', 'nexvault'],
    'Network recon': ['urlScanner', 'nexvault'],
    'Phishing analysis': ['nexvault', 'urlScanner'],
    'URL scanning': ['urlScanner', 'nexvault'],
    'Access control': ['unibridge', 'nexvault'],

    'HTML5': ['unibridge', 'nexvault'],
    'CSS3': ['unibridge', 'nexvault'],
    'JavaScript': ['unibridge', 'nexvault', 'humanize'],
    'TypeScript': ['unibridge', 'nexvault'],
    'Responsive UI': ['unibridge', 'nexvault'],
    'Accessibility': ['unibridge', 'nexvault'],

    'Python': ['nexvault', 'humanize'],
    'Prompt design': ['humanize', 'assembly'],
    'ML basics': ['humanize'],
    'Text analysis': ['humanize', 'nexvault'],
    'Multi-agent': ['assembly'],
    'Automation': ['assembly', 'nexvault']
  };

  var DEFAULT_NAME = 'Awaiting input';
  var DEFAULT_BODY = 'Select a skill chip to see the builds that use it.';

  var chips = document.querySelectorAll('.chip-btn');
  var readoutName = document.getElementById('skillReadoutName');
  var readoutBody = document.getElementById('skillReadoutBody');

  function resetReadout() {
    chips.forEach(function (chip) { chip.setAttribute('aria-pressed', 'false'); });
    readoutName.textContent = DEFAULT_NAME;
    readoutBody.textContent = DEFAULT_BODY;
  }

  function renderBuilds(ids) {
    readoutBody.textContent = '';

    ids.forEach(function (id) {
      var build = builds[id];
      if (!build) return;

      var element;
      if (build.href) {
        element = document.createElement('a');
        element.className = 'readout__build';
        element.href = build.href;
        element.appendChild(document.createTextNode(build.title));
        var arrow = document.createElement('span');
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '↗';
        element.appendChild(arrow);
      } else {
        element = document.createElement('span');
        element.className = 'readout__build';
        element.textContent = build.title;
      }

      readoutBody.appendChild(element);
    });
  }

  /* Related-build highlighting: the USED IN line of every column marks the
     builds the selected skill points at, and dims the rest. The mapping is
     the same one the readout uses, so the two can never disagree. */
  var usedLinks = Array.prototype.slice.call(document.querySelectorAll('.matrix__used a'));

  function clearUsed() {
    usedLinks.forEach(function (link) {
      link.classList.remove('is-related', 'is-dimmed');
    });
    Array.prototype.forEach.call(document.querySelectorAll('.matrix__col.is-active'), function (column) {
      column.classList.remove('is-active');
    });
  }

  function highlightUsed(ids) {
    clearUsed();
    if (!ids.length) return;

    var related = [];

    ids.forEach(function (id) {
      var build = builds[id];
      if (!build) return;
      usedLinks.forEach(function (link) {
        if (link.getAttribute('href') !== build.href) return;
        link.classList.add('is-related');
        related.push(link);
      });
    });

    usedLinks.forEach(function (link) {
      if (related.indexOf(link) === -1) link.classList.add('is-dimmed');
    });

    if (related.length && related[0].closest('.matrix__col')) {
      related[0].closest('.matrix__col').classList.add('is-active');
    }
  }

  if (chips.length && readoutName && readoutBody) {
    chips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        var active = chip.getAttribute('aria-pressed') === 'true';

        if (active) {
          resetReadout();
          clearUsed();
          return;
        }

        chips.forEach(function (other) { other.setAttribute('aria-pressed', 'false'); });
        chip.setAttribute('aria-pressed', 'true');
        readoutName.textContent = chip.dataset.skill || chip.textContent.trim();

        var ids = skillBuilds[chip.dataset.skill] || [];

        if (!ids.length) {
          var column = chip.closest('[data-used]');
          ids = column ? column.dataset.used.split(/\s+/).filter(Boolean) : [];
        }

        renderBuilds(ids);
        highlightUsed(ids);
      });
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && readoutName.textContent !== DEFAULT_NAME) {
        resetReadout();
        clearUsed();
        var selected = document.querySelector('.chip-btn[aria-pressed="true"]');
        if (selected) selected.focus();
      }
    });
  }

  /* ------------------------------------------------ premium interactions */

  /* Magnetic buttons, the nav indicator, image parallax and the page-leave
     fade. All of it is bound only when motion is welcome; every listener is
     passive, every write is batched into one frame, and every write lands on
     a transform or an opacity so nothing here triggers layout. */

  (function () {
    var root = document.documentElement;
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    var fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    var teardown = [];
    var bound = false;

    function on(target, type, handler, options) {
      target.addEventListener(type, handler, options);
      teardown.push(function () { target.removeEventListener(type, handler, options); });
    }

    /* ------------------------------------------------ magnetic buttons */

    var magnets = Array.prototype.slice.call(document.querySelectorAll('.btn'));

    magnets.forEach(function (button) {
      var frame = 0;
      var x = 0;
      var y = 0;

      function paint() {
        frame = 0;
        button.style.setProperty('--mag-x', x.toFixed(1) + 'px');
        button.style.setProperty('--mag-y', y.toFixed(1) + 'px');
      }

      on(button, 'pointermove', function (event) {
        if (!fine.matches || reduced.matches || event.buttons) return;
        var box = button.getBoundingClientRect();
        if (!box.width || !box.height) return;

        x = ((event.clientX - box.left) / box.width - 0.5) * 8;
        y = ((event.clientY - box.top) / box.height - 0.5) * 6;

        if (!frame) frame = window.requestAnimationFrame(paint);
      }, { passive: true });

      on(button, 'pointerleave', function () {
        if (frame) {
          window.cancelAnimationFrame(frame);
          frame = 0;
        }
        button.style.setProperty('--mag-x', '0px');
        button.style.setProperty('--mag-y', '0px');
      });
    });

    /* -------------------------------------------------- nav indicator */

    var navLinks = document.querySelector('.nav-links');

    if (navLinks) {
      var items = Array.prototype.slice.call(
        navLinks.querySelectorAll('a:not(.nav-cv):not(.nav-social)')
      );
      var indicator = document.createElement('span');
      indicator.className = 'nav-indicator';
      indicator.setAttribute('aria-hidden', 'true');
      navLinks.appendChild(indicator);
      navLinks.classList.add('has-indicator');

      var current = null;

      items.forEach(function (link) {
        if (link.getAttribute('aria-current') === 'page') current = link;
      });

      function moveTo(link) {
        if (!link) {
          indicator.classList.remove('is-visible');
          return;
        }
        var box = link.getBoundingClientRect();
        var base = navLinks.getBoundingClientRect();
        indicator.style.setProperty('--nav-x', (box.left - base.left + box.width / 2).toFixed(1) + 'px');
        indicator.style.setProperty('--nav-y', (box.top - base.top + box.height + 7).toFixed(1) + 'px');
        indicator.style.setProperty('--nav-w', Math.max(box.width, 18).toFixed(1) + 'px');
        indicator.classList.add('is-visible');
      }

      items.forEach(function (link) {
        on(link, 'pointerenter', function () { moveTo(link); }, { passive: true });
        on(link, 'focus', function () { moveTo(link); });
      });

      on(navLinks, 'pointerleave', function () { moveTo(current); });

      function place() { moveTo(current); }
      on(window, 'resize', place, { passive: true });
      place();
    }

    /* -------------------------------------------------- image parallax */

    var frames = Array.prototype.slice.call(document.querySelectorAll('[data-parallax]'));

    if (frames.length) {
      /* Half the travel on small screens keeps the drift quiet on a phone. */
      var depth = window.innerWidth < 768 ? 7 : 14;
      var parallaxQueued = false;
      var lastY = [];

      function paintParallax() {
        parallaxQueued = false;
        var viewport = window.innerHeight || 1;

        frames.forEach(function (img, index) {
          var box = img.parentNode.getBoundingClientRect();
          if (box.bottom < -200 || box.top > viewport + 200) return;

          /* -1 at the top of the travel, 1 at the bottom, 0 mid-screen. An
             attribute value sets a shorter travel for tightly framed images. */
          var own = parseFloat(img.getAttribute('data-parallax'));
          var travel = own > 0 ? own : depth;
          var mid = box.top + box.height / 2;
          var progress = Math.min(Math.max((mid - viewport / 2) / viewport, -1), 1);
          var shift = Math.round(-progress * travel * 2) / 2;

          if (lastY[index] === shift) return;
          lastY[index] = shift;
          img.style.setProperty('--px-y', shift + 'px');
        });
      }

      function queueParallax() {
        if (parallaxQueued) return;
        parallaxQueued = true;
        window.requestAnimationFrame(paintParallax);
      }

      on(window, 'scroll', queueParallax, { passive: true });
      on(window, 'resize', function () {
        depth = window.innerWidth < 768 ? 7 : 14;
        lastY = [];
        queueParallax();
      }, { passive: true });
      queueParallax();
    }

    /* --------------------------------------------- chapter exit drift */

    /* Only the last sliver of a chapter fades and drifts up as the next one
       takes the screen. The value is scrubbed from scroll position in the
       same batched frame as the rest, so scrolling back up reverses it
       without a restart. The certificate stage keeps its own motion and is
       skipped. */

    var exits = Array.prototype.slice.call(
      document.querySelectorAll('.cine-chapter, .cine-section, section.section')
    ).filter(function (node) {
      return !node.matches('.cert-gallery, .certificate-section') &&
        !node.querySelector('.cert-gallery, .cert-editorial__head');
    });

    var exitQueued = false;
    var lastExit = [];

    if (exits.length) {
      function clearExit(node, index) {
        lastExit[index] = 0;
        node.style.removeProperty('--chapter-exit');
        node.classList.remove('has-chapter-exit');
      }

      function paintExits() {
        exitQueued = false;
        if (reduced.matches) return;
        var viewport = window.innerHeight || 1;
        var start = viewport * 0.82;

        exits.forEach(function (node, index) {
          var box = node.getBoundingClientRect();
          var value = 0;

          if (box.bottom < start) {
            value = Math.min(Math.max((start - box.bottom) / start, 0), 1);
            value = Math.round(value * 100) / 100;
          }

          if (lastExit[index] === value) return;
          lastExit[index] = value;

          if (value === 0) {
            clearExit(node, index);
          } else {
            node.style.setProperty('--chapter-exit', String(value));
            node.classList.add('has-chapter-exit');
          }
        });
      }

      function queueExits() {
        if (exitQueued) return;
        exitQueued = true;
        window.requestAnimationFrame(paintExits);
      }

      on(window, 'scroll', queueExits, { passive: true });
      on(window, 'resize', function () { lastExit = []; queueExits(); }, { passive: true });
      on(window, 'load', queueExits);
      on(window, 'pageshow', function () { lastExit = []; queueExits(); });
      on(document, 'visibilitychange', function () { if (!document.hidden) { lastExit = []; queueExits(); } });
      teardown.push(function () {
        exits.forEach(function (node, index) { clearExit(node, index); });
      });
      queueExits();
    }

    /* ------------------------------------------------- footer progress */

    /* The footer carries a hairline of the page's scroll progress. It is
       written on the footer's own custom property so the stylesheet stays
       in charge of where the line lives. */

    var footer = document.querySelector('.site-footer');

    if (footer) {
      var progressQueued = false;
      var lastProgress = -1;

      function paintProgress() {
        progressQueued = false;
        var scrollable = document.documentElement.scrollHeight - window.innerHeight;
        var value = scrollable > 0 ? Math.min(Math.max(window.scrollY / scrollable, 0), 1) : 0;
        value = Math.round(value * 1000) / 1000;
        if (value === lastProgress) return;
        lastProgress = value;
        footer.style.setProperty('--page-progress', String(value));
      }

      function queueProgress() {
        if (progressQueued) return;
        progressQueued = true;
        window.requestAnimationFrame(paintProgress);
      }

      on(window, 'scroll', queueProgress, { passive: true });
      on(window, 'resize', queueProgress, { passive: true });
      on(window, 'load', queueProgress);
      queueProgress();
    }

    /* ------------------------------------------------ scroll progress */

    /* One hairline fixed to the top edge of the viewport. It is its own
       element, so the navigation keeps its height and position; the fill is a
       single transform on its pseudo-element, written in batched frames. */

    var topProgress = document.createElement('div');
    topProgress.className = 'ap-scroll-progress';
    topProgress.setAttribute('aria-hidden', 'true');
    document.body.appendChild(topProgress);

    var topQueued = false;
    var lastTopProgress = -1;

    function paintTopProgress() {
      topQueued = false;
      var scrollable = document.documentElement.scrollHeight - window.innerHeight;
      var value = scrollable > 0 ? Math.min(Math.max(window.scrollY / scrollable, 0), 1) : 0;
      value = Math.round(value * 1000) / 1000;
      if (value === lastTopProgress) return;
      lastTopProgress = value;
      topProgress.style.setProperty('--ap-scroll', String(value));
    }

    function queueTopProgress() {
      if (document.hidden) {
        paintTopProgress();
        return;
      }
      if (topQueued) return;
      topQueued = true;
      window.requestAnimationFrame(paintTopProgress);
    }

    on(window, 'scroll', queueTopProgress, { passive: true });
    on(window, 'resize', function () { lastTopProgress = -1; queueTopProgress(); }, { passive: true });
    on(window, 'load', queueTopProgress);
    on(window, 'pageshow', function () { lastTopProgress = -1; queueTopProgress(); });
    on(document, 'visibilitychange', function () { if (!document.hidden) queueTopProgress(); });
    teardown.push(function () {
      if (topProgress.parentNode) topProgress.parentNode.removeChild(topProgress);
    });
    queueTopProgress();

    /* ------------------------------------------------ page transitions */

    var leaving = false;

    function isInternal(anchor) {
      if (!anchor || anchor.target === '_blank') return false;
      if (anchor.hasAttribute('download')) return false;

      var href = anchor.getAttribute('href') || '';
      if (!href || href.charAt(0) === '#') return false;
      if (href.indexOf('mailto:') === 0 || href.indexOf('tel:') === 0) return false;

      var url;
      try { url = new URL(href, window.location.href); } catch (error) { return false; }
      if (url.origin !== window.location.origin) return false;

      /* A link that points at the page already on screen is not a page
         transition. Fading the document out before a plain reload (the active
         navigation item, "Home" while on the home page) blanks the interface
         for no reason and reads as a dead click, so leave it alone. */
      function barePath(path) {
        return path.replace(/\/index\.html$/, '/');
      }

      if (barePath(url.pathname) === barePath(window.location.pathname) &&
          url.search === window.location.search) return false;

      return true;
    }

    function leave(anchor, event) {
      if (leaving || reduced.matches) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      leaving = true;
      root.classList.add('is-page-leaving');

      /* The navigation still happens through the link itself; this only
         gives the outgoing page a moment to fade before it is replaced. */
      window.setTimeout(function () {
        root.classList.remove('is-page-leaving');
        leaving = false;
      }, 1400);
    }

    on(document, 'click', function (event) {
      if (event.defaultPrevented || event.button !== 0) return;
      var anchor = event.target && event.target.closest ? event.target.closest('a[href]') : null;
      if (!isInternal(anchor)) return;
      leave(anchor, event);
    });

    /* Returning through the back/forward cache must never land on a faded
       page. */
    on(window, 'pageshow', function () {
      root.classList.remove('is-page-leaving');
      leaving = false;
    });

    /* A navigation can be cancelled (offline, a refused download, a gesture the
       browser drops). Coming back to a visible tab must never leave the faded
       document in place, so the state is cleared on the way back too. */
    on(document, 'visibilitychange', function () {
      if (document.hidden) return;
      root.classList.remove('is-page-leaving');
      leaving = false;
    });

    /* ---------------------------------------------- reduced-motion exit */

    if (reduced.addEventListener) {
      on(reduced, 'change', function () {
        if (!reduced.matches) return;
        magnets.forEach(function (button) {
          button.style.removeProperty('--mag-x');
          button.style.removeProperty('--mag-y');
        });
        frames.forEach(function (img) { img.style.removeProperty('--px-y'); });
        exits.forEach(function (node, index) { lastExit[index] = 0; node.style.removeProperty('--chapter-exit'); node.classList.remove('has-chapter-exit'); });
      });
    }

    bound = true;

    /* Exposed for the failsafe below, which drops every new effect if the
       layer ever has to stand down. */
    window.__apTeardown = function () {
      if (!bound) return;
      bound = false;
      teardown.forEach(function (off) { off(); });
      teardown = [];
      root.classList.remove('is-page-leaving');
    };
  })();

  /* ------------------------------------------------------- copy email */

  var copyButton = document.getElementById('copyEmail');
  var copyStatus = document.getElementById('copyStatus');

  if (copyButton && copyStatus) {
    var copyLabel = copyButton.querySelector('.contact-mail__copy-label');
    var copyTimer = 0;

    copyButton.addEventListener('click', function () {
      var value = copyButton.dataset.copy || '';
      if (!value) return;

      function confirmCopy(ok) {
        copyButton.classList.toggle('is-copied', ok);
        copyStatus.textContent = ok
          ? 'Copied — ' + value + ' is on your clipboard.'
          : 'Copy failed. Select the address above instead.';
        if (copyLabel) copyLabel.textContent = ok ? 'Copied' : 'Copy email';

        window.clearTimeout(copyTimer);
        copyTimer = window.setTimeout(function () {
          copyButton.classList.remove('is-copied');
          if (copyLabel) copyLabel.textContent = 'Copy email';
          copyStatus.textContent = '';
        }, 2600);
      }

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(value).then(function () {
          confirmCopy(true);
        }, function () {
          confirmCopy(false);
        });
        return;
      }

      /* Older engines: a hidden field and the legacy command. */
      try {
        var field = document.createElement('textarea');
        field.value = value;
        field.setAttribute('readonly', '');
        field.style.cssText = 'position:absolute;left:-9999px;top:0;';
        document.body.appendChild(field);
        field.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(field);
        confirmCopy(ok);
      } catch (error) {
        confirmCopy(false);
      }
    });
  }

  /* --------------------------------------------------------- contact form */

  var form = document.getElementById('contactForm');

  if (form) {
    var nameInput = document.getElementById('cfName');
    var emailInput = document.getElementById('cfEmail');
    var messageInput = document.getElementById('cfMessage');
    var status = document.getElementById('cfStatus');
    var submit = document.getElementById('cfSubmit');

    function setError(input, message) {
      var field = input.closest('.field');
      var error = field ? field.querySelector('.field-error') : null;
      if (field) field.classList.toggle('has-error', Boolean(message));
      input.setAttribute('aria-invalid', message ? 'true' : 'false');
      if (error) error.textContent = message || '';
    }

    [nameInput, emailInput, messageInput].forEach(function (input) {
      if (!input) return;
      input.addEventListener('input', function () { setError(input, ''); });
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();

      var valid = true;
      var emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (!nameInput.value.trim()) {
        setError(nameInput, 'Please enter your name.');
        valid = false;
      }
      if (!emailPattern.test(emailInput.value.trim())) {
        setError(emailInput, 'Enter a valid email address.');
        valid = false;
      }
      if (!messageInput.value.trim()) {
        setError(messageInput, 'Please write a short message.');
        valid = false;
      }

      if (!valid) {
        status.textContent = '';
        status.classList.remove('is-error');
        var firstInvalid = form.querySelector('[aria-invalid="true"]');
        if (firstInvalid) firstInvalid.focus();
        return;
      }

      var inbox = 'f3400068730008743ebb2c550435c41d';
      status.classList.remove('is-error');
      status.textContent = 'Sending…';
      if (submit) {
        submit.disabled = true;
        submit.label = submit.textContent;
        submit.textContent = 'Sending…';
      }

      fetch('https://formsubmit.co/ajax/' + inbox, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          name: nameInput.value.trim(),
          email: emailInput.value.trim(),
          message: messageInput.value.trim(),
          _subject: 'Portfolio contact — from ' + nameInput.value.trim()
        })
      })
        .then(function (response) {
          if (!response.ok) throw new Error('send failed');
          return response.json();
        })
        .then(function () {
          status.classList.remove('is-error');
          status.textContent = 'Message received — I reply within a day.';
          form.reset();
          [nameInput, emailInput, messageInput].forEach(function (input) { setError(input, ''); });
        })
        .catch(function () {
          status.classList.add('is-error');
          status.textContent = 'Could not send — email me directly at arkap1502@gmail.com.';
        })
        .then(function () {
          if (submit) {
            submit.disabled = false;
            submit.textContent = submit.label || 'Send message →';
          }
        });
    });
  }

  /* --------------------------------------------------- case studies */

  (function () {
    var root = document.querySelector('[data-studies]');
    if (!root) return;

    var tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));
    if (!tabs.length) return;

    function select(tab, moveFocus) {
      tabs.forEach(function (item) {
        var active = item === tab;
        item.setAttribute('aria-selected', active ? 'true' : 'false');
        item.tabIndex = active ? 0 : -1;

        var panel = document.getElementById(item.getAttribute('aria-controls'));
        if (panel) panel.hidden = !active;
      });

      if (moveFocus) tab.focus();
    }

    tabs.forEach(function (tab, index) {
      tab.addEventListener('click', function () { select(tab); });

      tab.addEventListener('keydown', function (event) {
        var next = -1;

        if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;

        if (next < 0) return;
        event.preventDefault();
        select(tabs[next], true);
      });
    });

    select(tabs[0]);
  })();

  /* ------------------------------------------- architecture diagrams */

  (function () {
    Array.prototype.forEach.call(document.querySelectorAll('[data-arch]'), function (figure) {
      var nodes = Array.prototype.slice.call(figure.querySelectorAll('[data-arch-node]'));
      var nameOut = figure.querySelector('[data-arch-name-out]');
      var bodyOut = figure.querySelector('[data-arch-body]');

      if (!nodes.length || !nameOut || !bodyOut) return;

      function show(node) {
        nodes.forEach(function (item) {
          item.setAttribute('aria-pressed', item === node ? 'true' : 'false');
        });

        nameOut.textContent = node.getAttribute('data-arch-name') || '';
        bodyOut.textContent = node.getAttribute('data-arch-desc') || '';
      }

      nodes.forEach(function (node) {
        node.addEventListener('click', function () { show(node); });
      });

      show(nodes[0]);
    });
  })();

  /* ------------------------------------------------- live GitHub feed */

  /* Two public API reads, rendered only with text nodes. If the API is down,
     rate-limited or the page is opened from file://, the section says so and
     the profile link stays as the way through. */

  (function () {
    var root = document.querySelector('[data-gh-root]');
    if (!root) return;

    var stateOut = root.querySelector('[data-gh-state]');
    var statsOut = root.querySelector('[data-gh-stats]');
    var rowsOut = root.querySelector('[data-gh-rows]');
    var noteOut = root.querySelector('[data-gh-note]');
    if (!stateOut || !statsOut || !rowsOut || !noteOut) return;

    var USER = 'arkap1502';
    var controller = typeof window.AbortController === 'function' ? new window.AbortController() : null;
    var options = { headers: { Accept: 'application/vnd.github+json' } };
    if (controller) options.signal = controller.signal;

    var timer = window.setTimeout(function () {
      if (controller) controller.abort();
    }, 8000);

    function stop() {
      window.clearTimeout(timer);
    }

    function fail(message) {
      stop();
      stateOut.textContent = message;
      noteOut.textContent = 'This feed is read live in the browser from the public GitHub API. When it cannot answer, the profile link above still works.';
    }

    function request(url) {
      return window.fetch(url, options).then(function (response) {
        if (!response.ok) throw new Error('github ' + response.status);
        return response.json();
      });
    }

    function ago(iso) {
      var date = new Date(iso);
      if (isNaN(date.getTime())) return '';

      var seconds = (Date.now() - date.getTime()) / 1000;
      if (seconds < 60) return 'just now';
      if (seconds < 3600) return Math.round(seconds / 60) + 'm ago';
      if (seconds < 86400) return Math.round(seconds / 3600) + 'h ago';
      if (seconds < 2592000) return Math.round(seconds / 86400) + 'd ago';

      return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short' });
    }

    function describe(event) {
      var payload = event.payload || {};

      if (event.type === 'PushEvent') {
        var commits = (payload.commits && payload.commits.length) || 1;
        return 'Pushed ' + commits + (commits === 1 ? ' commit' : ' commits');
      }

      if (event.type === 'CreateEvent') {
        if (payload.ref_type === 'repository') return 'Created the repository';
        return 'Created ' + (payload.ref_type || 'a ref') + (payload.ref ? ' ' + payload.ref : '');
      }

      if (event.type === 'PullRequestEvent') {
        return 'Pull request #' + payload.number + ' ' + (payload.action || 'updated');
      }

      if (event.type === 'IssuesEvent') {
        return 'Issue #' + (payload.issue ? payload.issue.number : '') + ' ' + (payload.action || 'updated');
      }

      if (event.type === 'WatchEvent') return 'Starred a repository';
      if (event.type === 'ForkEvent') return 'Forked a repository';
      if (event.type === 'ReleaseEvent') return 'Published a release';
      if (event.type === 'PublicEvent') return 'Made a repository public';

      return 'Public activity';
    }

    function stat(value, label) {
      var cell = document.createElement('div');
      cell.className = 'gh__stat';

      var number = document.createElement('b');
      number.textContent = value;

      var caption = document.createElement('span');
      caption.textContent = label;

      cell.appendChild(number);
      cell.appendChild(caption);
      return cell;
    }

    function row(event) {
      var item = document.createElement('li');
      item.className = 'gh__row';

      var repo = document.createElement('p');
      repo.className = 'gh__repo';

      var link = document.createElement('a');
      link.href = 'https://github.com/' + event.repo.name;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = event.repo.name;
      repo.appendChild(link);

      var what = document.createElement('p');
      what.className = 'gh__what';
      what.textContent = describe(event);

      var when = document.createElement('p');
      when.className = 'gh__when';
      when.textContent = ago(event.created_at);

      item.appendChild(repo);
      item.appendChild(what);
      item.appendChild(when);
      return item;
    }

    if (!window.fetch) {
      fail('Feed unavailable');
      return;
    }

    request('https://api.github.com/users/' + USER)
      .then(function (user) {
        return request('https://api.github.com/users/' + USER + '/events/public?per_page=12')
          .then(function (events) {
            return { user: user, events: events };
          });
      })
      .then(function (data) {
        stop();

        var repos = data.user.public_repos || 0;
        var events = data.events || [];
        stateOut.textContent = 'Connected · ' + repos + ' public repos';

        statsOut.appendChild(stat(String(repos), 'Public repos'));
        statsOut.appendChild(
          stat(String(new Date(data.user.created_at).getFullYear()), 'On GitHub since')
        );
        statsOut.appendChild(stat(events.length ? ago(events[0].created_at) : '—', 'Last public activity'));
        statsOut.hidden = false;

        var seen = {};
        var latest = events.filter(function (event) {
          var name = event.repo && event.repo.name;
          if (!name || seen[name]) return false;
          seen[name] = true;
          return true;
        }).slice(0, 4);

        if (!latest.length) {
          noteOut.textContent = 'No public events in the last 90 days. The repositories are on the profile.';
          return;
        }

        latest.forEach(function (event) {
          rowsOut.appendChild(row(event));
        });

        noteOut.textContent = 'Newest first, one line per repository. Refreshes on every page load.';
      })
      .catch(function () {
        fail('GitHub did not answer');
      });
  })();

  /* ------------------------------------------------ certificate viewer */

  /* The Home certificate cards never load a document until View certificate
     is pressed. The dialog keeps the site's dark chrome around the original
     PDF, traps focus while it is open, restores focus on close, and clears the
     frame so nothing stays loaded in the background. */

  (function () {
    var viewer = document.getElementById('certViewer');
    if (!viewer) return;

    var frame = viewer.querySelector('[data-cert-viewer-frame]');
    var titleOut = viewer.querySelector('[data-cert-viewer-title]');
    var issuerOut = viewer.querySelector('[data-cert-viewer-issuer]');
    var metaOut = viewer.querySelector('[data-cert-viewer-meta]');
    var noOut = viewer.querySelector('[data-cert-viewer-no]');
    var linkOut = viewer.querySelector('[data-cert-viewer-link]');
    var closeButton = viewer.querySelector('[data-cert-viewer-close]');
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    var background = [
      document.querySelector('.site-head'),
      document.querySelector('main'),
      document.querySelector('.site-footer'),
      document.querySelector('.skip-link')
    ];
    var lastFocus = null;
    var closeTimer = 0;
    var isOpen = false;

    function setText(node, value) {
      if (node) node.textContent = value || '';
    }

    function setBackgroundInert(on) {
      background.forEach(function (element) {
        if (!element) return;
        if (on) element.setAttribute('inert', '');
        else element.removeAttribute('inert');
      });
    }

    function lockScroll() {
      var width = window.innerWidth - document.documentElement.clientWidth;
      document.documentElement.style.setProperty('--cert-scrollbar', Math.max(width, 0) + 'px');
      document.documentElement.classList.add('cert-viewer-open');
    }

    function unlockScroll() {
      document.documentElement.classList.remove('cert-viewer-open');
      document.documentElement.style.removeProperty('--cert-scrollbar');
    }

    function focusables() {
      return Array.prototype.slice.call(
        viewer.querySelectorAll('a[href], button:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])')
      );
    }

    function openViewer(trigger) {
      if (isOpen) return;
      isOpen = true;
      lastFocus = trigger || document.activeElement;

      var src = trigger.getAttribute('data-cert-src') || '';
      var title = trigger.getAttribute('data-cert-title') || 'Certificate';
      var issuer = trigger.getAttribute('data-cert-issuer') || '';
      var meta = trigger.getAttribute('data-cert-meta') || '';
      var no = trigger.getAttribute('data-cert-no') || '';

      setText(titleOut, title);
      setText(issuerOut, issuer);
      setText(metaOut, meta);
      setText(noOut, no);

      if (frame) {
        frame.title = title + ' — certificate document';
        frame.src = src;
      }
      if (linkOut) linkOut.href = src;

      window.clearTimeout(closeTimer);
      viewer.hidden = false;
      lockScroll();
      setBackgroundInert(true);
      window.requestAnimationFrame(function () {
        viewer.classList.add('is-open');
        /* The panel is visibility:hidden until the class lands. Wait for the
           style to flush before moving focus, or the button is still hidden
           to the focus algorithm. */
        window.requestAnimationFrame(function () {
          if (isOpen && closeButton) closeButton.focus({ preventScroll: true });
        });
      });
    }

    function closeViewer() {
      if (!isOpen) return;
      isOpen = false;

      viewer.classList.remove('is-open');
      unlockScroll();
      setBackgroundInert(false);

      function finish() {
        viewer.hidden = true;
        if (frame) frame.src = 'about:blank';
        if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
        lastFocus = null;
      }

      if (reduced.matches) {
        finish();
        return;
      }

      window.clearTimeout(closeTimer);
      closeTimer = window.setTimeout(finish, 260);
    }

    document.addEventListener('click', function (event) {
      var trigger = event.target && event.target.closest ? event.target.closest('[data-cert-open]') : null;
      if (!trigger) return;
      event.preventDefault();
      openViewer(trigger);
    });

    if (closeButton) closeButton.addEventListener('click', closeViewer);

    viewer.addEventListener('click', function (event) {
      if (event.target === viewer) closeViewer();
    });

    document.addEventListener('keydown', function (event) {
      if (!isOpen) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        closeViewer();
        return;
      }

      if (event.key !== 'Tab') return;

      var nodes = focusables();
      if (!nodes.length) return;

      var first = nodes[0];
      var last = nodes[nodes.length - 1];
      var active = document.activeElement;

      if (event.shiftKey && (active === first || !viewer.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !viewer.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    });
  })();
})();
