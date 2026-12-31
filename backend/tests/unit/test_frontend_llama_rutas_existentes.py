"""
test_frontend_llama_rutas_existentes.py
Prueba de guardia: extrae las rutas /api/... llamadas por los archivos JS
del frontend y verifica que coincidan con las rutas registradas en OpenAPI.
"""
import re
from pathlib import Path
from app.main import app

FRONTEND_DIR = Path(__file__).resolve().parents[3] / "frontend"

def normalizar_ruta_frontend(raw_path: str) -> str:
    # Quitar query string
    path = raw_path.split("?")[0].strip()
    # Reemplazar interpolaciones JS tipo ${elemId}, ${current.id}, ${id} por {param}
    norm = re.sub(r"\$\{[^}]+\}", "{param}", path)
    return norm

def ruta_coincide_con_openapi(norm_path: str, openapi_paths: set) -> bool:
    if norm_path in openapi_paths:
        return True
    
    tokens = [t for t in norm_path.split("/") if t]
    for op in openapi_paths:
        op_tokens = [t for t in op.split("/") if t]
        if len(tokens) == len(op_tokens):
            match = True
            for ct, ot in zip(tokens, op_tokens):
                if ot.startswith("{") and ot.endswith("}"):
                    continue
                if ct == "{param}":
                    continue
                if ct != ot:
                    match = False
                    break
            if match:
                return True
        # Casos de prefijos dinámicos tipo /api/tipos/ concatenados en runtime
        if op.startswith(norm_path) and norm_path != "/api":
            return True
    return False

def test_rutas_frontend_coinciden_con_openapi():
    openapi_paths = set(app.openapi().get("paths", {}).keys())
    assert len(openapi_paths) == 127, f"Se esperaban 127 rutas OpenAPI, se encontraron {len(openapi_paths)}"

    api_pattern = re.compile(r'[`\'"](/api(?:/|\b)[^`\'"<\s\)]*)[`\'"]')
    
    errores = []
    
    for js_file in FRONTEND_DIR.rglob("*.js"):
        # Ignorar archivos en referencia, node_modules y dist compilado
        if any(part in ("referencia", "node_modules", "dist") for part in js_file.parts):
            continue
        try:
            content = js_file.read_text(encoding="utf-8", errors="ignore")
        except Exception:
            continue
            
        for match in api_pattern.finditer(content):
            raw_url = match.group(1).strip()
            norm = normalizar_ruta_frontend(raw_url)

            if not ruta_coincide_con_openapi(norm, openapi_paths):
                errores.append(f"{js_file.name} -> {raw_url} (normalizado: {norm})")

    assert not errores, f"Rutas llamadas por el frontend que no existen en OpenAPI:\n" + "\n".join(errores)
