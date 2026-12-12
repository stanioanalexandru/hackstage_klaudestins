import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// envDir '..' = citește .env din rădăcina repo-ului; doar variabilele VITE_* ajung în browser
export default defineConfig({ plugins: [react()], envDir: '..' })
