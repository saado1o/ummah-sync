import { initializeApp } from "firebase/app";
import {
    initializeAuth,
    browserLocalPersistence,
    browserSessionPersistence,
    browserPopupRedirectResolver,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
    apiKey: "AIzaSyCbQaE87_DabP05Q8LaGEFCPlN28CaAfx8",
    authDomain: "ummahsync-7a601.firebaseapp.com",
    projectId: "ummahsync-7a601",
    storageBucket: "ummahsync-7a601.firebasestorage.app",
    messagingSenderId: "672790717670",
    appId: "1:672790717670:web:8e71b034752810100fc727",
    measurementId: "G-GZDWCLC081"
};

const app = initializeApp(firebaseConfig);

export const auth = initializeAuth(app, {
    persistence: [browserLocalPersistence, browserSessionPersistence],
    popupRedirectResolver: browserPopupRedirectResolver,
});
export const db = getFirestore(app);
export const storage = getStorage(app);

export default app;
