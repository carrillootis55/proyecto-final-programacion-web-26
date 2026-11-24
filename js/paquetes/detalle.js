// Módulo para consultar y renderizar la información de un paquete individual en sus páginas de desglose

import { obtenerPaquetePorId } from "./api.js";

/**
 * Detecta el identificador del paquete en la página actual.
 * Prioriza el atributo data-paquete-id del contenedor de desglose
 * y como respaldo analiza la ruta del archivo HTML.
 */
function identificarPaquete() {
  const contenedor = document.querySelector("[data-paquete-id]");
  if (contenedor && contenedor.dataset.paqueteId) {
    return contenedor.dataset.paqueteId.trim();
  }

  const ruta = window.location.pathname.toLowerCase();
  if (ruta.includes("express")) return "express";
  if (ruta.includes("caminata")) return "caminata";
  if (ruta.includes("premium")) return "premium";

  return null;
}

/**
 * Carga los datos del paquete desde la API PHP y actualiza los elementos de la interfaz.
 * Si ocurre un error, conserva el contenido HTML existente sin alterar el diseño.
 */
async function inicializarDetallePaquete() {
  const idPaquete = identificarPaquete();
  if (!idPaquete) return;

  try {
    const paquete = await obtenerPaquetePorId(idPaquete);

    // Actualizar precio y moneda dinámicamente
    const nodoPrecio = document.querySelector(".tarjeta-horizontal__precio-grande");
    if (nodoPrecio && paquete.precio) {
      nodoPrecio.innerHTML = `$${paquete.precio.toLocaleString("en-US")} <span class="tarjeta-horizontal__moneda">${paquete.moneda}</span>`;
    }

    // Actualizar resumen descriptivo
    const nodoResumen = document.querySelector(".tarjeta-horizontal__subtitulo-desglose");
    if (nodoResumen && paquete.resumen) {
      nodoResumen.textContent = paquete.resumen;
    }

    // Actualizar imagen y texto alternativo manteniendo la ruta adecuada
    const nodoImagen = document.querySelector(".tarjeta-horizontal__img-desglose");
    if (nodoImagen && paquete.imagen) {
      nodoImagen.src = new URL(`../../${paquete.imagen}`, import.meta.url).href;
      if (paquete.alt) nodoImagen.alt = paquete.alt;
    }
  } catch (error) {
    // En caso de incidencia, se informa en consola sin afectar el diseño estático ya presente
    console.warn(`No se pudo actualizar la información del paquete "${idPaquete}" desde la API PHP:`, error.message);
  }
}

// Inicializar la carga cuando el DOM esté listo
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", inicializarDetallePaquete);
} else {
  inicializarDetallePaquete();
}
