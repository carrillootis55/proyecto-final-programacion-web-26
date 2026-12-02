// Carga dinámica de fotógrafos activos desde MySQL (GET /api/fotografos.php?publico=1).
// Mantiene la estructura visual (.tarjeta-horizontal) y usa textContent para evitar XSS.

const URL_FOTOGRAFOS = new URL("../../api/fotografos.php?publico=1", import.meta.url).href;

function crearElemento(tag, clase, texto = "") {
  const el = document.createElement(tag);
  if (clase) el.className = clase;
  if (texto) el.textContent = texto;
  return el;
}

function crearTarjetaFotografo(fotografo) {
  const article = crearElemento("article", "tarjeta-horizontal");
  article.id = `fotografo-${fotografo.id_fotografo}`;

  const figure = crearElemento("figure", "tarjeta-horizontal__marco-foto");
  const img = crearElemento("img", "tarjeta-horizontal__foto");
  img.src = new URL(`../../${fotografo.imagen}`, import.meta.url).href;
  img.alt = `Fotógrafo ${fotografo.nombre}`;
  img.loading = "lazy";
  figure.appendChild(img);

  const info = crearElemento("div", "tarjeta-horizontal__info");
  const etiqueta = crearElemento("span", "tarjeta-horizontal__etiqueta", "FOTÓGRAFO DE AUTOR");
  const nombre = crearElemento("h2", "tarjeta-horizontal__nombre", fotografo.nombre);
  const especialidad = crearElemento("p", "tarjeta-horizontal__especialidad", fotografo.especialidad);
  const bio = crearElemento("p", "tarjeta-horizontal__bio", fotografo.descripcion);

  const acciones = crearElemento("div", "tarjeta-horizontal__acciones");
  const enlace = crearElemento("a", "boton-box", "Ver Obras en Galería");
  enlace.href = "fotografias.html";
  acciones.appendChild(enlace);

  info.append(etiqueta, nombre, especialidad, bio, acciones);
  article.append(figure, info);
  return article;
}

async function cargarFotografosPublicos() {
  const contenedor =
    document.querySelector("#lista-fotografos-publica") || document.querySelector(".contenedor-tarjetas-horizontales");
  if (!contenedor) return;

  try {
    const res = await fetch(URL_FOTOGRAFOS);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const datos = await res.json();
    if (!Array.isArray(datos)) throw new Error("Formato inválido");

    if (datos.length === 0) {
      const aviso = crearElemento("p", "carrusel-estado", "Por el momento no hay fotógrafos disponibles.");
      contenedor.replaceChildren(aviso);
      return;
    }

    contenedor.replaceChildren(...datos.map(crearTarjetaFotografo));

    // Las tarjetas se crean con JS: el navegador ya no puede saltar al #fotografo-ID por sí solo.
    if (location.hash.startsWith("#fotografo-")) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  } catch (error) {
    console.warn("No se pudo actualizar fotógrafos desde MySQL; se conserva el contenido de respaldo:", error.message);
  }
}

document.addEventListener("DOMContentLoaded", cargarFotografosPublicos);
