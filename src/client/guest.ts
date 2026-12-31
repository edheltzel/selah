import {studySchema,type Plan,type Study} from '../shared/study.ts'

function canonical(value:string):string {
  if (!/^[A-Z0-9]{3}(\.\d{1,3}){1,3}$/.test(value)) return value
  return value.replace(/\.0+(?=\d)/g,'.')
}

function legacyKeys(field:string,value:unknown):unknown {
  if ((field==='last' || field==='key') && typeof value==='string') return canonical(value)
  if (!['notes','saved','highlights'].includes(field) || !value || typeof value!=='object' || Array.isArray(value)) return value
  const marks=new Map<string,unknown>()
  for (const [ref,text] of Object.entries(value)) {
    const key=canonical(ref)
    const existing=marks.get(key)
    if (field==='notes' && typeof existing==='string' && typeof text==='string' && text!==existing) {
      marks.set(key,existing+'\n\n'+text)
    } else {
      marks.set(key,text)
    }
  }
  return Object.fromEntries(marks)
}

export function parseGuest(raw:string):Study {
  return studySchema.parse(JSON.parse(raw,legacyKeys))
}

function same(a:unknown,b:unknown) {
  return a===b || JSON.stringify(a)===JSON.stringify(b)
}

function both(a:string,b:string) {
  if (a.includes(b)) return a
  if (b.includes(a)) return b
  return a+'\n\n'+b
}

function mergeMaps<T>(base:Record<string,T>,local:Record<string,T>,remote:Record<string,T>,combine:(a:T,b:T)=>T) {
  const value:Record<string,T>={}
  let conflict=false
  for (const key of new Set([...Object.keys(base),...Object.keys(local),...Object.keys(remote)])) {
    const hasB=Object.hasOwn(base,key)
    const hasL=Object.hasOwn(local,key)
    const hasR=Object.hasOwn(remote,key)
    const b=base[key],l=local[key],r=remote[key]
    if (hasL && hasR && l!==undefined && r!==undefined && same(l,r)) value[key]=l
    else if (!hasL && !hasR) continue
    else if (hasL===hasB && same(l,b)) {
      if (hasR && r!==undefined) value[key]=r
    } else if (hasR===hasB && same(r,b)) {
      if (hasL && l!==undefined) value[key]=l
    } else {
      conflict=true
      if (hasL && hasR && l!==undefined && r!==undefined) value[key]=combine(l,r)
      else if (hasL && l!==undefined) value[key]=l
      else if (hasR && r!==undefined) value[key]=r
    }
  }
  return {value,conflict}
}

function byKey<T extends {key:string}>(items:T[]) {
  return Object.fromEntries(items.map(item=>[item.key,item]))
}

function byId(plans:Plan[]) {
  return Object.fromEntries(plans.map(plan=>[plan.id,plan]))
}

export function mergeGuest(base:Study,local:Study,remote:Study):{study:Study,conflict:boolean} {
  const notes=mergeMaps(base.notes,local.notes,remote.notes,both)
  const saved=mergeMaps(base.saved,local.saved,remote.saved,a=>a)
  const highlights=mergeMaps(base.highlights,local.highlights,remote.highlights,a=>a)
  const read=mergeMaps(base.read??{},local.read??{},remote.read??{},()=>true as const)
  const planMap=same(local.plans,base.plans)?{value:byId(remote.plans),conflict:false}:same(remote.plans,base.plans)?{value:byId(local.plans),conflict:false}:mergeMaps(byId(base.plans),byId(local.plans),byId(remote.plans),a=>a)
  const planIds=same(local.plans,base.plans)?remote.plans.map(plan=>plan.id):[...local.plans.map(plan=>plan.id),...remote.plans.map(plan=>plan.id)]
  let conflict=notes.conflict||saved.conflict||highlights.conflict||read.conflict||planMap.conflict
  const diary:Study['diary']={}
  for (const day of new Set([...Object.keys(base.diary),...Object.keys(local.diary),...Object.keys(remote.diary)])) {
    const entries=mergeMaps(byKey(base.diary[day]??[]),byKey(local.diary[day]??[]),byKey(remote.diary[day]??[]),a=>a)
    conflict=conflict||entries.conflict
    const list=Object.values(entries.value)
    if (list.length) diary[day]=list
  }
  const localPlace=local.last!==base.last || local.verse!==base.verse
  const last=localPlace?local.last:remote.last
  const verse=localPlace?local.verse:remote.verse
  const study:Study={
    plans:[...new Set(planIds)].flatMap(id=>planMap.value[id]?[planMap.value[id]]:[]),
    notes:notes.value,
    saved:saved.value,
    highlights:highlights.value,
    diary,
    size:local.size===base.size?remote.size:local.size
  }
  if (last) study.last=last
  if (verse) study.verse=verse
  if (Object.keys(read.value).length || base.read || local.read || remote.read) study.read=read.value
  return {study:studySchema.parse(study),conflict}
}
