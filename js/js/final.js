// ===== FINAL.JS =====
// Condiciones de victoria, reloj de la partida y pantalla de resultados.

// ----- Duración de la partida -----
const DURACION_PARTIDA_NORMAL = 300;   // 5 minutos

// SOLO PARA PRUEBAS: abre la página con ?tiempo=20 para una partida de 20 segundos.
// Lo quitaremos cuando el tiempo lo controle la nube.
function leerDuracionPartida() {
  const valor = Number(new URLSearchParams(window.location.search).get("tiempo"));
  if (Number.isInteger(valor) && valor >= 10 && valor <= 600) {
    return valor;
  }
  return DURACION_PARTIDA_NORMAL;
}

const DURACION_PARTIDA = leerDuracionPartida();

// ----- Referencias a la página -----
const infoTiempo = document.getElementById("info-tiempo");
const finalTitulo = document.getElementById("final-titulo");
const finalMotivo = document.getElementById("final-motivo");
const finalPersonal = document.getElementById("final-personal");
const finalMisiones = document.getElementById("final-misiones");
const finalLista = document.getElementById("final-lista");

// ----- Reloj de la partida -----
let tiempoPartidaRestante = DURACION_PARTIDA;
let intervaloPartida = null;
let ultimaMarca = 0;

function formatearTiempo(segundos) {
  const total = Math.max(0, Math.ceil(segundos));
  const minutos = Math.floor(total / 60);
  const resto = total % 60;
  return minutos + ":" + (resto < 10 ? "0" : "") + resto;
}

function mostrarTiempoPartida() {
  infoTiempo.textContent = "Tiempo restante: " + formatearTiempo(tiempoPartidaRestante);
}

function detenerTemporizadorPartida() {
  if (intervaloPartida !== null) {
    clearInterval(intervaloPartida);
    intervaloPartida = null;
  }
}

function iniciarTemporizadorPartida() {
  detenerTemporizadorPartida();
  tiempoPartidaRestante = DURACION_PARTIDA;
  ultimaMarca = Date.now();
  mostrarTiempoPartida();

  intervaloPartida = setInterval(function () {
    const ahora = Date.now();
    const transcurrido = (ahora - ultimaMarca) / 1000;
    ultimaMarca = ahora;

    // Durante una reunión (estado "reunion") el reloj queda pausado
    if (estadoPartida !== "jugando") {
      return;
    }

    tiempoPartidaRestante -= transcurrido;

    if (tiempoPartidaRestante <= 0) {
      tiempoPartidaRestante = 0;
      mostrarTiempoPartida();
      terminarPartida("traidor", "Se acabó el tiempo y nadie descubrió al traidor.");
      return;
    }

    mostrarTiempoPartida();
  }, 250);
}

// ----- Condiciones de victoria -----
// Devuelve { ganador, motivo } si la partida ya terminó, o null si sigue.
function evaluarVictoria() {
  const idTraidor = Object.keys(rolesPartida).find(function (id) {
    return rolesPartida[id] === "traidor";
  });

  // 1. Agentes: el traidor fue expulsado
  if (idTraidor !== undefined && estaExpulsado(idTraidor)) {
    return { ganador: "agentes", motivo: "El traidor fue descubierto y expulsado." };
  }

  // 2. Agentes: se completaron todas las misiones
  if (contarMisionesCompletadas() >= TOTAL_MISIONES) {
    return { ganador: "agentes", motivo: "Se completaron las " + TOTAL_MISIONES + " misiones de la estación." };
  }

  // 3. Traidor: solo queda un agente vivo (o ninguno)
  const agentesVivos = jugadores.filter(function (j) {
    return rolesPartida[j.id] === "agente" && !estaExpulsado(j.id);
  }).length;

  if (agentesVivos <= 1) {
    return { ganador: "traidor", motivo: "Solo queda un agente con vida. El traidor domina la estación." };
  }

  return null;
}

// Evalúa y, si hay ganador, termina la partida. Devuelve true si la partida terminó.
function verificarVictoria() {
  const resultado = evaluarVictoria();

  if (resultado === null) {
    return false;
  }
  return terminarPartida(resultado.ganador, resultado.motivo);
}

// ----- Terminar la partida -----
function terminarPartida(ganador, motivo) {
  // Solo se puede terminar una partida que está en curso (evita terminarla dos veces)
  if (estadoPartida !== "jugando" && estadoPartida !== "reunion") {
    return false;
  }
  if (!cambiarEstado("terminada")) {
    return false;
  }

  detenerTemporizadorPartida();
  detenerMapa();
  mostrarResultadoFinal(ganador, motivo);
  mostrarPantalla("pantalla-final");
  return true;
}

// ----- Pantalla de resultados -----
function mostrarResultadoFinal(ganador, motivo) {
  finalTitulo.textContent = (ganador === "agentes") ? "VICTORIA DE LOS AGENTES" : "VICTORIA DEL TRAIDOR";
  finalTitulo.className = "final-titulo " + ((ganador === "agentes") ? "agentes" : "traidor");
  finalMotivo.textContent = motivo;

  const yoGane = (ganador === "agentes" && miRol === "agente") ||
                 (ganador === "traidor" && miRol === "traidor");

  finalPersonal.textContent = yoGane ? "¡Ganaste!" : "Perdiste esta vez.";
  finalPersonal.className = "final-personal " + (yoGane ? "gano" : "perdio");

  finalMisiones.textContent = "Misiones completadas: " + contarMisionesCompletadas() + " / " + TOTAL_MISIONES;

  // Se revelan los roles de todos
  finalLista.innerHTML = "";

  jugadores.forEach(function (jugador) {
    const fila = document.createElement("li");
    fila.className = "fila-final";

    const nombre = document.createElement("span");
    nombre.className = "nombre-final";
    nombre.textContent = jugador.nombre + (jugador.id === miId ? " (tú)" : "");

    const rol = rolesPartida[jugador.id] === "traidor" ? "traidor" : "agente";
    const etiqueta = document.createElement("span");
    etiqueta.className = "etiqueta-rol " + rol;
    etiqueta.textContent = rol.toUpperCase();

    const estado = document.createElement("span");
    estado.className = "estado-final";
    estado.textContent = estaExpulsado(jugador.id) ? "Expulsado" : "En la estación";

    fila.appendChild(nombre);
    fila.appendChild(etiqueta);
    fila.appendChild(estado);
    finalLista.appendChild(fila);
  });
}