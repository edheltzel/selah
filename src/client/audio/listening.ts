import {ArrowUpRight,Pause,Play,Square} from 'lucide'
import {book,library,reference,type Reading} from '../scripture.ts'
import {chooseVoice,voiceDownloads} from './voice-picker.ts'
import {shutdown,synthesize,type KokoroVoice} from './kokoro.ts'
import {editionIds} from '../settings.ts'
import {$,icon,modal,popup,tell} from '../ui.ts'

let stop:(()=>void) | undefined
export function stopListening() {
  stop?.()
  stop=undefined
}

export function listen(base:string,start:number,current:Reading,display:(edition:Reading,temporary?:boolean)=>void) {
  const legacy=current.version==='NLT' && !current.fumsToken
  const version=legacy?'KJV':current.version
  popup('Listen to '+reference(base),`<h3>Hands-free with YouVersion</h3>
    <p>Choose a recording, tap Play in the Bible App, then lock your phone. Audio starts at verse 1 and needs internet.</p>
    <div class="narration">
      ${Object.entries(editionIds).map(([v,id])=>`<a class="link" href="https://www.bible.com/audio-bible/${id}/${base}.${v}" target="_blank" rel="noreferrer">${v} audio ${icon(ArrowUpRight,16)}</a>`).join('')}
    </div>
    <div class="device">
      <h3>Follow along in Selah</h3>
      ${!legacy && !current.ttsAllowed?`<p>Device speech isn’t available for ${version}. Choose ${version} audio above to hear the recording.</p>`:`
      <p>Play ${version} from verse ${start}. Leaving this screen stops playback.</p>
      <div id="speech-options">
        <label>Reading voice<select id="voice"></select></label>
        <label>Speed<select id="speed"><option value="0.8">0.8×</option><option value="1" selected>1×</option><option value="1.2">1.2×</option></select></label>
        <button class="primary" id="play" disabled>${icon(Play,16)} Play ${version}</button>
      </div>
      <small role="status" id="voice-status"></small>
      ${voiceDownloads}
      <details class="speak-tip"><summary>Set up an English voice</summary>
        <p>On Android, search Settings for Text-to-speech output and install English voice data. On iPhone, open Accessibility, then Read &amp; Speak and Voices.</p>
      </details>`}
    </div>`)
  if (!legacy && !current.ttsAllowed) return
  let playback:Reading|undefined=legacy?undefined:current
  const status=$('#voice-status')
  const picker=chooseVoice(()=>!!playback)
  if (!playback) {
    const [id='',chapter]=base.split('.')
    library().then(data=>{
      const verses=data[id]?.[Number(chapter)-1]
      if (!verses || verses.length!==book(id)[1][Number(chapter)-1]) throw Error('Missing chapter')
      playback={version:'KJV',verses,ttsAllowed:true}
      picker.refresh()
    }).catch(()=>{
      status.textContent='KJV text unavailable. Reconnect and try again.'
    })
  }
  $('#play').onclick=()=>{
    if (document.hidden) return
    const voice=picker.selected()
    if (!voice || !playback) return
    const rate=Number($<HTMLSelectElement>('#speed').value)
    modal.close()
    if (legacy) display(playback,true)
    playChapter(version,playback.verses,start,voice,rate,()=>{
      if (legacy) display(current)
    })
  }
}

function playChapter(version:Reading['version'],verses:Reading['verses'],start:number,voice:SpeechSynthesisVoice|KokoroVoice,rate:number,restore:()=>void) {
  const player=$('#player')
  const listenButton=$('#listen')
  listenButton.hidden=true
  player.innerHTML=`<span id="position"></span>
    <button class="link" id="pause">${icon(Pause,16)} Pause</button>
    <button class="link" id="stop">${icon(Square,16)} Stop</button>`
  const pause=$('#pause')
  const position=$('#position')
  let index=start-1
  let marked:HTMLElement | undefined
  let cancel=()=>{}
  stop=()=>{
    cancel()
    marked?.classList.remove('speaking')
    player.replaceChildren()
    listenButton.hidden=false
    restore()
  }
  function mark() {
    marked?.classList.remove('speaking')
    marked=$('#v'+(index+1))
    marked.classList.add('speaking')
    const rect=marked.getBoundingClientRect()
    if (rect.top<$('.reader .title').getBoundingClientRect().bottom || rect.bottom>window.innerHeight-88) marked.scrollIntoView({block:'center'})
    position.textContent=version+' · Verse '+(index+1)
  }
  function fail() {
    stopListening()
    tell('Could not play this voice. Try another one.')
  }
  $('#stop').onclick=stopListening
  if (typeof voice==='string') {
    let closed=false
    let paused=false
    let source:AudioBufferSourceNode|undefined
    let context:AudioContext
    try {context=new AudioContext()} catch {return fail()}
    cancel=()=>{
      closed=true
      source?.stop()
      shutdown()
      void context.close()
    }
    pause.onclick=()=>{
      paused=!paused
      pause.innerHTML=paused?icon(Play,16)+' Resume':icon(Pause,16)+' Pause'
      const change=paused?context.suspend():context.resume()
      change.catch(()=>{if (!closed) fail()})
    }
    const next=()=>{
      while (index<verses.length && typeof verses[index]!=='string') index++
      const line=verses[index]
      return typeof line==='string'?synthesize(line,voice,rate).catch(()=>null):undefined
    }
    async function narrate() {
      position.textContent='Preparing voice…'
      await context.resume()
      if (closed) return
      let audio=next()
      while (audio && !closed) {
        const samples=await audio
        if (closed) return
        if (!samples?.length) return fail()
        const clip=context.createBufferSource()
        source=clip
        const buffer=context.createBuffer(1,samples.length,24000)
        buffer.getChannelData(0).set(samples)
        clip.buffer=buffer
        clip.connect(context.destination)
        const ended=new Promise<void>(resolve=>{clip.onended=()=>resolve()})
        mark()
        clip.start()
        index++
        audio=next()
        await ended
        if (closed) return
        clip.disconnect()
        source=undefined
        marked?.classList.remove('speaking')
        position.textContent='Preparing verse…'
      }
      if (!closed) stopListening()
    }
    void narrate().catch(()=>{if (!closed) fail()})
    return
  }
  const device=voice
  const synth=window.speechSynthesis
  let active:SpeechSynthesisUtterance | undefined
  cancel=()=>{
    if (!active) return
    active=undefined
    synth.cancel()
  }
  function speak() {
    while (verses[index]===null || typeof verses[index]==='number') index++
    const text=verses[index]
    if (typeof text!=='string') return stopListening()
    mark()
    const utterance=new SpeechSynthesisUtterance(text)
    active=utterance
    utterance.voice=device
    utterance.lang=device.lang
    utterance.rate=rate
    utterance.onend=()=>{
      if (active!==utterance) return
      active=undefined
      index++
      speak()
    }
    utterance.onerror=()=>{
      if (active!==utterance) return
      fail()
    }
    synth.speak(utterance)
  }
  pause.onclick=()=>{
    if (!active) {
      speak()
      pause.innerHTML=icon(Pause,16)+' Pause'
    } else {
      cancel()
      pause.innerHTML=icon(Play,16)+' Resume'
    }
  }
  speak()
}
