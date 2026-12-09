"use strict";

// IMPORTANT : Incrémente ce numéro à chaque nouveau déploiement (ex: aither-v1.2.4)
const CACHE = "aither-v1.2.4"; // <-- CHANGE v1.2.3 EN v1.2.4 ICI

const PRECACHE = [
    "/",
    "/manifest.json",
    "/icon-192.png",
    "/icon-512.png"
];

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(CACHE)
            .then((cache) =>
                Promise.allSettled(PRECACHE.map((url) => cache.add(url)))
            )
            // On NE MET PAS self.skipWaiting() ici pour laisser l'utilisateur décider
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((key) => key !== CACHE) // Supprime l'ancien cache "aither-v1.2.2" par ex.
                        .map((key) => caches.delete(key))
                )
            )
            .then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", (event) => {
    const request = event.request;
    const url = new URL(request.url);

    // On ne touche jamais aux appels API, à Supabase ni aux requêtes POST.
    if (
        request.method !== "GET" ||
        url.origin !== self.location.origin ||
        url.pathname.startsWith("/api/")
    ) {
        return;
    }

    // Ne pas intercepter version.json pour toujours avoir la version fraîche
    if (url.pathname === "/version.json") {
        return; 
    }

    event.respondWith(
        fetch(request)
            .then((response) => {
                if (response.ok) {
                    const copy = response.clone();
                    caches.open(CACHE).then((cache) => cache.put(request, copy));
                }
                return response;
            })
            .catch(() =>
                caches.match(request).then((hit) => hit || caches.match("/"))
            )
    );
});

// ÉCOUTEUR DE MESSAGE (C'est ce qui permet au bouton "Mettre à jour" de fonctionner)
self.addEventListener("message", (event) => {
    if (event.data && event.data.type === "SKIP_WAITING") {
        self.skipWaiting();
    }
});