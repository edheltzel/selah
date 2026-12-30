import {z} from 'zod'
import catalog from './books.json' with {type:'json'}

export type Books = Record<string,[string,number[]]>
export const books: Books = z.record(z.string(),z.tuple([z.string(),z.array(z.int().positive())])).parse(catalog)

export const omitted = new Set('MAT.17.21 MAT.18.11 MAT.23.14 MRK.7.16 MRK.9.44 MRK.9.46 MRK.11.26 MRK.15.28 LUK.17.36 LUK.23.17 JHN.5.4 ACT.8.37 ACT.15.34 ACT.24.7 ACT.28.29 ROM.16.24'.split(' '))

export function valid(key: unknown): key is string {
  if (typeof key !== 'string' || !/^[A-Z0-9]{3}(\.[1-9]\d{0,2}){1,3}$/.test(key)) return false
  const [id='', chapter='', verse='1', end=verse]=key.split('.')
  const limit=books[id]?.[1][Number(chapter)-1]
  return limit!==undefined && Number(verse)<=Number(end) && Number(end)<=limit
}

const reference=z.string().refine(valid)
const chapterReference=reference.refine(key=>key.split('.').length===2)
const cover=z.int().min(0).max(8)
const day=z.strictObject({
  key:reference, title:z.string().optional(), cover:cover.optional(), done:z.boolean().optional()
})
const plan=z.strictObject({
  id:z.string().regex(/^[\w-]{1,64}$/), name:z.string().refine(s=>!!s.trim()), art:cover, days:z.array(day).min(1)
})
const entry=z.strictObject({key:reference,art:cover})
const marks=z.record(reference,z.union([z.literal(true),z.string()]))
export const studySchema=z.strictObject({
  plans:z.array(plan),
  notes:z.record(reference,z.string()),
  saved:marks,
  highlights:marks,
  diary:z.record(z.iso.date(),z.array(entry)),
  size:z.int().min(16).max(32),
  last:reference.optional(),
  verse:z.int().positive().optional(),
  read:z.record(chapterReference,z.literal(true)).optional()
})

export type Study = z.infer<typeof studySchema>
export type Plan = z.infer<typeof plan>
export type Day = z.infer<typeof day>
export type Entry = z.infer<typeof entry>

export function validStudy(input: unknown): input is Study {
  return studySchema.safeParse(input).success
}
