import {ArrowRight,Bookmark,Highlighter,PenLine,Trash2} from 'lucide'
import {library,passage,reference} from './scripture.ts'
import type {Study} from '../shared/study.ts'
import {$,bookmark,button,esc,icon,main,modal,popup,tell} from './ui.ts'

let noteTab:'Notes'|'Bookmarks'|'Highlights'='Notes'
export function notes(state:Study,tab?:string) {
  if (tab==='Notes' || tab==='Bookmarks' || tab==='Highlights') noteTab=tab
  const items = {'Notes':state.notes,'Bookmarks':state.saved,'Highlights':state.highlights}[noteTab]
  main.innerHTML = `<section class="narrow"><div class="title"><h1>My notes</h1></div>
    <div class="tabs">${['Notes','Bookmarks','Highlights'].map(t=>`<button data-action="tab ${t}" aria-pressed="${t===noteTab}">${t}</button>`).join('')}</div>
    ${Object.entries(items).reverse().map(([key,text])=>`<div class="row"><a href="#read/${key}"><div><h3>${reference(key)}</h3><p ${text===true?'data-preview="'+key+'"':''}>${noteTab==='Notes'?esc(text):text===true?'Open passage':esc(text)+' (KJV)'}</p></div></a>
    ${noteTab==='Notes'?button('note '+key,'Edit note',PenLine):noteTab==='Bookmarks'?bookmark(state,key):button('highlight '+key,'Remove highlight',Highlighter,'icon marked')}</div>`).join('')||`<p>Open a chapter and select a verse to add ${noteTab.toLowerCase()}.</p><a href="#bible" class="link">Browse the Bible ${icon(ArrowRight,16)}</a>`}</section>`
  const previews=main.querySelectorAll<HTMLElement>('[data-preview]')
  if (previews.length) library().then(data=>{
    for (const el of previews) {
      const key=el.dataset.preview
      if (!key) continue
      const [id='',c,v]=key.split('.')
      const verses=data[id]?.[Number(c)-1]
      if (!verses) continue
      el.textContent=(v?passage(verses,key):verses[0]+' …')+' (KJV)'
    }
  }).catch(()=>tell('Offline previews unavailable. Select a reference to read it.'))
}

export function editNote(state:Study,key:string,save:()=>boolean) {
  popup(reference(key),`<form id="note"><label>Reflection<textarea name="text" autofocus rows="6" placeholder="Write your thoughts…" required>${esc(state.notes[key]||'')}</textarea></label>
    <div class="line">${state.notes[key]?button('erase '+key,'Delete note',Trash2):'<span></span>'}<button class="primary">Save note</button></div></form>`)
  $<HTMLFormElement>('#note').onsubmit=e=>{
    e.preventDefault()
    const text=$<HTMLTextAreaElement>('#note textarea').value.trim()
    if (!text) return tell('Write a note first.')
    state.notes[key]=text
    if(save()) refreshNote(state,key)
  }
}

export function refreshNote(state:Study,key:string) {
  modal.close()
  if (main.querySelector('.tabs')) return notes(state)
  const target=document.querySelector('#v'+key.split('.')[2])
  if (!target) return
  target.querySelector('.lucide-pen-line')?.remove()
  if (state.notes[key]) target.insertAdjacentHTML('beforeend',icon(PenLine,15))
}

export function toggleMark(state:Study,key:string,act:'bookmark'|'highlight',el:HTMLElement,save:()=>boolean) {
  const collection=act==='bookmark'?state.saved:state.highlights
  const remove=!!collection[key]
  if (remove) delete collection[key]
  else collection[key]=true
  if (!save()) return
  if (main.querySelector('.reader')) {
    modal.close()
    const v=key.split('.')[2]
    if (v) {
      const target=document.querySelector('#v'+v)
      if (target) {
        target.classList.toggle('highlight',!!state.highlights[key])
        if (act==='bookmark') {
          if (remove) target.querySelector('.lucide-bookmark')?.remove()
          else target.insertAdjacentHTML('beforeend',icon(Bookmark,15))
        }
      }
    } else el.outerHTML=bookmark(state,key)
  } else if (main.querySelector('.tabs')) notes(state)
  else document.querySelectorAll(`[data-action="bookmark ${key}"]`).forEach(node=>node.outerHTML=bookmark(state,key))
  tell(remove?'Removed':act==='bookmark'?'Saved to bookmarks':'Verse highlighted')
}
