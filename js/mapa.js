// ===== MAPA.JS =====
// Dibuja la estación, mueve a los personajes y detecta las estaciones de misión.

const MAPA_ANCHO = 800;
const MAPA_ALTO = 520;
const RADIO_JUGADOR = 12;
const VELOCIDAD_JUGADOR = 170;   // píxeles por segundo
const VELOCIDAD_BOT = 70;
const DISTANCIA_INTERACCION = 40;

const COLORES_JUGADOR = ["#00e5ff", "#ff2e97", "#ffc83d", "#9d4dff"];

// ----- Habitaciones (todas son zonas por donde se puede caminar) -----
const HABITACIONES = [
  { nombre: "Centro de control", x: 20,  y: 20,  w: 240, h: 170, color: "#00e5ff" },
  { nombre: "Laboratorio",       x: 280, y: 20,  w: 240, h: 170, color: "#9d4dff" },
  { nombre: "Comunicaciones",    x: 540, y: 20,  w: 240, h: 170, color: "#ff2e97" },
  { nombre: "Zona central",      x: 20,  y: 210, w: 760, h: 100, color: "#8fa3c7" },
  { nombre: "Archivo",           x: 20,  y: 330, w: 370, h: 170, color: "#ffc83d" },
  { nombre: "Sala de energía",   x: 410, y: 330, w: 370, h: 170, color: "#7dffb3" }
];

// ----- Puertas: conectan cada habitación con la zona central -----
const PUERTAS = [
  { x: 110, y: 185, w: 60, h: 30 },
  { x: 370, y: 185, w: 60, h: 30 },
  { x: 630, y: 185, w: 60, h: 30 },
  { x: 180, y: 305, w: 60, h: 30 },
  { x: 570, y: 305, w: 60, h: 30 }
];

const ZONAS_CAMINABLES = HABITACIONES.concat(PUERTAS);

// ----- Estaciones de misión (una por misión) -----
const ESTACIONES = [
  { id: 1, nombre: "Secuencia numérica",  x: 400, y: 105 },
  { id: 2, nombre: "Ordenar números",     x: 140, y: 105 },
  { id: 3, nombre: "Archivo secreto",     x: 205, y: 415 },
  { id: 4, nombre: "Comunicaciones",      x: 660, y: 105 },
  { id: 5, nombre: "Control de estación", x: 595, y: 415 }
];

// ----- Estado del mapa -----
let lienzo = null;
let contexto = null;
let mapaActivo = false;
let idBucle = null;
let ultimoTiempo = 0;
let jugadoresMapa = [];
let miIdMapa = "";
let estacionCercana = null;
let textoUbicacion = "";
let textoMision = "";
let movimientoBloqueado = false;

const teclas = {};
const direccionTactil = { x: 0, y: 0 };

const infoUbicacion = document.getElementById("info-ubicacion");
const infoMision = document.getElementById("info-mision");
const botonInteractuar = document.getElementById("boton-interactuar");
const mensajeMapa = document.getElementById("mensaje-mapa");

// ----- Consultas a otros archivos (con comprobación por si aún no cargaron) -----
function jugadorExpulsado(id) {
  return typeof estaExpulsado === "function" && estaExpulsado(id);
}

function reunionEnCurso() {
  return typeof hayReunionActiva === "function" && hayReunionActiva();
}

// ----- Bloqueo del movimiento (misión o reunión abierta) -----
function bloquearMovimiento(bloqueado) {
  movimientoBloqueado = bloqueado;

  if (bloqueado) {
    for (const tecla in teclas) {
      teclas[tecla] = false;
    }
    direccionTactil.x = 0;
    direccionTactil.y = 0;
  }
}

// ----- Colisiones -----
function puntoCaminable(px, py) {
  for (let i = 0; i < ZONAS_CAMINABLES.length; i++) {
    const z = ZONAS_CAMINABLES[i];
    if (px >= z.x && px <= z.x + z.w && py >= z.y && py <= z.y + z.h) {
      return true;
    }
  }
  return false;
}

// Un personaje cabe en (x, y) si sus 4 esquinas están en zonas caminables.
function posicionValida(x, y) {
  const r = RADIO_JUGADOR;
  return puntoCaminable(x - r, y - r) &&
         puntoCaminable(x + r, y - r) &&
         puntoCaminable(x - r, y + r) &&
         puntoCaminable(x + r, y + r);
}

function habitacionEn(x, y) {
  for (let i = 0; i < HABITACIONES.length; i++) {
    const h = HABITACIONES[i];
    if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
      return h.nombre;
    }
  }
  return "Pasadizo";
}

// Mueve por ejes separados. Devuelve true si chocó con una pared.
function intentarMover(jugador, dx, dy) {
  let choco = false;

  if (dx !== 0) {
    if (posicionValida(jugador.x + dx, jugador.y)) {
      jugador.x += dx;
    } else {
      choco = true;
    }
  }
  if (dy !== 0) {
    if (posicionValida(jugador.x, jugador.y + dy)) {
      jugador.y += dy;
    } else {
      choco = true;
    }
  }
  return choco;
}

// ----- Jugadores simulados -----
function nuevaDireccionBot(bot) {
  const opciones = [
    { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }, { x: 0, y: 0 }
  ];
  bot.dir = opciones[Math.floor(Math.random() * opciones.length)];
  bot.tiempoCambio = 0.8 + Math.random() * 1.8;
}

// ----- Reunir a los jugadores vivos en la zona central (al terminar una reunión) -----
function reunirJugadoresEnCentro() {
  let posicion = 0;

  jugadoresMapa.forEach(function (jugador) {
    if (jugadorExpulsado(jugador.id)) {
      return;
    }
    jugador.x = 200 + posicion * 130;
    jugador.y = 260;
    nuevaDireccionBot(jugador);
    posicion++;
  });
}

// ----- Iniciar y detener -----
function iniciarMapa(listaJugadores, idLocal) {
  detenerMapa();

  lienzo = document.getElementById("lienzo-mapa");
  contexto = lienzo.getContext("2d");
  miIdMapa = idLocal;
  estacionCercana = null;
  textoUbicacion = "";
  textoMision = "";
  mensajeMapa.textContent = "";

  // Cada partida empieza con las misiones y las reuniones reiniciadas
  reiniciarMisiones();
  reiniciarReuniones();
  actualizarProgreso();
  bloquearMovimiento(false);

  // Todos empiezan en la zona central, separados entre sí.
  jugadoresMapa = listaJugadores.map(function (jugador, indice) {
    const personaje = {
      id: jugador.id,
      nombre: jugador.nombre,
      color: COLORES_JUGADOR[indice % COLORES_JUGADOR.length],
      x: 200 + indice * 130,
      y: 260,
      dir: { x: 0, y: 0 },
      tiempoCambio: 0
    };
    nuevaDireccionBot(personaje);
    return personaje;
  });

  mapaActivo = true;
  ultimoTiempo = performance.now();
  idBucle = requestAnimationFrame(bucle);
}

function detenerMapa() {
  mapaActivo = false;
  if (idBucle !== null) {
    cancelAnimationFrame(idBucle);
    idBucle = null;
  }

  // Si había una misión o una reunión abierta, las cerramos
  if (typeof cerrarMision === "function") {
    cerrarMision();
  }
  if (typeof cancelarReunion === "function") {
    cancelarReunion();
  }

  movimientoBloqueado = false;
  for (const tecla in teclas) {
    teclas[tecla] = false;
  }
  direccionTactil.x = 0;
  direccionTactil.y = 0;
}

// ----- Bucle del juego -----
function bucle(tiempo) {
  if (!mapaActivo) {
    return;
  }

  let dt = (tiempo - ultimoTiempo) / 1000;
  ultimoTiempo = tiempo;
  if (dt > 0.1) {
    dt = 0.1;   // evita saltos grandes si la pestaña estuvo en segundo plano
  }

  actualizar(dt);
  dibujar(tiempo);
  idBucle = requestAnimationFrame(bucle);
}

function actualizar(dt) {
  // Durante una reunión todos quedan quietos
  if (!reunionEnCurso()) {
    jugadoresMapa.forEach(function (jugador) {
      if (jugadorExpulsado(jugador.id)) {
        return;
      }
      if (jugador.id === miIdMapa) {
        moverJugadorLocal(jugador, dt);
      } else {
        moverBot(jugador, dt);
      }
    });
  }

  actualizarInformacion();
}

function moverJugadorLocal(jugador, dt) {
  if (movimientoBloqueado) {
    return;
  }

  let dx = 0;
  let dy = 0;

  if (teclas["ArrowLeft"] || teclas["a"]) { dx -= 1; }
  if (teclas["ArrowRight"] || teclas["d"]) { dx += 1; }
  if (teclas["ArrowUp"] || teclas["w"]) { dy -= 1; }
  if (teclas["ArrowDown"] || teclas["s"]) { dy += 1; }

  dx += direccionTactil.x;
  dy += direccionTactil.y;

  if (dx === 0 && dy === 0) {
    return;
  }

  // Normalizar para que en diagonal no vaya más rápido
  const largo = Math.sqrt(dx * dx + dy * dy);
  const paso = VELOCIDAD_JUGADOR * dt;
  intentarMover(jugador, (dx / largo) * paso, (dy / largo) * paso);
}

function moverBot(bot, dt) {
  bot.tiempoCambio -= dt;
  const paso = VELOCIDAD_BOT * dt;
  const choco = intentarMover(bot, bot.dir.x * paso, bot.dir.y * paso);

  if (choco || bot.tiempoCambio <= 0) {
    nuevaDireccionBot(bot);
  }
}

// ----- Información en pantalla -----
function actualizarInformacion() {
  const yo = jugadoresMapa.find(function (j) { return j.id === miIdMapa; });
  if (!yo) {
    return;
  }

  const yoExpulsado = jugadorExpulsado(miIdMapa);

  estacionCercana = null;
  if (!yoExpulsado) {
    for (let i = 0; i < ESTACIONES.length; i++) {
      const e = ESTACIONES[i];
      const distancia = Math.hypot(yo.x - e.x, yo.y - e.y);
      if (distancia <= DISTANCIA_INTERACCION) {
        estacionCercana = e;
        break;
      }
    }
  }

  const completada = estacionCercana !== null && misionEstaCompletada(estacionCercana.id);

  const nuevaUbicacion = "Ubicación: " + habitacionEn(yo.x, yo.y);
  let nuevaMision = "Acércate a una estación dorada para ver su misión.";
  if (yoExpulsado) {
    nuevaMision = "Has sido expulsado. Solo puedes observar la partida.";
  } else if (estacionCercana) {
    nuevaMision = "Misión cercana: " + estacionCercana.id + ". " + estacionCercana.nombre +
                  (completada ? " (ya completada)" : "");
  }

  if (nuevaUbicacion !== textoUbicacion) {
    textoUbicacion = nuevaUbicacion;
    infoUbicacion.textContent = nuevaUbicacion;
  }
  if (nuevaMision !== textoMision) {
    textoMision = nuevaMision;
    infoMision.textContent = nuevaMision;
  }

  botonInteractuar.disabled = yoExpulsado || (estacionCercana === null) || completada;
}

// ----- Dibujo -----
function dibujar(tiempo) {
  const c = contexto;
  c.clearRect(0, 0, MAPA_ANCHO, MAPA_ALTO);

  // Puertas
  c.fillStyle = "rgba(143, 163, 199, 0.18)";
  PUERTAS.forEach(function (p) {
    c.fillRect(p.x, p.y, p.w, p.h);
  });

  // Habitaciones
  HABITACIONES.forEach(function (h) {
    c.fillStyle = "rgba(143, 163, 199, 0.07)";
    c.fillRect(h.x, h.y, h.w, h.h);

    c.save();
    c.shadowColor = h.color;
    c.shadowBlur = 10;
    c.strokeStyle = h.color;
    c.lineWidth = 2;
    c.strokeRect(h.x, h.y, h.w, h.h);
    c.restore();

    c.fillStyle = h.color;
    c.font = "bold 13px Orbitron, Arial, sans-serif";
    c.textAlign = "left";
    c.textBaseline = "top";
    c.fillText(h.nombre.toUpperCase(), h.x + 10, h.y + 8);
  });

  // Estaciones de misión: doradas y pulsantes; verdes con una marca si ya están completadas
  const pulso = 1 + Math.sin(tiempo / 300) * 0.12;
  ESTACIONES.forEach(function (e) {
    const completada = misionEstaCompletada(e.id);
    const colorEstacion = completada ? "#4dff9a" : "#ffc83d";
    const radio = completada ? 14 : 14 * pulso;

    c.save();
    c.shadowColor = colorEstacion;
    c.shadowBlur = 16;
    c.fillStyle = colorEstacion;
    c.beginPath();
    c.arc(e.x, e.y, radio, 0, Math.PI * 2);
    c.fill();
    c.restore();

    if (completada) {
      // Marca de verificación dibujada con líneas
      c.strokeStyle = "#05060f";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(e.x - 6, e.y);
      c.lineTo(e.x - 1, e.y + 5);
      c.lineTo(e.x + 7, e.y - 5);
      c.stroke();
    } else {
      c.fillStyle = "#05060f";
      c.font = "bold 14px Orbitron, Arial, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(String(e.id), e.x, e.y + 1);
    }
  });

  // Jugadores (los expulsados ya no se dibujan)
  jugadoresMapa.forEach(function (j) {
    if (jugadorExpulsado(j.id)) {
      return;
    }

    const esYo = (j.id === miIdMapa);

    c.save();
    c.shadowColor = j.color;
    c.shadowBlur = 14;
    c.fillStyle = j.color;
    c.beginPath();
    c.arc(j.x, j.y, RADIO_JUGADOR, 0, Math.PI * 2);
    c.fill();
    c.restore();

    if (esYo) {
      c.strokeStyle = "#ffffff";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(j.x, j.y, RADIO_JUGADOR + 3, 0, Math.PI * 2);
      c.stroke();
    }

    c.fillStyle = "#05060f";
    c.font = "bold 13px Orbitron, Arial, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(j.nombre.charAt(0).toUpperCase(), j.x, j.y + 1);

    c.fillStyle = "#e6f1ff";
    c.font = "13px Rajdhani, Arial, sans-serif";
    c.fillText(esYo ? j.nombre + " (tú)" : j.nombre, j.x, j.y - 22);
  });
}

// ----- Teclado -----
function normalizarTecla(evento) {
  const tecla = evento.key;
  return tecla.length === 1 ? tecla.toLowerCase() : tecla;
}

document.addEventListener("keydown", function (evento) {
  // Con una misión o reunión abierta, el teclado no mueve al personaje
  if (!mapaActivo || movimientoBloqueado) {
    return;
  }
  const tecla = normalizarTecla(evento);
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(tecla)) {
    evento.preventDefault();   // evita que la página se desplace
  }
  teclas[tecla] = true;
});

document.addEventListener("keyup", function (evento) {
  teclas[normalizarTecla(evento)] = false;
});

// Si la ventana pierde el foco, soltamos todas las teclas
window.addEventListener("blur", function () {
  for (const tecla in teclas) {
    teclas[tecla] = false;
  }
});

// ----- Botones táctiles -----
document.querySelectorAll(".tecla-tactil").forEach(function (boton) {
  const dx = Number(boton.dataset.dx);
  const dy = Number(boton.dataset.dy);

  boton.addEventListener("pointerdown", function (evento) {
    evento.preventDefault();
    direccionTactil.x = dx;
    direccionTactil.y = dy;
  });

  ["pointerup", "pointerleave", "pointercancel"].forEach(function (nombreEvento) {
    boton.addEventListener(nombreEvento, function () {
      direccionTactil.x = 0;
      direccionTactil.y = 0;
    });
  });
});

// ----- Botón INTERACTUAR: abre la misión de la estación cercana -----
botonInteractuar.addEventListener("click", function () {
  if (estacionCercana && !misionEstaCompletada(estacionCercana.id)) {
    abrirMision(estacionCercana.id);
  }
});