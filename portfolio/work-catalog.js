// One catalogue for the spiral, list, previews and project pages.
const WorkCatalog = (() => {
  const base = new URL('.', document.currentScript.src);
  const data = fetch(new URL('works.json', base)).then(response => {
    if (!response.ok) throw new Error('works.json: ' + response.status);
    return response.json();
  });

  function color(work) {
    return CSS.supports('color', work.color) ? work.color : '#578bc5';
  }

  function honors(awards, limit = awards.length) {
    const list = document.createElement('ul');
    list.className = 'award-list';
    list.setAttribute('aria-label', '受賞・選出実績');
    for (const award of awards.slice(0, limit)) {
      const item = document.createElement('li');
      const symbol = award.finalist ? 'ribbon' : 'trophy';
      if (award.finalist) item.className = 'finalist';
      item.innerHTML = `<svg aria-hidden="true"><use href="${base}work-icons.svg#${symbol}"></use></svg>
        <span></span> <strong></strong>`;
      item.querySelector('span').textContent = award.event;
      item.querySelector('strong').textContent = award.name;
      list.append(item);
    }
    if (limit < awards.length) {
      const more = document.createElement('li');
      more.className = 'awards-more';
      more.textContent = 'ほか' + (awards.length - limit) + '件';
      list.append(more);
    }
    return list;
  }

  return {data, color, honors};
})();
