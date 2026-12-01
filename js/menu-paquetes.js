// El submenú usa el catálogo real y la página reutilizable de detalles.
import { obtenerPaquetes } from "./paquetes/api.js";
const base = new URL("../pages/",import.meta.url);
const menus = [...document.querySelectorAll(".submenu")].filter(m=>m.querySelector('a[href*="paquete"]'));
if (menus.length) obtenerPaquetes().then(paquetes=>{
  menus.forEach(menu=>{
    menu.replaceChildren(...paquetes.map(p=>{const li=document.createElement("li"); li.className="submenu__item"; const a=document.createElement("a"); a.className="submenu__enlace"; a.href=new URL(p.enlace,base); a.textContent=`${p.nombre} ($${p.precio.toLocaleString("en-US")} ${p.moneda})`; li.append(a);return li;}));
  });
}).catch(()=>{menus.forEach(menu=>{menu.replaceChildren();const li=document.createElement("li");li.className="submenu__item";const a=document.createElement("a");a.className="submenu__enlace";a.href=new URL("paquetes.html",base);a.textContent="Ver catálogo";li.append(a);menu.append(li);});});
