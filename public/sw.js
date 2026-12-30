// ummah-sync Service Worker  handles background push notifications
// Placed in /public/ so Vite serves it at root scope

self.addEventListener('install', (e) => {
    self.skipWaiting();
});

self.addEventListener('activate', (e) => {
    e.waitUntil(clients.claim());
});

// Handle push events from the Push API (server-sent push)
self.addEventListener('push', (e) => {
    let data = { title: 'ummah-sync', body: 'You have a new notification' };
    try { data = e.data.json(); } catch (_) { }
    const safeTitle = String(data?.title || 'Ummah Sync').slice(0, 120);
    const safeBody = String(data?.body || 'You have a new notification').slice(0, 400);
    e.waitUntil(
        self.registration.showNotification(safeTitle, {
            body: safeBody,
            icon: '/logo.png',
            badge: '/logo.png',
            vibrate: [200, 100, 200],
            tag: data.tag || 'ummah-sync-notification',
            renotify: true,
            data: { ...data, title: safeTitle, body: safeBody },
        })
    );
});

// Handle notification click  focus the app window
self.addEventListener('notificationclick', (e) => {
    e.notification.close();
    e.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
            for (const client of clientList) {
                if (client.url.includes(self.location.origin) && 'focus' in client) {
                    return client.focus();
                }
            }
            if (clients.openWindow) return clients.openWindow('/');
        })
    );
});

// Listen for messages from the main thread (used for in-app  SW notification relay)
self.addEventListener('message', (e) => {
    if (e.origin && e.origin !== self.location.origin) return;
    if (e.data?.type === 'SHOW_NOTIFICATION') {
        const title = String(e.data.title || 'Ummah Sync').slice(0, 120);
        const body = String(e.data.body || '').slice(0, 400);
        const tag = e.data.tag ? String(e.data.tag).slice(0, 80) : 'ummah-sync';
        const vibrate = Array.isArray(e.data.vibrate) ? e.data.vibrate.slice(0, 6) : [200, 100, 200];
        self.registration.showNotification(title, {
            body,
            icon: '/logo.png',
            badge: '/logo.png',
            vibrate: vibrate || [200, 100, 200],
            tag,
            renotify: true,
        });
    }
});
