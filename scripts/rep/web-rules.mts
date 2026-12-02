// Rule checks for pages built from the public web (no network).
// node --experimental-strip-types scripts/rep/web-rules.mts
const r = await import(new URL('../../supabase/functions/rep/read.ts', import.meta.url).href);
const c = await import(new URL('../../supabase/functions/rep/core.ts', import.meta.url).href);
const ok = (n: string, v: boolean) => console.log((v ? 'ok   ' : 'FAIL ') + n);

ok('addresses: names pass, private and odd ones do not', ['gal-demo.co.il', 'https://www.gal-demo.co.il/a?b=1', 'http://xn--4dbcyzi5a.com'].every((x) => r.safeUrl(x))
  && ['127.0.0.1', 'http://0x7f.1/', 'http://2130706433', 'localhost', 'http://[::1]/', 'https://a.local', 'https://u:p@a.co.il', 'https://a.co.il:8080', 'ftp://a.co.il', 'file:///etc/passwd', 'javascript:alert(1)', 'a b.co.il', '', 'https://metadata.google.internal/'].every((x) => !r.safeUrl(x)));
ok('private networks are recognized', ['10.0.0.1', '127.0.0.1', '169.254.169.254', '172.20.1.1', '192.168.1.1', '100.64.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1'].every(r.privateIp) && !['8.8.8.8', '172.32.0.1', '104.16.0.1', '2606:4700::1'].some(r.privateIp));
ok('sites that forbid reading are refused', ['https://www.google.com/search?q=x', 'https://www.google.co.il', 'https://m.facebook.com/x', 'https://instagram.com/x'].every((x) => r.closedSite(new URL(x))) && !r.closedSite(new URL('https://notgoogle.co.il')) && !r.closedSite(new URL('https://max.com')));

const R = (t: string, p: string) => r.robotsAllows(t, p);
ok('robots: empty allows, "/" forbids, longest rule wins', R('User-agent: *\nDisallow:', '/a') && !R('User-agent: *\nDisallow: /', '/') && R('User-agent: *\nDisallow: /a\nAllow: /a/b', '/a/b/c') && !R('User-agent: *\nDisallow: /a\nAllow: /a/b', '/a/x'));
ok('robots: wildcards, "$", other bots and our own name', !R('User-agent: *\nDisallow: /*?sort=', '/x?sort=1') && !R('User-agent: *\nDisallow: /*.pdf$', '/a.pdf') && R('User-agent: *\nDisallow: /*.pdf$', '/a.pdf.html') && R('User-agent: Googlebot\nDisallow: /', '/') && !R('User-agent: ONE-PageReader\nDisallow: /\n\nUser-agent: *\nAllow: /', '/'));
{ const t = Date.now(); R('User-agent: *\nDisallow: /' + '*a'.repeat(400) + 'z', '/' + 'a'.repeat(600)); ok('robots: a hostile pattern is not slow', Date.now() - t < 200); }

const html = `<html><head><title>פיצה גל</title><style>.a{color:red}</style><script>var secret=1</script><script type="application/ld+json">{"@type":"Restaurant","telephone":"09-0000000"}</script></head>
<body><nav data-x='{"a":"<b>>"}'><a href="/menu">תפריט</a><a href='/צור-קשר/'>דברו איתנו</a><a href="https://other.co.il/menu">תפריט</a><a href="/privacy">פרטיות</a><a href="/a.pdf">תפריט</a></nav>
<div>פתוח א-ה 11:00&#8211;23:00</div><div>פתוח א-ה 11:00&#8211;23:00</div><p>מגש 79&nbsp;&#8362; &amp; שתייה</p></body></html>`;
const text = r.toText(html);
ok('text: no scripts or styles, entities decoded, repeats once, business data kept', !/secret|color:red/.test(text) && text.split('11:00–23:00').length === 2 && text.includes('79 ₪ & שתייה') && text.includes('"telephone":"09-0000000"'));
const links = r.usefulLinks(html, 'https://gal-demo.co.il/').map((x: string) => decodeURI(new URL(x).pathname));
ok('links: same site, useful pages only', links.length === 2 && links.includes('/menu') && links.includes('/צור-קשר/'));
{ const t = Date.now(); r.toText('<a "' + '<'.repeat(200000)); r.usefulLinks('<a href="'.repeat(20000), 'https://a.co.il/'); ok(`hostile HTML is not slow (${Date.now() - t}ms)`, Date.now() - t < 4000); }

const pages = [{ url: 'https://gal-demo.co.il/', text: 'פיצה גל. הגליל 78, גני תקווה. משלוח חינם בקנייה מעל 199 ₪. מגש 79.00 ₪. 03-000 0000' }];
const F = (x: object) => r.groundedFacts([{ topic: 't', page: 1, ...x }], pages).length === 1;
ok('a fact needs its sentence on the page', F({ text: 'מגש עולה 79 ש"ח.', quote: 'מגש 79.00 ₪' }) && !F({ text: 'מגש עולה 79 ש"ח.', quote: 'המגש הכי טעים 79.00 ₪' }) && !F({ text: 'יש חניה.', quote: '' }) && !F({ text: 'מגש 79.', quote: 'מגש 79.00 ₪', page: 2 }));
ok('a number the sentence does not have drops the fact', !F({ text: 'מגש עולה 69 ש"ח.', quote: 'מגש 79.00 ₪' }) && !F({ text: 'משלוח חינם מעל 99 ש"ח.', quote: 'משלוח חינם בקנייה מעל 199 ₪' }));
ok('same name, other town: the place is checked', r.mentions(pages, 'גני תקווה') && !r.mentions(pages, 'נתניה'));
ok('phone only when its digits are on the page', r.publishedPhone('03-0000000', pages) === '97230000000' && r.publishedPhone('09-0000000', pages) === null);
ok('second reader: only rows it approved, skipped and doubled rows drop', JSON.stringify(r.approvedRows('{"rows":[{"i":1,"v":"said"},{"i":2,"v":"added"},{"i":3,"v":"said"},{"i":3,"v":"added"},{"i":9,"v":"said"}]}', 4)) === '[0]' && r.approvedRows('oops', 3).length === 0);

const p = { id: 1, slug: 'x', kind: 'business', status: 'web', name: 'פיצה גל', tagline: '', greeting: '', phone: '97230000000', accent: '', suggestions: [], plan_until: '', sources: [{ url: 'https://www.gal-demo.co.il/', at: '' }], facts: [{ id: 'w1', topic: 'מחיר', text: 'מגש עולה 79 ש"ח.', tier: 'open', src: 'https://www.gal-demo.co.il/' }] };
const K = { text: '', cited: [], missing: null, ready: false, name: null, need: null };
const miss = c.composeWeb({ ...K, missing: 'יש חניה?' }, 'יש חניה?', p), book = c.composeWeb({ ...K, ready: true }, 'להזמין', p);
ok('unofficial page never says it will pass something on', !/העברתי|תועבר|לבעלים|אישור/.test(miss + book) && miss.includes('03-000-0000') && miss.includes('gal-demo.co.il') && /לא מטעם העסק/.test(book));
ok('it speaks about the business, not as it', /לא נציג של העסק/.test(c.chatPrompt(p, '')) && !/הנציג הדיגיטלי של/.test(c.chatPrompt(p, '')) && /הנציג הדיגיטלי של/.test(c.chatPrompt({ ...p, status: 'live' }, '')));
ok('cited facts survive judging, and vanish when the text is held', c.judge('{"text":"מגש עולה 79 ש\\"ח.","facts":["w1"]}', p, [{ role: 'customer', body: 'כמה?' }], '').cited[0] === 'w1' && c.judge('{"text":"עולה 5","facts":["w1"]}', p, [{ role: 'customer', body: 'כמה?' }], '').cited.length === 0);
ok('a source is kept on a fact only if it is a web address', c.cleanFacts([{ topic: 'a', text: 'b', src: 'https://a.co.il/x' }])[0].src === 'https://a.co.il/x' && !('src' in c.cleanFacts([{ topic: 'a', text: 'b', src: 'javascript:alert(1)' }])[0]));
ok('screenshot: a line stays only if both readings agree on its numbers and words', JSON.stringify(r.sureLines(['טלפון: 09-000-0033', 'כתובת: הדוגמה 9, נתניה', 'מגש 79 ש"ח'], ['כתובת: הדוגמה 9, נתניה', 'טלפון 09-0000083', 'מגש 79 ש"ח'])) === JSON.stringify(['כתובת: הדוגמה 9, נתניה', 'מגש 79 ש"ח']) && r.sureLines(['כתובת: בוכמן 9, מנשה'], ['כתובת: בורוכוב 9, נתניה']).length === 0);
