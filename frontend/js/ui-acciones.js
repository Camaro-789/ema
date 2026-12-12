/**
 * Acciones del host legacy por delegación de eventos.
 *
 * El HTML ya no usa `onclick` inline: cada control declara `data-action` o
 * `data-cat` y este módulo llama al contrato global correspondiente.
 * No crea UI ni duplica reglas; solo conecta clics con funciones existentes.
 */
(() => {
  const $ = (id) => document.getElementById(id);

  const ocultarCarpetas = () => {
    $("folders-panel")?.classList.add("hidden");
  };

  const acciones = {
    dashboard: () => window.openDashboardModal?.(),
    "dashboard-cerrar": () => window.closeDashboardModal?.(),
    clientes: () => {
      ocultarCarpetas();
      window.FTTHCarpetas?.close?.();
      window.ShadcnIslands?.openClientes?.();
    },
    reportes: () => {
      ocultarCarpetas();
      window.ShadcnIslands?.openReportes?.();
    },
    "personalizacion-colores": () => window.FTTHPersonalizacion?.open?.("colores"),
    "personalizacion-etiquetas": () => window.FTTHPersonalizacion?.open?.("etiquetas"),
    carpetas: () => {
      if (typeof window.FTTHCarpetas?.togglePanel === "function") {
        window.FTTHCarpetas.togglePanel();
      } else {
        $("folders-panel")?.classList.toggle("hidden");
      }
    },
    "toggle-panel-objetos": () => window.togglePanelObjetos?.(),
    "toggle-ilimitado": () => window.toggleIlimitado?.(),
    "guardar-objetos": () => window.guardarObjetosDock?.(),
    "tipos-refrescar": () => window.FTTHTipos?.refrescar?.(),
    "tipos-crear": () => window.FTTHTipos?.showCreateForm?.(),
    "tipos-maximizar": () => window.FTTHTipos?.toggleMaximize?.(),
    "tipos-maximizar-shell": () => window.FTTHTipos?.toggleShellMaximize?.(),
    "tipos-ocultar-form": () => window.FTTHTipos?.hideForm?.(),
    "tipos-cerrar": () => window.FTTHTipos?.closeModal?.(),
    "tipos-guardar": () => window.FTTHTipos?.handleSave?.(),
  };

  document.addEventListener("click", (event) => {
    const objetivo = event.target instanceof Element ? event.target : null;
    if (!objetivo) return;

    const accionEl = objetivo.closest("[data-action]");
    if (accionEl) {
      const accion = acciones[accionEl.dataset.action];
      if (accion) {
        event.preventDefault();
        accion();
      }
      return;
    }

    const catEl = objetivo.closest("#objectGroup [data-cat]");
    if (catEl) {
      event.preventDefault();
      window.elegirObjetoPanel?.(catEl.dataset.cat);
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
