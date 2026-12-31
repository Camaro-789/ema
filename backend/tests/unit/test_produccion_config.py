"""Configuración de producción y evidencias persistentes (Fase E)."""
from pathlib import Path

from app import config


def test_flags_de_produccion_tienen_valores_seguros_por_defecto():
    assert isinstance(config.ES_PRODUCCION, bool)
    assert isinstance(config.MIGRAR_AL_ARRANCAR, bool)
    assert isinstance(config.ASEGURAR_ADMIN_AL_ARRANCAR, bool)
    assert isinstance(config.REPORTES_SCHEDULER_ENABLED, bool)
    assert config.REPORTES_SCHEDULER_ENABLED is True  # worker dedicado lo apaga
    assert config.EVIDENCIAS_DIR == "" or isinstance(config.EVIDENCIAS_DIR, str)


def test_carpeta_evidencias_respeta_la_variable(tmp_path, monkeypatch):
    from app.api.operaciones import _carpeta_evidencias

    monkeypatch.setattr(config, "EVIDENCIAS_DIR", str(tmp_path))
    ruta = _carpeta_evidencias(42)
    assert ruta == Path(tmp_path) / "42"
    assert ruta.is_dir()


def test_archivos_de_despliegue_existen():
    raiz = Path(__file__).resolve().parents[3]
    for relativo in (
        "deploy/docker-compose.prod.yml",
        "deploy/Caddyfile",
        "deploy/.env.prod.example",
        "backend/docker-entrypoint.sh",
        "backend/scripts/init_prod.py",
        "backend/scripts/worker_reportes.py",
        "deploy/docker-compose.dev.yml",
        "deploy/martin.yaml",
        "backend/migrations/versions/0021_postgis_geom.py",
        "docs/arquitectura/POSTGIS_Y_TILES.md",
    ):
        assert (raiz / relativo).exists(), f"Falta {relativo}"
