/*!
 * ONE — the representative as a bubble on the business's own site:
 *   <script async src="https://app.one01.io/w.js?SLUG"></script>
 * It adds one button and, when pressed, a frame with the customer page. It reads
 * nothing from the page it sits on.
 */
(function () {
  var me = document.currentScript;
  if (!me || window.__oneRep) return;
  var from = new URL(me.src), slug = from.search.slice(1).split('&')[0].toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{2,39}$/.test(slug)) return;
  window.__oneRep = true;
  var left = me.getAttribute('data-side') === 'left';
  var API = 'https://dkkxecnfqkcpjjapbesy.supabase.co/functions/v1/rep?forceFunctionRegion=ap-southeast-2';
  var PK = 'sb_publishable_gDnOUz82cx0AflfmFoTL5A_SNbWeasq'; // public by design

  function start(p) {
    // a page the business didn't write never speaks on a site as if it did
    if (!p.active || p.web) return;
    var host = document.createElement('div'), root = host.attachShadow({ mode: 'open' });
    host.style.cssText = 'position:fixed;z-index:2147483000;bottom:0;' + (left ? 'left' : 'right') + ':0';
    root.innerHTML = '<style>' +
      '*{box-sizing:border-box}' +
      '.b{position:fixed;bottom:calc(env(safe-area-inset-bottom,0px) + 18px);' + (left ? 'left' : 'right') + ':18px;width:62px;height:62px;border-radius:50%;border:0;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:10px;box-shadow:0 6px 22px rgba(15,30,40,.28)}' +
      '.b i{width:8px;height:14px;border-radius:5px;background:#fff;animation:k 5s infinite}' +
      '.b.x i{animation:none;height:22px;width:3px;margin:0 -6px}.b.x i:first-child{transform:rotate(45deg)}.b.x i:last-child{transform:rotate(-45deg)}' +
      '@keyframes k{0%,95%,100%{transform:scaleY(1)}97%{transform:scaleY(.1)}}' +
      '.b:focus-visible{outline:3px solid #fff;outline-offset:-7px}' +
      '.f{position:fixed;bottom:calc(env(safe-area-inset-bottom,0px) + 92px);' + (left ? 'left' : 'right') + ':18px;width:min(390px,calc(100vw - 36px));height:min(640px,calc(100dvh - 120px));border:0;border-radius:18px;background:#EEF2F4;box-shadow:0 14px 50px rgba(15,30,40,.32)}' +
      '[hidden]{display:none}' +
      '@media (prefers-reduced-motion:reduce){.b i{animation:none}}' +
      '</style><button class="b" type="button" aria-expanded="false"><i></i><i></i></button>';
    var b = root.querySelector('.b'), f = null;
    b.style.background = /^#[0-9a-f]{6}$/i.test(p.accent) ? p.accent : '#0B6B4F';
    function name(open) { b.setAttribute('aria-label', (open ? 'לסגור את השיחה עם ' : 'לדבר עם הנציג הדיגיטלי של ') + p.name); b.setAttribute('aria-expanded', String(open)); b.classList.toggle('x', open); }
    name(false);
    b.onclick = function () {
      if (!f) {
        f = document.createElement('iframe');
        f.className = 'f'; f.title = 'הנציג הדיגיטלי של ' + p.name; f.hidden = true;
        f.src = from.origin + '/r/?' + slug + '&in';
        root.appendChild(f);
      }
      f.hidden = !f.hidden;
      name(!f.hidden);
      if (!f.hidden) f.focus();
    };
    root.addEventListener('keydown', function (e) { if (e.key === 'Escape' && f && !f.hidden) { f.hidden = true; name(false); b.focus(); } });
    document.body.appendChild(host);
  }
  function go() {
    fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: PK, Authorization: 'Bearer ' + PK }, body: JSON.stringify({ action: 'view', slug: slug }) })
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (p) { if (p) start(p); }).catch(function () { /* the site works without us */ });
  }
  if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
})();
