import { AppProvider } from "@/context/AppContext"
import { Topbar } from "@/components/layout/Topbar"
import { Sidebar } from "@/components/layout/Sidebar"
import { MapView } from "@/components/map/MapView"
import { InsideBoxModal } from "@/components/diagram/InsideBoxModal"
import { ElementInspector } from "@/components/panels/ElementInspector"
import { CreateElementModal } from "@/components/modals/CreateElementModal"
import { CreateCableModal } from "@/components/modals/CreateCableModal"

function MainLayout() {
  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-950 font-sans">
      <Topbar />
      <div className="relative flex flex-1 overflow-hidden">
        <Sidebar />
        <MapView />
        <ElementInspector />
      </div>
      <InsideBoxModal />
      <CreateElementModal />
      <CreateCableModal />
    </div>
  )
}

export function App() {
  return (
    <AppProvider>
      <MainLayout />
    </AppProvider>
  )
}

export default App
