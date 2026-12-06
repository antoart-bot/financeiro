
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyA4hYbYQCPR_yzXLhQk51jVHbY5ljef8OE",
    authDomain: "wanderson-financeiro.firebaseapp.com",
    projectId: "wanderson-financeiro",
    storageBucket: "wanderson-financeiro.firebasestorage.app",
    messagingSenderId: "220039565823",
    appId: "1:220039565823:web:8a0864313a3905640857ca",
    measurementId: "G-L5T2P9JN1T"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
