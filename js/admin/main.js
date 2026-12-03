// Controlador completo del panel administrativo (pages/admin.html).
// Integra autenticación real contra MySQL (api/auth.php), control de interfaz según rol
// (admin, gestor_catalogo, gestor_contenido), protección CSRF en operaciones de escritura,
// manejo seguro de respuestas 204 y CRUD completo para Contactos, Paquetes, Fotografías,
// Fotógrafos, Modelos y Usuarios.

import Swal, { colorCSS } from "../swal-seguro.js";

// =========================================================
// ESTADO GLOBAL DE SESIÓN (en memoria)
// =========================================================
let csrfToken = "";
let rolActual = "";
let usuarioActual = "";

// Referencias DOM principales
const contenedorAuth = document.querySelector("#admin-auth");
const contenedorDashboard = document.querySelector("#admin-dashboard");
const nombreUsuarioDisplay = document.querySelector("#admin-nombre-usuario");
const rolBadgeDisplay = document.querySelector("#admin-rol-badge");
const btnCerrarSesion = document.querySelector("#btn-cerrar-sesion");
const formLogin = document.querySelector("#form-login");
const inputLoginUser = document.querySelector("#login-admin-user");
const inputLoginPass = document.querySelector("#login-admin-pass");
const navTabs = document.querySelector("#admin-nav-tabs");

// Contenedores de secciones
const tablaMensajesBody = document.querySelector("#tabla-solicitudes-body");
const btnActualizarMensajes = document.querySelector("#btn-actualizar-mensajes");
const listaPaquetesAdmin = document.querySelector("#lista-paquetes-admin");
const tablaFotografiasBody = document.querySelector("#tabla-fotografias-body");
const listaFotografosAdmin = document.querySelector("#lista-fotografos-admin");
const listaModelosAdmin = document.querySelector("#lista-modelos-admin");
const tablaUsuariosBody = document.querySelector("#tabla-usuarios-body");
const resumenTarjetas = document.querySelector("#resumen-tarjetas");
const resumenBienvenida = document.querySelector("#resumen-bienvenida");

const ETIQUETAS_ROL = {
  admin: "ADMINISTRADOR (CONTROL TOTAL)",
  gestor_catalogo: "GESTOR DE CATÁLOGO (PAQUETES Y FOTÓGRAFOS)",
  gestor_contenido: "GESTOR DE CONTENIDO (FOTOGRAFÍAS Y MODELOS)",
};

// Límite de peso para imágenes subidas desde el dispositivo (el servidor aplica el mismo límite).
const MAX_IMAGEN_MB = 5;
const MAX_IMAGEN_BYTES = MAX_IMAGEN_MB * 1024 * 1024;
const AVISO_IMAGEN = `<small class="aviso-imagen">Formatos permitidos: JPG, PNG o WebP. La imagen debe pesar menos de ${MAX_IMAGEN_MB} MB.</small>`;

function mensajePesoImagen(archivo) {
  const pesoMB = (archivo.size / (1024 * 1024)).toFixed(1);
  return `La imagen "${archivo.name}" pesa ${pesoMB} MB. Debe pesar menos de ${MAX_IMAGEN_MB} MB.`;
}

// Aviso inmediato en cualquier ventana emergente: si el archivo elegido es muy pesado se descarta.
document.addEventListener("change", (evento) => {
  const input = evento.target;
  if (!(input instanceof HTMLInputElement) || input.type !== "file" || !input.closest(".swal2-popup")) return;
  const archivo = input.files?.[0];
  if (!archivo) return;

  if (archivo.size >= MAX_IMAGEN_BYTES) {
    input.value = "";
    if (typeof Swal.showValidationMessage === "function") Swal.showValidationMessage(mensajePesoImagen(archivo));
    else window.alert(mensajePesoImagen(archivo));
  } else if (typeof Swal.resetValidationMessage === "function") {
    Swal.resetValidationMessage();
  }
});

function sanitizarTexto(texto) {
  if (typeof texto !== "string") return "";
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Helper centralizado para peticiones fetch con sesión y CSRF.
 * Maneja HTTP 204 sin cuerpo y sesión expirada (401).
 */
async function apiFetch(url, opciones = {}) {
  const metodo = (opciones.method || "GET").toUpperCase();
  const headers = { ...(opciones.headers || {}) };

  if (metodo !== "GET" && csrfToken) {
    headers["X-CSRF-Token"] = csrfToken;
  }

  const esFormData = opciones.body instanceof FormData;
  const imagenAdjunta = esFormData ? opciones.body.get("imagen") : null;
  if (imagenAdjunta instanceof File && imagenAdjunta.size >= MAX_IMAGEN_BYTES) {
    throw new Error(mensajePesoImagen(imagenAdjunta));
  }
  if (!esFormData && opciones.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const respuesta = await fetch(url, {
    ...opciones,
    method: metodo,
    headers,
    credentials: "same-origin",
  });

  if (respuesta.status === 401) {
    actualizarVistaSesion(false);
    throw new Error("Tu sesión expiró o no tienes autorización. Inicia sesión nuevamente.");
  }

  if (respuesta.status === 204) {
    return null;
  }

  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    throw new Error(datos.error || `Error HTTP ${respuesta.status}`);
  }

  return datos;
}

// Valida los campos de un modal antes de enviarlo. Si falta alguno, deja el modal abierto,
// muestra qué falta y pone el cursor en ese campo. Devuelve true solo si todo está completo.
// Cada campo: { valor, mensaje, selector }
function camposCompletos(campos) {
  document.querySelectorAll(".swal2-popup [aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
  const faltante = campos.find((c) => !c.valor);
  if (!faltante) return true;

  const elemento = faltante.selector ? document.querySelector(faltante.selector) : null;
  if (elemento) {
    elemento.setAttribute("aria-invalid", "true");
    elemento.focus();
  }
  if (typeof Swal.showValidationMessage === "function") Swal.showValidationMessage(faltante.mensaje);
  else window.alert(faltante.mensaje);
  return false;
}

// Avisa al menú desplegable "Paquetes" (js/menu-paquetes.js) que debe volver a pedir el catálogo.
function avisarCambioPaquetes() {
  window.dispatchEvent(new CustomEvent("paquetes:actualizados"));
}

// La imagen se envía como multipart; la API devuelve una ruta que se guarda en MySQL.
async function prepararImagen(datos, modulo) {
  const { archivo, ...campos } = datos;
  if (archivo) {
    const fd = new FormData();
    fd.append("imagen", archivo);
    fd.append("modulo", modulo);
    const subida = await apiFetch("../api/subir_imagen.php", { method: "POST", body: fd });
    campos.imagen = subida.ruta;
  }
  return campos;
}

// =========================================================
// SESIÓN Y NAVEGACIÓN POR ROLES
// =========================================================
function aplicarPermisosInterfaz() {
  if (!navTabs) return;

  const botones = navTabs.querySelectorAll("[data-seccion]");
  botones.forEach((btn) => {
    const rolesPermitidos = btn.dataset.roles ? btn.dataset.roles.split(",") : null;
    const permitido = !rolesPermitidos || rolesPermitidos.includes(rolActual);
    btn.classList.toggle("admin-oculto", !permitido);
  });

  if (rolBadgeDisplay) {
    rolBadgeDisplay.textContent = ETIQUETAS_ROL[rolActual] || `SESIÓN ACTIVA (${rolActual})`;
  }
  if (resumenBienvenida) {
    resumenBienvenida.textContent = `Sesión iniciada como ${usuarioActual} (${ETIQUETAS_ROL[rolActual] || rolActual}).`;
  }
}

function mostrarSeccion(nombreSeccion) {
  if (!navTabs) return;

  navTabs.querySelectorAll("[data-seccion]").forEach((btn) => {
    btn.classList.toggle("admin-tab--activo", btn.dataset.seccion === nombreSeccion);
  });

  document.querySelectorAll("#admin-dashboard > .admin-bloque-seccion").forEach((sec) => {
    sec.classList.toggle("admin-oculto", sec.id !== `sec-${nombreSeccion}`);
  });
}

function actualizarVistaSesion(autenticado, usuario = "", rol = "", token = "") {
  if (autenticado) {
    usuarioActual = usuario;
    rolActual = rol;
    if (token) csrfToken = token;

    if (contenedorAuth) contenedorAuth.classList.add("admin-oculto");
    if (contenedorDashboard) contenedorDashboard.classList.remove("admin-oculto");
    if (nombreUsuarioDisplay) nombreUsuarioDisplay.textContent = usuario;

    aplicarPermisosInterfaz();
    mostrarSeccion("resumen");
    cargarModulosPermitidos();
  } else {
    usuarioActual = "";
    rolActual = "";
    csrfToken = "";

    if (contenedorDashboard) contenedorDashboard.classList.add("admin-oculto");
    if (contenedorAuth) contenedorAuth.classList.remove("admin-oculto");
    if (nombreUsuarioDisplay) nombreUsuarioDisplay.textContent = "";
    if (tablaMensajesBody) tablaMensajesBody.replaceChildren();
  }
}

async function cargarModulosPermitidos() {
  const tareas = [cargarMensajes()];

  if (rolActual === "admin" || rolActual === "gestor_catalogo") {
    tareas.push(cargarPaquetesAdmin(), cargarFotografosAdmin());
  }
  if (rolActual === "admin" || rolActual === "gestor_contenido") {
    tareas.push(cargarFotografiasAdmin(), cargarModelosAdmin());
  }
  if (rolActual === "admin") {
    tareas.push(cargarUsuariosAdmin());
  }

  await Promise.allSettled(tareas);
  actualizarResumen();
}

// Cuenta los registros usando los mismos listados que ya usa el panel (no depende de api/resumen.php).
async function obtenerTotalesResumen() {
  const fuentes = {
    contactos: "../api/contactos.php",
    paquetes: "../api/paquetes.php",
    fotografias: "../api/fotografias.php",
    fotografos: "../api/fotografos.php",
    modelos: "../api/modelos.php",
    usuarios: "../api/usuarios.php",
  };
  const totales = {};
  await Promise.all(
    Object.entries(fuentes).map(async ([clave, url]) => {
      try {
        const lista = await apiFetch(url);
        totales[clave] = Array.isArray(lista) ? lista.length : 0;
      } catch (error) {
        totales[clave] = 0;
      }
    }),
  );
  return totales;
}

async function actualizarResumen() {
  if (!resumenTarjetas) return;
  let totales;
  try {
    totales = await obtenerTotalesResumen();
  } catch (error) {
    resumenTarjetas.textContent = error.message;
    return;
  }
  if (!rolActual) return;
  resumenTarjetas.replaceChildren();

  const items = [
    {
      titulo: "Mensajes de Contacto",
      seccion: "contactos",
      roles: ["admin", "gestor_catalogo", "gestor_contenido"],
    },
    {
      titulo: "Paquetes registrados",
      seccion: "paquetes",
      roles: ["admin", "gestor_catalogo"],
    },
    {
      titulo: "Fotografías en Galería",
      seccion: "fotografias",
      roles: ["admin", "gestor_contenido"],
    },
    {
      titulo: "Fotógrafos",
      seccion: "fotografos",
      roles: ["admin", "gestor_catalogo"],
    },
    {
      titulo: "Modelos",
      seccion: "modelos",
      roles: ["admin", "gestor_contenido"],
    },
    {
      titulo: "Usuarios Internos",
      seccion: "usuarios",
      roles: ["admin"],
    },
  ];

  items.forEach((item) => {
    if (!item.roles.includes(rolActual)) return;
    const card = document.createElement("article");
    card.className = "paquete-card card";
    card.style.maxWidth = "100%";
    card.style.cursor = "pointer";

    const h4 = document.createElement("h4");
    h4.className = "paquete-card__titulo";
    h4.textContent = item.titulo;

    const num = document.createElement("p");
    num.className = "paquete-card__precio";
    num.textContent = String(totales[item.seccion] ?? 0);

    const accion = document.createElement("button");
    accion.type = "button";
    accion.className = "btn-submit btn-submit--compacto";
    accion.textContent = "Administrar";
    accion.addEventListener("click", () => mostrarSeccion(item.seccion));

    card.append(h4, num, accion);
    resumenTarjetas.appendChild(card);
  });
}

async function verificarSesionActiva() {
  try {
    const respuesta = await fetch("../api/auth.php", {
      method: "GET",
      credentials: "same-origin",
    });

    if (respuesta.ok) {
      const datos = await respuesta.json();
      actualizarVistaSesion(true, datos.usuario, datos.rol, datos.csrf_token);
    } else {
      const datos = await respuesta.json().catch(() => ({}));
      if (datos.csrf_token) csrfToken = datos.csrf_token;
      actualizarVistaSesion(false);
    }
  } catch (error) {
    console.warn("No se pudo verificar el estado de la sesión:", error.message);
    actualizarVistaSesion(false);
  }
}

async function iniciarSesion(evento) {
  evento.preventDefault();

  const usuario = (inputLoginUser?.value || "").trim();
  const password = inputLoginPass?.value || "";

  if (!usuario || !password) {
    Swal.fire({
      icon: "warning",
      title: "Campos incompletos",
      text: "Ingresa tu usuario o correo y tu contraseña.",
      confirmButtonColor: colorCSS("--color-casual"),
    });
    return;
  }

  try {
    const respuesta = await fetch("../api/auth.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "login", usuario, password }),
      credentials: "same-origin",
    });

    const resultado = await respuesta.json();
    if (!respuesta.ok) {
      throw new Error(resultado.error || `Error de autenticación (${respuesta.status})`);
    }

    if (inputLoginPass) inputLoginPass.value = "";
    actualizarVistaSesion(true, resultado.usuario, resultado.rol, resultado.csrf_token);

    Swal.fire({
      icon: "success",
      title: "¡Bienvenido al Panel de Control!",
      text: `Sesión iniciada como ${resultado.usuario} (${resultado.rol}).`,
      timer: 1800,
      showConfirmButton: false,
    });
  } catch (error) {
    Swal.fire({
      icon: "error",
      title: "Acceso denegado",
      text: error.message,
      confirmButtonColor: colorCSS("--color-casual"),
    });
  }
}

async function cerrarSesion() {
  const confirmacion = await Swal.fire({
    icon: "question",
    title: "¿Cerrar Sesión?",
    text: "¿Deseas salir del panel de administración?",
    showCancelButton: true,
    confirmButtonColor: colorCSS("--color-casual"),
    cancelButtonColor: colorCSS("--color-texto-suave"),
    confirmButtonText: "Sí, salir",
    cancelButtonText: "Cancelar",
  });

  if (!confirmacion.isConfirmed) return;

  try {
    await fetch("../api/auth.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
      credentials: "same-origin",
    });
  } catch (e) {
    console.error("Error al cerrar sesión:", e);
  } finally {
    actualizarVistaSesion(false);
    Swal.fire({
      icon: "info",
      title: "Sesión finalizada",
      text: "Has cerrado sesión correctamente.",
      timer: 1500,
      showConfirmButton: false,
    });
  }
}

// =========================================================
// MÓDULO 1: CONTACTOS (CRUD)
// =========================================================
async function cargarMensajes() {
  if (!tablaMensajesBody) return false;
  tablaMensajesBody.replaceChildren();

  const filaCargando = document.createElement("tr");
  const celdaCargando = document.createElement("td");
  celdaCargando.colSpan = 7;
  celdaCargando.textContent = "Consultando mensajes...";
  celdaCargando.style.textAlign = "center";
  celdaCargando.style.padding = "20px";
  filaCargando.appendChild(celdaCargando);
  tablaMensajesBody.appendChild(filaCargando);

  try {
    const mensajes = await apiFetch("../api/contactos.php");
    renderizarTablaMensajes(mensajes);
    return true;
  } catch (error) {
    tablaMensajesBody.replaceChildren();
    const filaError = document.createElement("tr");
    const celdaError = document.createElement("td");
    celdaError.colSpan = 7;
    celdaError.textContent = `Error: ${error.message}`;
    celdaError.style.textAlign = "center";
    celdaError.style.padding = "20px";
    filaError.appendChild(celdaError);
    tablaMensajesBody.appendChild(filaError);
    return false;
  }
}

function renderizarTablaMensajes(mensajes) {
  if (!tablaMensajesBody) return;
  tablaMensajesBody.replaceChildren();

  if (!Array.isArray(mensajes) || mensajes.length === 0) {
    const filaVacia = document.createElement("tr");
    const celdaVacia = document.createElement("td");
    celdaVacia.colSpan = 8;
    celdaVacia.textContent = "No hay mensajes de contacto registrados.";
    celdaVacia.style.textAlign = "center";
    celdaVacia.style.padding = "20px";
    filaVacia.appendChild(celdaVacia);
    tablaMensajesBody.appendChild(filaVacia);
    return;
  }

  mensajes.forEach((contacto) => {
    const fila = document.createElement("tr");
    fila.dataset.id = String(contacto.id);

    const cId = document.createElement("td");
    cId.textContent = `#${contacto.id}`;

    const cFecha = document.createElement("td");
    cFecha.textContent = contacto.fecha_registro || "Sin fecha";

    const cNombre = document.createElement("td");
    cNombre.textContent = contacto.nombre || "";

    const cEmail = document.createElement("td");
    cEmail.textContent = contacto.email || "";

    const cAsunto = document.createElement("td");
    cAsunto.textContent = contacto.asunto || "otro";

    const cMensaje = document.createElement("td");
    const msg = String(contacto.mensaje || "");
    cMensaje.textContent = msg.length > 55 ? msg.substring(0, 52) + "..." : msg;
    cMensaje.title = msg;

    const cEstado = document.createElement("td");
    cEstado.textContent = contacto.estado || "NUEVO";
    const cAccion = document.createElement("td");

    const btnVer = document.createElement("button");
    btnVer.type = "button";
    btnVer.className = "btn-submit btn-submit--compacto";
    btnVer.textContent = "Ver Detalle";
    btnVer.addEventListener("click", () => consultarMensajePorId(contacto.id));

    const btnEditar = document.createElement("button");
    btnEditar.type = "button";
    btnEditar.className = "btn-submit btn-submit--compacto";
    btnEditar.textContent = "Editar";
    btnEditar.style.margin = "4px";
    btnEditar.addEventListener("click", () => editarContacto(contacto));

    const btnEliminar = document.createElement("button");
    btnEliminar.type = "button";
    btnEliminar.className = "btn-reset btn-reset--peligro";
    btnEliminar.textContent = "Eliminar";
    btnEliminar.style.margin = "4px";
    btnEliminar.addEventListener("click", () => eliminarContacto(contacto.id));

    cAccion.append(btnVer, btnEditar, btnEliminar);
    fila.append(cId, cFecha, cNombre, cEmail, cAsunto, cMensaje, cEstado, cAccion);
    tablaMensajesBody.appendChild(fila);
  });
}

async function consultarMensajePorId(id) {
  try {
    const registro = await apiFetch(`../api/contactos.php?id=${encodeURIComponent(id)}`);
    const div = document.createElement("div");
    div.style.textAlign = "left";
    div.style.lineHeight = "1.6";

    const p1 = document.createElement("p");
    p1.innerHTML = `<strong>ID:</strong> #${sanitizarTexto(String(registro.id))} &nbsp;|&nbsp; <strong>Fecha:</strong> ${sanitizarTexto(registro.fecha_registro || "")}`;
    const p2 = document.createElement("p");
    p2.innerHTML = `<strong>Cliente:</strong> ${sanitizarTexto(registro.nombre)}`;
    const p3 = document.createElement("p");
    p3.innerHTML = `<strong>Correo:</strong> ${sanitizarTexto(registro.email)}`;
    const p4 = document.createElement("p");
    p4.innerHTML = `<strong>Asunto:</strong> ${sanitizarTexto(registro.asunto)}`;

    const bloque = document.createElement("div");
    bloque.textContent = registro.mensaje;
    bloque.style.background = "var(--color-fondo-neutro)";
    bloque.style.padding = "12px";
    bloque.style.borderRadius = "6px";
    bloque.style.whiteSpace = "pre-wrap";
    bloque.style.marginTop = "8px";

    const estado = document.createElement("p");
    estado.textContent = `Estado: ${registro.estado}`;
    div.append(p1, p2, p3, p4, estado, bloque);
    Swal.fire({
      title: `Detalle del Mensaje #${registro.id}`,
      html: div,
      confirmButtonText: "Cerrar",
      confirmButtonColor: colorCSS("--color-casual"),
    });
  } catch (error) {
    Swal.fire("Error", error.message, "error");
  }
}

async function editarContacto(contacto) {
  let paquetes;
  try {
    paquetes = await apiFetch("../api/paquetes.php");
  } catch (error) {
    Swal.fire("Error", error.message, "error");
    return;
  }
  const res = await Swal.fire({
    title: "Editar contacto",
    html: `
      <label for="editar-nombre">Nombre</label>
      <input id="editar-nombre" class="swal2-input" placeholder="Nombre">
      <label for="editar-email">Correo</label>
      <input id="editar-email" class="swal2-input" placeholder="Correo">
      <select id="editar-asunto" class="swal2-select">
        <option value="otro">Otro</option>
      </select>
      <label for="editar-estado">Estado del mensaje</label>
      <select id="editar-estado" class="swal2-select"><option>NUEVO</option><option>LEIDO</option><option>RESPONDIDO</option></select>
      <label for="editar-mensaje">Mensaje</label>
      <textarea id="editar-mensaje" class="swal2-textarea" placeholder="Mensaje"></textarea>
    `,
    showCancelButton: true,
    confirmButtonText: "Guardar cambios",
    cancelButtonText: "Cancelar",
    didOpen: () => {
      document.querySelector("#editar-nombre").value = contacto.nombre;
      document.querySelector("#editar-email").value = contacto.email;
      const select = document.querySelector("#editar-asunto");
      paquetes.forEach((p) => select.add(new Option(p.nombre, p.slug)));
      if (![...select.options].some((o) => o.value === contacto.asunto))
        select.add(new Option(`${contacto.asunto} (histórico)`, contacto.asunto));
      select.value = contacto.asunto;
      document.querySelector("#editar-estado").value = contacto.estado;
      document.querySelector("#editar-mensaje").value = contacto.mensaje;
    },
    preConfirm: () => ({
      nombre: document.querySelector("#editar-nombre").value.trim(),
      email: document.querySelector("#editar-email").value.trim(),
      asunto: document.querySelector("#editar-asunto").value,
      estado: document.querySelector("#editar-estado").value,
      mensaje: document.querySelector("#editar-mensaje").value.trim(),
    }),
  });

  if (!res.isConfirmed) return;

  try {
    await apiFetch(`../api/contactos.php?id=${contacto.id}`, {
      method: "PUT",
      body: JSON.stringify(res.value),
    });
    await Swal.fire("Contacto actualizado", "Los cambios se guardaron en MySQL.", "success");
    await cargarMensajes();
    actualizarResumen();
  } catch (error) {
    Swal.fire("Error", error.message, "error");
  }
}

async function eliminarContacto(id) {
  const conf = await Swal.fire({
    title: "¿Eliminar contacto?",
    text: "Esta acción eliminará el registro de MySQL.",
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Sí, eliminar",
    cancelButtonText: "Cancelar",
    confirmButtonColor: colorCSS("--color-casual"),
  });
  if (!conf.isConfirmed) return;

  try {
    await apiFetch(`../api/contactos.php?id=${id}`, { method: "DELETE" });
    await Swal.fire("Contacto eliminado", "El registro se eliminó correctamente.", "success");
    await cargarMensajes();
    actualizarResumen();
  } catch (error) {
    Swal.fire("Error", error.message, "error");
  }
}

// =========================================================
// MÓDULO 2: PAQUETES (CRUD)
// =========================================================
async function cargarPaquetesAdmin() {
  if (!listaPaquetesAdmin) return;
  try {
    const paquetes = await apiFetch("../api/paquetes.php");
    listaPaquetesAdmin.replaceChildren();

    paquetes.forEach((p) => {
      const tarjeta = document.createElement("article");
      tarjeta.className = "paquete-card card";
      tarjeta.style.maxWidth = "100%";

      const titulo = document.createElement("h3");
      titulo.className = "paquete-card__titulo";
      titulo.textContent = `${p.nombre} (${p.badge})`;

      const precio = document.createElement("p");
      precio.className = "paquete-card__precio";
      precio.textContent = `$${Number(p.precio).toLocaleString("en-US")} `;
      const smallMoneda = document.createElement("small");
      smallMoneda.textContent = p.moneda;
      precio.appendChild(smallMoneda);

      const resumen = document.createElement("p");
      resumen.className = "paquete-card__resumen";
      resumen.textContent = p.resumen;

      const acciones = document.createElement("div");
      acciones.style.display = "flex";
      acciones.style.gap = "8px";
      acciones.style.marginTop = "12px";

      const btnEdit = document.createElement("button");
      btnEdit.type = "button";
      btnEdit.className = "btn-submit btn-submit--compacto";
      btnEdit.textContent = "Editar";
      btnEdit.addEventListener("click", () => abrirModalPaquete(p));

      const btnDel = document.createElement("button");
      btnDel.type = "button";
      btnDel.className = "btn-reset btn-reset--peligro";
      btnDel.textContent = "Eliminar";
      btnDel.addEventListener("click", () => eliminarPaquete(p));

      acciones.append(btnEdit, btnDel);
      const img = document.createElement("img");
      img.src = `../${p.imagen}`;
      img.alt = p.alt;
      img.className = "paquete-card__imagen";
      tarjeta.append(img, titulo, precio, resumen, acciones);
      listaPaquetesAdmin.appendChild(tarjeta);
    });
  } catch (error) {
    console.warn("Error al cargar paquetes:", error.message);
  }
}

async function abrirModalPaquete(paquete = null) {
  const esEdicion = Boolean(paquete);
  const detallesTexto = paquete?.detalles
    ? paquete.detalles.map((d) => `${d.destacado} | ${d.texto}`).join("\n")
    : "10 fotografías | editadas\n1 hora | de sesión";

  const res = await Swal.fire({
    titleText: esEdicion ? `Editar Paquete: ${paquete.nombre}` : "Nuevo Paquete",
    html: `
      <label for="paq-slug">Slug (ej. sesion-pareja; opcional, se genera con el nombre)</label>
      <input id="paq-slug" class="swal2-input" placeholder="Slug (ej. sesion-pareja)">
      <label for="paq-nombre">Nombre (ej. PAREJA)</label>
      <input id="paq-nombre" class="swal2-input" placeholder="Nombre (ej. PAREJA)">
      <label for="paq-badge">Badge (ej. POPULAR)</label>
      <input id="paq-badge" class="swal2-input" placeholder="Badge (ej. POPULAR)">
      <label for="paq-precio">Precio MXN</label>
      <input id="paq-precio" type="number" step="0.01" class="swal2-input" placeholder="Precio MXN">
      <label for="paq-imagen">Ruta imagen (ej. assets/imgIndex/DSC_0586.jpg)</label>
      <input id="paq-imagen" class="swal2-input" placeholder="Ruta de la imagen">
      <label for="paq-archivo">Seleccionar imagen desde tu equipo (o escribe la ruta arriba)</label>
      <input id="paq-archivo" type="file" accept="image/jpeg,image/png,image/webp" class="swal2-file">${AVISO_IMAGEN}
      <label for="paq-alt">Texto alternativo de la imagen</label>
      <input id="paq-alt" class="swal2-input" placeholder="Texto alternativo de la imagen">
      <label for="paq-moneda">Moneda (MXN)</label>
      <input id="paq-moneda" class="swal2-input" placeholder="Moneda (MXN)">
      <label for="paq-resumen">Resumen del paquete</label>
      <textarea id="paq-resumen" class="swal2-textarea" placeholder="Resumen del paquete"></textarea>
      <label for="paq-detalles">Detalles (uno por línea: Destacado | texto)</label>
      <textarea id="paq-detalles" class="swal2-textarea" placeholder="Detalles (uno por línea: Destacado | texto)"></textarea>
    `,
    showCancelButton: true,
    confirmButtonText: esEdicion ? "Guardar" : "Crear Paquete",
    cancelButtonText: "Cancelar",
    didOpen: () => {
      document.querySelector("#paq-slug").value = paquete?.slug || "";
      document.querySelector("#paq-nombre").value = paquete?.nombre || "";
      document.querySelector("#paq-badge").value = paquete?.badge || "";
      document.querySelector("#paq-precio").value = paquete?.precio ?? "";
      document.querySelector("#paq-imagen").value = paquete?.imagen || "";
      document.querySelector("#paq-alt").value = paquete?.alt || "";
      document.querySelector("#paq-moneda").value = paquete?.moneda || "MXN";
      document.querySelector("#paq-resumen").value = paquete?.resumen || "";
      document.querySelector("#paq-detalles").value = detallesTexto;
    },
    preConfirm: () => {
      const lineas = document
        .querySelector("#paq-detalles")
        .value.split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      const detalles = lineas.map((l, idx) => {
        const [destacado, ...resto] = l.split("|");
        return {
          destacado: (destacado || "").trim(),
          texto: resto.join("|").trim(),
          orden: idx + 1,
        };
      });

      const precioNum = Number(document.querySelector("#paq-precio").value);
      const completo = camposCompletos([
        {
          valor: document.querySelector("#paq-nombre").value.trim(),
          mensaje: "El nombre del paquete es obligatorio.",
          selector: "#paq-nombre",
        },
        {
          valor: document.querySelector("#paq-badge").value.trim(),
          mensaje: "El badge es obligatorio (ej. POPULAR).",
          selector: "#paq-badge",
        },
        { valor: precioNum > 0, mensaje: "Escribe un precio mayor a 0.", selector: "#paq-precio" },
        {
          valor: document.querySelector("#paq-moneda").value.trim(),
          mensaje: "La moneda es obligatoria (ej. MXN).",
          selector: "#paq-moneda",
        },
        {
          valor: document.querySelector("#paq-imagen").value.trim() || document.querySelector("#paq-archivo").files[0],
          mensaje: "Selecciona una imagen de tu equipo o escribe su ruta.",
          selector: "#paq-archivo",
        },
        {
          valor: document.querySelector("#paq-resumen").value.trim().length >= 5,
          mensaje: "El resumen es obligatorio (mínimo 5 caracteres).",
          selector: "#paq-resumen",
        },
        {
          valor: detalles.length > 0,
          mensaje: "Agrega al menos un detalle (formato: Destacado | texto).",
          selector: "#paq-detalles",
        },
      ]);
      if (!completo) return false;

      return {
        slug: document.querySelector("#paq-slug").value.trim(),
        nombre: document.querySelector("#paq-nombre").value.trim(),
        badge: document.querySelector("#paq-badge").value.trim(),
        precio: Number(document.querySelector("#paq-precio").value),
        moneda: document.querySelector("#paq-moneda").value.trim(),
        imagen: document.querySelector("#paq-imagen").value.trim(),
        archivo: document.querySelector("#paq-archivo").files[0] || null,
        alt:
          document.querySelector("#paq-alt").value.trim() ||
          `Paquete ${document.querySelector("#paq-nombre").value.trim()} Hormiga Visual`,
        resumen: document.querySelector("#paq-resumen").value.trim(),
        detalles,
      };
    },
  });

  if (!res.isConfirmed) return;

  try {
    const datos = await prepararImagen(res.value, "paquetes");
    if (esEdicion) {
      await apiFetch(`../api/paquetes.php?id=${paquete.id_paquete}`, {
        method: "PUT",
        body: JSON.stringify(datos),
      });
    } else {
      await apiFetch("../api/paquetes.php", {
        method: "POST",
        body: JSON.stringify(datos),
      });
    }
    avisarCambioPaquetes();
    await Swal.fire("Guardado", "El paquete se actualizó en MySQL.", "success");
    await cargarPaquetesAdmin();
    actualizarResumen();
  } catch (error) {
    Swal.fire("Error", error.message, "error");
  }
}

async function eliminarPaquete(paquete) {
  const conf = await Swal.fire({
    titleText: `¿Eliminar paquete "${paquete.nombre}"?`,
    text: "También se eliminarán sus detalles asociados.",
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Sí, eliminar",
    cancelButtonText: "Cancelar",
    confirmButtonColor: colorCSS("--color-casual"),
  });
  if (!conf.isConfirmed) return;

  try {
    await apiFetch(`../api/paquetes.php?id=${paquete.id_paquete}`, { method: "DELETE" });
    avisarCambioPaquetes();
    await Swal.fire("Eliminado", "El paquete fue eliminado.", "success");
    await cargarPaquetesAdmin();
    actualizarResumen();
  } catch (error) {
    Swal.fire("Error", error.message, "error");
  }
}

// =========================================================
// MÓDULO 3: FOTOGRAFÍAS (CRUD + SUBIDA SEGURA)
// =========================================================
async function cargarFotografiasAdmin() {
  if (!tablaFotografiasBody) return;
  try {
    const fotos = await apiFetch("../api/fotografias.php");
    tablaFotografiasBody.replaceChildren();

    if (!fotos.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 7;
      td.textContent = "No hay fotografías registradas.";
      td.style.textAlign = "center";
      tr.appendChild(td);
      tablaFotografiasBody.appendChild(tr);
      return;
    }

    fotos.forEach((f) => {
      const tr = document.createElement("tr");
      tr.dataset.id = String(f.id_fotografia);

      const tdId = document.createElement("td");
      tdId.textContent = `#${f.id_fotografia}`;

      const tdImg = document.createElement("td");
      const img = document.createElement("img");
      img.src = `../${f.ruta}`;
      img.alt = f.titulo || "Fotografía";
      img.style.width = "64px";
      img.style.height = "48px";
      img.style.objectFit = "cover";
      img.style.borderRadius = "4px";
      tdImg.appendChild(img);

      const tdTit = document.createElement("td");
      tdTit.textContent = f.titulo || "(Sin título)";

      const tdOri = document.createElement("td");
      tdOri.textContent = f.orientacion;

      const tdOrd = document.createElement("td");
      tdOrd.textContent = String(f.orden);

      const tdCred = document.createElement("td");
      tdCred.textContent = [f.nombre_fotografo, f.nombre_modelo].filter(Boolean).join(" / ") || "—";

      const tdAcc = document.createElement("td");
      const btnEd = document.createElement("button");
      btnEd.type = "button";
      btnEd.className = "btn-submit btn-submit--compacto";
      btnEd.textContent = "Editar";
      btnEd.style.margin = "4px";
      btnEd.addEventListener("click", () => abrirModalFotografia(f));

      const btnDel = document.createElement("button");
      btnDel.type = "button";
      btnDel.className = "btn-reset btn-reset--peligro";
      btnDel.textContent = "Eliminar";
      btnDel.style.margin = "4px";
      btnDel.addEventListener("click", () => eliminarFotografia(f));

      tdAcc.append(btnEd, btnDel);
      tr.append(tdId, tdImg, tdTit, tdOri, tdOrd, tdCred, tdAcc);
      tablaFotografiasBody.appendChild(tr);
    });
  } catch (error) {
    console.warn("Error al cargar fotografías:", error.message);
  }
}

async function abrirModalFotografia(foto = null) {
  const esEdicion = Boolean(foto);
  let fotografos, modelos;
  try {
    [fotografos, modelos] = await Promise.all([apiFetch("../api/fotografos.php"), apiFetch("../api/modelos.php")]);
  } catch (error) {
    Swal.fire("Error", error.message, "error");
    return;
  }
  const res = await Swal.fire({
    titleText: esEdicion ? `Editar Fotografía #${foto.id_fotografia}` : "Subir / Agregar Fotografía",
    html: `
      <label for="foto-titulo">Título (ej. Retrato en Malecón)</label>
      <input id="foto-titulo" class="swal2-input" placeholder="Título (ej. Retrato en Malecón)">
      <label for="foto-desc">Descripción breve</label>
      <input id="foto-desc" class="swal2-input" placeholder="Descripción breve">
      <select id="foto-orientacion" class="swal2-select">
        <option value="vertical">Vertical</option>
        <option value="horizontal">Horizontal</option>
      </select>
      <label for="foto-orden">Orden (ej. 1)</label>
      <input id="foto-orden" type="number" class="swal2-input" placeholder="Orden (ej. 1)">
      <label for="foto-fotografo">Fotógrafo</label><select id="foto-fotografo" class="swal2-select"><option value="">Sin asignar</option></select>
      <label for="foto-modelo">Modelo</label><select id="foto-modelo" class="swal2-select"><option value="">Sin asignar</option></select>
      <label for="foto-archivo">${esEdicion ? "Cambiar imagen (opcional): selecciona un archivo de tu dispositivo" : "Imagen: selecciona un archivo de tu dispositivo"}</label>
      <input id="foto-archivo" type="file" accept="image/jpeg,image/png,image/webp" class="swal2-file">${AVISO_IMAGEN}
      <label for="foto-ruta">${esEdicion ? "Ruta actual (se reemplaza si eliges un archivo)" : "O escribe una ruta existente (opcional si subes archivo)"}</label>
      <input id="foto-ruta" class="swal2-input" placeholder="Ruta imagen">
    `,
    showCancelButton: true,
    confirmButtonText: esEdicion ? "Guardar cambios" : "Guardar Fotografía",
    cancelButtonText: "Cancelar",
    didOpen: () => {
      document.querySelector("#foto-titulo").value = foto?.titulo || "";
      document.querySelector("#foto-desc").value = foto?.descripcion || "";
      document.querySelector("#foto-orientacion").value = foto?.orientacion || "vertical";
      document.querySelector("#foto-orden").value = foto?.orden ?? 0;
      const selectF = document.querySelector("#foto-fotografo");
      const selectM = document.querySelector("#foto-modelo");
      fotografos.forEach((f) => selectF.add(new Option(f.nombre, f.id_fotografo)));
      modelos.forEach((m) => selectM.add(new Option(m.nombre, m.id_modelo)));
      if (foto?.id_fotografo && ![...selectF.options].some((o) => o.value === String(foto.id_fotografo)))
        selectF.add(new Option(foto.nombre_fotografo || "Fotógrafo existente", foto.id_fotografo));
      if (foto?.id_modelo && ![...selectM.options].some((o) => o.value === String(foto.id_modelo)))
        selectM.add(new Option(foto.nombre_modelo || "Modelo existente", foto.id_modelo));
      selectF.value = foto?.id_fotografo || "";
      selectM.value = foto?.id_modelo || "";
      const rutaInput = document.querySelector("#foto-ruta");
      if (rutaInput) rutaInput.value = foto?.ruta || "";
    },
    preConfirm: () => {
      const titulo = document.querySelector("#foto-titulo").value.trim();
      const descripcion = document.querySelector("#foto-desc").value.trim();
      const orientacion = document.querySelector("#foto-orientacion").value;
      const ordenTexto = document.querySelector("#foto-orden").value.trim();
      const orden = Number(ordenTexto || 0);
      const archivoInput = document.querySelector("#foto-archivo");
      const archivo = archivoInput?.files?.[0] || null;
      const ruta = document.querySelector("#foto-ruta")?.value.trim() || "";

      const completo = camposCompletos([
        { valor: titulo, mensaje: "El título es obligatorio.", selector: "#foto-titulo" },
        { valor: descripcion, mensaje: "La descripción es obligatoria.", selector: "#foto-desc" },
        { valor: orientacion, mensaje: "Elige la orientación de la fotografía.", selector: "#foto-orientacion" },
        {
          valor: ordenTexto !== "" && Number.isFinite(orden),
          mensaje: "El orden es obligatorio (ej. 1).",
          selector: "#foto-orden",
        },
        {
          valor: archivo || ruta,
          mensaje: "Selecciona una imagen de tu dispositivo o escribe una ruta existente.",
          selector: "#foto-archivo",
        },
      ]);
      if (!completo) return false;

      return {
        titulo,
        descripcion,
        orientacion,
        orden,
        archivo,
        ruta,
        id_fotografo: document.querySelector("#foto-fotografo").value || null,
        id_modelo: document.querySelector("#foto-modelo").value || null,
      };
    },
  });

  if (!res.isConfirmed) return;

  try {
    const val = res.value;
    if (esEdicion) {
      // Si se eligió un archivo nuevo, primero se sube y su ruta reemplaza a la anterior.
      if (val.archivo) {
        const fdImg = new FormData();
        fdImg.append("imagen", val.archivo);
        fdImg.append("modulo", "fotografias");
        const subida = await apiFetch("../api/subir_imagen.php", { method: "POST", body: fdImg });
        val.ruta = subida.ruta;
      }
      await apiFetch(`../api/fotografias.php?id=${foto.id_fotografia}`, {
        method: "PUT",
        body: JSON.stringify({
          titulo: val.titulo,
          descripcion: val.descripcion,
          orientacion: val.orientacion,
          orden: val.orden,
          ruta: val.ruta,
          id_fotografo: val.id_fotografo,
          id_modelo: val.id_modelo,
        }),
      });
    } else if (val.archivo) {
      const fd = new FormData();
      fd.append("imagen", val.archivo);
      fd.append("titulo", val.titulo);
      fd.append("descripcion", val.descripcion);
      fd.append("orientacion", val.orientacion);
      fd.append("orden", String(val.orden));
      fd.append("id_fotografo", val.id_fotografo || "");
      fd.append("id_modelo", val.id_modelo || "");
      await apiFetch("../api/fotografias.php", { method: "POST", body: fd });
    } else {
      await apiFetch("../api/fotografias.php", {
        method: "POST",
        body: JSON.stringify({
          titulo: val.titulo,
          descripcion: val.descripcion,
          orientacion: val.orientacion,
          orden: val.orden,
          ruta: val.ruta,
          id_fotografo: val.id_fotografo,
          id_modelo: val.id_modelo,
        }),
      });
    }

    await Swal.fire("Guardado", "La fotografía se guardó en MySQL.", "success");
    await cargarFotografiasAdmin();
    actualizarResumen();
  } catch (error) {
    Swal.fire("Error", error.message, "error");
  }
}

async function eliminarFotografia(foto) {
  const conf = await Swal.fire({
    titleText: `¿Eliminar fotografía #${foto.id_fotografia}?`,
    text: foto.titulo || foto.ruta,
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Sí, eliminar",
    cancelButtonText: "Cancelar",
    confirmButtonColor: colorCSS("--color-casual"),
  });
  if (!conf.isConfirmed) return;

  try {
    await apiFetch(`../api/fotografias.php?id=${foto.id_fotografia}`, { method: "DELETE" });
    await Swal.fire("Eliminada", "La fotografía fue eliminada.", "success");
    await cargarFotografiasAdmin();
    actualizarResumen();
  } catch (error) {
    Swal.fire("Error", error.message, "error");
  }
}

// =========================================================
// MÓDULO 4: FOTÓGRAFOS (CRUD)
// =========================================================
async function cargarFotografosAdmin() {
  if (!listaFotografosAdmin) return;
  try {
    const lista = await apiFetch("../api/fotografos.php");
    listaFotografosAdmin.replaceChildren();

    lista.forEach((f) => {
      const card = document.createElement("article");
      card.className = "paquete-card card";
      card.style.maxWidth = "100%";

      const h3 = document.createElement("h3");
      h3.className = "paquete-card__titulo";
      h3.textContent = `${f.nombre} [${f.estado}]`;

      const esp = document.createElement("p");
      esp.className = "paquete-card__resumen";
      esp.style.fontWeight = "600";
      esp.textContent = f.especialidad;

      const desc = document.createElement("p");
      desc.className = "paquete-card__resumen";
      desc.textContent = f.descripcion;

      const acc = document.createElement("div");
      acc.style.display = "flex";
      acc.style.gap = "8px";
      acc.style.marginTop = "12px";

      const btnEd = document.createElement("button");
      btnEd.type = "button";
      btnEd.className = "btn-submit btn-submit--compacto";
      btnEd.textContent = "Editar";
      btnEd.addEventListener("click", () => abrirModalFotografo(f));

      const btnDel = document.createElement("button");
      btnDel.type = "button";
      btnDel.className = "btn-reset btn-reset--peligro";
      btnDel.textContent = "Eliminar";
      btnDel.addEventListener("click", () => eliminarFotografo(f));

      acc.append(btnEd, btnDel);
      card.append(h3, esp, desc, acc);
      listaFotografosAdmin.appendChild(card);
    });
  } catch (error) {
    console.warn("Error al cargar fotógrafos:", error.message);
  }
}

async function abrirModalFotografo(fotografo = null) {
  const esEdicion = Boolean(fotografo);
  const res = await Swal.fire({
    titleText: esEdicion ? `Editar Fotógrafo: ${fotografo.nombre}` : "Nuevo Fotógrafo",
    html: `
      <label for="fg-nombre">Nombre</label>
      <input id="fg-nombre" class="swal2-input" placeholder="Nombre">
      <label for="fg-especialidad">Especialidad</label>
      <input id="fg-especialidad" class="swal2-input" placeholder="Especialidad">
      <label for="fg-imagen">Ruta imagen (ej. assets/imgIndex/gabo.jpg)</label>
      <input id="fg-imagen" class="swal2-input" placeholder="Ruta de la imagen">
      <label for="fg-archivo">Seleccionar imagen desde tu equipo (o escribe la ruta arriba)</label>
      <input id="fg-archivo" type="file" accept="image/jpeg,image/png,image/webp" class="swal2-file">${AVISO_IMAGEN}
      <label for="fg-telefono">Teléfono privado (opcional)</label>
      <input id="fg-telefono" type="tel" class="swal2-input" placeholder="Teléfono privado">
      <label><input id="fg-borrar-telefono" type="checkbox"> Borrar teléfono guardado</label>
      <select id="fg-estado" class="swal2-select">
        <option value="ACTIVO">ACTIVO</option>
        <option value="INACTIVO">INACTIVO</option>
      </select>
      <label for="fg-descripcion">Biografía / descripción</label>
      <textarea id="fg-descripcion" class="swal2-textarea" placeholder="Biografía / descripción"></textarea>
    `,
    showCancelButton: true,
    confirmButtonText: esEdicion ? "Guardar" : "Crear",
    cancelButtonText: "Cancelar",
    didOpen: () => {
      document.querySelector("#fg-nombre").value = fotografo?.nombre || "";
      document.querySelector("#fg-especialidad").value = fotografo?.especialidad || "";
      document.querySelector("#fg-imagen").value = fotografo?.imagen || "";
      document.querySelector("#fg-telefono").value = fotografo?.telefono || "";
      if (fotografo?.telefono_no_legible)
        document.querySelector("#fg-telefono").placeholder =
          "Dato anterior no legible; escribe uno nuevo si lo conoces";
      document.querySelector("#fg-estado").value = fotografo?.estado || "ACTIVO";
      document.querySelector("#fg-descripcion").value = fotografo?.descripcion || "";
    },
    preConfirm: () => {
      const completo = camposCompletos([
        {
          valor: document.querySelector("#fg-nombre").value.trim(),
          mensaje: "El nombre es obligatorio.",
          selector: "#fg-nombre",
        },
        {
          valor: document.querySelector("#fg-especialidad").value.trim(),
          mensaje: "La especialidad es obligatoria.",
          selector: "#fg-especialidad",
        },
        {
          valor: document.querySelector("#fg-imagen").value.trim() || document.querySelector("#fg-archivo").files[0],
          mensaje: "Selecciona una imagen de tu equipo o escribe su ruta.",
          selector: "#fg-archivo",
        },
        {
          valor: document.querySelector("#fg-descripcion").value.trim().length >= 10,
          mensaje: "La biografía es obligatoria (mínimo 10 caracteres).",
          selector: "#fg-descripcion",
        },
      ]);
      if (!completo) return false;
      return {
        nombre: document.querySelector("#fg-nombre").value.trim(),
        especialidad: document.querySelector("#fg-especialidad").value.trim(),
        imagen: document.querySelector("#fg-imagen").value.trim(),
        archivo: document.querySelector("#fg-archivo").files[0] || null,
        telefono: document.querySelector("#fg-borrar-telefono").checked
          ? ""
          : document.querySelector("#fg-telefono").value.trim() || undefined,
        estado: document.querySelector("#fg-estado").value,
        descripcion: document.querySelector("#fg-descripcion").value.trim(),
      };
    },
  });

  if (!res.isConfirmed) return;

  try {
    const datos = await prepararImagen(res.value, "fotografos");
    if (esEdicion) {
      await apiFetch(`../api/fotografos.php?id=${fotografo.id_fotografo}`, {
        method: "PUT",
        body: JSON.stringify(datos),
      });
    } else {
      await apiFetch("../api/fotografos.php", {
        method: "POST",
        body: JSON.stringify(datos),
      });
    }
    await Swal.fire("Guardado", "Perfil de fotógrafo actualizado.", "success");
    await cargarFotografosAdmin();
    actualizarResumen();
  } catch (error) {
    Swal.fire("Error", error.message, "error");
  }
}

async function eliminarFotografo(fotografo) {
  const conf = await Swal.fire({
    titleText: `¿Eliminar a "${fotografo.nombre}"?`,
    text: "Si tiene fotografías asociadas, se bloqueará para proteger la integridad (puedes ponerlo INACTIVO).",
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Sí, eliminar",
    cancelButtonText: "Cancelar",
    confirmButtonColor: colorCSS("--color-casual"),
  });
  if (!conf.isConfirmed) return;

  try {
    await apiFetch(`../api/fotografos.php?id=${fotografo.id_fotografo}`, { method: "DELETE" });
    await Swal.fire("Eliminado", "El fotógrafo fue eliminado.", "success");
    await cargarFotografosAdmin();
    actualizarResumen();
  } catch (error) {
    Swal.fire("No se pudo eliminar", error.message, "error");
  }
}

// =========================================================
// MÓDULO 5: MODELOS (CRUD)
// =========================================================
async function cargarModelosAdmin() {
  if (!listaModelosAdmin) return;
  try {
    const lista = await apiFetch("../api/modelos.php");
    listaModelosAdmin.replaceChildren();

    lista.forEach((m) => {
      const card = document.createElement("article");
      card.className = "paquete-card card";
      card.style.maxWidth = "100%";

      const h3 = document.createElement("h3");
      h3.className = "paquete-card__titulo";
      h3.textContent = `${m.nombre} [${m.estado}]`;

      const desc = document.createElement("p");
      desc.className = "paquete-card__resumen";
      desc.textContent = m.descripcion;

      const acc = document.createElement("div");
      acc.style.display = "flex";
      acc.style.gap = "8px";
      acc.style.marginTop = "12px";

      const btnEd = document.createElement("button");
      btnEd.type = "button";
      btnEd.className = "btn-submit btn-submit--compacto";
      btnEd.textContent = "Editar";
      btnEd.addEventListener("click", () => abrirModalModelo(m));

      const btnDel = document.createElement("button");
      btnDel.type = "button";
      btnDel.className = "btn-reset btn-reset--peligro";
      btnDel.textContent = "Eliminar";
      btnDel.addEventListener("click", () => eliminarModelo(m));

      acc.append(btnEd, btnDel);
      card.append(h3, desc, acc);
      listaModelosAdmin.appendChild(card);
    });
  } catch (error) {
    console.warn("Error al cargar modelos:", error.message);
  }
}

async function abrirModalModelo(modelo = null) {
  const esEdicion = Boolean(modelo);
  const res = await Swal.fire({
    titleText: esEdicion ? `Editar Modelo: ${modelo.nombre}` : "Nuevo Modelo",
    html: `
      <label for="mod-nombre">Nombre</label>
      <input id="mod-nombre" class="swal2-input" placeholder="Nombre">
      <label for="mod-imagen">Ruta imagen (ej. assets/imgIndex/DSC_0586.jpg)</label>
      <input id="mod-imagen" class="swal2-input" placeholder="Ruta de la imagen">
      <label for="mod-archivo">Seleccionar imagen desde tu equipo (o escribe la ruta arriba)</label>
      <input id="mod-archivo" type="file" accept="image/jpeg,image/png,image/webp" class="swal2-file">${AVISO_IMAGEN}
      <label for="mod-telefono">Teléfono privado (opcional)</label>
      <input id="mod-telefono" type="tel" class="swal2-input" placeholder="Teléfono privado">
      <label><input id="mod-borrar-telefono" type="checkbox"> Borrar teléfono guardado</label>
      <select id="mod-estado" class="swal2-select">
        <option value="ACTIVO">ACTIVO</option>
        <option value="INACTIVO">INACTIVO</option>
      </select>
      <label for="mod-descripcion">Descripción y estilo del modelo</label>
      <textarea id="mod-descripcion" class="swal2-textarea" placeholder="Descripción y estilo del modelo"></textarea>
    `,
    showCancelButton: true,
    confirmButtonText: esEdicion ? "Guardar" : "Crear",
    cancelButtonText: "Cancelar",
    didOpen: () => {
      document.querySelector("#mod-nombre").value = modelo?.nombre || "";
      document.querySelector("#mod-imagen").value = modelo?.imagen || "";
      document.querySelector("#mod-telefono").value = modelo?.telefono || "";
      if (modelo?.telefono_no_legible)
        document.querySelector("#mod-telefono").placeholder =
          "Dato anterior no legible; escribe uno nuevo si lo conoces";
      document.querySelector("#mod-estado").value = modelo?.estado || "ACTIVO";
      document.querySelector("#mod-descripcion").value = modelo?.descripcion || "";
    },
    preConfirm: () => {
      const completo = camposCompletos([
        {
          valor: document.querySelector("#mod-nombre").value.trim(),
          mensaje: "El nombre es obligatorio.",
          selector: "#mod-nombre",
        },
        {
          valor: document.querySelector("#mod-imagen").value.trim() || document.querySelector("#mod-archivo").files[0],
          mensaje: "Selecciona una imagen de tu equipo o escribe su ruta.",
          selector: "#mod-archivo",
        },
        {
          valor: document.querySelector("#mod-descripcion").value.trim().length >= 10,
          mensaje: "La descripción es obligatoria (mínimo 10 caracteres).",
          selector: "#mod-descripcion",
        },
      ]);
      if (!completo) return false;
      return {
        nombre: document.querySelector("#mod-nombre").value.trim(),
        imagen: document.querySelector("#mod-imagen").value.trim(),
        archivo: document.querySelector("#mod-archivo").files[0] || null,
        telefono: document.querySelector("#mod-borrar-telefono").checked
          ? ""
          : document.querySelector("#mod-telefono").value.trim() || undefined,
        estado: document.querySelector("#mod-estado").value,
        descripcion: document.querySelector("#mod-descripcion").value.trim(),
      };
    },
  });

  if (!res.isConfirmed) return;

  try {
    const datos = await prepararImagen(res.value, "modelos");
    if (esEdicion) {
      await apiFetch(`../api/modelos.php?id=${modelo.id_modelo}`, {
        method: "PUT",
        body: JSON.stringify(datos),
      });
    } else {
      await apiFetch("../api/modelos.php", {
        method: "POST",
        body: JSON.stringify(datos),
      });
    }
    await Swal.fire("Guardado", "Perfil de modelo actualizado.", "success");
    await cargarModelosAdmin();
    actualizarResumen();
  } catch (error) {
    Swal.fire("Error", error.message, "error");
  }
}

async function eliminarModelo(modelo) {
  const conf = await Swal.fire({
    titleText: `¿Eliminar a "${modelo.nombre}"?`,
    text: "Si tiene fotografías asociadas, se bloqueará para proteger la integridad (puedes ponerlo INACTIVO).",
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Sí, eliminar",
    cancelButtonText: "Cancelar",
    confirmButtonColor: colorCSS("--color-casual"),
  });
  if (!conf.isConfirmed) return;

  try {
    await apiFetch(`../api/modelos.php?id=${modelo.id_modelo}`, { method: "DELETE" });
    await Swal.fire("Eliminado", "El modelo fue eliminado.", "success");
    await cargarModelosAdmin();
    actualizarResumen();
  } catch (error) {
    Swal.fire("No se pudo eliminar", error.message, "error");
  }
}

// =========================================================
// MÓDULO 6: USUARIOS (EXCLUSIVO ADMIN)
// =========================================================
async function cargarUsuariosAdmin() {
  if (!tablaUsuariosBody || rolActual !== "admin") return;
  try {
    const usuarios = await apiFetch("../api/usuarios.php");
    tablaUsuariosBody.replaceChildren();

    usuarios.forEach((u) => {
      const tr = document.createElement("tr");
      tr.dataset.id = String(u.id_usuario);

      const tdId = document.createElement("td");
      tdId.textContent = `#${u.id_usuario}`;
      const tdUser = document.createElement("td");
      tdUser.textContent = u.nombre_usuario;
      const tdMail = document.createElement("td");
      tdMail.textContent = u.correo;
      const tdRol = document.createElement("td");
      tdRol.textContent = u.nombre_rol;
      const tdEst = document.createElement("td");
      tdEst.textContent = u.estado;
      const tdFec = document.createElement("td");
      tdFec.textContent = u.fecha_registro || "";

      const tdAcc = document.createElement("td");
      const btnEd = document.createElement("button");
      btnEd.type = "button";
      btnEd.className = "btn-submit btn-submit--compacto";
      btnEd.textContent = "Editar";
      btnEd.style.margin = "4px";
      btnEd.addEventListener("click", () => abrirModalUsuario(u));

      const btnDel = document.createElement("button");
      btnDel.type = "button";
      btnDel.className = "btn-reset btn-reset--peligro";
      btnDel.textContent = "Eliminar";
      btnDel.style.margin = "4px";
      btnDel.addEventListener("click", () => eliminarUsuario(u));

      tdAcc.append(btnEd, btnDel);
      tr.append(tdId, tdUser, tdMail, tdRol, tdEst, tdFec, tdAcc);
      tablaUsuariosBody.appendChild(tr);
    });
  } catch (error) {
    console.warn("Error al cargar usuarios:", error.message);
  }
}

async function abrirModalUsuario(usuario) {
  const roles = await apiFetch("../api/usuarios.php?roles=1").catch(() => [
    { id_rol: 1, nombre: "admin" },
    { id_rol: 2, nombre: "gestor_catalogo" },
    { id_rol: 3, nombre: "gestor_contenido" },
  ]);

  const opcionesRol = roles.map((r) => `<option value="${r.id_rol}">${sanitizarTexto(r.nombre)}</option>`).join("");

  const res = await Swal.fire({
    titleText: `Editar Usuario: ${usuario.nombre_usuario}`,
    html: `
      <label for="usr-nombre">Nombre de usuario</label><input id="usr-nombre" class="swal2-input" placeholder="Nombre de usuario (mín. 4)">
      <label for="usr-correo">Correo electrónico</label>
      <input id="usr-correo" type="email" class="swal2-input" placeholder="Correo electrónico">
      <input id="usr-pass" type="password" class="swal2-input" placeholder="Nueva contraseña (opcional)">
      <select id="usr-rol" class="swal2-select">${opcionesRol}</select>
      <select id="usr-estado" class="swal2-select">
        <option value="ACTIVO">ACTIVO</option>
        <option value="INACTIVO">INACTIVO</option>
      </select>
    `,
    showCancelButton: true,
    confirmButtonText: "Guardar cambios",
    cancelButtonText: "Cancelar",
    didOpen: () => {
      document.querySelector("#usr-nombre").value = usuario?.nombre_usuario || "";
      document.querySelector("#usr-correo").value = usuario?.correo || "";
      document.querySelector("#usr-rol").value = String(usuario?.id_rol || 2);
      document.querySelector("#usr-estado").value = usuario?.estado || "ACTIVO";
    },
    preConfirm: () => ({
      nombre_usuario: document.querySelector("#usr-nombre")?.value.trim() || usuario?.nombre_usuario,
      correo: document.querySelector("#usr-correo").value.trim(),
      password: document.querySelector("#usr-pass").value,
      id_rol: Number(document.querySelector("#usr-rol").value),
      estado: document.querySelector("#usr-estado").value,
    }),
  });

  if (!res.isConfirmed) return;

  try {
    await apiFetch(`../api/usuarios.php?id=${usuario.id_usuario}`, {
      method: "PUT",
      body: JSON.stringify(res.value),
    });
    await Swal.fire("Guardado", "Usuario actualizado en MySQL.", "success");
    await cargarUsuariosAdmin();
    actualizarResumen();
  } catch (error) {
    Swal.fire("Error", error.message, "error");
  }
}

async function eliminarUsuario(usuario) {
  const conf = await Swal.fire({
    titleText: `¿Eliminar usuario "${usuario.nombre_usuario}"?`,
    text: "Esta acción no se puede deshacer.",
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Sí, eliminar",
    cancelButtonText: "Cancelar",
    confirmButtonColor: colorCSS("--color-casual"),
  });
  if (!conf.isConfirmed) return;

  try {
    await apiFetch(`../api/usuarios.php?id=${usuario.id_usuario}`, { method: "DELETE" });
    await Swal.fire("Eliminado", "El usuario fue eliminado.", "success");
    await cargarUsuariosAdmin();
    actualizarResumen();
  } catch (error) {
    Swal.fire("Error", error.message, "error");
  }
}

// =========================================================
// INICIALIZACIÓN DE EVENTOS DEL DOM
// =========================================================
// Copia el título de cada columna a data-label en cada celda; el CSS lo usa en pantallas pequeñas
// para mostrar cada fila como una tarjeta legible en lugar de una tabla desbordada.
function etiquetarTablasAdmin() {
  document.querySelectorAll(".panel-administracion .admin-tabla").forEach((tabla) => {
    const titulos = [...tabla.querySelectorAll("thead th")].map((th) => th.textContent.trim());
    const tbody = tabla.querySelector("tbody");
    if (!tbody || titulos.length === 0) return;

    const etiquetar = () => {
      tbody.querySelectorAll("tr").forEach((tr) => {
        [...tr.children].forEach((td, i) => {
          if (td.colSpan > 1 || !titulos[i]) return;
          if (td.dataset.label !== titulos[i]) td.dataset.label = titulos[i];
        });
      });
    };

    etiquetar();
    new MutationObserver(etiquetar).observe(tbody, { childList: true });
  });
}

function iniciarPanelAdmin() {
  etiquetarTablasAdmin();
  if (formLogin) formLogin.addEventListener("submit", iniciarSesion);
  if (btnCerrarSesion) btnCerrarSesion.addEventListener("click", cerrarSesion);

  if (navTabs) {
    navTabs.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-seccion]");
      if (!btn || btn.classList.contains("admin-oculto")) return;
      mostrarSeccion(btn.dataset.seccion);
    });
  }

  if (btnActualizarMensajes) {
    btnActualizarMensajes.addEventListener("click", async () => {
      btnActualizarMensajes.disabled = true;
      const textoOriginal = btnActualizarMensajes.textContent;
      btnActualizarMensajes.textContent = "Actualizando...";
      const ok = await cargarMensajes();
      btnActualizarMensajes.disabled = false;
      btnActualizarMensajes.textContent = textoOriginal;
      if (ok) {
        actualizarResumen();
        Swal.fire({
          icon: "success",
          title: "Bandeja actualizada",
          timer: 1000,
          showConfirmButton: false,
        });
      }
    });
  }

  document.querySelector("#btn-agregar-paquete")?.addEventListener("click", () => abrirModalPaquete(null));
  document.querySelector("#btn-agregar-fotografia")?.addEventListener("click", () => abrirModalFotografia(null));
  document.querySelector("#btn-agregar-fotografo")?.addEventListener("click", () => abrirModalFotografo(null));
  document.querySelector("#btn-agregar-modelo")?.addEventListener("click", () => abrirModalModelo(null));

  window.addEventListener("storage", (evento) => {
    if (
      evento.key === "hv_contacto_nuevo" &&
      contenedorDashboard &&
      !contenedorDashboard.classList.contains("admin-oculto")
    ) {
      cargarMensajes().then(actualizarResumen);
    }
  });

  window.setInterval(() => {
    if (
      document.visibilityState === "visible" &&
      contenedorDashboard &&
      !contenedorDashboard.classList.contains("admin-oculto")
    ) {
      cargarMensajes().then(actualizarResumen);
    }
  }, 30000);

  verificarSesionActiva();
}

// swal-seguro.js usa await al cargar SweetAlert, por lo que este módulo puede terminar de cargarse
// después de DOMContentLoaded; si ya ocurrió, se inicia de inmediato.
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", iniciarPanelAdmin);
} else {
  iniciarPanelAdmin();
}
