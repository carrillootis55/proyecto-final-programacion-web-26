/*

Controlador JavaScript del admin (pages/admin.html).
Gestiona el inicio de sesión contra la API en PHP (POST /api/auth.php),
la verificación de sesión activa (GET /api/auth.php),
el cierre de sesión (POST /api/auth.php con action: logout),
la consulta de todos los mensajes (GET /api/contactos.php),
la consulta de un mensaje específico por su identificador

- Autenticación administrativa desde PHP.
- Mantenimiento y cierre de sesión.
- Consulta GET de todos los registros privados.
- Consulta GET de un registro específico por ID.
- Actualización manual de la bandeja de mensajes.
- Métodos seguros de renderizado en JavaScript (sin innerHTML con datos de usuario).

*/

import Swal from "../../node_modules/sweetalert2/dist/sweetalert2.esm.all.js";

// Referencias a elementos del DOM
const contenedorAuth = document.querySelector("#admin-auth");
const contenedorDashboard = document.querySelector("#admin-dashboard");
const nombreUsuarioDisplay = document.querySelector("#admin-nombre-usuario");
const btnCerrarSesion = document.querySelector("#btn-cerrar-sesion");
const btnActualizarMensajes = document.querySelector("#btn-actualizar-mensajes");
const tablaMensajesBody = document.querySelector("#tabla-solicitudes-body");
const listaPaquetesAdmin = document.querySelector("#lista-paquetes-admin");

// Formularios y pestañas de autenticación
const tabLogin = document.querySelector("#tab-login");
const tabRegister = document.querySelector("#tab-register");
const formLogin = document.querySelector("#form-login");
const formRegister = document.querySelector("#form-register");
const inputLoginUser = document.querySelector("#login-admin-user");
const inputLoginPass = document.querySelector("#login-admin-pass");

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
 * Alterna entre la pestaña de Inicio de Sesión y la de Registro.
 */
function alternarPestaña(tabPestaña) {
  if (!tabLogin || !tabRegister || !formLogin || !formRegister) return;

  if (tabPestaña === "login") {
    tabLogin.classList.add("admin-tab--activo");
    tabRegister.classList.remove("admin-tab--activo");
    formLogin.classList.remove("admin-oculto");
    formRegister.classList.add("admin-oculto");
  } else {
    tabRegister.classList.add("admin-tab--activo");
    tabLogin.classList.remove("admin-tab--activo");
    formRegister.classList.remove("admin-oculto");
    formLogin.classList.add("admin-oculto");
  }
}

/**
 * Muestra u oculta el panel de administración según el estado de la sesión.
 */
function actualizarVistaSesion(autenticado, usuario = "") {
  if (autenticado) {
    if (contenedorAuth) contenedorAuth.classList.add("admin-oculto");
    if (contenedorDashboard) contenedorDashboard.classList.remove("admin-oculto");
    if (nombreUsuarioDisplay) nombreUsuarioDisplay.textContent = usuario;
  } else {
    if (contenedorDashboard) contenedorDashboard.classList.add("admin-oculto");
    if (contenedorAuth) contenedorAuth.classList.remove("admin-oculto");
    if (nombreUsuarioDisplay) nombreUsuarioDisplay.textContent = "";
    if (tablaMensajesBody) tablaMensajesBody.replaceChildren();
  }
}

/**
 * Comprueba con el servidor si existe una sesión de administrador activa (GET /api/auth.php).
 */
async function verificarSesionActiva() {
  try {
    const respuesta = await fetch("../api/auth.php", {
      method: "GET",
      credentials: "same-origin",
    });

    if (respuesta.ok) {
      const datos = await respuesta.json();
      actualizarVistaSesion(true, datos.usuario || "admin");
      cargarMensajes();
      cargarPaquetesAdmin();
    } else {
      actualizarVistaSesion(false);
    }
  } catch (error) {
    console.warn("No se pudo verificar el estado de la sesión con la API:", error.message);
    actualizarVistaSesion(false);
  }
}

/**
 * Inicia la sesión administrativa enviando las credenciales a la API (POST /api/auth.php).
 */
async function iniciarSesion(evento) {
  evento.preventDefault();

  const usuario = (inputLoginUser?.value || "").trim();
  const password = (inputLoginPass?.value || "").trim();

  if (!usuario || !password) {
    Swal.fire({
      icon: "warning",
      title: "Campos incompletos",
      text: "Por favor, ingresa tu usuario y contraseña de administrador.",
      confirmButtonColor: "#e9471b",
    });
    return;
  }

  try {
    const respuesta = await fetch("../api/auth.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "login",
        usuario,
        password,
      }),
      credentials: "same-origin",
    });

    const resultado = await respuesta.json();

    if (!respuesta.ok) {
      throw new Error(resultado.error || `Error de autenticación (código ${respuesta.status})`);
    }

    actualizarVistaSesion(true, resultado.usuario || usuario);

    Swal.fire({
      icon: "success",
      title: "¡Bienvenido al Panel de Control!",
      text: `Sesión iniciada correctamente como ${resultado.usuario || usuario}.`,
      timer: 2000,
      showConfirmButton: false,
    });

    cargarMensajes();
    cargarPaquetesAdmin();
  } catch (error) {
    Swal.fire({
      icon: "error",
      title: "Acceso denegado",
      text: error.message,
      confirmButtonColor: "#e9471b",
    });
  }
}

/**
 * Cierra la sesión activa del administrador (POST /api/auth.php action: logout).
 */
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

    actualizarVistaSesion(false);

    Swal.fire({
      icon: "info",
      title: "Sesión finalizada",
      text: "Has cerrado sesión correctamente.",
      timer: 1800,
      showConfirmButton: false,
    });
  } catch (error) {
    console.error("Error al cerrar sesión:", error);
    actualizarVistaSesion(false);
  }
}

/**
 * Consulta todos los mensajes de contacto almacenados en la API (GET /api/contactos.php).
 * Protegido contra accesos no autorizados (HTTP 401).
 */
async function cargarMensajes() {
  if (!tablaMensajesBody) return false;

  // Mostrar estado de carga.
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
    const respuesta = await fetch("../api/contactos.php", {
      method: "GET",
      credentials: "same-origin",
    });

    // Comprobar si la sesión administrativa expiró.
    if (respuesta.status === 401) {
      actualizarVistaSesion(false);

      throw new Error("Tu sesión expiró. Inicia sesión nuevamente.");
    }

    if (!respuesta.ok) {
      const error = await respuesta.json().catch(() => ({}));

      throw new Error(error.error || `Error HTTP ${respuesta.status}`);
    }

    const mensajes = await respuesta.json();

    // Mostrar los registros recibidos.
    renderizarTablaMensajes(mensajes);

    return true;
  } catch (error) {
    console.error("Error al cargar mensajes:", error);

    tablaMensajesBody.replaceChildren();

    const filaError = document.createElement("tr");
    const celdaError = document.createElement("td");

    celdaError.colSpan = 7;
    celdaError.textContent = `Error al cargar mensajes: ${error.message}`;

    celdaError.style.textAlign = "center";
    celdaError.style.padding = "20px";

    filaError.appendChild(celdaError);
    tablaMensajesBody.appendChild(filaError);

    return false;
  }
}


// Funcion para editar un contacto registrado
async function editarContacto(contacto) {

    const resultado = await Swal.fire({
        title: "Editar contacto",

        html: `
            <input id="editar-nombre"
                class="swal2-input"
                placeholder="Nombre">

            <input id="editar-email"
                class="swal2-input"
                placeholder="Correo">

            <select id="editar-asunto"
                class="swal2-select">
                <option value="express">Express</option>
                <option value="caminata">Caminata</option>
                <option value="premium">Premium</option>
                <option value="otro">Otro</option>
            </select>

            <textarea id="editar-mensaje"
                class="swal2-textarea"
                placeholder="Mensaje"></textarea>
        `,

        showCancelButton: true,
        confirmButtonText: "Guardar cambios",
        cancelButtonText: "Cancelar",

        didOpen: () => {

            document.querySelector("#editar-nombre").value =
                contacto.nombre;

            document.querySelector("#editar-email").value =
                contacto.email;

            document.querySelector("#editar-asunto").value =
                contacto.asunto;

            document.querySelector("#editar-mensaje").value =
                contacto.mensaje;
        },

        preConfirm: () => {

            return {
                nombre: document.querySelector("#editar-nombre").value.trim(),
                email: document.querySelector("#editar-email").value.trim(),
                asunto: document.querySelector("#editar-asunto").value,
                mensaje: document.querySelector("#editar-mensaje").value.trim()
            };
        }
    });

    // Si se cancela, no realizar cambios
    if (!resultado.isConfirmed) {
        return;
    }

    try {

        // Enviar los datos modificados a la API
        const respuesta = await fetch(
            `../api/contactos.php?id=${contacto.id}`,
            {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json"
                },
                credentials: "same-origin",
                body: JSON.stringify(resultado.value)
            }
        );

        const datos = await respuesta.json();

        if (!respuesta.ok) {
            throw new Error(datos.error);
        }

        await Swal.fire(
            "Contacto actualizado",
            "Los cambios se guardaron correctamente.",
            "success"
        );

        cargarMensajes();

    } catch (error) {

        Swal.fire(
            "Error",
            error.message,
            "error"
        );
    }
}


// Funcion para eliminar un contacto registrado
async function eliminarContacto(id) {

    const confirmacion = await Swal.fire({
        title: "¿Eliminar contacto?",
        text: "Esta accion no se puede deshacer.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Si, eliminar",
        cancelButtonText: "Cancelar",
        confirmButtonColor: "#e9471b"
    });

    // Si se cancela, no eliminar
    if (!confirmacion.isConfirmed) {
        return;
    }

    try {

        // Enviar la peticion DELETE a la API
        const respuesta = await fetch(
            `../api/contactos.php?id=${id}`,
            {
                method: "DELETE",
                credentials: "same-origin"
            }
        );

        if (!respuesta.ok) {

            const datos = await respuesta.json();

            throw new Error(datos.error);
        }

        await Swal.fire(
            "Contacto eliminado",
            "El registro se elimino correctamente.",
            "success"
        );

        cargarMensajes();

    } catch (error) {

        Swal.fire(
            "Error",
            error.message,
            "error"
        );
    }
}


/**
 * Renderiza los registros de mensajes en el cuerpo de la tabla.
 */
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

    // Columna ID.
    const celdaId = document.createElement("td");
    celdaId.textContent = `#${contacto.id}`;
    fila.appendChild(celdaId);

    // Columna fecha.
    const celdaFecha = document.createElement("td");
    celdaFecha.textContent = contacto.fecha || "Sin fecha";
    fila.appendChild(celdaFecha);

    // Columna nombre.
    const celdaNombre = document.createElement("td");
    celdaNombre.textContent = contacto.nombre || "";
    fila.appendChild(celdaNombre);

    // Columna correo.
    const celdaEmail = document.createElement("td");
    celdaEmail.textContent = contacto.email || "";
    fila.appendChild(celdaEmail);

    // Columna asunto.
    const celdaAsunto = document.createElement("td");
    celdaAsunto.textContent = contacto.asunto || "General";
    fila.appendChild(celdaAsunto);

    // Columna mensaje.
    const celdaMensaje = document.createElement("td");

    const mensaje = String(contacto.mensaje || "");

    celdaMensaje.textContent = mensaje.length > 55 ? mensaje.substring(0, 52) + "..." : mensaje;

    celdaMensaje.title = mensaje;

    fila.appendChild(celdaMensaje);

    // Columna acción.
    const celdaAccion = document.createElement("td");

    const botonDetalle = document.createElement("button");

    botonDetalle.type = "button";
    botonDetalle.className = "btn-submit btn-submit--compacto";

    botonDetalle.textContent = "Ver Detalle";

    botonDetalle.addEventListener("click", () => {
      consultarMensajePorId(contacto.id);
    });

    celdaAccion.appendChild(botonDetalle);
    
    // Boton para editar un contacto.
    const botonEditar = document.createElement("button");

    botonEditar.type = "button";
    botonEditar.className = "btn-submit btn-submit--compacto";
    botonEditar.textContent = "Editar";
    botonEditar.style.margin = "4px";

    botonEditar.addEventListener("click", () => {
      editarContacto(contacto);
    });

    celdaAccion.appendChild(botonEditar);

    // Boton para eliminar un contacto.
    const botonEliminar = document.createElement("button");

    botonEliminar.type = "button";
    botonEliminar.className = "btn-reset btn-reset--peligro";
    botonEliminar.textContent = "Eliminar";
    botonEliminar.style.margin = "4px";

    botonEliminar.addEventListener("click", () => {
      eliminarContacto(contacto.id);
    });

    celdaAccion.appendChild(botonEliminar);

    fila.appendChild(celdaAccion);

    tablaMensajesBody.appendChild(fila);
  });
}


/**
 * Consulta un mensaje individual específico mediante su ID (GET /api/contactos.php?id=X)
 * y muestra sus detalles en un diálogo de SweetAlert2.
 */
async function consultarMensajePorId(id) {
  try {
    const respuesta = await fetch(`../api/contactos.php?id=${encodeURIComponent(id)}`, {
      method: "GET",
      credentials: "same-origin",
    });

    if (!respuesta.ok) {
      const err = await respuesta.json().catch(() => ({}));
      throw new Error(err.error || `No se pudo obtener el mensaje (código ${respuesta.status})`);
    }

    const registro = await respuesta.json();

    // Renderizado del contenido del modal construyendo elementos seguros
    const contenedorDetalle = document.createElement("div");
    contenedorDetalle.style.textAlign = "left";
    contenedorDetalle.style.fontSize = "0.95rem";
    contenedorDetalle.style.lineHeight = "1.6";

    const pIdFecha = document.createElement("p");
    pIdFecha.innerHTML = `<strong>ID:</strong> #${sanitizarTexto(String(registro.id))} &nbsp;|&nbsp; <strong>Fecha:</strong> ${sanitizarTexto(registro.fecha)}`;

    const pCliente = document.createElement("p");
    pCliente.innerHTML = `<strong>Cliente:</strong> ${sanitizarTexto(registro.nombre)}`;

    const pEmail = document.createElement("p");
    pEmail.innerHTML = `<strong>Correo:</strong> ${sanitizarTexto(registro.email)}`;

    const pAsunto = document.createElement("p");
    pAsunto.innerHTML = `<strong>Asunto:</strong> ${sanitizarTexto(registro.asunto)}`;

    const separador = document.createElement("hr");
    separador.style.margin = "12px 0";
    separador.style.borderColor = "rgba(255,255,255,0.15)";

    const pMensajeTitulo = document.createElement("p");
    pMensajeTitulo.innerHTML = `<strong>Mensaje Completo:</strong>`;

    const bloqueMensaje = document.createElement("div");
    bloqueMensaje.textContent = registro.mensaje; // Inserción segura sin innerHTML
    bloqueMensaje.style.background = "rgba(255,255,255,0.06)";
    bloqueMensaje.style.padding = "12px";
    bloqueMensaje.style.borderRadius = "6px";
    bloqueMensaje.style.whiteSpace = "pre-wrap";
    bloqueMensaje.style.marginTop = "6px";

    contenedorDetalle.append(pIdFecha, pCliente, pEmail, pAsunto, separador, pMensajeTitulo, bloqueMensaje);

    Swal.fire({
      title: `Detalle del Mensaje #${registro.id}`,
      html: contenedorDetalle,
      confirmButtonText: "Cerrar",
      confirmButtonColor: "#e9471b",
    });
  } catch (error) {
    Swal.fire({
      icon: "error",
      title: "Error al consultar mensaje",
      text: error.message,
      confirmButtonColor: "#e9471b",
    });
  }
}

/**
 * Carga el catálogo de paquetes en la cuadrícula del panel administrativo (GET /api/paquetes.php).
 */
async function cargarPaquetesAdmin() {
  if (!listaPaquetesAdmin) return;

  try {
    const respuesta = await fetch("../api/paquetes.php");
    if (!respuesta.ok) return;

    const paquetes = await respuesta.json();
    if (!Array.isArray(paquetes)) return;

    listaPaquetesAdmin.replaceChildren();

    paquetes.forEach((p) => {
      const tarjeta = document.createElement("article");
      tarjeta.className = "paquete-card";
      tarjeta.style.maxWidth = "100%";

      const titulo = document.createElement("h3");
      titulo.className = "paquete-card__titulo";
      titulo.textContent = p.nombre;

      const precio = document.createElement("p");
      precio.className = "paquete-card__precio";
      precio.textContent = `$${p.precio.toLocaleString("en-US")} `;
      const smallMoneda = document.createElement("small");
      smallMoneda.textContent = p.moneda;
      precio.appendChild(smallMoneda);

      const resumen = document.createElement("p");
      resumen.className = "paquete-card__resumen";
      resumen.textContent = p.resumen;

      tarjeta.append(titulo, precio, resumen);
      listaPaquetesAdmin.appendChild(tarjeta);
    });
  } catch (error) {
    console.warn("No se pudo cargar la vista previa de paquetes en el admin:", error.message);
  }
}

// =========================================================
// INICIALIZACIÓN DE EVENTOS DEL DOM
// =========================================================
document.addEventListener("DOMContentLoaded", () => {
  // Pestañas Login / Registro
  if (tabLogin) tabLogin.addEventListener("click", () => alternarPestaña("login"));
  if (tabRegister) tabRegister.addEventListener("click", () => alternarPestaña("register"));

  // Formulario de login
  if (formLogin) formLogin.addEventListener("submit", iniciarSesion);

  // Formulario de registro informativo
  if (formRegister) {
    formRegister.addEventListener("submit", (e) => {
      e.preventDefault();
      Swal.fire({
        icon: "info",
        title: "Registro de Administrador",
        text: "Para fines de evaluación académica, utiliza las credenciales predeterminadas: Usuario: admin | Contraseña: admin123.",
        confirmButtonColor: "#e9471b",
      });
      alternarPestaña("login");
    });
  }

  // Botón de cerrar sesión
  if (btnCerrarSesion) btnCerrarSesion.addEventListener("click", cerrarSesion);

  // Botón de actualizar mensajes
  if (btnActualizarMensajes) {
    btnActualizarMensajes.addEventListener("click", () => {
      cargarMensajes();
      Swal.fire({
        icon: "success",
        title: "Bandeja actualizada",
        text: "Se han actualizado los mensajes desde la API.",
        timer: 1200,
        showConfirmButton: false,
      });
    });
  }

  // Botón de agregar paquete informativo
  const btnAgregarPaquete = document.querySelector("#btn-agregar-paquete");
  if (btnAgregarPaquete) {
    btnAgregarPaquete.addEventListener("click", () => {
      Swal.fire({
        icon: "info",
        title: "Gestión de Paquetes",
        text: "Los paquetes están sincronizados con la fuente oficial en api/data/paquetes.php.",
        confirmButtonColor: "#e9471b",
      });
    });
  }

  if (btnActualizarMensajes) {
    btnActualizarMensajes.addEventListener("click", async () => {
      btnActualizarMensajes.disabled = true;

      const textoOriginal = btnActualizarMensajes.textContent;

      btnActualizarMensajes.textContent = "Actualizando...";

      const actualizado = await cargarMensajes();

      btnActualizarMensajes.disabled = false;

      btnActualizarMensajes.textContent = textoOriginal;

      if (actualizado) {
        Swal.fire({
          icon: "success",
          title: "Bandeja actualizada",
          text: "Los mensajes se consultaron nuevamente desde la API.",
          timer: 1200,
          showConfirmButton: false,
        });
      } else {
        Swal.fire({
          icon: "error",
          title: "No se pudo actualizar",
          text: "Revisa tu sesión y la conexión con el servidor.",
        });
      }
    });
  }

  /*
Detecta cuando el formulario público registra un mensaje
en otra pestaña del mismo navegador.
No transmite datos personales; únicamente avisa que
hay un registro nuevo para volver a consultar la API.

*/

  window.addEventListener("storage", (evento) => {
    if (
      evento.key === "hv_contacto_nuevo" &&
      contenedorDashboard &&
      !contenedorDashboard.classList.contains("admin-oculto")
    ) {
      cargarMensajes();
    }
  });

  /*
Consulta automáticamente los mensajes cada 30 segundos
mientras el panel administrativo está visible.
Esto permite detectar registros nuevos aunque el formulario
se haya enviado desde otro navegador o dispositivo.
*/

  window.setInterval(() => {
    if (
      document.visibilityState === "visible" &&
      contenedorDashboard &&
      !contenedorDashboard.classList.contains("admin-oculto")
    ) {
      cargarMensajes();
    }
  }, 30000);

  // Verificar sesión al cargar la página
  verificarSesionActiva();
});
