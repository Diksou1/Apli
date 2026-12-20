import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

document.addEventListener('wheel', (e) => {
  const t = e.target
  if (t && t.tagName === 'INPUT' && t.type === 'number') e.preventDefault()
}, { passive: false })

document.addEventListener('keydown', (e) => {
  const t = e.target
  if (t && t.tagName === 'INPUT' && t.type === 'number' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    e.preventDefault()
  }
})

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

