import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { useStore } from './store/useStore'
import { bindPersistence } from './store/storage'
import './index.css'

bindPersistence(useStore, (status) => {
  if (useStore.getState().saveStatus !== status) {
    useStore.setState({ saveStatus: status })
  }
})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
