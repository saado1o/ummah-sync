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

// Initialize Firebase services
// Use localStorage/sessionStorage auth persistence only. The default IndexedDB
// persistence can hang auth initialization inside iOS WKWebView (Capacitor),
// leaving onAuthStateChanged silent and the app stuck on its loading screen.
// On native shells (iOS Capacitor / macOS Tauri WKWebView) the proactive
// popup/redirect iframe initialization hangs in WKWebView, leaving auth state
// unresolved. Native builds hide Google sign-in and only need persistence.
const isNativeShell = typeof window !== 'undefined' && (
    window.Capacitor?.isNativePlatform?.() ||
    window.__TAURI_INTERNALS__ ||
    window.location.protocol === 'capacitor:' ||
    window.location.protocol === 'tauri:' ||
    window.location.protocol === 'ionic:'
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
