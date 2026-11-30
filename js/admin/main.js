// Controlador completo del panel administrativo (pages/admin.html).
// Integra autenticación real contra MySQL (api/auth.php), control de interfaz según rol
// (admin, gestor_catalogo, gestor_contenido), protección CSRF en operaciones de escritura,
// manejo seguro de respuestas 204 y CRUD completo para Contactos, Paquetes, Fotografías,
// Fotógrafos, Modelos y Usuarios.

import Swal from "../../node_modules/sweetalert2/dist/sweetalert2.esm.all.js";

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

function actualizarResumen() {
  if (!resumenTarjetas) return;
  resumenTarjetas.replaceChildren();

  const items = [
    {
      titulo: "Mensajes de Contacto",
      seccion: "contactos",
      valor: tablaMensajesBody?.querySelectorAll("tr[data-id]").length ?? 0,
      roles: ["admin", "gestor_catalogo", "gestor_contenido"],
    },
    {
      titulo: "Paquetes Activos",
      seccion: "paquetes",
      valor: listaPaquetesAdmin?.children.length ?? 0,
      roles: ["admin", "gestor_catalogo"],
    },
    {
      titulo: "Fotografías en Galería",
      seccion: "fotografias",
      valor: tablaFotografiasBody?.querySelectorAll("tr[data-id]").length ?? 0,
      roles: ["admin", "gestor_contenido"],
    },
    {
      titulo: "Fotógrafos",
      seccion: "fotografos",
      valor: listaFotografosAdmin?.children.length ?? 0,
      roles: ["admin", "gestor_catalogo"],
    },
    {
      titulo: "Modelos",
      seccion: "modelos",
      valor: listaModelosAdmin?.children.length ?? 0,
      roles: ["admin", "gestor_contenido"],
    },
    {
      titulo: "Usuarios Internos",
      seccion: "usuarios",
      valor: tablaUsuariosBody?.querySelectorAll("tr[data-id]").length ?? 0,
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
    num.textContent = String(item.valor);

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
  const password = (inputLoginPass?.value || "").trim();

  if (!usuario || !password) {
    Swal.fire({
      icon: "warning",
      title: "Campos incompletos",
      text: "Ingresa tu usuario o correo y tu contraseña.",
      confirmButtonColor: "#e9471b",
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
      confirmButtonColor: "#e9471b",
    });
  }
}

async function cerrarSesion() {
  const confirmacion = await Swal.fire({
    icon: "question",
    title: "¿Cerrar Sesión?",
    text: "¿Deseas salir del panel de administración?",
    showCancelButton: true,
    confirmButtonColor: "#e9471b",
    cancelButtonColor: "#666666",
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
    celdaVacia.colSpan = 7;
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
    cFecha.textContent = contacto.fecha || "Sin fecha";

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
    fila.append(cId, cFecha, cNombre, cEmail, cAsunto, cMensaje, cAccion);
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
    p1.innerHTML = `<strong>ID:</strong> #${sanitizarTexto(String(registro.id))} &nbsp;|&nbsp; <strong>Fecha:</strong> ${sanitizarTexto(registro.fecha || "")}`;
    const p2 = document.createElement("p");
    p2.innerHTML = `<strong>Cliente:</strong> ${sanitizarTexto(registro.nombre)}`;
    const p3 = document.createElement("p");
    p3.innerHTML = `<strong>Correo:</strong> ${sanitizarTexto(registro.email)}`;
    const p4 = document.createElement("p");
    p4.innerHTML = `<strong>Asunto:</strong> ${sanitizarTexto(registro.asunto)}`;

    const bloque = document.createElement("div");
    bloque.textContent = registro.mensaje;
    bloque.style.background = "rgba(128,128,128,0.12)";
    bloque.style.padding = "12px";
    bloque.style.borderRadius = "6px";
    bloque.style.whiteSpace = "pre-wrap";
    bloque.style.marginTop = "8px";

    div.append(p1, p2, p3, p4, bloque);
    Swal.fire({
      title: `Detalle del Mensaje #${registro.id}`,
      html: div,
      confirmButtonText: "Cerrar",
      confirmButtonColor: "#e9471b",
    });
  } catch (error) {
    Swal.fire("Error", error.message, "error");
  }
}

async function editarContacto(contacto) {
  const res = await Swal.fire({
    title: "Editar contacto",
    html: `
      <input id="editar-nombre" class="swal2-input" placeholder="Nombre">
      <input id="editar-email" class="swal2-input" placeholder="Correo">
      <select id="editar-asunto" class="swal2-select">
        <option value="express">Express</option>
        <option value="caminata">Caminata</option>
        <option value="premium">Premium</option>
        <option value="otro">Otro</option>
      </select>
      <textarea id="editar-mensaje" class="swal2-textarea" placeholder="Mensaje"></textarea>
    `,
    showCancelButton: true,
    confirmButtonText: "Guardar cambios",
    cancelButtonText: "Cancelar",
    didOpen: () => {
      document.querySelector("#editar-nombre").value = contacto.nombre;
      document.querySelector("#editar-email").value = contacto.email;
      document.querySelector("#editar-asunto").value = contacto.asunto;
      document.querySelector("#editar-mensaje").value = contacto.mensaje;
    },
    preConfirm: () => ({
      nombre: document.querySelector("#editar-nombre").value.trim(),
      email: document.querySelector("#editar-email").value.trim(),
      asunto: document.querySelector("#editar-asunto").value,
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
    confirmButtonColor: "#e9471b",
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
      tarjeta.append(titulo, precio, resumen, acciones);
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
    title: esEdicion ? `Editar Paquete: ${paquete.nombre}` : "Nuevo Paquete",
    html: `
      <input id="paq-slug" class="swal2-input" placeholder="Slug (ej. sesion-pareja)">
      <input id="paq-nombre" class="swal2-input" placeholder="Nombre (ej. PAREJA)">
      <input id="paq-badge" class="swal2-input" placeholder="Badge (ej. POPULAR)">
      <input id="paq-precio" type="number" step="0.01" class="swal2-input" placeholder="Precio MXN">
      <input id="paq-imagen" class="swal2-input" placeholder="Ruta imagen (assets/imgIndex/DSC_0586.jpg)">
      <textarea id="paq-resumen" class="swal2-textarea" placeholder="Resumen del paquete"></textarea>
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
      document.querySelector("#paq-imagen").value = paquete?.imagen || "assets/imgIndex/DSC_0586.jpg";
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

      return {
        slug: document.querySelector("#paq-slug").value.trim(),
        nombre: document.querySelector("#paq-nombre").value.trim(),
        badge: document.querySelector("#paq-badge").value.trim(),
        precio: Number(document.querySelector("#paq-precio").value),
        moneda: "MXN",
        imagen: document.querySelector("#paq-imagen").value.trim(),
        alt: `Paquete ${document.querySelector("#paq-nombre").value.trim()} Hormiga Visual`,
        resumen: document.querySelector("#paq-resumen").value.trim(),
        detalles,
      };
    },
  });

  if (!res.isConfirmed) return;

  try {
    if (esEdicion) {
      await apiFetch(`../api/paquetes.php?id=${paquete.id_paquete}`, {
        method: "PUT",
        body: JSON.stringify(res.value),
      });
    } else {
      await apiFetch("../api/paquetes.php", {
        method: "POST",
        body: JSON.stringify(res.value),
      });
    }
    await Swal.fire("Guardado", "El paquete se actualizó en MySQL.", "success");
    await cargarPaquetesAdmin();
    actualizarResumen();
  } catch (error) {
    Swal.fire("Error", error.message, "error");
  }
}

async function eliminarPaquete(paquete) {
  const conf = await Swal.fire({
    title: `¿Eliminar paquete "${paquete.nombre}"?`,
    text: "También se eliminarán sus detalles asociados.",
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Sí, eliminar",
    cancelButtonText: "Cancelar",
    confirmButtonColor: "#e9471b",
  });
  if (!conf.isConfirmed) return;

  try {
    await apiFetch(`../api/paquetes.php?id=${paquete.id_paquete}`, { method: "DELETE" });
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

  const res = await Swal.fire({
    title: esEdicion ? `Editar Fotografía #${foto.id_fotografia}` : "Subir / Agregar Fotografía",
    html: `
      <input id="foto-titulo" class="swal2-input" placeholder="Título (ej. Retrato en Malecón)">
      <input id="foto-desc" class="swal2-input" placeholder="Descripción breve">
      <select id="foto-orientacion" class="swal2-select">
        <option value="vertical">Vertical</option>
        <option value="horizontal">Horizontal</option>
      </select>
      <input id="foto-orden" type="number" class="swal2-input" placeholder="Orden (ej. 1)">
      ${esEdicion ? '<input id="foto-ruta" class="swal2-input" placeholder="Ruta imagen">' : '<input id="foto-archivo" type="file" accept="image/jpeg,image/png,image/webp" class="swal2-file"><input id="foto-ruta" class="swal2-input" placeholder="O escribe ruta existente (opcional si subes archivo)">'}
    `,
    showCancelButton: true,
    confirmButtonText: esEdicion ? "Guardar cambios" : "Guardar Fotografía",
    cancelButtonText: "Cancelar",
    didOpen: () => {
      document.querySelector("#foto-titulo").value = foto?.titulo || "";
      document.querySelector("#foto-desc").value = foto?.descripcion || "";
      document.querySelector("#foto-orientacion").value = foto?.orientacion || "vertical";
      document.querySelector("#foto-orden").value = foto?.orden ?? 0;
      const rutaInput = document.querySelector("#foto-ruta");
      if (rutaInput) rutaInput.value = foto?.ruta || "";
    },
    preConfirm: () => {
      const titulo = document.querySelector("#foto-titulo").value.trim();
      const descripcion = document.querySelector("#foto-desc").value.trim();
      const orientacion = document.querySelector("#foto-orientacion").value;
      const orden = Number(document.querySelector("#foto-orden").value || 0);
      const archivoInput = document.querySelector("#foto-archivo");
      const archivo = archivoInput?.files?.[0] || null;
      const ruta = document.querySelector("#foto-ruta")?.value.trim() || "";

      return { titulo, descripcion, orientacion, orden, archivo, ruta };
    },
  });

  if (!res.isConfirmed) return;

  try {
    const val = res.value;
    if (esEdicion) {
      await apiFetch(`../api/fotografias.php?id=${foto.id_fotografia}`, {
        method: "PUT",
        body: JSON.stringify({
          titulo: val.titulo,
          descripcion: val.descripcion,
          orientacion: val.orientacion,
          orden: val.orden,
          ruta: val.ruta,
        }),
      });
    } else if (val.archivo) {
      const fd = new FormData();
      fd.append("imagen", val.archivo);
      fd.append("titulo", val.titulo);
      fd.append("descripcion", val.descripcion);
      fd.append("orientacion", val.orientacion);
      fd.append("orden", String(val.orden));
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
    title: `¿Eliminar fotografía #${foto.id_fotografia}?`,
    text: foto.titulo || foto.ruta,
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Sí, eliminar",
    cancelButtonText: "Cancelar",
    confirmButtonColor: "#e9471b",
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
    title: esEdicion ? `Editar Fotógrafo: ${fotografo.nombre}` : "Nuevo Fotógrafo",
    html: `
      <input id="fg-nombre" class="swal2-input" placeholder="Nombre">
      <input id="fg-especialidad" class="swal2-input" placeholder="Especialidad">
      <input id="fg-imagen" class="swal2-input" placeholder="Ruta imagen (assets/imgIndex/gabo.jpg)">
      <select id="fg-estado" class="swal2-select">
        <option value="ACTIVO">ACTIVO</option>
        <option value="INACTIVO">INACTIVO</option>
      </select>
      <textarea id="fg-descripcion" class="swal2-textarea" placeholder="Biografía / descripción"></textarea>
    `,
    showCancelButton: true,
    confirmButtonText: esEdicion ? "Guardar" : "Crear",
    cancelButtonText: "Cancelar",
    didOpen: () => {
      document.querySelector("#fg-nombre").value = fotografo?.nombre || "";
      document.querySelector("#fg-especialidad").value = fotografo?.especialidad || "";
      document.querySelector("#fg-imagen").value = fotografo?.imagen || "assets/imgIndex/gabo.jpg";
      document.querySelector("#fg-estado").value = fotografo?.estado || "ACTIVO";
      document.querySelector("#fg-descripcion").value = fotografo?.descripcion || "";
    },
    preConfirm: () => ({
      nombre: document.querySelector("#fg-nombre").value.trim(),
      especialidad: document.querySelector("#fg-especialidad").value.trim(),
      imagen: document.querySelector("#fg-imagen").value.trim(),
      estado: document.querySelector("#fg-estado").value,
      descripcion: document.querySelector("#fg-descripcion").value.trim(),
    }),
  });

  if (!res.isConfirmed) return;

  try {
    if (esEdicion) {
      await apiFetch(`../api/fotografos.php?id=${fotografo.id_fotografo}`, {
        method: "PUT",
        body: JSON.stringify(res.value),
      });
    } else {
      await apiFetch("../api/fotografos.php", {
        method: "POST",
        body: JSON.stringify(res.value),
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
    title: `¿Eliminar a "${fotografo.nombre}"?`,
    text: "Si tiene fotografías asociadas, se bloqueará para proteger la integridad (puedes ponerlo INACTIVO).",
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Sí, eliminar",
    cancelButtonText: "Cancelar",
    confirmButtonColor: "#e9471b",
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
    title: esEdicion ? `Editar Modelo: ${modelo.nombre}` : "Nuevo Modelo",
    html: `
      <input id="mod-nombre" class="swal2-input" placeholder="Nombre">
      <input id="mod-imagen" class="swal2-input" placeholder="Ruta imagen (assets/imgIndex/DSC_0586.jpg)">
      <select id="mod-estado" class="swal2-select">
        <option value="ACTIVO">ACTIVO</option>
        <option value="INACTIVO">INACTIVO</option>
      </select>
      <textarea id="mod-descripcion" class="swal2-textarea" placeholder="Descripción y estilo del modelo"></textarea>
    `,
    showCancelButton: true,
    confirmButtonText: esEdicion ? "Guardar" : "Crear",
    cancelButtonText: "Cancelar",
    didOpen: () => {
      document.querySelector("#mod-nombre").value = modelo?.nombre || "";
      document.querySelector("#mod-imagen").value = modelo?.imagen || "assets/imgIndex/DSC_0586.jpg";
      document.querySelector("#mod-estado").value = modelo?.estado || "ACTIVO";
      document.querySelector("#mod-descripcion").value = modelo?.descripcion || "";
    },
    preConfirm: () => ({
      nombre: document.querySelector("#mod-nombre").value.trim(),
      imagen: document.querySelector("#mod-imagen").value.trim(),
      estado: document.querySelector("#mod-estado").value,
      descripcion: document.querySelector("#mod-descripcion").value.trim(),
    }),
  });

  if (!res.isConfirmed) return;

  try {
    if (esEdicion) {
      await apiFetch(`../api/modelos.php?id=${modelo.id_modelo}`, {
        method: "PUT",
        body: JSON.stringify(res.value),
      });
    } else {
      await apiFetch("../api/modelos.php", {
        method: "POST",
        body: JSON.stringify(res.value),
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
    title: `¿Eliminar a "${modelo.nombre}"?`,
    text: "Si tiene fotografías asociadas, se bloqueará para proteger la integridad (puedes ponerlo INACTIVO).",
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Sí, eliminar",
    cancelButtonText: "Cancelar",
    confirmButtonColor: "#e9471b",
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

async function abrirModalUsuario(usuario = null) {
  const esEdicion = Boolean(usuario);
  const roles = await apiFetch("../api/usuarios.php?roles=1").catch(() => [
    { id_rol: 1, nombre: "admin" },
    { id_rol: 2, nombre: "gestor_catalogo" },
    { id_rol: 3, nombre: "gestor_contenido" },
  ]);

  const opcionesRol = roles.map((r) => `<option value="${r.id_rol}">${sanitizarTexto(r.nombre)}</option>`).join("");

  const res = await Swal.fire({
    title: esEdicion ? `Editar Usuario: ${usuario.nombre_usuario}` : "Crear Usuario Interno",
    html: `
      ${esEdicion ? "" : '<input id="usr-nombre" class="swal2-input" placeholder="Nombre de usuario (mín. 4)">'}
      <input id="usr-correo" type="email" class="swal2-input" placeholder="Correo electrónico">
      <input id="usr-pass" type="password" class="swal2-input" placeholder="${esEdicion ? "Nueva contraseña (opcional)" : "Contraseña (mín. 8 caracteres)"}">
      <select id="usr-rol" class="swal2-select">${opcionesRol}</select>
      <select id="usr-estado" class="swal2-select">
        <option value="ACTIVO">ACTIVO</option>
        <option value="INACTIVO">INACTIVO</option>
      </select>
    `,
    showCancelButton: true,
    confirmButtonText: esEdicion ? "Guardar cambios" : "Crear Usuario",
    cancelButtonText: "Cancelar",
    didOpen: () => {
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
    if (esEdicion) {
      await apiFetch(`../api/usuarios.php?id=${usuario.id_usuario}`, {
        method: "PUT",
        body: JSON.stringify(res.value),
      });
    } else {
      await apiFetch("../api/usuarios.php", {
        method: "POST",
        body: JSON.stringify(res.value),
      });
    }
    await Swal.fire("Guardado", "Usuario actualizado en MySQL.", "success");
    await cargarUsuariosAdmin();
    actualizarResumen();
  } catch (error) {
    Swal.fire("Error", error.message, "error");
  }
}

async function eliminarUsuario(usuario) {
  const conf = await Swal.fire({
    title: `¿Eliminar usuario "${usuario.nombre_usuario}"?`,
    text: "Esta acción no se puede deshacer.",
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Sí, eliminar",
    cancelButtonText: "Cancelar",
    confirmButtonColor: "#e9471b",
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
document.addEventListener("DOMContentLoaded", () => {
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
  document.querySelector("#btn-agregar-usuario")?.addEventListener("click", () => abrirModalUsuario(null));

  window.addEventListener("storage", (evento) => {
    if (
      evento.key === "hv_contacto_nuevo" &&
      contenedorDashboard &&
      !contenedorDashboard.classList.contains("admin-oculto")
    ) {
      cargarMensajes();
    }
  });

  window.setInterval(() => {
    if (
      document.visibilityState === "visible" &&
      contenedorDashboard &&
      !contenedorDashboard.classList.contains("admin-oculto")
    ) {
      cargarMensajes();
    }
  }, 30000);

  verificarSesionActiva();
});
