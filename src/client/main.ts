import {account,downloadStudy,flush,restore,saveStudy,signout} from './account.ts'
import type {Study} from '../shared/study.ts'
import {parseGuest} from './guest.ts'
import {dayKey,reference,selectVersion,valid,type Reading} from './scripture.ts'
import {accountForm,emptyStudy,header,offlineNlt,profile} from './settings.ts'
import {calendar,compact,diary,home,type CalendarView} from './calendar.ts'
import {editor,planPage,plans} from './plans.ts'
import {editNote,notes,refreshNote,toggleMark} from './notes.ts'
import {copyVerse,markRead,reader,readLabel,settlePlace,share,verseMenu,type PlanReading} from './reader.ts'
import {stopListening} from './audio/listening.ts'
import {bible,search} from './search.ts'
import {$,esc,main,modal,popup,tell} from './ui.ts'

const today=dayKey()
const view:CalendarView={today,selectedDay:today,month:new Date(today.slice(0,7)+'-01T12:00')}
let state:Study
let page:string
let reading:Promise<Reading> | undefined
let activeDay:PlanReading | undefined

function save() {
  if (account) {
    saveStudy(state)
    return true
  }
  return saveGuest(state)
}

function saveGuest(study:Study) {
  try {
    localStorage.setItem('selah.v1', JSON.stringify(study))
  } catch {
    tell('Browser storage is full or unavailable. Changes will be lost on reload.')
    return false
  }
  return true
}

function savePlace() {
  if (account || !state.last || !state.verse) return save()
  return saveGuest({...guestStudy(),last:state.last,verse:state.verse})
}

function go(path:string) {
  modal.close()
  if (location.hash === '#'+path) render()
  else location.hash = path
}

function render(resume=false) {
  if (!state) return
  const [route,id='',pid,position]=location.hash.slice(1).split('/')
  page=route||'today'
  stopListening()
  reading=undefined
  activeDay=undefined
  if (page==='read') {
    if (!valid(id)) return go('bible')
    const index=Number(position)
    const plan=state.plans.find(p=>p.id===pid && p.days[index]?.key===id)
    if (plan) activeDay={plan,index}
  }
  header(page==='plan'||activeDay?'plans':page==='read'?'bible':page)
  switch (page) {
    case 'bible': bible(state,id); break
    case 'plans': plans(state); break
    case 'plan': {
      const plan=state.plans.find(p=>p.id===id)
      if (!plan) return go('plans')
      planPage(state,plan)
      break
    }
    case 'diary': diary(state,view); break
    case 'notes': notes(state); break
    case 'read': reader(state,id,activeDay,resume || pid==='resume',save,savePlace,current=>reading=Promise.resolve(current)); break
    default: reading=home(state,view)
  }
}

compact.addEventListener('change',()=>{
  if (page==='today') $('.calendar').outerHTML=calendar(state,view,'today')
})

document.addEventListener('change',event=>{
  if (!(event.target instanceof HTMLSelectElement) || !event.target.classList.contains('translation-picker')) return
  try { selectVersion(event.target.value) }
  catch { tell('Translation will only change for this session.') }
  modal.close()
  render(true)
})

document.addEventListener('click',async event=>{
  if (!(event.target instanceof Element)) return
  if (event.target.closest('a') && modal.open) modal.close()
  const el=event.target.closest('button[data-action]')
  if (!(el instanceof HTMLButtonElement) || !el.dataset.action) return
  event.preventDefault()
  const [act,key='']=el.dataset.action.split(' ')
  const plan=state?.plans.find(p=>p.id===key)
  switch (act) {
    case 'close': modal.close(); break
    case 'offline-nlt': offlineNlt(); break
    case 'reload': render(); break
    case 'month':
      view.month.setMonth(view.month.getMonth()+Number(key))
      if (page==='diary') {
        view.selectedDay=dayKey(view.month)
        diary(state,view)
      } else $('.calendar').outerHTML=calendar(state,view,'today')
      break
    case 'day':
      view.selectedDay=key
      view.month=new Date(key.slice(0,7)+'-01T12:00')
      go('diary')
      break
    case 'new': case 'edit':
      if (act==='edit' && !plan) return
      editor(plan,draft=>{
        const index=state.plans.findIndex(p=>p.id===draft.id)
        if (index<0) state.plans.unshift(draft)
        else state.plans[index]=draft
        if (save()) go('plan/'+draft.id)
      })
      break
    case 'delete':
      if (!plan) return
      popup('Delete plan?',`<p>This removes “${esc(plan.name)}” and its progress. Your diary and notes will stay.</p><button class="primary" data-action="confirm ${key}">Delete plan</button>`)
      break
    case 'confirm':
      state.plans=state.plans.filter(p=>p!==plan)
      if (save()) go('plans')
      break
    case 'finish': {
      if (!activeDay) return
      const item=activeDay.plan.days[activeDay.index]
      if (!item) return
      item.done=!item.done
      if (item.key.split('.').length===2) markRead(state,item.key,item.done)
      if (save()) go('plan/'+activeDay.plan.id)
      break
    }
    case 'read':
      markRead(state,key,!state.read?.[key])
      if (save()) el.innerHTML=readLabel(state,key)
      break
    case 'search': search(); break
    case 'verse': if (reading) verseMenu(state,key,await reading); break
    case 'tab': notes(state,key); break
    case 'note': editNote(state,key,save); break
    case 'erase':
      popup('Delete note?',`<p>Remove your reflection on ${reference(key)}?</p><button class="primary" data-action="eraseNow ${key}">Delete note</button>`)
      break
    case 'eraseNow':
      delete state.notes[key]
      if (save()) refreshNote(state,key)
      break
    case 'bookmark': case 'highlight': toggleMark(state,key,act,el,save); break
    case 'share': if (reading) await share(key,reading); break
    case 'copy': await copyVerse(); break
    case 'signin': case 'signup': accountForm(state,act); break
    case 'signout':
      el.disabled=true
      try { await signout() }
      catch { el.disabled=false; tell('Could not sign out. Check your connection and retry.') }
      break
    case 'retry': flush(); break
    case 'download-study': downloadStudy(); break
    case 'refresh': location.reload(); break
    case 'profile': profile(state,save); break
  }
})

window.addEventListener('pagehide',()=>{
  stopListening()
  settlePlace(true)
})
window.addEventListener('hashchange',()=>{
  modal.close()
  settlePlace(false)
  window.scrollTo(0,0)
  render()
})
function rollover() {
  const next=dayKey()
  if (view.today===next) return
  if (view.selectedDay===view.today) {
    view.selectedDay=next
    view.month=new Date(next.slice(0,7)+'-01T12:00')
  }
  view.today=next
  if (page==='today'||page==='diary') render()
}

document.addEventListener('visibilitychange',()=>{
  if (document.hidden) {
    stopListening()
    settlePlace(true)
  }
  rollover()
})
setInterval(rollover,30000)

function guestStudy(): Study {
  const raw=localStorage.getItem('selah.v1')
  if (!raw) return emptyStudy()
  return parseGuest(raw)
}

async function start() {
  try {
    state=await restore() ?? guestStudy()
  } catch (error) {
    const expired=error instanceof Error && 'status' in error && error.status===401
    main.innerHTML=`<section class="narrow title"><h1>Selah</h1><p>${expired?'Your session ended. Sign in again to open your library.':'Your library could not be opened. Check your connection and try again.'}</p>
      <button class="primary" data-action="refresh">Try again</button> <button class="link" data-action="signout">Return to guest</button></section>`
    return
  }
  render()
}
void start()
