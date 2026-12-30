// Serve only the public landing page assets, independently of the examples.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

const types = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
  ttf: 'font/ttf',
  txt: 'text/plain; charset=utf-8',
}
createServer(async ({ url }, res) => {
  const path = url.split('?')[0]
  const file = path === '/' ? '/index.html' : path
  const type = types[file.split('.').pop()]
  if (!type || !/^\/(fonts\/)?[\w-]+\.\w+$/.test(file)) return res.writeHead(404).end()
  try {
    const data = await readFile(new URL('../site' + file, import.meta.url))
    res.writeHead(200, { 'Content-Type': type }).end(data)
  } catch {
    res.writeHead(404).end()
  }
}).listen(3240, '127.0.0.1', () => console.log('Alias site at http://127.0.0.1:3240'))
