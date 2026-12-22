/* ==========================================================================
   ARKA PATRA — cinematic scroll layer

   One scroll listener, one requestAnimationFrame per frame. The layer reads
   scroll position and writes only custom properties and classes; the new
   stylesheet turns those values into masks, depth, horizontal storytelling
   and typography. It never changes layout, text, colours or interactions.

   Every horizontal value is a pure function of the element's position in the
   viewport: positive below the reading band, zero inside it, negative above.
   Scrolling down therefore brings layers in from opposite sides, and
   scrolling up returns them along the same path with no restart.

   The opening Hero, certificate click logic and all existing animation
   scripts are left alone.
   ========================================================================== */

(function () {
  'use strict';

  var root = document.documentElement;
  var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  if (!root || !motionQuery || motionQuery.matches) return;
  if (!window.__apMotion || !root.classList.contains('motion-ready') || root.classList.contains('motion-fallback')) return;

  var enabled = false;
  var queued = false;
  var frameId = 0;
  var scenes = [];
  var actors = [];
  var shots = [];
  var labelNodes = [];
  var stageNode = null;

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function ease(t) {
    return t * t * (3 - 2 * t);
  }

  function round(value, digits) {
    var base = Math.pow(10, digits || 0);
    return Math.round(value * base) / base;
  }

  function skipped(el) {
    if (!el || !el.closest) return true;
    return Boolean(el.closest('.pk-hero, .intro, .site-head, .mobile-menu, .cert-viewer'));
  }

  /* ------------------------------------------------------------ scenery -- */

  function readBackground(el) {
    var node = el;
    while (node && node.nodeType === 1) {
      var background = window.getComputedStyle(node).backgroundColor;
      if (background && background !== 'transparent' && background !== 'rgba(0, 0, 0, 0)') {
        return background;
      }
      node = node.parentElement;
    }
    return '#F2EEE6';
  }

  function sceneType(el) {
    if (el.classList.contains('site-footer')) return 'diag-left';
    if (el.id === 'about' || el.id === 'certificates' || el.id === 'technical-skills' ||
        el.id === 'journey' || el.classList.contains('cine-contact-page')) {
      return 'circle';
    }
    if (el.id === 'skills' || el.id === 'exploring' || el.id === 'studies') return 'diag-right';
    if (el.classList.contains('cine-section') && el.querySelector('#ledgerTitle')) return 'circle';
    return 'diag-left';
  }

  function setupScenes() {
    var selector = [
      '.home-flow > .cine-chapter',
      '.cine-page-hero',
      '.cine-section',
      '.about-hero',
      'main .section',
      '.cine-contact.cine-contact-page',
      '.site-footer.cine-footer'
    ].join(', ');

    var vh = window.innerHeight || root.clientHeight || 1;

    Array.prototype.forEach.call(document.querySelectorAll(selector), function (el) {
      if (el.closest('.pk-hero') || el.classList.contains('cine-scene')) return;

      el.classList.add('cine-scene');
      el.setAttribute('data-cine-scene', sceneType(el));
      el.style.setProperty('--cine-scene-bg', readBackground(el));

      var veil = document.createElement('span');
      veil.className = 'cine-scene__veil';
      veil.setAttribute('aria-hidden', 'true');
      el.appendChild(veil);

      var box = el.getBoundingClientRect();
      /* Anything already on screen at load opens without a mask, so page
         entry and anchors never hide the first view behind a sheet. */
      var done = box.top < vh * 0.92;
      var scene = { el: el, veil: veil, done: done, p: done ? 1 : 0 };

      el.style.setProperty('--cine-progress', done ? '1' : '0');
      if (!done) el.classList.add('is-scene-pending');
      scenes.push(scene);
    });
  }

  function paintScenes(vh) {
    var atBottom = (window.pageYOffset + vh) >= (root.scrollHeight - 2);

    scenes.forEach(function (scene) {
      if (scene.done) return;

      var box = scene.el.getBoundingClientRect();
      var raw = clamp((vh * 0.94 - box.top) / Math.max(vh * 0.4, 200), 0, 1);

      /* The last section may never reach the reading line on a tall screen;
         opening it at the bottom of the page keeps the footer uncovered. */
      if (atBottom && box.top < vh && box.bottom > 0) raw = 1;

      var p = ease(raw);

      if (Math.abs(p - scene.p) > 0.001) {
        scene.p = p;
        scene.el.style.setProperty('--cine-progress', p.toFixed(3));
      }

      if (p >= 0.999) {
        scene.done = true;
        scene.p = 1;
        scene.el.style.setProperty('--cine-progress', '1');
        scene.el.classList.remove('is-scene-pending');
      }
    });
  }

  /* ------------------------------------------------------------- actors -- */

  /* Positive if the element sits below the reading band, negative above it,
     and exactly zero inside it. Every value is therefore reversible and
     rests at the untouched design position while the element is being read. */
  /* Layout centre of an element in the viewport, read from layout offsets so
     no reveal, chapter-exit, tilt or scroll-driven transform can feed back
     into the measurement. Forward and reverse scroll therefore produce the
     same value at the same scroll position. */
  function layoutCenter(el) {
    var top = 0;
    var node = el;
    while (node && node.nodeType === 1) {
      top += node.offsetTop || 0;
      node = node.offsetParent;
    }
    return top - (window.pageYOffset || 0) + (el.offsetHeight || 0) * 0.5;
  }

  function readingOffset(center, vh) {
    var enter = clamp((vh * 0.9 - center) / (vh * 0.42), 0, 1);
    var leave = clamp((vh * 0.14 - center) / (vh * 0.26), 0, 1);
    return (1 - ease(enter)) - ease(leave);
  }

  function findActor(el) {
    for (var i = 0; i < actors.length; i += 1) {
      if (actors[i].el === el) return actors[i];
    }
    return null;
  }

  function addActor(el) {
    var actor = findActor(el);
    if (actor) return actor;

    actor = {
      el: el,
      x: 0,
      y: 0,
      dir: 0,
      amp: 0,
      mobile: false,
      wave: false,
      currentY: 0,
      lastX: null,
      lastY: null,
      lastHx: null,
      lastWave: null
    };
    actors.push(actor);
    return actor;
  }

  /* Vertical depth from the previous layer: headings drift a few pixels as
     they approach and leave the reading band. Font metrics stay as written. */
  function addDepth(selector, xFactor, yFactor) {
    Array.prototype.forEach.call(document.querySelectorAll(selector), function (el) {
      if (skipped(el)) return;
      el.classList.add('cine-depth');
      var actor = addActor(el);
      actor.x = xFactor || 0;
      actor.y = yFactor || 0;
    });
  }

  function setupDepth() {
    addDepth('[data-reveal="mask"], .work-feature__copy h2, .explore__title', 0, 7);

    /* Media frames and supporting surfaces carry the deeper layer. Foreground
       body copy is intentionally absent so it stays stable to read. */
    addDepth('.cine-project__media', 0, 10);
    addDepth('.cine-feature-shot', 0, 8);
    addDepth('.cine-study__shot', 0, 8);
    addDepth('.cine-about__frame', 0, 8);
    addDepth('.cine-about__media figcaption', 0, -4);
    addDepth('.about-hero__figure', 0, 8);
    addDepth('.form-panel', 0, 6);
    addDepth('.cine-footer__wordmark span', 0, 12);

    /* The existing About marquee line slides against scroll, clipped by its
       own overflow: hidden strip. */
    addDepth('.marquee p', 24, 0);
  }

  /* ------------------------------------------------- horizontal lanes ---- */

  /* A lane adds a horizontal direction and an amplitude in pixels. The
     amplitude is its layer speed: media travel furthest, headings next,
     paragraphs less, small labels least. Elements with `mobile: true` keep a
     reduced lane on phones; dense rows and fine labels stay still there. */
  function addLane(el, dir, amp, options) {
    if (skipped(el) || !dir || !amp) return;

    var actor = addActor(el);
    el.classList.add('cine-drift');
    actor.dir = dir;
    actor.amp = amp;
    actor.mobile = Boolean(options && options.mobile);
    if (options && options.wave) {
      actor.wave = true;
      el.classList.add('cine-wordwave');
    }
  }

  function lane(scope, selector, dir, amp, options) {
    if (!scope) return;
    Array.prototype.forEach.call(scope.querySelectorAll(selector), function (el, index) {
      var useDir = typeof dir === 'function' ? dir(index, el) : dir;
      var useAmp = typeof amp === 'function' ? amp(index, el) : amp;
      addLane(el, useDir, useAmp, options);
    });
  }

  /* ------------------------------------------------------------ lenses --- */

  /* Photographs get their own masking layer: a clip wipe from the leading
     edge, a small uniform scale and a slight dim, all zero inside the reading
     band. Proportions and framing stay exactly as designed. */
  function addShot(img, dir, amp, options) {
    if (!img || skipped(img)) return;
    for (var i = 0; i < shots.length; i += 1) {
      if (shots[i].el === img) return;
    }

    img.classList.add('cine-lens');
    shots.push({
      el: img,
      dir: dir,
      amp: amp,
      mobile: Boolean(options && options.mobile),
      lastClipR: null,
      lastClipL: null,
      lastScale: null,
      lastDim: null
    });
  }

  function setupLanes() {
    var seek = function (selector) { return document.querySelector(selector); };

    /* ------------------------------------------------ home — selected work */
    var work = document.getElementById('work');
    if (work) {
      lane(work, '.cine-chapter__head .cine-eyebrow', -1, 22);
      lane(work, '#workTitle', -1, 46, { mobile: true, wave: true });
      lane(work, '.cine-chapter__head .cine-lede', 1, 34, { mobile: true });

      Array.prototype.forEach.call(work.querySelectorAll('.cine-project'), function (card, index) {
        var mediaDir = index % 2 === 0 ? 1 : -1;
        var bodyDir = -mediaDir;

        addLane(card.querySelector('.cine-project__media'), mediaDir, 78, { mobile: true });
        addShot(card.querySelector('.cine-project__media img'), mediaDir, 16, { mobile: true });

        lane(card, '.cine-project__meta', bodyDir, 22);
        lane(card, '.cine-project__title', bodyDir, 38, { mobile: true });
        lane(card, '.cine-project__desc', -bodyDir, 28, { mobile: true });
        lane(card, '.cine-tags', bodyDir, 22);
        lane(card, '.cine-project__links', -bodyDir, 22);
      });

      lane(work, '.cine-work__note', -1, 22);
      lane(work, '.cine-work__foot .btn', 1, 26);
    }

    /* --------------------------------------------- home — about chapter */
    var aboutChapter = document.getElementById('about');
    if (aboutChapter && aboutChapter.classList.contains('cine-chapter')) {
      addLane(aboutChapter.querySelector('.cine-about__media'), -1, 58, { mobile: true });
      addShot(aboutChapter.querySelector('.cine-about__frame img'), -1, 15, { mobile: true });
      lane(aboutChapter, '.cine-about__copy > .cine-eyebrow', 1, 22);
      lane(aboutChapter, '#aboutChapterTitle', 1, 46, { mobile: true, wave: true });
      lane(aboutChapter, '.cine-about__copy > p[data-reveal]', function (index) {
        return index % 2 ? 1 : -1;
      }, 32, { mobile: true });
      lane(aboutChapter, '.cine-facts > div', 1, 20);
      lane(aboutChapter, '.cine-about__copy > .cine-project__links', -1, 24);
    }

    /* -------------------------------------------------- home — skills */
    var skills = document.getElementById('skills');
    if (skills) {
      lane(skills, '.cine-eyebrow', -1, 22);
      lane(skills, '#skillsTitle', -1, 46, { mobile: true, wave: true });
      lane(skills, '.cine-lede', 1, 34, { mobile: true });
      lane(skills, '.cine-skill-group', function (index) { return index % 2 ? 1 : -1; }, 34, { mobile: true });
      lane(skills, '.cine-readout', 1, 24);
    }

    /* ----------------------------------------------- home — experience */
    var experience = document.getElementById('experience');
    if (experience) {
      lane(experience, '.cine-eyebrow', 1, 22);
      lane(experience, '#experienceTitle', 1, 46, { mobile: true, wave: true });
      lane(experience, '.cine-lede', -1, 34, { mobile: true });
      lane(experience, '.cine-timeline__item', function (index) { return index % 2 ? 1 : -1; }, 32);
    }

    /* --------------------------------------------- home — certificates */
    var certs = document.getElementById('certificates');
    if (certs) {
      lane(certs, '.cert-gallery__head .cine-eyebrow', -1, 22);
      lane(certs, '#certTitle', -1, 46, { mobile: true, wave: true });
      lane(certs, '.cert-gallery__intro', 1, 34, { mobile: true });
      lane(certs, '.cert-gallery__note', 1, 22);
    }

    /* --------------------------------------------------- about page ----- */
    var aboutHero = seek('.about-hero');
    if (aboutHero) {
      lane(aboutHero, '#aboutTitle', -1, 46, { mobile: true, wave: true });
      lane(aboutHero, '.about-hero__intro', 1, 34, { mobile: true });
      lane(aboutHero, '.btn', -1, 24);
      addLane(aboutHero.querySelector('.about-hero__figure'), 1, 56, { mobile: true });
      addShot(aboutHero.querySelector('.about-hero__photo img'), 1, 14, { mobile: true });
    }

    var profile = document.getElementById('profile');
    if (profile) {
      lane(profile, '.section-label', -1, 22);
      lane(profile, '#profileTitle', -1, 46, { mobile: true, wave: true });
      lane(profile, '.profile-grid__bio > p', 1, 32, { mobile: true });
      lane(profile, '.profile-facts__row', -1, 20);
      lane(profile, '.two-col-ledger', 1, 40, { mobile: true });
    }

    var tech = document.getElementById('technical-skills');
    if (tech) {
      lane(tech, '.section-label', 1, 22);
      lane(tech, '#techTitle', 1, 46, { mobile: true, wave: true });
      lane(tech, '.section-line', -1, 32, { mobile: true });
      lane(tech, '.tech-ledger .ledger__head', 1, 18);
      lane(tech, '.tech-ledger .ledger__row', function (index) { return index % 2 ? -1 : 1; }, 28);
    }

    var exploring = document.getElementById('exploring');
    if (exploring) {
      lane(exploring, '.section-label', -1, 22);
      lane(exploring, '#exploringTitle', -1, 46, { mobile: true, wave: true });
      lane(exploring, '.section-line', 1, 32, { mobile: true });
      lane(exploring, '.explore__card', function (index) { return index % 2 ? 1 : -1; }, 36, { mobile: true });
    }

    var journey = document.getElementById('journey');
    if (journey) {
      lane(journey, '.section-label', 1, 22);
      lane(journey, '#journeyTitle', 1, 46, { mobile: true, wave: true });
      lane(journey, '.timeline__item', function (index) { return index % 2 ? 1 : -1; }, 28);
    }

    /* ------------------------------------------------- projects page ---- */
    var pageHero = seek('.cine-page-hero');
    if (pageHero) {
      lane(pageHero, '.cine-eyebrow', -1, 22);
      lane(pageHero, '#workTitle', -1, 48, { mobile: true, wave: true });
      lane(pageHero, '.cine-lede', 1, 34, { mobile: true });
      lane(pageHero, '.cine-page-hero__meta', 1, 24);
    }

    var feature = seek('.work-feature');
    if (feature) {
      addLane(feature.querySelector('.cine-feature-shot'), 1, 78, { mobile: true });
      addShot(feature.querySelector('.cine-feature-shot img'), 1, 16, { mobile: true });
      lane(feature, '.section-label', -1, 22);
      lane(feature, 'h2', -1, 44, { mobile: true });
      lane(feature, '.work-feature__copy > p:not(.section-label)', 1, 32, { mobile: true });
      lane(feature, '.chip-row', -1, 22);
      lane(feature, '.work-feature__actions', -1, 24);
    }

    var ledgerTitle = document.getElementById('ledgerTitle');
    if (ledgerTitle) {
      var ledgerSection = ledgerTitle.closest('.cine-section') || document;
      lane(ledgerSection, '.cine-eyebrow', -1, 22);
      lane(ledgerSection, '#ledgerTitle', -1, 44, { mobile: true, wave: true });
      lane(ledgerSection, '.ledger__head', 1, 18);
      lane(ledgerSection, '.work-ledger .ledger__row', function (index) { return index % 2 ? 1 : -1; }, 32);
      lane(ledgerSection, '.ledger__disclosure', 1, 24, { mobile: true });
    }

    var studiesTitle = document.getElementById('studiesTitle');
    if (studiesTitle) {
      var studies = studiesTitle.closest('.cine-section') || document;
      lane(studies, '.cine-eyebrow', 1, 22);
      lane(studies, '#studiesTitle', 1, 44, { mobile: true, wave: true });
      lane(studies, '.section-line', -1, 32, { mobile: true });
      lane(studies, '.studies__tabs', 1, 24);
      lane(studies, '.arch', -1, 36, { mobile: true });
      lane(studies, '.cine-study__shot', 1, 52, { mobile: true });
      Array.prototype.forEach.call(studies.querySelectorAll('.cine-study__shot img'), function (img) {
        addShot(img, 1, 14, { mobile: true });
      });
    }

    /* -------------------------------------------------- contact page ---- */
    var contact = seek('.cine-contact-page');
    if (contact) {
      lane(contact, '.cine-eyebrow', -1, 22);
      lane(contact, '.cine-contact__title', -1, 48, { mobile: true, wave: true });
      lane(contact, '.cine-contact__intro', 1, 34, { mobile: true });
      lane(contact, '.contact-status', 1, 22);
      lane(contact, '.contact-mail', 1, 30, { mobile: true });
      lane(contact, '.link-ledger a', function (index) { return index % 2 ? 1 : -1; }, 24);
      lane(contact, '.form-panel', 1, 56, { mobile: true });
    }

    /* ---------------------------------------------------------- footer -- */
    lane(document, '.cine-footer__top .label', -1, 22);
    lane(document, '.cine-footer__cta', 1, 32, { mobile: true });
    lane(document, '.site-footer__grid .site-footer__brand', -1, 28);
    lane(document, '.site-footer__grid .site-footer__col', function (index) { return index % 2 ? 1 : -1; }, 26);
    lane(document, '.cine-footer__wordmark span', -1, 46, { mobile: true });
    lane(document, '.site-footer__base .wrap', 1, 20);
  }

  function paintActors(vh, scale, vw) {
    var allowDepth = vw > 760;
    var cap = vw * 0.072;

    actors.forEach(function (item) {
      var box = item.el.getBoundingClientRect();
      if (!box.width && !box.height) return;

      var offset = readingOffset(layoutCenter(item.el), vh);

      /* Vertical depth stays on desktop and tablet; phones keep the lighter
         horizontal version and skip the extra drift. */
      var x = allowDepth && item.x ? round(offset * item.x * scale, 1) : 0;
      var y = allowDepth && item.y ? round(offset * item.y * scale, 1) : 0;

      var hx = 0;
      var wave = 0;

      if (item.dir) {
        var active = item.mobile || vw > 760;
        if (active) {
          var amp = Math.min(item.amp * scale, cap);
          hx = round(offset * item.dir * amp, 1);
          if (item.wave && allowDepth) wave = round(offset * item.dir * amp * 0.065, 2);
        }
      }

      if (x !== item.lastX) {
        item.lastX = x;
        item.el.style.setProperty('--cine-x', x + 'px');
      }
      if (y !== item.lastY) {
        item.lastY = y;
        item.el.style.setProperty('--cine-y', y + 'px');
      }
      if (hx !== item.lastHx) {
        item.lastHx = hx;
        item.el.style.setProperty('--cine-hx', hx + 'px');
      }
      if (item.wave && wave !== item.lastWave) {
        item.lastWave = wave;
        item.el.style.setProperty('--cine-wave', wave + 'px');
      }
    });
  }

  function paintShots(vh, scale, vw) {
    shots.forEach(function (item) {
      var box = item.el.getBoundingClientRect();
      if (!box.width && !box.height) return;

      var active = item.mobile || vw > 760;
      var offset = active ? readingOffset(layoutCenter(item.el), vh) : 0;
      var magnitude = Math.abs(offset);

      /* Wipe width is a percentage of the image box, so the mask works at
         every size. The scale is uniform, so proportions never distort. */
      var wipe = item.amp * (scale < 1 ? 0.55 : 1);
      var pct = round(magnitude * wipe, 2);
      var sideRight = offset * item.dir >= 0;
      var clipRight = sideRight ? pct : 0;
      var clipLeft = sideRight ? 0 : pct;
      var imgScale = round(1 + magnitude * 0.06 * scale, 4);
      var dim = round(magnitude * (vw <= 760 ? 0.12 : 0.25), 3);

      if (clipRight !== item.lastClipR) {
        item.lastClipR = clipRight;
        item.el.style.setProperty('--cine-clip-r', clipRight + '%');
      }
      if (clipLeft !== item.lastClipL) {
        item.lastClipL = clipLeft;
        item.el.style.setProperty('--cine-clip-l', clipLeft + '%');
      }
      if (imgScale !== item.lastScale) {
        item.lastScale = imgScale;
        item.el.style.setProperty('--cine-s', String(imgScale));
      }
      if (dim !== item.lastDim) {
        item.lastDim = dim;
        item.el.style.setProperty('--cine-dim', String(dim));
      }
    });
  }

  /* ------------------------------------------------------- label tracking -- */

  function setupLabels() {
    Array.prototype.forEach.call(document.querySelectorAll('.cine-eyebrow, .section-label'), function (el) {
      if (skipped(el)) return;

      var base = window.getComputedStyle(el).letterSpacing;
      var value = parseFloat(base);
      el.classList.add('cine-scroll-label');
      el.style.setProperty('--cine-ls-base', isFinite(value) ? value.toFixed(2) + 'px' : base);
      labelNodes.push({ el: el, last: null });
    });
  }

  function paintLabels(vh, scale) {
    labelNodes.forEach(function (item) {
      var box = item.el.getBoundingClientRect();
      if (!box.width && !box.height) return;

      var offset = readingOffset(layoutCenter(item.el), vh);
      var track = round(offset * scale, 2);

      if (track === item.last) return;
      item.last = track;
      item.el.style.setProperty('--cine-track', String(track));
    });
  }

  /* ------------------------------------------------- certificate stage ---- */

  /* Cards drift apart to alternate sides while entering and leaving, then
     converge to their original floating fan inside the reading band. Card
     position, click-to-front and the viewer stay exactly as built. */
  function setupStage() {
    var el = document.querySelector('.cert-gallery__stage');
    if (!el) return;
    el.classList.add('cine-stage');

    var cards = Array.prototype.slice.call(el.querySelectorAll('.cert-card')).map(function (card, index) {
      return {
        el: card,
        dir: index % 2 ? 1 : -1,
        amp: 16 + (index % 3) * 6,
        last: null
      };
    });

    stageNode = { el: el, last: null, cards: cards };
  }

  function paintStage(vh, scale, vw) {
    if (!stageNode) return;

    var box = stageNode.el.getBoundingClientRect();
    if (!box.width && !box.height) return;

    var offset = readingOffset(layoutCenter(stageNode.el), vh);
    var shift = round(offset * scale, 2);

    if (shift !== stageNode.last) {
      stageNode.last = shift;
      stageNode.el.style.setProperty('--cine-stage-shift', String(shift));
    }

    var cap = vw * 0.045;
    stageNode.cards.forEach(function (card) {
      var hx = round(offset * card.dir * Math.min(card.amp * scale, cap), 1);
      if (hx === card.last) return;
      card.last = hx;
      card.el.style.setProperty('--cine-card-hx', hx + 'px');
    });
  }

  /* ---------------------------------------------------- entrance staging -- */

  /* These delays only change when already-existing reveals start; they do not
     add elements or alter layout. On phones each sequence is shorter. */
  function setDelay(node, ms) {
    if (!node || !node.hasAttribute('data-reveal')) return;
    node.style.setProperty('--reveal-delay', Math.round(ms) + 'ms');
  }

  function stageProjects() {
    var compact = (window.innerWidth || root.clientWidth) <= 760;
    var steps = compact ? [50, 90, 140, 180, 220] : [110, 180, 270, 350, 430];
    var parts = ['.cine-project__meta', '.cine-project__title', '.cine-project__desc', '.cine-tags', '.cine-project__links'];

    Array.prototype.forEach.call(document.querySelectorAll('.cine-project'), function (card) {
      parts.forEach(function (selector, index) {
        setDelay(card.querySelector(selector), steps[index]);
      });
    });
  }

  function stageAboutChapter() {
    var copy = document.querySelector('.cine-about__copy');
    if (!copy) return;

    var compact = (window.innerWidth || root.clientWidth) <= 760;
    var base = compact ? 70 : 120;
    var step = compact ? 45 : 70;
    var ceiling = compact ? 360 : 620;
    var order = 0;

    setDelay(copy.querySelector('.cine-eyebrow__num[data-reveal]'), compact ? 20 : 40);

    Array.prototype.forEach.call(copy.children, function (child) {
      if (child.hasAttribute('data-reveal')) {
        setDelay(child, Math.min(base + order * step, ceiling));
        order += 1;
        return;
      }

      if (!child.hasAttribute('data-stagger')) return;

      Array.prototype.forEach.call(child.querySelectorAll('[data-reveal]'), function (row, index) {
        setDelay(row, Math.min(base + order * step + index * (compact ? 40 : 60), ceiling));
      });
      order += 1;
    });
  }

  function stageContact() {
    var page = document.querySelector('.cine-contact-page');
    if (!page) return;

    var compact = (window.innerWidth || root.clientWidth) <= 760;
    var scale = compact ? 0.6 : 1;
    var plan = [
      [page.querySelector('.cine-eyebrow__num[data-reveal]'), 30],
      [page.querySelector('.contact-status'), 250],
      [page.querySelector('.contact-mail'), 310]
    ];

    setDelay(page.querySelector('.cine-contact__title'), 100 * scale);
    setDelay(page.querySelector('.cine-contact__intro'), 190 * scale);
    plan.forEach(function (entry) { setDelay(entry[0], entry[1] * scale); });

    Array.prototype.forEach.call(page.querySelectorAll('.link-ledger a[data-reveal]'), function (row, index) {
      setDelay(row, (370 + index * 70) * scale);
    });

    setDelay(page.querySelector('.form-panel'), 220 * scale);
  }

  function stageSequences() {
    stageProjects();
    stageAboutChapter();
    stageContact();
  }

  /* ------------------------------------------------------------- frames -- */

  function paint() {
    queued = false;
    if (!enabled || document.hidden) return;

    var vh = window.innerHeight || root.clientHeight || 1;
    var vw = window.innerWidth || root.clientWidth || 1024;
    var scale = vw <= 760 ? 0.3 : vw <= 1023 ? 0.65 : 1;

    try {
      paintScenes(vh);
      paintActors(vh, scale, vw);
      paintShots(vh, scale, vw);
      paintStage(vh, scale, vw);

      /* Letter tracking is a tablet and desktop detail. */
      if (vw > 760) paintLabels(vh, scale);
    } catch (error) {
      standDown();
    }
  }

  function queue() {
    if (!enabled || queued) return;
    queued = true;
    frameId = window.requestAnimationFrame(paint);
  }

  function resetReadings() {
    actors.forEach(function (item) {
      item.lastX = null;
      item.lastY = null;
      item.lastHx = null;
      item.lastWave = null;
    });
    shots.forEach(function (item) {
      item.lastClipR = null;
      item.lastClipL = null;
      item.lastScale = null;
      item.lastDim = null;
    });
    labelNodes.forEach(function (item) { item.last = null; });
    if (stageNode) {
      stageNode.last = null;
      stageNode.cards.forEach(function (card) { card.last = null; });
    }
  }

  function onResize() {
    resetReadings();
    queue();
  }

  function onVisibility() {
    if (!document.hidden) queue();
  }

  function standDown() {
    if (!enabled) return;
    enabled = false;

    if (frameId) {
      window.cancelAnimationFrame(frameId);
      frameId = 0;
    }

    window.removeEventListener('scroll', queue);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
    window.removeEventListener('pageshow', onResize);
    window.removeEventListener('load', onResize);
    document.removeEventListener('visibilitychange', onVisibility);

    root.classList.remove('cine-scroll-ready');

    scenes.forEach(function (scene) {
      scene.el.classList.remove('is-scene-pending');
      scene.el.style.removeProperty('--cine-progress');
      if (scene.veil && scene.veil.parentNode) scene.veil.parentNode.removeChild(scene.veil);
    });
    actors.forEach(function (item) {
      item.el.style.removeProperty('--cine-x');
      item.el.style.removeProperty('--cine-y');
      item.el.style.removeProperty('--cine-hx');
      item.el.style.removeProperty('--cine-wave');
    });
    shots.forEach(function (item) {
      item.el.style.removeProperty('--cine-clip-r');
      item.el.style.removeProperty('--cine-clip-l');
      item.el.style.removeProperty('--cine-s');
      item.el.style.removeProperty('--cine-dim');
    });
    labelNodes.forEach(function (item) {
      item.el.style.removeProperty('--cine-track');
    });
    if (stageNode) {
      stageNode.el.style.removeProperty('--cine-stage-shift');
      stageNode.cards.forEach(function (card) {
        card.el.style.removeProperty('--cine-card-hx');
      });
    }
  }

  /* --------------------------------------------------------------- init -- */

  function init() {
    if (enabled) return;

    setupScenes();
    setupDepth();
    setupLanes();
    setupLabels();
    setupStage();
    stageSequences();

    enabled = true;
    root.classList.add('cine-scroll-ready');

    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('orientationchange', onResize, { passive: true });
    window.addEventListener('pageshow', onResize);
    window.addEventListener('load', onResize);
    document.addEventListener('visibilitychange', onVisibility);

    if (motionQuery.addEventListener) {
      motionQuery.addEventListener('change', function () {
        if (motionQuery.matches) standDown();
      });
    }

    queue();
  }

  init();
})();
