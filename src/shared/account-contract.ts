import {z} from 'zod'
import {studySchema} from './study.ts'

const username=z.string().regex(/^[A-Za-z0-9_-]{3,32}$/)
const revision=z.int().nonnegative()
export const credentials=z.strictObject({username,password:z.string().min(12).max(256)})
export const registration=credentials.extend({study:studySchema})
const hex=z.string().regex(/^[0-9a-f]{64}$/)
export const lookup=z.strictObject({username})
export const challenge=z.strictObject({salt:hex})
export const cloudLogin=lookup.extend({salt:hex,proof:hex})
export const cloudRegistration=cloudLogin.extend({study:studySchema})
export const update=z.strictObject({revision,study:studySchema})
export const library=update.extend({username})
export const receipt=z.strictObject({revision})
export const session=z.strictObject({device:hex})
export const failure=z.strictObject({error:z.string()})
export type Credentials=z.infer<typeof credentials>
export type Update=z.infer<typeof update>
