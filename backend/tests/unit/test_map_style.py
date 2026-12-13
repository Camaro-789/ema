"""El estilo del mapa mantiene el satélite vivo y es JSON válido."""
import json
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]
ESTILO = RAIZ / "frontend" / "map-style.json"


def test_estilo_mapa_valido_y_satelite_vivo():
    datos = json.loads(ESTILO.read_text(encoding="utf-8"))
    assert datos["version"] == 8
    assert "satellite" in datos["sources"]

    capa = next(l for l in datos["layers"] if l["id"] == "satellite-tiles")
    paint = capa["paint"]
    assert paint.get("raster-saturation", 0) > 0
    assert paint.get("raster-contrast", 0) > 0
