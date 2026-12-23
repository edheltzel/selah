import {ArrowUpRight,Pause,Play,Square} from 'lucide'
import {book,library,reference,type Reading} from './scripture.ts'
import {editionIds} from './settings.ts'
import {$,icon,modal,popup,tell} from './ui.ts'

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
      <p>Keep this screen open to hear ${version} from verse ${start}. Resume restarts the current verse.</p>
      <div id="speech-options">
        <label>Device voice<select id="voice"></select></label>
        <label>Speed<select id="speed"><option value="0.8">0.8×</option><option value="1" selected>1×</option><option value="1.2">1.2×</option></select></label>
        <button class="primary" id="play" disabled>${icon(Play,16)} Play ${version}</button>
      </div>
      <small role="status" id="voice-status"></small>
      <details class="speak-tip"><summary>Set up an English voice</summary>
        <p>On Android, search Settings for Text-to-speech output and install English voice data. On iPhone, open Accessibility, then Read &amp; Speak and Voices.</p>
      </details>`}
    </div>`)
  if (!legacy && !current.ttsAllowed) return
  const options=$('#speech-options')
  const status=$('#voice-status')
  const synth=window.speechSynthesis
  if (!synth || !window.SpeechSynthesisUtterance) {
    options.hidden=true
    status.textContent='This browser doesn’t support read aloud.'
    return
  }
  const select=$<HTMLSelectElement>('#voice')
  const play=$<HTMLButtonElement>('#play')
  let voices:SpeechSynthesisVoice[]=[]
  let playback:Reading|undefined=legacy?undefined:current
  function refresh() {
    const previous=select.value
    voices=synth.getVoices().filter(v=>v.localService && /^en([-_]|$)/i.test(v.lang))
    select.replaceChildren(...voices.map(v=>new Option(v.name+' · '+v.lang,v.voiceURI)))
    select.value=voices.find(v=>v.voiceURI===previous)?.voiceURI ?? (voices.find(v=>v.default)??voices[0])?.voiceURI ?? ''
    options.hidden=!voices.length
    status.textContent=voices.length?'':'No English voice found. Install an English voice on this device and try again.'
    play.disabled=!playback || !voices.length
  }
  refresh()
  synth.addEventListener('voiceschanged',refresh)
  const release=()=>synth.removeEventListener('voiceschanged',refresh)
  modal.addEventListener('close',release,{once:true})
  if (!playback) {
    const [id='',chapter]=base.split('.')
    library().then(data=>{
      const verses=data[id]?.[Number(chapter)-1]
      if (!verses || verses.length!==book(id)[1][Number(chapter)-1]) throw Error('Missing chapter')
      playback={version:'KJV',verses,ttsAllowed:true}
      play.disabled=!voices.length
    }).catch(()=>{
      release()
      options.hidden=true
      status.textContent='KJV text unavailable. Reconnect and try again.'
    })
  }
  play.onclick=()=>{
    const voice=voices[select.selectedIndex]
    if (!voice || !playback) return
    const rate=Number($<HTMLSelectElement>('#speed').value)
    modal.close()
    if (legacy) display(playback,true)
    playChapter(version,playback.verses,start,voice,rate,()=>{
      if (legacy) display(current)
    })
  }
}

function playChapter(version:Reading['version'],verses:Reading['verses'],start:number,voice:SpeechSynthesisVoice,rate:number,restore:()=>void) {
  const player=$('#player')
  const listenButton=$('#listen')
  listenButton.hidden=true
  player.innerHTML=`<span id="position"></span>
    <button class="link" id="pause">${icon(Pause,16)} Pause</button>
    <button class="link" id="stop">${icon(Square,16)} Stop</button>`
  const pause=$('#pause')
  const synth=window.speechSynthesis
  let active:SpeechSynthesisUtterance | undefined
  let index=start-1
  let marked:HTMLElement | undefined
  stop=()=>{
    if (active) {
      active=undefined
      synth.cancel()
    }
    marked?.classList.remove('speaking')
    player.replaceChildren()
    listenButton.hidden=false
    restore()
  }
  function speak() {
    while (verses[index]===null || typeof verses[index]==='number') index++
    const text=verses[index]
    if (typeof text!=='string') return stopListening()
    marked?.classList.remove('speaking')
    marked=$('#v'+(index+1))
    marked.classList.add('speaking')
    const rect=marked.getBoundingClientRect()
    if (rect.top<$('.reader .title').getBoundingClientRect().bottom || rect.bottom>window.innerHeight-88) marked.scrollIntoView({block:'center'})
    $('#position').textContent=version+' · Verse '+(index+1)
    const utterance=new SpeechSynthesisUtterance(text)
    active=utterance
    utterance.voice=voice
    utterance.lang=voice.lang
    utterance.rate=rate
    utterance.onend=()=>{
      if (active!==utterance) return
      active=undefined
      index++
      speak()
    }
    utterance.onerror=()=>{
      if (active!==utterance) return
      stopListening()
      tell('Could not play this voice. Try another one.')
    }
    synth.speak(utterance)
  }
  pause.onclick=()=>{
    if (!active) {
      speak()
      pause.innerHTML=icon(Pause,16)+' Pause'
    } else {
      active=undefined
      synth.cancel()
      pause.innerHTML=icon(Play,16)+' Resume'
    }
  }
  $('#stop').onclick=stopListening
  speak()
}
