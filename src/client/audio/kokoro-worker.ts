import {env,InferenceSession,Tensor} from 'onnxruntime-web/wasm'
import espeak from './espeak/espeak.js'
import vocabulary from './kokoro-vocab.json'
import type {KokoroVoice} from './kokoro.ts'

const vocab:Record<string,number>=vocabulary
let pronunciation:ReturnType<typeof espeak> | undefined
let session:InferenceSession | undefined
let cache:Cache
let root:string

async function read(file:string) {
  const response=await cache.match(root+file)
  if (!response) throw Error('Voice download is missing.')
  return response.arrayBuffer()
}

async function load() {
  env.wasm.numThreads=1
  env.wasm.wasmBinary=await read('ort.bin')
  const model=new Uint8Array(92361116)
  let offset=0
  for(let part=0;part<4;part++) {
    const data=new Uint8Array(await read('model-'+part+'.bin'))
    model.set(data,offset)
    offset+=data.length
  }
  if (offset!==model.length) throw Error('Incomplete voice model.')
  const runtime=await InferenceSession.create(model,{executionProviders:['wasm'],enableCpuMemArena:false,enableMemPattern:false})
  delete env.wasm.wasmBinary
  return runtime
}

async function phonemize(text:string,voice:'en'|'en-us') {
  const engine=await (pronunciation??=espeak())
  const pointer=engine.ccall('phonemes','number',['string','string'],[text,voice])
  if(!pointer) throw Error('Could not pronounce this text.')
  const lines=engine.UTF8ToString(pointer)
  engine._free(pointer)
  return lines.split('\n').filter(Boolean).join(' ')
}

async function phones(text:string,american:boolean) {
  const parts=text.replace(/[‘’]/g,"'").replace(/(\d),(?=\d)/g,'$1').split(/(\s*[;:,.!?—…"“”()]+\s*)/)
  for(let i=0;i<parts.length;i+=2) {
    const phrase=parts[i]
    if(phrase) parts[i]=await phonemize(phrase,american?'en-us':'en')
  }
  return parts.join('').replace(/ʲ/g,'j').replace(/r/g,'ɹ').replace(/x/g,'k').replace(/ɬ/g,'l').replace(/ z\b/g,'z').trim()
}

async function speak(text:string,voice:KokoroVoice,speed:number) {
  const styles=new Float32Array(await read(voice+'.bin'))
  session??=await load()
  let remaining=await phones(text,voice.startsWith('a'))
  const clips:Float32Array[]=[]
  while(remaining) {
    let end=remaining.length
    if(end>200) {
      const chunk=remaining.slice(0,200)
      const boundary=Math.max(chunk.lastIndexOf('. '),chunk.lastIndexOf('; '),chunk.lastIndexOf(', '))
      end=boundary>=90?boundary+1:chunk.lastIndexOf(' ')+1 || 200
    }
    const ids=Array.from(remaining.slice(0,end),char=>vocab[char]).filter(id=>id!==undefined)
    remaining=remaining.slice(end).trimStart()
    if(!ids.length) continue
    const feeds={
      input_ids:new Tensor('int64',BigInt64Array.from([0,...ids,0],BigInt),[1,ids.length+2]),
      style:new Tensor('float32',styles.subarray(ids.length*256,(ids.length+1)*256),[1,256]),
      speed:new Tensor('float32',[speed],[1])
    }
    const {waveform}=await session.run(feeds)
    const audio=waveform?.data
    if(!(audio instanceof Float32Array) || !audio.length || !audio.every(Number.isFinite)) throw Error('No usable audio.')
    clips.push(audio)
  }
  if(!clips.length) throw Error('No words to read.')
  const output=new Float32Array(clips.reduce((sum,clip)=>sum+clip.length,0))
  let offset=0
  for(const clip of clips) {
    output.set(clip,offset)
    offset+=clip.length
  }
  return output
}

let queue=Promise.resolve()
self.onmessage=({data})=>{
  queue=queue.then(async()=>{
    cache??=await caches.open(data.cacheName)
    root=data.root
    const audio=await speak(data.text,data.voice,data.speed)
    self.postMessage({id:data.id,audio},{transfer:[audio.buffer]})
  }).catch(()=>{
    self.postMessage({id:data.id,error:true})
  })
}
