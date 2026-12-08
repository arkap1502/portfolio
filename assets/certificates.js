/* ============================================================================
   Certificates — Living Certificate Archive controller
   ----------------------------------------------------------------------------
   Loaded by index.html only, after site.js.

   Scope is exactly two nodes: #certificates (chapter 05) and #certViewer (that
   chapter's document dialog).

   What this file drives:
   - the chapter's entrance, via `.certificate-entered`
   - each card's clipped unfold, its row-staggered delay and its number count
   - the archive metadata line inside each card's foot
   - the viewer's hinge point, its loading hairline and image documents

   It never opens or closes the viewer, never loads a document early and never
   touches the shared reveal, scroll, theme or any other chapter. Without this
   script the chapter renders exactly as it does today.
   ========================================================================== */
(function () {
  'use strict';

  var section = document.getElementById('certificates');
  if (!section) return;

  var motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var cards = Array.prototype.slice.call(section.querySelectorAll('.certificate-card'));
  var list = section.querySelector('.cert-editorial__list');

  var observers = [];
  var timers = [];
  var frames = [];
  var active = false;

  function clearFrames() {
    for (var i = 0; i < frames.length; i += 1) window.cancelAnimationFrame(frames[i]);
    frames.length = 0;
  }

  function clearTimers() {
    for (var i = 0; i < timers.length; i += 1) window.clearTimeout(timers[i]);
    timers.length = 0;
  }

  /* ------------------------------------------------------------ teardown -- */

  /* Returns the chapter to the untouched resting state: every node keeps the
     content, classes and geometry it shipped with. */
  function stop() {
    if (!active) return;
    active = false;

    for (var i = 0; i < observers.length; i += 1) observers[i].disconnect();
    observers.length = 0;
    clearFrames();
    clearTimers();

    section.classList.remove('certificate-motion', 'certificate-entered');

    for (var c = 0; c < cards.length; c += 1) {
      cards[c].classList.remove('is-in', 'is-sending');
      cards[c].style.removeProperty('--cert-delay');

      var number = cards[c].querySelector('.cert-editorial__no');
      if (number && number.hasAttribute('data-cert-label')) {
        number.textContent = number.getAttribute('data-cert-label');
      }

      var frame = cards[c].querySelector('.cert-editorial__frame');
      if (frame && frame.parentNode) frame.parentNode.removeChild(frame);
    }

    if (list) list.classList.remove('cert-grid-lined');
  }

  /* --------------------------------------------------------------- typing -- */

  /* Cards that share a row unfold together, left to right, so the archive
     fills like a document being opened rather than a list fading in. */
  function rowIndex(card) {
    var top = Math.round(card.getBoundingClientRect().top);
    var index = 0;

    for (var i = 0; i < cards.length; i += 1) {
      if (cards[i] === card) break;
      if (Math.abs(Math.round(cards[i].getBoundingClientRect().top) - top) < 6) index += 1;
    }

    return Math.min(index, 2);
  }

  function countTo(node, delay) {
    var label = node.getAttribute('data-cert-label') || node.textContent;
    var digits = label.length;
    var target = parseInt(label, 10);
    if (isNaN(target)) return;

    var startedAt = 0;

    function frame(now) {
      if (motionQuery.matches) {
        node.textContent = label;
        return;
      }

      if (!startedAt) startedAt = now;
      var progress = Math.min((now - startedAt) / 520, 1);
      var eased = 1 - Math.pow(1 - progress, 3);

      node.textContent = String(Math.round(target * eased)).padStart(digits, '0');

      if (progress < 1) frames.push(window.requestAnimationFrame(frame));
      else node.textContent = label;
    }

    timers.push(window.setTimeout(function () {
      frames.push(window.requestAnimationFrame(frame));
    }, delay || 0));
  }

  /* ------------------------------------------------------------- frame ink -- */

  var SVG_NS = 'http://www.w3.org/2000/svg';

  /* One hairline rect per card, drawn on hover. Declared here rather than in
     the markup so the frame exists only while motion is being driven. */
  function addFrame(card) {
    if (card.querySelector('.cert-editorial__frame')) return;

    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'cert-editorial__frame');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');

    var rect = document.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', '0.5');
    rect.setAttribute('y', '0.5');
    rect.setAttribute('width', '99');
    rect.setAttribute('height', '99');
    rect.setAttribute('pathLength', '1');

    svg.appendChild(rect);
    card.appendChild(svg);
  }

  /* -------------------------------------------------------------- entrance -- */

  function begin() {
    if (active) return;
    if (motionQuery.matches || !('IntersectionObserver' in window)) return;

    for (var c = 0; c < cards.length; c += 1) {
      var card = cards[c];
      var number = card.querySelector('.cert-editorial__no');

      if (number) {
        if (!number.hasAttribute('data-cert-label')) {
          number.setAttribute('data-cert-label', number.textContent.trim());
        }

        var live = card.querySelector('.cert-editorial__format-live');
        if (live) {
          live.textContent = 'Archive ' + number.getAttribute('data-cert-label') +
            ' / ' + cards.length + ' · On file';
        }
      }

      addFrame(card);

      var paths = card.querySelectorAll('.certificate-icon svg path');
      for (var p = 0; p < paths.length; p += 1) {
        if (!paths[p].hasAttribute('pathLength')) paths[p].setAttribute('pathLength', '1');
      }
    }

    active = true;
    section.classList.add('certificate-motion');

    /* Commit the resting state before anything is allowed to animate, so the
       first frames of the chapter are never the end state. */
    void section.offsetWidth;

    var head = section.querySelector('.cert-editorial__head') || section;

    var enterObserver = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i += 1) {
        if (!entries[i].isIntersecting) continue;
        section.classList.add('certificate-entered');
        enterObserver.disconnect();
        return;
      }
    }, { rootMargin: '0px 0px -14% 0px', threshold: 0 });

    enterObserver.observe(head);
    observers.push(enterObserver);

    var revealObserver = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i += 1) {
        var entry = entries[i];
        if (!entry.isIntersecting) continue;

        var current = entry.target;
        revealObserver.unobserve(current);

        var row = rowIndex(current);
        current.style.setProperty('--cert-delay', row * 110 + 'ms');
        current.classList.add('is-in');

        if (list) list.classList.add('cert-grid-lined');

        var number = current.querySelector('.cert-editorial__no');
        if (number) countTo(number, 240 + row * 70);
      }
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.14 });

    for (var r = 0; r < cards.length; r += 1) revealObserver.observe(cards[r]);
    observers.push(revealObserver);

    function onMotionPreferenceChange() {
      if (motionQuery.matches) stop();
    }

    if (motionQuery.addEventListener) motionQuery.addEventListener('change', onMotionPreferenceChange);
    else if (motionQuery.addListener) motionQuery.addListener(onMotionPreferenceChange);
  }

  /* ------------------------------------------------------- document viewer -- */

  /* The viewer itself still belongs to site.js: it loads the frame only on
     demand, traps focus, locks the page and clears the frame on close. This
     layer only adds the unfold hinge, the loading hairline and image documents,
     and it resets itself when the dialog hides. */
  function initViewer() {
    var viewer = document.getElementById('certViewer');
    if (!viewer) return;

    var frame = viewer.querySelector('[data-cert-viewer-frame]');
    var image = viewer.querySelector('[data-cert-viewer-image]');
    var panel = viewer.querySelector('.cert-viewer__panel');
    var viewerTimers = [];
    var imagePattern = /\.(?:png|jpe?g|webp|gif|avif|svg)(?:[?#].*)?$/i;

    function clearLoading() {
      viewer.classList.remove('is-loading');
    }

    if (frame) {
      frame.addEventListener('load', function () {
        if (frame.getAttribute('src') && frame.getAttribute('src') !== 'about:blank') clearLoading();
      });
    }

    if (image) image.addEventListener('load', clearLoading);

    section.addEventListener('click', function (event) {
      var trigger = event.target && event.target.closest ? event.target.closest('[data-cert-open]') : null;
      if (!trigger) return;

      var src = trigger.getAttribute('data-cert-src') || '';
      var title = trigger.getAttribute('data-cert-title') || 'Certificate';
      var card = trigger.closest('.certificate-card');
      var isImage = imagePattern.test(src);

      viewer.classList.add('is-loading');
      viewerTimers.push(window.setTimeout(clearLoading, 9000));

      if (card) {
        card.classList.add('is-sending');
        viewerTimers.push(window.setTimeout(function () {
          card.classList.remove('is-sending');
        }, 820));
      }

      /* Image credentials share the viewer's document slot; the PDF frame is
         hidden for them and cleared again on close. */
      if (image) {
        if (isImage) {
          image.alt = title + ' — certificate document';
          image.hidden = false;
          image.src = src;
          viewer.setAttribute('data-cert-media', 'image');
        } else {
          image.hidden = true;
          image.removeAttribute('src');
          viewer.removeAttribute('data-cert-media');
        }
      }

      /* Hinge the unfolding sheet near the card that was pressed. The numbers
         are the viewer's own fixed geometry, so no layout is read here. */
      if (panel && card) {
        var vw = window.innerWidth;
        var vh = window.innerHeight;
        var pad = Math.min(Math.max(12, vw * 0.03), 40);
        var panelWidth = Math.min(1120, vw - pad * 2);
        var panelHeight = Math.min(vh * 0.92, vh * 0.72 + 150);
        var box = card.getBoundingClientRect();

        var x = ((box.left + box.width / 2) - (vw - panelWidth) / 2) / panelWidth * 100;
        var y = 50 + ((box.top + box.height / 2) - vh / 2) / panelHeight * 100;

        x = Math.min(92, Math.max(8, x));
        y = Math.min(88, Math.max(6, y));

        panel.style.transformOrigin = x.toFixed(2) + '% ' + y.toFixed(2) + '%';
      }
    }, false);

    var hideObserver = new MutationObserver(function () {
      if (!viewer.hidden) return;

      clearLoading();
      for (var i = 0; i < viewerTimers.length; i += 1) window.clearTimeout(viewerTimers[i]);
      viewerTimers.length = 0;

      if (image) {
        image.hidden = true;
        image.removeAttribute('src');
        image.removeAttribute('alt');
      }

      viewer.removeAttribute('data-cert-media');
      if (panel) panel.style.removeProperty('transform-origin');
    });

    hideObserver.observe(viewer, { attributes: true, attributeFilter: ['hidden'] });

    window.addEventListener('pagehide', function () {
      hideObserver.disconnect();
      for (var i = 0; i < viewerTimers.length; i += 1) window.clearTimeout(viewerTimers[i]);
      viewerTimers.length = 0;
    }, { once: true });
  }

  initViewer();
  begin();
  window.addEventListener('pagehide', stop, { once: true });
}());
