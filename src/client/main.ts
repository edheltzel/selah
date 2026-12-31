import {account,downloadStudy,flush,restore,saveStudy,signout} from './account.ts'
import type {Day,Plan,Study} from '../shared/study.ts'
import {mergeGuest,parseGuest} from './guest.ts'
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
let seen=''
let page:string
let reading:Promise<Reading> | undefined
let activeDay:PlanReading | undefined

function save() {
  if (account) {
    saveStudy(state)
    return true
  }
  return saveGuest()===true
}

function plansWith(draft:Plan) {
  const plans=[...state.plans]
  const index=plans.findIndex(p=>p.id===draft.id)
  if (index<0) return [draft,...plans]
  plans[index]=draft
  return plans
}

function adoptDay(day:Day,copy:Day) {
  day.key=copy.key
  if (copy.title!==undefined) day.title=copy.title
  else delete day.title
  if (copy.cover!==undefined) day.cover=copy.cover
  else delete day.cover
  if (copy.done!==undefined) day.done=copy.done
  else delete day.done
}

function adoptPlans(next:Study['plans']) {
  const incoming=new Map(next.map(plan=>[plan.id,plan]))
  for (const plan of [...state.plans]) {
    const copy=incoming.get(plan.id)
    if (!copy) {
      state.plans.splice(state.plans.indexOf(plan),1)
      continue
    }
    plan.name=copy.name
    plan.art=copy.art
    if (plan.days.length===copy.days.length) {
      for (const [index,day] of copy.days.entries()) {
        const current=plan.days[index]
        if (current && current.key===day.key) adoptDay(current,day)
        else plan.days[index]=day
      }
    } else plan.days=copy.days
    incoming.delete(plan.id)
  }
  state.plans.push(...incoming.values())
}

function adopt(next:Study) {
  adoptPlans(next.plans)
  state.notes=next.notes
  state.saved=next.saved
  state.highlights=next.highlights
  state.diary=next.diary
  state.size=next.size
  if (next.last) state.last=next.last
  else delete state.last
  if (next.verse) state.verse=next.verse
  else delete state.verse
  if (next.read) state.read=next.read
  else delete state.read
}

function saveGuest(local:Study=state,opts?:{fromEditor?:boolean,planId?:string,existed?:boolean}) {
  if (account) return false
  try {
    const remote=guestStudy()
    const base=seen?parseGuest(seen):emptyStudy()
    const {study:next,conflict,blockedPlan}=mergeGuest(base,local,remote)
    const deleted=!!opts?.fromEditor && !!opts.planId && !!opts.existed && !remote.plans.some(p=>p.id===opts.planId)
    if (opts?.fromEditor && (blockedPlan || deleted)) {
      const {study:synced}=mergeGuest(base,state,remote)
      adopt(synced)
      const raw=localStorage.getItem('selah.v1')
      if (raw) seen=raw
      return 'conflict'
    }
    const raw=JSON.stringify(next)
    localStorage.setItem('selah.v1', raw)
    seen=raw
    adopt(next)
    if (conflict) {
      tell('This note was also changed in another tab. Both versions were kept.')
      document.body.append($('#message'))
    }
  } catch (error) {
    if (error instanceof Error && error.name==='ZodError') return false
    tell('Browser storage is full or unavailable. Changes will be lost on reload.')
    return false
  }
  return true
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
    case 'read': reader(state,id,activeDay,resume || pid==='resume',save,current=>reading=Promise.resolve(current)); break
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
    case 'new': case 'edit': {
      if (act==='edit' && !plan) return
      const existed=!!plan
      const oncommit=(draft:Plan)=>{
        if (!draft.name) return tell('Give your plan a name.')
        if (!draft.days.length) return tell('Add a reading to your plan first.')
        if (account) {
          state.plans=plansWith(draft)
          if (save()) go('plan/'+draft.id)
          return
        }
        const result=saveGuest({...state,plans:plansWith(draft)},{fromEditor:true,planId:draft.id,existed})
        if (result==='conflict') {
          const stored=guestStudy().plans.find(p=>p.id===draft.id)
          if (!stored) {
            tell('Not saved. This plan was deleted in another tab.',true)
            return
          }
          editor(stored,oncommit)
          tell('Not saved. This plan was changed in another tab, so that version is shown now. Make your changes again, then save.',true)
          return
        }
        if (result===true) go('plan/'+draft.id)
      }
      editor(plan,oncommit)
      break
    }
    case 'delete':
      if (!plan) return
      popup('Delete plan?',`<p>This removes “${esc(plan.name)}” and its progress. Your diary and notes will stay.</p><button class="primary" data-action="confirm ${key}">Delete plan</button>`)
      break
    case 'confirm':
      state.plans=state.plans.filter(p=>p!==plan)
      if (save()) go('plans')
      break
    case 'finish': {
      const reading=activeDay
      if (!reading) return
      const plan=state.plans.find(p=>p.id===reading.plan.id)
      const item=plan?.days[reading.index]
      const shown=location.hash.slice(1).split('/')[1]??''
      if (!plan || !item || item.key!==shown) {
        tell('This reading changed in another tab.')
        return
      }
      item.done=!item.done
      if (item.key.split('.').length===2) markRead(state,item.key,item.done)
      if (save()) go('plan/'+plan.id)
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

window.addEventListener('storage',event=>{
  if (account || event.key!=='selah.v1' || event.newValue==null || !state) return
  if (modal.open) {
    const box=$('#message')
    if (box.getAttribute('role')!=='alert' || !box.textContent) tell('This library was updated in another tab.')
    return
  }
  try {
    const remote=parseGuest(event.newValue)
    const base=seen?parseGuest(seen):emptyStudy()
    const {study:next,conflict}=mergeGuest(base,state,remote)
    adopt(next)
    seen=event.newValue
    if (conflict) {
      tell('This note was also changed in another tab. Both versions were kept.')
      document.body.append($('#message'))
    }
    if (page==='notes') notes(state)
  } catch { /* keep this tab's copy if the other tab wrote invalid data */ }
})

async function start() {
  try {
    state=await restore() ?? guestStudy()
    seen=JSON.stringify(state)
  } catch (error) {
    const expired=error instanceof Error && 'status' in error && error.status===401
    main.innerHTML=`<section class="narrow title"><h1>Selah</h1><p>${expired?'Your session ended. Sign in again to open your library.':'Your library could not be opened. Check your connection and try again.'}</p>
      <button class="primary" data-action="refresh">Try again</button> <button class="link" data-action="signout">Return to guest</button></section>`
    return
  }
  render()
}
void start()
