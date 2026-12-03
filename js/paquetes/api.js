// Aqui se piden los paquetes a la API PHP conectada a MySQL con fetch.

// Se calcula a partir del módulo para resolver de forma segura tanto desde /pages como desde la raíz.
const URL_PAQUETES = new URL("../../api/paquetes.php", import.meta.url).href;

// Devuelve el arreglo de paquetes. Si algo falla, lanza el error para que main.js lo muestre.
export async function obtenerPaquetes() {
  const respuesta = await fetch(URL_PAQUETES, { cache: "no-store" });

  // fetch no rechaza los errores 404 o 500, por eso se revisa res.ok.
  if (!respuesta.ok) {
    throw new Error(`Error HTTP al obtener los paquetes desde la API (${respuesta.status})`);
  }

  const datos = await respuesta.json();

  if (!Array.isArray(datos)) {
    throw new Error("La API no entregó los paquetes en el formato de lista esperado.");
  }

  return datos;
}

export async function obtenerPaquetePorId(id) {
  const url = new URL(URL_PAQUETES);
  url.searchParams.set("id", id);

  const respuesta = await fetch(url.href);

  if (!respuesta.ok) {
    let detalleError = `Error HTTP ${respuesta.status}`;
    try {
      const errorJson = await respuesta.json();
      if (errorJson && errorJson.error) {
        detalleError = errorJson.error;
      }
    } catch {
      // Si el cuerpo no es JSON, se conserva el código HTTP
    }
    throw new Error(detalleError);
  }

  return await respuesta.json();
}
