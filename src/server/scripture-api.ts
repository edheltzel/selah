import type {RateLimit} from '@cloudflare/workers-types'
import {Hono} from 'hono'
import {z} from 'zod'
import {books,omitted,valid} from '../shared/study.ts'

export type ScriptureBindings={
  API_BIBLE_KEY?:string
  API_BIBLE_NIV_TTS_APPROVED?:string
  SCRIPTURE_LIMIT:Pick<RateLimit,'limit'>
}

const bibleIds={NLT:'d6e14a625393b4da-01',NIV:'78a9f6124f344018-01',CEV:'555fef9a6cb31151-01'}
const text=z.string().trim().min(1)
const chapterSchema=z.object({
  data:z.object({id:text,bibleId:text,copyright:text,content:text}),
  meta:z.object({fumsToken:text})
})

function versesOf(content:string,ref:string,count:number) {
  const verses=Array<string|number|null>(count).fill(null)
  const parts=content.split(/\[(\d{1,3}(?:-\d{1,3})?)\]/)
  let next=1
  for (let i=1;i<parts.length;i+=2) {
    const [start=0,end=start]=(parts[i] ?? '').split('-').map(Number)
    const verse=parts[i+1]?.replace(/\s+/g,' ').trim()
    while (next<start && omitted.has(ref+'.'+next)) next++
    if (start!==next || end<start || end>count || (!verse && !omitted.has(ref+'.'+start))) throw Error('Invalid verse')
    verses[start-1]=verse || null
    if (verse && end>start) verses.fill(start,start,end)
    next=end+1
  }
  if (next!==count+1) throw Error('Incomplete chapter')
  return verses
}

export const scriptureApi=new Hono<{Bindings:ScriptureBindings}>()
scriptureApi.get('/api/scripture/:version/:ref',async c=>{
  c.header('Cache-Control','no-store')
  const {version,ref}=c.req.param()
  const url=new URL(c.req.url)
  const site=c.req.header('Sec-Fetch-Site')
  const origin=c.req.header('Origin')
  if (c.req.method!=='GET' || c.req.header('X-Selah-Scripture')!=='1' || (site && site!=='same-origin') || (origin && origin!==url.origin)) {
    return c.json({error:'forbidden'},403)
  }
  const [book='',chapter,verse]=ref.split('.')
  const count=books[book]?.[1][Number(chapter)-1]
  if ((version!=='NLT' && version!=='NIV' && version!=='CEV') || !valid(ref) || verse || !count || url.search) return c.notFound()
  const key=c.env.API_BIBLE_KEY
  if (!key) return c.json({error:'unconfigured'},503)
  const bibleId=bibleIds[version]
  const unavailable={error:'unavailable'}
  try {
    if (!(await c.env.SCRIPTURE_LIMIT.limit({key:c.req.header('CF-Connecting-IP') || 'local'})).success) return c.json(unavailable,429)
    const endpoint='https://rest.api.bible/v1/bibles/'+bibleId+'/chapters/'+ref
    const response=await fetch(endpoint+'?content-type=text&include-titles=false&include-verse-numbers=true&include-notes=false',{
      headers:{'api-key':key},redirect:'error',signal:AbortSignal.timeout(6500)
    })
    if (!response.ok) {
      if (response.status===429) return c.json(unavailable,429)
      return c.json(unavailable,response.status===403?403:502)
    }
    const {data,meta}=chapterSchema.parse(await response.json())
    if (data.bibleId!==bibleId || data.id!==ref) return c.json(unavailable,502)
    const verses=versesOf(data.content,ref,count)
    const ttsAllowed=version==='NLT' || version==='CEV' || c.env.API_BIBLE_NIV_TTS_APPROVED==='true'
    return c.json({version,ref,verses,bibleId,copyright:data.copyright,fumsToken:meta.fumsToken,ttsAllowed})
  } catch {
    return c.json(unavailable,502)
  }
})
