// Carga el contenido del inicio desde las mismas APIs que usa el administrador.
import { obtenerPaquetes } from "./paquetes/api.js";
import { crearTarjetaPaquete } from "./paquetes/ui.js";
const listaP = document.querySelector(".seccion-paquetes__lista");
const listaF = document.querySelector(".seccion-fotografos__lista");
function elemento(tag, clase, texto="") { const n=document.createElement(tag); n.className=clase; n.textContent=texto; return n; }

async function cargarInicio() {
  if (listaP) {
    try {
      const paquetes=await obtenerPaquetes();
      listaP.replaceChildren(...paquetes.map(p=>{const tarjeta=crearTarjetaPaquete(p); const a=tarjeta.querySelector("a"); a.href=`pages/${p.enlace}`; return tarjeta;}));
      if (!paquetes.length) listaP.textContent="No hay paquetes disponibles.";
    } catch { listaP.textContent="No se pudo cargar el catálogo."; }
  }
  if (listaF) {
    try {
      const r=await fetch("api/fotografos.php?publico=1"); if (!r.ok) throw new Error();
      const datos=await r.json();
      listaF.replaceChildren(...datos.map(f=>{
        const card=elemento("article","fotografo-card"); const fig=elemento("figure","fotografo-card__figura");
        const img=elemento("img","fotografo-card__imagen"); img.src=f.imagen; img.alt=f.nombre; img.loading="lazy"; fig.append(img);
        const a=elemento("a","fotografo-card__boton","VER MÁS"); a.href=`pages/fotografos.html#fotografo-${f.id_fotografo}`;
        card.append(fig,elemento("h3","fotografo-card__nombre",f.nombre),elemento("p","fotografo-card__rol",f.especialidad),elemento("p","fotografo-card__desc",f.descripcion),a); return card;
      }));
      if (!datos.length) listaF.textContent="No hay fotógrafos disponibles.";
    } catch { listaF.textContent="No se pudieron cargar los fotógrafos."; }
  }
}
cargarInicio();
