(() => {
  const hero = document.querySelector('.hero-section');
  const video = hero.querySelector('.hero-background-video');
  const toggle = hero.querySelector('.hero-background-toggle');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let heroIsVisible = false;
  let pausedByVisitor = false;

  function updatePlayback() {
    if (video.error) return;

    if (!heroIsVisible || document.hidden || reducedMotion.matches || pausedByVisitor) {
      video.pause();
      return;
    }

    toggle.hidden = false;
    if (!video.hasAttribute('src')) {
      video.muted = true;
      video.src = video.dataset.src;
    }
    // The still image remains visible if the browser blocks autoplay.
    video.play().catch(() => {});
  }

  video.addEventListener('playing', () => {
    video.classList.add('is-ready');
    toggle.textContent = '背景動画を一時停止';
  });

  video.addEventListener('pause', () => {
    toggle.textContent = '背景動画を再生';
  });

  video.addEventListener('error', () => {
    video.classList.remove('is-ready');
    toggle.hidden = true;
  });

  toggle.addEventListener('click', () => {
    pausedByVisitor = !video.paused;
    updatePlayback();
  });

  reducedMotion.addEventListener('change', updatePlayback);
  document.addEventListener('visibilitychange', updatePlayback);

  const observer = new IntersectionObserver(([entry]) => {
    heroIsVisible = entry.isIntersecting;
    updatePlayback();
  });
  observer.observe(hero);
})();
