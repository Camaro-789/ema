"""
prueba_plantilla_v25.py â€” La plantilla visual NO se toca (regla R1).

`frontend/pop_gestor_v25.html` es la referencia visual y de comportamiento del
mÃ³dulo nativo. Se lee, nunca se edita. Esta prueba falla si cambia un solo byte.

Uso (desde backend/):
    python scripts/prueba_plantilla_v25.py

Salida: cÃ³digo 0 si el SHA256 coincide; 1 si cambiÃ³ (y explica quÃ© hacer).
"""
import hashlib
import os
import sys

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

SHA256_ESPERADO = "15793B1DF6F58F8EEDE593ED41B273F9E01B870573B61167FB60DF518B4FC294"

# Historial de cambios intencionales de la plantilla (R1):
#   4B16000Eâ€¦  versiÃ³n congelada original.
#   FDE7E363â€¦  los puntos de control del panel dinÃ¡mico ya no deforman la lÃ­nea:
#              el punto se inserta sobre el tramo (misma y/x) y los codos que ya
#              existÃ­an se congelan como anclas invisibles; el ruteo usa la
#              orientaciÃ³n de cada punto para no Â«caerÂ» en vertical sobre la caja.
#   456F167Câ€¦  la lÃ­nea se agarra y se da forma con el BOTÃ“N IZQUIERDO (clic +
#              arrastrar); el clic derecho ya no pone puntos y el trazo se limpia
#              de colineales y picos de ida y vuelta.
#   D939D9C1â€¦  remate: los puntos de control fallidos devuelven -1 (nunca `false`,
#              que en JS es >= 0 y colaba como Ã­ndice vÃ¡lido).
#   1027126Dâ€¦  al pulsar ENCIMA de un codo se agarra ESE codo (antes se insertaba un
#              punto pegado al codo y el codo no se movÃ­a); los codos se ven en gris
#              al pasar el ratÃ³n y al moverlos pasan a ser puntos del usuario.
#   5063C602â€¦  los puntos de control son INVISIBLES: solo se dibuja la lÃ­nea. Agarrar
#              y arrastrar la lÃ­nea da forma; los codos del trazo se materializan como
#              puntos internos para que cualquiera se pueda mover sin descuadrar la
#              forma. El clic derecho sobre la lÃ­nea devuelve el trazo automÃ¡tico.

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLANTILLA = os.path.join(os.path.dirname(BASE), "frontend", "pop_gestor_v25.html")


def sha256(ruta: str) -> str:
    digest = hashlib.sha256()
    with open(ruta, "rb") as archivo:
        for bloque in iter(lambda: archivo.read(65536), b""):
            digest.update(bloque)
    return digest.hexdigest().upper()


def main() -> int:
    print("Plantilla visual v25 (R1)")
    print(f"  archivo : {PLANTILLA}")
    if not os.path.exists(PLANTILLA):
        print("  [FALLO] la plantilla no existe.")
        print("          Restaurala desde git:  git checkout -- frontend/pop_gestor_v25.html")
        return 1

    actual = sha256(PLANTILLA)
    print(f"  sha256  : {actual}")
    print(f"  esperado: {SHA256_ESPERADO}")
    if actual != SHA256_ESPERADO:
        print("  [FALLO] la plantilla CAMBIÃ“. Es de solo lectura (R1).")
        print("          ReviÃ©rtela:  git checkout -- frontend/pop_gestor_v25.html")
        print("          Si el cambio fuera intencional, actualiza SHA256_ESPERADO")
        print("          en este script y documÃ©ntalo (nunca al revÃ©s).")
        return 1

    bytes_totales = os.path.getsize(PLANTILLA)
    print(f"  [OK]    intacta ({bytes_totales} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())





