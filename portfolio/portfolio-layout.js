// Both portfolio routes use the same site navigation and footer.
(() => {
  const site = new URL('../', document.currentScript.src);

  async function include(path, position) {
    const response = await fetch(new URL(path, site));
    if (!response.ok) throw new Error(path + ': ' + response.status);
    document.body.insertAdjacentHTML(position, await response.text());
  }

  include('navbar_O.html', 'afterbegin').catch(console.error);
  include('footer_O.html', 'beforeend').catch(console.error);
})();
