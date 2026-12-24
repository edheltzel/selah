import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
import type {D1Database,RateLimit} from '@cloudflare/workers-types'
import {Hono} from 'hono'
import {bodyLimit} from 'hono/body-limit'
import {getCookie,setCookie} from 'hono/cookie'
import {z} from 'zod'
import {challenge,cloudLogin,cloudRegistration,library,lookup,update} from '../shared/account-contract.ts'
import {scriptureApi,type ScriptureBindings} from './scripture-api.ts'

type Bindings=ScriptureBindings & {DB:D1Database,AUTH_LIMIT:RateLimit,PEPPER:string}
const app=new Hono<{Bindings:Bindings,Variables:{token:string}}>().basePath('/api/selah')
const random=()=>randomBytes(32).toString('hex')
const digest=(token:string,device:string)=>createHash('sha256').update(token+':'+device).digest('hex')
const ttl=30*86400
const expired={error:'Your session ended. Sign in again.'}
const limited={error:'Too many attempts. Try again in a minute.'}
const stored=library.extend({study:z.string()})
const verifier=challenge.extend({verifier:z.string().regex(/^[0-9a-f]{64}$/)})
function cookie(url:string) {
  const secure=url.startsWith('https:')
  return {name:secure?'__Secure-selah':'selah_dev',options:{path:'/api/selah/',httpOnly:true,sameSite:'Strict',secure} as const}
}

app.onError((error,c)=>{
  if (error instanceof SyntaxError) return c.json({error:'Invalid request.'},400)
  return c.json({error:'Could not access your library. Try again.'},500)
})
app.use('*',async (c,next)=>{
  c.header('Cache-Control','no-store')
  if (c.req.method!=='POST' || c.req.header('Origin')!==new URL(c.req.url).origin || c.req.header('Content-Type')!=='application/json') {
    return c.json({error:'Open Selah at its original address.'},403)
  }
  const token=getCookie(c,cookie(c.req.url).name)
  const device=c.req.header('X-Selah-Device')
  c.set('token',token && device?digest(token,device):'')
  await next()
})
app.use('*',bodyLimit({maxSize:1900000,onError:c=>c.json({error:'This library is too large to sync.'},413)}))
app.post('/:action{salt|signup|signin}',async (c,next)=>{
  const key='ip:'+(c.req.header('CF-Connecting-IP') || 'local')
  if (!(await c.env.AUTH_LIMIT.limit({key})).success) return c.json(limited,429)
  await next()
})
app.post('/salt',async c=>{
  const input=lookup.safeParse(await c.req.json<unknown>())
  if (!input.success) return c.json({error:'Check your username.'},400)
  const row=await c.env.DB.prepare('SELECT salt FROM users WHERE name=?').bind(input.data.username).first()
  return c.json(row?challenge.parse(row):{salt:random()})
})
app.post('/:action{signup|signin}',async c=>{
  const signup=c.req.param('action')==='signup'
  const schema=signup?cloudRegistration:cloudLogin.transform(value=>({...value,study:undefined}))
  const parsed=schema.safeParse(await c.req.json<unknown>())
  if (!parsed.success) return c.json({error:'Check the username, password and library format.'},400)
  const {username,salt,proof,study}=parsed.data
  const {DB,PEPPER,AUTH_LIMIT}=c.env
  const key=username.toLowerCase()
  if (!(await AUTH_LIMIT.limit({key:'user:'+key})).success) return c.json(limited,429)
  const hash=createHmac('sha256',PEPPER).update(key+':'+salt+':'+proof).digest('hex')
  const statements=[]
  if (study) {
    statements.push(DB.prepare('INSERT INTO users(name,salt,verifier,study) VALUES(?,?,?,?)').bind(username,salt,hash,JSON.stringify(study)))
  } else {
    const row=await DB.prepare('SELECT salt,verifier FROM users WHERE name=?').bind(username).first()
    const user=row && verifier.parse(row)
    if (!user || user.salt!==salt || !timingSafeEqual(Buffer.from(hash),Buffer.from(user.verifier))) {
      return c.json({error:'Incorrect username or password.'},401)
    }
  }
  const token=random(), device=random(), now=Date.now()
  statements.push(
    DB.prepare('DELETE FROM sessions WHERE token=? OR expires<=?').bind(c.get('token'),now),
    DB.prepare('INSERT INTO sessions(token,name,expires) VALUES(?,?,?)').bind(digest(token,device),username,now+ttl*1000)
  )
  try {
    await DB.batch(statements)
  } catch (error) {
    if (signup && error instanceof Error && error.message.includes('UNIQUE constraint failed: users.name')) {
      return c.json({error:'That username is taken. Try another or sign in.'},409)
    }
    throw error
  }
  const {name,options}=cookie(c.req.url)
  setCookie(c,name,token,{...options,maxAge:ttl})
  return c.json({device})
})
app.post('/signout',async c=>{
  await c.env.DB.prepare('DELETE FROM sessions WHERE token=?').bind(c.get('token')).run()
  const {name,options}=cookie(c.req.url)
  setCookie(c,name,'',{...options,maxAge:0})
  return c.json({})
})
app.post('/load',async c=>{
  const row=await c.env.DB.prepare('SELECT users.name AS username,revision,study FROM users JOIN sessions USING(name) WHERE token=? AND expires>?')
    .bind(c.get('token'),Date.now()).first()
  if (!row) return c.json(expired,401)
  const data=stored.parse(row)
  return c.json(library.parse({...data,study:JSON.parse(data.study)}))
})
app.post('/save',async c=>{
  const input=update.safeParse(await c.req.json<unknown>())
  if (!input.success) return c.json({error:'Check your study data and retry.'},400)
  const {revision,study}=input.data
  const token=c.get('token')
  const result=await c.env.DB.prepare('UPDATE users SET study=?,revision=revision+1 WHERE name=(SELECT name FROM sessions WHERE token=? AND expires>?) AND revision=?')
    .bind(JSON.stringify(study),token,Date.now(),revision).run()
  if (result.meta.changes) return c.json({revision:revision+1})
  const active=await c.env.DB.prepare('SELECT 1 FROM sessions WHERE token=? AND expires>?').bind(token,Date.now()).first()
  return active?c.json({error:'Another device updated your library.'},409):c.json(expired,401)
})

export default new Hono<{Bindings:Bindings}>().route('/',app).route('/',scriptureApi)
