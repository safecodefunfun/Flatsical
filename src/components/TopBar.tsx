import { useRef, useState } from 'react'
import { useStore } from '../store/useStore'
import { buildVaultZip, canvasMarkdownFor, importVaultFiles, sanitizeFileName } from '../lib/vault'
import { mindMapToMarkdown } from '../lib/mindmap'
import { downloadBlob, downloadText } from '../lib/download'

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

export function TopBar() {
  const view = useStore((state) => state.view)
  const setView = useStore((state) => state.setView)
  const data = useStore((state) => state.data)
  const activeCanvasId = useStore((state) => state.activeCanvasId)
  const activeMindMapId = useStore((state) => state.activeMindMapId)
  const replaceData = useStore((state) => state.replaceData)
  const mergeData = useStore((state) => state.mergeData)
  const notify = useStore((state) => state.notify)
  const [menuOpen, setMenuOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const activeCanvas = data.canvases.find((canvas) => canvas.id === activeCanvasId)
  const activeMindMap = data.mindmaps.find((mindmap) => mindmap.id === activeMindMapId)

  const exportZip = async () => {
    setMenuOpen(false)
    setBusy(true)
    try {
      const blob = await buildVaultZip(data)
      downloadBlob(blob, `flatsical-vault-${today()}.zip`)
      notify('已导出知识库 ZIP（Markdown + JSON）')
    } catch (error) {
      notify(error instanceof Error ? error.message : '导出失败')
    } finally {
      setBusy(false)
    }
  }

  const exportJson = () => {
    setMenuOpen(false)
    downloadText(
      JSON.stringify(data, null, 2),
      `flatsical-vault-${today()}.json`,
      'application/json;charset=utf-8',
    )
    notify('已导出 JSON 快照')
  }

  const exportCanvas = () => {
    setMenuOpen(false)
    if (!activeCanvas) return
    downloadText(
      canvasMarkdownFor(data, activeCanvas),
      `${sanitizeFileName(activeCanvas.title, '画布')}.md`,
    )
    notify('已导出当前画布 Markdown')
  }

  const exportMindMap = () => {
    setMenuOpen(false)
    if (!activeMindMap) return
    downloadText(
      mindMapToMarkdown(activeMindMap),
      `${sanitizeFileName(activeMindMap.title, '思维导图')}.md`,
    )
    notify('已导出当前思维导图 Markdown')
  }

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setBusy(true)
    try {
      const outcome = await importVaultFiles(Array.from(files))
      if (outcome.mode === 'replace') {
        const ok = window.confirm('导入完整快照会覆盖当前知识库，是否继续？')
        if (!ok) return
        replaceData(outcome.data)
      } else {
        mergeData(outcome.data)
        if (outcome.data.notes[0]) {
          useStore.getState().setActiveNote(outcome.data.notes[0].id)
        }
      }
      setView('notes')
      notify(outcome.message)
    } catch (error) {
      notify(error instanceof Error ? error.message : '导入失败')
    } finally {
      setBusy(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  return (
    <header className="topbar">
      <button className="brand" onClick={() => setView('notes')} title="Flatsical 主页">
        <span className="brand-mark">◈</span>
        <span className="brand-text">Flatsical</span>
        <span className="brand-tag">画布 × 知识库</span>
      </button>

      <nav className="top-tabs">
        <button
          className={`top-tab${view === 'notes' ? ' active' : ''}`}
          onClick={() => setView('notes')}
        >
          知识库 <span>{data.notes.length}</span>
        </button>
        <button
          className={`top-tab${view === 'canvas' ? ' active' : ''}`}
          onClick={() => setView('canvas')}
        >
          画布 <span>{data.canvases.length}</span>
        </button>
        <button
          className={`top-tab${view === 'mindmap' ? ' active' : ''}`}
          onClick={() => setView('mindmap')}
        >
          导图 <span>{data.mindmaps.length}</span>
        </button>
        <button
          className={`top-tab${view === 'graph' ? ' active' : ''}`}
          onClick={() => setView('graph')}
        >
          图谱
        </button>
      </nav>

      <div className="top-actions">
        <span className="local-badge" title="所有数据保存在浏览器本地">
          本地优先
        </span>
        <input
          ref={fileInput}
          type="file"
          multiple
          accept=".json,.zip,.md,.markdown,.txt"
          className="hidden-input"
          onChange={(event) => handleFiles(event.target.files)}
        />
        <button
          className="btn ghost small"
          disabled={busy}
          onClick={() => fileInput.current?.click()}
          title="导入 .json 快照、.zip 导出包或多个 Markdown 文件"
        >
          导入
        </button>
        <div className="menu-anchor">
          <button
            className="btn ghost small"
            disabled={busy}
            onClick={() => setMenuOpen((value) => !value)}
          >
            导出 ▾
          </button>
          {menuOpen && (
            <>
              <div className="menu-backdrop" onClick={() => setMenuOpen(false)} />
              <div className="dropdown-menu">
                <button onClick={exportZip}>知识库 ZIP（Markdown）</button>
                <button onClick={exportJson}>完整 JSON 快照</button>
                <button onClick={exportCanvas} disabled={!activeCanvas}>
                  当前画布 Markdown
                </button>
                <button onClick={exportMindMap} disabled={!activeMindMap}>
                  当前导图 Markdown
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
