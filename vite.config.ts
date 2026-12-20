import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// No GitHub Pages o site fica em https://USUARIO.github.io/home_play/ (VITE_BASE=/home_play/).
// Localmente e em outros serviços fica na raiz.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react()],
})
