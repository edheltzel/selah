import {ArrowDown,ArrowLeft,ArrowRight,ArrowUp,Check,ChevronRight,PenLine,Plus,Trash2,X} from 'lucide'
import {book,ids,reference,valid} from './scripture.ts'
import type {Plan,Study} from '../shared/study.ts'
import {$,art,bookmark,button,esc,icon,main,popup,tell} from './ui.ts'

export function readingRow(state:Study, plan:Plan, i:number, detail=false): string {
  const item = plan.days[i]
  if (!item) return ''
  return `<div class="row">
    <a href="#read/${item.key}/${plan.id}/${i}">${detail?`<span class="number">${item.done?icon(Check):i+1}</span>`:art(item.cover??plan.art)}
    <div><h3>${esc(item.title || reference(item.key))}</h3>
    <small>${item.title?reference(item.key)+' · ':''}${detail?(item.done?'Completed':'Day '+(i+1)):esc(plan.name)+' · Day '+(i+1)+' of '+plan.days.length}</small></div></a>
    ${bookmark(state,item.key)}</div>`
}

export const newPlan = `<button class="link" data-action="new">${icon(Plus,18)} New plan</button>`

export function plans(state:Study) {
  main.innerHTML = `<section class="narrow"><div class="line title"><h1>My plans</h1>${newPlan}</div>${state.plans.map(p=>{
    const done = p.days.filter(d=>d.done).length
    return `<div class="row"><a href="#plan/${p.id}">${art(p.art)}<div><h3>${esc(p.name)}</h3><small>${done} of ${p.days.length} readings complete</small><progress value="${done}" max="${p.days.length}"></progress></div>${icon(ChevronRight)}</a></div>`
  }).join('')||'<p>Add a plan to start reading.</p>'}</section>`
}

export function planPage(state:Study,plan:Plan) {
  const i=plan.days.findIndex(d=>!d.done)
  const next=plan.days[i]
  main.innerHTML = `<section class="narrow">
    <div class="line title"><a class="link" href="#plans">${icon(ArrowLeft)} My plans</a><div class="controls">${button('edit '+plan.id,'Edit plan',PenLine)}${button('delete '+plan.id,'Delete plan',Trash2)}</div></div>
    <div class="center">${art(plan.art)}<h1>${esc(plan.name)}</h1>
    <p>${plan.days.filter(d=>d.done).length} of ${plan.days.length} readings complete</p>
    ${!next?'Plan complete':`<a class="primary" href="#read/${next.key}/${plan.id}/${i}">Read day ${i+1} ${icon(ArrowRight,18)}</a>`}</div>
    ${plan.days.map((_,i)=>readingRow(state,plan,i,true)).join('')}</section>`
}

function numbers(count:number,selected=1,first=1): string {
  return Array.from({length:count-first+1},(_,i)=>{
    const n=i+first
    return `<option value="${n}" ${n===selected?'selected':''}>${n}</option>`
  }).join('')
}

export function editor(plan:Plan | undefined,commit:(draft:Plan,choice?:'keep'|'theirs')=>void) {
  const draft:Plan=plan?structuredClone(plan):{name:'',art:6,days:[],id:crypto.randomUUID()}
  const options=ids.map(id=>`<option value="${id}">${book(id)[0]}</option>`).join('')
  popup(plan?'Edit plan':'New plan',`<form id="editor">
    <label>Plan name<input id="name" required maxlength="60" placeholder="e.g. A week of peace" value="${esc(draft.name)}" autofocus></label>
    <fieldset><legend>Cover</legend><div class="covers">${Array.from({length:9},(_,i)=>`<label><input type="radio" name="cover" value="${i}" aria-label="Cover ${i+1}" ${draft.art===i?'checked':''}>${art(i)}</label>`).join('')}</div></fieldset>
    <div id="days"></div>
    <fieldset><legend>Reading for day <span id="day-number"></span></legend>
      <div class="fields"><label>Book<select id="book">${options}</select></label><label>Chapter<select id="chapter"></select></label></div>
      <div class="fields"><label>From verse<select id="from"></select></label><label>To verse<select id="to"></select></label></div>
      <button type="button" data-action="add" class="link">${icon(Plus,17)} Add reading</button>
    </fieldset>
    <button class="primary">${plan?'Save changes':'Create plan'}</button>
    <div id="plan-conflict" hidden>
      <p>This plan was also edited in another tab.</p>
      <button type="button" data-action="keep-readings" class="link">Keep my readings</button>
      <button type="button" data-action="use-other-readings" class="link">Use the other tab's readings</button>
    </div>
    </form>`)
  const form=$<HTMLFormElement>('#editor')
  const bookField=$<HTMLSelectElement>('#book')
  const chapter=$<HTMLSelectElement>('#chapter')
  const from=$<HTMLSelectElement>('#from')
  const to=$<HTMLSelectElement>('#to')
  const count=()=>book(bookField.value)[1][chapter.selectedIndex]??0
  const updateEnd=()=>{
    to.disabled=!from.value
    to.innerHTML=from.value?numbers(count(),Number(from.value),Number(from.value)):'<option>All</option>'
  }
  const updateStart=()=>{
    from.innerHTML='<option value="">Whole chapter</option>'+numbers(count(),0)
    updateEnd()
  }
  const updateBook=()=>{
    chapter.innerHTML=numbers(book(bookField.value)[1].length)
    updateStart()
  }
  bookField.onchange=updateBook
  chapter.onchange=updateStart
  from.onchange=updateEnd
  updateBook()
  listDays(draft)
  form.onclick=e=>{
    if (!(e.target instanceof Element)) return
    const action=e.target.closest<HTMLElement>('[data-action]')?.dataset.action
    if (!action) return
    e.preventDefault()
    e.stopPropagation()
    const [act,index]=action.split(' ')
    if (act==='add') {
      const end=from.value && to.value!==from.value?to.value:''
      const key=[bookField.value,chapter.value,from.value,end].filter(Boolean).join('.')
      if (!valid(key)) return tell('Choose a valid passage.')
      draft.days.push({key})
      if (!from.value && chapter.selectedIndex<chapter.length-1) {
        chapter.selectedIndex++
        updateStart()
      }
    } else if (act==='remove'||act==='up'||act==='down') {
      const i=Number(index)
      const [item]=draft.days.splice(i,1)
      if (item && act!=='remove') draft.days.splice(i+(act==='up'?-1:1),0,item)
    } else if (act==='keep-readings'||act==='use-other-readings') {
      if (!readForm()) return
      commit(draft,act==='keep-readings'?'keep':'theirs')
      return
    }
    listDays(draft)
  }
  const readForm=()=>{
    draft.name=$<HTMLInputElement>('#name').value.trim()
    if (!draft.name) {
      tell('Give your plan a name.')
      return false
    }
    if (!draft.days.length) {
      tell('Add a reading to your plan first.')
      return false
    }
    draft.art=Number(new FormData(form).get('cover'))
    return true
  }
  form.onsubmit=e=>{
    e.preventDefault()
    if (!readForm()) return
    commit(draft)
  }
}

function listDays(draft:Plan) {
  $('#day-number').textContent=String(draft.days.length+1)
  $('#days').innerHTML=draft.days.map(({key},i)=>`<div class="line">
    <span>Day ${i+1} · ${reference(key)}</span>
    <div class="controls">${i?button('up '+i,'Move up',ArrowUp,'icon',16):''}${i<draft.days.length-1?button('down '+i,'Move down',ArrowDown,'icon',16):''}${button('remove '+i,'Remove reading',X,'icon',17)}</div></div>`).join('')
  $('#days').scrollTop=$('#days').scrollHeight
}
