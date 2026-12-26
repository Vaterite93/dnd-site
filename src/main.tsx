import '@fontsource/alegreya-sans/400.css'
import '@fontsource/alegreya-sans/400-italic.css'
import '@fontsource/alegreya-sans/500.css'
import '@fontsource/alegreya-sans/700.css'
import '@fontsource/grenze-gotisch/600.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { start } from './lib/store'
import './styles.css'

start().then(() => createRoot(document.getElementById('root')!).render(<App />))
