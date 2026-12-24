import {z} from 'zod'
import {challenge,credentials,failure,library,receipt,session,type Credentials} from '../shared/account-contract.ts'
import type {Study} from '../shared/study.ts'

const deviceKey='selah.device'
export const hosted=location.protocol!=='file:'
const device=hosted?localStorage.getItem(deviceKey):null
export let account: string | undefined

type Sync =
  | {phase:'saved'}
  | {phase:'saving',data:string}
  | {phase:'failed',data:string,error:AccountError}

let sync: Sync={phase:'saved'}
let revision=0
let saved=''

class AccountError extends Error {
  readonly status:number
  constructor(message:string,status=0) {
    super(message)
    this.status=status
  }
}

async function request<T>(action:'load'|'signin'|'signup'|'signout'|'save'|'salt',schema:z.ZodType<T>,body:unknown={}):Promise<T> {
  const response=await fetch('/api/selah/'+action,{
    method:'POST',
    headers:{'Content-Type':'application/json','X-Selah-Device':device??''},
    body:JSON.stringify(body),
    signal:AbortSignal.timeout(12000)
  })
  if (!response.headers.get('content-type')?.includes('application/json')) throw Error('Account service unavailable.')
  const result:unknown=await response.json()
  if (!response.ok) {
    const parsed=failure.safeParse(result)
    throw new AccountError(parsed.success?parsed.data.error:'Account service unavailable.',response.status)
  }
  const parsed=schema.safeParse(result)
  if (!parsed.success) throw new AccountError('Unexpected response. Your library was not updated.')
  return parsed.data
}

function home() {
  history.replaceState(null,'','#today')
  location.reload()
}

export async function restore():Promise<Study|undefined> {
  if (!device) return
  const result=await request('load',library)
  account=result.username
  revision=result.revision
  saved=JSON.stringify(result.study)
  return result.study
}

async function cloudCredentials({username,password,study}:Credentials & {study?:Study}) {
  if (!credentials.safeParse({username,password}).success) throw new AccountError('Check your username and password.')
  const hex=(bytes:Uint8Array)=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
  const salt=study?hex(crypto.getRandomValues(new Uint8Array(32))):(await request('salt',challenge,{username})).salt
  const encoder=new TextEncoder()
  const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits'])
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations:600000},key,256)
  return {username,salt,proof:hex(new Uint8Array(bits)),study}
}

export async function authenticate(action:'signup'|'signin',input:Credentials & {study?:Study}):Promise<void> {
  const result=await request(action,session,import.meta.env.MODE==='cloud'?await cloudCredentials(input):input)
  localStorage.setItem(deviceKey,result.device)
  home()
}

export async function signout():Promise<void> {
  if (device) {
    try { await request('signout',z.strictObject({})) }
    catch (error) { if (!(error instanceof AccountError && error.status===401)) throw error }
    localStorage.removeItem(deviceKey)
  }
  home()
}

export function status():void {
  const icon=document.querySelector<HTMLElement>('header .initial')
  if (icon) icon.dataset.sync=sync.phase
  const message=document.querySelector('#sync')
  if (message) {
    if (sync.phase==='failed') message.textContent=sync.error.message
    else message.textContent=sync.phase==='saving'?'Saving changes…':'Saved to your account'
  }
  const exit=document.querySelector<HTMLButtonElement>('[data-action=signout]')
  if (exit) exit.disabled=sync.phase!=='saved'
  const banner=document.querySelector<HTMLElement>('#sync-error')
  if (!banner) return
  banner.hidden=sync.phase!=='failed'
  if (sync.phase==='failed') {
    const text=banner.querySelector('span')
    const retry=banner.querySelector<HTMLButtonElement>('[data-action=retry]')
    if (text) text.textContent=sync.error.message+' Your changes are still in this tab.'
    if (retry) retry.hidden=[401,409].includes(sync.error.status)
  }
}

export function saveStudy(state:Study):void {
  const data=JSON.stringify(state)
  if (sync.phase!=='saved') {
    sync.data=data
    return
  }
  if (data!==saved) void persist(data)
}

export function flush():void {
  if (sync.phase==='failed') void persist(sync.data)
}

async function persist(first:string) {
  sync={phase:'saving',data:first}
  status()
  while (sync.phase==='saving') {
    const batch: Extract<Sync,{phase:"saving"}>=sync
    const data=batch.data
    try {
      const result=await request('save',receipt,{revision,study:JSON.parse(data)})
      revision=result.revision
      saved=data
      if (batch.data===data) sync={phase:'saved'}
    } catch (cause) {
      const error=cause instanceof AccountError?cause:new AccountError('Could not sync. Check your connection.')
      sync={phase:'failed',data:batch.data,error}
    }
  }
  status()
}

export function downloadStudy():void {
  if (sync.phase!=='failed') return
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([sync.data],{type:'application/json'}))
  a.download='Selah-study.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}

window.addEventListener('beforeunload',e=>{
  if (sync.phase!=='saved') {
    e.preventDefault()
    e.returnValue=true
  }
})
function checkDevice() {
  if (hosted && localStorage.getItem(deviceKey)!==device) home()
}
window.addEventListener('pageshow',e=>{if(e.persisted) checkDevice()})
window.addEventListener('storage',e=>{if (e.key===deviceKey || e.key===null) checkDevice()})
const canRefresh=()=>!document.hidden && account && sync.phase==='saved' && !document.querySelector('dialog[open]')
document.addEventListener('visibilitychange',async ()=>{
  if (!canRefresh()) return
  const before=revision
  try {
    const result=await request('load',library)
    if (canRefresh() && before===revision && result.revision!==revision) location.reload()
  } catch (error) {
    if (error instanceof AccountError && error.status===401 && canRefresh()) location.reload()
  }
})
window.addEventListener('online',()=>{if (sync.phase==='failed' && !sync.error.status) flush()})
