/* global process */
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

function readRawRequestBody(req) {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', (chunk) => {
      raw += chunk
    })
    req.on('end', () => resolve(raw))
    req.on('error', reject)
  })
}

function vercelApiDevPlugin() {
  return {
    name: 'vercel-api-dev-middleware',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '')
      for (const [key, value] of Object.entries(env)) {
        if (process.env[key] === undefined) {
          process.env[key] = value
        }
      }

      server.middlewares.use(async (req, res, next) => {
        const pathname = req.url?.split('?')[0] || ''
        if (!pathname.startsWith('/api/')) {
          return next()
        }

        const routeName = pathname.slice('/api/'.length).replace(/\/+$/, '')
        if (!/^[a-zA-Z0-9_-]+$/.test(routeName)) {
          return next()
        }

        const handlerPath = path.resolve(process.cwd(), 'api', `${routeName}.js`)

        try {
          const moduleUrl = `${pathToFileURL(handlerPath).href}?t=${Date.now()}`
          const mod = await import(moduleUrl)
          const handler = mod.default

          if (typeof handler !== 'function') {
            return next()
          }

          if (req.method !== 'GET' && req.method !== 'HEAD') {
            const rawBody = await readRawRequestBody(req)
            if (rawBody) {
              try {
                req.body = JSON.parse(rawBody)
              } catch {
                req.body = rawBody
              }
            } else {
              req.body = {}
            }
          }

          res.status = (code) => {
            res.statusCode = code
            return res
          }

          res.json = (payload) => {
            if (!res.headersSent) {
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
            }
            res.end(JSON.stringify(payload))
            return res
          }

          await handler(req, res)
        } catch (error) {
          if (error?.code === 'ERR_MODULE_NOT_FOUND') {
            res.statusCode = 404
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ error: 'API route not found' }))
            return
          }

          console.error(`[vite-api] Error in ${pathname}:`, error)
          if (!res.headersSent) {
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ error: 'Internal server error' }))
          }
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), vercelApiDevPlugin()],
})
