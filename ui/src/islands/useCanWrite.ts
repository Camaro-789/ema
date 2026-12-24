/**
 * true si el usuario autenticado puede escribir (admin/ingeniero/supervisor/técnico).
 * Se suscribe al store de sesión (sin eventos globales).
 */
import { useCanWrite as useCanWriteFromSession } from "@/lib/auth/useAuthState"

export function useCanWrite(): boolean {
  return useCanWriteFromSession()
}
