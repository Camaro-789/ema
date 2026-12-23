/**
 * Controlador unico de la barra lateral izquierda (rail).
 *
 * Reglas de interaccion (una sola para todos los accesos):
 *  - Los accesos directos (Dashboard, Clientes, Reportes, Operaciones, OLT/ONT)
 *    ejecutan su accion con clic y muestran tooltip al pasar el cursor o al
 *    recibir foco por teclado.
 *  - Los accesos con submenu (Tipos, Personalizacion, Capas) despliegan su
 *    flyout con hover-intent (pequeno retardo para evitar aperturas
 *    accidentales) o con clic; nunca abren modulos por hover. El clic sobre
 *    una vista previa abierta por hover la fija; otro clic, un clic fuera,
 *    Escape o elegir una opcion la cierran.
 *  - Solo hay un flyout abierto a la vez y el estado activo (.active) refleja
 *    los modulos abiertos y el panel de Capas visible.
 *  - Teclado: flechas para recorrer el rail, Enter/Espacio para activar,
 *    flecha derecha para entrar al flyout, Escape para cerrar y devolver foco.
 */
(() => {
  const sidebar = document.getElementById("sidebar-navy");
  if (!sidebar) return;

  const abiertos = new Set();
  const RETARDO_APERTURA_HOVER = 140;
  const RETARDO_CIERRE_HOVER = 220;
  let temporizadorApertura = null;
  let temporizadorCierre = null;
  // Origen del flyout abierto: "hover" (preview), "click", "keyboard" o "api".
  let origenApertura = null;

  const railItems = () => Array.from(sidebar.querySelectorAll(".oz-rail-item"));
  const flyoutItems = () => Array.from(sidebar.querySelectorAll(".oz-rail-item[data-rail-flyout]"));
  const triggerOf = (item) => item.querySelector(".oz-rail-trigger") || item;
  const openFlyoutItems = () => flyoutItems().filter((item) => item.classList.contains("open"));
  const triggers = () => railItems().map((item) => triggerOf(item)).filter(Boolean);

  function cancelarTemporizadorApertura() {
    if (temporizadorApertura) {
      clearTimeout(temporizadorApertura);
      temporizadorApertura = null;
    }
  }

  function cancelarTemporizadorCierre() {
    if (temporizadorCierre) {
      clearTimeout(temporizadorCierre);
      temporizadorCierre = null;
    }
  }

  function setExpanded(item, open) {
    item.classList.toggle("open", open);
    const trigger = triggerOf(item);
    if (trigger && trigger.setAttribute) {
      trigger.setAttribute("aria-expanded", open ? "true" : "false");
    }
  }

  function closeFlyouts(options) {
    const opts = options || {};
    cancelarTemporizadorApertura();
    cancelarTemporizadorCierre();
    origenApertura = null;
    const previos = openFlyoutItems();
    if (!previos.length) return false;
    previos.forEach((item) => setExpanded(item, false));
    sidebar.classList.remove("rail-flyout-open");
    if (opts.restoreFocus) {
      const trigger = triggerOf(previos[previos.length - 1]);
      if (trigger && trigger.focus) trigger.focus();
    }
    return true;
  }

  function openFlyout(item, options) {
    const opts = options || {};
    if (!item || !item.hasAttribute("data-rail-flyout")) return;
    cancelarTemporizadorApertura();
    cancelarTemporizadorCierre();
    closeFlyouts();
    setExpanded(item, true);
    origenApertura = opts.origen || "click";
    sidebar.classList.add("rail-flyout-open");
    if (opts.focusFirst) {
      const first = item.querySelector(".oz-flyout-panel .oz-flyout-link");
      if (first && first.focus) first.focus();
    }
  }

  function toggleFlyout(item, origen) {
    const modo = origen || "click";
    if (item.classList.contains("open")) {
      // Si el flyout se abrio como vista previa por hover, el primer clic lo
      // fija (no lo cierra); un segundo clic si lo cierra.
      if (modo === "click" && origenApertura === "hover") {
        cancelarTemporizadorApertura();
        cancelarTemporizadorCierre();
        origenApertura = "click";
        return;
      }
      closeFlyouts();
    } else {
      openFlyout(item, { origen: modo });
    }
  }

  // ── Hover-intent: abre el flyout al pasar el cursor y da margen para
  //    entrar al panel antes de cerrarlo. No aplica a modulos directos. ────
  function programarAperturaHover(item) {
    cancelarTemporizadorCierre();
    if (item.classList.contains("open")) return;
    cancelarTemporizadorApertura();
    temporizadorApertura = setTimeout(() => {
      temporizadorApertura = null;
      if (item.matches(":hover")) openFlyout(item, { origen: "hover" });
    }, RETARDO_APERTURA_HOVER);
  }

  function programarCierreHover() {
    if (origenApertura !== "hover") return;
    cancelarTemporizadorApertura();
    cancelarTemporizadorCierre();
    temporizadorCierre = setTimeout(() => {
      temporizadorCierre = null;
      if (origenApertura !== "hover") return;
      const abierto = openFlyoutItems()[0];
      if (abierto && abierto.matches(":hover")) return;
      closeFlyouts();
    }, RETARDO_CIERRE_HOVER);
  }

  // ── Clics: un unico camino para rail, flyouts y cierre ──────────────────
  sidebar.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const option = target.closest(".oz-flyout-link");
    if (option && sidebar.contains(option)) {
      // La accion de la opcion sigue su curso (data-action / delegado de
      // Tipos); aqui solo cerramos el despliegue.
      closeFlyouts({ restoreFocus: true });
      return;
    }

    const item = target.closest(".oz-rail-item");
    if (!item || !sidebar.contains(item)) return;

    if (item.hasAttribute("data-rail-flyout")) {
      if (target.closest(".oz-flyout-panel")) return;
      event.preventDefault();
      event.stopPropagation();
      toggleFlyout(item, "click");
      return;
    }

    // Acceso directo: cierra despliegues y deja que la accion del modulo
    // (data-action) se ejecute normalmente.
    closeFlyouts();
  });

  // Clic fuera del rail: cierra cualquier despliegue.
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (!openFlyoutItems().length) return;
      const target = event.target instanceof Node ? event.target : null;
      if (target && sidebar.contains(target)) return;
      closeFlyouts();
    },
    true
  );

  // Escape cierra el flyout y devuelve el foco al boton que lo abrio.
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape") return;
      if (!openFlyoutItems().length) return;
      event.preventDefault();
      event.stopPropagation();
      closeFlyouts({ restoreFocus: true });
    },
    true
  );

  // ── Teclado: navegacion del rail y de las opciones del flyout ───────────
  sidebar.addEventListener("keydown", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const link = target.closest(".oz-flyout-link");
    if (link && sidebar.contains(link)) {
      const panel = link.closest(".oz-flyout-panel");
      if (!panel) return;
      const links = Array.from(panel.querySelectorAll(".oz-flyout-link"));
      const index = links.indexOf(link);
      if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End") {
        event.preventDefault();
        let next = index;
        if (event.key === "Home") next = 0;
        else if (event.key === "End") next = links.length - 1;
        else if (event.key === "ArrowDown") next = (index + 1) % links.length;
        else next = (index - 1 + links.length) % links.length;
        if (links[next]) links[next].focus();
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        const item = link.closest(".oz-rail-item");
        if (item) {
          closeFlyouts();
          const trigger = triggerOf(item);
          if (trigger && trigger.focus) trigger.focus();
        }
      }
      return;
    }

    const trigger = target.closest(".oz-rail-trigger, button.oz-rail-item");
    if (!trigger || !sidebar.contains(trigger)) return;
    const todos = triggers();
    const index = todos.indexOf(trigger);
    if (index < 0) return;

    if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End") {
      const item = trigger.closest(".oz-rail-item");
      if (event.key === "ArrowDown" && item && item.classList.contains("open")) {
        const first = item.querySelector(".oz-flyout-panel .oz-flyout-link");
        if (first) {
          event.preventDefault();
          first.focus();
          return;
        }
      }
      event.preventDefault();
      let next = index;
      if (event.key === "Home") next = 0;
      else if (event.key === "End") next = todos.length - 1;
      else if (event.key === "ArrowDown") next = (index + 1) % todos.length;
      else next = (index - 1 + todos.length) % todos.length;
      if (todos[next]) todos[next].focus();
      return;
    }

    const item = trigger.closest(".oz-rail-item");
    if (item && item.hasAttribute("data-rail-flyout") && event.key === "ArrowRight") {
      event.preventDefault();
      openFlyout(item, { focusFirst: true, origen: "keyboard" });
    }
  });

  // ── Tooltip junto a la altura real del icono ────────────────────────────
  function colocarTooltip(item) {
    const tip = item && item.querySelector(".oz-simple-tooltip");
    if (!tip) return;
    const rect = item.getBoundingClientRect();
    const base = sidebar.getBoundingClientRect();
    tip.style.top = Math.round(rect.top - base.top + 4) + "px";
  }

  sidebar.addEventListener("pointerover", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const item = target ? target.closest(".oz-rail-item") : null;
    if (!item || !sidebar.contains(item)) return;
    colocarTooltip(item);
    if (event.pointerType === "touch") return;
    const desde = event.relatedTarget instanceof Node ? event.relatedTarget : null;
    if (desde && item.contains(desde)) return;
    if (item.hasAttribute("data-rail-flyout")) {
      programarAperturaHover(item);
    } else {
      // Pasar a un acceso directo cierra la vista previa pendiente.
      cancelarTemporizadorApertura();
      programarCierreHover();
    }
  });

  sidebar.addEventListener("pointerout", (event) => {
    if (event.pointerType === "touch") return;
    const target = event.target instanceof Element ? event.target : null;
    const item = target ? target.closest(".oz-rail-item") : null;
    if (!item || !sidebar.contains(item)) return;
    const hacia = event.relatedTarget instanceof Node ? event.relatedTarget : null;
    if (hacia && item.contains(hacia)) return;
    if (item.hasAttribute("data-rail-flyout")) {
      cancelarTemporizadorApertura();
      programarCierreHover();
    }
  });

  sidebar.addEventListener("focusin", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const item = target ? target.closest(".oz-rail-item") : null;
    if (item) colocarTooltip(item);
  });

  // ── Estado activo: modulos abiertos + panel de Capas visible ────────────
  function capasVisible() {
    const panel = document.getElementById("folders-panel");
    if (!panel) return false;
    if (panel.classList.contains("hidden")) return false;
    if (panel.style.display === "none") return false;
    try {
      return window.getComputedStyle(panel).display !== "none";
    } catch (_) {
      return true;
    }
  }

  function itemActivo(item) {
    if (item.getAttribute("data-rail-activo") === "true") return true;
    const key = item.getAttribute("data-rail");
    if (!key) return false;
    if (abiertos.has(key)) return true;
    if (key === "capas") return capasVisible();
    return false;
  }

  function syncActive() {
    railItems().forEach((item) => {
      const activo = itemActivo(item);
      item.classList.toggle("active", activo);
      const trigger = triggerOf(item);
      if (!trigger) return;
      if (activo) trigger.setAttribute("aria-current", "page");
      else trigger.removeAttribute("aria-current");
    });
  }

  function setOpenModules(keys) {
    abiertos.clear();
    (Array.isArray(keys) ? keys : []).forEach((key) => {
      if (key) abiertos.add(String(key));
    });
    syncActive();
  }

  // El panel de Capas puede abrirse/cerrarse desde varias islas o acciones.
  const foldersPanel = document.getElementById("folders-panel");
  if (foldersPanel && typeof MutationObserver !== "undefined") {
    const observer = new MutationObserver(() => syncActive());
    observer.observe(foldersPanel, { attributes: true, attributeFilter: ["class", "style"] });
  }

  window.FTTHSidebar = {
    ready: true,
    setOpenModules,
    refresh: syncActive,
    closeFlyouts,
    openFlyout(key) {
      const item = flyoutItems().find(
        (el) => el.getAttribute("data-rail-flyout") === key || el.id === key
      );
      if (item) openFlyout(item);
    },
    isFlyoutOpen(key) {
      return openFlyoutItems().some(
        (el) => el.getAttribute("data-rail-flyout") === key || el.id === key
      );
    },
  };

  syncActive();
})();
