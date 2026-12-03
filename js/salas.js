
// ===== SALAS.JS (PASO 5.4: SALAS Y PARTIDA EN LA NUBE) =====
// Conexión de los jugadores y las salas con Firebase.

import { auth, db, configuracionCompleta } from "./firebase-config.js";

import {
  signInAnonymously,
  setPersistence,
  inMemoryPersistence
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";

import {
  ref,
  set,
  get,
  remove,
  onValue,
  onDisconnect
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-database.js";

const NOMBRE_VALIDO = /^[A-Za-zÁÉÍÓÚáéíóúÑñÜü0-9 _-]{2,16}$/;
const CODIGO_VALIDO = /^[A-Z0-9]{5}$/;

let actual = null;
let sesion = null;

// ----- Mensajes de error -----

function errorAmigable(texto) {
  const error = new Error(texto);
  error.amigable = true;
  return error;
}

function esDenegado(error) {
  const texto =
    ((error && error.code) || "") + " " +
    ((error && error.message) || "");

  return (
    texto.toLowerCase().includes("permission_denied") ||
    texto.toLowerCase().includes("permission denied")
  );
}

function traducirError(error) {
  if (error && error.amigable) {
    return error;
  }

  console.error("Error de Firebase:", error);

  const texto =
    ((error && error.code) || "") + " " +
    ((error && error.message) || "");

  const minuscula = texto.toLowerCase();

  if (minuscula.includes("api-key-not-valid")) {
    return errorAmigable(
      "La configuración de Firebase no es válida."
    );
  }

  if (
    minuscula.includes("operation-not-allowed") ||
    minuscula.includes("admin-restricted-operation")
  ) {
    return errorAmigable(
      "La autenticación anónima no está habilitada en Firebase."
    );
  }

  if (esDenegado(error)) {
    return errorAmigable(
      "Firebase rechazó la operación. Revisa las reglas de seguridad."
    );
  }

  if (
    minuscula.includes("network") ||
    minuscula.includes("disconnected")
  ) {
    return errorAmigable(
      "No hay conexión con Firebase. Revisa tu internet."
    );
  }

  return errorAmigable(
    "Ocurrió un error inesperado. Revisa la consola con F12."
  );
}

// ----- Sesión de cada jugador -----

function obtenerSesion() {
  if (sesion === null) {
    sesion = setPersistence(auth, inMemoryPersistence)
      .then(function () {
        return signInAnonymously(auth);
      })
      .then(function (credencial) {
        return credencial.user;
      });

    sesion.catch(function () {
      sesion = null;
    });
  }

  return sesion;
}

// ----- Utilidades -----

function generarCodigo() {
  const caracteres = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let codigo = "";

  for (let i = 0; i < 5; i++) {
    codigo += caracteres.charAt(
      Math.floor(Math.random() * caracteres.length)
    );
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

function cancelarDesconexiones(sala) {
  sala.desconexiones.forEach(function (accion) {
    accion.cancel().catch(function () {});
  });

  sala.desconexiones = [];
}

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

// ----- Escuchar cambios de la sala -----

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

    sesionActual.desuscribir = onValue(
      referencia,

      function (instantanea) {
        if (actual !== sesionActual) {
          return;
        }

        const sala = instantanea.val();

        const sigoDentro =
          sala &&
          sala.anfitrion &&
          sala.jugadores &&
          sala.jugadores[sesionActual.uid];

        if (!sigoDentro) {
          const mensaje = sala
            ? "Ya no formas parte de la sala."
            : "La sala fue cerrada por el anfitrión.";

          cerrarLocal();
          alCambiar(null, mensaje);
          avisarPrimera();
          return;
        }

        const lista = Object.keys(sala.jugadores)
          .map(function (uid) {
            const jugador = sala.jugadores[uid];

            return {
              id: uid,
              nombre: jugador.nombre,
              color: jugador.color,
              cupo: Number(jugador.cupo),
              anfitrion: uid === sala.anfitrion
            };
          })
          .sort(function (a, b) {
            return a.cupo - b.cupo;
          });

        alCambiar({
          codigo: sesionActual.codigo,
          miId: sesionActual.uid,
          estado: sala.estado,
          anfitrionId: sala.anfitrion,
          jugadores: lista
        }, "");

        avisarPrimera();
      },

      function (error) {
        console.error("Error al escuchar la sala:", error);

        if (actual !== sesionActual) {
          return;
        }

        cerrarLocal();
        alCambiar(null, "Se perdió la conexión con la sala.");
        avisarPrimera();
      }
    );

    if (
      actual !== sesionActual &&
      sesionActual.desuscribir
    ) {
      sesionActual.desuscribir();
    }
  });
}

// ----- Crear una sala -----

async function crearSalaInterno(nombre, alCambiar) {
  if (!NOMBRE_VALIDO.test(nombre)) {
    throw errorAmigable(
      "El nombre debe tener de 2 a 16 caracteres."
    );
  }

  const usuario = await obtenerSesion();

  await salirDeSala();

  let codigo = null;

  // Buscamos un código que todavía no esté ocupado.
  for (let intento = 0; intento < 10 && codigo === null; intento++) {
    const candidato = generarCodigo();
    const referenciaSala = ref(db, "salas/" + candidato);

    const existe = await get(referenciaSala);

    if (existe.exists()) {
      continue;
    }

    try {
      await set(
        ref(db, "salas/" + candidato + "/anfitrion"),
        usuario.uid
      );

      codigo = candidato;
    } catch (error) {
      if (!esDenegado(error)) {
        throw error;
      }
    }
  }

  if (codigo === null) {
    throw errorAmigable(
      "No se pudo crear la sala. Inténtalo otra vez."
    );
  }

  const base = "salas/" + codigo;

  try {
    await set(
      ref(db, base + "/estado"),
      "espera"
    );

    await set(
      ref(db, base + "/cupos/1"),
      usuario.uid
    );

    await set(
      ref(db, base + "/jugadores/" + usuario.uid),
      datosJugador(nombre, 1)
    );
  } catch (error) {
    try {
      await remove(ref(db, base));
    } catch (limpieza) {
      console.warn("No se pudo limpiar la sala incompleta.");
    }

    throw error;
  }

  actual = {
    codigo: codigo,
    uid: usuario.uid,
    cupo: "1",
    esAnfitrion: true,
    desuscribir: null,
    desconexiones: []
  };

  const cierreAutomatico = onDisconnect(ref(db, base));

  await cierreAutomatico.remove();

  actual.desconexiones.push(cierreAutomatico);

  await escuchar(alCambiar);

  return {
    codigo: codigo,
    uid: usuario.uid
  };
}

// ----- Unirse a una sala -----

async function unirseSalaInterno(nombre, codigoEscrito, alCambiar) {
  const codigo = codigoEscrito.trim().toUpperCase();

  if (!NOMBRE_VALIDO.test(nombre)) {
    throw errorAmigable(
      "El nombre debe tener de 2 a 16 caracteres."
    );
  }

  if (!CODIGO_VALIDO.test(codigo)) {
    throw errorAmigable(
      "El código debe tener 5 caracteres."
    );
  }

  const usuario = await obtenerSesion();

  await salirDeSala();

  const base = "salas/" + codigo;

  const instantanea = await get(ref(db, base));
  const sala = instantanea.val();

  if (!sala || !sala.anfitrion || !sala.estado) {
    throw errorAmigable(
      "No existe una sala con ese código."
    );
  }

  if (sala.estado !== "espera") {
    throw errorAmigable(
      "Esa partida ya empezó. No se puede entrar."
    );
  }

  const nombreRepetido = Object.values(sala.jugadores || {})
    .some(function (jugador) {
      return (
        jugador.nombre.toLowerCase() === nombre.toLowerCase()
      );
    });

  if (nombreRepetido) {
    throw errorAmigable(
      "Ya existe un jugador con ese nombre."
    );
  }

  const cupos = sala.cupos || {};
  let cupoTomado = null;

  for (const numero of ["1", "2", "3", "4"]) {
    if (cupos[numero]) {
      continue;
    }

    try {
      await set(
        ref(db, base + "/cupos/" + numero),
        usuario.uid
      );

      cupoTomado = numero;
      break;
    } catch (error) {
      if (!esDenegado(error)) {
        throw error;
      }
    }
  }

  if (cupoTomado === null) {
    throw errorAmigable(
      "La sala está llena o la partida ya empezó."
    );
  }

  try {
    await set(
      ref(db, base + "/jugadores/" + usuario.uid),
      datosJugador(nombre, Number(cupoTomado))
    );
  } catch (error) {
    try {
      await remove(
        ref(db, base + "/cupos/" + cupoTomado)
      );
    } catch (limpieza) {}

    throw error;
  }

  actual = {
    codigo: codigo,
    uid: usuario.uid,
    cupo: cupoTomado,
    esAnfitrion: false,
    desuscribir: null,
    desconexiones: []
  };

  const limpiezaJugador = onDisconnect(
    ref(db, base + "/jugadores/" + usuario.uid)
  );

  await limpiezaJugador.remove();
  actual.desconexiones.push(limpiezaJugador);

  const limpiezaAsiento = onDisconnect(
    ref(db, base + "/cupos/" + cupoTomado)
  );

  await limpiezaAsiento.remove();
  actual.desconexiones.push(limpiezaAsiento);

  await escuchar(alCambiar);

  return {
    codigo: codigo,
    uid: usuario.uid
  };
}

// ----- INICIAR PARTIDA EN LA NUBE -----

async function iniciarPartida() {
  if (!actual) {
    throw errorAmigable(
      "Primero debes entrar a una sala."
    );
  }

  if (!actual.esAnfitrion) {
    throw errorAmigable(
      "Solamente el anfitrión puede iniciar la partida."
    );
  }

  const codigo = actual.codigo;
  const base = "salas/" + codigo;

  const instantanea = await get(ref(db, base));
  const sala = instantanea.val();

  if (!sala || sala.estado !== "espera") {
    throw errorAmigable(
      "La sala ya no está disponible para iniciar."
    );
  }

  const jugadores = sala.jugadores || {};
  const cupos = sala.cupos || {};

  if (Object.keys(jugadores).length !== 4) {
    throw errorAmigable(
      "Se necesitan exactamente cuatro jugadores."
    );
  }

  const ids = ["1", "2", "3", "4"].map(function (numero) {
    return cupos[numero];
  });

  if (ids.some(function (id) {
    return !id;
  })) {
    throw errorAmigable(
      "Todavía faltan jugadores por ocupar los cuatro puestos."
    );
  }

  if (new Set(ids).size !== 4) {
    throw errorAmigable(
      "Hay puestos repetidos. Revisa la sala."
    );
  }

  // Comprobamos que los cuatro puestos pertenezcan
  // a jugadores que todavía están registrados.
  const todosEstanRegistrados = ids.every(function (id) {
    return Boolean(jugadores[id]);
  });

  if (!todosEstanRegistrados) {
    throw errorAmigable(
      "Hay un puesto ocupado por un jugador que ya no está en la sala."
    );
  }

  // Elegimos al azar quién será el traidor.
  const numeroAleatorio = new Uint32Array(1);
  crypto.getRandomValues(numeroAleatorio);

  const posicionTraidor =
    numeroAleatorio[0] % ids.length;

  const roles = {};

  ids.forEach(function (id, posicion) {
    roles[id] =
      posicion === posicionTraidor
        ? "traidor"
        : "agente";
  });

  try {
    // Primero guardamos los roles.
    await set(
      ref(db, "roles/" + codigo),
      roles
    );

    // Después cambiamos el estado de la sala.
    // Así los jugadores reciben el aviso cuando
    // los roles ya están guardados.
    await set(
      ref(db, base + "/estado"),
      "jugando"
    );
  } catch (error) {
    // Si el cambio de estado falla y la sala continúa
    // en espera, intentamos limpiar los roles.
    try {
      const revision = await get(ref(db, base + "/estado"));

      if (revision.val() === "espera") {
        await remove(ref(db, "roles/" + codigo));
      }
    } catch (limpieza) {
      console.warn("No se pudieron limpiar los roles.");
    }

    throw error;
  }

  return true;
}

// ----- LEER SOLAMENTE MI ROL -----

async function leerMiRol() {
  if (!actual) {
    throw errorAmigable(
      "No estás dentro de una sala."
    );
  }

  const referencia = ref(
    db,
    "roles/" + actual.codigo + "/" + actual.uid
  );

  const instantanea = await get(referencia);
  const rol = instantanea.val();

  if (rol !== "agente" && rol !== "traidor") {
    throw errorAmigable(
      "Todavía no se ha encontrado tu rol. Inténtalo otra vez."
    );
  }

  return rol;
}

// ----- Salir de la sala -----

async function salirDeSala() {
  const sala = actual;

  if (!sala) {
    return;
  }

  // Evitamos que la escucha siga trabajando
  // mientras el jugador está saliendo.
  actual = null;

  if (sala.desuscribir) {
    sala.desuscribir();
  }

  try {
    if (sala.esAnfitrion) {
      const referenciaEstado = ref(
        db,
        "salas/" + sala.codigo + "/estado"
      );

      const estadoActual = await get(referenciaEstado);

      // Las reglas permiten borrar los roles
      // mientras la sala todavía está en espera.
      if (estadoActual.val() === "espera") {
        try {
          await remove(
            ref(db, "roles/" + sala.codigo)
          );
        } catch (error) {
          console.warn(
            "No se pudieron limpiar los roles de la sala."
          );
        }
      }

      // El anfitrión cierra la sala.
      await remove(
        ref(db, "salas/" + sala.codigo)
      );
    } else {
      // Los demás jugadores liberan su puesto.
      await remove(
        ref(
          db,
          "salas/" + sala.codigo +
          "/jugadores/" + sala.uid
        )
      );

      await remove(
        ref(
          db,
          "salas/" + sala.codigo +
          "/cupos/" + sala.cupo
        )
      );
    }
  } catch (error) {
    console.warn(
      "No se pudo limpiar la sala al salir:",
      error
    );
  }

  cancelarDesconexiones(sala);
}

// ----- Funciones públicas -----

async function crearSala(nombre, alCambiar) {
  try {
    return await crearSalaInterno(nombre, alCambiar);
  } catch (error) {
    throw traducirError(error);
  }
}

async function unirseSala(nombre, codigo, alCambiar) {
  try {
    return await unirseSalaInterno(
      nombre,
      codigo,
      alCambiar
    );
  } catch (error) {
    throw traducirError(error);
  }
}

async function iniciarPartidaSegura() {
  try {
    return await iniciarPartida();
  } catch (error) {
    throw traducirError(error);
  }
}

async function leerMiRolSeguro() {
  try {
    return await leerMiRol();
  } catch (error) {
    throw traducirError(error);
  }
}

// ----- Conexión disponible para principal.js -----

window.nube = {
  disponible: configuracionCompleta(),
  motivo: "Falta completar js/firebase-config.js.",

  crearSala: crearSala,
  unirseSala: unirseSala,
  salirDeSala: salirDeSala,

  iniciarPartida: iniciarPartidaSegura,
  leerMiRol: leerMiRolSeguro
};

// Preparamos la sesión de Firebase.
if (configuracionCompleta()) {
  obtenerSesion().catch(function (error) {
    console.error(
      "No se pudo iniciar la sesión:",
      error
    );
  });
}
