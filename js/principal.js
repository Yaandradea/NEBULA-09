// ===== PRINCIPAL.JS (PASO 5.3: SALAS EN LA NUBE) =====
// Salas reales con Firebase. Con ?local=1 se usa el modo anterior con jugadores simulados.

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

// ----- Referencias a los elementos de la página -----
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
    codigo += caracteres.charAt(Math.floor(Math.random() * caracteres.length));
  }
  return codigo;
}

// ----- Dibujar la sala de espera -----
function dibujarSala() {
  document.getElementById("codigo-sala").textContent = codigoSala;
  contador.textContent = "Jugadores: " + jugadores.length + " / " + MAX_JUGADORES;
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
      nombre.textContent = jugadores[i].nombre + (jugadores[i].id === miId ? " (tú)" : "");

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

  const completa = (jugadores.length === MAX_JUGADORES);

  // En la nube el inicio de partida se activa en el paso 5.4
  botonIniciar.disabled = MODO_LOCAL ? !(esAnfitrion && completa) : true;

  if (!completa) {
    mensajeEspera.textContent = "Faltan " + (MAX_JUGADORES - jugadores.length) + " jugador(es) para comenzar.";
  } else if (MODO_LOCAL && esAnfitrion) {
    mensajeEspera.textContent = "¡Sala completa! Puedes iniciar la partida.";
  } else if (!MODO_LOCAL && esAnfitrion) {
    mensajeEspera.textContent = "¡Los 4 jugadores están conectados! El inicio de la partida se activa en el paso 5.4.";
  } else {
    mensajeEspera.textContent = "Sala completa. Esperando al anfitrión...";
  }
}

// ----- Pantalla del rol -----
function ocultarRol() {
  rolVisible = false;
  tarjetaRol.className = "tarjeta-rol";
  nombreRol.textContent = "???";
  descripcionRol.textContent = "Asegúrate de que nadie más mire tu pantalla.";
  botonRevelar.textContent = "REVELAR MI ROL";
}

function revelarRol() {
  rolVisible = true;
  tarjetaRol.className = "tarjeta-rol " + miRol;
  botonRevelar.textContent = "OCULTAR MI ROL";

  if (miRol === "traidor") {
    nombreRol.textContent = "TRAIDOR";
    descripcionRol.textContent = "Evita que te descubran. Participa en las reuniones y engaña a los agentes.";
  } else {
    nombreRol.textContent = "AGENTE";
    descripcionRol.textContent = "Cumple las misiones, explora la estación y descubre quién es el traidor.";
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
  reiniciarEstado();
  campoCodigo.value = "";
  errorRegistro.textContent = "";
  infoRegistro.textContent = "";
  mostrarPantalla("pantalla-bienvenida");
}

// Sale de la sala en la nube (si estaba en una) y vuelve a la bienvenida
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
  infoRegistro.textContent = valor ? "Conectando con la nube..." : "";
}

function nubeLista() {
  if (!window.nube) {
    errorRegistro.textContent = "No se pudo cargar la conexión con Firebase. Abre el juego con Live Server (no con doble clic) y mira la consola (F12).";
    return false;
  }
  if (!window.nube.disponible) {
    errorRegistro.textContent = window.nube.motivo;
    return false;
  }
  return true;
}

// Se ejecuta cada vez que cambia la sala en Firebase
function recibirDatosSala(datos, aviso) {
  if (datos === null) {
    if (codigoSala === "") {
      return;
    }
    jugadores = [];
    codigoSala = "";
    esAnfitrion = false;
    miId = "";
    mostrarPantalla("pantalla-registro");
    errorRegistro.textContent = aviso || "La sala fue cerrada.";
    return;
  }

  miId = datos.miId;
  codigoSala = datos.codigo;
  esAnfitrion = (datos.anfitrionId === datos.miId);
  jugadores = datos.jugadores.map(function (j) {
    return { id: j.id, nombre: j.nombre, anfitrion: j.anfitrion, color: j.color };
  });
  dibujarSala();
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
      errorRegistro.textContent = "No se pudo entrar a la sala. Inténtalo de nuevo.";
      return;
    }

    nombreJugador = nombre;
    dibujarSala();
    mostrarPantalla("pantalla-espera");
  } catch (error) {
    errorRegistro.textContent = error.message || "No se pudo completar la acción.";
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
    errorRegistro.textContent = "El nombre debe tener de 2 a 16 caracteres (letras, números, espacios, - o _).";
    return;
  }

  if (MODO_LOCAL) {
    nombreJugador = nombre;
    codigoSala = generarCodigo();
    esAnfitrion = true;
    miId = "j1";
    jugadores = [{ id: "j1", nombre: nombreJugador, anfitrion: true }];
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
    errorRegistro.textContent = "El nombre debe tener de 2 a 16 caracteres (letras, números, espacios, - o _).";
    return;
  }
  if (!codigoValido(codigo)) {
    errorRegistro.textContent = "El código debe tener 5 caracteres (letras y números).";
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
    mensajeEspera.textContent = "No se pudo copiar. Escribe el código a mano: " + codigoSala;
  }
});

// ----- Botón SIMULAR JUGADOR (solo modo local) -----
botonSimular.addEventListener("click", function () {
  if (!MODO_LOCAL) {
    return;
  }
  if (jugadores.length >= MAX_JUGADORES) {
    mensajeEspera.textContent = "La sala ya está llena (máximo " + MAX_JUGADORES + ").";
    return;
  }
  const numero = jugadores.length + 1;
  jugadores.push({ id: "j" + numero, nombre: "Tripulante " + numero, anfitrion: false });
  dibujarSala();
});

// ----- Botón INICIAR PARTIDA (solo modo local por ahora) -----
botonIniciar.addEventListener("click", function () {
  if (!MODO_LOCAL) {
    return;
  }
  if (!esAnfitrion || jugadores.length !== MAX_JUGADORES) {
    return;
  }

  if (!cambiarEstado("jugando")) {
    return;
  }

  const roles = asignarRoles(jugadores);
  miRol = roles[miId];

  // SOLO PARA PRUEBAS: en el juego real nadie podrá ver los roles de los demás.
  console.log("Roles repartidos (solo prueba):", roles);

  mensajeRol.textContent = "";
  ocultarRol();
  mostrarPantalla("pantalla-rol");
});

// ----- Botones ABANDONAR SALA (sala de espera y pantalla final) -----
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
  ocultarRol();
  mensajeRol.textContent = "";
  iniciarMapa(jugadores, miId);
  iniciarTemporizadorPartida();
  mostrarPantalla("pantalla-mapa");
});

// ----- Botón VOLVER A LA SALA desde la pantalla del rol (modo local) -----
document.getElementById("boton-volver-sala").addEventListener("click", function () {
  reiniciarEstado();
  miRol = "";
  dibujarSala();
  mostrarPantalla("pantalla-espera");
});

// ----- Botón VOLVER A LA SALA desde el mapa (modo local) -----
document.getElementById("boton-salir-mapa").addEventListener("click", function () {
  detenerMapa();
  detenerTemporizadorPartida();
  reiniciarEstado();
  miRol = "";
  dibujarSala();
  mostrarPantalla("pantalla-espera");
});

// ----- Botón NUEVA PARTIDA (pantalla final, modo local) -----
document.getElementById("boton-nueva-partida").addEventListener("click", function () {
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