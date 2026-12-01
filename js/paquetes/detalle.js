// Controlador de la página de detalles de los paquetes.
import { obtenerPaquetePorId } from "./api.js";

// Identificar el paquete según la URL.
function identificarPaquete() {
    const id = new URLSearchParams(location.search).get("id");

    if (id) {
        return id;
    }

    const ruta = location.pathname.toLowerCase();

    return ["express", "caminata", "premium"].find(p => ruta.includes(p));
}

// Cargar y mostrar la información del paquete.
async function inicializarDetallePaquete() {
    const seccion = document.querySelector(".seccion-desglose");

    if (!seccion) {
        return;
    }

    seccion.hidden = true;

    try {
        // Obtener el paquete desde la API.
        const id = identificarPaquete();

        if (!id) {
            throw new Error("No se indicó un paquete.");
        }

        const p = await obtenerPaquetePorId(id);

        // Mostrar el nombre del paquete.
        document.querySelector(".banner-pagina__titulo").textContent = `Paquete ${p.nombre}`;
        document.title = `${p.nombre} | Hormiga Visual`;

        // Mostrar el precio y la moneda.
        const precio = document.querySelector(".tarjeta-horizontal__precio-grande");

        const moneda = document.createElement("span");
        moneda.className = "tarjeta-horizontal__moneda";
        moneda.textContent = p.moneda;

        precio.replaceChildren(`$${p.precio.toLocaleString("en-US")} `, moneda);

        // Mostrar la descripción del paquete.
        document.querySelector(".tarjeta-horizontal__subtitulo-desglose").textContent = p.resumen;

        // Cargar la imagen del paquete.
        const img = document.querySelector(".tarjeta-horizontal__img-desglose");

        img.src = new URL(`../../${p.imagen}`, import.meta.url).href;
        img.alt = p.alt;

        // Mostrar las características del paquete.
        const lista = document.querySelector(".tarjeta-horizontal__lista-desglose");

        lista.replaceChildren(...p.detalles.map(d => {
            const li = document.createElement("li");

            const strong = document.createElement("strong");
            strong.className = "tarjeta-horizontal__item-destacado";
            strong.textContent = `✓ ${d.destacado}:`;

            li.append(strong, ` ${d.texto}`);

            return li;
        }));

    } catch (error) {
        // Mostrar un mensaje si el paquete no está disponible.
        const aviso = document.createElement("p");
        aviso.textContent = "Paquete no disponible. Regresa al catálogo.";

        const enlace = document.createElement("a");
        enlace.href = "paquetes.html";
        enlace.textContent = "Ver paquetes";
        enlace.className = "boton-box";

        seccion.replaceChildren(aviso, enlace);

    } finally {
        seccion.hidden = false;
    }
}

// Inicializar la página de detalles.
inicializarDetallePaquete();