// ===== REUNIONES.JS =====
// Convocar reuniones, votar y expulsar. Los otros jugadores son simulados.

const DURACION_REUNION = 30;            // segundos
const MAX_REUNIONES_POR_JUGADOR = 1;

// ----- Estado de las reuniones -----
let reunionActiva = false;      // true desde que se convoca hasta que se cierra el resultado
let votacionAbierta = false;    // true solo mientras se puede votar
let participantes = [];         // ids de quienes pueden votar en esta reunión
let votos = {};                 // { idVotante: idObjetivo | "saltar" }
let expulsados = {};            // { idJugador: true }
let reunionesUsadas = {};       // { idJugador: cantidad }
let tiempoRestante = 0;
let temporizadorReunion = null;
let temporizadoresBots = [];

// ----- Referencias a la página -----
const ventanaReunion = document.getElementById("ventana-reunion");
const reunionSubtitulo = document.getElementById("reunion-subtitulo");
const reunionTiempo = document.getElementById("reunion-tiempo");
const zonaVotacion = document.getElementById("zona-votacion");
const listaVotacion = document.getElementById("lista-votacion");
const botonSaltar = document.getElementById("boton-saltar-voto");
const reunionContador = document.getElementById("reunion-contador");
const reunionMensaje = document.getElementById("reunion-mensaje");
const reunionResultado = document.getElementById("reunion-resultado");
const botonCerrarReunion = document.getElementById("boton-cerrar-reunion");
const botonReunion = document.getElementById("boton-reunion");

// ----- Consultas -----
function hayReunionActiva() {
  return reunionActiva;
}

function estaExpulsado(id) {
  return expulsados[id] === true;
}

function jugadoresVivos() {
  return jugadores.filter(function (j) {
    return !estaExpulsado(j.id);
  });
}

function nombreDe(id) {
  const jugador = jugadores.find(function (j) { return j.id === id; });
  return jugador ? jugador.nombre : "Desconocido";
}

function reunionesDisponibles(id) {
  return MAX_REUNIONES_POR_JUGADOR - (reunionesUsadas[id] || 0);
}

// ----- Botón CONVOCAR REUNIÓN -----
function actualizarBotonReunion() {
  const disponibles = reunionesDisponibles(miId);
  const puede = estadoPartida === "jugando" && !reunionActiva && !estaExpulsado(miId) && disponibles > 0;

  botonReunion.disabled = !puede;
  botonReunion.textContent = disponibles > 0
    ? "CONVOCAR REUNIÓN (" + disponibles + " DISPONIBLE)"
    : "REUNIÓN YA USADA";
}

// ----- Utilidades de pantalla -----
function limpiarTemporizadoresBots() {
  temporizadoresBots.forEach(function (id) { clearTimeout(id); });
  temporizadoresBots = [];
}

function detenerCuentaAtras() {
  if (temporizadorReunion !== null) {
    clearInterval(temporizadorReunion);
    temporizadorReunion = null;
  }
}

function actualizarContadorVotos() {
  reunionContador.textContent = "Votos emitidos: " + Object.keys(votos).length + " / " + participantes.length;
}

function agregarLinea(contenedor, texto, clase) {
  const linea = document.createElement("li");
  linea.textContent = texto;
  if (clase) {
    linea.className = clase;
  }
  contenedor.appendChild(linea);
}

// ----- Dibujar la lista de votación -----
function bloquearBotonesVoto() {
  listaVotacion.querySelectorAll("button").forEach(function (boton) {
    boton.disabled = true;
  });
  botonSaltar.disabled = true;
}

function dibujarListaVotacion() {
  listaVotacion.innerHTML = "";

  participantes.forEach(function (id) {
    const fila = document.createElement("li");
    fila.className = "fila-votacion";

    const nombre = document.createElement("span");
    nombre.className = "nombre-votacion";
    nombre.textContent = nombreDe(id) + (id === miId ? " (tú)" : "");
    fila.appendChild(nombre);

    if (id !== miId) {
      const boton = document.createElement("button");
      boton.className = "boton boton-votar";
      boton.textContent = "VOTAR";
      boton.addEventListener("click", function () {
        votarComoJugador(id);
      });
      fila.appendChild(boton);
    } else {
      const aviso = document.createElement("span");
      aviso.className = "aviso-propio";
      aviso.textContent = "No puedes votar por ti";
      fila.appendChild(aviso);
    }

    listaVotacion.appendChild(fila);
  });
}

// ----- Votar -----
// Devuelve true si el voto se guardó, false si fue rechazado.
function registrarVoto(votanteId, objetivoId) {
  if (!votacionAbierta) {
    return false;
  }
  if (!participantes.includes(votanteId)) {
    return false;                        // el votante no participa (por ejemplo, expulsado)
  }
  if (votos[votanteId] !== undefined) {
    return false;                        // ya votó: evita votos duplicados
  }
  if (objetivoId !== "saltar") {
    if (objetivoId === votanteId) {
      return false;                      // no se puede votar por uno mismo
    }
    if (!participantes.includes(objetivoId)) {
      return false;                      // el objetivo no está vivo
    }
  }

  votos[votanteId] = objetivoId;
  actualizarContadorVotos();

  if (Object.keys(votos).length === participantes.length) {
    finalizarVotacion();
  }
  return true;
}

function votarComoJugador(objetivoId) {
  const texto = (objetivoId === "saltar") ? "Saltar voto" : nombreDe(objetivoId);

  if (registrarVoto(miId, objetivoId)) {
    bloquearBotonesVoto();
    reunionMensaje.textContent = "Tu voto fue registrado: " + texto + ". Esperando a los demás...";
  }
}

// Los jugadores simulados votan al azar
function votarComoBot(botId) {
  const candidatos = participantes.filter(function (id) { return id !== botId; });
  let decision = "saltar";

  if (candidatos.length > 0 && Math.random() > 0.2) {
    decision = candidatos[Math.floor(Math.random() * candidatos.length)];
  }
  registrarVoto(botId, decision);
}

// ----- Convocar -----
function convocarReunion(idConvocante) {
  if (estadoPartida !== "jugando" || reunionActiva) {
    return false;
  }
  if (estaExpulsado(idConvocante) || reunionesDisponibles(idConvocante) <= 0) {
    return false;
  }
  if (!cambiarEstado("reunion")) {
    return false;
  }

  reunionesUsadas[idConvocante] = (reunionesUsadas[idConvocante] || 0) + 1;
  reunionActiva = true;
  votacionAbierta = true;
  votos = {};
  participantes = jugadoresVivos().map(function (j) { return j.id; });

  bloquearMovimiento(true);
  actualizarBotonReunion();

  reunionSubtitulo.textContent = "Convocada por " + nombreDe(idConvocante);
  reunionMensaje.textContent = "Elige a quién crees que es el traidor. Los votos son secretos hasta el final.";
  reunionResultado.innerHTML = "";
  reunionResultado.style.display = "none";
  botonCerrarReunion.style.display = "none";
  zonaVotacion.style.display = "block";
  botonSaltar.disabled = false;

  dibujarListaVotacion();
  actualizarContadorVotos();

  // Cuenta atrás
  tiempoRestante = DURACION_REUNION;
  reunionTiempo.textContent = "Tiempo restante: " + tiempoRestante + " s";
  temporizadorReunion = setInterval(function () {
    tiempoRestante--;
    reunionTiempo.textContent = "Tiempo restante: " + Math.max(tiempoRestante, 0) + " s";
    if (tiempoRestante <= 0) {
      finalizarVotacion();
    }
  }, 1000);

  // Cada jugador simulado vota en un momento distinto
  participantes.forEach(function (id) {
    if (id === miId) {
      return;
    }
    const espera = (1.5 + Math.random() * 10) * 1000;
    temporizadoresBots.push(setTimeout(function () {
      votarComoBot(id);
    }, espera));
  });

  ventanaReunion.classList.add("abierta");
  return true;
}

// ----- Terminar la votación y calcular el resultado -----
function finalizarVotacion() {
  if (!votacionAbierta) {
    return;                              // evita ejecutarla dos veces
  }

  votacionAbierta = false;
  detenerCuentaAtras();
  limpiarTemporizadoresBots();

  // Contar los votos
  const conteo = { saltar: 0 };
  participantes.forEach(function (id) { conteo[id] = 0; });

  Object.keys(votos).forEach(function (votante) {
    conteo[votos[votante]]++;
  });

  const sinVotar = participantes.length - Object.keys(votos).length;

  // Buscar el más votado
  const opciones = participantes.concat(["saltar"]);
  let maximo = 0;
  opciones.forEach(function (op) {
    if (conteo[op] > maximo) {
      maximo = conteo[op];
    }
  });
  const lideres = opciones.filter(function (op) { return conteo[op] === maximo; });

  let expulsadoId = null;
  let motivo = "";

  if (maximo === 0) {
    motivo = "Nadie votó. No se expulsa a nadie.";
  } else if (lideres.length > 1) {
    motivo = "Hubo empate. No se expulsa a nadie.";
  } else if (lideres[0] === "saltar") {
    motivo = "La mayoría decidió saltar. No se expulsa a nadie.";
  } else {
    expulsadoId = lideres[0];
  }

  // Mostrar el resultado
  reunionResultado.innerHTML = "";

  const titulo = document.createElement("p");
  titulo.className = "resultado-titulo";

  if (expulsadoId !== null) {
    expulsados[expulsadoId] = true;
    const eraTraidor = (rolesPartida[expulsadoId] === "traidor");
    titulo.textContent = nombreDe(expulsadoId) + " fue expulsado. " +
      (eraTraidor ? "¡Era el traidor!" : "No era el traidor.");
    titulo.classList.add(eraTraidor ? "acierto" : "fallo");
  } else {
    titulo.textContent = motivo;
  }
  reunionResultado.appendChild(titulo);

  const subtituloConteo = document.createElement("p");
  subtituloConteo.className = "resultado-seccion";
  subtituloConteo.textContent = "Conteo de votos";
  reunionResultado.appendChild(subtituloConteo);

  const listaConteo = document.createElement("ul");
  listaConteo.className = "lista-resultado";
  participantes.forEach(function (id) {
    agregarLinea(listaConteo, nombreDe(id) + ": " + conteo[id] + " voto(s)");
  });
  agregarLinea(listaConteo, "Saltar voto: " + conteo.saltar);
  if (sinVotar > 0) {
    agregarLinea(listaConteo, "Sin votar: " + sinVotar);
  }
  reunionResultado.appendChild(listaConteo);

  const subtituloDetalle = document.createElement("p");
  subtituloDetalle.className = "resultado-seccion";
  subtituloDetalle.textContent = "Quién votó por quién";
  reunionResultado.appendChild(subtituloDetalle);

  const listaDetalle = document.createElement("ul");
  listaDetalle.className = "lista-resultado";
  participantes.forEach(function (id) {
    let texto;
    if (votos[id] === undefined) {
      texto = nombreDe(id) + " no votó";
    } else if (votos[id] === "saltar") {
      texto = nombreDe(id) + " saltó el voto";
    } else {
      texto = nombreDe(id) + " votó por " + nombreDe(votos[id]);
    }
    agregarLinea(listaDetalle, texto);
  });
  reunionResultado.appendChild(listaDetalle);

  zonaVotacion.style.display = "none";
  reunionTiempo.textContent = "Votación terminada";
  reunionResultado.style.display = "block";

  // Si esta expulsión termina la partida, el botón lleva a los resultados finales
  botonCerrarReunion.textContent = (evaluarVictoria() !== null) ? "VER RESULTADO FINAL" : "VOLVER AL MAPA";
  botonCerrarReunion.style.display = "block";
}

// ----- Cerrar el resultado y volver al mapa (o ir al final de la partida) -----
function cerrarReunion() {
  if (!reunionActiva || votacionAbierta) {
    return;                              // no se puede cerrar mientras se vota
  }

  ventanaReunion.classList.remove("abierta");
  reunionActiva = false;

  // ¿Esta expulsión terminó la partida?
  if (verificarVictoria()) {
    return;
  }

  cambiarEstado("jugando");
  bloquearMovimiento(false);
  reunirJugadoresEnCentro();
  actualizarBotonReunion();

  if (estaExpulsado(miId)) {
    document.getElementById("mensaje-mapa").textContent =
      "Has sido expulsado. Ya no puedes votar, moverte ni hacer misiones.";
  } else {
    document.getElementById("mensaje-mapa").textContent = "";
  }
}

// ----- Cancelar todo (al salir de la partida) -----
function cancelarReunion() {
  detenerCuentaAtras();
  limpiarTemporizadoresBots();
  reunionActiva = false;
  votacionAbierta = false;
  ventanaReunion.classList.remove("abierta");
}

// ----- Empezar una partida nueva -----
function reiniciarReuniones() {
  cancelarReunion();
  expulsados = {};
  reunionesUsadas = {};
  votos = {};
  participantes = [];
  actualizarBotonReunion();
}

// ----- Botones -----
botonReunion.addEventListener("click", function () {
  convocarReunion(miId);
});

botonSaltar.addEventListener("click", function () {
  votarComoJugador("saltar");
});

botonCerrarReunion.addEventListener("click", cerrarReunion);