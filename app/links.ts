/**
 * Secrets go after the `#`, never in a path. Browsers keep that part to
 * themselves, so it stays out of server logs, analytics, and referrers.
 */
export const inviteLink = (origin: string, partyId: string, token: string) => `${origin}/p/${partyId}#${token}`;
export const homeLink = (tokens: string[]) => (tokens.length > 0 ? `/home#${tokens.join('.')}` : '/home');

/**
 * Runs in the page's <head>, before anything else loads: swaps the key after
 * the `#` for a cookie, takes it out of the address bar, and loads the page
 * again with that invite open. Until then, <html data-key> says how it's going.
 */
export const openKey = `(function () {
  function strip() { history.replaceState(history.state, '', location.pathname + location.search); }
  function open() {
    var key = location.hash.slice(1), html = document.documentElement;
    if (!/^\\/(p\\/|home$)/.test(location.pathname) || !/^[\\w.-]{16,}$/.test(key)) return;
    html.dataset.key = 'opening';
    fetch('/key', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: key }) })
      .then(function (response) {
        if (response.status === 404) { strip(); html.dataset.key = 'bad'; return; }
        if (!response.ok) throw new Error('Status ' + response.status);
        return response.json().then(function (body) {
          strip();
          if (body.same) delete html.dataset.key; else location.reload();
        });
      })
      .catch(function (error) { console.error(error); html.dataset.key = 'failed'; });
  }
  open();
  addEventListener('hashchange', open);
})();`;
