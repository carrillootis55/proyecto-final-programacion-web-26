// Carga SweetAlert2 de forma segura. Si el archivo no se puede cargar (ruta, hosting, bloqueo),
// los módulos que lo usan NO se rompen: se muestran alert()/confirm() nativos y se avisa en consola.
let Swal;
try {
  ({ default: Swal } = await import("../lib/sweetalert2/dist/sweetalert2.esm.all.js"));
} catch (error) {
  console.error("No se pudo cargar SweetAlert2 (revisa lib/sweetalert2/dist en el servidor):", error);
  Swal = {
    fire(opciones = {}) {
      const texto = [opciones.title, opciones.text].filter(Boolean).join("\n\n");
      if (opciones.showCancelButton) {
        return Promise.resolve({ isConfirmed: window.confirm(texto), isDismissed: false });
      }
      if (texto && !opciones.timer) window.alert(texto);
      return Promise.resolve({ isConfirmed: true, isDismissed: false });
    },
  };
}
export default Swal;
