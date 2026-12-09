/* =====================================================
   AITHER — Accepter tous les types de fichiers
   Remplace la validation de type d'app.js : seule la
   taille maximale (10 Mo) reste contrôlée côté navigateur.

   À placer dans le même dossier que index.html.
   Doit être chargé APRÈS app.js (et après image-actions.js
   et voice-recorder.js si tu les utilises).
===================================================== */

"use strict";

(function () {

    /* Remplace la validation d'app.js : n'importe quel type est accepté */
    window.validateAttachment = function (file) {
        if (!(file instanceof File)) {
            throw new Error("Fichier invalide.");
        }

        if (file.size <= 0) {
            throw new Error(file.name + " est vide.");
        }

        if (file.size > AITHER.maxAttachmentSize) {
            throw new Error(file.name + " dépasse la limite de 10 Mo.");
        }

        const mimeType = String(file.type || "")
            .split(";")[0]
            .trim()
            .toLowerCase();

        return mimeType || "application/octet-stream";
    };

    /* Supprime la liste de formats du sélecteur de fichiers.
       initializeAttachments d'app.js la remet ; on la retire après. */
    const originalInitializeAttachments = window.initializeAttachments;

    window.initializeAttachments = function () {
        if (typeof originalInitializeAttachments === "function") {
            originalInitializeAttachments();
        }

        if (DOM.fileInput) {
            DOM.fileInput.removeAttribute("accept");
            DOM.fileInput.multiple = true;
        }
    };

})();
