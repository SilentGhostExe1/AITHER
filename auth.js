/* =====================================================
   AITHER — AUTHENTICATION SYSTEM
   Supabase Auth
   Version 1.3.0
===================================================== */

"use strict";

const AITHER_AUTH = {

    supabase: null,
    user: null,
    profile: null,

    initialized: false,
    initializing: false,
    loading: false,
    signingOut: false,

    mode: "login",

    elements: {},
    config: window.AITHER_CONFIG || {},

    authSubscription: null

};


/* =====================================================
   1. INITIALISATION SUPABASE
===================================================== */

AITHER_AUTH.initClient = function () {

    if (this.supabase) return this.supabase;

    if (!window.supabase?.createClient) {
        throw new Error("Le SDK Supabase n'est pas chargé.");
    }

    const url = this.config.SUPABASE_URL;
    const key = this.config.SUPABASE_ANON_KEY;

    if (!url || !key) {
        throw new Error("Configuration Supabase manquante.");
    }

    this.supabase = window.supabase.createClient(url, key, {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
        }
    });

    return this.supabase;

};


/* =====================================================
   2. CRÉATION ET RÉCUPÉRATION DE L'ÉCRAN
===================================================== */

AITHER_AUTH.createScreen = function () {

    let screen = document.getElementById("authScreen");

    if (!screen) {

        screen = document.createElement("section");

        screen.id = "authScreen";
        screen.className = "auth-screen";

        screen.innerHTML = `
            <div class="auth-container">

                <div class="auth-brand">
                    <div class="auth-logo">A</div>
                    <span>AITHER</span>
                </div>

                <div class="auth-heading">

                    <span class="auth-eyebrow">
                        AITHER INTELLIGENCE
                    </span>

                    <h1 id="authTitle">Bon retour.</h1>

                    <p id="authSubtitle">
                        Connectez-vous pour retrouver votre espace intelligent.
                    </p>

                </div>

                <form id="authForm" class="auth-form">

                    <div class="auth-field hidden" id="authUsernameGroup">

                        <label for="authUsername">
                            Nom d'utilisateur
                        </label>

                        <input
                            type="text"
                            id="authUsername"
                            placeholder="Exemple : Alex"
                            autocomplete="nickname"
                            maxlength="32"
                        >

                    </div>

                    <div class="auth-field">

                        <label for="authEmail">
                            Adresse email
                        </label>

                        <input
                            type="email"
                            id="authEmail"
                            placeholder="vous@exemple.com"
                            autocomplete="email"
                            required
                        >

                    </div>

                    <div class="auth-field" id="authPasswordGroup">

                        <label for="authPassword">
                            <span id="authPasswordLabel">Mot de passe</span>
                        </label>

                        <input
                            type="password"
                            id="authPassword"
                            placeholder="Votre mot de passe"
                            autocomplete="current-password"
                            minlength="8"
                        >

                    </div>

                    <div class="auth-field hidden" id="authConfirmGroup">

                        <label for="authConfirmPassword">
                            Confirmer votre mot de passe
                        </label>

                        <input
                            type="password"
                            id="authConfirmPassword"
                            placeholder="Répétez votre mot de passe"
                            autocomplete="new-password"
                            minlength="8"
                        >

                    </div>

                    <button
                        type="button"
                        id="authForgotPassword"
                        class="auth-forgot">

                        Mot de passe oublié ?

                    </button>

                    <div
                        class="auth-feedback hidden"
                        id="authFeedback"
                        role="status"
                        aria-live="polite">
                    </div>

                    <button
                        type="submit"
                        class="auth-submit"
                        id="authSubmitButton">

                        Se connecter

                    </button>

                </form>

                <div class="auth-switch" id="authSwitch">

                    <span id="authSwitchText">
                        Vous n'avez pas encore de compte ?
                    </span>

                    <button
                        type="button"
                        id="authToggleMode">

                        Créer un compte

                    </button>

                </div>

                <button
                    type="button"
                    id="authRecoveryBack"
                    class="auth-forgot hidden">

                    Retour à la connexion

                </button>

                <p class="auth-footer">
                    AITHER — NEXORA ONE
                </p>

            </div>
        `;

        document.body.insertBefore(
            screen,
            document.body.firstChild
        );

    }

    this.elements = {

        screen,

        form: screen.querySelector("#authForm"),

        username: screen.querySelector("#authUsername"),
        usernameGroup: screen.querySelector("#authUsernameGroup"),

        email: screen.querySelector("#authEmail"),

        password: screen.querySelector("#authPassword"),
        passwordGroup: screen.querySelector("#authPasswordGroup"),

        confirmPassword: screen.querySelector("#authConfirmPassword"),
        confirmGroup: screen.querySelector("#authConfirmGroup"),

        passwordLabel: screen.querySelector("#authPasswordLabel"),

        title: screen.querySelector("#authTitle"),
        subtitle: screen.querySelector("#authSubtitle"),

        feedback: screen.querySelector("#authFeedback"),

        submit: screen.querySelector("#authSubmitButton"),

        toggle: screen.querySelector("#authToggleMode"),
        switchText: screen.querySelector("#authSwitchText"),
        switch: screen.querySelector("#authSwitch"),

        forgot: screen.querySelector("#authForgotPassword"),
        recoveryBack: screen.querySelector("#authRecoveryBack")

    };

    const requiredElements = [
        "form",
        "email",
        "password",
        "submit",
        "feedback",
        "title",
        "subtitle"
    ];

    for (const key of requiredElements) {

        if (!this.elements[key]) {
            throw new Error(
                "Élément manquant dans authScreen : " + key
            );
        }

    }

    this.bindEvents();

};


/* =====================================================
   3. ÉVÉNEMENTS
===================================================== */

AITHER_AUTH.bindEvents = function () {

    const e = this.elements;

    if (e.form.dataset.bound === "true") return;

    e.form.dataset.bound = "true";

    e.form.addEventListener("submit", event => {

        event.preventDefault();

        this.handleSubmit();

    });

    e.toggle?.addEventListener("click", () => {

        this.setMode(
            this.mode === "login" ? "register" : "login"
        );

    });

    e.forgot?.addEventListener("click", () => {

        this.setMode("recovery");

    });

    e.recoveryBack?.addEventListener("click", () => {

        this.setMode("login");

    });

    const logoutButton =
        document.getElementById("logoutButton");

    if (logoutButton && logoutButton.dataset.authBound !== "true") {

        logoutButton.dataset.authBound = "true";

        logoutButton.addEventListener("click", async event => {

            event.preventDefault();
            event.stopImmediatePropagation();

            await this.signOut();

        }, true);

    }

};


/* =====================================================
   4. GESTION DES MODES
===================================================== */

AITHER_AUTH.setMode = function (
    mode,
    keepFeedback = false
) {

    const allowedModes = [
        "login",
        "register",
        "recovery",
        "reset"
    ];

    if (!allowedModes.includes(mode)) {
        mode = "login";
    }

    this.mode = mode;

    if (!keepFeedback) {
        this.clearFeedback();
    }

    const e = this.elements;

    const isRegister = mode === "register";
    const isRecovery = mode === "recovery";
    const isReset = mode === "reset";

    e.usernameGroup.classList.toggle(
        "hidden",
        !isRegister
    );

    e.confirmGroup.classList.toggle(
        "hidden",
        !isRegister && !isReset
    );

    e.passwordGroup.classList.toggle(
        "hidden",
        isRecovery
    );

    e.forgot.classList.toggle(
        "hidden",
        mode !== "login"
    );

    e.switch.classList.toggle(
        "hidden",
        isRecovery || isReset
    );

    e.recoveryBack.classList.toggle(
        "hidden",
        !isRecovery
    );

    e.username.required = isRegister;

    e.confirmPassword.required =
        isRegister || isReset;

    e.password.required =
        !isRecovery;

    e.password.disabled =
        isRecovery;

    if (mode === "register") {

        e.title.textContent = "Créer votre compte.";

        e.subtitle.textContent =
            "Rejoignez AITHER et découvrez NEXORA ONE.";

        e.passwordLabel.textContent = "Mot de passe";

        e.password.placeholder =
            "Choisissez un mot de passe";

        e.submit.textContent =
            "Créer mon compte";

        e.toggle.textContent =
            "Se connecter";

        e.switchText.textContent =
            "Vous avez déjà un compte ?";

        e.password.autocomplete =
            "new-password";

    } else if (mode === "recovery") {

        e.title.textContent =
            "Mot de passe oublié ?";

        e.subtitle.textContent =
            "Indiquez votre adresse email pour recevoir un lien de réinitialisation.";

        e.submit.textContent =
            "Envoyer le lien";

    } else if (mode === "reset") {

        e.title.textContent =
            "Nouveau mot de passe.";

        e.subtitle.textContent =
            "Choisissez un nouveau mot de passe pour votre compte.";

        e.passwordLabel.textContent =
            "Nouveau mot de passe";

        e.password.placeholder =
            "Votre nouveau mot de passe";

        e.submit.textContent =
            "Enregistrer le mot de passe";

        e.password.autocomplete =
            "new-password";

    } else {

        e.title.textContent =
            "Bon retour.";

        e.subtitle.textContent =
            "Connectez-vous pour retrouver votre espace intelligent.";

        e.passwordLabel.textContent =
            "Mot de passe";

        e.password.placeholder =
            "Votre mot de passe";

        e.submit.textContent =
            "Se connecter";

        e.toggle.textContent =
            "Créer un compte";

        e.switchText.textContent =
            "Vous n'avez pas encore de compte ?";

        e.password.autocomplete =
            "current-password";

    }

};


/* =====================================================
   5. FEEDBACK
===================================================== */

AITHER_AUTH.showFeedback = function (
    message,
    type = "error"
) {

    const feedback = this.elements.feedback;

    feedback.textContent = message;

    feedback.className =
        "auth-feedback " + type;

};


AITHER_AUTH.clearFeedback = function () {

    if (!this.elements.feedback) return;

    this.elements.feedback.textContent = "";

    this.elements.feedback.className =
        "auth-feedback hidden";

};


/* =====================================================
   6. ÉTAT DE CHARGEMENT
===================================================== */

AITHER_AUTH.setLoading = function (loading) {

    this.loading = loading;

    const e = this.elements;

    e.submit.disabled = loading;
    e.email.disabled = loading;

    e.password.disabled =
        loading || this.mode === "recovery";

    e.username.disabled = loading;
    e.confirmPassword.disabled = loading;

    if (e.toggle) e.toggle.disabled = loading;
    if (e.forgot) e.forgot.disabled = loading;
    if (e.recoveryBack) e.recoveryBack.disabled = loading;

    if (loading) {

        e.submit.textContent =
            "Veuillez patienter...";

    } else {

        this.setMode(this.mode, true);

    }

};


/* =====================================================
   7. TRAITEMENT DU FORMULAIRE
===================================================== */

AITHER_AUTH.handleSubmit = async function () {

    if (this.loading) return;

    const e = this.elements;

    const email = e.email.value.trim();
    const password = e.password.value;

    this.clearFeedback();

    if (!email) {

        this.showFeedback(
            "Veuillez saisir votre adresse email."
        );

        return;

    }

    if (!e.form.reportValidity()) return;

    this.setLoading(true);

    try {

        if (this.mode === "recovery") {

            await this.sendPasswordReset(email);

            return;

        }

        if (password.length < 8) {

            throw new Error(
                "Le mot de passe doit contenir au moins 8 caractères."
            );

        }

        if (this.mode === "register") {

            const username = e.username.value.trim();
            const confirmation = e.confirmPassword.value;

            if (username.length < 2 || username.length > 32) {

                throw new Error(
                    "Le nom d'utilisateur doit contenir entre 2 et 32 caractères."
                );

            }

            if (password !== confirmation) {

                throw new Error(
                    "Les deux mots de passe ne correspondent pas."
                );

            }

            await this.signUp(
                email,
                password,
                username
            );

        } else if (this.mode === "reset") {

            const confirmation = e.confirmPassword.value;

            if (password !== confirmation) {

                throw new Error(
                    "Les deux mots de passe ne correspondent pas."
                );

            }

            await this.updatePassword(password);

        } else {

            await this.signIn(email, password);

        }

    } catch (error) {

        console.error("AITHER Auth:", error);

        this.showFeedback(
            this.translateError(error)
        );

    } finally {

        this.setLoading(false);

    }

};


/* =====================================================
   8. INSCRIPTION
===================================================== */

AITHER_AUTH.signUp = async function (
    email,
    password,
    username
) {

    const { data, error } =
        await this.supabase.auth.signUp({

            email,
            password,

            options: {
                data: {
                    display_name: username
                }
            }

        });

    if (error) throw error;

    if (
        data.user &&
        Array.isArray(data.user.identities) &&
        data.user.identities.length === 0
    ) {

        throw new Error("User already registered");

    }

    if (data.session && data.user) {

        await this.loadProfile(data.user);

        this.showApplication();

        return;

    }

    this.setMode("login");

    this.elements.email.value = email;
    this.elements.password.value = "";
    this.elements.confirmPassword.value = "";

    this.showFeedback(
        "Compte créé ! Vérifiez votre boîte email pour confirmer votre adresse avant de vous connecter.",
        "success"
    );

};


/* =====================================================
   9. CONNEXION
===================================================== */

AITHER_AUTH.signIn = async function (
    email,
    password
) {

    const { data, error } =
        await this.supabase.auth.signInWithPassword({

            email,
            password

        });

    if (error) throw error;

    await this.loadProfile(data.user);

    this.showApplication();

};


/* =====================================================
   10. RÉINITIALISATION — DEMANDE EMAIL
===================================================== */

AITHER_AUTH.sendPasswordReset = async function (
    email
) {

    const { error } =
        await this.supabase.auth.resetPasswordForEmail(
            email,
            {
                redirectTo:
                    window.location.origin +
                    window.location.pathname
            }
        );

    if (error) throw error;

    this.showFeedback(
        "Si cette adresse correspond à un compte, un email de réinitialisation sera envoyé. Vérifiez également vos courriers indésirables.",
        "success"
    );

};


/* =====================================================
   11. RÉINITIALISATION — NOUVEAU MOT DE PASSE
===================================================== */

AITHER_AUTH.updatePassword = async function (password) {

    const { error } =
        await this.supabase.auth.updateUser({

            password

        });

    if (error) throw error;

    // Fermer la session de récupération après modification.
    const { error: signOutError } =
        await this.supabase.auth.signOut();

    if (signOutError) {
        console.warn(
            "AITHER Auth: fermeture de session après réinitialisation:",
            signOutError
        );
    }

    this.user = null;
    this.profile = null;

    this.syncPublicState();

    this.elements.password.value = "";
    this.elements.confirmPassword.value = "";

    this.setMode("login");

    this.showAuthScreen();

    this.showFeedback(
        "Votre mot de passe a été modifié. Vous pouvez maintenant vous connecter.",
        "success"
    );

};


/* =====================================================
   12. CHARGEMENT DU PROFIL
===================================================== */

AITHER_AUTH.loadProfile = async function (user) {

    if (!user) {
        this.user = null;
        this.profile = null;
        this.syncPublicState();
        return;
    }

    this.user = user;

    const { data, error } = await this.supabase
        .from("profiles")
        .select(
            "id, display_name, email, avatar_url, plan, created_at"
        )
        .eq("id", user.id)
        .maybeSingle();

    if (error) {

        console.error(
            "AITHER Profile Error:",
            error
        );

        this.profile = null;

    } else {

        this.profile = data || null;

    }

    this.syncPublicState();

    this.updateProfileInterface();

};


/* =====================================================
   13. ÉTAT PUBLIC
===================================================== */

AITHER_AUTH.syncPublicState = function () {

    window.AITHER = window.AITHER || {};

    window.AITHER.user = this.user;
    window.AITHER.profile = this.profile;

    window.AITHER.Auth = {

        init: () => this.init(),

        signOut: () => this.signOut(),

        getUser: () => this.user,

        getProfile: () => this.profile,

        getClient: () => this.supabase

    };

};


/* =====================================================
   14. INTERFACE PROFIL
===================================================== */

AITHER_AUTH.updateProfileInterface = function () {

    if (!this.user) return;

    const email = this.user.email || "";

    const displayName =
        this.profile?.display_name ||
        this.user.user_metadata?.display_name ||
        email.split("@")[0] ||
        "Utilisateur";

    const plan =
        this.profile?.plan || "FREE";

    const avatar =
        displayName.trim().charAt(0).toUpperCase() || "A";

    const elements = {

        profileName: displayName,
        profilePlan: "Forfait " + plan,

        menuProfileName: displayName,
        menuProfileEmail: email,

        profileAvatar: avatar

    };

    Object.entries(elements).forEach(([id, value]) => {

        const element = document.getElementById(id);

        if (element) {
            element.textContent = value;
        }

    });

    const welcomeUser =
        document.getElementById("welcomeUser");

    if (welcomeUser) {
        welcomeUser.textContent = displayName;
    }

};


/* =====================================================
   15. AFFICHER L'APPLICATION
===================================================== */

AITHER_AUTH.showApplication = function () {

    const app = document.getElementById("app");

    if (app) {
        app.style.display = "";
    }

    if (this.elements.screen) {
        this.elements.screen.classList.add("hidden");
    }

    this.updateProfileInterface();

    document.dispatchEvent(
        new CustomEvent("aither:authenticated", {

            detail: {
                user: this.user,
                profile: this.profile
            }

        })
    );

};


/* =====================================================
   16. AFFICHER L'AUTHENTIFICATION
===================================================== */

AITHER_AUTH.showAuthScreen = function () {

    const app = document.getElementById("app");

    if (app) {
        app.style.display = "none";
    }

    if (this.elements.screen) {
        this.elements.screen.classList.remove("hidden");
    }

};


/* =====================================================
   17. DÉCONNEXION
===================================================== */

AITHER_AUTH.signOut = async function () {

    if (!this.supabase || this.signingOut) return;

    this.signingOut = true;

    try {

        const { error } =
            await this.supabase.auth.signOut();

        if (error) throw error;

        this.user = null;
        this.profile = null;

        this.syncPublicState();

        this.elements.form.reset();

        this.setMode("login");

        this.showAuthScreen();

        this.clearFeedback();

    } catch (error) {

        console.error(
            "AITHER SignOut Error:",
            error
        );

        this.showFeedback(
            "Impossible de vous déconnecter. Réessayez."
        );

    } finally {

        this.signingOut = false;

    }

};


/* =====================================================
   18. TRADUCTION DES ERREURS
===================================================== */

AITHER_AUTH.translateError = function (error) {

    const message =
        String(error?.message || "").toLowerCase();

    if (message.includes("invalid login credentials")) {
        return "Adresse email ou mot de passe incorrect.";
    }

    if (message.includes("user already registered")) {
        return "Cette adresse email possède déjà un compte.";
    }

    if (message.includes("password should be")) {
        return "Le mot de passe ne respecte pas les exigences de sécurité.";
    }

    if (message.includes("email not confirmed")) {
        return "Veuillez confirmer votre adresse email avant de vous connecter.";
    }

    if (message.includes("email rate limit")) {
        return "Trop d'emails ont été envoyés. Réessayez plus tard.";
    }

    if (
        message.includes("error sending") ||
        message.includes("not authorized")
    ) {
        return "L'email n'a pas pu être envoyé. Vérifiez la configuration email Supabase.";
    }

    if (
        message.includes("signups not allowed") ||
        message.includes("signups are disabled")
    ) {
        return "Les inscriptions sont désactivées pour le moment.";
    }

    if (message.includes("rate limit")) {
        return "Trop de tentatives. Veuillez patienter.";
    }

    if (
        message.includes("network") ||
        message.includes("fetch")
    ) {
        return "Impossible de joindre Supabase. Vérifiez votre connexion.";
    }

    return error?.message ||
        "Une erreur est survenue. Vérifiez vos informations et réessayez.";

};


/* =====================================================
   19. VÉRIFIER LA SESSION
===================================================== */

AITHER_AUTH.checkSession = async function () {

    const { data, error } =
        await this.supabase.auth.getSession();

    if (error) throw error;

    if (data.session?.user) {

        await this.loadProfile(data.session.user);

        this.showApplication();

    } else {

        this.user = null;
        this.profile = null;

        this.syncPublicState();

        this.showAuthScreen();

    }

};


/* =====================================================
   20. ÉCOUTER LES CHANGEMENTS D'AUTHENTIFICATION
===================================================== */

AITHER_AUTH.listenAuthChanges = function () {

    if (this.authSubscription) return;

    const { data } =
        this.supabase.auth.onAuthStateChange(
            (event, session) => {

                if (event === "SIGNED_OUT") {

                    this.user = null;
                    this.profile = null;

                    this.syncPublicState();

                    this.showAuthScreen();

                    return;

                }

                if (event === "PASSWORD_RECOVERY") {

                    this.user = session?.user || null;

                    this.setMode("reset");

                    this.showAuthScreen();

                    this.showFeedback(
                        "Vous pouvez maintenant choisir un nouveau mot de passe.",
                        "success"
                    );

                    return;

                }

                if (
                    event === "SIGNED_IN" &&
                    session?.user
                ) {

                    this.user = session.user;

                    this.syncPublicState();

                }

                if (
                    event === "TOKEN_REFRESHED" &&
                    session?.user
                ) {

                    this.user = session.user;

                    this.syncPublicState();

                }

            }
        );

    this.authSubscription =
        data?.subscription || null;

};


/* =====================================================
   21. ERREUR D'INITIALISATION
===================================================== */

AITHER_AUTH.showInitializationError = function () {

    const existing =
        document.getElementById("authSystemError");

    if (existing) return;

    const container = document.createElement("div");

    container.id = "authSystemError";
    container.className = "auth-system-error";

    const message = document.createElement("p");

    message.textContent =
        "AITHER ne peut pas initialiser le service d'authentification. Vérifiez votre connexion et réessayez.";

    const retry = document.createElement("button");

    retry.type = "button";
    retry.textContent = "Réessayer";

    retry.addEventListener("click", async () => {

        container.remove();

        this.initialized = false;

        await this.init();

    });

    container.append(message, retry);

    document.body.appendChild(container);

};


/* =====================================================
   22. INITIALISATION GÉNÉRALE
===================================================== */

AITHER_AUTH.init = async function () {

    if (this.initialized || this.initializing) return;

    this.initializing = true;

    try {

        if (document.readyState === "loading") {

            await new Promise(resolve => {

                document.addEventListener(
                    "DOMContentLoaded",
                    resolve,
                    { once: true }
                );

            });

        }

        const app = document.getElementById("app");

        if (app) {
            app.style.display = "none";
        }

        this.initClient();

        this.createScreen();

        this.setMode("login");

        this.showAuthScreen();

        this.listenAuthChanges();

        await this.checkSession();

        this.initialized = true;

        console.log(
            "AITHER Auth 1.3.0 : initialisé avec succès."
        );

    } catch (error) {

        console.error(
            "AITHER Auth Initialization Error:",
            error
        );

        const app = document.getElementById("app");

        if (app) {
            app.style.display = "none";
        }

        this.showInitializationError();

    } finally {

        this.initializing = false;

    }

};


/* =====================================================
   23. API PUBLIQUE
===================================================== */

window.AITHER_AUTH = AITHER_AUTH;

window.AITHER = window.AITHER || {};

window.AITHER.Auth = {

    init: () => AITHER_AUTH.init(),

    signOut: () => AITHER_AUTH.signOut(),

    getUser: () => AITHER_AUTH.user,

    getProfile: () => AITHER_AUTH.profile,

    getClient: () => AITHER_AUTH.supabase

};


/* =====================================================
   24. DÉMARRAGE
===================================================== */

AITHER_AUTH.init();