import assert from 'node:assert/strict'
import {chromium,webkit,devices} from 'playwright'
import {mkdirSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setHidden} from './visibility.mjs'
import espeak from '../src/client/audio/espeak/espeak.js'

const engine=await espeak()
for(const [voice,expected] of [['en-us','həlˈoʊ wˈɜːld\nbᵻfˈɔːɹ\n'],['en','həlˈəʊ wˈɜːld\nbɪfˈɔː\n']]){
  const pointer=engine.ccall('phonemes','number',['string','string'],['Hello world. Before',voice])
  assert.equal(engine.UTF8ToString(pointer),expected)
  engine._free(pointer)
}

const output=process.env.SHOTS || join(tmpdir(),'selah-kokoro-shots')
mkdirSync(output,{recursive:true})
const url=new URL(process.env.SELAH_URL || 'http://127.0.0.1:5173/').origin+'/'
for(const [engine,phone] of [[webkit,'iPhone 13'],[chromium,'Pixel 7']]){
  const dir=mkdtempSync(join(tmpdir(),'selah-voices-'))
  const c=await engine.launchPersistentContext(dir,{...devices[phone],deviceScaleFactor:1})
  try{
    const p=c.pages()[0] || await c.newPage()
    const errors=[]
    p.setDefaultTimeout(90000)
    p.on('pageerror',e=>errors.push(e.message))
    const requests=[]
    p.on('request',req=>{if(req.url().includes('/kokoro-v1/'))requests.push(req.url())})
    await p.addInitScript(()=>{
      localStorage.setItem('selah.translation','KJV')
      Object.defineProperty(window,'speechSynthesis',{value:undefined})
      const start=AudioBufferSourceNode.prototype.start
      window.buffers=[]
      const resume=AudioContext.prototype.resume
      AudioContext.prototype.resume=function(){
        window.context=this
        return resume.call(this)
      }
      const play=HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play=function(){
        this.muted=true
        if (!this.muted) throw Error('Could not mute preview')
        window.sample=this
        this.addEventListener('playing',()=>{window.previewPlayed=true},{once:true})
        return play.call(this)
      }
      AudioBufferSourceNode.prototype.start=function(...args){
        window.buffers.push([this.context.state,this.buffer.duration,this.buffer.getChannelData(0).some(x=>Math.abs(x)>0.01)])
        for(let channel=0;channel<this.buffer.numberOfChannels;channel++) this.buffer.getChannelData(channel).fill(0)
        return start.apply(this,args)
      }
    })

    await p.route(/^https?:/,r=>r.request().url().startsWith(url)?r.continue():r.abort())
    await p.goto(url+'#read/JHN.11.35')
    await p.click('#listen')
    await p.click('#kokoro-options summary')
    await p.waitForSelector('#kokoro-download:enabled')
    for (const voice of ['am_michael','af_heart']) {
      await p.selectOption('#kokoro-voice',voice)
      const box=await p.locator('#kokoro-voice').evaluate(el=>[el.offsetHeight,getComputedStyle(el).paddingBlock])
      assert.deepEqual(box,[44,'0px'])
    }
    await p.click('#kokoro-preview')
    await p.waitForFunction(()=>window.previewPlayed)
    assert.ok(await p.evaluate(()=>sample.muted && !sample.paused))
    await setHidden(p,true)
    assert.ok(await p.evaluate(()=>sample.paused),'Preview must stop when hidden')
    await p.evaluate(()=>document.querySelector('#kokoro-preview').click())
    assert.equal(await p.innerText('#kokoro-preview'),'Preview')
    await setHidden(p,false)
    assert.ok(await p.evaluate(()=>sample.paused),'Preview must stay stopped on return')
    assert.equal(requests.length,0)
    await p.screenshot({path:join(output,engine.name()+'-downloads.png')})
    await p.click('#kokoro-download')
    await p.waitForFunction(()=>document.querySelector('#voice').value==='kokoro:af_heart')
    assert.ok(requests.length>0)
    const count=requests.length
    await p.selectOption('#kokoro-voice','bf_emma')
    await p.click('#kokoro-download')
    await p.waitForFunction(()=>document.querySelector('#voice').value==='kokoro:bf_emma')
    assert.equal(requests.length,count+1)
    await p.selectOption('#voice','kokoro:af_heart')
    await p.reload()
    await p.waitForSelector('#listen:enabled')
    await c.setOffline(true)
    await p.click('#listen')
    await p.waitForFunction(()=>document.querySelector('#voice').value==='kokoro:af_heart')
    const t=Date.now()
    await p.click('#play')
    await p.waitForSelector('#v35.speaking')
    console.log(phone,'offline synthesis first verse ms',Date.now()-t)
    await p.click('#pause')
    await p.screenshot({path:join(output,engine.name()+'-reading.png')})
    await p.click('#pause')
    await p.waitForSelector('#v36.speaking')
    const results=await p.evaluate(()=>window.buffers)
    assert.equal(results.length,2)
    assert.ok(results.every(([state,duration,nonzero])=>state==='running'&&duration>0&&nonzero))
    console.log('Second verse after resume ms',Date.now()-t,results)
    await p.click('#stop')
    assert.equal(await p.locator('.speaking').count(),0)
    assert.equal(requests.length,count+1)
    for(const phase of ['preparing','playing']){
      await p.click('#listen')
      await p.waitForSelector('#play:enabled')
      assert.equal(await p.inputValue('#voice'),'kokoro:af_heart')
      await setHidden(p,true)
      await p.evaluate(()=>document.querySelector('#play').click())
      assert.equal(await p.locator('#stop').count(),0)
      await setHidden(p,false)
      await p.click('#play')
      if(phase==='playing') await p.waitForSelector('#v35.speaking')
      else assert.match(await p.innerText('#position'),/Preparing/)
      await setHidden(p,true)
      await setHidden(p,false)
      assert.equal(await p.locator('#stop').count(),0,phase+' must stop when hidden')
      assert.equal(await p.locator('.speaking').count(),0)
      await p.waitForFunction(()=>context.state==='closed',null,{timeout:3000})
      assert.equal(await p.evaluate(()=>buffers.length),phase==='playing'?3:2)
    }
    await p.click('#listen')
    await p.click('#kokoro-options summary')
    await p.waitForSelector('#kokoro-remove:enabled')
    await p.click('#kokoro-remove')
    await p.waitForFunction(()=>!document.querySelector('option[value="kokoro:af_heart"]'))
    await p.selectOption('#kokoro-voice','bf_emma')
    await p.click('#kokoro-remove')
    await p.waitForFunction(()=>!document.querySelector('option[value^="kokoro:"]'))
    await p.waitForFunction(async()=>!await caches.has('selah-kokoro-v1'))
    await p.evaluate(async()=>{
      const partial=await caches.open('selah-kokoro-v1')
      await partial.put('/kokoro-v1/model-0.bin',new Response('incomplete'))
      await caches.open('other-data')
    })
    await c.setOffline(false)
    await p.reload()
    await p.click('#listen')
    await p.click('#kokoro-options summary')
    await p.waitForSelector('#kokoro-download:enabled')
    assert.equal(await p.locator('#kokoro-remove').isVisible(),true)
    await p.click('#kokoro-remove')
    await p.waitForFunction(async()=>!await caches.has('selah-kokoro-v1'))
    assert.equal(await p.evaluate(()=>caches.has('other-data')),true)
    assert.deepEqual(errors,[])
  } finally {
    await c.close()
    rmSync(dir,{recursive:true,force:true})
  }
}
