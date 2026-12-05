/*
 * shop — the catalog, the appointment and the order, inside the customer page.
 * The server decides every price, sum and free time; what is added up here is
 * only for showing. Loaded by /r/ when the business sells something.
 */
window.ONEshop = function (one) {
  'use strict';
  var el = one.el, slug = one.slug, accent = getComputedStyle(document.documentElement).getPropertyValue('--accent') || '#0B6B4F';
  var API = one.API.replace('/rep?', '/shop?');
  var cat = null, cart = [], mode = null, food = false;
  // who sent them here, and the hours they asked for and didn't get (a count, never a person)
  var url = new URLSearchParams(location.search), BY = url.get('by') || undefined, misses;
  var CK = 'one_cart_' + slug, OK = 'one_orders', WK = 'one_me', MK = 'one_miss_' + slug;
  function get(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  misses = get(MK, []).concat(url.get('m') || []).slice(-5);
  function call(b) { b.slug = b.slug || slug; return one.call(b, API); }
  function money(a) { return (a / 100).toFixed(a % 100 === 0 ? 0 : 2) + ' ₪'; }
  function button(cls, txt, fn) { var b = el('button', cls, txt); b.type = 'button'; b.onclick = fn; return b; }
  var ERR = {
    taken: 'השעה הזאת נתפסה בינתיים. אפשר לבחור אחרת.', phone: 'מספר הטלפון לא נראה תקין.', name: 'חסר שם.', address: 'חסרה כתובת למשלוח.', min: 'ההזמנה קטנה מהמינימום למשלוח.',
    closed_now: 'העסק סגור עכשיו. אפשר לבחור שעה.', time: 'צריך לבחור שעה פנויה.', options: 'באחד הפריטים חסרה בחירה.', item_gone: 'אחד הפריטים כבר לא נמכר.', item_out: 'אחד הפריטים אזל.',
    slow_down: 'נשלחו הרבה בקשות היום מהחיבור הזה.', inactive: 'אי אפשר לשלוח בקשות כרגע.', late: 'כבר אי אפשר לבטל כאן. כדאי לכתוב לעסק.', how: 'אפשרות המסירה הזאת לא זמינה.',
    cutoff: 'לפי מדיניות הביטול של העסק, כבר מאוחר מדי לשנות כאן. אפשר לכתוב לעסק.', staff: 'איש הצוות הזה לא נותן את השירות הזה.',
    full: 'המקום האחרון במפגש הזה נתפס בינתיים. אפשר לבחור מפגש אחר.', gone: 'המפגש הזה בוטל או שכבר התחיל.', already: 'המספר הזה כבר רשום למפגש הזה.',
    'class': 'זה שיעור קבוצתי: נרשמים דרך אחד המפגשים שלו.',
    answers: 'השאלות של העסק השתנו בינתיים. צריך לרענן את העמוד ולמלא שוב.', agree: 'צריך לסמן שהפרטים נכונים.', no_health: 'העסק כבר לא מבקש הצהרת בריאות.',
    amount: 'הסכום הזה לא מוצע. אפשר לבחור אחד מהסכומים.', no_gifts: 'העסק לא מציע כרגע שוברי מתנה.', not_found: 'לא נמצא.'
  };
  var GK = 'one_gifts', GIFT = null; // vouchers asked for from this browser; a voucher this visit is booked with
  function why(e) { return ERR[e.message] || 'משהו לא עבד. כדאי לבדוק את החיבור ולנסות שוב.'; }

  /* ── days as people say them ── */
  var today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
  function plus(d, n) { return new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10); }
  function dayName(d) {
    var t = new Date(d + 'T12:00:00Z'), w = new Intl.DateTimeFormat('he-IL', { weekday: 'long', timeZone: 'UTC' }).format(t);
    return (d === today ? 'היום' : d === plus(today, 1) ? 'מחר' : w) + ' ' + t.getUTCDate() + '.' + (t.getUTCMonth() + 1);
  }
  function on(d) { return (d === today || d === plus(today, 1) ? '' : 'ב') + dayName(d); }
  /* ── the business's cancellation policy ── */
  function policy(h) { return 'אפשר לבטל או להזיז בעצמך עד ' + (h === 1 ? 'שעה' : h === 2 ? 'שעתיים' : h + ' שעות') + ' לפני התור. אחרי זה, דרך העסק.'; }
  function isLocked(at) { return !!at && Date.now() >= Date.parse(at); }
  function whenOf(iso) { var t = new Date(iso), f = function (o) { return new Intl.DateTimeFormat('en-GB', Object.assign({ timeZone: 'Asia/Jerusalem' }, o)).format(t); }; return dayName(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(t)) + ', ' + f({ hour: '2-digit', minute: '2-digit' }); }

  /* ── pictures ── a file that starts with art- was drawn by ONE, and that is always said */
  function art(u) { return !!u && u.indexOf('/art-') > -1; }
  function img(u, cls) { var i = el('img', cls || ''); i.src = u; i.alt = ''; i.loading = 'lazy'; i.onerror = function () { i.remove(); }; return i; }

  /* ── lines ── */
  function item(id) { return cat.items.find(function (x) { return x.id === id; }); }
  function each(l) { var it = item(l.id); return it.price === null ? null : it.options.reduce(function (n, o, i) { return n + (l.picks[i] || []).reduce(function (m, c) { return m + o.choices[c].add; }, 0); }, it.price); }
  function picked(l) { var it = item(l.id); return it.options.map(function (o, i) { return (l.picks[i] || []).map(function (c) { return o.choices[c].name; }).join(', '); }).filter(Boolean).join(', '); }
  function whole(l) { return item(l.id).options.every(function (o, i) { var n = (l.picks[i] || []).length; return n >= o.min && n <= o.max; }); }
  function sum(ls) { var s = 0, open = false; ls.forEach(function (l) { var e = each(l); if (e === null) open = true; else s += e * l.qty; }); return { s: s, open: open }; }
  function total(ls) { var t = sum(ls); return t.open ? (t.s ? money(t.s) + ' ועוד בתיאום' : 'המחיר בתיאום') : money(t.s); }
  function minutes(ls) { return ls.reduce(function (n, l) { return n + (item(l.id).minutes || 0); }, 0); }
  /* ── the team: who does all of these, and a name by chair ── */
  function able(ls) { return (cat.staff || []).filter(function (s) { return !ls.some(function (l) { return s.not.indexOf(l.id) > -1; }); }); }
  function staffOf(seat) { var s = (cat.staff || []).find(function (x) { return x.seat === seat; }); return s ? s.name : ''; }
  function fresh(id) { var it = item(id); return { id: id, qty: 1, picks: it.options.map(function (o) { return o.min === 1 && o.max === 1 ? [0] : []; }) }; }
  function save() { set(CK, cart); bar(); marks(); }

  /* ── sheets ── */
  function sheet(title) {
    var d = el('dialog', 'sheet'), head = el('div', 'sh-head'), body = el('div', 'sh-body');
    head.appendChild(el('h2', '', title));
    var x = button('sh-x', '✕', function () { d.close(); }); x.setAttribute('aria-label', 'סגירה'); head.appendChild(x);
    d.appendChild(head); d.appendChild(body);
    d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
    d.addEventListener('close', function () { d.remove(); });
    document.body.appendChild(d); d.showModal();
    return { d: d, body: body };
  }
  function chips(list, on, pick, multi) {
    var box = el('div', 'pills');
    list.forEach(function (c, i) {
      var b = button('', c, function () { pick(i, b); if (!multi) box.querySelectorAll('button').forEach(function (z) { z.setAttribute('aria-pressed', String(z === b)); }); });
      b.setAttribute('aria-pressed', String(on(i))); box.appendChild(b);
    });
    return box;
  }

  /** One item: what it is, its choices, and adding it. `done` gets the line. */
  function itemSheet(id, line, done) {
    var it = item(id), l = line || fresh(id), s = sheet(it.name), go;
    if (it.photo) { s.body.appendChild(img(it.photo, 'big')); if (art(it.photo)) s.body.appendChild(el('p', 'quiet', 'תמונה להמחשה, נוצרה ב-AI.')); }
    if (it.about) s.body.appendChild(el('p', 'quiet', it.about));
    function price() { var e = each(l); go.textContent = (line ? 'לשמור' : mode === 'service' ? 'לבחור' : 'להוסיף') + (e === null ? '' : ', ' + money(e * l.qty)); go.disabled = !whole(l); }
    it.options.forEach(function (o, i) {
      s.body.appendChild(el('h3', '', o.name + (o.min ? '' : ' (לא חובה)') + (o.max > 1 ? ', עד ' + o.max : '')));
      s.body.appendChild(chips(o.choices.map(function (c) { return c.name + (c.add ? ' +' + money(c.add) : ''); }), function (c) { return l.picks[i].indexOf(c) > -1; }, function (c, b) {
        var p = l.picks[i], at = p.indexOf(c);
        if (o.max === 1) l.picks[i] = at > -1 && !o.min ? [] : [c];
        else if (at > -1) p.splice(at, 1); else if (p.length < o.max) p.push(c);
        if (o.max > 1 || !l.picks[i].length) b.setAttribute('aria-pressed', String(l.picks[i].indexOf(c) > -1));
        price();
      }, o.max > 1 || !o.min));
    });
    if (it.options.some(function (o) { return o.max === 1 && !o.min; })) { // a choice that can be taken back needs its neighbours cleared too
      s.body.querySelectorAll('.pills').forEach(function (box, i) { var o = it.options[i]; if (o.max === 1 && !o.min) box.addEventListener('click', function () { box.querySelectorAll('button').forEach(function (z, c) { z.setAttribute('aria-pressed', String(l.picks[i].indexOf(c) > -1)); }); }); });
    }
    var row = el('div', 'sh-go');
    if (it.kind === 'product') row.appendChild(stepper(l, price));
    go = button('go', '', function () { s.d.close(); done(l); }); row.appendChild(go); s.body.appendChild(row); price();
  }
  function stepper(l, change) {
    var box = el('div', 'step'), n = el('span', '', String(l.qty));
    function to(d) { l.qty = Math.max(1, Math.min(50, l.qty + d)); n.textContent = l.qty; change(); }
    var m = button('', '−', function () { to(-1); }), p = button('', '+', function () { to(1); });
    m.setAttribute('aria-label', 'פחות'); p.setAttribute('aria-label', 'עוד');
    box.appendChild(p); box.appendChild(n); box.appendChild(m); return box;
  }

  /* ── the catalog ── */
  var panel = document.getElementById('cat'), barEl = document.getElementById('bar');
  function draw() {
    panel.replaceChildren();
    var sh = cat.shop, bits = [];
    if (Object.keys(sh.hours).length) bits.push(cat.open ? 'פתוח עכשיו' : 'סגור עכשיו');
    if (mode === 'shop') { if (sh.pickup) bits.push('איסוף' + (sh.address ? ' מ' + sh.address : '')); if (sh.delivery) bits.push('משלוח ' + (sh.fee ? money(sh.fee) : 'בלי תוספת') + (sh.min ? ', מ-' + money(sh.min) : '') + (sh.area ? ', ' + sh.area : '')); }
    else if (sh.address) bits.push(sh.address);
    if (bits.length) panel.appendChild(el('p', 'quiet info', bits.join(' · ')));
    var pics = cat.items.filter(function (x) { return x.photo; }), drawn = pics.filter(function (x) { return art(x.photo); });
    // clothes and gifts are chosen by looking: big pictures, two in a row
    panel.classList.toggle('grid', mode === 'shop' && !food && pics.length > 2 && pics.length >= cat.items.length * .7);
    var groups = [];
    cat.items.forEach(function (it) { var g = groups.find(function (x) { return x.n === it.section; }); if (!g) groups.push(g = { n: it.section, l: [] }); g.l.push(it); });
    if (groups.length > 2) {
      var nav = el('div', 'pills strip');
      groups.forEach(function (g, i) { nav.appendChild(button('', g.n || 'עוד', function () { document.getElementById('sec' + i).scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); })); });
      panel.appendChild(nav);
    }
    groups.forEach(function (g, i) {
      var s = el('section'); s.id = 'sec' + i;
      if (g.n) s.appendChild(el('h2', '', g.n));
      g.l.forEach(function (it) {
        var b = button('it', '', function () { tap(it); }), t = el('span', 't');
        b.dataset.id = it.id; b.disabled = it.state === 'out';
        t.appendChild(el('strong', '', it.name));
        if (it.about) t.appendChild(el('span', 'quiet', it.about));
        t.appendChild(el('span', 'pr', [it.state === 'out' ? 'אזל' : it.price === null ? 'המחיר בתיאום' : (it.options.some(function (o) { return o.choices.some(function (c) { return c.add; }); }) ? 'מ-' : '') + money(it.price) + (it.cap ? ' לאדם' : ''), it.minutes ? it.minutes + ' דק׳' : '', it.cap ? 'שיעור קבוצתי' : ''].filter(Boolean).join(' · ')));
        b.appendChild(t);
        if (it.photo) b.appendChild(img(it.photo)); else if (pics.length) b.appendChild(el('span', 'nopic'));
        b.appendChild(el('i', 'mark')); s.appendChild(b);
      });
      panel.appendChild(s);
    });
    if (drawn.length) panel.appendChild(el('p', 'quiet info', drawn.length === pics.length ? 'התמונות להמחשה ונוצרו ב-AI.' : 'חלק מהתמונות להמחשה ונוצרו ב-AI. כתוב על כל אחת כשפותחים אותה.'));
    if (sh.gifts) { // a voucher: asked for here, paid to the business, turned on by the business
      var gs = el('section'), gb = button('it', '', function () { giftSheet(); }), gt = el('span', 't');
      gs.appendChild(el('h2', '', 'שובר מתנה'));
      gt.appendChild(el('strong', '', 'לקנות שובר מתנה'));
      gt.appendChild(el('span', 'quiet', 'סכום' + (mode === 'service' ? ' או טיפול' : '') + ', עם ברכה, בקישור ששולחים למי שרוצים'));
      gb.appendChild(gt); gb.appendChild(el('i', 'mark', '+')); gs.appendChild(gb); panel.appendChild(gs);
    }
    marks();
  }
  function tap(it) {
    if (it.cap) { classSheet(it); return; } // a class isn't a time of its own: a place in one of its sessions
    var have = cart.find(function (l) { return l.id === it.id; });
    if (mode === 'service' && have) { cart.splice(cart.indexOf(have), 1); save(); return; }
    if (mode === 'service' && !it.options.length) { cart.push(fresh(it.id)); save(); return; }
    itemSheet(it.id, null, function (l) {
      var same = cart.find(function (x) { return x.id === l.id && JSON.stringify(x.picks) === JSON.stringify(l.picks); });
      if (same && mode === 'shop') same.qty = Math.min(50, same.qty + l.qty); else cart.push(l);
      save();
    });
  }
  function marks() {
    panel.querySelectorAll('.it[data-id]').forEach(function (b) {
      var n = cart.filter(function (l) { return l.id === Number(b.dataset.id); }).reduce(function (a, l) { return a + l.qty; }, 0), m = b.querySelector('.mark');
      m.textContent = n ? (mode === 'service' ? '✓' : n) : '+'; b.classList.toggle('on', n > 0);
    });
  }
  function bar() {
    barEl.hidden = !cart.length || panel.hidden;
    if (barEl.hidden) return;
    barEl.replaceChildren(el('span', '', total(cart) + (minutes(cart) ? ' · ' + minutes(cart) + ' דק׳' : '')), button('go', mode === 'service' ? 'לבחור שעה' : 'להזמנה', function () { checkout({ lines: cart }); }));
  }

  /* ── time ── */
  function near(slots, time) {
    if (!time) return slots;
    var m = function (t) { return t.slice(0, 2) * 60 + +t.slice(3); };
    return slots.slice().sort(function (a, b) { return Math.abs(m(a) - m(time)) - Math.abs(m(b) - m(time)); });
  }
  /** Days, then times of the chosen day. `st` holds date and time. */
  function timePicker(box, days, st, change) {
    if (!days.length) { box.replaceChildren(el('p', 'quiet', 'אין כרגע שעות פנויות. אפשר לכתוב לעסק כאן בשיחה.')); return; }
    if (!days.some(function (d) { return d.date === st.date; })) { st.date = days[0].date; st.time = null; }
    function times() {
      var d = days.find(function (x) { return x.date === st.date; });
      if (st.time && d.slots.indexOf(st.time) < 0) st.time = null;
      var t = chips(d.slots, function (i) { return d.slots[i] === st.time; }, function (i) { st.time = d.slots[i]; change(); }); t.classList.add('times');
      box.replaceChildren(dd, t); change();
    }
    var dd = chips(days.map(function (d) { return dayName(d.date); }), function (i) { return days[i].date === st.date; }, function (i) { st.date = days[i].date; times(); }); dd.classList.add('strip');
    times();
  }

  /* ── a full day ── */
  function waitFor(lines, date, seat) {
    var me = get(WK, {}), s = sheet('להודיע לי אם מתפנה'), st = { date: date || today, name: me.name || '', phone: me.phone || '' }, err = el('p', 'oops'), go; err.hidden = true; err.setAttribute('role', 'alert');
    function ready() { go.disabled = !cat.demo && (st.name.trim().length < 2 || st.phone.replace(/\D/g, '').length < 9); }
    s.body.appendChild(el('p', 'quiet', 'אם מתפנה שעה ' + (seat && staffOf(seat) ? 'אצל ' + staffOf(seat) + ' ' : '') + 'שמתאימה לך, העסק יכול לכתוב לך בוואטסאפ עם קישור. מי שנכנס ראשון תופס את השעה.'));
    var list = []; for (var i = 0; i < 7; i++) list.push(plus(today, i));
    if (list.indexOf(st.date) < 0) list.push(st.date);
    var dd = chips(list.map(dayName), function (i) { return list[i] === st.date; }, function (i) { st.date = list[i]; }); dd.classList.add('strip'); s.body.appendChild(dd);
    if (cat.demo) s.body.appendChild(el('p', 'quiet', 'זו הדגמה: שום פרט לא נשמר.'));
    else {
      s.body.appendChild(field('שם', st.name, { autocomplete: 'name', maxlength: 60 }, function (v) { st.name = v; ready(); }));
      s.body.appendChild(field('טלפון', st.phone, { type: 'tel', autocomplete: 'tel', inputmode: 'tel', dir: 'ltr', maxlength: 20 }, function (v) { st.phone = v; ready(); }));
    }
    go = button('go wide', 'להיכנס לרשימה', function () {
      go.disabled = true; err.hidden = true;
      call({ action: 'wait', lines: lines, date: st.date, seat: seat || undefined, name: st.name, phone: st.phone }).then(function (d) {
        if (!cat.demo) set(WK, { name: st.name, phone: st.phone, address: me.address });
        s.d.close(); one.show('chat');
        var c = el('div', 'deal'); c.appendChild(el('p', 'yes', dayName(st.date) + ': נכנסת לרשימת ההמתנה.')); c.appendChild(el('p', 'quiet', 'הפרטים נמחקים אחרי שהיום עובר.'));
        if (d.ref) c.appendChild(button('tx', 'לצאת מהרשימה', function () { call({ action: 'leave', ref: d.ref }).then(function () { c.remove(); }); }));
        one.log.appendChild(c); one.down();
      }).catch(function (e) { err.textContent = why(e); err.hidden = false; ready(); });
    });
    s.body.appendChild(err); s.body.appendChild(go); ready();
  }

  /* ── group classes: a place in one of the sessions. How many are left is the server's count. ── */
  function dayOf(iso) { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date(iso)); }
  function each1(x) { return x.price === null ? 'המחיר בתיאום' : money(x.price) + (x.open ? ' ועוד בתיאום' : '') + ' לאדם'; }
  function left(n) { return n === 0 ? 'מלא' : n === 1 ? 'נשאר מקום אחד' : 'נשארו ' + n + ' מקומות'; }
  function sessionsOf(id) { return call({ action: 'classes', item: id || undefined }).then(function (d) { return d.classes; }); }
  /** All the sessions of a class ahead, in a sheet; choosing one opens its form there. */
  function classSheet(it) {
    var s = sheet(it.name), box = el('div');
    if (it.photo) { s.body.appendChild(img(it.photo, 'big')); if (art(it.photo)) s.body.appendChild(el('p', 'quiet', 'תמונה להמחשה, נוצרה ב-AI.')); }
    if (it.about) s.body.appendChild(el('p', 'quiet', it.about));
    s.body.appendChild(el('p', 'quiet', ['שיעור קבוצתי', it.minutes ? it.minutes + ' דק׳' : '', it.price === null ? 'המחיר בתיאום' : money(it.price) + ' לאדם'].filter(Boolean).join(' · ')));
    s.body.appendChild(box); box.appendChild(el('p', 'quiet', 'בודק מפגשים…'));
    sessionsOf(it.id).then(function (list) {
      box.replaceChildren();
      if (!list.length) { box.appendChild(el('p', 'quiet', 'אין כרגע מפגשים פתוחים להרשמה. אפשר לכתוב לעסק כאן בשיחה.')); return; }
      box.appendChild(el('h3', '', 'לבחור מפגש'));
      list.slice(0, 40).forEach(function (x) {
        var b = button('it', '', function () { joinForm(s, x); }), t = el('span', 't');
        b.disabled = x.left === 0;
        t.appendChild(el('strong', '', whenOf(x.starts_at)));
        t.appendChild(el('span', 'pr', [x.who ? 'אצל ' + x.who : '', left(x.left)].filter(Boolean).join(' · ')));
        b.appendChild(t); box.appendChild(b);
      });
    }).catch(function (e) { box.replaceChildren(el('p', 'oops', why(e))); });
  }
  /** One session: who they are, and a place. Nothing is paid here. */
  function joinForm(s, x) {
    var me = get(WK, {}), sh = cat.shop, st = { name: me.name || '', phone: me.phone || '', note: '', again: false }, err = el('p', 'oops'), go;
    err.hidden = true; err.setAttribute('role', 'alert');
    function ready() { go.disabled = !cat.demo && (st.name.trim().length < 2 || st.phone.replace(/\D/g, '').length < 9); }
    s.body.replaceChildren(el('strong', '', x.what), el('p', 'quiet', [whenOf(x.starts_at), x.who ? 'אצל ' + x.who : '', sh.address, each1(x)].filter(Boolean).join(' · ')), el('p', x.left <= 2 ? 'need' : 'quiet', left(x.left)));
    if (cat.demo) s.body.appendChild(el('p', 'quiet', 'זו הדגמה: ההרשמה לא מגיעה לעסק אמיתי, ופרטים אישיים לא נשמרים.'));
    else {
      s.body.appendChild(field('שם', st.name, { autocomplete: 'name', maxlength: 60 }, function (v) { st.name = v; ready(); }));
      s.body.appendChild(field('טלפון', st.phone, { type: 'tel', autocomplete: 'tel', inputmode: 'tel', dir: 'ltr', maxlength: 20 }, function (v) { st.phone = v; ready(); }));
      s.body.appendChild(field('הערה (לא חובה)', '', { rows: 2, maxlength: 300 }, function (v) { st.note = v; }));
      var tick = el('label', 'tick'), box = el('input'), says = el('span', '', 'להזכיר לי כשיגיע הזמן לפעם הבאה (הודעה מהעסק בוואטסאפ, אפשר לבטל בכל רגע)');
      box.type = 'checkbox'; box.checked = false; says.id = 'class-again'; box.setAttribute('aria-labelledby', 'class-again');
      box.onchange = function () { st.again = box.checked; };
      tick.appendChild(box); tick.appendChild(says); s.body.appendChild(tick);
    }
    s.body.appendChild(el('p', 'quiet', 'התשלום הוא מול העסק. כאן לא משלמים ולא מכניסים כרטיס.' + (sh.auto ? '' : ' המקום שלך אחרי שהעסק מאשר.')));
    if (sh.cutoff) s.body.appendChild(el('p', 'quiet', policy(sh.cutoff)));
    if (sh.deposit && !cat.demo) s.body.appendChild(el('p', 'quiet', 'העסק מבקש מקדמה של ' + money(sh.deposit) + '. ' + (sh.auto ? 'אחרי ההרשמה' : 'אחרי שהעסק יאשר') + ' יופיע כאן הקישור של העסק לתשלום. ONE לא רואה את התשלום ולא מחזירה כסף.'));
    go = button('go wide', sh.auto ? 'להירשם' : 'לשלוח בקשה להירשם', function () {
      go.disabled = true; err.hidden = true; go.textContent = 'שולח…';
      if (!cat.demo) set(WK, { name: st.name, phone: st.phone, address: me.address });
      call({ action: 'join', id: x.id, name: st.name, phone: st.phone, note: st.note, again: st.again === true, token: one.token() || undefined }).then(function (d) {
        set(OK, [{ ref: d.ref, slug: slug }].concat(get(OK, [])).slice(0, 20));
        s.d.close(); one.show('chat'); status(); one.down();
        if (d.health) declareFor(d.ref, st.name);
      }).catch(function (e) { err.textContent = why(e); err.hidden = false; go.textContent = 'לנסות שוב'; ready(); });
    });
    s.body.appendChild(err); s.body.appendChild(go); ready();
  }
  /** In the conversation: the sessions with room, that day's first. `id`: a session somebody sent a link to. */
  function classCard(it, day, id) {
    var c = el('div', 'deal'), box = el('div');
    c.appendChild(el('strong', '', it.name)); c.appendChild(el('p', 'quiet', ['שיעור קבוצתי', it.minutes ? it.minutes + ' דק׳' : '', it.price === null ? 'המחיר בתיאום' : money(it.price) + ' לאדם'].filter(Boolean).join(' · ')));
    c.appendChild(box); box.appendChild(el('p', 'quiet', 'בודק מפגשים…'));
    one.log.appendChild(c); one.down();
    sessionsOf(it.id).then(function (list) {
      var room = list.filter(function (x) { return x.left > 0; }), that = id && list.find(function (x) { return x.id === id; });
      var mine = that && that.left > 0 ? [that] : day ? room.filter(function (x) { return dayOf(x.starts_at) === day; }) : [];
      box.replaceChildren();
      if (that && !that.left) box.appendChild(el('p', '', whenOf(that.starts_at) + ': המפגש מלא.'));
      if (!room.length) { box.appendChild(el('p', 'quiet', list.length ? 'כל המפגשים הקרובים מלאים. אפשר לכתוב לעסק כאן בשיחה.' : 'אין כרגע מפגשים פתוחים להרשמה. אפשר לכתוב לעסק כאן בשיחה.')); one.down(); return; }
      if (day && !mine.length && !id) box.appendChild(el('p', '', dayName(day) + ' אין מפגש עם מקום. הקרובים:'));
      var some = (mine.length ? mine : room).slice(0, 4);
      box.appendChild(chips(some.map(function (x) { return whenOf(x.starts_at) + (x.who ? ', ' + x.who : '') + ' · ' + left(x.left); }), function () { return false; }, function (i) { joinForm(sheet(it.name), some[i]); }));
      if (room.length > some.length) box.appendChild(button('tx', 'לכל המפגשים', function () { classSheet(it); }));
      one.down();
    }).catch(function (e) { box.replaceChildren(el('p', 'oops', why(e))); });
  }

  /* ── sending ── */
  function field(label, v, attrs, change) {
    var w = el('label', 'fl', label), i = el(attrs.rows ? 'textarea' : 'input'); Object.keys(attrs).forEach(function (k) { i.setAttribute(k, attrs[k]); });
    i.value = v || ''; i.oninput = function () { change(i.value); }; w.appendChild(i); return w;
  }
  function checkout(o) {
    var lines = o.lines, me = get(WK, {}), booking = minutes(lines) > 0, sh = cat.shop;
    var st = { date: o.day || null, time: o.time || null, how: sh.pickup ? 'pickup' : 'delivery', asap: !booking && cat.open && !o.time, seat: Number(o.seat) || 0, name: me.name || '', phone: me.phone || '', address: me.address || '', note: '', again: false };
    var s = sheet(booking ? 'לקבוע תור' : 'ההזמנה שלך'), list = el('div', 'ls'), whoBox = el('div'), timeBox = el('div'), sumEl = el('p', 'sum'), err = el('p', 'oops'), go; err.hidden = true; err.setAttribute('role', 'alert');
    function ready() {
      var t = sum(lines), fee = !booking && st.how === 'delivery' ? sh.fee : 0, low = fee !== undefined && !booking && st.how === 'delivery' && t.s < sh.min;
      sumEl.textContent = 'סך הכול: ' + (t.open ? total(lines) : money(t.s + fee)) + (fee ? ' (כולל משלוח ' + money(fee) + ')' : '') + (low ? '. מינימום למשלוח: ' + money(sh.min) : '');
      go.disabled = low || !lines.length || !lines.every(whole) || !(st.asap || st.time) || (!cat.demo && (st.name.trim().length < 2 || st.phone.replace(/\D/g, '').length < 9)) || (!cat.demo && st.how === 'delivery' && !booking && !st.address.trim());
    }
    function drawLines() {
      list.replaceChildren();
      lines.forEach(function (l, i) {
        var r = el('div', 'l'), t = el('div', 't'), e = each(l), it = item(l.id);
        t.appendChild(el('strong', '', it.name)); if (picked(l)) t.appendChild(el('span', 'quiet', picked(l)));
        if (!whole(l)) t.appendChild(el('span', 'need', 'חסרה בחירה'));
        r.appendChild(t);
        if (it.kind === 'product') r.appendChild(stepper(l, function () { drawLines(); ready(); if (lines === cart) save(); }));
        r.appendChild(el('span', 'pr', e === null ? 'בתיאום' : money(e * l.qty)));
        if (it.options.length) r.appendChild(button('tx', 'שינוי', function () { itemSheet(l.id, l, function () { drawLines(); ready(); if (lines === cart) save(); }); }));
        r.appendChild(button('tx', 'הסרה', function () { lines.splice(i, 1); if (lines === cart) save(); if (!lines.length) { s.d.close(); return; } drawLines(); slots(); }));
        list.appendChild(r);
      });
    }
    function slots() {
      if (st.asap) { timeBox.replaceChildren(); ready(); return; }
      if (!lines.every(whole)) { timeBox.replaceChildren(el('p', 'quiet', 'קודם להשלים את הבחירות למעלה.')); ready(); return; }
      // with a team: a person, or anybody who does all of it
      var can = booking ? able(lines) : [];
      if (!can.some(function (x) { return x.seat === st.seat; })) st.seat = 0;
      whoBox.replaceChildren();
      if (can.length > 1) { var pick = [{ seat: 0, name: 'לא משנה' }].concat(can); whoBox.appendChild(el('h3', '', 'אצל מי')); whoBox.appendChild(chips(pick.map(function (x) { return x.name; }), function (i) { return pick[i].seat === st.seat; }, function (i) { st.seat = pick[i].seat; st.time = null; slots(); })); }
      else if (can.length === 1 && (cat.staff || []).length > 1) whoBox.appendChild(el('p', 'quiet', 'אצל ' + can[0].name));
      timeBox.replaceChildren(el('p', 'quiet', 'בודק שעות פנויות…'));
      call({ action: 'slots', lines: lines, seat: st.seat || undefined }).then(function (d) { if (d.nobody) { timeBox.replaceChildren(el('p', 'quiet', 'אף אחד בצוות לא נותן את כל השירותים האלה באותו תור. אפשר לקבוע כל אחד בנפרד, או לכתוב לעסק כאן בשיחה.')); ready(); return; } timePicker(timeBox, d.days, st, ready); if (booking) timeBox.appendChild(button('tx', 'אין שעה שמתאימה? להודיע לי אם מתפנה', function () { s.d.close(); waitFor(lines, st.date, st.seat); })); ready(); }).catch(function (e) { timeBox.replaceChildren(el('p', 'oops', why(e))); });
    }
    go = button('go wide', booking ? (sh.auto ? 'לקבוע את התור' : 'לשלוח בקשה לתור') : 'לשלוח את ההזמנה', function () {
      go.disabled = true; err.hidden = true; go.textContent = 'שולח…';
      set(WK, { name: st.name, phone: st.phone, address: st.address });
      call({ action: 'place', lines: lines, date: st.asap ? undefined : st.date, time: st.asap ? undefined : st.time, how: booking ? undefined : st.how, seat: booking ? st.seat || undefined : undefined, name: st.name, phone: st.phone, address: st.address, note: st.note, again: booking && st.again === true, token: one.token() || undefined, by: BY, miss: misses, gift: GIFT || undefined }).then(function (d) {
        set(OK, [{ ref: d.ref, slug: slug }].concat(get(OK, [])).slice(0, 20)); set(MK, []); misses = [];
        if (lines === cart) { cart = []; save(); }
        GIFT = null; // one visit per voucher
        s.d.close(); one.show('chat'); status(); one.down();
        if (d.health) declareFor(d.ref, st.name);
      }).catch(function (e) {
        err.textContent = why(e); err.hidden = false; go.textContent = 'לנסות שוב'; ready();
        if (e.message === 'taken' || e.message === 'time') { st.time = null; slots(); }
      });
    });
    s.body.appendChild(list);
    if (!booking) {
      var how = [].concat(sh.pickup ? ['pickup'] : [], sh.delivery ? ['delivery'] : []), addr = field('כתובת למשלוח' + (sh.area ? ' (' + sh.area + ')' : ''), st.address, { autocomplete: 'street-address', maxlength: 160 }, function (v) { st.address = v; ready(); });
      addr.hidden = st.how !== 'delivery' || cat.demo;
      if (how.length > 1) s.body.appendChild(chips(['איסוף', 'משלוח'], function (i) { return how[i] === st.how; }, function (i) { st.how = how[i]; addr.hidden = st.how !== 'delivery' || cat.demo; ready(); }));
      s.body.appendChild(addr);
      s.body.appendChild(el('h3', '', 'מתי'));
      if (cat.open) s.body.appendChild(chips(['כמה שיותר מהר', 'בשעה אחרת'], function (i) { return (i === 0) === st.asap; }, function (i) { st.asap = i === 0; slots(); }));
      else s.body.appendChild(el('p', 'quiet', 'סגור עכשיו. אפשר להזמין לשעה שהעסק פתוח.'));
    } else { s.body.appendChild(whoBox); s.body.appendChild(el('h3', '', 'מתי')); }
    s.body.appendChild(timeBox);
    if (cat.demo) s.body.appendChild(el('p', 'quiet', 'זו הדגמה: הבקשה לא מגיעה לעסק אמיתי, ופרטים אישיים לא נשמרים.'));
    else {
      s.body.appendChild(field('שם', st.name, { autocomplete: 'name', maxlength: 60 }, function (v) { st.name = v; ready(); }));
      s.body.appendChild(field('טלפון', st.phone, { type: 'tel', autocomplete: 'tel', inputmode: 'tel', dir: 'ltr', maxlength: 20 }, function (v) { st.phone = v; ready(); }));
      s.body.appendChild(field('הערה (לא חובה)', '', { rows: 2, maxlength: 300 }, function (v) { st.note = v; }));
      if (booking) { // asked, never assumed: unticked every time
        var tick = el('label', 'tick'), box = el('input'), says = el('span', '', 'להזכיר לי כשיגיע הזמן לתור הבא (הודעה מהעסק בוואטסאפ, אפשר לבטל בכל רגע)');
        box.type = 'checkbox'; box.checked = false; says.id = 'again-say'; box.setAttribute('aria-labelledby', 'again-say');
        box.onchange = function () { st.again = box.checked; };
        tick.appendChild(box); tick.appendChild(says);
        s.body.appendChild(tick);
      }
    }
    s.body.appendChild(sumEl);
    s.body.appendChild(el('p', 'quiet', 'התשלום הוא מול העסק. כאן לא משלמים ולא מכניסים כרטיס.' + (booking && sh.auto ? '' : ' הבקשה תקפה אחרי שהעסק מאשר.')));
    if (booking && sh.cutoff) s.body.appendChild(el('p', 'quiet', policy(sh.cutoff)));
    // the business's own deposit, paid through its own link after booking; nothing is paid here
    if (booking && sh.deposit && !cat.demo) s.body.appendChild(el('p', 'quiet', 'העסק מבקש מקדמה של ' + money(sh.deposit) + '. ' + (sh.auto ? 'אחרי הקביעה' : 'אחרי שהעסק יאשר') + ' יופיע כאן הקישור של העסק לתשלום. ONE לא רואה את התשלום ולא מחזירה כסף.'));
    if (GIFT) s.body.appendChild(el('p', 'yes', 'עם שובר המתנה: העסק יראה אותו יחד עם ' + (booking ? 'התור' : 'ההזמנה') + '.'));
    if (booking && sh.health && !cat.demo && (!sh.health.items.length || lines.some(function (l) { return sh.health.items.indexOf(l.id) > -1; }))) s.body.appendChild(el('p', 'quiet', 'העסק מבקש הצהרת בריאות קצרה לפני הטיפול. אם אין לך אחת בתוקף אצלו, הטופס ייפתח אחרי הקביעה.'));
    s.body.appendChild(err); s.body.appendChild(go);
    drawLines(); slots(); ready();
  }

  /* ── no room here: the same service at a business this one agreed with ── */
  function partners(d) {
    var box = el('div', 'pals'); box.appendChild(el('p', '', d.others.length === 1 ? 'יש מקום אצל עסק שותף:' : 'יש מקום אצל עסקים שותפים:'));
    d.others.forEach(function (o) {
      var row = el('div', 'pal'), top = el('div', 'l'), t = el('div', 't');
      t.appendChild(el('strong', '', o.name)); t.appendChild(el('span', 'quiet', [o.what, o.minutes + ' דק׳', o.address].filter(Boolean).join(' · ')));
      top.appendChild(t); top.appendChild(el('span', 'pr', o.price === null ? 'בתיאום' : money(o.price))); row.appendChild(top);
      var times = el('div', 'pills times'); times.appendChild(el('span', 'quiet', dayName(o.date)));
      o.times.forEach(function (x) { var a = el('a', '', x); a.href = '/r/?' + o.slug + '&go=' + o.ids.join(',') + '&day=' + o.date + '&time=' + x + '&by=' + slug + (misses.length ? '&m=' + misses[misses.length - 1] : ''); a.setAttribute('aria-label', o.name + ', ' + dayName(o.date) + ', ' + x); times.appendChild(a); });
      row.appendChild(times); box.appendChild(row);
    });
    return box;
  }

  /* ── what the conversation understood ── */
  function want(w) {
    if (!cat || !w) return;
    var lines = w.items.map(function (x) {
      var it = item(x.id); if (!it || it.state === 'out') return null;
      var l = fresh(x.id); if (it.kind === 'product') l.qty = x.qty;
      it.options.forEach(function (o, i) {
        var f = []; o.choices.forEach(function (c, n) { if (x.picks.some(function (p) { return p === c.name || (p.length > 2 && (c.name.indexOf(p) > -1 || p.indexOf(c.name) > -1)); })) f.push(n); });
        if (f.length) l.picks[i] = f.slice(0, o.max);
      });
      return l;
    }).filter(Boolean);
    // a class is joined through its sessions, never put in a basket with other things
    var group = lines.filter(function (l) { return item(l.id).cap; });
    if (group.length) { classCard(item(group[0].id), w.day); lines = lines.filter(function (l) { return !item(l.id).cap; }); if (!lines.length) return; }
    var c = el('div', 'deal');
    if (!lines.length) {
      c.appendChild(el('p', '', mode === 'service' ? 'איזה שירות?' : 'מה להזמין?'));
      var few = cat.items.filter(function (x) { return x.state === 'on'; }).slice(0, 6);
      var tiles = chips(few.map(function (x) { return x.name + (x.price === null ? '' : ', ' + money(x.price)); }), function () { return false; }, function (i) { c.remove(); want({ items: [{ id: few[i].id, qty: 1, picks: [] }], day: w.day, time: w.time }); });
      if (few.filter(function (x) { return x.photo; }).length > few.length / 2) {
        tiles.classList.add('strip', 'tiles');
        few.forEach(function (x, i) { var b = tiles.children[i]; b.replaceChildren(x.photo ? img(x.photo) : el('span', 'nopic'), el('strong', '', x.name), el('span', 'quiet', x.price === null ? 'בתיאום' : money(x.price))); });
      }
      c.appendChild(tiles); if (few.some(function (x) { return art(x.photo); })) c.appendChild(el('p', 'quiet', 'התמונות להמחשה.'));
      c.appendChild(button('tx', mode === 'service' ? 'לכל השירותים' : food ? 'לתפריט' : 'לכל המוצרים', function () { one.show('cat'); }));
      one.log.appendChild(c); one.down(); return;
    }
    lines.forEach(function (l) {
      var r = el('div', 'l'), t = el('div', 't'), e = each(l), u = item(l.id).photo;
      if (u) r.appendChild(img(u));
      t.appendChild(el('strong', '', (l.qty > 1 ? l.qty + ' × ' : '') + item(l.id).name)); if (picked(l)) t.appendChild(el('span', 'quiet', picked(l)));
      r.appendChild(t); r.appendChild(el('span', 'pr', e === null ? 'בתיאום' : money(e * l.qty))); c.appendChild(r);
    });
    if (lines.some(function (l) { return art(item(l.id).photo); })) c.appendChild(el('p', 'quiet', lines.length > 1 ? 'התמונות להמחשה.' : 'התמונה להמחשה.'));
    if (lines.length > 1) c.appendChild(el('p', 'sum', 'ביחד: ' + total(lines) + (minutes(lines) ? ', ' + minutes(lines) + ' דק׳' : '')));
    var box = el('div'), st = { day: w.day, time: w.time };
    c.appendChild(box);
    var open = function (time, day) { checkout({ lines: lines, day: day || st.day, time: time || st.time, seat: w.seat }); };
    if (minutes(lines) && lines.every(whole)) {
      box.appendChild(el('p', 'quiet', 'בודק שעות פנויות…'));
      call({ action: 'slots', lines: lines, day: st.day || undefined, time: st.time || undefined, seat: Number(w.seat) || undefined }).then(function (d) {
        if (d.miss) { misses = misses.concat(d.miss).slice(-5); set(MK, misses); }
        if (d.others && d.others.length) c.appendChild(partners(d));
        box.replaceChildren();
        if (!d.days.length) { box.appendChild(el('p', 'quiet', 'אין כרגע שעות פנויות.')); box.appendChild(button('tx', 'להודיע לי אם מתפנה', function () { waitFor(lines, st.day, Number(w.seat) || 0); })); return; }
        var day = d.days.find(function (x) { return x.date === st.day; }), first = day || d.days[0], hit = day && st.time && day.slots.indexOf(st.time) > -1;
        box.appendChild(el('p', hit ? 'yes' : '', hit ? dayName(first.date) + ' ב-' + st.time + ' פנוי' : st.day && !day ? dayName(st.day) + ' אין מקום. הכי קרוב: ' + dayName(first.date) : st.time ? dayName(first.date) + ' ב-' + st.time + (d.why === 'closed' ? ' סגור' : ' לא פנוי') + '. הכי קרוב:' : dayName(first.date) + ':'));
        var some = (hit ? [st.time] : []).concat(near(first.slots, st.time).filter(function (x) { return x !== st.time; }).slice(0, hit ? 3 : 5)).sort();
        box.appendChild(chips(some, function (i) { return hit && some[i] === st.time; }, function (i) { open(some[i], first.date); }));
        if (hit) box.appendChild(button('go wide', 'לקחת את ' + st.time, function () { open(st.time, first.date); }));
        box.appendChild(button('tx', 'לכל השעות', function () { checkout({ lines: lines, day: first.date, seat: w.seat }); }));
        if (st.day && !hit) box.appendChild(button('tx', 'להודיע לי אם מתפנה ' + on(st.day), function () { waitFor(lines, st.day, Number(w.seat) || 0); }));
        one.down();
      }).catch(function (e) { box.replaceChildren(el('p', 'oops', why(e))); });
    } else box.appendChild(button('go wide', lines.every(whole) ? 'להמשיך להזמנה, ' + total(lines) : 'להשלים בחירה ולהזמין', function () { if (mode === 'shop') { cart = cart.concat(lines); save(); checkout({ lines: cart }); } else open(); c.remove(); }));
    if (mode === 'shop') box.appendChild(button('tx', food ? 'להוסיף עוד מהתפריט' : 'להוסיף עוד', function () { cart = cart.concat(lines); save(); c.remove(); one.show('cat'); }));
    one.log.appendChild(c); one.down();
  }

  /* ── another time for the same appointment. The old hour stays theirs until the new one is held. ── */
  function moveTo(load, send, done) {
    var s = sheet('להחליף שעה'), st = { date: null, time: null, seat: 0, other: '' }, who = el('div'), box = el('div'), err = el('p', 'oops'), go;
    err.hidden = true; err.setAttribute('role', 'alert');
    s.body.appendChild(el('p', 'quiet', 'השעה הנוכחית נשארת שלך עד שהחדשה נקבעת.'));
    function ready() { go.disabled = !st.time; go.textContent = st.time ? 'להעביר ל' + dayName(st.date) + ' ב-' + st.time + (st.other ? ', אצל ' + st.other : '') : 'לבחור שעה'; }
    go = button('go wide', 'לבחור שעה', function () {
      go.disabled = true; err.hidden = true;
      send(st.date, st.time, st.seat).then(function (d) { s.d.close(); done(d); }).catch(function (e) {
        err.hidden = false; err.textContent = e.message === 'late' ? 'כבר אי אפשר לשנות כאן את התור. כדאי לכתוב לעסק.' : why(e);
        if (e.message === 'taken') { st.time = null; fill(); } else ready();
      });
    });
    function fill() {
      box.replaceChildren(el('p', 'quiet', 'בודק שעות פנויות…'));
      load(st.seat).then(function (d) {
        // with a team: the same person, or another one who does all of it
        var team = d.staff && d.staff.length ? d.staff : [];
        if (!st.seat) st.seat = d.seat || 0;
        st.other = team.length && st.seat !== d.was ? d.who : '';
        who.replaceChildren();
        if (team.length > 1) { who.appendChild(el('h3', '', 'אצל מי')); who.appendChild(chips(team.map(function (x) { return x.name; }), function (i) { return team[i].seat === st.seat; }, function (i) { st.seat = team[i].seat; st.time = null; fill(); })); }
        else if (d.who) who.appendChild(el('p', 'quiet', 'אצל ' + d.who));
        // the hour they have now is not "another time", unless it's with another person
        var same = !team.length || st.seat === d.was;
        var at = d.now ? new Date(d.now) : null, day = at && new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(at), hm = at && new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit' }).format(at);
        var list = d.days.map(function (x) { return { date: x.date, slots: x.slots.filter(function (t) { return !(same && x.date === day && t === hm); }) }; }).filter(function (x) { return x.slots.length; });
        if (!list.length) { box.replaceChildren(el('p', 'quiet', st.other ? 'אין שעות פנויות אצל ' + st.other + ' בימים הקרובים.' : 'אין כרגע שעות פנויות אחרות.')); ready(); return; }
        timePicker(box, list, st, ready); ready();
      }).catch(function (e) { box.replaceChildren(el('p', 'oops', e.message === 'late' ? 'כבר אי אפשר לשנות כאן את התור. כדאי לכתוב לעסק.' : why(e))); });
    }
    s.body.appendChild(who); s.body.appendChild(box); s.body.appendChild(err); s.body.appendChild(go);
    go.disabled = true; fill();
  }
  /* ── the link in the business's reminder: "I'll come", another time, or cancel and free the hour ── */
  function coming(code) {
    var c = el('div', 'deal');
    function draw(d) {
      c.replaceChildren(el('p', '', 'התור שלך ב' + d.business), el('strong', '', d.what), el('p', 'quiet', [whenOf(d.starts_at), d.who ? 'אצל ' + d.who : '', d.address, money(d.total) + (d.open_total ? ' ועוד בתיאום' : '')].filter(Boolean).join(' · ')));
      if (d.card) { // their own punch card at this business: counted from visits that took place
        var u = d.card.until ? d.card.until.split('-') : null;
        c.appendChild(el('p', 'quiet', 'בכרטיסייה שלך (' + d.card.what + '): נוצלו ' + d.card.used + ' מתוך ' + d.card.total + (d.card.used >= d.card.total ? '. היא נגמרה.' : u ? ', בתוקף עד ' + Number(u[2]) + '.' + Number(u[1]) + '.' : '.')));
      }
      if (d.status === 'cancelled') { c.appendChild(el('p', 'yes', 'התור בוטל, והשעה פנויה לאחרים.')); c.appendChild(button('tx', 'לקבוע שעה אחרת', function () { one.show('cat'); })); return; }
      if (!d.can) c.appendChild(el('p', 'quiet', 'אי אפשר לשנות כאן את התור הזה. כדאי לכתוב לעסק.'));
      else {
        if (d.coming_at) c.appendChild(el('p', 'yes', 'אישרת הגעה. העסק רואה את זה.'));
        else c.appendChild(button('go wide', 'אני אגיע', function () { send('yes', this); }));
        if (d.locked) { c.appendChild(el('p', 'quiet', 'לפי מדיניות הביטול של העסק, שינוי או ביטול עכשיו רק דרך העסק.')); }
        else {
        if (d.lock_at) c.appendChild(el('p', 'quiet', 'אפשר לשנות או לבטל כאן עד ' + whenOf(d.lock_at) + '.'));
        if (!d['class']) c.appendChild(button('tx', 'להחליף שעה', function () {
          moveTo(function (seat) { return call({ action: 'here', code: code, answer: 'times', seat: seat || undefined }); },
            function (date, time, seat) { return call({ action: 'here', code: code, answer: 'move', date: date, time: time, seat: seat || undefined }); },
            function (d) { draw(d); c.appendChild(el('p', 'yes', 'התור הועבר. העסק רואה את השעה החדשה.')); one.down(); });
        }));
        var no = button('tx', 'לבטל את התור', function () { if (no.dataset.sure) send('cancel', no); else { no.dataset.sure = '1'; no.textContent = 'בטוח? לבטל את התור'; } });
        c.appendChild(no);
        }
      }
      // the business asks for a health declaration: only whether one is needed comes back, never the answers
      if (d.health === 'need') {
        c.appendChild(el('p', 'need', 'העסק מבקש הצהרת בריאות קצרה לפני התור.'));
        c.appendChild(button('go wide', 'למלא הצהרת בריאות', function () {
          healthForm(d.health_q, function (b) { return call(Object.assign({ action: 'declare', code: code }, b)); }, function () { call({ action: 'here', code: code }).then(draw); });
        }));
      } else if (d.health === 'done') c.appendChild(el('p', 'quiet', 'יש אצל העסק הצהרת בריאות בתוקף.'));
      if (d.can_again) { // somebody who booked by phone never saw this box; it is theirs to tick
        var tick = el('label', 'tick'), box = el('input'), says = el('span', '', 'להזכיר לי כשיגיע הזמן לתור הבא (הודעה מהעסק בוואטסאפ, אפשר לבטל בכל רגע)');
        box.type = 'checkbox'; box.checked = d.again_ok === true; says.id = 'here-again'; box.setAttribute('aria-labelledby', 'here-again');
        box.onchange = function () {
          box.disabled = true;
          call({ action: 'here', code: code, answer: box.checked ? 'again' : 'noagain' }).then(draw)
            .catch(function (e) { box.disabled = false; box.checked = !box.checked; c.appendChild(el('p', 'oops', why(e))); });
        };
        tick.appendChild(box); tick.appendChild(says); c.appendChild(tick);
      }
    }
    function send(answer, b) {
      b.disabled = true;
      call({ action: 'here', code: code, answer: answer }).then(draw).catch(function (e) { b.disabled = false; c.appendChild(el('p', 'oops', e.message === 'late' ? 'כבר אי אפשר לבטל כאן. כדאי לכתוב לעסק.' : why(e))); });
    }
    call({ action: 'here', code: code }).then(function (d) { draw(d); one.log.appendChild(c); one.down(); })
      .catch(function () { c.appendChild(el('p', 'quiet', 'הקישור הזה לא פותח תור. אולי הוא ישן, או שהעסק החליף קוד ניהול.')); one.log.appendChild(c); one.down(); });
  }

  /* ── what was sent, and what the business said ── */
  var seen = '';
  var SAY = { new: 'מחכה לאישור של העסק', confirmed: 'אושר', declined: 'העסק לא יכול הפעם', cancelled: 'בוטל', done: 'הסתיים', noshow: 'לא התקיים' };
  function status() {
    var refs = get(OK, []).filter(function (x) { return x.slug === slug; }).map(function (x) { return x.ref; });
    if (!refs.length) return;
    call({ action: 'mine', refs: refs }).then(function (d) {
      var cut = Date.now() - 2 * 864e5, list = d.orders.filter(function (o) { return Date.parse(o.starts_at || o.created_at) > cut && o.status !== 'cancelled'; }).sort(function (a, b) { return a.id - b.id; });
      // the seat too (another person at the same hour changes only that), and the policy closing while the page is open
      var now = JSON.stringify(list.map(function (o) { return [o.id, o.status, o.reply, o.starts_at, o.seat, o.lock_at, isLocked(o.lock_at), o.deposit_said_at, o.deposit_at, o.pay, o.health]; }));
      if (now === seen) return;
      var grew = seen !== ''; seen = now;
      document.querySelectorAll('.order').forEach(function (n) { n.remove(); });
      list.forEach(function (o) {
        var c = el('div', 'deal order ' + o.status);
        c.appendChild(el('p', 'st', SAY[o.status]));
        c.appendChild(el('strong', '', o.lines.map(function (l) { return (l.qty > 1 ? l.qty + ' × ' : '') + l.name + (l.picks.length ? ' (' + l.picks.join(', ') + ')' : ''); }).join(', ')));
        c.appendChild(el('p', 'quiet', [o.class_id ? 'שיעור קבוצתי' : '', o.starts_at ? whenOf(o.starts_at) : o.kind === 'order' ? 'כמה שיותר מהר' : '', o.kind === 'booking' && staffOf(o.seat) ? 'אצל ' + staffOf(o.seat) : '', o.kind === 'order' ? (o.how === 'delivery' ? 'משלוח' : 'איסוף') : '', money(o.total) + (o.open_total ? ' ועוד בתיאום' : '')].filter(Boolean).join(' · ')));
        if (o.reply) c.appendChild(el('p', '', o.business + ': ' + o.reply));
        var acts = el('div', 'acts');
        // a deposit: paid through the business's own link; only the business can say it arrived
        if (o.deposit > 0 && (o.status === 'new' || o.status === 'confirmed')) {
          if (o.deposit_at) c.appendChild(el('p', 'yes', 'העסק סימן שהמקדמה (' + money(o.deposit) + ') התקבלה.'));
          else if (o.deposit_said_at) c.appendChild(el('p', 'quiet', 'סימנת ששילמת מקדמה של ' + money(o.deposit) + '. העסק יסמן כשיראה אותה.'));
          else {
            c.appendChild(el('p', '', 'העסק מבקש מקדמה של ' + money(o.deposit) + (o.status === 'new' ? '. הקישור לתשלום יופיע כאן אחרי שהעסק יאשר את התור.' : o.pay ? '.' : '. אפשר לשאול את העסק איך לשלם.')));
            if (o.pay && o.status === 'confirmed') {
              var pay = el('a', 'tx', 'לשלם מקדמה (' + money(o.deposit) + ')'); pay.href = o.pay; pay.target = '_blank'; pay.rel = 'noopener'; acts.appendChild(pay);
              var said = button('tx', 'שילמתי', function () { said.disabled = true; call({ action: 'paid', ref: o.ref }).then(status).catch(function (e) { said.textContent = why(e); }); });
              acts.appendChild(said);
            }
          }
        }
        if (o.health === 'need') {
          c.appendChild(el('p', 'need', 'העסק מבקש הצהרת בריאות קצרה לפני התור.'));
          acts.appendChild(button('tx', 'למלא הצהרת בריאות', function () { healthForm(o.health_q, function (b) { return call(Object.assign({ action: 'declare', ref: o.ref }, b)); }, status, o.name); }));
        } else if (o.health === 'done' && Date.parse(o.starts_at) > Date.now()) c.appendChild(el('p', 'quiet', 'יש אצל העסק הצהרת בריאות בתוקף.'));
        if (o.gift_id && (o.status === 'new' || o.status === 'confirmed')) c.appendChild(el('p', 'quiet', 'עם שובר מתנה: העסק רואה אותו יחד עם התור.'));
        if (o.kind === 'booking' && (o.status === 'new' || o.status === 'confirmed')) {
          var z = function (i) { return new Date(i).toISOString().replace(/[-:]|\.\d{3}/g, ''); }, a = el('a', 'tx', 'להוסיף ליומן');
          a.href = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(o.business + ': ' + o.lines.map(function (l) { return l.name; }).join(' + ')) + '&dates=' + z(o.starts_at) + '/' + z(o.ends_at) + (cat.shop.address ? '&location=' + encodeURIComponent(cat.shop.address) : '');
          a.target = '_blank'; a.rel = 'noopener'; acts.appendChild(a);
        }
        if (o.status === 'new' && o.business_phone) { // a message from the real phone proves the number, with no SMS
          var v = el('a', 'tx', 'לאמת את המספר בוואטסאפ');
          v.href = 'https://wa.me/' + o.business_phone + '?text=' + encodeURIComponent('היי, כאן ' + o.name + '. זו בקשה מספר ' + o.id + ': ' + o.lines.map(function (l) { return l.name; }).join(' + ') + (o.starts_at ? ', ' + whenOf(o.starts_at) : '') + '.');
          v.target = '_blank'; v.rel = 'noopener'; acts.appendChild(v);
        }
        var shut = isLocked(o.lock_at);
        if (shut && Date.parse(o.starts_at) > Date.now()) c.appendChild(el('p', 'quiet', 'לפי מדיניות הביטול של העסק, שינוי או ביטול עכשיו רק דרך העסק.'));
        else if (o.lock_at && Date.parse(o.starts_at) > Date.now()) c.appendChild(el('p', 'quiet', 'אפשר לשנות או לבטל כאן עד ' + whenOf(o.lock_at) + '.'));
        if (!shut && o.kind === 'booking' && !o.class_id && (o.status === 'new' || o.status === 'confirmed') && Date.parse(o.starts_at) > Date.now()) { // a class has its own hour: another one is another session
          acts.appendChild(button('tx', 'להחליף שעה', function () {
            moveTo(function (seat) { return call({ action: 'times', ref: o.ref, seat: seat || undefined }); },
              function (date, time, seat) { return call({ action: 'move', ref: o.ref, date: date, time: time, seat: seat || undefined }); },
              function () { status(); });
          }));
        }
        if (!shut && (o.status === 'new' || o.status === 'confirmed')) {
          var b = button('tx', 'לבטל', function () {
            if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'לבטל? לחיצה נוספת מבטלת'; return; }
            b.disabled = true; call({ action: 'cancel', ref: o.ref }).then(status).catch(function (e) { b.textContent = why(e); });
          }); acts.appendChild(b);
        }
        c.appendChild(acts); one.log.appendChild(c);
      });
      if (grew || list.length) one.down();
      if (!list.some(function (o) { return o.status === 'new' || o.status === 'confirmed'; })) again(d.orders);
    }).catch(function () { /* next round */ });
  }

  /** Nothing is on the way: offer what they took last time, at today's price. */
  function again(orders) {
    if (document.querySelector('.again')) return;
    var o = orders.filter(function (x) { return x.status === 'done' || x.status === 'confirmed'; }).sort(function (a, b) { return b.id - a.id; })[0];
    var ls = o && o.lines.filter(function (l) { var it = l.id && item(l.id); return it && it.state === 'on'; });
    if (!ls || !ls.length) return;
    var c = el('div', 'deal again');
    c.appendChild(el('p', '', 'בפעם הקודמת: ' + ls.map(function (l) { return (l.qty > 1 ? l.qty + ' × ' : '') + l.name + (l.picks.length ? ' (' + l.picks.join(', ') + ')' : ''); }).join(', ')));
    c.appendChild(button('go wide', 'שוב אותו דבר', function () { c.remove(); want({ items: ls.map(function (l) { return { id: l.id, qty: l.qty, picks: l.picks }; }), day: null, time: null }); }));
    one.log.appendChild(c); one.down();
  }

  /* ── a health declaration: the business's own questions. The answers go to the business only, and never come back here. ── */
  function declareFor(ref, name) {
    if (!cat.shop.health) return;
    healthForm(cat.shop.health.q, function (b) { return call(Object.assign({ action: 'declare', ref: ref }, b)); }, status, name);
  }
  function healthForm(q, send, done, name) {
    var s = sheet('הצהרת בריאות'), ans = q.map(function () { return { yes: null, more: '' }; }), st = { more: '', name: name || get(WK, {}).name || '', agree: false }, err = el('p', 'oops'), go;
    err.hidden = true; err.setAttribute('role', 'alert');
    function ready() { go.disabled = ans.some(function (a) { return a.yes === null; }) || st.name.trim().length < 2 || !st.agree; }
    var why1 = el('p', 'quiet', 'העסק מבקש לפני הטיפול. התשובות נשמרות רק אצל העסק, לא מוצגות כאן שוב, ונמחקות אחרי שנתיים. ');
    var pl = el('a', '', 'מה נשמר'); pl.href = '/privacy/'; pl.target = '_blank'; pl.rel = 'noopener'; why1.appendChild(pl);
    s.body.appendChild(why1);
    q.forEach(function (text, i) {
      var box = el('div', 'hq'), more = field('פרטים (לא חובה)', '', { rows: 2, maxlength: 200 }, function (v) { ans[i].more = v; });
      more.hidden = true;
      box.appendChild(el('h3', '', text));
      box.appendChild(chips(['לא', 'כן'], function () { return false; }, function (c) { ans[i].yes = c === 1; more.hidden = c !== 1; ready(); }));
      box.appendChild(more); s.body.appendChild(box);
    });
    s.body.appendChild(field('עוד משהו שחשוב שהעסק ידע (לא חובה)', '', { rows: 2, maxlength: 500 }, function (v) { st.more = v; }));
    s.body.appendChild(field('שם מלא, בתור חתימה', st.name, { autocomplete: 'name', maxlength: 60 }, function (v) { st.name = v; ready(); }));
    var tick = el('label', 'tick'), box = el('input'), says = el('span', '', 'הפרטים נכונים, ואעדכן את העסק אם משהו ישתנה');
    box.type = 'checkbox'; says.id = 'health-ok'; box.setAttribute('aria-labelledby', 'health-ok');
    box.onchange = function () { st.agree = box.checked; ready(); };
    tick.appendChild(box); tick.appendChild(says); s.body.appendChild(tick);
    go = button('go wide', 'לשלוח לעסק', function () {
      go.disabled = true; err.hidden = true; go.textContent = 'שולח…';
      send({ answers: ans.map(function (a) { return { yes: a.yes === true, more: a.yes ? a.more : '' }; }), more: st.more, name: st.name, agree: st.agree }).then(function () {
        s.d.close(); done();
      }).catch(function (e) { err.textContent = why(e); err.hidden = false; go.textContent = 'לנסות שוב'; ready(); });
    });
    s.body.appendChild(err); s.body.appendChild(go); ready();
  }

  /* ── gift vouchers: asked for here and paid to the business through its own link; good once the business turns it on ── */
  function dmy(d) { var p = d.split('-'); return Number(p[2]) + '.' + Number(p[1]) + '.' + p[0]; }
  function giftWhat(g) { return g.what ? g.what + (g.amount ? ' (' + money(g.amount) + ')' : '') : g.amount ? money(g.amount) : ''; }
  function giftUrl(code) { return location.origin + '/r/?' + slug + '&gift=' + code; }
  function copy(text, b) {
    var said = function () { var t = b.textContent; b.textContent = 'הועתק'; setTimeout(function () { b.textContent = t; }, 1500); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(said, function () { prompt('להעתיק:', text); });
    else prompt('להעתיק:', text);
  }
  function giftSheet() {
    var me = get(WK, {}), g = cat.shop.gifts, s = sheet('שובר מתנה'), err = el('p', 'oops'), go;
    var st = { amount: g.amounts[0] || null, item: 0, to: '', from: '', greeting: '', name: me.name || '', phone: me.phone || '' };
    err.hidden = true; err.setAttribute('role', 'alert');
    var priced = mode === 'service' ? cat.items.filter(function (x) { return x.state === 'on' && x.price !== null && !x.cap; }).slice(0, 12) : [];
    var opts = g.amounts.map(function (a) { return { amount: a, item: 0, label: money(a) }; }).concat(priced.map(function (x) { return { amount: null, item: x.id, label: x.name + ', ' + money(x.price) }; }));
    if (!opts.length) { s.body.appendChild(el('p', 'quiet', 'העסק עוד לא בחר סכומים לשוברים. אפשר לכתוב לעסק כאן בשיחה.')); return; }
    if (!st.amount) { st.item = opts[0].item; st.amount = opts[0].amount; }
    function ready() { go.disabled = st.name.trim().length < 2 || st.phone.replace(/\D/g, '').length < 9; }
    s.body.appendChild(el('h3', '', 'על מה'));
    s.body.appendChild(chips(opts.map(function (o) { return o.label; }), function (i) { return opts[i].item === st.item && opts[i].amount === st.amount; }, function (i) { st.item = opts[i].item; st.amount = opts[i].amount; }));
    s.body.appendChild(field('למי', '', { maxlength: 60 }, function (v) { st.to = v; }));
    s.body.appendChild(field('ממי', '', { maxlength: 60 }, function (v) { st.from = v; }));
    s.body.appendChild(field('ברכה (לא חובה)', '', { rows: 2, maxlength: 300 }, function (v) { st.greeting = v; }));
    s.body.appendChild(el('h3', '', 'הפרטים שלך, בשביל העסק'));
    s.body.appendChild(field('שם', st.name, { autocomplete: 'name', maxlength: 60 }, function (v) { st.name = v; ready(); }));
    s.body.appendChild(field('טלפון', st.phone, { type: 'tel', autocomplete: 'tel', inputmode: 'tel', dir: 'ltr', maxlength: 20 }, function (v) { st.phone = v; ready(); }));
    s.body.appendChild(el('p', 'quiet', (g.pay ? 'אחרי השליחה יופיע כאן הקישור של העסק לתשלום. ' : 'העסק ייצור איתך קשר לגבי התשלום. ') + 'השובר נפתח אחרי שהעסק רואה שהתשלום הגיע, ואז יופיע כאן קישור לשלוח במתנה. בתוקף 5 שנים. ONE לא רואה את התשלום.'));
    go = button('go wide', 'לבקש שובר', function () {
      go.disabled = true; err.hidden = true; go.textContent = 'שולח…';
      set(WK, { name: st.name, phone: st.phone, address: me.address });
      call({ action: 'giftask', amount: st.item ? undefined : st.amount, item: st.item || undefined, to: st.to, from: st.from, greeting: st.greeting, name: st.name, phone: st.phone }).then(function (d) {
        set(GK, [{ ref: d.ref, slug: slug }].concat(get(GK, [])).slice(0, 20));
        s.d.close(); one.show('chat'); gifts(); one.down();
      }).catch(function (e) { err.textContent = why(e); err.hidden = false; go.textContent = 'לנסות שוב'; ready(); });
    });
    s.body.appendChild(err); s.body.appendChild(go); ready();
  }
  /** The vouchers asked for from this browser: waiting for payment, good (with the link to send), or what became of them. */
  var gseen = '';
  function gifts() {
    var refs = get(GK, []).filter(function (x) { return x.slug === slug; }).map(function (x) { return x.ref; });
    if (!refs.length) return;
    call({ action: 'mygifts', refs: refs }).then(function (d) {
      var cut = Date.now() - 30 * 864e5, list = d.gifts.filter(function (g) { return g.state === 'asked' || g.state === 'active' || Date.parse(g.created_at) > cut; }).sort(function (a, b) { return a.id - b.id; });
      var now = JSON.stringify(list.map(function (g) { return [g.id, g.state, g.paid_said_at, g.code]; }));
      if (now === gseen) return;
      gseen = now;
      document.querySelectorAll('.giftc').forEach(function (n) { n.remove(); });
      list.forEach(function (g) {
        var c = el('div', 'deal giftc'), acts = el('div', 'acts');
        c.appendChild(el('p', 'st', { asked: g.paid_said_at ? 'מחכה שהעסק יראה את התשלום' : 'מחכה לתשלום', active: 'השובר פעיל', used: 'השובר נוצל', expired: 'התוקף עבר', 'void': 'העסק לא הפעיל את השובר' }[g.state]));
        c.appendChild(el('strong', '', 'שובר מתנה: ' + giftWhat(g) + (g.to ? ', ל' + g.to : '')));
        if (g.state === 'asked') {
          if (g.pay) {
            var pay = el('a', 'tx', 'לשלם לעסק'); pay.href = g.pay; pay.target = '_blank'; pay.rel = 'noopener'; acts.appendChild(pay);
            var said = button('tx', 'שילמתי', function () { said.disabled = true; call({ action: 'giftpaid', ref: g.ref }).then(gifts).catch(function (e) { said.textContent = why(e); }); });
            acts.appendChild(said);
          } else if (!g.paid_said_at) c.appendChild(el('p', 'quiet', 'העסק ייצור איתך קשר לגבי התשלום.'));
          if (g.paid_said_at) c.appendChild(el('p', 'quiet', 'סימנת ששילמת. השובר ייפתח כשהעסק יראה את התשלום.'));
        }
        if (g.state === 'active' && g.code) {
          c.appendChild(el('p', 'quiet', 'בתוקף עד ' + dmy(g.until) + '. אפשר לשלוח את הקישור במתנה:'));
          var w = el('a', 'tx', 'לשלוח בוואטסאפ'); w.href = 'https://wa.me/?text=' + encodeURIComponent('שובר מתנה' + (g.to ? ' ל' + g.to : '') + (g.from ? ', מ' + g.from : '') + ': ' + giftUrl(g.code)); w.target = '_blank'; w.rel = 'noopener'; acts.appendChild(w);
          var cp = button('tx', 'להעתיק קישור', function () { copy(giftUrl(g.code), cp); }); acts.appendChild(cp);
        }
        if (g.state === 'void') c.appendChild(el('p', 'quiet', 'אם כבר שילמת, כדאי לכתוב לעסק.'));
        c.appendChild(acts); one.log.appendChild(c);
      });
      if (list.length) one.down();
    }).catch(function () { /* next round */ });
  }
  /** A voucher somebody got: what it is for, from whom, until when; and booking with it. Never who bought it. */
  function giftView(code) {
    var c = el('div', 'deal');
    call({ action: 'gift', code: code }).then(function (d) {
      c.appendChild(el('p', '', 'שובר מתנה ב' + d.business));
      c.appendChild(el('strong', '', giftWhat(d) + (d.to ? ', ל' + d.to : '') + (d.from ? ', מ' + d.from : '')));
      if (d.greeting) c.appendChild(el('p', '', '״' + d.greeting + '״'));
      if (d.state === 'active') {
        c.appendChild(el('p', 'quiet', ['בתוקף עד ' + dmy(d.until), d.address].filter(Boolean).join(' · ')));
        c.appendChild(button('go wide', mode === 'service' ? 'לקבוע תור עם השובר' : 'להזמין עם השובר', function () {
          GIFT = code;
          var ids = (d.items || []).filter(function (id) { var it = item(Number(id)); return it && it.state === 'on'; });
          if (ids.length) want({ items: ids.map(function (id) { return { id: Number(id), qty: 1, picks: [] }; }), day: null, time: null });
          else one.show('cat');
        }));
        c.appendChild(el('p', 'quiet', 'העסק יראה את השובר עם ' + (mode === 'service' ? 'התור' : 'ההזמנה') + ' ויסמן אותו כמנוצל בביקור.'));
      } else c.appendChild(el('p', 'quiet', d.state === 'used' ? 'השובר הזה כבר נוצל.' : d.state === 'expired' ? 'התוקף של השובר עבר ב-' + dmy(d.until) + '. אפשר לכתוב לעסק.' : 'השובר לא פעיל.'));
      one.log.appendChild(c); one.down();
    }).catch(function () { c.appendChild(el('p', 'quiet', 'הקישור הזה לא פותח שובר. אולי הוא הועתק חלקית.')); one.log.appendChild(c); one.down(); });
  }

  call({ action: 'catalog' }).then(function (d) {
    if (!d.mode || !d.items.length) return;
    cat = d; mode = d.mode; food = one.category() === 'food';
    cart = get(CK, []).filter(function (l) { var it = item(l.id); return it && it.state === 'on' && !it.cap && Array.isArray(l.picks) && l.picks.length === it.options.length && l.picks.every(function (p, i) { return p.every(function (c) { return it.options[i].choices[c]; }); }); });
    one.tabs(mode === 'service' ? 'שירותים ומחירים' : food ? 'תפריט' : 'מוצרים');
    draw(); bar(); status(); gifts();
    setInterval(function () { if (!document.hidden) { status(); gifts(); } }, 15000);
    var q = new URLSearchParams(location.search);
    if (q.has('gift')) giftView(q.get('gift'));
    else if (q.has('here')) coming(q.get('here'));
    else if (q.has('class')) { // a link to one session, from the business
      var sid = Number(q.get('class')) || 0;
      sessionsOf(0).then(function (list) {
        var x = list.find(function (y) { return y.id === sid; }), it = x && item(x.item);
        if (it) classCard(it, null, sid);
        else { var c = el('div', 'deal'); c.appendChild(el('p', 'quiet', 'המפגש הזה כבר לא פתוח להרשמה.')); c.appendChild(button('tx', 'לכל השירותים', function () { one.show('cat'); })); one.log.appendChild(c); one.down(); }
      }).catch(function () { /* the conversation works without it */ });
    } else if (q.has('go')) want({ items: q.get('go').split(',').filter(Boolean).map(function (x) { return { id: Number(x), qty: 1, picks: [] }; }), day: q.get('day'), time: q.get('time'), seat: Number(q.get('seat')) || 0 });
    else if (q.has('cat')) one.show('cat');
  }).catch(function () { /* the conversation works without it */ });

  return { want: want, shown: function () { bar(); } };
};
