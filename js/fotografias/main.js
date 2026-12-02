// Controlador de los carruseles independientes
// para fotografías verticales (#galeria-vertical) y horizontales (#galeria-horizontal).
// Cada carrusel consulta su propia información desde MySQL vía GET /api/fotografias.php?orientacion=...
// Conserva proporciones de imagen y maneja estados de carga, vacío y error.

const URL_FOTOGRAFIAS = new URL("../../api/fotografias.php", import.meta.url).href;

function crearElemento(tag, clase, texto = "") {
  const el = document.createElement(tag);
  if (clase) el.className = clase;
  if (texto) el.textContent = texto;
  return el;
}

/**
 * Inicializa un carrusel independiente para una orientación ('vertical' u 'horizontal').
 */
class CarruselGaleria {
  constructor({ seccionId, contenedorSelector, orientacion, claseMarco, claseImg }) {
    this.seccion = document.querySelector(seccionId);
    this.contenedor = this.seccion?.querySelector(contenedorSelector) || null;
    this.orientacion = orientacion;
    this.claseMarco = claseMarco;
    this.claseImg = claseImg;
    this.fotos = [];
    this.indice = 0;

    if (this.seccion && this.contenedor) {
      this.cargar();
    }
  }

  mostrarMensaje(texto, conReintento = false) {
    this.contenedor.replaceChildren();
    const caja = crearElemento("div", "carrusel-estado");
    caja.appendChild(crearElemento("p", "", texto));

    if (conReintento) {
      const btn = crearElemento("button", "boton-box boton-box--compacto", "Reintentar");
      btn.type = "button";
      btn.style.marginTop = "12px";
      btn.addEventListener("click", () => this.cargar());
      caja.appendChild(btn);
    }

    this.contenedor.appendChild(caja);
  }

  async cargar() {
    this.mostrarMensaje(`Cargando fotografías ${this.orientacion}es…`);

    try {
      const url = new URL(URL_FOTOGRAFIAS);
      url.searchParams.set("orientacion", this.orientacion);

      const res = await fetch(url.href);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const datos = await res.json();
      if (!Array.isArray(datos)) throw new Error("Respuesta inválida de la API.");

      this.fotos = datos;
      this.indice = 0;

      if (this.fotos.length === 0) {
        this.mostrarMensaje(`Por el momento no hay fotografías ${this.orientacion}es disponibles.`);
        return;
      }

      this.renderizar();
    } catch (error) {
      console.error(`Error cargando carrusel ${this.orientacion}:`, error);
      this.mostrarMensaje(`No se pudieron cargar las fotografías ${this.orientacion}es.`, true);
    }
  }

  renderizar() {
    const foto = this.fotos[this.indice];
    const figure = crearElemento("figure", this.claseMarco);

    const img = crearElemento("img", this.claseImg);
    img.src = new URL(`../../${foto.ruta}`, import.meta.url).href;
    img.alt = foto.titulo || `Fotografía ${this.orientacion}`;
    img.loading = "lazy";
    img.addEventListener("error", () => console.error("No se pudo cargar la imagen:", img.src));

    const figcaption = crearElemento("figcaption", "carrusel-vertical__pie");
    const h3 = crearElemento("h3", "", foto.titulo || "Sin título");
    const descTexto = [
      foto.descripcion || "",
      foto.nombre_fotografo ? `Foto: ${foto.nombre_fotografo}` : "",
      foto.nombre_modelo ? `Modelo: ${foto.nombre_modelo}` : "",
    ]
      .filter(Boolean)
      .join(" • ");
    const p = crearElemento("p", "", descTexto);
    figcaption.append(h3, p);

    figure.append(img, figcaption);

    // Controles independientes del carrusel
    const controles = crearElemento("div", "carrusel-controles");

    const btnPrev = crearElemento("button", "carrusel-btn", "‹ Anterior");
    btnPrev.type = "button";
    btnPrev.setAttribute("aria-label", `Fotografía ${this.orientacion} anterior`);
    btnPrev.disabled = this.fotos.length <= 1;
    btnPrev.addEventListener("click", () => this.mover(-1));

    // Contador visual: posición actual y total de fotografías de esta orientación.
    const indicador = crearElemento("span", "carrusel-indicador", `${this.indice + 1} / ${this.fotos.length}`);

    const btnNext = crearElemento("button", "carrusel-btn", "Siguiente ›");
    btnNext.type = "button";
    btnNext.setAttribute("aria-label", `Siguiente fotografía ${this.orientacion}`);
    btnNext.disabled = this.fotos.length <= 1;
    btnNext.addEventListener("click", () => this.mover(1));

    controles.append(btnPrev, indicador, btnNext);

    this.contenedor.replaceChildren(figure, controles);
  }

  // El módulo hace que al llegar al extremo se regrese al inicio o al final.
  mover(delta) {
    if (this.fotos.length <= 1) return;
    this.indice = (this.indice + delta + this.fotos.length) % this.fotos.length;
    this.renderizar();
  }
}

document.addEventListener("DOMContentLoaded", () => {
  new CarruselGaleria({
    seccionId: "#galeria-vertical",
    contenedorSelector: ".marco-foto-vertical-contenedor",
    orientacion: "vertical",
    claseMarco: "marco-foto-vertical",
    claseImg: "carrusel-vertical__img",
  });

  new CarruselGaleria({
    seccionId: "#galeria-horizontal",
    contenedorSelector: ".marco-foto-horizontal-contenedor",
    orientacion: "horizontal",
    claseMarco: "marco-foto-horizontal",
    claseImg: "carrusel-horizontal__img",
  });
});
