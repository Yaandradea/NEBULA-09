
// ===== PRINCIPAL.JS =====
// Paso 5.4: inicio de partida en la nube.
// Con ?local=1 se puede probar el juego en modo local.

const MAX_JUGADORES = 4;
const MODO_LOCAL = new URLSearchParams(window.location.search).get("local") === "1";

// Estado de la sala y del jugador
let nombreJugador = "";
let codigoSala = "";
let esAnfitrion = false;
let jugadores = [];
let miId = "";
let miRol = "";
let rolVisible = false;
let ocupado = false;
let estadoSala = "espera";
let cargandoRol = false;
let partidaNubeProcesada = false;

// Referencias a los elementos de la página
const campoNombre = document.getElementById("campo-nombre");
const campoCodigo = document.getElementById("campo-codigo");
const errorRegistro = document.getElementById("error-registro");
const infoRegistro = document.getElementById("info-registro");
const botonCrear = document.getElementById("boton-crear");
const botonUnirse = document.getElementById("boton-unirse");
const listaJugadores = document.getElementById("lista-jugadores");
const contador = document.getElementById("contador");
const botonIniciar = document.getElementById("boton-iniciar");
const botonSimular = document.getElementById("boton-simular");
const botonCopiar = document.getElementById("boton-copiar-codigo");
const mensajeEspera = document.getElementById("mensaje-espera");

const tarjetaRol = document.getElementById("tarjeta-rol");
const nombreRol = document.getElementById("nombre-rol");
const descripcionRol = document.getElementById("descripcion-rol");
const botonRevelar = document.getElementById("boton-revelar");
const mensajeRol = document.getElementById("mensaje-rol");

// En modo nube no hace falta simular jugadores
if (!MODO_LOCAL) {
  botonSimular.style.display = "none";
}

// ----- Cambiar de pantalla -----
function mostrarPantalla(id) {
  document.querySelectorAll(".pantalla").forEach(function (pantalla) {
    pantalla.classList.remove("activa");
  });

  document.getElementById(id).classList.add("activa");
}

// ----- Validaciones -----
function nombreValido(nombre) {
  return /^[A-Za-zÁÉÍÓÚáéíóúÑñÜü0-9 _-]{2,16}$/.test(nombre);
}

function codigoValido(codigo) {
  return /^[A-Z0-9]{5}$/.test(codigo);
}

// Solo se usa en el modo local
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

// ----- Dibujar la sala de espera -----
function dibujarSala() {
  document.getElementById("codigo-sala").textContent = codigoSala;

  contador.textContent =
    "Jugadores: " + jugadores.length + " / " + MAX_JUGADORES;

  listaJugadores.innerHTML = "";

  for (let i = 0; i < MAX_JUGADORES; i++) {
    const fila = document.createElement("li");
    fila.className = "jugador";

    if (i < jugadores.length) {
      const avatar = document.createElement("span");
      avatar.className = "avatar";
      avatar.textContent = jugadores[i].nombre.charAt(0).toUpperCase();

      const nombre = document.createElement("span");
      nombre.className = "nombre-jugador";
      nombre.textContent =
        jugadores[i].nombre +
        (jugadores[i].id === miId ? " (tú)" : "");

      fila.appendChild(avatar);
      fila.appendChild(nombre);

      if (jugadores[i].anfitrion) {
        const insignia = document.createElement("span");
        insignia.className = "insignia";
        insignia.textContent = "ANFITRIÓN";
        fila.appendChild(insignia);
      }
    } else {
      fila.classList.add("vacio");
      fila.textContent = "Esperando jugador...";
    }

    listaJugadores.appendChild(fila);
  }

  const completa = jugadores.length === MAX_JUGADORES;

  if (MODO_LOCAL) {
    botonIniciar.disabled = !(esAnfitrion && completa);

    if (!completa) {
      mensajeEspera.textContent =
        "Faltan " + (MAX_JUGADORES - jugadores.length) +
        " jugador(es) para comenzar.";
    } else if (esAnfitrion) {
      mensajeEspera.textContent =
        "¡Sala completa! Puedes iniciar la partida.";
    } else {
      mensajeEspera.textContent =
        "Sala completa. Esperando al anfitrión...";
    }
  } else {
    botonIniciar.disabled =
      !(esAnfitrion && completa && estadoSala === "espera");

    if (estadoSala === "jugando") {
      mensajeEspera.textContent =
        "La partida ya comenzó. Cargando los roles...";
    } else if (!completa) {
      mensajeEspera.textContent =
        "Faltan " + (MAX_JUGADORES - jugadores.length) +
        " jugador(es) para comenzar.";
    } else if (esAnfitrion) {
      mensajeEspera.textContent =
        "¡Los 4 jugadores están conectados! Puedes iniciar la partida.";
    } else {
      mensajeEspera.textContent =
        "Sala completa. Esperando al anfitrión...";
    }
  }
}

// ----- Pantalla del rol -----
function ocultarRol() {
  rolVisible = false;
  tarjetaRol.className = "tarjeta-rol";
  nombreRol.textContent = "???";
  descripcionRol.textContent =
    "Asegúrate de que nadie más mire tu pantalla.";
  botonRevelar.textContent = "REVELAR MI ROL";
}

function revelarRol() {
  if (!miRol) {
    mensajeRol.textContent = "Todavía no se ha recibido tu rol.";
    return;
  }

  rolVisible = true;
  tarjetaRol.className = "tarjeta-rol " + miRol;
  botonRevelar.textContent = "OCULTAR MI ROL";

  if (miRol === "traidor") {
    nombreRol.textContent = "TRAIDOR";
    descripcionRol.textContent =
      "Evita que te descubran. Participa en las reuniones y engaña a los agentes.";
  } else {
    nombreRol.textContent = "AGENTE";
    descripcionRol.textContent =
      "Cumple las misiones, explora la estación y descubre quién es el traidor.";
  }
}

// ----- Limpiar todo y volver a la bienvenida -----
function abandonarSala() {
  detenerMapa();
  detenerTemporizadorPartida();

  jugadores = [];
  codigoSala = "";
  esAnfitrion = false;
  miId = "";
  miRol = "";
  estadoSala = "espera";
  cargandoRol = false;
  partidaNubeProcesada = false;
  rolVisible = false;

  reiniciarEstado();

  campoCodigo.value = "";
  errorRegistro.textContent = "";
  infoRegistro.textContent = "";

  mostrarPantalla("pantalla-bienvenida");
}

// Sale de la sala en la nube y vuelve a la bienvenida
async function salirYVolver() {
  if (!MODO_LOCAL && window.nube) {
    await window.nube.salirDeSala();
  }

  abandonarSala();
}

// ----- Conexión con la nube -----
function establecerOcupado(valor) {
  ocupado = valor;
  botonCrear.disabled = valor;
  botonUnirse.disabled = valor;

  infoRegistro.textContent =
    valor ? "Conectando con la nube..." : "";
}

function nubeLista() {
  if (!window.nube) {
    errorRegistro.textContent =
      "No se pudo cargar la conexión con Firebase. Abre el juego con Live Server y revisa la consola (F12).";
    return false;
  }

  if (!window.nube.disponible) {
    errorRegistro.textContent = window.nube.motivo;
    return false;
  }

  return true;
}

// ----- Recibir los cambios de Firebase -----
function recibirDatosSala(datos, aviso) {
  if (datos === null) {
    if (codigoSala === "") {
      return;
    }

    jugadores = [];
    codigoSala = "";
    esAnfitrion = false;
    miId = "";
    miRol = "";
    estadoSala = "espera";
    cargandoRol = false;
    partidaNubeProcesada = false;

    mostrarPantalla("pantalla-registro");
    errorRegistro.textContent = aviso || "La sala fue cerrada.";
    return;
  }

  miId = datos.miId;
  codigoSala = datos.codigo;
  esAnfitrion = datos.anfitrionId === datos.miId;
  estadoSala = datos.estado || "espera";

  // CORRECCIÓN:
  // También actualizamos el estado interno del juego.
  // Así misiones.js puede reconocer que la partida comenzó.
  if (estadoSala === "jugando" && estadoPartida !== "jugando") {
    cambiarEstado("jugando");
  }

  jugadores = datos.jugadores.map(function (j) {
    return {
      id: j.id,
      nombre: j.nombre,
      anfitrion: j.anfitrion,
      color: j.color
    };
  });

  dibujarSala();

  // Cuando Firebase informa que la partida comenzó,
  // cada jugador consulta únicamente su propio rol.
  if (
    !MODO_LOCAL &&
    estadoSala === "jugando" &&
    !partidaNubeProcesada &&
    !cargandoRol
  ) {
    obtenerMiRolNube();
  }
}

// ----- Obtener el rol personal desde Firebase -----
async function obtenerMiRolNube() {
  if (cargandoRol || partidaNubeProcesada) {
    return;
  }

  cargandoRol = true;
  mensajeEspera.textContent = "Preparando tu rol...";

  try {
    const rol = await window.nube.leerMiRol();

    if (rol !== "agente" && rol !== "traidor") {
      throw new Error("No se encontró un rol válido para tu jugador.");
    }

    miRol = rol;
    partidaNubeProcesada = true;

    mensajeRol.textContent = "";
    ocultarRol();
    mostrarPantalla("pantalla-rol");
  } catch (error) {
    mensajeEspera.textContent =
      error.message || "No se pudo cargar tu rol. Inténtalo de nuevo.";

    console.error("Error al consultar el rol:", error);
  } finally {
    cargandoRol = false;
  }
}

async function entrarEnSalaNube(nombre, accion) {
  errorRegistro.textContent = "";

  if (!nubeLista()) {
    return;
  }

  establecerOcupado(true);

  try {
    await accion();

    if (codigoSala === "") {
      errorRegistro.textContent =
        "No se pudo entrar a la sala. Inténtalo de nuevo.";
      return;
    }

    nombreJugador = nombre;
    dibujarSala();
    mostrarPantalla("pantalla-espera");
  } catch (error) {
    errorRegistro.textContent =
      error.message || "No se pudo completar la acción.";
  } finally {
    establecerOcupado(false);
  }
}

// ----- Botón COMENZAR -----
document.getElementById("boton-comenzar").addEventListener("click", function () {
  mostrarPantalla("pantalla-registro");
});

// ----- Botón CREAR SALA -----
botonCrear.addEventListener("click", function () {
  if (ocupado) {
    return;
  }

  const nombre = campoNombre.value.trim();
  errorRegistro.textContent = "";

  if (!nombreValido(nombre)) {
    errorRegistro.textContent =
      "El nombre debe tener de 2 a 16 caracteres (letras, números, espacios, - o _).";
    return;
  }

  if (MODO_LOCAL) {
    nombreJugador = nombre;
    codigoSala = generarCodigo();
    esAnfitrion = true;
    miId = "j1";

    jugadores = [
      { id: "j1", nombre: nombreJugador, anfitrion: true }
    ];

    dibujarSala();
    mostrarPantalla("pantalla-espera");
    return;
  }

  entrarEnSalaNube(nombre, function () {
    return window.nube.crearSala(nombre, recibirDatosSala);
  });
});

// ----- Botón UNIRME A LA SALA -----
botonUnirse.addEventListener("click", function () {
  if (ocupado) {
    return;
  }

  const nombre = campoNombre.value.trim();
  const codigo = campoCodigo.value.trim().toUpperCase();

  errorRegistro.textContent = "";

  if (!nombreValido(nombre)) {
    errorRegistro.textContent =
      "El nombre debe tener de 2 a 16 caracteres (letras, números, espacios, - o _).";
    return;
  }

  if (!codigoValido(codigo)) {
    errorRegistro.textContent =
      "El código debe tener 5 caracteres (letras y números).";
    return;
  }

  if (MODO_LOCAL) {
    nombreJugador = nombre;
    codigoSala = codigo;
    esAnfitrion = false;
    miId = "j2";

    jugadores = [
      { id: "j1", nombre: "Capitán Vega", anfitrion: true },
      { id: "j2", nombre: nombreJugador, anfitrion: false }
    ];

    dibujarSala();
    mostrarPantalla("pantalla-espera");
    return;
  }

  entrarEnSalaNube(nombre, function () {
    return window.nube.unirseSala(nombre, codigo, recibirDatosSala);
  });
});

// ----- Botón COPIAR CÓDIGO -----
botonCopiar.addEventListener("click", async function () {
  try {
    await navigator.clipboard.writeText(codigoSala);
    mensajeEspera.textContent = "Código copiado: " + codigoSala;
  } catch (error) {
    mensajeEspera.textContent =
      "No se pudo copiar. Escribe el código a mano: " + codigoSala;
  }
});

// ----- Botón SIMULAR JUGADOR (solo modo local) -----
botonSimular.addEventListener("click", function () {
  if (!MODO_LOCAL) {
    return;
  }

  if (jugadores.length >= MAX_JUGADORES) {
    mensajeEspera.textContent =
      "La sala ya está llena (máximo " + MAX_JUGADORES + ").";
    return;
  }

  const numero = jugadores.length + 1;

  jugadores.push({
    id: "j" + numero,
    nombre: "Tripulante " + numero,
    anfitrion: false
  });

  dibujarSala();
});

// ----- Botón INICIAR PARTIDA -----
botonIniciar.addEventListener("click", async function () {
  if (!esAnfitrion || jugadores.length !== MAX_JUGADORES) {
    return;
  }

  if (MODO_LOCAL) {
    if (!cambiarEstado("jugando")) {
      return;
    }

    const roles = asignarRoles(jugadores);
    miRol = roles[miId];

    mensajeRol.textContent = "";
    ocultarRol();
    mostrarPantalla("pantalla-rol");
    return;
  }

  if (!nubeLista() || estadoSala !== "espera") {
    return;
  }

  botonIniciar.disabled = true;
  mensajeEspera.textContent = "Iniciando partida...";

  try {
    await window.nube.iniciarPartida();

    mensajeEspera.textContent =
      "Partida iniciada. Preparando los roles...";
  } catch (error) {
    mensajeEspera.textContent =
      error.message || "No se pudo iniciar la partida.";

    dibujarSala();
  }
});

// ----- Botones ABANDONAR SALA -----
document.getElementById("boton-abandonar").addEventListener("click", salirYVolver);
document.getElementById("boton-abandonar-final").addEventListener("click", salirYVolver);

// ----- Botón REVELAR / OCULTAR ROL -----
botonRevelar.addEventListener("click", function () {
  if (rolVisible) {
    ocultarRol();
  } else {
    revelarRol();
  }
});

// ----- Botón CONTINUAR AL MAPA -----
document.getElementById("boton-continuar").addEventListener("click", function () {
  if (!miRol) {
    mensajeRol.textContent = "Espera a que se cargue tu rol.";
    return;
  }

  ocultarRol();
  mensajeRol.textContent = "";

  iniciarMapa(jugadores, miId);
  iniciarTemporizadorPartida();

  mostrarPantalla("pantalla-mapa");
});

// ----- Botón VOLVER A LA SALA desde la pantalla del rol -----
document.getElementById("boton-volver-sala").addEventListener("click", function () {
  if (!MODO_LOCAL) {
    mensajeRol.textContent =
      "La partida ya comenzó. No puedes regresar a la sala de espera.";
    return;
  }

  reiniciarEstado();
  miRol = "";
  dibujarSala();
  mostrarPantalla("pantalla-espera");
});

// ----- Botón VOLVER A LA SALA desde el mapa -----
document.getElementById("boton-salir-mapa").addEventListener("click", function () {
  if (!MODO_LOCAL) {
    mensajeRol.textContent =
      "Para salir de la partida, utiliza el botón de abandonar.";
    return;
  }

  detenerMapa();
  detenerTemporizadorPartida();
  reiniciarEstado();
  miRol = "";

  dibujarSala();
  mostrarPantalla("pantalla-espera");
});

// ----- Botón NUEVA PARTIDA -----
document.getElementById("boton-nueva-partida").addEventListener("click", function () {
  if (!MODO_LOCAL) {
    salirYVolver();
    return;
  }

  detenerMapa();
  detenerTemporizadorPartida();

  miRol = "";
  rolVisible = false;

  if (!cambiarEstado("espera")) {
    reiniciarEstado();
  }

  dibujarSala();
  mostrarPantalla("pantalla-espera");
});
