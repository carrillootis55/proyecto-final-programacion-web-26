//Controlador del formulario administrativo protegido (pages/formulario.html).
// Verifica que el usuario esté autenticado con rol 'admin', carga los roles desde MySQL,
// valida los campos y crea usuarios mediante POST /api/usuarios.php con protección CSRF.

import Swal, { colorCSS } from "../swal-seguro.js";

let csrfToken = "";

const seccionContenedor = document.querySelector(".formulario-contenedor");
const form = document.querySelector("#form-crear-usuario");
const selectRol = document.querySelector("#admin-rol");
const bannerAcceso = document.querySelector("#acceso-restringido");

async function verificarAccesoAdmin() {
  try {
    const res = await fetch("../api/auth.php", {
      method: "GET",
      credentials: "same-origin",
    });

    if (!res.ok) {
      mostrarAccesoDenegado("Debes iniciar sesión como administrador para acceder a este formulario.");
      return;
    }

    const sesion = await res.json();
    csrfToken = sesion.csrf_token || "";

    if (!sesion.autenticado || sesion.rol !== "admin") {
      mostrarAccesoDenegado("Acceso denegado. Solo los administradores pueden crear usuarios internos.");
      return;
    }

    if (bannerAcceso) bannerAcceso.classList.add("admin-oculto");
    if (form) form.classList.remove("admin-oculto");
    await cargarRoles();
  } catch (error) {
    mostrarAccesoDenegado("No se pudo verificar la sesión con el servidor.");
  }
}

function mostrarAccesoDenegado(mensaje) {
  if (form) form.classList.add("admin-oculto");
  if (bannerAcceso) {
    bannerAcceso.classList.remove("admin-oculto");
    const p = bannerAcceso.querySelector("p");
    if (p) p.textContent = mensaje;
  } else if (seccionContenedor) {
    const aviso = document.createElement("div");
    aviso.className = "admin-auth-caja";
    aviso.textContent = mensaje;
    seccionContenedor.replaceChildren(aviso);
  }
}

async function cargarRoles() {
  if (!selectRol) return;
  try {
    const res = await fetch("../api/usuarios.php?roles=1", {
      method: "GET",
      credentials: "same-origin",
    });
    if (!res.ok) return;

    const roles = await res.json();
    selectRol.replaceChildren();

    const optDefault = document.createElement("option");
    optDefault.value = "";
    optDefault.disabled = true;
    optDefault.selected = true;
    optDefault.textContent = "Selecciona un rol del sistema...";
    selectRol.appendChild(optDefault);

    roles.forEach((r) => {
      const opt = document.createElement("option");
      opt.value = String(r.id_rol);
      opt.textContent = `${r.nombre} — ${r.descripcion}`;
      selectRol.appendChild(opt);
    });
  } catch (error) {
    console.warn("No se pudieron cargar los roles:", error.message);
  }
}

async function enviarFormulario(evento) {
  evento.preventDefault();
  if (!form) return;

  const nombre_usuario = (document.querySelector("#admin-username")?.value || "").trim();
  const correo = (document.querySelector("#admin-email")?.value || "").trim();
  const password = document.querySelector("#admin-password")?.value || "";
  const id_rol = Number(selectRol?.value || 0);
  const estado = document.querySelector("#admin-estado")?.value || "ACTIVO";

  if (!/^[a-zA-Z0-9_.\-]{4,50}$/.test(nombre_usuario)) {
    Swal.fire(
      "Usuario inválido",
      "El nombre de usuario debe tener entre 4 y 50 caracteres alfanuméricos (sin espacios).",
      "warning",
    );
    return;
  }
  if (!correo || !correo.includes("@")) {
    Swal.fire("Correo inválido", "Ingresa un correo electrónico válido.", "warning");
    return;
  }
  if (new TextEncoder().encode(password).length < 8 || new TextEncoder().encode(password).length > 72) {
    Swal.fire("Contraseña corta", "La contraseña debe tener entre 8 y 72 bytes.", "warning");
    return;
  }
  if (!id_rol) {
    Swal.fire("Rol requerido", "Selecciona un rol para el nuevo usuario.", "warning");
    return;
  }

  try {
    const res = await fetch("../api/usuarios.php", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": csrfToken,
      },
      credentials: "same-origin",
      body: JSON.stringify({ nombre_usuario, correo, password, id_rol, estado }),
    });

    const datos = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(datos.error || `Error HTTP ${res.status}`);
    }

    form.reset();
    await Swal.fire({
      icon: "success",
      title: "Usuario creado",
      text: `Se registró "${datos.nombre_usuario}" con rol "${datos.nombre_rol}" en MySQL.`,
      confirmButtonColor: colorCSS("--color-casual"),
    });
  } catch (error) {
    Swal.fire("Error al crear usuario", error.message, "error");
  }
}

function iniciarFormularioUsuario() {
  if (form) form.addEventListener("submit", enviarFormulario);
  verificarAccesoAdmin();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", iniciarFormularioUsuario);
} else {
  iniciarFormularioUsuario();
}
