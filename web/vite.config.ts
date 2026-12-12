import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// envDir '..' = citește .env din rădăcina repo-ului.
// envPrefix: în browser ajung DOAR aceste două chei publice; SUPABASE_SECRET_KEY nu se potrivește, deci rămâne pe server.
export default defineConfig({
  plugins: [react()],
  envDir: '..',
  envPrefix: ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'],
})
