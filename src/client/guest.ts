import {studySchema,type Day,type Plan,type Study} from '../shared/study.ts'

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
  if (a===b) return a
  return a+'\n— Version saved in another tab —\n'+b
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

function pick<T>(base:T|undefined,local:T|undefined,remote:T|undefined) {
  return local!==base?local:remote
}

function mergeDay(base:Day|undefined,local:Day,remote:Day|undefined):Day {
  const day:Day={key:local.key}
  const title=pick(base?.title,local.title,remote?.title)
  const cover=pick(base?.cover,local.cover,remote?.cover)
  const done=pick(base?.done,local.done,remote?.done)
  if (title!==undefined) day.title=title
  if (cover!==undefined) day.cover=cover
  if (done!==undefined) day.done=done
  return day
}

function dayKeys(plan:Plan) {
  return plan.days.map(day=>day.key)
}

function keyedQueue(days:Day[]) {
  const queue=new Map<string,Day[]>()
  for (const day of days) {
    const list=queue.get(day.key)
    if (list) list.push(day)
    else queue.set(day.key,[day])
  }
  return queue
}

function takeDay(queue:Map<string,Day[]>,key:string,preferred?:Day) {
  const list=queue.get(key)
  if (!list?.length) return
  if (preferred) {
    const i=list.findIndex(day=>same(day,preferred))
    if (i>=0) {
      const [match]=list.splice(i,1)
      return match
    }
  }
  return list.shift()
}

function mergeDays(base:Plan|undefined,local:Plan,remote:Plan,sequence:Day[]) {
  const fromBase=keyedQueue(base?.days??[])
  const fromLocal=keyedQueue(local.days)
  const fromRemote=keyedQueue(remote.days)
  return sequence.map(day=>{
    const ours=takeDay(fromLocal,day.key,day)??day
    return mergeDay(takeDay(fromBase,day.key,day),ours,takeDay(fromRemote,day.key,day))
  })
}

function mergePlan(base:Plan|undefined,local:Plan,remote:Plan):Plan|'blocked' {
  const localKeys=dayKeys(local)
  const remoteKeys=dayKeys(remote)
  const baseKeys=base?dayKeys(base):[]
  const name=pick(base?.name,local.name,remote.name)??local.name
  const art=pick(base?.art,local.art,remote.art)??local.art
  const sequence=same(localKeys,remoteKeys)?local.days:base && same(localKeys,baseKeys)?remote.days:base && same(remoteKeys,baseKeys)?local.days:undefined
  if (!sequence) return 'blocked'
  return {id:local.id,name,art,days:mergeDays(base,local,remote,sequence)}
}

export type BlockedPlan={local:Plan,remote:Plan}

function mergePlans(base:Plan[],local:Plan[],remote:Plan[]):{value:Plan[],blocked?:BlockedPlan} {
  const fromBase=byId(base)
  const fromLocal=byId(local)
  const fromRemote=byId(remote)
  const ids=same(local,base)?remote.map(plan=>plan.id):[...local.map(plan=>plan.id),...remote.map(plan=>plan.id)]
  const value:Plan[]=[]
  let blocked:BlockedPlan|undefined
  for (const id of new Set(ids)) {
    const prior=fromBase[id]
    const ours=fromLocal[id]
    const theirs=fromRemote[id]
    if (ours && theirs && same(ours,theirs)) value.push(ours)
    else if (!ours && !theirs) continue
    else if (same(ours,prior)) {
      if (theirs) value.push(theirs)
    } else if (same(theirs,prior)) {
      if (ours) value.push(ours)
    } else if (ours && theirs) {
      const merged=mergePlan(prior,ours,theirs)
      if (merged==='blocked') {
        blocked={local:ours,remote:theirs}
        value.push(theirs)
      } else value.push(merged)
    } else if (ours) value.push(ours)
    else if (theirs) value.push(theirs)
  }
  return blocked?{value,blocked}:{value}
}

export function mergeGuest(base:Study,local:Study,remote:Study):{study:Study,conflict:boolean,blockedPlan?:BlockedPlan} {
  const notes=mergeMaps(base.notes,local.notes,remote.notes,both)
  const saved=mergeMaps(base.saved,local.saved,remote.saved,a=>a)
  const highlights=mergeMaps(base.highlights,local.highlights,remote.highlights,a=>a)
  const read=mergeMaps(base.read??{},local.read??{},remote.read??{},()=>true as const)
  const plans=mergePlans(base.plans,local.plans,remote.plans)
  let conflict=notes.conflict||saved.conflict||highlights.conflict||read.conflict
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
    plans:plans.value,
    notes:notes.value,
    saved:saved.value,
    highlights:highlights.value,
    diary,
    size:local.size===base.size?remote.size:local.size
  }
  if (last) study.last=last
  if (verse) study.verse=verse
  if (Object.keys(read.value).length || base.read || local.read || remote.read) study.read=read.value
  const result:{study:Study,conflict:boolean,blockedPlan?:BlockedPlan}={study:studySchema.parse(study),conflict}
  if (plans.blocked) result.blockedPlan=plans.blocked
  return result
}
