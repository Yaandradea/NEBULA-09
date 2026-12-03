// ===== FIREBASE-CONFIG.JS =====
// Conexión con Firebase. Este archivo es un módulo de JavaScript.

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-database.js";

// Copia estos valores desde: Firebase > Configuración del proyecto > Tus apps
const firebaseConfig = {
  apiKey: "AIzaSyCDBXLLj_N4K04GBtNH3kkxI8ZVGuaTnPI",
  authDomain: "nebula-09.firebaseapp.com",
  databaseURL: "https://nebula-09-default-rtdb.firebaseio.com",
  projectId: "nebula-09",
  storageBucket: "nebula-09.firebasestorage.app",
  messagingSenderId: "462428130804",
  appId: "1:462428130804:web:35ddc3001a83a2a204bda1"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

// Se usa solo para detectar si falta pegar algún valor
function configuracionCompleta() {
  return Object.values(firebaseConfig).every(function (valor) {
    return typeof valor === "string" && valor !== "" && !valor.startsWith("PEGA_AQUI");
  });
}

export { app, auth, db, configuracionCompleta };