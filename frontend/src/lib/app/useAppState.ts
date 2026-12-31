import { useSyncExternalStore } from "react"
import { appController, type AppState } from "./appController"

export function useAppState(): AppState {
  return useSyncExternalStore(appController.subscribe, appController.getSnapshot)
}
