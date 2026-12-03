// ===== JUEGO.JS =====
// Reglas centrales de la partida: estados, roles y misiones.

// ----- Estados permitidos -----
// Cada estado indica a cuáles puede pasar. Todo lo demás está prohibido.
const TRANSICIONES = {
  espera: ["jugando"],
  jugando: ["reunion", "terminada"],
  reunion: ["jugando", "terminada"],
  terminada: ["espera"]
};

let estadoPartida = "espera";

// Intenta cambiar de estado. Devuelve true si se pudo, false si no estaba permitido.
function cambiarEstado(nuevoEstado) {
  const permitidos = TRANSICIONES[estadoPartida];

  if (!permitidos.includes(nuevoEstado)) {
    console.warn("Cambio de estado no permitido: " + estadoPartida + " -> " + nuevoEstado);
    return false;
  }

  estadoPartida = nuevoEstado;
  return true;
}

// Vuelve a la sala de espera (se usa al abandonar la sala).
function reiniciarEstado() {
  estadoPartida = "espera";
}

// ----- Roles -----

// Guarda todos los roles de la partida actual.
// SOLO PARA PRUEBAS: en el juego real cada jugador solo podrá leer su propio rol.
let rolesPartida = {};

// Número aleatorio entre 0 y (maximo - 1), usando el generador seguro del navegador.
function numeroAleatorio(maximo) {
  const arreglo = new Uint32Array(1);
  crypto.getRandomValues(arreglo);
  return arreglo[0] % maximo;
}

// Recibe la lista de jugadores y devuelve un objeto como:
// { j1: "agente", j2: "traidor", j3: "agente", j4: "agente" }
function asignarRoles(listaJugadores) {
  const posicionTraidor = numeroAleatorio(listaJugadores.length);
  const roles = {};

  listaJugadores.forEach(function (jugador, posicion) {
    roles[jugador.id] = (posicion === posicionTraidor) ? "traidor" : "agente";
  });

  rolesPartida = roles;
  return roles;
}

// ----- Misiones -----
const TOTAL_MISIONES = 5;

// Guarda qué misiones están completadas y quién las completó.
// Ejemplo: { 1: "j2", 4: "j3" }
let misionesCompletadas = {};

function reiniciarMisiones() {
  misionesCompletadas = {};
}

function misionEstaCompletada(id) {
  return misionesCompletadas[id] !== undefined;
}

// Devuelve true si se registró, false si ya estaba completada (evita duplicados).
function registrarMision(id, jugadorId) {
  if (misionEstaCompletada(id)) {
    return false;
  }
  misionesCompletadas[id] = jugadorId;
  return true;
}

function contarMisionesCompletadas() {
  return Object.keys(misionesCompletadas).length;
}