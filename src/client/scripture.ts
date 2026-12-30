import {z} from 'zod'
import {books, valid, type Plan} from '../shared/study.ts'
import {nltChapter,nltEnd} from './nlt.ts'
import bibleUrl from './kjv.json?url'

export {books,valid}
export const ids = Object.keys(books)
export function book(id:string): [string,number[]] {
  const entry=books[id]
  if (!entry) throw Error('Unknown book')
  return entry
}

export function reference(key:string): string {
  const [id='',chapter,verse,end]=key.split('.')
  return (id === 'PSA' ? 'Psalm' : book(id)[0]) + ' ' + chapter + (verse ? ':' + verse : '') + (end ? '–' + end : '')
}

type Library=Record<string,string[][]>
let local:Promise<Library> | undefined
const textSchema=z.record(z.string(),z.array(z.array(z.string())))
export function library(): Promise<Library> {
  return local ??= fetch(bibleUrl).then(async response=>{
    if (!response.ok) throw Error('Missing text')
    return textSchema.parse(await response.json())
  }).catch(error=>{
    local=undefined
    throw error
  })
}

const chapterSchema=z.object({
  verses:z.array(z.object({verse:z.number(),book_id:z.string(),chapter:z.number(),text:z.string().trim().min(1)}))
})
const cache=new Map<string,Promise<string[]>>()
let recent:number[]=[]
async function fetchKjv(id:string,c:number,count:number) {
  recent=recent.filter(t=>Date.now()-t<30000)
  if (navigator.onLine && recent.length<14) {
    recent.push(Date.now())
    try {
      const response=await fetch('https://bible-api.com/data/kjv/'+id+'/'+c,{signal:AbortSignal.timeout(3500),referrerPolicy:'no-referrer'})
      if (response.ok) {
        const result=chapterSchema.safeParse(await response.json())
        const verses=result.data?.verses
        if (verses?.length===count && verses.every((v,i)=>v.verse===i+1 && v.book_id===id && v.chapter===c)) {
          return verses.map(v=>v.text.replace(/\s+/g,' '))
        }
      }
    } catch {}
  }
  const verses=(await library())[id]?.[c-1]
  if (!verses || verses.length!==count) throw Error('Missing chapter')
  return verses
}

export const translations={NLT:'New Living Translation',NIV:'New International Version',CEV:'Contemporary English Version',KJV:'King James Version'}
export type Version=keyof typeof translations
const savedVersion=localStorage.getItem('selah.translation')
export let preferred:Version=savedVersion==='KJV'||savedVersion==='NIV'||savedVersion==='CEV'?savedVersion:'NLT'
export function selectVersion(value:string) {
  if (value!=='NLT' && value!=='NIV' && value!=='CEV' && value!=='KJV') return
  preferred=value
  localStorage.setItem('selah.translation',value)
}

const licensed=z.object({
  version:z.enum(['NLT','NIV','CEV']),ref:z.string(),verses:z.array(z.union([z.string().trim().min(1),z.int().positive()]).nullable())
    .refine(verses=>verses.every((v,i)=>typeof v!=='number' || (v===i?typeof verses[i-1]==='string':verses[i-1]===v))),
  copyright:z.string().min(1),fumsToken:z.string().min(1),ttsAllowed:z.boolean()
})
export type Reading=z.infer<typeof licensed> | {
  version:'NLT'|'KJV',verses:readonly (string|null)[],ttsAllowed:boolean,fumsToken?:never
}

async function online(version:Exclude<Version,'KJV'>,ref:string,id:string,name:string,c:number,count:number):Promise<Reading|null> {
  if (location.protocol!=='file:') {
    const response=await fetch('/api/scripture/'+version+'/'+ref,{
      headers:{'X-Selah-Scripture':'1'},credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000)
    })
    if (response.ok) {
      const data=licensed.parse(await response.json())
      if (data.version!==version || data.ref!==ref || data.verses.length!==count || !data.verses.some(Boolean)) return null
      return data
    }
    if (response.status!==503 || (await response.json()).error!=='unconfigured') return null
  }
  if (version!=='NLT' || Date.now()>=nltEnd) return null
  return {version,verses:await nltChapter(id,name,c,count),ttsAllowed:false}
}

function identifier(storage:Storage) {
  const key='selah.fums'
  const saved=storage.getItem(key)
  if (saved && z.uuid().safeParse(saved).success) return saved
  const id=crypto.randomUUID()
  storage.setItem(key,id)
  return id
}

export function reportView(reading:Reading) {
  if (!reading.fumsToken) return
  const pixel=new Image()
  pixel.referrerPolicy='no-referrer'
  pixel.src='https://fums.api.bible/f3?'+new URLSearchParams({
    t:reading.fumsToken,dId:identifier(localStorage),sId:identifier(sessionStorage)
  })
}

let lastChapter:{key:string,request:Promise<Reading|null>,until:number} | undefined
export async function chapter(key:string): Promise<Reading> {
  if (!valid(key)) throw Error('Invalid reference')
  const [id='',number,from,to=from]=key.split('.')
  const c=Number(number)
  const [name,counts]=book(id)
  const count=counts[c-1]
  if (!count) throw Error('Unknown chapter')
  const ref=id+'.'+c
  if (preferred!=='KJV' && navigator.onLine) {
    const key=preferred+'/'+ref
    if (lastChapter?.key!==key || Date.now()>=lastChapter.until) {
      const request=online(preferred,ref,id,name,c,count).catch(()=>null)
      lastChapter={key,request,until:Date.now()+300000}
    }
    const entry=lastChapter
    const reading=await entry.request
    if (reading && (reading.fumsToken || Date.now()<nltEnd) && (!from || reading.verses.slice(Number(from)-1,Number(to)).some(Boolean))) return reading
    if (entry===lastChapter) lastChapter=undefined
  }
  let request=cache.get(ref)
  if (!request) {
    request=fetchKjv(id,c,count).catch(error=>{
      cache.delete(ref)
      throw error
    })
    cache.set(ref,request)
  }
  return {verses:await request,version:'KJV',ttsAllowed:true}
}

export const chapterKey=(key:string)=>key.split('.',2).join('.')

export function nextChapter(base:string): string | undefined {
  const [id='',c]=base.split('.')
  if (Number(c)<book(id)[1].length) return id+'.'+(Number(c)+1)
  const next=ids[ids.indexOf(id)+1]
  return next && next+'.1'
}

export function verseStart(verses:Reading['verses'],n:number) {
  const start=verses[n-1]
  return typeof start==='number'?start:n
}

export function passage(verses:Reading['verses'],key:string): string {
  const [, , from, to = from] = key.split('.')
  return (from ? verses.slice(verseStart(verses,Number(from))-1,Number(to)) : verses).filter(v=>typeof v==='string').join(' ')
}

export function dayKey(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

const rotation = `PSA.23.1 MAT.5.9 PHP.4.13 PSA.119.105 LUK.2.11 JHN.1.14 ROM.12.12 PSA.56.3
PRO.3.5 MAT.5.8 PSA.118.24 1JN.4.19 GEN.1.1 PSA.27.14 JHN.11.35 1TH.5.17
1PE.5.7 PSA.121.2 MAT.6.21 ROM.12.21 PSA.34.8 PRO.17.17 HEB.13.8 PSA.46.1
JHN.14.15 PSA.37.5 MAT.5.4 1TH.5.16 PSA.150.6 PHP.4.4 PSA.100.2 JHN.8.32
MAT.7.7 PRO.16.3 PSA.19.1 2CO.5.7 MAT.5.7 PSA.136.1 ROM.10.17 PSA.23.2
ISA.40.8 MAT.11.28 PSA.37.4 1JN.4.8 PRO.15.1 PSA.16.1 GAL.5.25 COL.3.2
PSA.119.11 PRO.3.6 JHN.3.30 PSA.145.9 MAT.5.6 PSA.51.10 1CO.16.14 PSA.9.1
JAS.4.10 PSA.29.11 ROM.8.31 1TH.5.21 PSA.133.1`.split(/\s+/)
export function daily(day:string): string {
  const delta = (Date.parse(day) - Date.UTC(2026, 11, 20)) / 86400000
  return rotation[(delta % rotation.length + rotation.length) % rotation.length] ?? 'PSA.23.1'
}

const sequences: [string,number,string,string,number][] = [
  ['Psalms', 0, 'PSA.1 PSA.8 PSA.19 PSA.23 PSA.27 PSA.46 PSA.91', 'The Two Paths', 3],
  ['Life of Jesus', 1, 'MAT.5 MAT.6 MAT.7 MRK.4 LUK.9 JHN.11 JHN.13 JHN.19 JHN.20 JHN.21', 'The Sermon on the Mount', 6],
  ['Wisdom', 2, 'PRO.3 PRO.4 PRO.8 PRO.16 ECC.3 JAS.1 JAS.3', 'Trust in the Lord', 5],
  ['Genesis', 3, 'GEN.1 GEN.2 GEN.3 GEN.4 GEN.5 GEN.6 GEN.7 GEN.8 GEN.9 GEN.10 GEN.11 GEN.12', 'In the Beginning', 8],
  ['Parables', 4, 'LUK.10.25.37 MAT.13.1.23 LUK.15 MAT.20.1.16 MAT.25.1.13', 'The Good Samaritan', 7],
]
export const starters:Plan[] = sequences.map(([name, art, keys, title, cover]) => ({
  id: String(art), name, art, days: keys.split(' ').map((key, i) => i ? {key} : {key, title, cover})
}))
