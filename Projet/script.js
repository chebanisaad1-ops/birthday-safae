/* ==========================================================================
   For Safae · A Birthday Journey
   Vanilla JavaScript · no dependencies, no build step
   ========================================================================== */
(() => {
  'use strict';

  /* ------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------ */
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const rand = (min, max) => Math.random() * (max - min) + min;
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)');
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);

  const pad2 = (value) => String(value).padStart(2, '0');
  const formatTime = (seconds) => {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const whole = Math.floor(seconds);
    return `${Math.floor(whole / 60)}:${pad2(whole % 60)}`;
  };

  /* ------------------------------------------------------------------------
     Toast
     ------------------------------------------------------------------------ */
  const toastEl = $('#toast');
  let toastTimer = 0;

  function showToast(message, duration = 3800) {
    if (!toastEl) return;
    window.clearTimeout(toastTimer);
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    toastTimer = window.setTimeout(() => {
      toastEl.classList.remove('is-visible');
    }, duration);
  }

  /* ------------------------------------------------------------------------
     Scene controller
     ------------------------------------------------------------------------ */
  const SCENE_IDS = ['welcome', 'childhood', 'growing', 'adult', 'wish', 'finale'];
  const scenes = {};
  SCENE_IDS.forEach((id) => {
    const el = document.getElementById(id);
    if (el) scenes[id] = el;
  });
  const sceneHooks = {};

  const topbar = $('#topbar');
  let currentScene = document.body.dataset.scene || 'welcome';
  let navigating = false;
  let sceneTimer = 0;

  function updateTopbar(sceneId) {
    if (!topbar) return;
    const dark = ['growing', 'wish', 'finale'].includes(sceneId);
    topbar.classList.toggle('is-dark', dark);
  }

  function showTopbar() {
    if (!topbar) return;
    topbar.classList.remove('is-hidden');
    topbar.removeAttribute('inert');
    topbar.removeAttribute('aria-hidden');
    if ('inert' in topbar) topbar.inert = false;
  }

  function resetScroll() {
    const rootStyle = document.documentElement.style;
    const previous = rootStyle.scrollBehavior;
    rootStyle.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
    rootStyle.scrollBehavior = previous;
  }

  function focusHeading(sceneEl) {
    if (!sceneEl) return;
    const target = $('[data-autofocus]', sceneEl);
    if (target) {
      try {
        target.focus({ preventScroll: true });
      } catch (error) {
        target.focus();
      }
    }
  }

  function enterScene(nextId) {
    if (navigating || nextId === currentScene || !scenes[nextId] || !scenes[currentScene]) return;

    navigating = true;
    window.clearTimeout(sceneTimer);

    const fromId = currentScene;
    const fromEl = scenes[fromId];
    const toEl = scenes[nextId];

    if (sceneHooks[fromId] && typeof sceneHooks[fromId].leave === 'function') {
      try {
        sceneHooks[fromId].leave();
      } catch (error) {
        console.error(error);
      }
    }

    fromEl.classList.remove('is-entering');
    fromEl.classList.add('is-leaving');

    const switchNow = () => {
      fromEl.hidden = true;
      fromEl.classList.remove('is-leaving');

      const reduced = reduceMotion.matches;
      toEl.hidden = false;
      if (!reduced) toEl.classList.add('is-entering');

      currentScene = nextId;
      document.body.dataset.scene = nextId;
      resetScroll();
      updateTopbar(nextId);

      if (sceneHooks[nextId] && typeof sceneHooks[nextId].enter === 'function') {
        try {
          sceneHooks[nextId].enter(fromId);
        } catch (error) {
          console.error(error);
        }
      }

      focusHeading(toEl);
    };

    if (reduceMotion.matches) {
      switchNow();
      navigating = false;
      return;
    }

    sceneTimer = window.setTimeout(() => {
      switchNow();
      sceneTimer = window.setTimeout(() => {
        const active = scenes[currentScene];
        if (active) active.classList.remove('is-entering');
        navigating = false;
      }, 930);
    }, 460);
  }

  /* ------------------------------------------------------------------------
     Background music controller
     ------------------------------------------------------------------------ */
  const music = (() => {
    const audio = $('#bg-music');
    const dock = $('#music-dock');
    const toggleBtn = $('#music-toggle');
    const muteBtn = $('#mute-toggle');
    const volumeSlider = $('#volume-slider');
    const labelEl = $('#music-label');
    const titleEl = $('#music-title');

    if (!audio || !dock || !toggleBtn || !muteBtn || !volumeSlider) {
      return {
        begin() {},
        toggle() {}
      };
    }

    const FADE_IN_MS = 1400;
    let preferredVolume = clamp(Number(volumeSlider.value) / 100, 0, 1);
    if (!Number.isFinite(preferredVolume)) preferredVolume = 0.65;

    let started = false;
    let userPaused = true;
    let suspended = false;
    let unavailable = false;
    let unavailableNotified = false;
    let fadeFrame = 0;
    let suspendTimer = 0;

    function cancelFade() {
      if (fadeFrame) {
        window.cancelAnimationFrame(fadeFrame);
        fadeFrame = 0;
      }
    }

    function fadeTo(target, duration, onDone) {
      cancelFade();
      const destination = clamp(target, 0, 1);

      if (reduceMotion.matches || duration <= 0) {
        audio.volume = destination;
        if (typeof onDone === 'function') onDone();
        return;
      }

      const startVolume = audio.volume;
      const startTime = performance.now();

      const step = (now) => {
        const progress = clamp((now - startTime) / duration, 0, 1);
        const eased = 1 - Math.pow(1 - progress, 2);
        audio.volume = clamp(startVolume + (destination - startVolume) * eased, 0, 1);
        if (progress < 1) {
          fadeFrame = window.requestAnimationFrame(step);
        } else {
          fadeFrame = 0;
          if (typeof onDone === 'function') onDone();
        }
      };

      fadeFrame = window.requestAnimationFrame(step);
    }

    function updateFill() {
      const value = Math.round(preferredVolume * 100);
      volumeSlider.style.setProperty('--fill', `${value}%`);
    }

    function updateDock() {
      const playing = started && !unavailable && !suspended && !audio.paused;

      dock.classList.toggle('is-playing', playing);
      dock.classList.toggle('is-muted', audio.muted);
      dock.classList.toggle('is-suspended', suspended);
      dock.classList.toggle('is-unavailable', unavailable);

      toggleBtn.disabled = unavailable || suspended || !started;
      muteBtn.disabled = unavailable;
      volumeSlider.disabled = unavailable;

      toggleBtn.setAttribute('aria-pressed', String(playing));
      toggleBtn.setAttribute('aria-label', playing ? 'Pause music' : 'Play music');
      muteBtn.setAttribute('aria-pressed', String(audio.muted));
      muteBtn.setAttribute('aria-label', audio.muted ? 'Unmute music' : 'Mute music');

      if (unavailable) {
        labelEl.textContent = 'Silent mode';
      } else if (suspended) {
        labelEl.textContent = 'Paused for the surprise';
      } else if (playing) {
        labelEl.textContent = 'Now playing';
      } else if (started) {
        labelEl.textContent = 'Music paused';
      } else {
        labelEl.textContent = 'Now playing';
      }

      if (titleEl && !unavailable) titleEl.textContent = 'Happy Birthday';
    }

    function markUnavailable(notify) {
      if (unavailable) return;
      unavailable = true;
      cancelFade();
      window.clearTimeout(suspendTimer);
      try {
        audio.pause();
      } catch (error) {
        /* ignore */
      }
      updateDock();

      if (started) {
        if (!unavailableNotified) {
          unavailableNotified = true;
          showToast('The birthday song could not be loaded — your journey still plays without it. ❤️', 5200);
        }
      } else if (!notify) {
        unavailableNotified = false;
      }
    }

    function handlePlayError(error) {
      if (!error || error.name === 'AbortError') return;
      if (error.name === 'NotAllowedError') {
        userPaused = true;
        updateDock();
        showToast('Tap the play button beside “Happy Birthday” to start the music.', 4200);
        return;
      }
      markUnavailable(true);
    }

    function beginPlay(fromVolume, duration) {
      if (unavailable || !started || suspended) return;

      cancelFade();
      audio.volume = clamp(fromVolume, 0, 1);

      let promise;
      try {
        promise = audio.play();
      } catch (error) {
        handlePlayError(error);
        return;
      }

      updateDock();

      if (promise && typeof promise.then === 'function') {
        promise
          .then(() => {
            if (!audio.paused && !suspended && !unavailable) {
              fadeTo(preferredVolume, duration);
            }
          })
          .catch(handlePlayError);
      } else if (!audio.paused) {
        fadeTo(preferredVolume, duration);
      }
    }

    function begin() {
      if (started) return;
      started = true;
      userPaused = false;

      if (unavailable) {
        updateDock();
        if (!unavailableNotified) {
          unavailableNotified = true;
          showToast('The birthday song could not be loaded — your journey still plays without it. ❤️', 5200);
        }
        return;
      }

      beginPlay(0, FADE_IN_MS);
    }

    function pauseMusic() {
      if (unavailable) return;
      cancelFade();
      window.clearTimeout(suspendTimer);
      audio.pause();
      updateDock();
    }

    function toggle() {
      if (unavailable) return;

      if (suspended) {
        showToast('Music will come back after your surprise. ❤️', 2600);
        return;
      }

      if (audio.paused) {
        userPaused = false;
        const from = audio.volume > 0.06 ? audio.volume : 0.06;
        beginPlay(from, 900);
      } else {
        userPaused = true;
        pauseMusic();
      }
    }



    toggleBtn.addEventListener('click', toggle);

    muteBtn.addEventListener('click', () => {
      if (unavailable) return;
      audio.muted = !audio.muted;
      updateDock();
    });

    volumeSlider.addEventListener('input', () => {
      preferredVolume = clamp(Number(volumeSlider.value) / 100, 0, 1);
      updateFill();
      if (unavailable) return;
      cancelFade();
      window.clearTimeout(suspendTimer);
      audio.volume = preferredVolume;
      if (suspended && !audio.paused) {
        suspendTimer = window.setTimeout(() => {
          if (suspended && !audio.paused) audio.pause();
        }, 60);
      }
      updateDock();
    });

    audio.addEventListener('play', updateDock);
    audio.addEventListener('pause', updateDock);
    audio.addEventListener('playing', updateDock);
    audio.addEventListener('volumechange', updateDock);
    audio.addEventListener('error', () => markUnavailable(true));

    updateFill();
    if (audio.error) {
      unavailable = true;
    }
    updateDock();

    return { begin, toggle };
  })();

  /* ------------------------------------------------------------------------
     Photo galleries (childhood + adult)
     Every image in images/childhood and images/adult is listed in photos.js
     (generated by tools/sync-photos.mjs) and rendered into the gallery below.
     ------------------------------------------------------------------------ */
  const PHOTO_EXTENSION = /\.(jpe?g|png|webp|avif|gif|bmp)$/i;

  const GALLERY_META = {
    childhood: {
      folder: 'images/childhood',
      byFile: {
        '1.jpg': {
          alt: 'Little Safae in a beige dress, sitting on a patterned sofa',
          hand: 'Our little sunshine <span aria-hidden="true">✨</span>',
          sub: 'Safae · the early years'
        },
        '2.jpg': {
          alt: 'Little Safae in a pale yellow sweater and blue jeans',
          hand: 'Tiny hands, big dreams <span aria-hidden="true">✨</span>',
          sub: 'So small, so loved'
        },
        '3.jpg': {
          alt: 'Little Safae with braided hair in a blush pink dress',
          hand: 'That smile lit up our world <span aria-hidden="true">❤️</span>',
          sub: 'Sweetest little soul'
        }
      },
      fallbackAlt: 'A cherished childhood memory of Safae',
      hands: [
        'A memory to treasure forever <span aria-hidden="true">✨</span>',
        'Little moments, endless love <span aria-hidden="true">❤️</span>',
        'Forever our sweetest sunshine <span aria-hidden="true">🌸</span>',
        'Time flies, love stays <span aria-hidden="true">✨</span>'
      ],
      subs: [
        'Safae · the early years',
        'So small, so loved',
        'Sweetest little soul',
        'A memory kept close to the heart'
      ]
    },
    adult: {
      folder: 'images/adult',
      byFile: {
        '1.jpg': {
          alt: 'Safae today, smiling in an embroidered blue dress',
          caption: 'Elegance, naturally yours.'
        },
        '2.jpg': {
          alt: 'Safae today, glowing in a soft white blazer',
          caption: 'A softness that lights up everything.'
        },
        '3.jpg': {
          alt: 'Safae today, radiant in a black blazer',
          caption: 'Radiant in every single way.'
        },
        '4.jpg': {
          alt: 'Safae today, taking a mirror selfie in a blue embroidered dress',
          caption: 'Unforgettably, beautifully you.'
        }
      },
      fallbackAlt: 'A beautiful memory of Safae today',
      captions: [
        'Simply radiant.',
        'A moment worth remembering.',
        'Grace in every detail.',
        'Beautiful, inside and out.',
        'A memory to keep forever.'
      ]
    }
  };

  function getGalleryPhotos(kind) {
    const source = window.SAFAE_PHOTOS && Array.isArray(window.SAFAE_PHOTOS[kind]) ? window.SAFAE_PHOTOS[kind] : [];
    const seen = new Set();
    const files = [];

    source.forEach((item) => {
      if (typeof item !== 'string') return;
      const file = item.trim().replace(/^.*[\\/]/, '');
      if (!file || file.startsWith('.') || !PHOTO_EXTENSION.test(file) || seen.has(file)) return;
      seen.add(file);
      files.push(file);
    });

    if (!files.length) files.push('1.jpg');
    return files;
  }

  function buildChildhoodSlide(file, index, meta) {
    const specific = meta.byFile[file.toLowerCase()] || {};
    const alt = specific.alt || meta.fallbackAlt;
    const hand = specific.hand || meta.hands[index % meta.hands.length];
    const sub = specific.sub || meta.subs[index % meta.subs.length];
    const label = `${meta.folder}/${file}`;
    const src = escapeHtml(`${meta.folder}/${encodeURIComponent(file)}`);
    const active = index === 0;

    return `
      <figure class="memory-slide${active ? ' is-active' : ''}" data-slide="${index}" aria-hidden="${active ? 'false' : 'true'}">
        <div class="polaroid">
          <span class="tape tape--top" aria-hidden="true"></span>
          <span class="polaroid__sticker polaroid__sticker--heart" aria-hidden="true">♡</span>
          <span class="polaroid__sticker polaroid__sticker--star" aria-hidden="true">✦</span>
          <div class="photo-window">
            <img class="photo-window__wash" src="${src}" alt="" aria-hidden="true">
            <img class="photo-window__img" src="${src}" alt="${escapeHtml(alt)}" decoding="async">
            <div class="photo-fallback">
              <span class="photo-fallback__icon" aria-hidden="true">♡</span>
              <strong>A memory is waiting here</strong>
              <span>Add your photo to <code>${escapeHtml(label)}</code></span>
            </div>
          </div>
          <figcaption class="polaroid__caption">
            <span class="polaroid__hand">${hand}</span>
            <span class="polaroid__sub">${escapeHtml(sub)}</span>
          </figcaption>
        </div>
      </figure>
    `;
  }

  function buildAdultSlide(file, index, meta) {
    const specific = meta.byFile[file.toLowerCase()] || {};
    const alt = specific.alt || meta.fallbackAlt;
    const caption = specific.caption || meta.captions[index % meta.captions.length];
    const number = pad2(index + 1);
    const label = `${meta.folder}/${file}`;
    const src = escapeHtml(`${meta.folder}/${encodeURIComponent(file)}`);
    const active = index === 0;

    return `
      <figure class="memory-slide${active ? ' is-active' : ''}" data-slide="${index}" aria-hidden="${active ? 'false' : 'true'}">
        <div class="adult-frame">
          <span class="adult-frame__glow" aria-hidden="true"></span>
          <span class="adult-frame__spark adult-frame__spark--1" aria-hidden="true">✦</span>
          <span class="adult-frame__spark adult-frame__spark--2" aria-hidden="true">✦</span>
          <div class="photo-window photo-window--adult">
            <img class="photo-window__img" src="${src}" alt="${escapeHtml(alt)}" decoding="async">
            <div class="photo-fallback">
              <span class="photo-fallback__icon" aria-hidden="true">♡</span>
              <strong>A memory is waiting here</strong>
              <span>Add your photo to <code>${escapeHtml(label)}</code></span>
            </div>
          </div>
          <figcaption class="adult-caption">
            <span class="adult-caption__no">${number}</span>
            <span class="adult-caption__line" aria-hidden="true"></span>
            <span class="adult-caption__text">${escapeHtml(caption)}</span>
          </figcaption>
        </div>
      </figure>
    `;
  }

  function renderGalleryPhotos(kind) {
    const meta = GALLERY_META[kind];
    const root = document.getElementById(`${kind}-gallery`);
    if (!meta || !root) return;

    const deck = $('[data-gallery-deck]', root);
    const pips = $('[data-gallery-pips]', root);
    const files = getGalleryPhotos(kind);
    const builder = kind === 'childhood' ? buildChildhoodSlide : buildAdultSlide;

    if (deck) {
      deck.innerHTML = files.map((file, index) => builder(file, index, meta)).join('');
    }

    if (pips) {
      const total = files.length;
      pips.innerHTML = files.map((_, index) => {
        const active = index === 0;
        return `<button class="pip${active ? ' is-active' : ''}" type="button" data-gallery-goto="${index}" aria-label="Memory ${index + 1} of ${total}"${active ? ' aria-current="true"' : ''}></button>`;
      }).join('');
    }
  }

  function createGallery(options) {
    const root = document.getElementById(options.id);
    if (!root) return null;

    const photos = $('.gallery__photos', root);
    const finale = $('[data-gallery-finale]', root);
    const slides = $$('.memory-slide', root);
    const prevBtn = $('[data-gallery-prev]', root);
    const nextBtn = $('[data-gallery-next]', root);
    const nextLabel = nextBtn ? $('span', nextBtn) : null;
    const ctaBtns = $$('[data-gallery-cta]', root);
    const pips = $$('[data-gallery-goto]', root);
    const currentEl = $('[data-gallery-current]', root);
    const totalEl = $('[data-gallery-total]', root);
    const countEl = $('[data-gallery-count]', root);
    const finaleCtas = $$('[data-gallery-finale-cta]', root);
    const backBtns = $$('[data-gallery-back]', root);
    const finaleHeading = finale ? $('[data-finale-heading]', finale) : null;

    if (!photos || !finale || slides.length === 0) return null;

    const last = slides.length - 1;
    const VIEW_MS = 840;
    const OUT_MS = 330;
    const visited = new Set();

    let index = slides.findIndex((slide) => slide.classList.contains('is-active'));
    if (index < 0) index = 0;
    visited.add(index);

    let busy = false;
    let inFinale = false;
    let timer = 0;

    if (totalEl) totalEl.textContent = String(slides.length);
    if (countEl) countEl.textContent = `${slides.length} of ${slides.length} ${slides.length === 1 ? 'memory' : 'memories'}`;

    function delay(ms, callback) {
      window.clearTimeout(timer);
      timer = window.setTimeout(callback, reduceMotion.matches ? 0 : ms);
    }

    function setBusy(value) {
      busy = value;
      root.classList.toggle('is-busy', value);
      root.setAttribute('aria-busy', value ? 'true' : 'false');
    }

    function syncUI() {
      if (currentEl) currentEl.textContent = String(index + 1);

      pips.forEach((pip, i) => {
        const active = i === index;
        pip.classList.toggle('is-active', active);
        pip.classList.toggle('is-seen', visited.has(i) && !active);
        if (active) {
          pip.setAttribute('aria-current', 'true');
        } else {
          pip.removeAttribute('aria-current');
        }
      });

      if (prevBtn) prevBtn.disabled = index === 0;

      if (nextBtn) {
        const atEnd = index === last;
        nextBtn.disabled = false;
        if (nextLabel) nextLabel.textContent = atEnd ? options.finishLabel : 'Next';
        nextBtn.setAttribute('aria-label', atEnd ? options.finishAria : options.nextAria);
      }

      root.dataset.index = String(index);
    }

    function goTo(target) {
      if (busy || inFinale) return;
      if (!Number.isInteger(target) || target < 0 || target > last || target === index) return;

      const previousIndex = index;
      const direction = target < previousIndex ? 'prev' : 'next';
      const oldSlide = slides[previousIndex];
      const newSlide = slides[target];

      setBusy(true);

      slides.forEach((slide, i) => {
        if (i !== previousIndex && i !== target) {
          slide.classList.remove('is-active', 'is-leaving', 'from-prev', 'to-prev');
          slide.setAttribute('aria-hidden', 'true');
        }
      });

      oldSlide.classList.remove('is-active', 'from-prev', 'to-prev');
      oldSlide.classList.add('is-leaving');
      oldSlide.classList.toggle('to-prev', direction === 'prev');
      oldSlide.setAttribute('aria-hidden', 'true');

      newSlide.classList.remove('is-leaving', 'to-prev', 'from-prev');
      void newSlide.offsetWidth;
      newSlide.classList.toggle('from-prev', direction === 'prev');
      newSlide.classList.add('is-active');
      newSlide.setAttribute('aria-hidden', 'false');

      index = target;
      visited.add(index);
      syncUI();

      delay(VIEW_MS, () => {
        oldSlide.classList.remove('is-leaving', 'to-prev');
        setBusy(false);
      });
    }

    function nextAction() {
      if (busy) return;
      if (inFinale) return;
      if (index >= last) {
        openFinale();
      } else {
        goTo(index + 1);
      }
    }

    function prevAction() {
      if (busy || inFinale) return;
      if (index > 0) goTo(index - 1);
    }

    function openFinale() {
      if (busy || inFinale) return;
      setBusy(true);

      const finishOpen = () => {
        photos.hidden = true;
        photos.classList.remove('is-hiding', 'is-showing');

        finale.hidden = false;
        finale.classList.remove('is-hiding', 'is-showing');
        void finale.offsetWidth;
        finale.classList.add('is-showing');

        inFinale = true;
        setBusy(false);

        if (finaleHeading) {
          try {
            finaleHeading.focus({ preventScroll: true });
          } catch (error) {
            finaleHeading.focus();
          }
        }

        delay(VIEW_MS, () => finale.classList.remove('is-showing'));
      };

      if (reduceMotion.matches) {
        finishOpen();
        return;
      }

      photos.classList.remove('is-showing', 'is-hiding');
      void photos.offsetWidth;
      photos.classList.add('is-hiding');
      delay(OUT_MS, finishOpen);
    }

    function closeFinale() {
      if (busy || !inFinale) return;
      setBusy(true);

      const finishClose = () => {
        finale.hidden = true;
        finale.classList.remove('is-hiding', 'is-showing');

        photos.hidden = false;
        photos.classList.remove('is-hiding', 'is-showing');
        void photos.offsetWidth;
        photos.classList.add('is-showing');

        inFinale = false;
        setBusy(false);

        if (nextBtn && !nextBtn.disabled) {
          nextBtn.focus({ preventScroll: true });
        } else if (ctaBtns[0]) {
          ctaBtns[0].focus({ preventScroll: true });
        }

        delay(VIEW_MS, () => photos.classList.remove('is-showing'));
      };

      if (reduceMotion.matches) {
        finishClose();
        return;
      }

      finale.classList.remove('is-showing', 'is-hiding');
      void finale.offsetWidth;
      finale.classList.add('is-hiding');
      delay(OUT_MS, finishClose);
    }

    if (prevBtn) prevBtn.addEventListener('click', prevAction);
    if (nextBtn) nextBtn.addEventListener('click', nextAction);

    ctaBtns.forEach((button) => {
      button.addEventListener('click', nextAction);
    });

    pips.forEach((pip) => {
      pip.addEventListener('click', () => {
        goTo(Number(pip.dataset.galleryGoto));
      });
    });

    finaleCtas.forEach((button) => {
      button.addEventListener('click', () => {
        if (busy || typeof options.onComplete !== 'function') return;
        options.onComplete();
      });
    });

    backBtns.forEach((button) => {
      button.addEventListener('click', closeFinale);
    });

    function handleKey(event) {
      if (currentScene !== options.sceneId || event.defaultPrevented) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;

      const target = event.target;
      const tag = target && target.tagName ? target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (target && target.isContentEditable)) return;
      if (inFinale) return;

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        prevAction();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        nextAction();
      }
    }

    syncUI();

    return { handleKey };
  }

  /* ------------------------------------------------------------------------
     Growing-up transition
     ------------------------------------------------------------------------ */
  const growingController = (() => {
    const scene = scenes.growing;
    const continueBtn = $('#growing-continue');
    if (!scene || !continueBtn) return { start() {}, stop() {} };

    const timers = new Set();
    let rafId = 0;
    let active = false;

    function clearTimers() {
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function schedule(callback, delayMs) {
      const id = window.setTimeout(() => {
        timers.delete(id);
        if (active) callback();
      }, delayMs);
      timers.add(id);
      return id;
    }

    function start() {
      stop();
      active = true;

      scene.classList.remove('show-line-1', 'show-line-2', 'show-continue');
      continueBtn.disabled = true;

      if (reduceMotion.matches) {
        scene.classList.add('show-line-1', 'show-line-2', 'show-continue');
        continueBtn.disabled = false;
        return;
      }

      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        if (!active) return;
        void scene.offsetWidth;
        scene.classList.add('show-line-1');
      });

      schedule(() => scene.classList.add('show-line-2'), 3000);
      schedule(() => {
        scene.classList.add('show-continue');
        continueBtn.disabled = false;
      }, 5000);
      schedule(() => {
        if (active && currentScene === 'growing') enterScene('adult');
      }, 9200);
    }

    function stop() {
      active = false;
      clearTimers();
      continueBtn.disabled = true;
    }

    continueBtn.addEventListener('click', () => {
      if (continueBtn.disabled || !active) return;
      stop();
      enterScene('adult');
    });

    return { start, stop };
  })();

  sceneHooks.growing = {
    enter() {
      growingController.start();
    },
    leave() {
      growingController.stop();
    }
  };

  /* ------------------------------------------------------------------------
     Floating decorative layers
     ------------------------------------------------------------------------ */
  const FX = {
    hearts: {
      cls: 'fx-heart',
      colors: ['#f29bb7', '#e8799c', '#f7b8cc', '#e8b477', '#d9c5f2', '#f6d3a4']
    },
    sparkles: {
      cls: 'fx-sparkle',
      colors: ['#f6d9a0', '#fff3d6', '#f4b3ca', '#d6c4f5', '#f2c48d']
    },
    stars: {
      cls: 'fx-star',
      colors: ['#ffffff', '#ffeccd', '#ffd6e4', '#e3d8ff', '#f6dca8']
    },
    confetti: {
      cls: 'fx-confetti',
      colors: ['#e98faa', '#c6a15b', '#f5d79e', '#d6c4f5', '#fff4e6', '#f3b4c8', '#f2b27c', '#b9a0e6']
    }
  };

  const HEART_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.2c-.35 0-.7-.12-1-.35C9.8 19.9 2.5 14.4 2.5 8.8 2.5 5.9 4.7 3.8 7.4 3.8c1.9 0 3.5 1 4.6 2.6 1.1-1.6 2.7-2.6 4.6-2.6 2.7 0 4.9 2.1 4.9 5 0 5.6-7.3 11.1-8.5 12.05-.3.23-.65.35-1 .35Z"/></svg>';
  const SPARKLE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0c.72 6.45 4.85 10.6 12 12-7.15 1.4-11.28 5.55-12 12-.72-6.45-4.85-10.6-12-12C7.15 10.6 11.28 6.45 12 0Z"/></svg>';

  function buildFxItem(layer, kind, scale) {
    const info = FX[kind];
    const item = document.createElement('span');
    item.className = `fx-item ${info.cls}`;
    item.setAttribute('aria-hidden', 'true');

    const set = (name, value) => item.style.setProperty(name, value);
    const color = pick(info.colors);
    set('--c', color);

    if (kind === 'hearts') {
      const duration = rand(11, 22);
      const size = rand(10, 23);
      set('--x', `${rand(2, 95).toFixed(1)}%`);
      set('--size', `${size.toFixed(1)}px`);
      set('--dur', `${duration.toFixed(2)}s`);
      set('--delay', `${(-rand(0, duration)).toFixed(2)}s`);
      set('--rot', `${rand(-28, 28).toFixed(1)}deg`);
      set('--op', rand(0.5, 0.9).toFixed(2));
      set('--drift', `${rand(-70, 70).toFixed(0)}px`);
      item.innerHTML = HEART_SVG;
    } else if (kind === 'sparkles') {
      const duration = rand(2.6, 5.6);
      const size = rand(7, 19) * (scale < 1 ? 0.88 : 1);
      set('--x', `${rand(3, 96).toFixed(1)}%`);
      set('--y', `${rand(4, 94).toFixed(1)}%`);
      set('--size', `${size.toFixed(1)}px`);
      set('--dur', `${duration.toFixed(2)}s`);
      set('--delay', `${(-rand(0, duration)).toFixed(2)}s`);
      item.innerHTML = SPARKLE_SVG;
    } else if (kind === 'stars') {
      const duration = rand(2, 5.2);
      const size = rand(1.4, 3.4);
      set('--x', `${rand(1, 99).toFixed(1)}%`);
      set('--y', `${rand(2, 98).toFixed(1)}%`);
      set('--size', `${size.toFixed(1)}px`);
      set('--dur', `${duration.toFixed(2)}s`);
      set('--delay', `${(-rand(0, duration)).toFixed(2)}s`);
      set('--op', rand(0.55, 1).toFixed(2));
    } else if (kind === 'confetti') {
      const duration = rand(6.5, 12.5);
      const width = rand(5, 11);
      const height = rand(10, 19);
      set('--x', `${rand(-1, 100).toFixed(1)}%`);
      set('--w', `${width.toFixed(1)}px`);
      set('--h', `${height.toFixed(1)}px`);
      set('--r', pick(['1px', '2px', '999px', '0px']));
      set('--dur', `${duration.toFixed(2)}s`);
      set('--delay', `${(-rand(0, duration)).toFixed(2)}s`);
      set('--op', rand(0.72, 1).toFixed(2));
      set('--drift', `${rand(-130, 130).toFixed(0)}px`);
      set('--spin', `${rand(360, 1080).toFixed(0)}deg`);
      set('--flip', `${rand(360, 900).toFixed(0)}deg`);
    }

    return item;
  }

  function initFx() {
    if (reduceMotion.matches) return;

    const viewportWidth = window.innerWidth;
    const scale = viewportWidth <= 680 ? 0.62 : viewportWidth <= 1024 ? 0.82 : 1;

    $$('.fx-layer[data-fx]').forEach((layer) => {
      const kind = layer.dataset.fx;
      if (!FX[kind]) return;

      const baseCount = Number.parseInt(layer.dataset.count, 10) || 10;
      const minimum = kind === 'confetti' ? 14 : 4;
      const count = Math.max(minimum, Math.round(baseCount * scale));
      const fragment = document.createDocumentFragment();

      for (let i = 0; i < count; i += 1) {
        fragment.appendChild(buildFxItem(layer, kind, scale));
      }

      layer.appendChild(fragment);
    });
  }

  /* ------------------------------------------------------------------------
     Finale celebration ? canvas fireworks for the Happy Birthday ending
     ------------------------------------------------------------------------ */
  const celebrationController = (function initCelebration() {
    const layer = $('#finale');
    if (!layer) return { start() {}, stop() {} };

    const canvas = $('#celebration-canvas', layer);
    const ctx = canvas ? canvas.getContext('2d') : null;
    const TAU = Math.PI * 2;
    const HUES = [338, 346, 42, 48, 276, 288, 14, 22, 315];

    let running = false;
    let active = false;
    let rafId = 0;
    let lastFrame = 0;
    let nextSpawnAt = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;

    const rockets = [];
    const sparks = [];
    const trails = [];

    function resizeCanvas() {
      if (!canvas || !ctx) return;
      const rect = layer.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function clearCanvas() {
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
    }

    function spawnRocket(x, y, targetY, hue) {
      rockets.push({
        x,
        y,
        vx: rand(-0.55, 0.55),
        vy: rand(-11.8, -9.2),
        targetY,
        hue,
        life: 0
      });
    }

    function burst(x, y, hue) {
      const count = Math.round(rand(56, 92));
      for (let i = 0; i < count; i += 1) {
        const angle = rand(0, TAU);
        const speed = rand(1.2, 6.4) * (0.75 + Math.random() * 0.45);
        sparks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed * 0.92,
          drag: rand(0.972, 0.988),
          gravity: rand(0.035, 0.075),
          decay: rand(0.0045, 0.009),
          alpha: 1,
          size: rand(1.1, 2.6),
          hue: hue + rand(-18, 18),
          light: rand(55, 72)
        });
      }
      for (let i = 0; i < 18; i += 1) {
        const angle = rand(0, TAU);
        const speed = rand(0.4, 2.2);
        trails.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          drag: 0.95,
          decay: rand(0.012, 0.02),
          alpha: 1,
          size: rand(0.8, 1.6),
          hue: 46,
          light: 82
        });
      }
    }

    function spawnShow() {
      const count = Math.round(rand(2, 4));
      for (let i = 0; i < count; i += 1) {
        spawnRocket(
          rand(width * 0.12, width * 0.88),
          height + rand(10, 50),
          rand(height * 0.14, height * 0.46),
          pick(HUES)
        );
      }
    }

    function step(now) {
      if (!running) return;
      const dt = Math.min(34, now - lastFrame || 16);
      const scale = dt / 16.6667;
      lastFrame = now;

      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(16, 7, 26, 0.22)';
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';

      if (now >= nextSpawnAt) {
        spawnShow();
        nextSpawnAt = now + rand(680, 1250);
      }

      for (let i = rockets.length - 1; i >= 0; i -= 1) {
        const r = rockets[i];
        r.life += dt;
        r.x += r.vx * scale;
        r.y += r.vy * scale;
        r.vy += 0.055 * scale;

        ctx.beginPath();
        ctx.fillStyle = `hsla(${r.hue}, 90%, 74%, 0.95)`;
        ctx.arc(r.x, r.y, 2.1, 0, TAU);
        ctx.fill();

        for (let t = 0; t < 2; t += 1) {
          trails.push({
            x: r.x + rand(-1.5, 1.5),
            y: r.y + rand(2, 10),
            vx: rand(-0.25, 0.25),
            vy: rand(0.2, 1.2),
            drag: 0.96,
            decay: rand(0.018, 0.03),
            alpha: 0.9,
            size: rand(0.7, 1.4),
            hue: r.hue,
            light: 72
          });
        }

        if (r.vy >= -1.2 || r.y <= r.targetY || r.life > 2200) {
          burst(r.x, r.y, r.hue);
          rockets.splice(i, 1);
        }
      }

      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const p = sparks[i];
        p.x += p.vx * scale;
        p.y += p.vy * scale;
        p.vx *= Math.pow(p.drag, scale);
        p.vy *= Math.pow(p.drag, scale);
        p.vy += p.gravity * scale;
        p.alpha -= p.decay * scale;

        if (p.alpha <= 0.02 || p.y > height + 40) {
          sparks.splice(i, 1);
          continue;
        }

        ctx.beginPath();
        ctx.fillStyle = `hsla(${p.hue}, 95%, ${p.light}%, ${p.alpha})`;
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.fill();
      }

      for (let i = trails.length - 1; i >= 0; i -= 1) {
        const t = trails[i];
        t.x += t.vx * scale;
        t.y += t.vy * scale;
        t.vx *= Math.pow(t.drag, scale);
        t.vy *= Math.pow(t.drag, scale);
        t.alpha -= t.decay * scale;
        if (t.alpha <= 0.02) {
          trails.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.fillStyle = `hsla(${t.hue}, 90%, ${t.light}%, ${t.alpha})`;
        ctx.arc(t.x, t.y, t.size, 0, TAU);
        ctx.fill();
      }

      ctx.globalCompositeOperation = 'source-over';
      rafId = window.requestAnimationFrame(step);
    }

    function start() {
      if (running || reduceMotion.matches || !ctx) return;
      active = true;
      resizeCanvas();
      clearCanvas();
      const now = performance.now();
      spawnShow();
      spawnRocket(width * 0.5, height + 20, height * 0.28, 46);
      nextSpawnAt = now + 900;
      lastFrame = now;
      running = true;
      rafId = window.requestAnimationFrame(step);
    }

    function stop() {
      running = false;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    window.addEventListener('resize', () => {
      if (!running) return;
      resizeCanvas();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        stop();
      } else if (active && layer.classList.contains('is-active') && !reduceMotion.matches) {
        start();
      }
    });

    return { start, stop };
  })();

  sceneHooks.finale = {
    enter() {
      const layer = $('#finale');
      if (layer) {
        layer.classList.add('is-active');
      }
      celebrationController.start();
    },
    leave() {
      celebrationController.stop();
    }
  };

  /* ------------------------------------------------------------------------
     Image fallbacks (graceful when a personal photo is missing)
     ------------------------------------------------------------------------ */
  function initImageFallbacks() {
    $$('.photo-window__img').forEach((img) => {
      const frame = img.closest('.photo-window');
      if (!frame) return;

      const markMissing = () => {
        frame.classList.add('is-missing');
      };
      const markLoaded = () => {
        frame.classList.remove('is-missing');
      };

      img.addEventListener('load', markLoaded);
      img.addEventListener('error', markMissing);

      if (img.complete) {
        if (img.naturalWidth > 0) {
          markLoaded();
        } else {
          markMissing();
        }
      }
    });
  }

  /* ------------------------------------------------------------------------
     Init
     ------------------------------------------------------------------------ */
  renderGalleryPhotos('childhood');
  renderGalleryPhotos('adult');
  initFx();
  initImageFallbacks();

  const childhoodGallery = createGallery({
    id: 'childhood-gallery',
    sceneId: 'childhood',
    nextAria: 'Next childhood memory',
    finishLabel: 'Finish',
    finishAria: 'Finish the childhood memories',
    onComplete() {
      enterScene('growing');
    }
  });

  const adultGallery = createGallery({
    id: 'adult-gallery',
    sceneId: 'adult',
    nextAria: 'Next adult memory',
    finishLabel: 'Finish',
    finishAria: 'Finish the adult memories',
    onComplete() {
      enterScene('wish');
    }
  });

  document.addEventListener('keydown', (event) => {
    if (childhoodGallery) childhoodGallery.handleKey(event);
    if (adultGallery) adultGallery.handleKey(event);
  });

  const wishBtn = $('#wish-btn');
  if (wishBtn) {
    wishBtn.addEventListener('click', () => {
      if (currentScene !== 'wish' || navigating) return;
      enterScene('finale');
    });
  }

  const startBtn = $('#start-btn');
  if (startBtn) {
    startBtn.addEventListener('click', () => {
      if (currentScene !== 'welcome' || navigating) return;
      showTopbar();
      updateTopbar('childhood');
      music.begin();
      enterScene('childhood');
    });
  }

  if (topbar) {
    topbar.classList.add('is-hidden');
    topbar.setAttribute('aria-hidden', 'true');
    if ('inert' in topbar) topbar.inert = true;
  }
  updateTopbar(currentScene);
})();
