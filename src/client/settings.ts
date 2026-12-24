import {ArrowRight,BookOpen,CalendarDays,ListChecks,NotebookPen,Search,Sun} from 'lucide'
import {hosted,account,authenticate,status} from './account.ts'
import {starters,translations,preferred,type Reading,type Version} from './scripture.ts'
import type {Study} from '../shared/study.ts'
import {nltEnd} from './nlt.ts'
import {$,art,button,esc,icon,popup} from './ui.ts'
import mark from '../assets/mark.svg'
import downloadCode from '../assets/nlt-download.png'

const nav = [['today','Today',Sun],['bible','Bible',BookOpen],['plans','Plans',ListChecks],['diary','Diary',CalendarDays],['notes','Notes',NotebookPen]] as const
export const emptyStudy = (): Study=>({plans:structuredClone(starters), saved:{}, notes:{}, highlights:{}, diary:{}, size:21})
export const nltCredit='Scripture quotations marked (NLT) are taken from the Holy Bible, New Living Translation, copyright © 1996, 2004, 2015 by Tyndale House Ministries. Used by permission. All rights reserved.'
export const editionIds={NLT:116,NIV:111,CEV:392,KJV:1}
export const editionUrl=(key:string,v:Version)=>`https://www.bible.com/bible/${editionIds[v]}/${key.replace(/\.(\d+)\.(\d+)\.(\d+)$/,'.$1.$2-$3')}.${v}`
export const editionLink=(key:string,v:Version)=>`<a class="link" href="${editionUrl(key,v)}" target="_blank" rel="noreferrer">Open ${v} in YouVersion ${icon(ArrowRight,15)}</a>`

export function credit(reading:Reading) {
  if (!reading.fumsToken) return reading.version==='NLT'?nltCredit:''
  const url={NLT:'https://www.tyndale.com/',NIV:'https://www.biblica.com/',CEV:'https://americanbible.org/'}[reading.version]
  return `<a href="${url}" target="_blank" rel="noreferrer">${reading.version==='NIV'?'NIV11 · ':''}${esc(reading.copyright)}</a> · <a href="https://api.bible/" target="_blank" rel="noreferrer">API.Bible</a>`
}

export function editionPicker(id='translation-picker') {
  return `<select id="${id}" class="translation-picker" aria-label="Bible translation">${Object.entries(translations).map(([v,name])=>`<option value="${v}" ${preferred===v?'selected':''}>${v} · ${name}</option>`).join('')}</select>`
}
export const offlineGuide='<button class="link" data-action="offline-nlt">Read NLT offline</button>'

export function offlineNlt() {
  popup('Read NLT offline',`<div class="offline">
    <p>Save the New Living Translation in the free YouVersion Bible App. Selah keeps the King James Version available offline.</p>
    <figure><img src="${downloadCode}" alt="QR code for YouVersion’s NLT download" width="185" height="185">
      <figcaption>Scan with your phone</figcaption>
    </figure>
    <a class="primary" href="https://app.bible.com/zReCb3dxvQ" target="_blank" rel="noreferrer">Get NLT in YouVersion ${icon(ArrowRight,17)}</a>
    <p>While online, sign in to YouVersion and tap the Bible version at the top of the reader.</p>
    <p><strong>iPhone or iPad</strong> · Tap More Versions, find NLT and tap Add.</p>
    <p><strong>Android</strong> · Select NLT to download it automatically.</p>
    <small>To check the download, turn on airplane mode and open a new chapter in YouVersion.</small>
  </div>`)
}

export function accountForm(state:Study,mode:'signin'|'signup') {
  const create=mode==='signup'
  const hasGuest=!!localStorage.getItem('selah.v1')
  popup(create?'Create account':'Sign in',`<form id="account" method="post">
    <p>${create?'Keep your plans, notes and reading progress together on all your devices.':'Open your saved plans, notes and reading diary on this device.'}</p>
    <label>Username<input name="username" required minlength="3" maxlength="32" pattern="[A-Za-z0-9_\\-]{3,32}" autocomplete="username" autocapitalize="none" spellcheck="false" autofocus>
      ${create?'<small>3–32 letters, numbers, underscores or hyphens</small>':''}</label>
    <label>Password<input type="password" name="password" required minlength="12" maxlength="256" autocomplete="${create?'new':'current'}-password">
      ${create?'<small>Use at least 12 characters. Keep your password safe. There’s no email reset.</small>':''}</label>
    ${create && hasGuest?'<label class="copy-guest"><input type="checkbox" name="copy"><span>Copy my guest library<small>The original stays in this browser.</small></span></label>':''}
    <div role="alert"></div>
    <button class="primary">${create?'Create account':'Sign in'} ${icon(ArrowRight,18)}</button>
    <button type="button" class="link" data-action="${create?'signin':'signup'}">${create?'Already have an account? Sign in':'Create account'}</button>
  </form>`)
  const form=$<HTMLFormElement>('#account')
  form.onsubmit=async e=>{
    e.preventDefault()
    const fields=new FormData(form)
    const credentials={username:String(fields.get('username')??''),password:String(fields.get('password')??'')}
    const alert=$('#account [role=alert]')
    alert.textContent=''
    const submit=$<HTMLButtonElement>('#account .primary')
    submit.disabled=true
    const label=submit.innerHTML
    submit.textContent=create?'Creating account…':'Signing in…'
    try {
      await authenticate(mode,create?{...credentials,study:fields.has('copy')?state:emptyStudy()}:credentials)
    } catch (error) {
      alert.textContent=error instanceof Error && 'status' in error?error.message:'Could not connect to Selah. Check your connection and try again.'
      submit.disabled=false
      submit.innerHTML=label
    }
  }
}

function accountPanel() {
  if (!hosted) return '<p>Plans, notes and reading history are saved in this browser.</p>'
  return `<div class="account-panel line">
    <div><h3>${account?esc(account):'Guest reader'}</h3>
      ${account?'<small id="sync"></small>':'<small>Saved in this browser only</small>'}</div>
    ${account?'<button class="link" data-action="signout">Sign out</button>':'<button class="link" data-action="signin">Sign in</button>'}
  </div>`
}

export function header(section:string) {
  document.title=`${nav.find(([key])=>key===section)?.[1]||'Today'} | Selah`
  $('header').innerHTML = `<div class="shell bar">
    <a href="#today" class="brand"><img src="${mark}" alt="">Selah</a>
    <nav aria-label="Main">${nav.map(([route,name,shape])=>`<a href="#${route}" ${route===section?'aria-current="page"':''}>${icon(shape,19)}${name}</a>`).join('')}</nav>
    <div class="controls">${button('search','Search the Bible',Search,'icon',23)}
    ${hosted && !account?'<button class="signin link" data-action="signin">Sign in</button>':''}
    <button data-action="profile" class="profile" aria-label="Reading settings${account?', '+esc(account):''}">${account?'<span class="initial">'+esc(account.charAt(0).toUpperCase())+'</span>':art(6)}</button></div>
    </div>`
  status()
}

export function profile(state:Study,save:()=>boolean) {
  popup('Reading settings',`${accountPanel()}<label>Scripture text size<input type="range" min="16" max="32" value="${state.size}" id="size"></label>
    <p class="quote" style="font-size:${state.size}px">Your reading text will look like this.</p>
    <h3>Translations</h3>
    ${editionPicker('settings-translation')}
    <p>${hosted?'NLT, NIV and CEV require online access. API.Bible receives reading activity with anonymous device and session IDs.':Date.now()<nltEnd?'This file can use online NLT through December 31, 2026. Open the hosted reader for NIV, CEV or continued NLT access.':'Open the hosted reader for NLT, NIV and CEV.'} The standalone file includes KJV for offline reading.</p>
    ${offlineGuide}
    <button class="primary done" data-action="close">Done</button>`)
  status()
  const size=$<HTMLInputElement>('#size')
  size.oninput=()=>{
    state.size=size.valueAsNumber
    $('.quote').style.fontSize=state.size+'px'
    document.querySelector<HTMLElement>('#verses')?.style.setProperty('font-size',state.size+'px')
    save()
  }
}
