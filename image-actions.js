/* =====================================================
   AITHER — Actions sur les images générées
   Boutons Télécharger / Partager, dans la même barre
   que le bouton Copier.

   À placer dans le même dossier que index.html.
   Doit être chargé APRÈS app.js.
===================================================== */

"use strict";

(function () {

    const IMAGE_DATA_URL_PATTERN = /^data:image\/(png|jpeg|webp);base64,/i;

    const DOWNLOAD_ICON = `
        <svg viewBox="0 0 24 24" fill="none">
            <path d="M12 4V15M7 10L12 15L17 10M5 20H19"
                stroke="currentColor" stroke-width="1.6"
                stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
    `;

    const SHARE_ICON = `
        <svg viewBox="0 0 24 24" fill="none">
            <path d="M12 15V3M8 7L12 3L16 7M5 12V19A2 2 0 0 0 7 21H17A2 2 0 0 0 19 19V12"
                stroke="currentColor" stroke-width="1.6"
                stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
    `;

    function getExtension(mimeType) {
        if (mimeType === "image/jpeg") return "jpg";
        if (mimeType === "image/webp") return "webp";
        return "png";
    }

    function buildFileName(mimeType) {
        return "aither-image-" + Date.now() + "." + getExtension(mimeType);
    }

    function dataUrlToBlob(dataUrl) {
        const parts = dataUrl.split(",");
        const mimeMatch = parts[0].match(/data:(.*?);base64/);
        const mimeType = mimeMatch ? mimeMatch[1] : "image/png";

        const binary = atob(parts[1]);
        const bytes = new Uint8Array(binary.length);

        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }

        return new Blob([bytes], { type: mimeType });
    }

    function notify(message) {
        if (typeof showToast === "function") {
            showToast(message);
        } else {
            console.log("[AITHER]", message);
        }
    }

    function downloadImage(dataUrl) {
        try {
            const blob = dataUrlToBlob(dataUrl);
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");

            link.href = url;
            link.download = buildFileName(blob.type);

            document.body.appendChild(link);
            link.click();
            link.remove();

            setTimeout(() => URL.revokeObjectURL(url), 4000);

            notify("Image téléchargée.");
        } catch (error) {
            console.error("[AITHER IMAGE DOWNLOAD]", error);
            notify("Impossible de télécharger l'image.");
        }
    }

    async function shareImage(dataUrl) {
        try {
            const blob = dataUrlToBlob(dataUrl);
            const file = new File(
                [blob],
                buildFileName(blob.type),
                { type: blob.type }
            );

            const canShareFiles =
                typeof navigator.share === "function" &&
                typeof navigator.canShare === "function" &&
                navigator.canShare({ files: [file] });

            if (!canShareFiles) {
                notify("Partage indisponible sur cet appareil. Utilise Télécharger.");
                return;
            }

            await navigator.share({
                files: [file],
                title: "Image générée par AITHER"
            });

        } catch (error) {
            if (error?.name === "AbortError") return;

            console.error("[AITHER IMAGE SHARE]", error);
            notify("Impossible de partager l'image.");
        }
    }

    function createActionButton(label, iconSvg, onClick) {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "message-action image-action";
        button.title = label;
        button.setAttribute("aria-label", label);
        button.innerHTML = iconSvg;

        button.addEventListener("click", onClick);

        return button;
    }

    /* Enveloppe renderMessage d'app.js : une fois le message
       affiché, on ajoute les deux boutons dans la barre d'actions
       (celle qui contient déjà le bouton Copier). */
    const originalRenderMessage = window.renderMessage;

    if (typeof originalRenderMessage !== "function") {
        console.error("[AITHER IMAGE ACTIONS] renderMessage introuvable. Vérifie que app.js est chargé avant ce fichier.");
        return;
    }

    window.renderMessage = function (message, animate = true) {
        const wrapper = originalRenderMessage(message, animate);

        if (
            !wrapper ||
            !message ||
            message.role !== "assistant" ||
            typeof message.imageDataUrl !== "string" ||
            !IMAGE_DATA_URL_PATTERN.test(message.imageDataUrl)
        ) {
            return wrapper;
        }

        const actions = wrapper.querySelector(".message-actions");

        if (!actions || actions.querySelector(".image-action")) {
            return wrapper;
        }

        const dataUrl = message.imageDataUrl;

        actions.appendChild(
            createActionButton("Télécharger", DOWNLOAD_ICON, () => downloadImage(dataUrl))
        );

        actions.appendChild(
            createActionButton("Partager", SHARE_ICON, () => shareImage(dataUrl))
        );

        return wrapper;
    };

})();
