// El submenú usa el catálogo real y la página reutilizable de detalles.
// Se vuelve a llenar cuando el panel de admin avisa que los paquetes cambiaron (evento "paquetes:actualizados").
import { obtenerPaquetes } from "./paquetes/api.js";

const base = new URL("../pages/", import.meta.url);

function crearItem(texto, href) {
  const li = document.createElement("li");
  li.className = "submenu__item";
  const a = document.createElement("a");
  a.className = "submenu__enlace";
  a.href = href;
  a.textContent = texto;
  li.append(a);
  return li;
}

function obtenerMenus() {
  const menus = [...document.querySelectorAll(".submenu")].filter(
    (m) => m.dataset.menuPaquetes || m.querySelector('a[href*="paquete"]'),
  );
  menus.forEach((m) => (m.dataset.menuPaquetes = "1"));
  return menus;
}

async function actualizarMenusPaquetes() {
  const menus = obtenerMenus();
  if (!menus.length) return;
  try {
    const paquetes = await obtenerPaquetes();
    const items = paquetes.length
      ? paquetes.map((p) =>
          crearItem(`${p.nombre} ($${p.precio.toLocaleString("en-US")} ${p.moneda})`, new URL(p.enlace, base)),
        )
      : [crearItem("Ver catálogo", new URL("paquetes.html", base))];
    menus.forEach((menu) => menu.replaceChildren(...items.map((li) => li.cloneNode(true))));
  } catch {
    menus.forEach((menu) => menu.replaceChildren(crearItem("Ver catálogo", new URL("paquetes.html", base))));
  }
}

window.addEventListener("paquetes:actualizados", actualizarMenusPaquetes);
actualizarMenusPaquetes();
