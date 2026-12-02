// Alerts for business owners. The push carries no content on purpose, so the
// text here is fixed and nothing about a customer passes through a push service.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  e.waitUntil(self.registration.showNotification('ONE לעסקים', {
    body: 'משהו מחכה לך בקונסולה.',
    icon: '/apple-touch-icon.png',
    badge: '/apple-touch-icon.png',
    tag: 'one-biz',
    renotify: true,
    dir: 'rtl',
    lang: 'he',
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => {
    const open = all.find((c) => new URL(c.url).pathname.startsWith('/biz'));
    return open ? open.focus() : self.clients.openWindow('/biz');
  }));
});
