export interface RailApi {
  setOpenModules: (keys: string[]) => void
  refresh: () => void
  closeFlyouts: (options?: { restoreFocus?: boolean }) => boolean
  openFlyout: (key: string) => void
  isFlyoutOpen: (key: string) => boolean
}

let railApi: RailApi | null = null

export const railController: RailApi = {
  setOpenModules: (keys) => railApi?.setOpenModules(keys),
  refresh: () => railApi?.refresh(),
  closeFlyouts: (options) => railApi?.closeFlyouts(options) ?? false,
  openFlyout: (key) => railApi?.openFlyout(key),
  isFlyoutOpen: (key) => railApi?.isFlyoutOpen(key) ?? false,
}

export function installRailController(): void {
  const sidebarEl = document.getElementById("sidebar-navy");
  if (!sidebarEl) return;
  const sidebar = sidebarEl;

  const abiertos = new Set<string>();
  const RETARDO_APERTURA_HOVER = 140;
  const RETARDO_CIERRE_HOVER = 220;
  let temporizadorApertura: ReturnType<typeof setTimeout> | null = null;
  let temporizadorCierre: ReturnType<typeof setTimeout> | null = null;
  // Origen del flyout abierto: "hover" (preview), "click", "keyboard" o "api".
  let origenApertura: string | null = null;

  const railItems = (): HTMLElement[] => Array.from(sidebar.querySelectorAll<HTMLElement>(".oz-rail-item"));
  const flyoutItems = (): HTMLElement[] => Array.from(sidebar.querySelectorAll<HTMLElement>(".oz-rail-item[data-rail-flyout]"));
  const triggerOf = (item: HTMLElement): HTMLElement => item.querySelector<HTMLElement>(".oz-rail-trigger") || item;
  const openFlyoutItems = (): HTMLElement[] => flyoutItems().filter((item) => item.classList.contains("open"));
  const triggers = (): HTMLElement[] => railItems().map((item) => triggerOf(item)).filter(Boolean);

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

  function setExpanded(item: HTMLElement, open: boolean): void {
    item.classList.toggle("open", open);
    const trigger = triggerOf(item);
    if (trigger && trigger.setAttribute) {
      trigger.setAttribute("aria-expanded", open ? "true" : "false");
    }
  }

  function closeFlyouts(options: { restoreFocus?: boolean } = {}): boolean {
    const opts = options;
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

  function openFlyout(item: HTMLElement, options: { origen?: string; focusFirst?: boolean } = {}): void {
    const opts = options;
    if (!item || !item.hasAttribute("data-rail-flyout")) return;
    cancelarTemporizadorApertura();
    cancelarTemporizadorCierre();
    closeFlyouts();
    setExpanded(item, true);
    origenApertura = opts.origen || "click";
    sidebar.classList.add("rail-flyout-open");
    if (opts.focusFirst) {
      const first = item.querySelector<HTMLElement>(".oz-flyout-panel .oz-flyout-link");
      if (first) first.focus();
    }
  }

  function toggleFlyout(item: HTMLElement, origen: string): void {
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
  function programarAperturaHover(item: HTMLElement): void {
    cancelarTemporizadorCierre();
    if (item.classList.contains("open")) return;
    cancelarTemporizadorApertura();
    temporizadorApertura = setTimeout(() => {
      temporizadorApertura = null;
      if (item.matches(":hover")) openFlyout(item, { origen: "hover" });
    }, RETARDO_APERTURA_HOVER);
  }

  function programarCierreHover(): void {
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

    const option = target.closest<HTMLElement>(".oz-flyout-link");
    if (option && sidebar.contains(option)) {
      // La accion de la opcion sigue su curso (data-action / delegado de
      // Tipos); aqui solo cerramos el despliegue.
      closeFlyouts({ restoreFocus: true });
      return;
    }

    const item = target.closest<HTMLElement>(".oz-rail-item");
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

    const link = target.closest<HTMLElement>(".oz-flyout-link");
    if (link && sidebar.contains(link)) {
      const panel = link.closest(".oz-flyout-panel");
      if (!panel) return;
      const links = Array.from(panel.querySelectorAll<HTMLElement>(".oz-flyout-link"));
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
        const item = link.closest<HTMLElement>(".oz-rail-item");
        if (item) {
          closeFlyouts();
          const trigger = triggerOf(item);
          if (trigger && trigger.focus) trigger.focus();
        }
      }
      return;
    }

    const trigger = target.closest<HTMLElement>(".oz-rail-trigger, button.oz-rail-item");
    if (!trigger || !sidebar.contains(trigger)) return;
    const todos = triggers();
    const index = todos.indexOf(trigger);
    if (index < 0) return;

    if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End") {
      const item = trigger.closest<HTMLElement>(".oz-rail-item");
      if (event.key === "ArrowDown" && item && item.classList.contains("open")) {
        const first = item.querySelector<HTMLElement>(".oz-flyout-panel .oz-flyout-link");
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

    const item = trigger.closest<HTMLElement>(".oz-rail-item");
    if (item && item.hasAttribute("data-rail-flyout") && event.key === "ArrowRight") {
      event.preventDefault();
      openFlyout(item, { focusFirst: true, origen: "keyboard" });
    }
  });

  // ── Tooltip junto a la altura real del icono ────────────────────────────
  function colocarTooltip(item: HTMLElement): void {
    const tip = item && item.querySelector<HTMLElement>(".oz-simple-tooltip");
    if (!tip) return;
    const rect = item.getBoundingClientRect();
    const base = sidebar.getBoundingClientRect();
    tip.style.top = Math.round(rect.top - base.top + 4) + "px";
  }

  sidebar.addEventListener("pointerover", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const item = target ? target.closest<HTMLElement>(".oz-rail-item") : null;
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
    const item = target ? target.closest<HTMLElement>(".oz-rail-item") : null;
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
    const item = target ? target.closest<HTMLElement>(".oz-rail-item") : null;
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

  function itemActivo(item: HTMLElement): boolean {
    if (item.getAttribute("data-rail-activo") === "true") return true;
    const key = item.getAttribute("data-rail");
    if (!key) return false;
    if (abiertos.has(key)) return true;
    if (key === "capas") return capasVisible();
    return false;
  }

  function syncActive(): void {
    railItems().forEach((item) => {
      const activo = itemActivo(item);
      item.classList.toggle("active", activo);
      const trigger = triggerOf(item);
      if (!trigger) return;
      if (activo) trigger.setAttribute("aria-current", "page");
      else trigger.removeAttribute("aria-current");
    });
  }

  function setOpenModules(keys: string[]): void {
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

  railApi = {
    setOpenModules,
    refresh: syncActive,
    closeFlyouts,
    openFlyout(key: string) {
      const item = flyoutItems().find(
        (el) => el.getAttribute("data-rail-flyout") === key || el.id === key
      );
      if (item) openFlyout(item);
    },
    isFlyoutOpen(key: string) {
      return openFlyoutItems().some(
        (el) => el.getAttribute("data-rail-flyout") === key || el.id === key
      );
    },
  };

  syncActive();
}
