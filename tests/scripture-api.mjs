import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import worker from '../src/server/worker.ts'

const key=randomUUID()
const env={API_BIBLE_KEY:key,SCRIPTURE_LIMIT:{limit:async ({key})=>({success:key==='127.0.0.1'})}}
const headers={'X-Selah-Scripture':'1','CF-Connecting-IP':'127.0.0.1'}
const read=(path,bindings=env,options={})=>worker.request('/api/scripture/'+path,{headers,...options},bindings)
const nltId='d6e14a625393b4da-01'
const nivId='78a9f6124f344018-01'
const data={id:'PSA.23',bibleId:nltId,copyright:'Example publisher notice',content:'[1] First line\nSecond line [2] Two [3] Three [4] Four [5] Five [6] Six'}
const meta={fumsToken:'sample-token'}
let calls=0
let response=()=>Response.json({data,meta})
const realFetch=globalThis.fetch
globalThis.fetch=async (url,options)=>{
  calls++
  const {origin,pathname,searchParams}=new URL(url)
  assert.equal(origin,'https://rest.api.bible')
  assert.deepEqual(options.headers,{'api-key':key})
  assert.equal(options.redirect,'error')
  assert.equal(pathname,'/v1/bibles/'+data.bibleId+'/chapters/'+data.id)
  assert.equal(searchParams.get('content-type'),'text')
  assert.equal(searchParams.get('include-titles'),'false')
  return response()
}
try {
  const unavailable=await read('NLT/PSA.23',{...env,API_BIBLE_KEY:''})
  assert.equal(unavailable.status,503)
  assert.equal((await unavailable.json()).error,'unconfigured')
  for (const path of ['KJV/PSA.23','NIV/PSA.151','NLT/GEN.0','NLT/JHN.3.16','NIV/PSA.23?note=private']) {
    assert.equal((await read(path)).status,404)
  }
  for (const extra of [{'Sec-Fetch-Site':'cross-site'},{Origin:'https://other.example'},{'X-Selah-Scripture':''}]) {
    assert.equal((await read('NLT/PSA.23',env,{headers:{...headers,...extra}})).status,403)
  }
  assert.equal((await read('NLT/PSA.23',env,{headers:{...headers,'CF-Connecting-IP':'192.0.2.1'}})).status,429)
  assert.equal(calls,0)
  const nlt=await read('NLT/PSA.23')
  assert.equal(nlt.status,200)
  assert.equal(nlt.headers.get('cache-control'),'no-store')
  assert.deepEqual(await nlt.json(),{
    ref:data.id,bibleId:data.bibleId,version:'NLT',verses:['First line Second line','Two','Three','Four','Five','Six'],
    copyright:data.copyright,fumsToken:meta.fumsToken,ttsAllowed:true
  })
  data.bibleId='555fef9a6cb31151-01'
  const cev=await read('CEV/PSA.23')
  assert.equal(cev.status,200)
  const reading=await cev.json()
  assert.equal(reading.version,'CEV')
  assert.equal(reading.ttsAllowed,true)
  data.bibleId=nivId
  assert.equal((await (await read('NIV/PSA.23')).json()).ttsAllowed,false)
  assert.equal(calls,3)
  assert.equal((await (await read('NIV/PSA.23',{...env,API_BIBLE_NIV_TTS_APPROVED:'true'})).json()).ttsAllowed,true)
  response=()=>new Response(null,{status:403})
  assert.equal((await read('NIV/PSA.23')).status,403)
  response=()=>Response.json({meta,data:{...data,content:'[1-2] Combined [3] Three [4] Four [5] Five [6] Six'}})
  assert.deepEqual((await (await read('NIV/PSA.23')).json()).verses,['Combined',1,'Three','Four','Five','Six'])
  data.id='MAT.17'
  const content=Array.from({length:27},(_,i)=>i===20?'':'['+(i+1)+'] sample').join(' ')
  response=()=>Response.json({meta,data:{...data,content}})
  const omissions=(await (await read('NIV/MAT.17')).json()).verses
  assert.equal(omissions.length,27)
  assert.equal(omissions[20],null)
  assert.equal(omissions[21],'sample')
  data.id='PSA.23'
  for (const change of [{id:'PSA.24'},{bibleId:nltId},{copyright:''},{content:'[1] One [3] Three'},{content:data.content+' [6] Duplicate'}]) {
    response=()=>Response.json({data:{...data,...change},meta})
    assert.equal((await read('NIV/PSA.23')).status,502)
  }
  response=()=>Response.json({data})
  assert.equal((await read('NIV/PSA.23')).status,502)
  response=()=>new Response(key,{status:429})
  const limited=await read('NIV/PSA.23')
  assert.equal(limited.status,429)
  assert.ok(!(await limited.text()).includes(key))
  response=()=>{throw Error(key)}
  const failed=await read('NIV/PSA.23')
  assert.equal(failed.status,502)
  assert.ok(!(await failed.text()).includes(key))
  console.log('API.Bible Worker route passed with synthetic provider responses')
} finally {
  globalThis.fetch=realFetch
}
