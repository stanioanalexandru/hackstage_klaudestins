import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

declare const process: { env: Record<string, string | undefined> } // fără @types/node

// envDir '..' = citește .env din rădăcina repo-ului.
// envPrefix: în browser ajung DOAR aceste două chei publice; SUPABASE_SECRET_KEY nu se potrivește, deci rămâne pe server.
export default defineConfig({
  plugins: [react()],
  envDir: '..',
  envPrefix: ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'],
  // sub WSL, pe /mnt/c, Vite nu primește evenimente de schimbare a fișierelor: verifică periodic
  server: { watch: { usePolling: !!process.env.WSL_DISTRO_NAME } },
})
