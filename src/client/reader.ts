import {ArrowLeft,BookOpen,Bookmark,Check,ChevronLeft,ChevronRight,Copy,Headphones,Highlighter,PenLine,Share,Type} from 'lucide'
import {book,chapter,chapterKey,dayKey,ids,nextChapter,passage,preferred,reference,reportView,translations,verseStart,type Reading} from './scripture.ts'
import {listen} from './audio/listening.ts'
import type {Plan,Study} from '../shared/study.ts'
import {credit,editionPicker,editionLink,editionUrl} from './settings.ts'
import {$,bookmark,button,esc,icon,main,modal,popup,tell} from './ui.ts'

export type PlanReading={plan:Plan,index:number}
let pending:{timer:number,commit:()=>void} | undefined
export function settlePlace(keep:boolean) {
  if (!pending) return
  const {timer,commit}=pending
  clearTimeout(timer)
  pending=undefined
  if (keep) commit()
}

export function markRead(state:Study,base:string,read:boolean) {
  const marks=state.read??={}
  if (read) marks[base]=true
  else delete marks[base]
  state.last=read?nextChapter(base)??base:base
  delete state.verse
}

export function readLabel(state:Study,base:string) {
  return icon(Check,18)+(state.read?.[base]?' Mark unread':' Mark chapter read')
}

function trackPlace(state:Study,base:string,target:HTMLElement,save:()=>boolean) {
  let settled=window.scrollY
  const title=$('.reader .title')
  const next=nextChapter(base)
  const commit=()=>{
    if (!target.isConnected) return
    const finished=!!(state.read?.[base] && state.last && next && chapterKey(state.last)===next)
    if (finished) return
    if ($('header').getBoundingClientRect().bottom>0) return
    const verses=[...target.querySelectorAll('.verse')]
    if (!verses[0]) return
    const line=Math.max(title.getBoundingClientRect().bottom,parseFloat(getComputedStyle(verses[0]).scrollMarginTop))
    const current=verses.find(node=>node.getBoundingClientRect().bottom>line)
    if (!current) return
    const verse=Number(current.id.slice(1))
    if (verse===state.verse && state.last && chapterKey(state.last)===base) return
    if (!state.last || chapterKey(state.last)!==base) state.last=base
    state.verse=verse
    save()
  }
  const track=()=>{
    if (!target.isConnected) return document.removeEventListener('scroll',track)
    if (window.scrollY===settled) return
    settled=window.scrollY
    settlePlace(false)
    pending={commit,timer:window.setTimeout(()=>settlePlace(true),1000)}
  }
  document.addEventListener('scroll',track,{passive:true})
}

export function reader(state:Study,key:string,reading:PlanReading | undefined,resume:boolean,save:()=>boolean,savePlace:()=>boolean,onReading:(current:Reading)=>void) {
  const [id='',number,from,to=from]=key.split('.')
  const c=Number(number)
  const base=id+'.'+c
  const item=reading?.plan.days[reading.index]
  const previous = c>1 ? id+'.'+(c-1) : ids[ids.indexOf(id)-1]
  const next = nextChapter(base)
  const back = reading ? `<a href="#plan/${reading.plan.id}" class="link">${icon(ArrowLeft,17)} ${esc(reading.plan.name)} · Day ${reading.index+1}</a>` : `<a href="#bible/${id}" class="link">${icon(BookOpen,18)} ${book(id)[0]} ${icon(ChevronRight,16)}</a>`
  main.innerHTML=`<section class="narrow reader">
    <div class="title"><div class="line">${back}<div class="controls"><button class="link" id="listen">${icon(Headphones,18)} Listen</button>${button('profile','Text size',Type)}${bookmark(state,base)}</div></div><div id="player"></div></div>
    <div class="center"><div class="eyebrow">Loading…</div><h1>${reference(base)}</h1>
    ${from?`<p>${reference(key)}</p>`:''}${editionPicker()}<div id="edition" role="status"></div></div>
    <div id="verses" style="font-size:${state.size}px">Loading chapter…</div>
    <div id="source"></div>
    <div class="line end">
      ${previous?`<a aria-label="Previous chapter" class="icon" href="#read/${c>1?previous:previous+'.'+book(previous)[1].length}">${icon(ChevronLeft)}</a>`:'<span></span>'}
      <div id="complete"></div>
      ${next?`<a aria-label="Next chapter" class="icon" href="#read/${next}">${icon(ChevronRight)}</a>`:'<span></span>'}
    </div></section>`
  const target=$('#verses')
  function display(current:Reading,temporary=false) {
    onReading(current)
    const {verses,version}=current
    $('.reader .eyebrow').textContent=translations[version]
    $('#source').innerHTML=version==='KJV'?'':`<small>${credit(current)}</small>${editionLink(key,version)}`
    $('#edition').innerHTML=version===preferred || temporary?'':`<p>${preferred} unavailable. Showing KJV.</p>${editionLink(key,preferred)}`
    target.innerHTML = verses.map((text,i)=>{
      if (typeof text!=='string') return ''
      const n=i+1
      let end=n
      while (verses[end]===n) end++
      const k=base+'.'+n+(end>n?'.'+end:'')
      return `<button id="v${n}" data-action="verse ${k}" class="verse ${end>=Number(from) && n<=Number(to)?'focus':''} ${state.highlights[k]?'highlight':''}"><sup>${end>n?n+'–'+end:n}</sup>${esc(text)} ${state.notes[k]?icon(PenLine,15):''}${state.saved[k]?icon(Bookmark,15):''}</button>`
    }).join('')
  }
  const listenButton=$<HTMLButtonElement>('#listen')
  listenButton.disabled=true
  chapter(key).then(async current=>{
    if (!target.isConnected) return
    display(current)
    reportView(current)
    listenButton.disabled=false
    listenButton.onclick=()=>listen(base,verseStart(current.verses,Number(from||1)),current,display)
    const complete = item && reading ? `<button class="primary" data-action="finish">${icon(Check,18)} ${item.done?'Mark unread':'Complete day '+(reading.index+1)}</button>` : `<button class="primary" data-action="read ${base}">${readLabel(state,base)}</button>`
    $('#complete').innerHTML = complete
    const entries=state.diary[dayKey()]??=[]
    const first=!entries.some(x=>x.key===key)
    if (first) entries.push({key,art:item?.cover??reading?.plan.art??ids.indexOf(id)%9})
    const same=from?resume && state.last===key:state.last && chapterKey(state.last)===base
    const place=same?state.verse:undefined
    const finished=state.read?.[base] && state.last && chapterKey(state.last)===next
    if (!finished && (state.last!==key || state.verse!==place)) {
      state.last=key
      if (!place) delete state.verse
      save()
    } else if (first) save()
    const restore=()=>[...target.querySelectorAll('.verse')].findLast(node=>Number(node.id.slice(1))<=Number(place))?.scrollIntoView()
    history.scrollRestoration=place?'manual':'auto'
    if (place) restore()
    else if (from && +from>2) document.querySelector('.verse.focus')?.scrollIntoView({block:'center'})
    trackPlace(state,base,target,savePlace)
    if (!place) return
    const restored=window.scrollY
    await document.fonts.ready
    if (target.isConnected && window.scrollY===restored) restore()
  }).catch(()=>target.innerHTML='<button class="link" data-action="reload">Chapter unavailable. Try again</button>')
}

export function verseMenu(state:Study,key:string,current:Reading) {
  const actions=[['bookmark',Bookmark,state.saved[key]?'Remove bookmark':'Bookmark'],['highlight',Highlighter,state.highlights[key]?'Remove highlight':'Highlight'],['note',PenLine,state.notes[key]?'Edit note':'Add note'],['share',Share,'Share verse']] as const
  popup(reference(key)+' · '+current.version,`<p class="quote">${esc(passage(current.verses,key))}</p>
    <div class="menu">${actions.map(([act,shape,label])=>`<button data-action="${act} ${key}">${icon(shape)}${label}</button>`).join('')}</div>`)
}

export async function share(key:string,reading:Promise<Reading>) {
  try {
    const current=await reading
    const {verses,version}=current
    const text=current.fumsToken?reference(key)+' ('+version+') '+editionUrl(key,version):passage(verses,key)+' ('+reference(key)+', '+version+')'
    popup('Share verse',`<p class="quote">${esc(text)}</p><button class="primary" data-action="copy">${icon(Copy,17)} Copy ${current.fumsToken?'link':'verse'}</button>`)
  } catch {tell('Could not load the verse. Try again.')}
}

export async function copyVerse() {
  try {
    await navigator.clipboard.writeText($('.quote').textContent)
    modal.close()
    tell('Copied')
  } catch { tell('Select the verse text to copy it.') }
}
