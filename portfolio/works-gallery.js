// Works on the portfolio and the standalone archive share the same camera and data.
function renderWorksGallery(works) {
  const root = document.getElementById('app');
  if (!root || !works?.length) return;

  const standalone = root.hasAttribute('data-standalone');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const number = n => String(n).padStart(2, '0');
  const wrap = i => ((i % works.length) + works.length) % works.length;
  const plain = s => String(s ?? '').replace(/<br\s*\/?\s*>/gi, ' ');
  const icons = {
    list: 'M3 5h3m4 0h11M3 12h3m4 0h11M3 19h3m4 0h11',
    spiral: 'M12 12a2 2 0 1 1 2 2 4 4 0 1 1 4-4 6 6 0 1 1-6-6 8 8 0 1 1-8 8',
    left: 'M20 12H4m7-7-7 7 7 7',
    right: 'M4 12h16m-7-7 7 7-7 7',
    forward: 'M5 19 19 5M6 5h13v13',
    reset: 'M3 10a9 9 0 1 1 1 7M3 4v6h6',
    plus: 'M5 12h14M12 5v14',
    minus: 'M5 12h14',
    close: 'M5 5l14 14M19 5 5 19',
    drag: 'M2 12h20m-5-5 5 5-5 5M7 7l-5 5 5 5',
  };
  const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[name]}"/></svg>`;
  const button = (name, label) => `<button type="button" data-action="${name}"
    aria-label="${label}" title="${label}">${icon(name)}</button>`;
  const heading = standalone ? 'h1' : 'h2';
  root.className = 'works-archive is-ready';
  root.innerHTML = `
    <div class="archive-top">
      <div class="archive-heading">
        ${standalone ? `<a href="./#app">${icon('left')} Portfolio</a>` : ''}
        <${heading}>Works</${heading}>
        <span>作品一覧</span>
      </div>
      <button type="button" class="archive-toggle" aria-controls="archive-index" aria-expanded="false">
        ${icon('list')} リスト表示
      </button>
    </div>
    <div class="archive-panels">
      <div class="archive-view">
        <div class="archive-field" role="group" tabindex="-1" aria-label="らせんギャラリー" aria-describedby="archive-guide">
          <div class="archive-rings" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
          <svg class="archive-track" aria-hidden="true"><path/></svg>
          <div class="archive-cards"></div>
          <a class="archive-info" hidden tabindex="-1"></a>
        </div>
        <div class="archive-bar">
          <span id="archive-guide">${icon('drag')} <span class="mouse-guide">ドラッグで奥へ進む</span><span class="touch-guide">スワイプで奥へ進む・ピンチでズーム</span></span>
          <div class="archive-step">
            ${button('left', '前の作品へ')}
            <span aria-live="polite" aria-atomic="true"><b></b> / ${number(works.length)}<span class="archive-sr"></span></span>
            ${button('right', '次の作品へ')}
          </div>
          <div class="archive-zoom">
            ${button('minus', '縮小')}${button('plus', '拡大')}${button('reset', '最初の位置と倍率に戻す')}
          </div>
        </div>
      </div>
      <div id="archive-index" hidden></div>
    </div>
    <dialog class="archive-sheet" aria-labelledby="sheet-title">
      ${button('close', '詳細を閉じる')}
      <div class="archive-info"></div>
    </dialog>`;

  const get = selector => root.querySelector(selector);
  const view = get('.archive-view');
  const field = get('.archive-field');
  const cards = get('.archive-cards');
  const rings = get('.archive-rings');
  const track = get('.archive-track');
  const preview = get('a.archive-info');
  const sheet = get('.archive-sheet');
  const list = get('#archive-index');
  const toggle = get('.archive-toggle');
  const pointers = new Map();
  let position = 0, target = 0, zoom = 1, targetZoom = 1;
  let radiusX, radiusY, cardWidth, phase, step, bend, taper, lean, maxZoom, frame, lastTime, lastIndex;
  let focusX, focusY, speed = 0, drift = 0, previewFx, dismissTimer;
  let start, dragged, touch, hovered, byKeyboard;

  function cover(img, work) {
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    img.style.objectPosition = work.swatchPosition || work.imagePos || 'center';
    img.onerror = () => {
      img.onerror = null;
      img.src = work.image || 'src/default_thumbnail.svg';
    };
    img.src = work.thumbnail || work.image || 'src/default_thumbnail.svg';
  }

  function details(box, index) {
    const work = works[index];
    const mobile = box !== preview;
    box.style.setProperty('--swatch', WorkCatalog.color(work));
    box.innerHTML = `
      ${mobile ? '<img alt="">' : ''}
      <div class="archive-copy">
        <div class="archive-meta"><i></i> ${number(index + 1)} &nbsp; / &nbsp; ${work.year} &nbsp; ${work.authorType || ''}</div>
        <h3 ${mobile ? 'id="sheet-title"' : ''}></h3>
        <p></p>
        <div class="archive-tags"></div>
        ${mobile ? `<a href="${work.link}">作品ページを見る ${icon('right')}</a>` : ''}
      </div>`;
    box.querySelector('h3').textContent = plain(work.title);
    box.querySelector('p').textContent = plain(work.desc || work.appeal);
    if (work.awards?.length) box.querySelector('p').after(WorkCatalog.honors(work.awards, 1));
    for (const tag of work.tags || []) {
      const label = document.createElement('span');
      label.textContent = tag.text;
      box.querySelector('.archive-tags').append(label);
    }
    if (mobile) cover(box.querySelector('img'), work);
    else box.href = work.link;
  }

  const ease = 'cubic-bezier(.2,.75,.24,1)';

  function clearPreview() {
    clearTimeout(dismissTimer);
    dismissTimer = null;
    if (!hovered) return;
    // Keep the paper above its neighbours while it eases back into the stack.
    if (!motion.matches) hovered.animate([{zIndex: 119}, {zIndex: 119}], {duration: 270});
    hovered.classList.remove('is-selected');
    hovered = null;
    preview.inert = true;
    if (motion.matches) {
      preview.hidden = true;
      return;
    }
    const {opacity, transform} = getComputedStyle(preview);
    previewFx?.cancel();
    previewFx = preview.animate([
      {opacity, transform},
      {opacity: 0, transform: 'translateY(7px) scale(.985)'}
    ], {duration: 235, easing: 'ease-out'});
    previewFx.onfinish = () => { if (!hovered) preview.hidden = true; };
  }

  function showPreview(card) {
    if (hovered === card || frame || pointers.size || sheet.open) return;
    clearPreview();
    hovered = card;
    card.classList.add('is-selected');
    details(preview, Number(card.dataset.index));
    previewFx?.cancel();
    preview.hidden = false;
    preview.inert = false;
    preview.scrollTop = 0;
    const rect = card.getBoundingClientRect();
    const area = field.getBoundingClientRect();
    const x = rect.left - area.left;
    const y = rect.top - area.top;
    const left = x + rect.width / 2 > area.width / 2 ? x - preview.offsetWidth : x + rect.width;
    preview.style.left = Math.max(8, Math.min(area.width - preview.offsetWidth - 8, left)) + 'px';
    preview.style.top = Math.max(area.width > 700 ? 46 : 8, Math.min(area.height - preview.offsetHeight - 8,
      y + (rect.height - preview.offsetHeight) / 2)) + 'px';
    if (!motion.matches) {
      previewFx = preview.animate([
        {opacity: 0, transform: 'translateY(12px) scale(.97)'},
        {opacity: 1, transform: 'none'}
      ], {duration: 350, easing: ease});
    }
  }

  // Only the portion in view exists in the DOM. Reuse slots as the camera
  // crosses an integer step. No repeated artwork in the centre of the spiral.
  const depth = Math.min(works.length, 20);
  const pool = Array.from({length: depth + 2}, () => {
    const card = document.createElement('a');
    card.className = 'archive-card';
    card.draggable = false;
    card.innerHTML = '<span class="archive-paper"><span class="archive-crop"><img loading="lazy"></span><span class="archive-ink"><i></i><b></b> <span class="archive-year"></span></span></span>';
    cards.append(card);
    return card;
  });

  function bind(card, index) {
    const work = works[index];
    card.dataset.index = index;
    card.href = work.link;
    // Let the visible title and year supply the link's accessible name.
    card.setAttribute('aria-description', plain(work.appeal));
    card.style.setProperty('--swatch', WorkCatalog.color(work));
    card.style.setProperty('--crop', work.swatchZoom || 1);
    const title = plain(work.cardTitle || work.title);
    const length = title.replace(/[^\x00-\x7F]/g, 'xx').length;
    const label = card.querySelector('b');
    label.textContent = title;
    card.querySelector('.archive-year').textContent = work.year;
    label.style.fontSize = (length > 20 ? 15 : length > 15 ? 18 : 22) + 'px';
    cover(card.querySelector('img'), work);
  }

  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

  function measure() {
    if (!field.clientWidth) return;
    const width = field.clientWidth, height = field.clientHeight;
    const span = Math.min(width, height * 2.4);
    const portrait = clamp((1.75 - width / height) / 1.02, 0, 1);
    const center = width / 2 - span * (.079 + .003 * portrait);
    const axis = .54 - .03 * portrait;
    for (const el of [cards, rings, track]) {
      el.style.left = center + 'px';
      el.style.top = axis * 100 + '%';
    }
    cardWidth = Math.min(span * (.26 + .154 * portrait), height * .54);
    // Keep the first title inside the frame, even on short or very tall screens.
    radiusY = height * .55;
    phase = Math.asin((height * (.98 - axis) - cardWidth * .625) / radiusY);
    radiusX = (width / 2 - center + span * .47 - cardWidth * .595) / Math.cos(phase);
    step = .691 + .091 * portrait;
    bend = .066 - .206 * portrait;
    taper = .125 + .026 * portrait;
    lean = 5 * (1 - portrait);
    maxZoom = Math.min(2.4, height * .78 / cardWidth, width * .88 / cardWidth);
    focusX = width / 2 - center - radiusX * Math.cos(phase) * maxZoom;
    focusY = height * (.5 - axis) - radiusY * Math.sin(phase) * maxZoom;
    zoom = Math.min(zoom, maxZoom);
    targetZoom = Math.min(targetZoom, maxZoom);
    get('[data-action="plus"]').disabled = targetZoom >= maxZoom;
    rings.style.width = radiusX * 2 + 'px';
    rings.style.height = radiusY * 2 + 'px';
    const path = [];
    for (let d = -.625; d < Math.min(depth, 18); d += .0625) {
      const {x, y} = project(d);
      path.push((path.length ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1));
    }
    track.firstElementChild.setAttribute('d', path.join(' '));
    clearPreview();
    draw();
  }

  // The prints and the hairline underneath them share one trajectory.
  function project(distance) {
    const pass = Math.max(0, -distance);
    const inner = Math.max(0, distance - 5) ** 2;
    const turn = distance * step + .014 * inner;
    const angle = phase - turn - bend * (Math.sin(2 * (turn - phase)) +
      Math.sin(2 * phase) * Math.exp(-distance * distance * 3));
    const rush = 1.18 * pass * pass;
    const radius = Math.exp(-.109 * distance - .017 * inner + rush);
    return {
      x: Math.cos(angle) * radiusX * radius,
      y: Math.sin(angle) * radiusY * radius,
      tilt: Math.sin(angle) * 17 + Math.cos(angle) * lean,
      scale: Math.exp(-taper * distance - .009 * inner + rush) * cardWidth / 240,
    };
  }

  function draw() {
    const current = Math.round(position);
    const first = Math.floor(position) - 1;
    const active = wrap(current);
    const close = Math.max(0, (zoom - 1) / (maxZoom - 1));
    const panX = focusX * close;
    const panY = focusY * close;
    const lens = zoom * (1 + drift * (1 - close));
    // A sequence of guide rings moves past the camera as it travels in depth.
    rings.style.transform = track.style.transform = `translate(${panX}px,${panY}px) scale(${lens})`;
    const guides = rings.children;
    for (let i = 0; i < guides.length; i++) {
      const t = ((i - position / 4) % guides.length + guides.length) % guides.length;
      guides[i].style.transform = `scale(${1.6 * Math.exp(-.48 * t)})`;
      guides[i].style.opacity = Math.min(1, t, (guides.length - t) / 2);
    }
    for (let n = first; n < first + pool.length; n++) {
      const card = pool[((n % pool.length) + pool.length) % pool.length];
      const distance = n - position;
      card.hidden = distance <= -1 || distance >= depth;
      if (card.hidden) {
        card.inert = true;
        card.tabIndex = -1;
        continue;
      }
      const index = wrap(n);
      if (card.dataset.index !== String(index)) bind(card, index);
      const projected = project(distance);
      const x = projected.x * lens + panX;
      const y = projected.y * lens + panY;
      const scale = projected.scale * lens;
      const front = Math.max(0, 1 - Math.abs(distance)) * close;
      const tilt = projected.tilt * (1 - front);
      const alpha = clamp(Math.min((distance + 1) * 3, depth - distance), 0, 1);
      card.style.transform = `translate3d(${x}px,${y}px,0) rotate(${tilt}deg) scale(${scale})`;
      card.style.zIndex = Math.round(90 - distance * 2.6 - projected.tilt * .52 + front * 20);
      card.style.opacity = alpha;
      card.inert = !alpha || distance < -.5 || distance >= depth - .5;
      card.tabIndex = n === current ? 0 : -1;
    }
    if (active !== lastIndex) {
      get('.archive-step b').textContent = number(active + 1);
      get('.archive-sr').textContent = ' ' + plain(works[active].title);
      lastIndex = active;
    }
  }

  function animate(now) {
    const dt = clamp(now - lastTime, 1, 60);
    const amount = motion.matches ? 1 : 1 - Math.exp(-dt / (pointers.size ? 42 : 122));
    lastTime = now;
    const travel = (target - position) * amount;
    position += travel;
    zoom += (targetZoom - zoom) * amount;
    // Widen the projection briefly during a dive, then settle at the chosen zoom.
    const impulse = motion.matches ? 0 : .21 * Math.tanh(travel * 110 / dt);
    drift += (impulse - drift) * (motion.matches ? 1 : 1 - Math.exp(-dt / 95));
    if (Math.abs(position - target) + Math.abs(zoom - targetZoom) + Math.abs(drift) < .003) {
      position = target;
      zoom = targetZoom;
      drift = 0;
      frame = null;
    } else frame = requestAnimationFrame(animate);
    draw();
    if (!frame && document.activeElement === field && byKeyboard) {
      const current = get('.archive-card[tabindex="0"]');
      current.focus({preventScroll: true});
      showPreview(current);
    }
  }

  function move(to, magnification = targetZoom) {
    clearPreview();
    target = to;
    targetZoom = Math.min(maxZoom, Math.max(.65, magnification));
    get('[data-action="minus"]').disabled = targetZoom === .65;
    get('[data-action="plus"]').disabled = targetZoom === maxZoom;
    if (!frame) {
      lastTime = performance.now();
      frame = requestAnimationFrame(animate);
    }
  }
  function action(key) {
    switch (key) {
      case 'left': move(Math.round(target) - 1); break;
      case 'right': move(Math.round(target) + 1); break;
      case 'minus': move(target, targetZoom / 1.25); break;
      case 'plus': move(target, targetZoom * 1.25); break;
      case 'reset': move(Math.round(target / works.length) * works.length, 1); break;
      case 'close': sheet.close(); break;
    }
  }

  root.addEventListener('click', event => {
    const control = event.target.closest('[data-action]');
    if (control) action(control.dataset.action);
    if (event.target === sheet) {
      const r = sheet.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right ||
          event.clientY < r.top || event.clientY > r.bottom) sheet.close();
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') clearPreview();
  });
  field.addEventListener('keydown', event => {
    const key = {ArrowRight: 'right', ArrowLeft: 'left', '+': 'plus', '=': 'plus', '-': 'minus', Home: 'reset'}[event.key];
    if (!key || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    byKeyboard = true;
    field.focus({preventScroll: true});
    action(key);
  });
  field.addEventListener('focusin', e => {
    if (e.target.matches('.archive-card:focus-visible')) showPreview(e.target);
  });
  field.addEventListener('focusout', clearPreview);
  field.addEventListener('pointerleave', event => {
    clearPreview();
    // A fast mouse movement can leave the field before the drag threshold.
    // Captured drags continue outside the field until pointerup or cancel.
    if (event.pointerType === 'mouse' && !field.hasPointerCapture(event.pointerId)) {
      release(event);
    }
  });
  field.addEventListener('click', event => {
    const card = event.target.closest('.archive-card');
    if (!card || event.detail === 0) return;
    if (dragged) event.preventDefault();
    else if (touch) {
      event.preventDefault();
      details(sheet.querySelector('.archive-info'), Number(card.dataset.index));
      sheet.showModal();
    }
  });

  function gap() {
    const [a, b] = pointers.values();
    return Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
  }

  field.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.target.closest('.archive-info')) return;
    byKeyboard = false;
    touch = event.pointerType !== 'mouse';
    pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
    if (pointers.size === 1) {
      dragged = false;
      speed = 0;
      start = {x: event.clientX, y: event.clientY, position, time: event.timeStamp, travel: 0};
    } else if (pointers.size === 2) {
      dragged = true;
      speed = 0;
      start = {gap: gap(), zoom};
    }
  });

  field.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) {
      if (event.pointerType !== 'mouse') return;
      const card = event.target.closest('.archive-card:not([inert])');
      if (card || event.target.closest('.archive-info')) {
        clearTimeout(dismissTimer);
        dismissTimer = null;
        if (card) showPreview(card);
      } else if (hovered && !dismissTimer) {
        // Allow the pointer to cross the small gap beside a rotated print.
        dismissTimer = setTimeout(clearPreview, 85);
      }
      return;
    }
    pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
    if (pointers.size === 2) {
      move(target, start.zoom * gap() / start.gap);
      return;
    }
    if (pointers.size !== 1 || start.gap) return;
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    if (!dragged) {
      if (Math.hypot(dx, dy) < 6) return;
      dragged = true;
      start.vertical = !touch && Math.abs(dy) > Math.abs(dx);
      field.setPointerCapture(event.pointerId);
      field.classList.add('is-dragging');
    }
    const travel = (start.vertical ? dy : dx) / clamp(cardWidth * .43, 64, 142);
    const elapsed = Math.max(8, event.timeStamp - start.time);
    speed += ((travel - start.travel) / elapsed - speed) * .45;
    start.travel = travel;
    start.time = event.timeStamp;
    move(start.position + travel);
  });

  function release(event) {
    if (!pointers.delete(event.pointerId)) return;
    if (!pointers.size) {
      field.classList.remove('is-dragging');
      if (dragged) {
        const coast = !motion.matches && !start.gap && event.type === 'pointerup' &&
          event.timeStamp - start.time < 90 ? clamp(speed * 115, -1.4, 1.4) : 0;
        move(Math.round(target + coast));
      }
    }
  }
  field.addEventListener('pointerup', release);
  field.addEventListener('pointercancel', release);
  field.addEventListener('lostpointercapture', event => {
    // Ignore the implicit touch capture released by a child when a drag starts.
    if (event.target === field) release(event);
  });
  field.addEventListener('wheel', event => {
    // Leave ordinary wheel/trackpad scrolling to the surrounding document.
    if (!event.ctrlKey) return;
    event.preventDefault();
    move(target, targetZoom * Math.exp(-event.deltaY * .008));
  }, {passive: false});

  // The outgoing view floats over the new one, so the document adopts the
  // right height immediately. Cancel old transitions on a quick reversal.
  let switchEffects = [];
  function switchView(open) {
    switchEffects.forEach(effect => effect.cancel());
    switchEffects = [];
    const incoming = open ? list : view;
    const outgoing = open ? view : list;
    incoming.classList.remove('is-departing');
    incoming.inert = false;
    incoming.hidden = false;
    outgoing.inert = true;
    toggle.setAttribute('aria-expanded', open);
    toggle.innerHTML = open ? icon('spiral') + ' らせん表示' : icon('list') + ' リスト表示';
    if (!open) measure();
    if (motion.matches) {
      outgoing.hidden = true;
      return;
    }
    outgoing.classList.add('is-departing');
    const disappear = outgoing.animate([
      {opacity: 1, transform: 'none'},
      {opacity: 0, transform: open ? 'scale(1.08)' : 'translateY(14px)'}
    ], {duration: 230, easing: 'ease-out', fill: 'forwards'});
    disappear.onfinish = () => {
      if (!outgoing.inert) return;
      outgoing.hidden = true;
      outgoing.classList.remove('is-departing');
      disappear.cancel();
    };
    switchEffects.push(disappear, toggle.querySelector('svg').animate([
      {opacity: 0, transform: 'rotate(-35deg)'}, {opacity: 1, transform: 'none'}
    ], {duration: 330, easing: ease}));
    const appear = (el, transform, delay) => switchEffects.push(el.animate([
      {opacity: 0, transform}, {opacity: 1, transform: 'none'}
    ], {duration: open ? 390 : 500, delay, easing: ease, fill: 'backwards'}));
    if (open) {
      // Only stagger rows above the fold, regardless of the catalogue size.
      for (let i = 0; i < Math.min(10, list.children.length); i++) {
        appear(list.children[i], 'translateY(20px)', 100 + i * 34);
      }
    } else {
      appear(field, 'scale(.86)', 105);
      appear(get('.archive-bar'), 'translateY(12px)', 155);
    }
  }

  toggle.addEventListener('click', () => {
    clearPreview();
    if (!list.childElementCount) {
      works.forEach((work, index) => {
        const link = document.createElement('a');
        link.href = work.link;
        link.style.setProperty('--swatch', WorkCatalog.color(work));
        link.innerHTML = `<small>${number(index + 1)}</small><img loading="lazy" alt="">
          <div><strong></strong><span></span></div><span class="archive-year"></span>${icon('forward')}`;
        link.querySelector('.archive-year').textContent = work.year;
        link.querySelector('strong').textContent = plain(work.title);
        if (work.awards?.length) link.querySelector('div').append(WorkCatalog.honors(work.awards, 2));
        link.querySelector('span').textContent = work.appeal;
        cover(link.querySelector('img'), work);
        list.append(link);
      });
    }
    switchView(toggle.getAttribute('aria-expanded') !== 'true');
  });

  new ResizeObserver(measure).observe(field);
  measure();
  // Feature cards above the archive can change height during the initial fetch.
  if (location.hash === '#app' && !standalone) root.scrollIntoView({behavior: 'instant'});
}
