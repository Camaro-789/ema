import { useEffect, useState } from "react"

/**
 * true si el usuario autenticado puede escribir (admin/ingeniero/supervisor/técnico).
 * Escucha `ftth:auth-user` para reaccionar cuando termina el login.
 */
export function useCanWrite(): boolean {
  const [puede, setPuede] = useState(true)

  useEffect(() => {
    const sincronizar = () => {
      const auth = (window as any).FTTHAuth
      setPuede(typeof auth?.canWrite === "function" ? Boolean(auth.canWrite()) : true)
    }
    sincronizar()
    window.addEventListener("ftth:auth-user", sincronizar)
    window.addEventListener("ftth:auth-checked", sincronizar)
    return () => {
      window.removeEventListener("ftth:auth-user", sincronizar)
      window.removeEventListener("ftth:auth-checked", sincronizar)
    }
  }, [])

  return puede
}
