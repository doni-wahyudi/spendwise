import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'

function spendwiseBuildVersionPlugin(buildId: string): Plugin {
  let outDir = 'dist'
  return {
    name: 'spendwise-build-version',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    closeBundle() {
      const resolvedOutDir = path.resolve(outDir)
      if (!fs.existsSync(resolvedOutDir)) return

      // Emit version.json so open tabs can detect new deployments even without SW events
      const versionPayload = {
        buildId,
        builtAt: new Date().toISOString(),
      }
      fs.writeFileSync(
        path.join(resolvedOutDir, 'version.json'),
        JSON.stringify(versionPayload, null, 2),
        'utf-8'
      )

      // Stamp unique cache version into dist/sw.js so every deploy forces a byte change
      const swPath = path.join(resolvedOutDir, 'sw.js')
      if (fs.existsSync(swPath)) {
        const swContent = fs.readFileSync(swPath, 'utf-8')
        const stamped = swContent.replace(/__SW_CACHE_VERSION__/g, buildId)
        fs.writeFileSync(swPath, stamped, 'utf-8')
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const buildId =
    process.env.GITHUB_SHA?.slice(0, 7) ||
    new Date().toISOString().replace(/[:.]/g, '-')

  return {
    plugins: [react(), spendwiseBuildVersionPlugin(buildId)],
    define: {
      __APP_BUILD_ID__: JSON.stringify(mode === 'production' ? buildId : 'dev'),
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return
            if (id.includes('chart.js') || id.includes('react-chartjs-2')) return 'vendor-charts'
            if (id.includes('@supabase')) return 'vendor-supabase'
            if (id.includes('dexie')) return 'vendor-dexie'
            if (id.includes('lucide-react')) return 'vendor-icons'
            if (id.includes('react-dom') || id.includes('/react/') || id.includes('zustand')) return 'vendor-react'
          },
        },
      },
    },
    base: mode === 'production' ? '/spendwise/' : '/',
  }
})

