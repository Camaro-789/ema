import React from "react"
import { createRoot } from "react-dom/client"
import "./islands.css"
import { AppShell } from "@/app/AppShell"
import { app } from "@/app/appApi"
import { initAppController } from "@/lib/app/appController"
import { bootstrapAuth, installAuthFetch } from "@/lib/auth/session"
import { installLegacyAdapters } from "@/lib/legacy/adapters"
import { installLegacyInlineHandlers } from "@/lib/legacy/inlineHandlers"
import { installLegacyBundle } from "@/lib/legacy/installLegacy"
import { installRailController } from "@/lib/rail/railController"

export { app }

function prepareContainers(): void {
  for (const id of [
    "shadcn-portal-root",
    "shadcn-islands-root",
    "project-manager-mount",
    "auth-user-mount",
    "coordinate-search-mount",
    "map-basemap-mount",
    "left-rail-types-mount",
    "object-dock-mount",
    "herramientas-red-mount",
  ]) {
    let node = document.getElementById(id)
    if (!node) {
      if (id !== "shadcn-portal-root" && id !== "shadcn-islands-root") continue
      node = document.createElement("div")
      node.id = id
      document.body.appendChild(node)
    }
    node.classList.add("shadcn-island")
    if (id === "left-rail-types-mount") node.classList.add("oz-rail-prefix")
  }
}

function mountApp(): void {
  prepareContainers()
  const mountNode = document.getElementById("shadcn-islands-root")
  if (!mountNode || mountNode.dataset.mounted) return
  mountNode.dataset.mounted = "true"
  createRoot(mountNode).render(
    <React.StrictMode>
      <AppShell />
    </React.StrictMode>
  )
}

function bootstrap(): void {
  installAuthFetch()
  initAppController()
  installRailController()
  installLegacyBundle()
  installLegacyAdapters()
  installLegacyInlineHandlers()
  void bootstrapAuth()
  mountApp()
}

// Los módulos se ejecutan diferidos tras parsear el HTML (readyState interactive),
// antes de DOMContentLoaded: instalar los motores aquí conserva su orden original.
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrap, { once: true })
} else {
  bootstrap()
}
