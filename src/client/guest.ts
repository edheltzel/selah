import {studySchema,type Study} from '../shared/study.ts'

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
