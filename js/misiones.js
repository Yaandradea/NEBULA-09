
// ===== MISIONES.JS =====
// Las 5 misiones: textos, validación de respuestas y ventana emergente.

// ----- Utilidades para comparar respuestas -----
function normalizarTexto(texto) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extraerNumeros(texto) {
  const encontrados = texto.match(/\d+/g);
  return encontrados ? encontrados.map(Number) : [];
}

// ----- Definición de las misiones -----
const MISIONES = {
  1: {
    titulo: "Secuencia numérica",
    instrucciones: "El panel de energía muestra una secuencia. Descubre el patrón y escribe el número que sigue.",
    pregunta: "2, 4, 8, 16, ¿?",
    validar: function (texto) {
      return extraerNumeros(texto).join(",") === "32";
    }
  },

  2: {
    titulo: "Ordenar números",
    instrucciones: "Ordena estos códigos de menor a mayor. Escríbelos separados por comas.",
    pregunta: "9, 3, 7, 1",
    validar: function (texto) {
      return extraerNumeros(texto).join(",") === "1,3,7,9";
    }
  },

  3: {
    titulo: "Archivo secreto",
    instrucciones: "Para abrir el archivo, resuelve el acertijo y escribe la respuesta en una palabra.",
    pregunta: "Tengo hojas, pero no soy un árbol. Tengo lomo, pero no soy un animal. Guardo historias sin hablar. ¿Qué soy?",
    validar: function (texto) {
      const respuesta = normalizarTexto(texto);
      return respuesta === "libro" ||
             respuesta === "un libro" ||
             respuesta === "el libro";
    }
  },

  4: {
    titulo: "Comunicaciones",
    instrucciones: "La antena recibe una secuencia de letras. Escribe la letra que sigue.",
    pregunta: "A, C, E, G, ¿?",
    validar: function (texto) {
      return normalizarTexto(texto) === "i";
    }
  },

  5: {
    titulo: "Control de estación",
    instrucciones: "Calcula cuántos minutos tardan en terminar la revisión. Escribe solo el número.",
    pregunta: "Hay 6 consolas por revisar y 3 agentes. Cada agente tarda 4 minutos en revisar una consola. Si los tres trabajan al mismo tiempo, ¿cuántos minutos tardan en revisar las 6 consolas?",
    validar: function (texto) {
      return extraerNumeros(texto).join(",") === "8";
    }
  }
};

// ----- Referencias a la página -----
const ventanaMision = document.getElementById("ventana-mision");
const tituloMision = document.getElementById("mision-titulo");
const instruccionesMision = document.getElementById("mision-instrucciones");
const preguntaMision = document.getElementById("mision-pregunta");
const campoRespuesta = document.getElementById("campo-respuesta");
const botonEnviar = document.getElementById("boton-enviar-respuesta");
const botonCerrarMision = document.getElementById("boton-cerrar-mision");
const feedbackMision = document.getElementById("mision-feedback");
const textoProgreso = document.getElementById("info-progreso");
const barraRelleno = document.getElementById("barra-relleno");

let misionActual = null;

// ----- Progreso general -----
function actualizarProgreso() {
  if (
    !textoProgreso ||
    !barraRelleno ||
    typeof contarMisionesCompletadas !== "function"
  ) {
    return;
  }

  const hechas = contarMisionesCompletadas();

  textoProgreso.textContent =
    "Misiones completadas: " + hechas + " / " + TOTAL_MISIONES;

  barraRelleno.style.width =
    ((hechas / TOTAL_MISIONES) * 100) + "%";
}

// ----- Mensajes dentro de la ventana -----
function mostrarFeedback(texto, tipo) {
  if (!feedbackMision) return;

  feedbackMision.textContent = texto;
  feedbackMision.className = "feedback-mision " + tipo;
}

// ----- Abrir la ventana -----
function abrirMision(id) {
  const mision = MISIONES[id];

  if (!mision) {
    return;
  }

  // Comprobamos si Firebase ya inició la partida.
  if (estadoPartida !== "jugando") {

    if (
      typeof estadoSala !== "undefined" &&
      estadoSala === "jugando" &&
      estadoPartida === "espera"
    ) {
      cambiarEstado("jugando");
    } else {
      return;
    }
  }

  // Comprobamos que los elementos de la ventana existan.
  if (
    !ventanaMision ||
    !tituloMision ||
    !instruccionesMision ||
    !preguntaMision ||
    !campoRespuesta ||
    !botonEnviar
  ) {
    console.error("No se encontraron los elementos de la ventana de misiones.");
    return;
  }

  if (misionEstaCompletada(id)) {
    return;
  }

  misionActual = id;

  tituloMision.textContent =
    "MISIÓN " + id + ": " + mision.titulo.toUpperCase();

  instruccionesMision.textContent = mision.instrucciones;
  preguntaMision.textContent = mision.pregunta;

  campoRespuesta.value = "";
  campoRespuesta.disabled = false;
  botonEnviar.disabled = false;

  mostrarFeedback("", "");

  ventanaMision.classList.add("abierta");

  bloquearMovimiento(true);

  campoRespuesta.focus();
}

// ----- Cerrar la ventana -----
function cerrarMision() {
  misionActual = null;

  if (ventanaMision) {
    ventanaMision.classList.remove("abierta");
  }

  if (campoRespuesta) {
    campoRespuesta.disabled = false;
  }

  if (botonEnviar) {
    botonEnviar.disabled = false;
  }

  bloquearMovimiento(false);
}

// ----- Enviar la respuesta -----
function enviarRespuesta() {
  if (misionActual === null) {
    return;
  }

  const id = misionActual;

  if (misionEstaCompletada(id)) {
    mostrarFeedback("Esta misión ya fue completada.", "error");
    botonEnviar.disabled = true;
    return;
  }

  const texto = campoRespuesta.value;

  if (texto.trim() === "") {
    mostrarFeedback("Escribe una respuesta antes de enviar.", "error");
    return;
  }

  if (!MISIONES[id].validar(texto)) {
    mostrarFeedback(
      "Respuesta incorrecta. Revisa el patrón e inténtalo de nuevo.",
      "error"
    );

    campoRespuesta.select();
    return;
  }

  // Evitamos que se envíe la misma respuesta varias veces.
  campoRespuesta.disabled = true;
  botonEnviar.disabled = true;

  if (miRol === "traidor") {
    mostrarFeedback(
      "¡Respuesta correcta! (Como traidor, esta misión no cuenta para el equipo.)",
      "ok"
    );
    return;
  }

  // Registramos la misión completada por el agente.
  registrarMision(id, miId);

  actualizarProgreso();

  mostrarFeedback("¡Respuesta correcta! Misión completada.", "ok");

  // Comprobamos si se completaron todas las misiones.
  if (contarMisionesCompletadas() === TOTAL_MISIONES) {
    setTimeout(verificarVictoria, 1200);
  }
}

// ----- Botones y teclado -----
if (botonEnviar) {
  botonEnviar.addEventListener("click", enviarRespuesta);
}

if (botonCerrarMision) {
  botonCerrarMision.addEventListener("click", cerrarMision);
}

if (campoRespuesta) {
  campoRespuesta.addEventListener("keydown", function (evento) {
    if (evento.key === "Enter") {
      evento.preventDefault();
      enviarRespuesta();
    }
  });
}

document.addEventListener("keydown", function (evento) {
  if (evento.key === "Escape" && misionActual !== null) {
    cerrarMision();
  }
});
