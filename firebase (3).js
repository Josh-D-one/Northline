/* Shared Firebase connection, used by admin.js and script.js. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { initializeAppCheck, ReCaptchaV3Provider } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app-check.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const CONFIG = window.AXORA_CONFIG || {};
const fb = CONFIG.firebase || {};

export const businessId = CONFIG.businessId || "";
export const configured = Boolean(fb.apiKey && fb.projectId && !/PASTE/.test(fb.apiKey + fb.projectId));

const app = configured ? initializeApp(fb) : null;

// App Check proves a request comes from your real website, not a script. It stays off until
// appCheckSiteKey is filled in config.js, so the site keeps working while you set it up.
const siteKey = CONFIG.appCheckSiteKey || "";
if (app && siteKey && !/PASTE/.test(siteKey)) {
  try { initializeAppCheck(app, { provider: new ReCaptchaV3Provider(siteKey), isTokenAutoRefreshEnabled: true }); }
  catch (err) { console.warn("App Check could not start.", err); }
}

export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
