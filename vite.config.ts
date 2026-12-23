import {readFileSync} from 'node:fs'
import {defineConfig} from 'vite'
import {localScripture} from './src/server/scripture-local.ts'
import {accounts} from './src/server/accounts.ts'
import {AccountStore} from './src/server/account-store.ts'

export default defineConfig({
  define:{__KOKORO_FILES__:readFileSync('public/kokoro-v1/manifest.json','utf8')},
  server:{fs:{deny:['.env','.env.*','*.{crt,pem,key,p12,pfx,cer,der}','.npmrc','.yarnrc.yml','**/.git/**','.dev.vars*','**/.wrangler/**']}},
  plugins:[{
    name:'selah-accounts',
    configureServer(server) {
      const store=new AccountStore('development.sqlite')
      const api=accounts('http://127.0.0.1:5173',store)
      server.httpServer?.once('close',()=>store.close())
      server.middlewares.use((req,res,next)=>{
        if (req.url?.startsWith('/api/scripture/')) return localScripture(req,res)
        if (req.url?.startsWith('/api/selah/')) return api(req,res)
        next()
      })
    }
  }]
})
