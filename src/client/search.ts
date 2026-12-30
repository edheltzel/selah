import {ArrowLeft,BookOpen,Check,ChevronRight,Search} from 'lucide'
import {book,ids,library,reference,valid} from './scripture.ts'
import {editionPicker,offlineGuide} from './settings.ts'
import type {Study} from '../shared/study.ts'
import {$,continueReading,esc,icon,main,popup} from './ui.ts'

export function bible(state:Study,routeId:string) {
  const id=ids.includes(routeId)?routeId:undefined
  const bookList = (list:string[]) => list.map(k=>`<a href="#bible/${k}">${book(k)[0]}${icon(ChevronRight,16)}</a>`).join('')
  main.innerHTML = `<section class="narrow"><div class="line title"><h1>${id?book(id)[0]:'Bible'}</h1><button class="link" data-action="search">${icon(Search,18)} Search</button></div>
    ${id?`<a class="link" href="#bible">${icon(ArrowLeft,17)} All books</a><h2>Chapters</h2><div class="chapters">${book(id)[1].map((_,i)=>{
      const key=id+'.'+(i+1)
      return state.read?.[key]?`<a href="#read/${key}" class="read" aria-label="${i+1}, read">${i+1}${icon(Check,13)}</a>`:`<a href="#read/${key}">${i+1}</a>`
    }).join('')}</div>`:
    `<div class="line editions">${editionPicker()}${offlineGuide}</div>
    ${continueReading(state,'primary')}
    <h2>Old Testament</h2><div class="books">${bookList(ids.slice(0,39))}</div>
    <h2>New Testament</h2><div class="books">${bookList(ids.slice(39))}</div>`}</section>`
}

export function search() {
  popup('Search the Bible',`<input type="search" id="query" aria-label="Search the Bible" placeholder="John 3:16 or a word or phrase" autofocus><small>References open in the reader. Keyword search uses the offline KJV.</small><div id="results"></div>`)
  const field=$<HTMLInputElement>('#query')
  const target=$('#results')
  field.oninput=async ()=>{
    const q=field.value.trim().toLowerCase()
    if (!q) return target.replaceChildren()
    const match=q.match(/^(.+?)\s*(\d{1,3})(?::(\d{1,3})(?:[-–](\d{1,3}))?)?$/)
    const name=match?.[1]??q
    const parts=match?.slice(2).filter(Boolean).map(Number)
    const found=ids.filter(id=>book(id)[0].toLowerCase().startsWith(name) || id.toLowerCase()===name)
    const rows=found.map(id=>{
      const key=parts?[id,...parts].join('.'):''
      if (key&&!valid(key)) return ''
      return `<a href="#${key?'read/'+key:'bible/'+id}">${icon(BookOpen,17)} ${key?reference(key):book(id)[0]}</a>`
    }).join('')
    target.innerHTML=rows
    if (q.length<2 || match) {
      if (!rows) target.innerHTML='<p>Check the book, chapter and verse.</p>'
      return
    }
    try {
      const data=await library()
      if (field.value.trim().toLowerCase()!==q) return
      const results=[]
      outer: for (const id of ids) {
        for (const [c,verses] of (data[id]??[]).entries()) {
          for (const [v,text] of verses.entries()) {
            if (!text.toLowerCase().includes(q)) continue
            const key=`${id}.${c+1}.${v+1}`
            results.push(`<a href="#read/${key}"><div><strong>${reference(key)}</strong><p>${esc(text)}</p></div></a>`)
            if (results.length===40) break outer
          }
        }
      }
      target.innerHTML=rows+results.join('')+(results.length===40?'<p>Showing the first 40 verses. Narrow your search for more specific results.</p>':'') || '<p>No verses found.</p>'
    } catch { target.innerHTML=rows+'<p>Keyword search unavailable. Try a reference.</p>' }
  }
  field.onkeydown=e=>{if (e.key==='Enter') target.querySelector('a')?.click()}
}
