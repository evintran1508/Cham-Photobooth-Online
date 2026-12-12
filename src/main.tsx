import { Analytics } from '@vercel/analytics/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Toaster } from 'sonner'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <Toaster position="top-center" richColors closeButton />
    <Analytics
      beforeSend={(event) => {
        const url = new URL(event.url)
        url.pathname = url.pathname.replace(/^\/(live|share|join)\/[^/]+\/?$/i, '/$1')
        url.search = ''
        url.hash = ''
        return { ...event, url: url.toString() }
      }}
    />
  </StrictMode>,
)
