import {ArrowRight, createElement, Bookmark, X, type IconNode} from 'lucide'
import {chapterKey,reference} from './scripture.ts'
import type {Study} from '../shared/study.ts'

export function $<E extends HTMLElement=HTMLElement>(selector:string): E {
  const node=document.querySelector<E>(selector)
  if (!node) throw Error('Missing element '+selector)
  return node
}

export const main=$('main')
export const modal=$<HTMLDialogElement>('dialog')
let messageTimer:number | undefined
export const icon = (shape:IconNode, size = 20) => createElement(shape, {width:size, height:size, 'stroke-width':1.8, 'aria-hidden':'true'}).outerHTML
export const art = (i:number) => `<span aria-hidden="true" class="art" style="background-position:${i%3*50}% ${Math.floor(i/3)*50}%"></span>`
export const esc = (value:unknown) => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const button = (action:string, label:string, shape:IconNode, style='icon', size=20) => `<button data-action="${action}" aria-label="${label}" title="${label}" class="${style}">${icon(shape,size)}</button>`

export function hush() {
  clearTimeout(messageTimer)
  messageTimer=undefined
  const box=$('#message')
  box.textContent=''
  box.setAttribute('role','status')
}

export function tell(text:string, stay=false) {
  const box = $('#message')
  box.setAttribute('role', stay ? 'alert' : 'status')
  if (modal.open) {
    const title=modal.querySelector('.line')
    title? title.after(box) : modal.append(box)
  } else document.body.append(box)
  box.textContent = text
  clearTimeout(messageTimer)
  if (stay) {
    messageTimer=undefined
    return
  }
  messageTimer = window.setTimeout(hush,2600)
}

export function popup(title:string, content:string) {
  hush()
  if (modal.contains($('#message'))) document.body.append($('#message'))
  modal.innerHTML = `<div class="line"><h2 id="dialog-title">${esc(title)}</h2>${button('close','Close',X)}</div>${content}`
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}

export function continueReading(state:Study,style:string): string {
  if (!state.last) return ''
  const place=state.verse?chapterKey(state.last)+'.'+state.verse:state.last
  return `<a href="#read/${state.last}/resume" class="${style}">Continue ${reference(place)} ${icon(ArrowRight,18)}</a>`
}

export function bookmark(state:Study,key:string): string {
  const active = !!state.saved[key]
  return button('bookmark '+key,active?'Remove bookmark':'Bookmark '+reference(key),Bookmark,active?'icon marked':'icon')
}
