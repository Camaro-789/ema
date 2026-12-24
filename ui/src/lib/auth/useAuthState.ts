import { useSyncExternalStore } from "react"
import { authSession, type AuthState } from "./session"

export function useAuthState(): AuthState {
  return useSyncExternalStore(authSession.subscribe, authSession.getState)
}

export function useCanWrite(): boolean {
  return useSyncExternalStore(authSession.subscribe, () => authSession.canWrite())
}
