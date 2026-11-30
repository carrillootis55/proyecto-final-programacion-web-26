//Carga dinámica de modelos activos desde MySQL (GET /api/modelos.php?publico=1).
// Mantiene la estructura visual (.tarjeta-horizontal) y usa textContent para evitar XSS.

const URL_MODELOS = new URL("../../api/modelos.php?publico=1", import.meta.url).href;

function crearElemento(tag, clase, texto = "") {
  const el = document.createElement(tag);
  if (clase) el.className = clase;
  if (texto) el.textContent = texto;
  return el;
}

function crearTarjetaModelo(modelo) {
  const article = crearElemento("article", "tarjeta-horizontal");
  article.id = `modelo-${modelo.id_modelo}`;

  const figure = crearElemento("figure", "tarjeta-horizontal__marco-foto");
  const img = crearElemento("img", "tarjeta-horizontal__foto");
  img.src = new URL(`../../${modelo.imagen}`, import.meta.url).href;
  img.alt = `${modelo.nombre} - Modelo Hormiga Visual`;
  img.loading = "lazy";
  figure.appendChild(img);

  const info = crearElemento("div", "tarjeta-horizontal__info");
  const etiqueta = crearElemento("span", "tarjeta-horizontal__etiqueta", "TALENTO FOTOGRÁFICO");
  const nombre = crearElemento("h2", "tarjeta-horizontal__nombre", modelo.nombre);
  const bio = crearElemento("p", "tarjeta-horizontal__bio", modelo.descripcion);

  const acciones = crearElemento("div", "tarjeta-horizontal__acciones");
  const enlace = crearElemento("a", "boton-box", "Ver en Galería");
  enlace.href = "fotografias.html";
  acciones.appendChild(enlace);

  info.append(etiqueta, nombre, bio, acciones);
  article.append(figure, info);
  return article;
}

async function cargarModelosPublicos() {
  const contenedor =
    document.querySelector("#lista-modelos-publica") || document.querySelector(".contenedor-tarjetas-horizontales");
  if (!contenedor) return;

  try {
    const res = await fetch(URL_MODELOS);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const datos = await res.json();
    if (!Array.isArray(datos)) throw new Error("Formato inválido");

    if (datos.length === 0) {
      const aviso = crearElemento("p", "carrusel-estado", "Por el momento no hay modelos disponibles.");
      contenedor.replaceChildren(aviso);
      return;
    }

    contenedor.replaceChildren(...datos.map(crearTarjetaModelo));
  } catch (error) {
    console.warn("No se pudo actualizar modelos desde MySQL; se conserva el contenido de respaldo:", error.message);
  }
}

document.addEventListener("DOMContentLoaded", cargarModelosPublicos);
