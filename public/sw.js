let stopped = ''; // the call the person has already answered
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('message', (e) => { if (e.data && e.data.stop) stopped = e.data.stop; });
self.addEventListener('push', (e) => {
  const d = e.data ? e.data.json() : {};
  const ring = Boolean(d.title && d.title.startsWith('📞'));
  const quiet = ring && d.call && d.call === stopped;
  const options = { body: d.body || '', icon: 'icon-512.png', data: { url: d.url, call: d.call }, requireInteraction: ring && !quiet };
  if (ring) { options.tag = 'ring'; options.renotify = !quiet; }
  if (quiet) options.silent = true;
  else options.vibrate = ring ? [1000, 200, 1000, 200, 1000] : [300, 100, 300];
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.title || 'Eventora OS', options),
    ring && !quiet ? self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => all.forEach((c) => c.postMessage({ ring: d.title, call: d.call }))) : null,
  ]));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  if (d.call) stopped = d.call;
  e.waitUntil(self.clients.openWindow(d.url || './#/my-tasks'));
});
