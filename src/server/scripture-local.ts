import {existsSync,readFileSync} from 'node:fs'
import {parseEnv} from 'node:util'
import {getRequestListener} from '@hono/node-server'
import {scriptureApi} from './scripture-api.ts'

let until=0,requests=0
const SCRIPTURE_LIMIT={
  async limit() {
    if (Date.now()>=until) {
      until=Date.now()+60000
      requests=0
    }
    return {success:++requests<=30}
  }
}
const file=new URL('../../.dev.vars',import.meta.url)
const vars=existsSync(file)?parseEnv(readFileSync(file,'utf8')):{}
const bindings={
  API_BIBLE_KEY:process.env.API_BIBLE_KEY ?? vars.API_BIBLE_KEY ?? '',
  API_BIBLE_NIV_TTS_APPROVED:process.env.API_BIBLE_NIV_TTS_APPROVED ?? vars.API_BIBLE_NIV_TTS_APPROVED ?? '',
  SCRIPTURE_LIMIT
}
export const localScripture=getRequestListener(request=>scriptureApi.fetch(request,bindings),{overrideGlobalObjects:false})
