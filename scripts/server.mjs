import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
createServer((req, res) => {
  if (!['/', '/index.html'].includes(req.url)) {
    res.writeHead(404)
    res.end()
    return
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
  res.end(readFileSync('.build/index.html'))
}).listen(4173, '127.0.0.1', () => console.log('http://127.0.0.1:4173/'))
