// Aqui se revisan los datos y no modifican el HTML.

// El nombre debe tener al menos 3 caracteres, sin contar espacios al inicio/final.
export function esNombreValido(nombre) {
  return nombre.trim().length >= 3;
}

// Comprueba que el correo tenga un formato básico válido.
export function esEmailValido(email) {
  return /^\S+@\S+\.\S+$/.test(email.trim());
}

// El mensaje no puede estar vacío y debe tener al menos 10 caracteres.
export function esMensajeValido(mensaje) {
  return mensaje.trim().length >= 10;
}

// Valida que el asunto pertenezca a la lista de opciones permitidas en el formulario.
export function esAsuntoValido(asunto) {
  const asuntosValidos = ["express", "caminata", "premium", "otro"];
  return Boolean(asunto && asuntosValidos.includes(asunto.trim()));
}

// Revisa los datos del formulario de contacto (nombre, email, asunto y mensaje)
// y devuelve un objeto asociativo con los errores identificados en el cliente.
export function validarContacto(datos) {
  const errores = {};

  if (!esNombreValido(datos.nombre || "")) {
    errores.nombre = "Escribe tu nombre (mínimo 3 caracteres).";
  }

  if (!esEmailValido(datos.email || "")) {
    errores.email = "Escribe un correo electrónico válido.";
  }

  if (!esAsuntoValido(datos.asunto || "")) {
    errores.asunto = "Selecciona un asunto o paquete de interés válido.";
  }

  if (!esMensajeValido(datos.mensaje || "")) {
    errores.mensaje = "Escribe un mensaje de al menos 10 caracteres.";
  }

  return errores;
}
