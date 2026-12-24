import { useSyncExternalStore } from "react"
import { currentProject, type ActiveProject } from "./currentProject"

export function useCurrentProject(): ActiveProject {
  return useSyncExternalStore(currentProject.subscribe, currentProject.getSnapshot)
}
