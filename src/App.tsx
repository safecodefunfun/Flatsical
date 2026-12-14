import { useStore } from './store/useStore'
import { TopBar } from './components/TopBar'
import { NotesModule } from './modules/notes/NotesModule'
import { CanvasModule } from './modules/canvas/CanvasModule'
import { MindMapModule } from './modules/mindmap/MindMapModule'
import { GraphView } from './modules/graph/GraphView'

export default function App() {
  const view = useStore((state) => state.view)
  const toast = useStore((state) => state.toast)

  return (
    <div className="app">
      <TopBar />
      <div className="workspace">
        {view === 'notes' && <NotesModule />}
        {view === 'canvas' && <CanvasModule />}
        {view === 'mindmap' && <MindMapModule />}
        {view === 'graph' && <GraphView />}
      </div>
      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
