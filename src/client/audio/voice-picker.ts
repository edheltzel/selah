import {available,install,remove,type KokoroVoice} from './kokoro.ts'
import {$,modal} from '../ui.ts'

const names={af_heart:'Heart',am_michael:'Michael',bf_emma:'Emma',bm_george:'George'} satisfies Record<KokoroVoice,string>
const key='selah.voice'
const id=(voice:KokoroVoice)=>'kokoro:'+voice
const label=(voice:KokoroVoice)=>names[voice]+' · '+(voice.startsWith('a')?'US':'UK')
const catalog=Object.keys(names) as KokoroVoice[]

export const voiceDownloads=location.protocol==='file:'?'':`
  <details class="speak-tip" id="kokoro-options">
    <summary>Preview &amp; download Kokoro voices</summary>
    <label>Natural voice<select id="kokoro-voice">${catalog.map(v=>`<option value="${v}">${label(v)}</option>`).join('')}</select></label>
    <div class="voice-actions">
      <button class="link" id="kokoro-preview">Preview</button>
      <button class="primary" id="kokoro-download" disabled>Download</button>
      <button class="link" id="kokoro-remove" hidden>Remove</button>
    </div>
    <progress id="kokoro-progress" max="1" aria-label="Downloading voice" hidden></progress>
    <small id="kokoro-status" role="status">Checking downloads…</small>
  </details>`

export function chooseVoice(ready:()=>boolean) {
  const synth=window.speechSynthesis
  const select=$<HTMLSelectElement>('#voice')
  const play=$<HTMLButtonElement>('#play')
  const options=$('#speech-options')
  const status=$('#voice-status')
  let saved=localStorage.getItem(key)
  let voices:SpeechSynthesisVoice[]=[]
  let installed:KokoroVoice[]=[]
  let pending=false
  let onSelection=()=>{}
  const controller=new AbortController()
  const {signal}=controller
  function refresh() {
    if (signal.aborted) return
    voices=window.SpeechSynthesisUtterance && synth?synth.getVoices().filter(v=>v.localService && /^en([-_]|$)/i.test(v.lang)):[]
    select.replaceChildren(...installed.map(v=>new Option(label(v)+' · Kokoro',id(v))),...voices.map(v=>new Option(v.name+' · '+v.lang,v.voiceURI)))
    const preferred=Array.from(select.options).find(o=>o.value===saved)
    select.value=preferred?.value ?? (voices.find(v=>v.default)??voices[0])?.voiceURI ?? select.options[0]?.value ?? ''
    options.hidden=!select.length
    play.disabled=pending || !ready() || !select.length
    if (!select.length) status.textContent='No English voice found. '+(voiceDownloads?'Download a voice to listen.':'Install an English voice on this device.')
    else status.textContent=preferred?'Preferred voice on this device.':'Choosing a voice saves it on this device.'
  }
  function save(value:string) {
    saved=value
    refresh()
    onSelection()
    try {
      if (value) localStorage.setItem(key,value)
      else localStorage.removeItem(key)
    } catch {status.textContent='This browser could not save your preference.'}
  }
  select.onchange=()=>save(select.value)
  refresh()
  synth?.addEventListener('voiceschanged',refresh,{signal})
  modal.addEventListener('close',()=>controller.abort(),{once:true})
  window.addEventListener('pagehide',()=>{controller.abort();modal.close()},{signal})
  if (voiceDownloads) downloads()
  function downloads() {
    const panel=$<HTMLDetailsElement>('#kokoro-options')
    const choice=$<HTMLSelectElement>('#kokoro-voice')
    const preview=$<HTMLButtonElement>('#kokoro-preview')
    const download=$<HTMLButtonElement>('#kokoro-download')
    const discard=$<HTMLButtonElement>('#kokoro-remove')
    const progress=$<HTMLProgressElement>('#kokoro-progress')
    const info=$('#kokoro-status')
    const selected=()=>catalog.find(v=>v===choice.value) ?? 'af_heart'
    choice.value=catalog.find(v=>id(v)===saved) ?? 'af_heart'
    let sample:HTMLAudioElement|undefined
    let transfer:AbortController|undefined
    let partial=false
    function stopSample() {
      sample?.pause()
      sample=undefined
      preview.textContent='Preview'
    }
    signal.addEventListener('abort',()=>{
      transfer?.abort()
      stopSample()
    })
    panel.ontoggle=()=>{
      if (panel.open) panel.scrollIntoView({block:'nearest'})
      else stopSample()
    }
    choice.addEventListener('change',stopSample)
    document.addEventListener('visibilitychange',()=>{
      if (document.hidden) stopSample()
    },{signal})
    preview.onclick=()=>{
      if (document.hidden) return
      if (sample) return stopSample()
      const audio=new Audio('/voice-samples/'+names[selected()]+'.mp3')
      sample=audio
      preview.textContent='Stop preview'
      audio.onended=()=>{if (sample===audio) stopSample()}
      audio.play().catch(()=>{
        if (sample!==audio) return
        stopSample()
        info.textContent='Preview unavailable. Check your connection.'
      })
    }
    function update() {
      const v=selected()
      const has=installed.includes(v)
      choice.disabled=pending
      preview.disabled=pending
      discard.hidden=!has && !partial
      discard.textContent=partial?'Clear partial download':'Remove'
      discard.disabled=pending
      download.hidden=has && saved===id(v)
      download.textContent=transfer?'Cancel':has?'Use voice':'Download'
      download.disabled=pending && !transfer
      progress.hidden=!transfer
      info.textContent=has?(saved===id(v)?'Ready for offline narration.':'Downloaded on this device.'):
        partial?'A voice download is incomplete. Resume it or clear the files.':
        installed.length?'About 0.5 MB. The speech model is already here.':'About 109 MB for the first voice, then 0.5 MB each. Use Wi-Fi for the first download.'
    }
    if (!window.isSecureContext || !('caches' in window) || !window.AudioContext || !window.WebAssembly || !window.Worker) {
      info.textContent='Downloads need a secure browser with local storage. Try Safari or Chrome over HTTPS.'
      return
    }
    pending=true
    refresh()
    available().then(list=>{
      if (signal.aborted) return
      installed=list.installed
      partial=list.partial
      pending=false
      refresh()
      onSelection=update
      choice.onchange=update
      update()
    },()=>{
      pending=false
      refresh()
      info.textContent='Voice storage unavailable. Allow site data and try again.'
    })
    async function change(uninstall:boolean) {
      if (transfer) return transfer.abort()
      if (pending) return
      const voice=selected()
      stopSample()
      if (!uninstall && installed.includes(voice)) {
        save(id(voice))
        update()
        return
      }
      pending=true
      if (!uninstall) transfer=new AbortController()
      progress.value=0
      update()
      refresh()
      info.textContent=uninstall?'Removing voice…':'Starting download…'
      let error=''
      try {
        if (transfer) {
          let percent=-1
          await install(voice,fraction=>{
            const next=Math.floor(fraction*100)
            if (next===percent) return
            percent=next
            progress.value=fraction
            info.textContent='Downloading '+names[voice]+' · '+percent+'%'
          },transfer.signal)
        } else await remove(partial?null:voice)
        if (signal.aborted) return
        const list=await available()
        installed=list.installed
        partial=list.partial
        if (signal.aborted) return
        if (uninstall) {
          if (saved===id(voice)) save('')
        } else if (installed.includes(voice)) save(id(voice))
        else error='Voice unavailable. Try downloading again.'
      } catch {
        error=transfer?.signal.aborted?'Download cancelled.':uninstall?'Could not remove the voice. Try again.':'Download failed. Check storage and connection, then retry.'
      } finally {
        pending=false
        transfer=undefined
        refresh()
        update()
        if (error) info.textContent=error
      }
    }
    download.onclick=()=>change(false)
    discard.onclick=()=>change(true)
  }
  return {refresh,selected:()=>installed.find(v=>id(v)===select.value) ?? voices.find(v=>v.voiceURI===select.value)}
}
