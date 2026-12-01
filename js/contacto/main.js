// Se conecta el formulario con la validación y la vista.
import { validarContacto } from "./validators.js";

//Se importan las funciones de interfaz existentes y se incorporan las nuevas funciones de alerta basadas en SweetAlert2 (alertaContacto, alertaError)
import { mostrarErrores, limpiarErrores, mostrarMensaje, alertaContacto, alertaError } from "./ui.js";

const formulario = document.querySelector("#form-contacto");

// Solo ejecuta este código en la página que contiene el formulario.
if (formulario) {
  //URL hacia el endpoint POST de contactos en la API PHP.
  const URL_CONTACTOS = "../api/contactos.php";
  // Cargar las opciones reales del catálogo en lugar de fijar tres paquetes en HTML.
  const select = formulario.querySelector('[name="asunto"]');
  if (select) {
    select.replaceChildren(new Option("Selecciona un paquete", ""), new Option("Otro", "otro"));
    fetch("../api/paquetes.php").then(r => { if (!r.ok) throw new Error("No se cargó el catálogo"); return r.json(); })
      .then(paquetes => paquetes.forEach(p => select.add(new Option(p.nombre, p.slug))))
      .catch(error => console.warn(error.message));
  }

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    limpiarErrores(formulario);
    mostrarMensaje("");

    const formularioDatos = new FormData(formulario);
    const datos = {
      nombre: (formularioDatos.get("nombre") ?? "").trim(),
      email: (formularioDatos.get("email") ?? "").trim(),
      asunto: (formularioDatos.get("asunto") ?? "").trim(),
      mensaje: (formularioDatos.get("mensaje") ?? "").trim(),
    };

    const errores = validarContacto(datos);

    if (Object.keys(errores).length > 0) {
      mostrarErrores(formulario, errores);
      alertaError("Por favor, revisa y corrige los campos señalados en rojo antes de enviar tu mensaje.");
      return;
    }

    const botonSubmit = formulario.querySelector("button[type='submit']");
    if (botonSubmit) {
      botonSubmit.disabled = true;
      botonSubmit.textContent = "Enviando mensaje...";
    }

    try {
      const respuesta = await fetch(URL_CONTACTOS, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(datos),
      });

      const resultado = await respuesta.json();

      if (!respuesta.ok) {
        const errorMensaje = resultado.error || `Error del servidor (código ${respuesta.status})`;
        throw new Error(errorMensaje);
      }

      // Confirmación exitosa del servidor (HTTP 201 Created)
      alertaContacto(datos.nombre);

      // Notifica a la pestaña del administrador que se registró un nuevo mensaje de contacto.
      try {
        localStorage.setItem("hv_contacto_nuevo", String(Date.now()));
      } catch (errorAlmacenamiento) {
        console.warn("No se pudo notificar a otra pestaña:", errorAlmacenamiento);
      }

      // Limpiar el formulario únicamente después de confirmar que el servidor guardó el registro
      formulario.reset();
    } catch (error) {
      console.error("Error al registrar contacto:", error);
      alertaError(error.message || "No se pudo enviar el mensaje. Inténtalo nuevamente.");
      mostrarMensaje(error.message || "Error al enviar el mensaje.", true);
    } finally {
      if (botonSubmit) {
        botonSubmit.disabled = false;
        botonSubmit.textContent = "Enviar Mensaje";
      }
    }
  });

  // Al editar un campo, se limpia el error de ese campo.
  formulario.addEventListener("input", (evento) => {
    const campo = evento.target;
    if (!campo.name) return;

    const zonaError = formulario.querySelector(`[data-error-para="${campo.name}"]`);
    if (zonaError) {
      zonaError.textContent = "";
    }

    campo.classList.remove("campo-invalido");
    campo.removeAttribute("aria-invalid");
  });
}
