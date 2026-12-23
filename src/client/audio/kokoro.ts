const voices=['af_heart','am_michael','bf_emma','bm_george'] as const
export type KokoroVoice=typeof voices[number]
declare const __KOKORO_FILES__:Record<string,{bytes:number,hash:string}>
const files=__KOKORO_FILES__
const cacheName='selah-kokoro-v1'
const root='/kokoro-v1/'
const shared=['worker.js','ort.bin','model-0.bin','model-1.bin','model-2.bin','model-3.bin']

async function saved(cache:Cache) {
  const current=new Set<string>()
  for(const [file,expected] of Object.entries(files)) {
    const response=await cache.match(root+file)
    if(response?.headers.get('X-Selah-Digest')===expected.hash) current.add(file)
    await response?.body?.cancel()
  }
  return (file:string)=>current.has(file)
}

export async function available():Promise<{installed:KokoroVoice[],partial:boolean}> {
  if(!await caches.has(cacheName)) return {installed:[],partial:false}
  const has=await saved(await caches.open(cacheName))
  const installed=shared.every(has)?voices.filter(v=>has(v+'.bin')):[]
  return {installed,partial:!installed.length}
}

async function digest(data:ArrayBuffer) {
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',data))
  return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
}

export async function install(voice:KokoroVoice,progress:(fraction:number)=>void,signal:AbortSignal):Promise<void> {
  if (!voices.includes(voice)) throw Error('Invalid voice')
  const download=async()=>{
    const cache=await caches.open(cacheName)
    const has=await saved(cache)
    const missing=[...shared,voice+'.bin'].filter(name=>!has(name))
    const total=missing.reduce((sum,name)=>sum+files[name]!.bytes,0)
    let loaded=0
    const added:string[]=[]
    try {
      progress(0)
      for(const name of missing) {
        signal.throwIfAborted()
        const response=await fetch(root+name,{signal,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})
        if(!response.ok || !response.body) throw Error('Voice download failed')
        const {bytes,hash}=files[name]!
        const data=new Uint8Array(bytes)
        const reader=response.body.getReader()
        let offset=0
        while(true) {
          const {value,done}=await reader.read()
          if (done) break
          data.set(value,offset)
          offset+=value.byteLength
          loaded+=value.byteLength
          progress(Math.min(loaded/total,0.99))
        }
        if(offset!==bytes || await digest(data.buffer)!==hash) throw Error('Bad voice file')
        signal.throwIfAborted()
        await cache.put(root+name,new Response(data,{headers:{'X-Selah-Digest':hash}}))
        added.push(name)
      }
      signal.throwIfAborted()
      progress(1)
    } catch(error) {
      await Promise.all(added.map(name=>cache.delete(root+name)))
      if(!(await cache.keys()).length) await caches.delete(cacheName)
      throw error
    }
  }
  if(navigator.locks) await navigator.locks.request(cacheName,{signal},download)
  else await download()
}

export async function remove(voice:KokoroVoice|null):Promise<void> {
  if (voice!==null && !voices.includes(voice)) throw Error('Invalid voice')
  shutdown()
  const clear=async()=>{
    if (voice===null) {
      if ((await available()).partial) await caches.delete(cacheName)
      return
    }
    const cache=await caches.open(cacheName)
    await cache.delete(root+voice+'.bin')
    const has=await saved(cache)
    if(!voices.some(v=>has(v+'.bin'))) await caches.delete(cacheName)
  }
  if(navigator.locks) await navigator.locks.request(cacheName,clear)
  else await clear()
}

let worker:Worker|undefined
let starting:Promise<Worker>|undefined
let sequence=0
const pending=new Map<number,{resolve:(value:Float32Array)=>void,reject:(error:Error)=>void}>()

export function shutdown() {
  worker?.terminate()
  worker=undefined
  starting=undefined
  for(const request of pending.values()) request.reject(new DOMException('Stopped','AbortError'))
  pending.clear()
}

async function start() {
  const cache=await caches.open(cacheName)
  const bytes=await (await cache.match(root+'worker.js'))?.arrayBuffer()
  if (!bytes || await digest(bytes)!==files['worker.js']!.hash) throw Error('Missing voice runtime')
  const url=URL.createObjectURL(new Blob([bytes],{type:'text/javascript'}))
  try {
    const caller=new Worker(url,{type:'module'})
    caller.onmessage=({data})=>{
      const request=pending.get(data.id)
      pending.delete(data.id)
      if(data.audio instanceof Float32Array) request?.resolve(data.audio)
      else request?.reject(Error('Could not synthesize this verse'))
    }
    caller.onerror=caller.onmessageerror=()=>{if(worker===caller) shutdown()}
    return caller
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function synthesize(text:string,voice:KokoroVoice,speed:number):Promise<Float32Array> {
  if(!text.trim() || !voices.includes(voice) || !Number.isFinite(speed) || speed<=0) return Promise.reject(Error('Invalid speech request'))
  const id=++sequence
  return new Promise((resolve,reject)=>{
    pending.set(id,{resolve,reject})
    const ready=starting??=start()
    ready.then(instance=>{
      if(ready!==starting) return instance.terminate()
      worker=instance
      worker.postMessage({id,text,voice,speed,cacheName,root:location.origin+root})
    }).catch(error=>{
      pending.delete(id)
      if(ready===starting) starting=undefined
      reject(error)
    })
  })
}
