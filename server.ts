import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {localScripture} from './scripture-local.ts'
import {accounts} from './accounts.ts'
import {AccountStore} from './account-store.ts'

const types:Record<string,string>={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.txt':'text/plain'}
const store=new AccountStore('accounts.sqlite')
let api:ReturnType<typeof accounts>
const server=createServer(async (req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Security-Policy',"default-src 'self' data:; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://fums.api.bible; connect-src 'self' https://api.nlt.to https://bible-api.com data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
  const path=req.url?.split('?')[0] ?? ''
  if (path.startsWith('/api/scripture/')) return localScripture(req,res)
  if (path.startsWith('/api/selah/')) return api(req,res)
  const file=path==='/'?'/index.html':path
  const type=types[extname(file)]
  if (['GET','HEAD'].includes(req.method ?? '') && (['/index.html','/licenses.txt','/Selah.html'].includes(file) || /^\/assets\/[\w.-]+$/.test(file)) && type) {
    try {
      const data=await readFile(new URL('./dist'+file,import.meta.url))
      res.setHeader('Content-Type',type)
      res.setHeader('Cache-Control','no-cache')
      if (file==='/Selah.html') res.setHeader('Content-Disposition','attachment; filename="Selah.html"')
      return res.end(data)
    } catch {}
  }
  res.writeHead(404).end()
})
server.once('close',()=>store.close())
server.listen(Number(process.env.PORT ?? 4173),'127.0.0.1',()=>{
  const address=server.address()
  if (!address || typeof address==='string') throw Error('No TCP listener')
  const origin=process.env.SELAH_ORIGIN || 'http://127.0.0.1:'+address.port
  api=accounts(origin,store)
  console.log(origin)
})
