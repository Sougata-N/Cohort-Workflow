import React from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import './styles/app.css'
import { App } from './App'

// HashRouter: every screen and filter opens by URL (#/path?filters) with no server rewrite rules,
// which is what GitHub Pages needs.
createRoot(document.getElementById('root')!).render(
  <React.StrictMode><HashRouter><App /></HashRouter></React.StrictMode>,
)
