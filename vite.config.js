import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

const local = (file) => fileURLToPath(new URL(`./src/backend/${file}`, import.meta.url))

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const useLocalBackend = env.VITE_BACKEND === 'local'
  return {
    plugins: [react()],
    // Cache separado: trocar de banco não invalida o cache do modo normal.
    cacheDir: useLocalBackend ? 'node_modules/.vite-local' : undefined,
    resolve: {
      alias: useLocalBackend
        ? {
            'firebase/firestore': local('localFirestore.js'),
            'firebase/app': local('localApp.js'),
          }
        : {},
    },
  }
})
