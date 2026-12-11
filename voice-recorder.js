/* =====================================================
   AITHER — Messages vocaux
   Le bouton micro enregistre la voix. Un second clic
   arrête l'enregistrement et envoie le message vocal
   dans le chat (comme une pièce jointe audio).

   À placer dans le même dossier que index.html.
   Doit être chargé APRÈS app.js.
===================================================== */

"use strict";

(function () {

    const MAX_RECORDING_MS = 3 * 60 * 1000;

    const MIME_CANDIDATES = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/ogg;codecs=opus",
        "audio/mp4"
    ];

    let mediaRecorder = null;
    let mediaStream = null;
    let chunks = [];
    let stopTimer = null;
    let recording = false;

    function pickMimeType() {
        if (!window.MediaRecorder || typeof MediaRecorder.isTypeSupported !== "function") {
            return "";
        }

        return MIME_CANDIDATES.find(type => MediaRecorder.isTypeSupported(type)) || "";
    }

    function getExtension(baseType) {
        if (baseType === "audio/ogg") return "ogg";
        if (baseType === "audio/mp4") return "mp4";
        return "webm";
    }

    function setRecordingUI(active) {
        const button = DOM.microphoneButton;
        if (!button) return;

        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
        button.title = active
            ? "Arrêter et envoyer le message vocal"
            : "Envoyer un message vocal";
    }

    function releaseRecorder() {
        clearTimeout(stopTimer);
        stopTimer = null;

        if (mediaStream) {
            mediaStream.getTracks().forEach(track => track.stop());
        }

        mediaStream = null;
        mediaRecorder = null;
        chunks = [];
        recording = false;

        setRecordingUI(false);
    }

    function sendVoiceFile(file) {
        if (file.size > AITHER.maxAttachmentSize) {
            showToast("Message vocal trop long. Essaie un message plus court.");
            return;
        }

        AITHER.attachments = [...AITHER.attachments, file];

        if (typeof renderAttachments === "function") {
            renderAttachments();
        }

        sendMessage();
    }

    function finishRecording() {
        const recorderType = mediaRecorder?.mimeType || "audio/webm";
        const baseType = recorderType.split(";")[0] || "audio/webm";

        const blob = new Blob(chunks, { type: baseType });

        releaseRecorder();

        if (blob.size === 0) {
            showToast("Enregistrement vide. Réessaie.");
            return;
        }

        const fileName = "message-vocal-" + Date.now() + "." + getExtension(baseType);
        const file = new File([blob], fileName, { type: baseType });

        sendVoiceFile(file);
    }

    function stopRecording() {
        if (mediaRecorder && mediaRecorder.state !== "inactive") {
            mediaRecorder.stop();
        }
    }

    async function startRecording() {
        if (!isOmniSelected()) {
            showToast("Les messages vocaux nécessitent NEXORA ONE+ ou NEXORA OMNI V1.");
            return;
        }

        if (!AITHER.user) {
            showToast("Connectez-vous pour envoyer un message vocal.");
            return;
        }

        if (AITHER.isLoading) {
            showToast("Attends la réponse en cours avant d'envoyer un vocal.");
            return;
        }

        if (AITHER.attachments.length >= AITHER.maxAttachments) {
            showToast("Maximum 5 fichiers.");
            return;
        }

        if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
            showToast("L'enregistrement vocal n'est pas disponible sur cet appareil.");
            return;
        }

        try {
            mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch (error) {
            console.error("[AITHER VOICE] Microphone refusé", error);
            showToast("Accès au microphone refusé.");
            return;
        }

        const mimeType = pickMimeType();

        try {
            mediaRecorder = mimeType
                ? new MediaRecorder(mediaStream, { mimeType })
                : new MediaRecorder(mediaStream);
        } catch (error) {
            console.error("[AITHER VOICE] MediaRecorder", error);
            releaseRecorder();
            showToast("Impossible de démarrer l'enregistrement.");
            return;
        }

        chunks = [];

        mediaRecorder.addEventListener("dataavailable", event => {
            if (event.data && event.data.size > 0) {
                chunks.push(event.data);
            }
        });

        mediaRecorder.addEventListener("stop", finishRecording);

        mediaRecorder.start();

        recording = true;
        setRecordingUI(true);

        showToast("Enregistrement… appuie à nouveau sur le micro pour envoyer.");

        stopTimer = setTimeout(stopRecording, MAX_RECORDING_MS);
    }

    function handleMicrophoneClick() {
        if (recording) {
            stopRecording();
        } else {
            startRecording();
        }
    }

    /* Remplace la dictée vocale d'app.js.
       app.js appelle initializeVoiceInput() au démarrage,
       donc cette version est utilisée automatiquement. */
    window.initializeVoiceInput = function () {
        if (!DOM.microphoneButton) return;

        DOM.microphoneButton.addEventListener("click", handleMicrophoneClick);
    };

})();
