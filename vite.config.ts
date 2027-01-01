import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin, type ResolvedConfig } from 'vite'
import { routePaths } from './src/shared/routePaths.ts'

// Pages is a static host: emit an entry document for every actual app route.
function staticRouteEntries(): Plugin {
  let config: ResolvedConfig
  return {
    name: 'orca-static-route-entries',
    apply: 'build',
    configResolved(resolved) { config = resolved },
    async closeBundle() {
      const out = resolve(config.root, config.build.outDir)
      const entry = resolve(out, 'index.html')
      for (const route of Object.values(routePaths)) {
        const dir = resolve(out, route.replace(/^\//, ''))
        await mkdir(dir, { recursive: true })
        await copyFile(entry, resolve(dir, 'index.html'))
      }
      await copyFile(entry, resolve(out, '404.html'))
      await writeFile(resolve(out, '.nojekyll'), '')
    },
  }
}

export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/orca-app/' : '/',
  plugins: [react(), staticRouteEntries()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
}))
