// ===== SALAS.JS =====
// Salas y jugadores en Firebase. Este archivo es un módulo de JavaScript.
// Deja un objeto "window.nube" para que principal.js lo use.

import { auth, db, configuracionCompleta } from "./firebase-config.js";
import { signInAnonymously, setPersistence, inMemoryPersistence } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import { ref, set, get, remove, onValue, onDisconnect } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-database.js";

const NOMBRE_VALIDO = /^[A-Za-zÁÉÍÓÚáéíóúÑñÜü0-9 _-]{2,16}$/;
const CODIGO_VALIDO = /^[A-Z0-9]{5}$/;

// Datos de la sala en la que estoy ahora (o null si no estoy en ninguna)
let actual = null;

// ----- Errores -----
function errorAmigable(texto) {
  const error = new Error(texto);
  error.amigable = true;
  return error;
}

function esDenegado(error) {
  const texto = ((error && error.code) || "") + " " + ((error && error.message) || "");
  const minuscula = texto.toLowerCase();
  return minuscula.includes("permission_denied") || minuscula.includes("permission denied");
}

// Convierte los errores técnicos en mensajes comprensibles
function traducirError(error) {
  if (error && error.amigable) {
    return error;
  }

  console.error("Error de Firebase:", error);
  const texto = ((error && error.code) || "") + " " + ((error && error.message) || "");
  const minuscula = texto.toLowerCase();

  if (minuscula.includes("api-key-not-valid")) {
    return errorAmigable("La apiKey de Firebase no es válida. Revisa js/firebase-config.js.");
  }
  if (minuscula.includes("operation-not-allowed") || minuscula.includes("admin-restricted-operation")) {
    return errorAmigable("La autenticación anónima no está habilitada en Firebase.");
  }
  if (esDenegado(error)) {
    return errorAmigable("Firebase rechazó la operación (reglas de seguridad).");
  }
  if (minuscula.includes("network")) {
    return errorAmigable("No hay conexión con Firebase. Revisa tu internet.");
  }
  return errorAmigable("Ocurrió un error inesperado. Mira la consola (F12) para más detalles.");
}

// ----- Sesión anónima (una por pestaña) -----
let sesion = null;

function obtenerSesion() {
  if (sesion === null) {
    sesion = setPersistence(auth, inMemoryPersistence)
      .then(function () { return signInAnonymously(auth); })
      .then(function (credencial) { return credencial.user; });

    // Si falla, se permite reintentar en la próxima acción
    sesion.catch(function () { sesion = null; });
  }
  return sesion;
}

// ----- Utilidades -----
function generarCodigo() {
  const caracteres = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let codigo = "";
  for (let i = 0; i < 5; i++) {
    codigo += caracteres.charAt(Math.floor(Math.random() * caracteres.length));
  }
  return codigo;
}

function datosJugador(nombre, cupo) {
  return {
    nombre: nombre,
    color: cupo - 1,
    x: 200 + (cupo - 1) * 130,
    y: 260,
    conectado: true,
    cupo: String(cupo)
  };
}

// Cancela las limpiezas automáticas pendientes
function cancelarDesconexiones(sala) {
  sala.desconexiones.forEach(function (accion) {
    accion.cancel().catch(function () {});
  });
  sala.desconexiones = [];
}

// Olvida la sala en este navegador (sin tocar Firebase)
function cerrarLocal() {
  const sala = actual;
  actual = null;

  if (sala) {
    if (sala.desuscribir) {
      sala.desuscribir();
    }
    cancelarDesconexiones(sala);
  }
}

// ----- Escuchar los cambios de la sala -----
// Devuelve una promesa que se cumple cuando llega la primera lectura.
function escuchar(alCambiar) {
  const sesionActual = actual;
  const referencia = ref(db, "salas/" + sesionActual.codigo);

  return new Promise(function (resolver) {
    let primera = true;

    function avisarPrimera() {
      if (primera) {
        primera = false;
        resolver();
      }
    }

    sesionActual.desuscribir = onValue(referencia, function (instantanea) {
      if (actual !== sesionActual) {
        return;                          // ya salí de esta sala
      }

      const sala = instantanea.val();
      const sigoDentro = sala && sala.anfitrion && sala.jugadores && sala.jugadores[sesionActual.uid];

      if (!sigoDentro) {
        const mensaje = sala ? "Ya no formas parte de la sala." : "La sala fue cerrada por el anfitrión.";
        cerrarLocal();
        alCambiar(null, mensaje);
        avisarPrimera();
        return;
      }

      const lista = Object.keys(sala.jugadores).map(function (uid) {
        const jugador = sala.jugadores[uid];
        return {
          id: uid,
          nombre: jugador.nombre,
          color: jugador.color,
          cupo: Number(jugador.cupo),
          anfitrion: uid === sala.anfitrion
        };
      }).sort(function (a, b) { return a.cupo - b.cupo; });

      alCambiar({
        codigo: sesionActual.codigo,
        miId: sesionActual.uid,
        estado: sala.estado,
        anfitrionId: sala.anfitrion,
        jugadores: lista
      }, "");
      avisarPrimera();
    }, function (error) {
      console.error("Error al escuchar la sala:", error);
      if (actual !== sesionActual) {
        return;
      }
      cerrarLocal();
      alCambiar(null, "Se perdió la conexión con la sala.");
      avisarPrimera();
    });

    // Por si la sala se cerró antes de terminar de suscribirse
    if (actual !== sesionActual && sesionActual.desuscribir) {
      sesionActual.desuscribir();
    }
  });
}

// ----- Crear una sala -----
async function crearSalaInterno(nombre, alCambiar) {
  if (!NOMBRE_VALIDO.test(nombre)) {
    throw errorAmigable("El nombre debe tener de 2 a 16 caracteres (letras, números, espacios, - o _).");
  }

  const usuario = await obtenerSesion();
  await salirDeSala();

  // Buscar un código libre: si ya existe, Firebase rechaza la escritura y probamos otro
  let codigo = null;
  for (let intento = 0; intento < 10 && codigo === null; intento++) {
    const candidato = generarCodigo();
    try {
      await set(ref(db, "salas/" + candidato + "/anfitrion"), usuario.uid);
      codigo = candidato;
    } catch (error) {
      if (!esDenegado(error)) {
        throw error;
      }
      console.warn("El código " + candidato + " no estaba disponible. Se prueba otro.");
    }
  }

  if (codigo === null) {
    throw errorAmigable("No se pudo crear la sala. Revisa las reglas de Firebase e inténtalo otra vez.");
  }

  const base = "salas/" + codigo;

  try {
    await set(ref(db, base + "/estado"), "espera");
    await set(ref(db, base + "/cupos/1"), usuario.uid);
    await set(ref(db, base + "/jugadores/" + usuario.uid), datosJugador(nombre, 1));
  } catch (error) {
    try { await remove(ref(db, base)); } catch (limpieza) { /* se ignora */ }
    throw error;
  }

  actual = { codigo: codigo, uid: usuario.uid, cupo: "1", esAnfitrion: true, desuscribir: null, desconexiones: [] };

  // Si el anfitrión se desconecta, la sala se cierra sola
  const cierreAutomatico = onDisconnect(ref(db, base));
  await cierreAutomatico.remove();
  actual.desconexiones.push(cierreAutomatico);

  await escuchar(alCambiar);
  return { codigo: codigo, uid: usuario.uid };
}

// ----- Unirse a una sala -----
async function unirseSalaInterno(nombre, codigoEscrito, alCambiar) {
  const codigo = codigoEscrito.trim().toUpperCase();

  if (!NOMBRE_VALIDO.test(nombre)) {
    throw errorAmigable("El nombre debe tener de 2 a 16 caracteres (letras, números, espacios, - o _).");
  }
  if (!CODIGO_VALIDO.test(codigo)) {
    throw errorAmigable("El código debe tener 5 caracteres (letras y números).");
  }

  const usuario = await obtenerSesion();
  await salirDeSala();

  const base = "salas/" + codigo;
  const instantanea = await get(ref(db, base));
  const sala = instantanea.val();

  if (!sala || !sala.anfitrion || !sala.estado) {
    throw errorAmigable("No existe una sala con ese código.");
  }
  if (sala.estado !== "espera") {
    throw errorAmigable("Esa partida ya empezó. No se puede entrar.");
  }

  const nombreRepetido = Object.values(sala.jugadores || {}).some(function (jugador) {
    return jugador.nombre.toLowerCase() === nombre.toLowerCase();
  });
  if (nombreRepetido) {
    throw errorAmigable("Ya hay un jugador con ese nombre en la sala. Elige otro.");
  }

  // Reclamar el primer asiento libre
  const cupos = sala.cupos || {};
  let cupoTomado = null;

  for (const numero of ["1", "2", "3", "4"]) {
    if (cupos[numero]) {
      continue;
    }
    try {
      await set(ref(db, base + "/cupos/" + numero), usuario.uid);
      cupoTomado = numero;
      break;
    } catch (error) {
      if (!esDenegado(error)) {
        throw error;
      }
      // Alguien lo tomó antes: se prueba con el siguiente asiento
    }
  }

  if (cupoTomado === null) {
    throw errorAmigable("La sala está llena (máximo 4 jugadores) o la partida ya empezó.");
  }

  try {
    await set(ref(db, base + "/jugadores/" + usuario.uid), datosJugador(nombre, Number(cupoTomado)));
  } catch (error) {
    try { await remove(ref(db, base + "/cupos/" + cupoTomado)); } catch (limpieza) { /* se ignora */ }
    throw error;
  }

  actual = { codigo: codigo, uid: usuario.uid, cupo: cupoTomado, esAnfitrion: false, desuscribir: null, desconexiones: [] };

  // Si me desconecto, mi asiento se libera solo
  const limpiezaJugador = onDisconnect(ref(db, base + "/jugadores/" + usuario.uid));
  await limpiezaJugador.remove();
  actual.desconexiones.push(limpiezaJugador);

  const limpiezaAsiento = onDisconnect(ref(db, base + "/cupos/" + cupoTomado));
  await limpiezaAsiento.remove();
  actual.desconexiones.push(limpiezaAsiento);

  await escuchar(alCambiar);
  return { codigo: codigo, uid: usuario.uid };
}

// ----- Salir de la sala -----
async function salirDeSala() {
  const sala = actual;
  if (!sala) {
    return;
  }

  actual = null;
  if (sala.desuscribir) {
    sala.desuscribir();
  }

  try {
    if (sala.esAnfitrion) {
      // El anfitrión cierra la sala completa
      await remove(ref(db, "salas/" + sala.codigo));
    } else {
      await remove(ref(db, "salas/" + sala.codigo + "/jugadores/" + sala.uid));
      await remove(ref(db, "salas/" + sala.codigo + "/cupos/" + sala.cupo));
    }
  } catch (error) {
    console.warn("No se pudo limpiar la sala al salir:", error);
  }

  cancelarDesconexiones(sala);
}

// ----- Funciones públicas (con mensajes de error comprensibles) -----
async function crearSala(nombre, alCambiar) {
  try {
    return await crearSalaInterno(nombre, alCambiar);
  } catch (error) {
    throw traducirError(error);
  }
}

async function unirseSala(nombre, codigo, alCambiar) {
  try {
    return await unirseSalaInterno(nombre, codigo, alCambiar);
  } catch (error) {
    throw traducirError(error);
  }
}

window.nube = {
  disponible: configuracionCompleta(),
  motivo: "Falta completar js/firebase-config.js (todavía hay valores PEGA_AQUI).",
  crearSala: crearSala,
  unirseSala: unirseSala,
  salirDeSala: salirDeSala
};

// Se inicia la sesión de antemano para que crear o unirse sea más rápido
if (configuracionCompleta()) {
  obtenerSesion().catch(function () { /* se reintenta al crear o unirse */ });
}