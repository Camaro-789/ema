"""Contrato de adaptadores OLT/ONT (Fase D).

La app no habla SNMP/CLI directamente: cada fabricante implementa `OltAdapter` y
se registra en `ADAPTADORES`. Hoy existe el adaptador `simulado`, que permite
probar todo el flujo (inventario, alarmas y aprovisionamiento) sin equipo real.
Para producción se agrega Huawei/ZTE/Nokia/Fiberhome con sus credenciales.
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any, Dict, List

import httpx


@dataclass
class OltSnapshot:
    onus: List[Dict[str, Any]] = field(default_factory=list)
    alarmas: List[Dict[str, Any]] = field(default_factory=list)


class OltAdapter(ABC):
    nombre: str = "base"

    @abstractmethod
    def sincronizar(self, elemento: Any, config: Dict[str, Any] | None = None) -> OltSnapshot:
        """Devuelve el inventario y las alarmas actuales de la OLT."""

    def aprovisionar(self, elemento: Any, datos: Dict[str, Any]) -> Dict[str, Any]:
        """Crea una ONU en la OLT. Por defecto devuelve la intención de alta."""
        return {
            "serial": datos.get("serial"),
            "mac": datos.get("mac"),
            "modelo": datos.get("modelo"),
            "puerto_pon": datos.get("puerto_pon"),
            "estado": "provisionando",
        }


class SimuladoOltAdapter(OltAdapter):
    """Genera un inventario determinista para pruebas y demostraciones."""

    nombre = "simulado"

    def sincronizar(self, elemento: Any, config: Dict[str, Any] | None = None) -> OltSnapshot:
        config = config or {}
        cantidad = max(1, min(64, int(config.get("onus") or 4)))
        base = int(getattr(elemento, "id", 1) or 1)
        prefijo = str(config.get("prefijo") or f"SIM{base}")
        onus = []
        for i in range(1, cantidad + 1):
            estado = "activo"
            potencia = -18.5 - i * 0.3
            if cantidad >= 3 and i == cantidad - 1:
                estado = "degradado"
                potencia = -27.8
            if cantidad >= 4 and i == cantidad:
                estado = "offline"
                potencia = None
            onus.append({
                "serial": f"{prefijo}-{i:04d}",
                "mac": f"AA:BB:CC:{base:02X}:{i:02X}:01",
                "modelo": str(config.get("modelo") or "ONU Simulada"),
                "estado": estado,
                "potencia_dbm": potencia,
                "puerto_pon": f"PON {(i - 1) % 8 + 1}",
            })

        alarmas = []
        for onu in onus:
            if onu["estado"] == "degradado":
                alarmas.append({
                    "tipo": "potencia_baja",
                    "severidad": "aviso",
                    "mensaje": f"Potencia baja en {onu['serial']} ({onu['potencia_dbm']} dBm)",
                })
            elif onu["estado"] == "offline":
                alarmas.append({
                    "tipo": "onu_offline",
                    "severidad": "critica",
                    "mensaje": f"ONU sin señal: {onu['serial']}",
                })
        if config.get("alarma_extra"):
            alarmas.append({
                "tipo": "alarma_manual",
                "severidad": "aviso",
                "mensaje": str(config["alarma_extra"]),
            })
        return OltSnapshot(onus=onus, alarmas=alarmas)


class NoConfiguradoOltAdapter(OltAdapter):
    nombre = "no_configurado"

    def sincronizar(self, elemento: Any, config: Dict[str, Any] | None = None) -> OltSnapshot:
        raise ValueError(
            "Este fabricante no tiene adaptador configurado. "
            "Usa 'simulado' o agrega credenciales y un adaptador real."
        )


class HttpOltAdapter(OltAdapter):
    """Adaptador genérico para OLTs con API REST/JSON.

    Configuración esperada en `config`:
      base_url, onus_url, alarmas_url, token, timeout
    Respuestas aceptadas: lista JSON o `{"onus": [...]}` / `{"alarmas": [...]}`.
    Cada fabricante puede reutilizar esto o implementar su propio `OltAdapter`.
    """

    nombre = "http"

    def __init__(self, transport: httpx.BaseTransport | None = None):
        self.transport = transport

    def _get(self, url: str, token: str | None, timeout: float) -> Any:
        headers = {"Accept": "application/json"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        with httpx.Client(timeout=timeout, transport=self.transport) as cliente:
            respuesta = cliente.get(url, headers=headers)
            respuesta.raise_for_status()
            return respuesta.json()

    def _lista(self, data: Any, clave: str) -> List[dict]:
        if isinstance(data, list):
            return [x for x in data if isinstance(x, dict)]
        if isinstance(data, dict):
            valor = data.get(clave) or data.get("data") or data.get("items") or []
            if isinstance(valor, list):
                return [x for x in valor if isinstance(x, dict)]
        return []

    def sincronizar(self, elemento: Any, config: Dict[str, Any] | None = None) -> OltSnapshot:
        config = config or {}
        base = str(config.get("base_url") or "").rstrip("/")
        if not base:
            raise ValueError("El adaptador HTTP requiere config.base_url.")
        token = config.get("token")
        timeout = float(config.get("timeout") or 10)
        onus_url = str(config.get("onus_url") or f"{base}/onus")
        alarmas_url = str(config.get("alarmas_url") or f"{base}/alarmas")
        try:
            onus_raw = self._lista(self._get(onus_url, token, timeout), "onus")
            alarmas_raw = self._lista(self._get(alarmas_url, token, timeout), "alarmas")
        except httpx.HTTPError as exc:
            raise ValueError(f"No se pudo consultar la OLT HTTP: {exc}") from exc

        onus = []
        for x in onus_raw:
            onus.append({
                "serial": x.get("serial") or x.get("serial_number") or x.get("sn"),
                "mac": x.get("mac") or x.get("mac_address"),
                "modelo": x.get("modelo") or x.get("model") or x.get("modelo_onu"),
                "estado": str(x.get("estado") or x.get("status") or "activo").lower(),
                "potencia_dbm": x.get("potencia_dbm", x.get("rx_power", x.get("power_dbm"))),
                "puerto_pon": x.get("puerto_pon") or x.get("pon_port") or x.get("port"),
            })
        alarmas = []
        for x in alarmas_raw:
            alarmas.append({
                "tipo": x.get("tipo") or x.get("type") or "general",
                "severidad": str(x.get("severidad") or x.get("severity") or "aviso").lower(),
                "mensaje": x.get("mensaje") or x.get("message") or "Alarma de OLT",
            })
        return OltSnapshot(onus=onus, alarmas=alarmas)


ADAPTADORES: Dict[str, OltAdapter] = {
    "simulado": SimuladoOltAdapter(),
    "http": HttpOltAdapter(),
}
FABRICANTES_PENDIENTES = ("huawei", "zte", "nokia", "fiberhome")


def obtener_adaptador(nombre: str | None) -> OltAdapter:
    clave = (nombre or "simulado").strip().lower()
    if clave in ADAPTADORES:
        return ADAPTADORES[clave]
    return NoConfiguradoOltAdapter()
