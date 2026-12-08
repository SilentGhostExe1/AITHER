/* =====================================================
   AITHER — Actions sur les images générées
   Boutons : Télécharger / Partager

   À placer dans le même dossier que index.html.
   Doit être chargé APRÈS app.js.
===================================================== */

"use strict";

(function () {

    const IMAGE_DATA_URL_PATTERN = /^data:image\/(png|jpeg|webp);base64,/i;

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

    function openImageViewer(dataUrl) {
        const viewer = window.open("", "_blank");
        if (!viewer) return;

        viewer.document.write(
            '<title>AITHER — Image générée</title>' +
            '<body style="margin:0;background:#0a0a12;' +
            'display:flex;align-items:center;justify-content:center;' +
            'min-height:100vh">' +
            '<img src="' + dataUrl + '" ' +
            'style="max-width:100%;max-height:100vh">' +
            '</body>'
        );
        viewer.document.close();
    }

    function createActionButton(label, onClick) {
        const button = document.createElement("button");

        button.type = "button";
        button.textContent = label;
        button.className = "message-action image-action";

        button.style.cssText =
            "margin-top:8px;margin-right:8px;padding:6px 12px;" +
            "border-radius:10px;border:1px solid rgba(255,255,255,0.15);" +
            "background:transparent;color:inherit;cursor:pointer;" +
            "font-size:13px;";

        button.addEventListener("click", onClick);

        return button;
    }

    /* Remplace la fonction d'affichage d'app.js.
       app.js appelle renderGeneratedImage(wrapper, dataUrl),
       donc cette version est utilisée automatiquement. */
    function renderGeneratedImageWithActions(wrapper, imageData) {
        if (
            !imageData ||
            typeof imageData !== "string" ||
            !IMAGE_DATA_URL_PATTERN.test(imageData)
        ) {
            return;
        }

        const container = document.createElement("div");
        container.className = "message-generated-image";

        const image = document.createElement("img");

        image.src = imageData;
        image.alt = "Image générée par NEXORA OMNI V1";
        image.loading = "lazy";
        image.decoding = "async";

        image.style.display = "block";
        image.style.width = "100%";
        image.style.maxWidth = "640px";
        image.style.height = "auto";
        image.style.borderRadius = "14px";
        image.style.objectFit = "contain";
        image.style.marginTop = "12px";
        image.style.cursor = "zoom-in";

        image.addEventListener("error", () => {
            container.remove();
            notify("Impossible d'afficher l'image générée.");
        });

        image.addEventListener("click", () => openImageViewer(imageData));

        const actions = document.createElement("div");
        actions.className = "message-image-actions";

        actions.appendChild(
            createActionButton("Télécharger", () => downloadImage(imageData))
        );

        actions.appendChild(
            createActionButton("Partager", () => shareImage(imageData))
        );

        container.appendChild(image);
        container.appendChild(actions);
        wrapper.appendChild(container);
    }

    window.renderGeneratedImage = renderGeneratedImageWithActions;

})();
