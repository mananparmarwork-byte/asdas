self.addEventListener('push', (e) => {
  const d = e.data ? e.data.json() : {};
  const ring = d.title && d.title.startsWith('📞');
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.title || 'Eventora OS', { body: d.body || '', icon: 'icon-512.png', data: d.url, vibrate: ring ? [800, 300, 800, 300, 800, 300, 800] : [300, 100, 300], requireInteraction: ring }),
    ring ? self.clients.matchAll({ type: 'window' }).then((all) => all.forEach((c) => c.postMessage({ ring: d.title }))) : null,
  ]));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow(e.notification.data || './#/my-tasks'));
});
