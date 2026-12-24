/**
 * Acciones del host legacy por delegación de eventos.
 *
 * La barra lateral (rail izquierdo), la barra superior y el panel derecho ya
 * son islas React con handlers propios; este archivo solo conserva acciones de
 * compatibilidad de pantallas legacy que aún declaran `data-action`.
 */
(() => {
  const acciones = {
    "dashboard-cerrar": () => window.closeDashboardModal?.(),
    "tipos-refrescar": () => window.FTTHTipos?.refrescar?.(),
    "tipos-crear": () => window.FTTHTipos?.showCreateForm?.(),
    "tipos-maximizar": () => window.FTTHTipos?.toggleMaximize?.(),
    "tipos-maximizar-shell": () => window.FTTHTipos?.toggleShellMaximize?.(),
    "tipos-ocultar-form": () => window.FTTHTipos?.hideForm?.(),
    "tipos-cerrar": () => window.FTTHTipos?.closeModal?.(),
    "tipos-guardar": () => window.FTTHTipos?.handleSave?.(),
  };

  // Acciones que modifican datos: bloqueadas para el rol de solo lectura.
  const SOLO_ESCRITURA = new Set(["tipos-crear", "tipos-guardar"]);

  const puedeEscribir = () =>
    typeof window.FTTHAuth?.canWrite === "function" ? window.FTTHAuth.canWrite() : true;

  const avisarSoloLectura = () => {
    const toast = window.FTTHTipos?.showToast;
    if (typeof toast === "function") toast("Tu rol es de solo lectura.", "info");
  };

  document.addEventListener("click", (event) => {
    const objetivo = event.target instanceof Element ? event.target : null;
    if (!objetivo) return;

    const accionEl = objetivo.closest("[data-action]");
    if (accionEl) {
      const accion = acciones[accionEl.dataset.action];
      if (accion) {
        event.preventDefault();
        if (SOLO_ESCRITURA.has(accionEl.dataset.action) && !puedeEscribir()) {
          avisarSoloLectura();
          return;
        }
        accion();
      }
      return;
    }

    const etiquetaEl = objetivo.closest("[data-etiqueta-id]");
    if (etiquetaEl) {
      event.preventDefault();
      window.eliminarEtiquetaModal?.(
        Number(etiquetaEl.dataset.etiquetaId),
        etiquetaEl.dataset.etiquetaNombre || "",
      );
    }
  });
})();
