/* ============================================================================
   Certificates — floating gallery controller
   ----------------------------------------------------------------------------
   Loaded by index.html only, after site.js.

   Scope is exactly two nodes: #certificates (chapter 05) and the shared
   #certViewer dialog. What this file does:

   - builds every floating card from the data below (no card markup in the HTML)
   - selects a card: it comes forward, straightens and reveals its record
   - keeps the PDF hidden until View certificate is pressed, then lets site.js
     open the shared viewer (which loads the document on demand)
   - adds the viewer's download link and its loading hairline

   It never touches the shared reveal, scroll, theme or any other chapter.
   ========================================================================== */
(function () {
  'use strict';

  var section = document.getElementById('certificates');
  var stage = document.getElementById('certGallery');
  if (!section || !stage) return;

  var viewer = document.getElementById('certViewer');
  var statusOut = stage.querySelector('[data-cert-status]');
  var motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var hoverQuery = window.matchMedia('(hover: hover) and (pointer: fine)');

  /* ---------------------------------------------------------------- data -- */

  var ICONS = {
    shield: '<path d="M12 3 5 6v5.5c0 4.3 2.9 7.3 7 9.5 4.1-2.2 7-5.2 7-9.5V6l-7-3Z"/><path d="m9 12 2 2 4-4"/>',
    briefcase: '<rect x="3" y="7.5" width="18" height="12.5"/><path d="M8.5 7.5V5h7v2.5"/><path d="M3 12.5h18"/>',
    spark: '<path d="M12 3.5v3.6"/><path d="M12 16.9v3.6"/><path d="M3.5 12h3.6"/><path d="M16.9 12h3.6"/><path d="m6 6 2.5 2.5"/><path d="m15.5 15.5 2.5 2.5"/><path d="m18 6-2.5 2.5"/><path d="m8.5 15.5-2.5 2.5"/>',
    cap: '<path d="m3 9 9-4 9 4-9 4-9-4Z"/><path d="M7 11v4.6c2.8 1.6 7.2 1.6 10 0V11"/>'
  };

  var CERTIFICATES = [
    {
      no: '01',
      title: 'Thiranex Cyber Security Internship',
      issuer: 'Thiranex Skill Development & Future Tech',
      date: '04 Aug — 03 Sept 2026',
      ref: 'ID THX-AUG0426-563',
      category: 'Cybersecurity',
      icon: 'shield',
      desc: 'Certificate of achievement for successfully completing a Cyber Security internship.',
      pdf: 'assets/Thiranex_Certificate_Arka_Patra_THX-AUG0426-563.pdf',
      download: 'Thiranex-Certificate-Arka-Patra.pdf'
    },
    {
      no: '02',
      title: 'Deloitte Cyber Job Simulation',
      issuer: 'Deloitte · Forage',
      date: 'Jun — Jul 2026',
      ref: 'Cyber job simulation',
      category: 'Cybersecurity',
      icon: 'shield',
      desc: 'Security analysis, threat response and the way a consulting cyber team handles an incident.',
      pdf: 'assets/cert-deloitte-cyber.pdf',
      download: 'Deloitte-Cyber-Job-Simulation-Arka-Patra.pdf'
    },
    {
      no: '03',
      title: 'Partnering with AI in the Workplace',
      issuer: 'Datacom',
      date: 'Jul 2026',
      ref: 'Applied AI simulation',
      category: 'Professional Development',
      icon: 'spark',
      desc: 'Applied AI simulation on working alongside models without handing them the judgement.',
      pdf: 'assets/cert-datacom-ai-workplace.pdf',
      download: 'Datacom-AI-Workplace-Arka-Patra.pdf'
    },
    {
      no: '04',
      title: 'Career Readiness Job Simulation',
      issuer: 'National Urban League',
      date: 'Jul 2026',
      ref: 'Professional skills',
      category: 'Professional Development',
      icon: 'briefcase',
      desc: 'Professional skills for the first role — communication, structure and follow-through.',
      pdf: 'assets/cert-nul-career-readiness.pdf',
      download: 'National-Urban-League-Career-Readiness-Arka-Patra.pdf'
    },
    {
      no: '05',
      title: 'Interview Success Job Simulation',
      issuer: 'BCLP',
      date: 'Jul 2026',
      ref: 'Client interview practice',
      category: 'Professional Development',
      icon: 'briefcase',
      desc: 'Client interview practice with a professional-services team.',
      pdf: 'assets/cert-bclp-interview-success.pdf',
      download: 'BCLP-Interview-Success-Arka-Patra.pdf'
    },
    {
      no: '06',
      title: 'Malware Analysis & Cyber Forensics Training',
      issuer: 'MiraTech Solutions',
      date: '27 Jul — 07 Aug 2026',
      ref: '30 hours · GNIT, JIS Group',
      category: 'Training',
      icon: 'cap',
      desc: '30 hours on malware analysis techniques and cyber forensics for Arka Patra.',
      pdf: 'assets/cert-miratech-training.pdf',
      download: 'MiraTech-Training-Certificate-Arka-Patra.pdf'
    }
  ];

  /* -------------------------------------------------------------- build -- */

  function escapeText(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function iconMarkup(name) {
    return '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" ' +
      'stroke-width="1.4" focusable="false" aria-hidden="true">' + (ICONS[name] || ICONS.shield) + '</svg>';
  }

  function cardMarkup(item, index) {
    var dur = 8.4 + (index % 3) * 1.4;
    var delay = (index * -1.6).toFixed(1);
    var meta = escapeText(item.date + ' · ' + item.ref);
    var title = escapeText(item.title);

    return '<article class="cert-card certificate-card" data-slot="' + (index + 1) + '" ' +
      'style="--dur: ' + dur.toFixed(1) + 's; --delay: ' + delay + 's" ' +
      'aria-labelledby="certName' + index + '">' +
        '<div class="cert-card__float">' +
          '<div class="cert-card__sheet">' +
            '<button class="cert-card__select" type="button" aria-expanded="false" ' +
              'aria-controls="certMore' + index + '">' +
              '<span class="visually-hidden">Show details for ' + title + '</span>' +
            '</button>' +
            '<div class="cert-card__ident">' +
              '<span class="cert-card__no">' + item.no + '</span>' +
              '<span class="cert-card__cat">' + escapeText(item.category) + '</span>' +
            '</div>' +
            '<span class="cert-card__mark" aria-hidden="true">' + iconMarkup(item.icon) + '</span>' +
            '<h3 class="cert-card__name" id="certName' + index + '">' + title + '</h3>' +
            '<p class="cert-card__issuer">' + escapeText(item.issuer) + '</p>' +
            '<p class="cert-card__date">' + escapeText(item.date) + ' · ' + escapeText(item.ref) + '</p>' +
            '<div class="cert-card__more" id="certMore' + index + '">' +
              '<p class="cert-card__desc">' + escapeText(item.desc) + '</p>' +
              '<div class="cert-card__actions">' +
                '<a class="cert-card__download" href="' + item.pdf + '" download="' + item.download + '">' +
                  'Download <span aria-hidden="true">↓</span>' +
                '</a>' +
                '<button class="cert-card__close" type="button" data-cert-close>Back <span aria-hidden="true">✕</span></button>' +
              '</div>' +
            '</div>' +
            '<button class="cert-card__view" type="button" data-cert-open ' +
              'data-cert-no="' + item.no + '" ' +
              'data-cert-title="' + title + '" ' +
              'data-cert-issuer="' + escapeText(item.issuer) + '" ' +
              'data-cert-meta="' + meta + '" ' +
              'data-cert-src="' + item.pdf + '" ' +
              'data-cert-download="' + item.download + '">' +
              'View certificate <span aria-hidden="true">↗</span>' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</article>';
  }

  stage.insertAdjacentHTML('beforeend', CERTIFICATES.map(cardMarkup).join(''));

  var cards = Array.prototype.slice.call(stage.querySelectorAll('.cert-card')).map(function (el, index) {
    return {
      el: el,
      index: index,
      data: CERTIFICATES[index],
      select: el.querySelector('.cert-card__select')
    };
  });

  var current = -1;

  /* --------------------------------------------------------- selection -- */

  function setStatus(text) {
    if (statusOut) statusOut.textContent = text;
  }

  function activate(index) {
    if (index < 0 || index >= cards.length || index === current) return;

    if (current > -1) {
      cards[current].el.classList.remove('is-active');
      cards[current].select.setAttribute('aria-expanded', 'false');
    }

    current = index;
    cards[index].el.classList.add('is-active');
    cards[index].select.setAttribute('aria-expanded', 'true');
    stage.classList.add('is-focused');
    setStatus(cards[index].data.title + ' — ' + cards[index].data.issuer + '. Back returns the card.');
  }

  function deactivate(returnFocus) {
    if (current < 0) return;

    var card = cards[current];
    card.el.classList.remove('is-active');
    card.select.setAttribute('aria-expanded', 'false');
    stage.classList.remove('is-focused');
    current = -1;
    setStatus('Select a card to bring it forward.');

    if (returnFocus && card.select.focus) card.select.focus({ preventScroll: true });
  }

  function indexOf(node) {
    for (var i = 0; i < cards.length; i += 1) {
      if (cards[i].el === node) return i;
    }
    return -1;
  }

  stage.addEventListener('click', function (event) {
    if (stage.classList.contains('is-entering')) stage.classList.remove('is-entering');

    var target = event.target;
    if (!target || !target.closest) return;

    if (target.closest('[data-cert-close]')) {
      event.preventDefault();
      deactivate(true);
      return;
    }

    var open = target.closest('[data-cert-open]');
    if (open) {
      /* site.js opens the viewer from these attributes. Selecting the card
         first keeps the composition tidy when the dialog closes. */
      var openCard = open.closest('.cert-card');
      if (openCard) activate(indexOf(openCard));
      return;
    }

    var select = target.closest('.cert-card__select');
    if (select) {
      var card = select.closest('.cert-card');
      var index = indexOf(card);
      if (index === current) deactivate(true);
      else activate(index);
      return;
    }

    if (target === stage) deactivate(false);
  });

  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape' || current < 0) return;
    if (viewer && !viewer.hidden) return;
    deactivate(true);
  });

  /* ------------------------------------------------------------ tilt -- */

  if (hoverQuery.matches && !motionQuery.matches) {
    cards.forEach(function (card) {
      var sheet = card.el.querySelector('.cert-card__sheet');

      card.el.addEventListener('pointermove', function (event) {
        if (card.index === current) return;
        var box = sheet.getBoundingClientRect();
        if (!box.width || !box.height) return;

        var px = (event.clientX - box.left) / box.width - 0.5;
        var py = (event.clientY - box.top) / box.height - 0.5;

        sheet.style.setProperty('--tilt-y', (px * 9).toFixed(2) + 'deg');
        sheet.style.setProperty('--tilt-x', (-py * 9).toFixed(2) + 'deg');
      });

      card.el.addEventListener('pointerleave', function () {
        sheet.style.removeProperty('--tilt-x');
        sheet.style.removeProperty('--tilt-y');
      });
    });
  }

  /* ---------------------------------------------------------- entrance -- */

  if ('IntersectionObserver' in window) {
    var entrance = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i += 1) {
        if (!entries[i].isIntersecting) continue;
        stage.classList.add('is-entered', 'is-entering');
        window.setTimeout(function () { stage.classList.remove('is-entering'); }, 1700);
        entrance.disconnect();
        return;
      }
    }, { threshold: 0.05, rootMargin: '0px 0px -8% 0px' });

    entrance.observe(stage);
  } else {
    stage.classList.add('is-entered');
  }

  /* ------------------------------------------------------------ viewer -- */

  /* The dialog itself belongs to site.js. This layer only adds the download
     target and the loading hairline, and keeps the PDF untouched until the
     button is pressed. */
  if (viewer) {
    var frame = viewer.querySelector('[data-cert-viewer-frame]');
    var downloadOut = viewer.querySelector('[data-cert-viewer-download]');
    var loadingTimer = 0;

    function clearLoading() {
      viewer.classList.remove('is-loading');
      window.clearTimeout(loadingTimer);
    }

    document.addEventListener('click', function (event) {
      var trigger = event.target && event.target.closest ? event.target.closest('[data-cert-open]') : null;
      if (!trigger) return;

      var src = trigger.getAttribute('data-cert-src') || '';

      if (downloadOut && src) {
        downloadOut.href = src;
        if (trigger.getAttribute('data-cert-download')) {
          downloadOut.setAttribute('download', trigger.getAttribute('data-cert-download'));
        }
      }

      viewer.classList.add('is-loading');
      window.clearTimeout(loadingTimer);
      loadingTimer = window.setTimeout(clearLoading, 9000);
    }, true);

    if (frame) {
      frame.addEventListener('load', function () {
        var src = frame.getAttribute('src');
        if (src && src !== 'about:blank') clearLoading();
      });
    }

    if ('MutationObserver' in window) {
      new MutationObserver(function () {
        if (viewer.hidden) clearLoading();
      }).observe(viewer, { attributes: true, attributeFilter: ['hidden'] });
    }

    window.addEventListener('pagehide', clearLoading, { once: true });
  }
}());
