import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import WireframesPage from './wireframes/WireframesPage.tsx'

// Temporary path switch until US-20 adds react-router.
const Root = window.location.pathname.startsWith('/wireframes') ? WireframesPage : App

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
