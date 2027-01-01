"""El rol se refleja en la UI (Fase C)."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]


def test_auth_client_expone_rol_y_permiso():
    texto = (RAIZ / "frontend" / "src" / "lib" / "auth" / "session.ts").read_text(encoding="utf-8")
    assert not (RAIZ / "frontend" / "js" / "auth-client.js").exists()
    assert "canWrite" in texto
    assert "getRol" in texto
    assert "getUser" in texto
    assert "subscribe" in texto
    assert "document.documentElement.dataset.rol" in texto
    assert "ROLES_ESCRITURA" in texto


def test_acciones_bloquean_escritura():
    texto = (RAIZ / "frontend" / "src" / "islands" / "LayersIsland.tsx").read_text(encoding="utf-8")
    assert "authSession.canWrite" in texto
    assert "requireEditing" in texto and "requireOrganize" in texto
    index = (RAIZ / "frontend" / "index.html").read_text(encoding="utf-8")
    assert "ui-acciones.js" not in index


def test_isla_tipos_oculta_acciones_sin_permiso():
    texto = (RAIZ / "frontend" / "src" / "islands" / "TiposCatalogIsland.tsx").read_text(encoding="utf-8")
    assert "puedeEscribir" in texto
    assert "Solo lectura" in texto
    assert "useCanWrite" in texto


def test_islas_principales_usan_el_hook():
    for nombre in ("TiposCatalogIsland", "ClientesIsland", "OperacionesIsland",
                   "OltIsland", "ReportesIsland", "ImportarRedIsland",
                   "ProjectManagerIsland", "CatalogoInsumosIsland"):
        texto = (RAIZ / "frontend" / "src" / "islands" / f"{nombre}.tsx").read_text(encoding="utf-8")
        assert "useCanWrite" in texto, f"{nombre} no usa useCanWrite"
    hook = (RAIZ / "frontend" / "src" / "islands" / "useCanWrite.ts").read_text(encoding="utf-8")
    assert "authSession" in hook or "useCanWriteFromSession" in hook


def test_dock_de_objetos_oculto_en_lectura():
    texto = (RAIZ / "frontend" / "public" / "css" / "style.css").read_text(encoding="utf-8")
    assert 'html[data-rol="lectura"] #object-dock-mount' in texto
