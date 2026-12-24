import {ArrowLeft,BookOpen,Bookmark,Check,ChevronLeft,ChevronRight,Copy,Headphones,Highlighter,PenLine,Share,Type} from 'lucide'
import {book,chapter,dayKey,ids,passage,preferred,reference,reportView,translations,verseStart,type Reading} from './scripture.ts'
import {listen} from './audio/listening.ts'
import type {Plan,Study} from '../shared/study.ts'
import {credit,editionPicker,editionLink,editionUrl} from './settings.ts'
import {$,bookmark,button,esc,icon,main,modal,popup,tell} from './ui.ts'

export type PlanReading={plan:Plan,index:number}
export function reader(state:Study,key:string,reading:PlanReading | undefined,save:()=>boolean,onReading:(current:Reading)=>void) {
  const [id='',number,from,to=from]=key.split('.')
  const c=Number(number)
  const base=id+'.'+c
  const item=reading?.plan.days[reading.index]
  const previous = c>1 ? id+'.'+(c-1) : ids[ids.indexOf(id)-1]
  const next = c<book(id)[1].length ? id+'.'+(c+1) : ids[ids.indexOf(id)+1]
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
      ${next?`<a aria-label="Next chapter" class="icon" href="#read/${next.includes('.')?next:next+'.1'}">${icon(ChevronRight)}</a>`:'<span></span>'}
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
  chapter(key).then(current=>{
    if (!target.isConnected) return
    display(current)
    reportView(current)
    listenButton.disabled=false
    listenButton.onclick=()=>listen(base,verseStart(current.verses,Number(from||1)),current,display)
    const complete = item && reading ? `<button class="primary" data-action="finish">${icon(Check,18)} ${item.done?'Mark unread':'Complete day '+(reading.index+1)}</button>` : '<a class="primary" href="#today">Back to Today</a>'
    $('#complete').innerHTML = complete
    const entries=state.diary[dayKey()]??=[]
    const first=!entries.some(x=>x.key===key)
    if (first) entries.push({key,art:item?.cover??reading?.plan.art??ids.indexOf(id)%9})
    if (first || state.last!==key) {
      state.last=key
      save()
    }
    if (from && +from>2) document.querySelector('.verse.focus')?.scrollIntoView({block:'center'})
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
