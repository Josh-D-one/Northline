/* Shared Firebase connection, used by admin.js and script.js. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const CONFIG = window.AXORA_CONFIG || {};
const fb = CONFIG.firebase || {};

export const businessId = CONFIG.businessId || "";
export const configured = Boolean(fb.apiKey && fb.projectId && !/PASTE/.test(fb.apiKey + fb.projectId));

const app = configured ? initializeApp(fb) : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
