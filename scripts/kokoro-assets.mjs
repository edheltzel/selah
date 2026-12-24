import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
import {build} from 'rolldown'

const root='public/kokoro-v1/'
const repo='onnx-community/Kokoro-82M-v1.0-ONNX'
const revision='1939ad2a8e416c0acfeecc08a694d14ef25f2231'
const source='https://huggingface.co/'+repo+'/resolve/'+revision+'/'
const voices={
  af_heart:'d583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b',
  am_michael:'1d1f21dd8da39c30705cd4c75d039d265e9bc4a2a93ed09bc9e1b1225eb95ba1',
  bf_emma:'669fe0647f9dd04fcab92f1439a40eeb4c8b4ab1f82e4996fe3d918ce4a63b73',
  bm_george:'c4b235a4c1f2cd3b939fed08b899ce9385638b763f7b73a59616c4fc9bd6c9bc'
}
const hashes={}
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')

async function save(name,bytes) {
  hashes[name]={bytes:bytes.length,hash:hash(bytes)}
  await writeFile(root+name,bytes)
}

async function fetchAsset(path) {
  if (process.env.SELAH_USE_HF_CLI==='1') {
    const file=execFileSync('hf',['download',repo,path,'--revision',revision,'--quiet'],{encoding:'utf8',timeout:540000})
    return readFile(file.trim())
  }
  for(const timeout of [240000,540000]) {
    console.log('Fetching Kokoro '+path)
    try {
      const response=await fetch(source+path,{signal:AbortSignal.timeout(timeout)})
      if (response.ok) return Buffer.from(await response.arrayBuffer())
      await response.body?.cancel()
      if (response.status!==408 && response.status!==429 && response.status<500) throw Error('HTTP '+response.status)
      throw new TypeError('HTTP '+response.status)
    } catch (error) {
      const message='Kokoro download failed for '+path+' ('+error.message+')'
      if (timeout===540000 || !(error instanceof TypeError || error.name==='TimeoutError')) throw Error(message)
      console.warn(message+'. Retrying once.')
      await delay(2000)
    }
  }
}

async function asset(path,expected,files) {
  let bytes
  try {
    bytes=Buffer.concat(await Promise.all(files.map(file=>readFile(root+file))))
  } catch (error) {
    if (error.code!=='ENOENT') throw error
  }
  const download=!bytes || hash(bytes)!==expected
  if (download) {
    bytes=await fetchAsset(path)
    if (hash(bytes)!==expected) throw Error('Kokoro checksum failed for '+path)
  }
  const size=Math.ceil(bytes.length/files.length)
  for(const [i,file] of files.entries()) {
    const part=bytes.subarray(i*size,(i+1)*size)
    hashes[file]={bytes:part.length,hash:hash(part)}
    if (download) await writeFile(root+file,part)
  }
}
await mkdir(root,{recursive:true})
await asset('onnx/model_quantized.onnx','fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478',['model-0.bin','model-1.bin','model-2.bin','model-3.bin'])
for(const [name,digest] of Object.entries(voices)) await asset('voices/'+name+'.bin',digest,[name+'.bin'])
await save('ort.bin',await readFile(new URL(import.meta.resolve('onnxruntime-web/ort-wasm-simd-threaded.wasm'))))
const {output}=await build({input:'src/client/audio/kokoro-worker.ts',platform:'browser',write:false,output:{format:'esm',minify:true}})
if(output.length!==1 || output[0].type!=='chunk' || output[0].imports.length) throw Error('Expected a standalone voice worker')
await save('worker.js',Buffer.from(output[0].code))
await writeFile(root+'manifest.json',JSON.stringify(hashes))
