(() => {
  const media = document.querySelector('.work-media');
  const stage = media.querySelector('.work-slides');
  const slides = [...media.querySelectorAll('.work-slides > a')];
  const portrait = slides.every(slide => {
    const img = slide.querySelector('img');
    return Number(img.getAttribute('height')) > Number(img.getAttribute('width'));
  });
  stage.classList.add('interactive');
  stage.classList.toggle('portrait', portrait);
  const number = n => String(n).padStart(2, '0');
  const title = document.querySelector('.project-title').textContent;
  let current = 0;

  const icon = path => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
  const arrow = icon('M4 12h16m-7-7 7 7-7 7');
  const expand = icon('M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6');
  const close = icon('M5 5l14 14M19 5 5 19');
  const play = icon('M7 4v16l13-8Z');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const easing = 'cubic-bezier(.2,.78,.25,1)';
  const dialog = document.createElement('dialog');
  dialog.className = 'work-viewer';
  dialog.setAttribute('aria-label', title + 'の紹介');
  dialog.innerHTML = `
    <div class="viewer-background"></div>
    <div class="viewer-content"></div>
    <button type="button" class="viewer-close" aria-label="閉じる" autofocus>${close}</button>
    <div class="viewer-tools" role="group" aria-label="画像の倍率">
      <button type="button" aria-label="縮小" data-zoom="-1">${icon('M5 12h14')}</button>
      <button type="button" aria-label="倍率を100%に戻す" data-zoom="0"><output>100%</output></button>
      <button type="button" aria-label="拡大" data-zoom="1">${icon('M5 12h14M12 5v14')}</button>
    </div>`;
  document.body.append(dialog);
  const screen = dialog.querySelector('.viewer-content');
  const toolbar = dialog.querySelector('.viewer-tools');
  const levels = [.75, 1, 1.25, 1.5, 2, 3];
  let level = 1, offsetX = 0, offsetY = 0, drag, closing = false;
  let transition;

  function transformView(transform, duration) {
    // Continue from the current frame even if the previous click is still animating.
    const from = duration && !motion.matches ? getComputedStyle(screen).transform : null;
    transition?.cancel();
    screen.style.transform = transform;
    if (!from) return;
    transition = screen.animate([{transform: from}, {transform}], {duration, easing});
    return transition;
  }

  function applyZoom(delta) {
    if (toolbar.hidden || closing) return;
    level = delta ? Math.max(0, Math.min(levels.length - 1, level + delta)) : 1;
    offsetX = offsetY = 0;
    const scale = levels[level];
    toolbar.querySelector('output').textContent = Math.round(scale * 100) + '%';
    toolbar.querySelector('[data-zoom="-1"]').disabled = level === 0;
    toolbar.querySelector('[data-zoom="1"]').disabled = level === levels.length - 1;
    screen.classList.toggle('can-pan', scale > 1);
    transformView('scale(' + scale + ')', 310);
  }

  function thumbnailTransform() {
    const source = slides[current].querySelector('img').getBoundingClientRect();
    const x = source.x + source.width / 2 - dialog.clientWidth / 2;
    const y = source.y + source.height / 2 - dialog.clientHeight / 2;
    const scale = Math.min(source.width / screen.offsetWidth, source.height / screen.offsetHeight);
    return `translate(${x}px,${y}px) scale(${scale || 1})`;
  }

  function enlarge() {
    if (dialog.open) return;
    const slide = slides[current];
    toolbar.hidden = slide.classList.contains('work-film');
    if (toolbar.hidden) {
      const video = document.createElement('iframe');
      const src = new URL(slide.href);
      src.searchParams.set('autoplay', '1');
      video.title = title + 'の紹介動画';
      video.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      video.referrerPolicy = 'strict-origin-when-cross-origin';
      video.src = src;
      screen.replaceChildren(video);
    } else {
      const image = slide.querySelector('img').cloneNode();
      image.loading = 'eager';
      image.draggable = false;
      screen.replaceChildren(image);
    }
    dialog.showModal();
    screen.style.transform = thumbnailTransform();
    if (toolbar.hidden) transformView('none', 310);
    else applyZoom(0);
  }

  function shrink() {
    if (closing || !dialog.open) return;
    closing = true;
    dialog.classList.add('is-closing');
    const finish = () => {
      dialog.close();
      slides[current].focus({preventScroll: true});
      dialog.classList.remove('is-closing');
      screen.replaceChildren();
      screen.classList.remove('can-pan');
      drag = null;
      closing = false;
    };
    const animation = transformView(thumbnailTransform(), 270);
    if (animation) animation.finished.then(finish, finish);
    else finish();
  }

  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    shrink();
  });
  dialog.addEventListener('click', event => {
    const button = event.target.closest('[data-zoom]');
    if (button) applyZoom(Number(button.dataset.zoom));
    else if (!event.target.closest('.viewer-content, .viewer-tools')) shrink();
  });
  dialog.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (['+', '=', '-', '0'].includes(event.key)) {
      event.preventDefault();
      applyZoom(event.key === '-' ? -1 : event.key === '0' ? 0 : 1);
    }
  });
  screen.addEventListener('pointerdown', event => {
    if (level <= 1 || toolbar.hidden || closing || !event.isPrimary || event.button !== 0) return;
    screen.setPointerCapture(event.pointerId);
    drag = {x: event.clientX - offsetX, y: event.clientY - offsetY};
  });
  screen.addEventListener('pointermove', event => {
    if (!drag || !event.isPrimary || closing) return;
    const scale = levels[level];
    const bound = (offset, size, view) => {
      const edge = Math.max(0, (size * scale - view) / 2);
      return Math.max(-edge, Math.min(edge, offset));
    };
    offsetX = bound(event.clientX - drag.x, screen.offsetWidth, dialog.clientWidth * .94);
    offsetY = bound(event.clientY - drag.y, screen.offsetHeight, dialog.clientHeight * .76);
    transformView(`translate(${offsetX}px,${offsetY}px) scale(${scale})`, 0);
  });
  screen.addEventListener('lostpointercapture', () => { drag = null; });

  function showSlide(index) {
    const next = (index + slides.length) % slides.length;
    if (next !== current && !motion.matches) {
      slides[next].animate([
        {opacity: .1, transform: 'translateX(' + Math.sign(index - current) * 16 + 'px)'},
        {opacity: 1, transform: 'none'}
      ], {duration: 320, easing});
    }
    current = next;
    slides.forEach((slide, i) => {
      slide.hidden = i !== current;
      controls?.querySelectorAll('[data-slide]')[i].setAttribute('aria-current', i === current);
    });
    if (portrait && slides.length > 2) {
      stage.querySelectorAll('.side-screen').forEach(img => img.remove());
      for (const offset of [-1, 1]) {
        const side = slides[(current + offset + slides.length) % slides.length].querySelector('img').cloneNode();
        side.className = 'side-screen';
        side.alt = '';
        side.style.pointerEvents = 'none';
        stage.append(side);
      }
    }
    if (controls) controls.querySelector('output').textContent =
      number(current + 1) + ' / ' + number(slides.length);
  }

  slides.forEach(slide => {
    const film = slide.classList.contains('work-film');
    slide.insertAdjacentHTML('beforeend', film ? play : expand);
    slide.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      enlarge();
    });
  });

  let controls;
  if (slides.length > 1) {
    controls = document.createElement('div');
    controls.className = 'work-controls';
    controls.innerHTML = `
      <output aria-live="polite"></output>
      <div>${slides.map((s, i) => `<button type="button" data-slide="${i}"
        aria-label="${s.classList.contains('work-film') ? '紹介動画' : '画像' + (i + 1)}を表示"></button>`).join('')}</div>
      <button type="button" aria-label="前へ" data-delta="-1">${arrow}</button>
      <button type="button" aria-label="次へ" data-delta="1">${arrow}</button>`;
    controls.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      const {delta, slide} = button.dataset;
      showSlide(delta ? current + Number(delta) : Number(slide));
    });
    media.append(controls);
    media.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const fromImage = e.target.closest('.work-slides');
      showSlide(current + (e.key === 'ArrowLeft' ? -1 : 1));
      if (fromImage) slides[current].focus({preventScroll: true});
    });
    let start;
    media.addEventListener('touchstart', e => {
      start = e.touches.length === 1 ? e.touches[0] : null;
    }, {passive: true});
    media.addEventListener('touchend', e => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.clientX;
      const dy = e.changedTouches[0].clientY - start.clientY;
      if (Math.abs(dx) > Math.max(42, Math.abs(dy))) showSlide(current - Math.sign(dx));
      start = null;
    }, {passive: true});
  }
  showSlide(0);

  // Reveal each chapter in reading order, once, without hiding content when JS is off.
  if (!motion.matches && 'IntersectionObserver' in window) {
    const chapters = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        chapters.unobserve(entry.target);
        if (motion.matches) continue;
        const blocks = entry.target.querySelectorAll(':scope > h2, :scope > p, .tech-item, .award-list > li');
        blocks.forEach((block, i) => {
          block.animate([
            {opacity: 0, transform: 'translateY(15px)'},
            {opacity: 1, transform: 'none'}
          ], {duration: 440, delay: i * 85, fill: 'backwards', easing});
        });
      }
    }, {rootMargin: '0px 0px -4%'});
    document.querySelectorAll('.tech-section').forEach(section => chapters.observe(section));
  }

  // The HTML remains a complete article even when the catalogue cannot load.
  WorkCatalog.data.then(({works}) => {
    const index = works.findIndex(work =>
      new URL('../' + work.link, location.href).pathname === location.pathname);
    if (index === -1) return;
    const work = works[index];
    document.body.style.setProperty('--swatch', WorkCatalog.color(work));
    document.querySelector('.work-number').textContent = 'WORK ' + number(index + 1);
    let section = document.getElementById('awards');
    if (work.awards?.length) {
      if (!section) {
        section = document.createElement('section');
        section.className = 'tech-section';
        section.id = 'awards';
        section.innerHTML = '<h2>実績</h2><ul class="award-list"></ul>';
        document.querySelector('.tech-blog-content').append(section);
      }
      section.querySelector('.award-list').replaceWith(WorkCatalog.honors(work.awards));
      const heroAwards = document.createElement('a');
      heroAwards.className = 'work-awards';
      heroAwards.href = '#awards';
      heroAwards.append(WorkCatalog.honors(work.awards, 2));
      document.querySelector('.work-tags').after(heroAwards);
    } else if (section) {
      section.querySelector('.award-list')?.remove();
      if (!section.querySelector('p')) section.remove();
    }
    if (works.length < 2) return;
    const related = document.querySelector('.work-related');
    function neighbor(offset) {
      const item = works[(index + offset + works.length) % works.length];
      const previous = offset < 0;
      const link = document.createElement('a');
      link.href = '../' + item.link;
      link.rel = previous ? 'prev' : 'next';
      link.className = previous ? 'work-prev' : 'work-next';
      link.style.setProperty('--swatch', WorkCatalog.color(item));
      link.innerHTML = `<img alt="" loading="lazy"><span>${previous ? '前の作品' : '次の作品'}<strong></strong></span>${arrow}`;
      link.querySelector('strong').textContent = (item.cardTitle || item.title).replace(/<br>/g, ' ');
      link.querySelector('img').src = '../' + (item.thumbnail || item.image);
      return link;
    }
    related.prepend(neighbor(-1));
    related.append(neighbor(1));
  }).catch(error => console.warn('作品一覧を取得できませんでした', error));
})();
