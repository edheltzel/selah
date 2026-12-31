import {chromium, webkit} from 'playwright'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {execFileSync,spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {once} from 'node:events'
import {mkdtemp, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const dir = await mkdtemp(join(tmpdir(),'selah-accounts-'))
const env={...process.env,SELAH_HOME:dir,PORT:'0'}
delete env.SELAH_ORIGIN
const cloud=process.argv.includes('--cloud')
const wrangler=join('node_modules','wrangler','bin','wrangler.js')
env.WRANGLER_HIDE_BANNER='true'
env.NO_COLOR='1'
if (cloud) execFileSync(process.execPath,[wrangler,'d1','execute','selah-reader','--local','--persist-to',dir,'--file','cloudflare/schema.sql'],{env})
const args=cloud?[wrangler,'dev','--local','--persist-to',dir,'--var','PEPPER:'+randomUUID(),'--ip','127.0.0.1','--port','0','--inspector-port','0']:['src/server/server.ts']
const service=spawn(process.execPath,args,{env,stdio:['ignore','pipe','inherit']})
async function ready() {
  for await (const line of createInterface({input:service.stdout})) {
    const url=line.match(/^(?:.*Ready on )?(http:\/\/127\.0\.0\.1:\d+)$/)?.[1]
    if (url) return url
  }
  throw Error('Server stopped')
}
const browsers = []
try {
  const url = await ready()
  service.stdout.resume()
  assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/)
  const errors = []
  async function device(engine,width) {
    const browser = await engine.launch()
    browsers.push(browser)
    const page = await browser.newPage({viewport:{width,height:844}})
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(6000)
    await page.route('https://**/*',r=>r.abort())
    await page.goto(url)
    await page.waitForSelector('header .signin')
    return page
  }
  const click = (p,act)=>p.locator('[data-action="'+act+'"]').first().click()
  const auth = async (p,create,user,password,copy=false)=>{
    await click(p,'signin')
    if(create) await click(p,'signup')
    await p.fill('[name=username]',user)
    await p.fill('[name=password]',password)
    if(copy) await p.check('[name=copy]')
    await p.locator('#account .primary').click()
  }
  const signedIn = p=>p.waitForSelector('header .initial')
  const guest = p=>p.evaluate(()=>localStorage.getItem('selah.v1'))
  const name = 'reader1', pass = randomUUID()
  const desktop = await device(chromium,1280)
  const api=(action,body={},headers={})=>fetch(url+'/api/selah/'+action,{method:'POST',headers:{'content-type':'application/json',origin:url,...headers},body:JSON.stringify(body)})
  assert.equal((await api('load')).status,401)
  assert.equal((await api('load',{},{origin:'https://other.invalid'})).status,403)
  const legacy={plans:[{id:'old',name:'Old plan',art:1,days:[{key:'JHN.3.16',done:true}]}],notes:{'JHN.03.016':'Early note','JHN.3.16':'Later note'},saved:{'JHN.03':true},highlights:{},size:21,
    last:'JHN.03.016',diary:{'2026-12-20':[{key:'JHN.03.016',art:3}]}}
  await desktop.evaluate(data=>localStorage.setItem('selah.v1',JSON.stringify(data)),legacy)
  await desktop.reload()
  await desktop.click('a[href="#notes"]')
  await desktop.waitForSelector('.tabs')
  assert.equal(await desktop.locator('main .row').count(),1)
  assert.match(await desktop.innerText('main'),/Early note/)
  assert.match(await desktop.innerText('main'),/Later note/)
  assert.equal(await desktop.locator('main a[href="#read/JHN.3.16"]').count(),1)
  await desktop.goto(url+'#read/PSA.23')
  await desktop.click('#v1')
  await click(desktop,'note PSA.23.1')
  await desktop.fill('textarea','Guest reflection <test>')
  await desktop.click('#note .primary')
  const original = await guest(desktop)
  const loginData=cloud?{username:name,salt:'1'.repeat(64),proof:'2'.repeat(64)}:{username:name,password:pass}
  if (cloud) {
    assert.equal((await api('signin',{username:name,password:pass})).status,400)
    assert.equal((await api('save',{large:'x'.repeat(2000000)})).status,413)
    assert.equal((await fetch(url+'/cloudflare/schema.sql')).status,404)
  }
  const invalid=JSON.parse(original)
  invalid.plans[0].id='bad"id'
  assert.equal((await api('signup',{...loginData,study:invalid})).status,400)
  assert.equal((await fetch(url+'/accounts.sqlite')).status,404)
  assert.equal((await fetch(url+'/src/server/server.ts')).status,404)
  for (const last of ['JHN.03.16','JHN.3.016','JHN.3.37','JHN.3.16.15']) {
    assert.equal((await api('signup',{...loginData,study:{...JSON.parse(original),last}})).status,400)
  }
  await auth(desktop,true,name,pass,true)
  await signedIn(desktop)
  const cookie=(await desktop.context().cookies(url+'/api/selah/load')).find(c=>c.name==='selah_dev')
  assert.ok(cookie.httpOnly && cookie.sameSite==='Strict')
  const headers={cookie:cookie.name+'='+cookie.value}
  assert.equal((await api('load',{},headers)).status,401)
  headers['x-selah-device']=await desktop.evaluate(()=>localStorage.getItem('selah.device'))
  const first=await (await api('load',{},headers)).json()
  assert.equal(first.username,name)
  assert.equal(first.study.plans[0].days[0].done,true)
  assert.equal(first.study.diary['2026-12-20'][0].key,'JHN.3.16')
  assert.equal(first.study.saved['JHN.3'],true)
  assert.equal((await api('save',{revision:first.revision,study:{...first.study,notes:{'JHN.3.016':'bad key'}}},headers)).status,400)
  assert.equal((await api('save',{revision:first.revision,study:{...first.study,verses:['unrequested text']}},headers)).status,400)
  for (const place of [{verse:0},{verse:'3'},{read:{'JHN.3.16':true}},{read:{'JHN.99':true}}]) {
    assert.equal((await api('save',{revision:first.revision,study:{...first.study,...place}},headers)).status,400)
  }
  assert.equal((await api('save',{revision:first.revision,study:first.study,username:'reader2'},headers)).status,400)
  assert.equal((await api('signup',{...loginData,username:name.toUpperCase(),study:first.study})).status,409)
  await desktop.click('a[href="#notes"]')
  await desktop.getByText('Guest reflection <test>').waitFor()
  await click(desktop,'note PSA.23.1')
  await desktop.fill('textarea','Account only <test>')
  await desktop.click('#note .primary')
  await desktop.waitForSelector('header .initial[data-sync="saved"]')
  assert.equal((await api('save',{study:first.study,revision:first.revision},headers)).status,409)
  assert.equal(await guest(desktop),original)
  const guestBeforePlan=await guest(desktop)
  await desktop.click('a[href="#plans"]')
  await click(desktop,'new')
  await desktop.fill('#name','Signed plan')
  await click(desktop,'add')
  await desktop.click('#editor .primary')
  await desktop.getByRole('heading',{name:'Signed plan'}).waitFor()
  await desktop.waitForSelector('header .initial[data-sync="saved"]')
  await desktop.click('[data-action^="edit "]')
  await desktop.fill('#name','Signed plan edited')
  await desktop.click('#editor .primary')
  await desktop.getByRole('heading',{name:'Signed plan edited'}).waitFor()
  await desktop.waitForSelector('header .initial[data-sync="saved"]')
  assert.equal(await guest(desktop),guestBeforePlan)
  const afterPlan=await (await api('load',{},headers)).json()
  assert.ok(afterPlan.study.plans.some(p=>p.name==='Signed plan edited'))
  assert.equal(afterPlan.study.notes['PSA.23.1'],'Account only <test>')
  const phone = await device(webkit,320)
  await click(phone,'signin')
  await click(phone,'signup')
  assert.equal(await phone.locator('dialog').evaluate(d=>d.scrollWidth<=d.clientWidth),true)
  await phone.screenshot({path:join(tmpdir(),'selah-account.png')})
  await click(phone,'close')
  await auth(phone,false,name,randomUUID())
  await phone.waitForSelector('#account [role=alert]:not(:empty)')
  await click(phone,'close')
  await auth(phone,false,name,pass)
  await signedIn(phone)
  await phone.click('a[href="#notes"]')
  await phone.getByText('Account only <test>').waitFor()
  await phone.reload()
  await phone.getByText('Account only <test>').waitFor()
  await phone.click('a[href="#plans"]')
  await click(phone,'new')
  await phone.fill('#name','Evening readings')
  await click(phone,'add')
  await phone.click('#editor .primary')
  await phone.click('.center .primary')
  await click(phone,'finish')
  await phone.locator('.center').getByText('1 of 1 readings complete').waitFor()
  await phone.waitForSelector('header .initial[data-sync="saved"]')
  await desktop.reload()
  await desktop.click('a[href="#plans"]')
  await desktop.getByText('Evening readings').click()
  await desktop.locator('.center').getByText('1 of 1 readings complete').waitFor()
  await desktop.route('**/api/selah/save',route=>route.abort(),{times:1})
  await desktop.click('[data-action^="bookmark "]')
  await desktop.waitForSelector('#sync-error:visible')
  await click(desktop,'retry')
  await desktop.waitForSelector('header .initial[data-sync="saved"]')
  assert.equal((await (await api('load',{},headers)).json()).study.saved['GEN.1'],true)
  await desktop.evaluate(()=>{location.hash='read/JHN.3'})
  await desktop.waitForSelector('[data-action="verse JHN.3.36"]')
  await desktop.evaluate(()=>document.querySelector('#v20').scrollIntoView())
  await desktop.waitForResponse(async response=>response.url().endsWith('/save') && response.request().postDataJSON().study.verse===20)
  await desktop.waitForSelector('header .initial[data-sync="saved"]')
  await phone.goto(url+'#today')
  await phone.reload()
  await phone.getByText('Continue John 3:20').click()
  await phone.waitForFunction(()=>Math.abs(document.querySelector('#v20')?.getBoundingClientRect().top-80)<2)
  await click(desktop,'profile')
  await click(desktop,'signout')
  await desktop.waitForSelector('header .signin')
  assert.equal((await api('load',{},headers)).status,401)
  await desktop.click('a[href="#notes"]')
  await desktop.getByText('Guest reflection <test>').waitFor()
  assert.equal(await guest(desktop),original)
  await auth(desktop,true,'reader2',randomUUID())
  await signedIn(desktop)
  await desktop.click('a[href="#notes"]')
  await desktop.waitForSelector('.tabs')
  assert.equal(await desktop.locator('.row').count(),0)
  assert.equal(await desktop.evaluate(()=>JSON.stringify(localStorage).includes('Account only')),false)
  assert.deepEqual(errors,[])
  console.log('Passed signup, guest copy, login errors, sync, progress, reload, logout, isolation, origin, session, stale writes and retry')
} finally {
  await Promise.all(browsers.map(b=>b.close()))
  if (service.exitCode===null && service.signalCode===null) {
    service.kill()
    await once(service,'exit')
  }
  await rm(dir,{recursive:true,force:true})
}
