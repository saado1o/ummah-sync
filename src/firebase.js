import { initializeApp } from "firebase/app";
import { initializeAuth, browserLocalPersistence, browserSessionPersistence, browserPopupRedirectResolver } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

// Your web app's Firebase configuration
const firebaseConfig = {
    apiKey: "AIzaSyCbQaE87_DabP05Q8LaGEFCPlN28CaAfx8",
    authDomain: "ummahsync-7a601.firebaseapp.com",
    projectId: "ummahsync-7a601",
    storageBucket: "ummahsync-7a601.firebasestorage.app",
    messagingSenderId: "672790717670",
    appId: "1:672790717670:web:8e71b034752810100fc727",
    measurementId: "G-GZDWCLC081"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Use localStorage/sessionStorage auth persistence only. Default IndexedDB
// persistence can hang auth initialization inside iOS WKWebView (Capacitor).
// Popup/redirect resolver initialization is also skipped in native shells,
// where Google popup auth is unavailable and only email/phone Firebase auth is used.
const isNativeShell = typeof window !== 'undefined' && (
    window.Capacitor?.isNativePlatform?.() ||
    window.__TAURI_INTERNALS__ ||
    window.location?.protocol === 'capacitor:' ||
    window.location?.protocol === 'tauri:' ||
    window.location?.protocol === 'ionic:'
);

const authConfig = {
    persistence: [browserLocalPersistence, browserSessionPersistence],
    ...(isNativeShell ? {} : { popupRedirectResolver: browserPopupRedirectResolver }),
};

export const auth = initializeAuth(app, authConfig);
export const db = getFirestore(app);
export const storage = getStorage(app);
// Analytics is intentionally not initialized: Ummah Sync does not ship
// third-party usage tracking or advertising identifiers.

export default app;
