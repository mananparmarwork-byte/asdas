self.addEventListener('push', (e) => {
  const d = e.data ? e.data.json() : {};
  e.waitUntil(self.registration.showNotification(d.title || 'Eventora OS', { body: d.body || '', icon: 'icon-512.png', vibrate: [300, 100, 300] }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow('./#/my-tasks'));
});
