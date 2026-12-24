import {createHash,randomBytes,scrypt,timingSafeEqual} from 'node:crypto'
import {Hono} from 'hono'
import {getCookie,setCookie} from 'hono/cookie'
import {bodyLimit} from 'hono/body-limit'
import {getRequestListener} from '@hono/node-server'
import {credentials,registration,update} from '../shared/account-contract.ts'
import {AccountStore} from './account-store.ts'

const random=()=>randomBytes(32).toString('hex')
const digest=(value:string)=>createHash('sha256').update(value).digest('hex')
const ttl=30*86400
const expired={error:'Your session ended. Sign in again.'}

function derive(password:string,salt:string): Promise<Buffer> {
  return new Promise((resolve,reject)=>{
    scrypt(password,salt,64,{N:131072,r:8,p:1,maxmem:160*1024*1024},(error,key)=>error?reject(error):resolve(key))
  })
}

export function accounts(origin:string,store:AccountStore): ReturnType<typeof getRequestListener> {
  const secure=origin.startsWith('https:')
  const cookie=secure?'__Secure-selah':'selah_dev'
  const options={path:'/api/selah/',httpOnly:true,sameSite:'Strict',secure} as const
  const attempts=new Map<string,{until:number,n:number}>()
  const app=new Hono<{Bindings:{address:string},Variables:{token:string}}>().basePath('/api/selah')

  app.onError((error,c)=>{
    if (error instanceof SyntaxError) return c.json({error:'Invalid request.'},400)
    return c.json({error:'Could not access your library. Try again.'},500)
  })
  app.use('*',async (c,next)=>{
    c.header('Cache-Control','no-store')
    if (c.req.method!=='POST' || c.req.header('Origin')!==origin || c.req.header('Content-Type')!=='application/json') {
      return c.json({error:'Open Selah at its original address.'},403)
    }
    const token=getCookie(c,cookie)
    const device=c.req.header('X-Selah-Device')
    c.set('token',token && device?digest(token+':'+device):'')
    await next()
  })
  app.use('*',bodyLimit({maxSize:6*1024*1024,onError:c=>c.json({error:'This library is too large to sync.'},413)}))
  app.post('/:action{signup|signin}',async c=>{
    const now=Date.now()
    for (const [key,entry] of attempts) if (entry.until<=now) attempts.delete(key)
    const key=c.req.header('tailscale-user-login') || c.env.address
    const count=attempts.get(key) || {until:now+60000,n:0}
    attempts.set(key,count)
    if (++count.n>12) return c.json({error:'Too many attempts. Try again in a minute.'},429)
    const signup=c.req.param('action')==='signup'
    const schema=signup?registration:credentials.transform(value=>({...value,study:undefined}))
    const parsed=schema.safeParse(await c.req.json<unknown>())
    if (!parsed.success) return c.json({error:'Check the username, password and library format.'},400)
    const {username,password}=parsed.data
    const user=signup?undefined:store.password(username)
    const salt=user?.salt ?? random()
    const hash=await derive(password,salt)
    if (!signup && (!user || !timingSafeEqual(user.hash,hash))) return c.json({error:'Incorrect username or password.'},401)
    const token=random(), device=random()
    const create=parsed.data.study?{salt,hash,study:parsed.data.study}:undefined
    if (!store.beginSession(user?.name ?? username,digest(token+':'+device),now+ttl*1000,c.get('token'),create)) {
      return c.json({error:'That username is taken. Try another or sign in.'},409)
    }
    setCookie(c,cookie,token,{...options,maxAge:ttl})
    return c.json({device})
  })
  app.post('/signout',c=>{
    store.signout(c.get('token'))
    setCookie(c,cookie,'',{...options,maxAge:0})
    return c.json({})
  })
  app.post('/load',c=>{
    const result=store.load(c.get('token'))
    return result?c.json(result):c.json(expired,401)
  })
  app.post('/save',async c=>{
    const parsed=update.safeParse(await c.req.json<unknown>())
    if (!parsed.success) return c.json({error:'Check your study data and retry.'},400)
    switch (store.save(c.get('token'),parsed.data)) {
      case 'expired': return c.json(expired,401)
      case 'conflict': return c.json({error:'Another device updated your library.'},409)
      case 'saved': return c.json({revision:parsed.data.revision+1})
    }
  })
  return getRequestListener((request,env)=>app.fetch(request,{address:env.incoming.socket.remoteAddress ?? 'local'}),{overrideGlobalObjects:false})
}
