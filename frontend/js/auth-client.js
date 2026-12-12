/**
 * auth-client.js — sesión del navegador (Fase 1).
 *
 * - Guarda el token en localStorage.
 * - Inyecta `Authorization: Bearer ...` en todas las llamadas a /api/.
 * - Si el backend responde 401, avisa a la isla de login.
 * - Consulta /api/config/flags para saber si la autenticación está activa.
 *
 * Se carga ANTES de app.js para que el mapa no dispare peticiones sin token
 * cuando ya hay una sesión guardada.
 */
(function () {
  'use strict';

  const CLAVE = 'fibermap-auth-token';
  const fetchOriginal = window.fetch.bind(window);

  const estado = {
    checking: true,
    required: false,
    authEnabled: true,
    usuario: null,
  };

  const ROLES_ESCRITURA = ['admin', 'ingeniero', 'supervisor', 'tecnico'];

  function rolActual() {
    if (!estado.authEnabled) return 'admin';
    return String((estado.usuario && estado.usuario.rol) || '').toLowerCase() || 'anon';
  }

  function aplicarRol() {
    const rol = rolActual();
    try {
      document.documentElement.dataset.rol = rol;
    } catch (_) {
      /* documento aún no listo */
    }
    emitir('ftth:auth-user', {
      usuario: estado.usuario,
      rol: rol,
      canWrite: ROLES_ESCRITURA.indexOf(rol) !== -1,
    });
  }

  function getToken() {
    try {
      return localStorage.getItem(CLAVE) || '';
    } catch (_) {
      return '';
    }
  }

  function setToken(token) {
    try {
      if (token) localStorage.setItem(CLAVE, token);
      else localStorage.removeItem(CLAVE);
    } catch (_) {
      /* almacenamiento no disponible */
    }
  }

  function clearToken() {
    setToken('');
  }

  function emitir(nombre, detalle) {
    window.dispatchEvent(new CustomEvent(nombre, { detail: detalle || {} }));
  }

  function avisarLogin() {
    estado.checking = false;
    estado.required = true;
    estado.usuario = null;
    window.__FTTH_AUTH_REQUIRED = true;
    aplicarRol();
    emitir('ftth:auth-required', { required: true });
    emitir('ftth:auth-checked', { required: true, auth_enabled: estado.authEnabled });
  }

  function avisarListo() {
    estado.checking = false;
    estado.required = false;
    if (!estado.authEnabled && !estado.usuario) {
      estado.usuario = { username: 'desarrollo', rol: 'admin', nombre: 'Modo desarrollo' };
    }
    window.__FTTH_AUTH_REQUIRED = false;
    aplicarRol();
    emitir('ftth:auth-checked', { required: false, auth_enabled: estado.authEnabled });
  }

  // ── fetch con token ────────────────────────────────────────────────────────
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const token = getToken();
    let opciones = init || {};

    if (token && url.indexOf('/api/') !== -1) {
      const headers = new Headers(
        opciones.headers ||
        (typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined)
      );
      if (!headers.has('Authorization')) {
        headers.set('Authorization', 'Bearer ' + token);
      }
      opciones = Object.assign({}, opciones, { headers });
    }

    return fetchOriginal(input, opciones).then((respuesta) => {
      // El login devuelve 401 con credenciales malas: eso lo maneja el formulario.
      if (
        respuesta.status === 401 &&
        url.indexOf('/api/') !== -1 &&
        url.indexOf('/api/auth/login') === -1
      ) {
        if (url.indexOf('/api/auth/me') !== -1) clearToken();
        avisarLogin();
      }
      return respuesta;
    });
  };

  // ── arranque ───────────────────────────────────────────────────────────────
  async function bootstrap() {
    try {
      const respuesta = await fetchOriginal('/api/config/flags', { cache: 'no-store' });
      if (respuesta.ok) {
        const flags = await respuesta.json();
        estado.authEnabled = flags.auth_enabled !== false;
      }
    } catch (_) {
      // Si no podemos leer flags, asumimos que auth está activo.
      estado.authEnabled = true;
    }

    if (!estado.authEnabled) {
      avisarListo();
      return;
    }

    if (!getToken()) {
      avisarLogin();
      return;
    }

    try {
      const respuesta = await fetchOriginal('/api/auth/me', {
        headers: { Authorization: 'Bearer ' + getToken() },
      });
      if (respuesta.ok) {
        try {
          estado.usuario = await respuesta.json();
        } catch (_) {
          estado.usuario = null;
        }
        avisarListo();
        return;
      }
    } catch (_) {
      /* token inválido o red caída */
    }

    clearToken();
    avisarLogin();
  }

  window.FTTHAuth = {
    getToken,
    setToken,
    clearToken,
    getUser: () => estado.usuario,
    getRol: rolActual,
    canWrite: () => ROLES_ESCRITURA.indexOf(rolActual()) !== -1,
    isChecking: () => estado.checking,
    isRequired: () => estado.required,
    isEnabled: () => estado.authEnabled,
    logout: function () {
      estado.usuario = null;
      clearToken();
      window.location.reload();
    },
  };

  window.__FTTH_AUTH_REQUIRED = true;
  bootstrap();
})();
