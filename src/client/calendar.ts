import {ArrowRight,Calendar,ChevronLeft,ChevronRight,Share,Sunrise} from 'lucide'
import {chapter,daily,dayKey,passage,preferred,reference,reportView,type Reading} from './scripture.ts'
import {newPlan,readingRow} from './plans.ts'
import {credit,editionLink} from './settings.ts'
import type {Study} from '../shared/study.ts'
import {$,art,bookmark,button,continueReading,esc,icon,main} from './ui.ts'

export const compact=matchMedia('(max-width:760px)')
export type CalendarView={today:string, selectedDay:string, month:Date}

const arrows = (prefix:string,label:string) => `<div class="controls">${button(prefix+' -1','Previous '+label,ChevronLeft)}${button(prefix+' 1','Next '+label,ChevronRight)}</div>`
const dateLabel = (d:Date,fmt:Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-US',fmt)
const fullDate = (d:Date) => dateLabel(d,{weekday:'long',month:'long',day:'numeric',year:'numeric'})
function heading(text:string,path:string) {
  return `<h2><a href="#${path}">${text}${icon(ChevronRight,21)}</a></h2>`
}

export function calendar(state:Study,view:CalendarView,page:'today'|'diary'): string {
  const {today,selectedDay,month}=view
  const week=page==='today' && compact.matches
  const first=week?new Date():new Date(month)
  if (week) first.setDate(first.getDate()-first.getDay())
  const length=week?7:new Date(month.getFullYear(),month.getMonth()+1,0).getDate()
  const slots = Array.from({length},(_,i)=>{
    const date = new Date(first)
    date.setDate(first.getDate()+i)
    const day = dayKey(date)
    const read = state.diary[day]?.at(-1)
    return `<button data-action="day ${day}" aria-label="${fullDate(date)}${read?', read':''}" class="${day===today?'today ':''}${page==='diary' && selectedDay===day?'selected ':''}${read?'read':''}">${read?art(read.art):''}<span>${date.getDate()}</span></button>`
  })
  return `<div class="calendar">
    <div class="line"><strong>${dateLabel(month,{month:'long',year:'numeric'})}</strong>${arrows('month','month')}</div>
    <div class="dates">${[...'SMTWTFS'].map(d=>`<span>${d}</span>`).join('')}
    ${'<i></i>'.repeat(first.getDay())}${slots.join('')}</div></div>`
}

export function home(state:Study,view:CalendarView): Promise<Reading> {
  const {today}=view
  view.month=new Date(today.slice(0,7)+'-01T12:00')
  view.selectedDay=today
  const key = daily(today)
  const rows = state.plans.map(p=>{
    const i=p.days.findIndex(d=>!d.done)
    return i<0?'':readingRow(state,p,i)
  }).join('')
  main.innerHTML = `<div class="line title"><h1>Today</h1><a class="date" href="#diary">${icon(Calendar,17)}${fullDate(new Date())}</a></div>
    <article class="hero">
      <div class="eyebrow">${icon(Sunrise,21)}Verse of the day</div>
      <blockquote></blockquote>
      <div class="citation">${reference(key)} <span>·</span> <span id="translation">Loading…</span></div>
      <div class="actions"><a class="primary" href="#read/${key}">Read chapter ${icon(ArrowRight,18)}</a>${bookmark(state,key)}${button('share '+key,'Share verse',Share, 'icon',19)}</div>
    </article>
    ${continueReading(state,'link resume')}
    <div class="columns">
      <div class="feed">
        <div class="line">${heading('My plans','plans')}${newPlan}</div>
        <div class="stories">${state.plans.map(plan=>`<a href="#plan/${plan.id}">${art(plan.art)}<span>${esc(plan.name)}</span></a>`).join('') || 'Create a plan to choose your readings.'}</div>
        <h2>Today’s readings</h2>${rows||'<p>No readings left. <a class="link" href="#bible">Open the Bible</a></p>'}
      </div>
      <aside><div class="line">${heading('Reading diary','diary')}</div>${calendar(state,view,'today')}</aside>
    </div>
    <small id="credit"></small>`
  const target = $('blockquote')
  const dailyReading=chapter(key)
  dailyReading.then(current=>{
    if (!target.isConnected) return
    const {verses,version}=current
    $('#translation').innerHTML=version===preferred?version:`KJV · ${preferred} unavailable · ${editionLink(key,preferred)}`
    $('#credit').innerHTML=credit(current)
    const text = passage(verses,key)
    target.innerHTML = (text.startsWith('“')?'':'“')+esc(text).replaceAll('LORD','<span class="caps">Lord</span>')+(text.endsWith('”')?'':'”')
    target.classList.toggle('long',text.length>65)
    reportView(current)
  }).catch(()=> target.innerHTML='<button data-action="reload">Load verse again</button>')
  return dailyReading
}

export function diary(state:Study,view:CalendarView) {
  const {today,selectedDay}=view
  const key=daily(selectedDay)
  main.innerHTML = `<div class="line title"><h1>Reading diary</h1><button data-action="day ${today}" class="link">Today</button></div>
  <div class="columns diary"><aside>${calendar(state,view,'diary')}</aside><section><h2>${fullDate(new Date(selectedDay+'T12:00'))}</h2>
    <div class="row"><a href="#read/${key}">${icon(Sunrise,28)}<div><small>Verse of the day</small><h3>${reference(key)}</h3></div>${icon(ChevronRight)}</a></div>
    ${state.diary[selectedDay]?.map(item=>`<div class="row"><a href="#read/${item.key}">${art(item.art)}<h3>${reference(item.key)}</h3></a>${bookmark(state,item.key)}</div>`).join('') || '<p>No readings recorded for this day.</p>'}
    </section></div>`
}
