import {chromium, webkit} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {setHidden} from './visibility.mjs'

const url = process.argv.includes('--portable') ? new URL('../dist/Selah.html', import.meta.url).href : process.env.SELAH_URL || 'http://127.0.0.1:5173/'
const output = process.env.SHOTS || '/private/tmp/selah-check'
await mkdir(output,{recursive:true})
async function checkPlace(page,click,view) {
  const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('selah.v1')))
  const open=async (key,verse)=>{
    await page.evaluate(key=>{location.hash='read/'+key},key)
    await page.waitForSelector('[data-action="verse '+verse+'"]')
  }
  const scrollTo=n=>page.evaluate(n=>new Promise(done=>{
    const before=scrollY
    document.addEventListener('scroll',()=>done(),{once:true})
    document.querySelector('#v'+n).scrollIntoView()
    if (scrollY===before) done()
  }),n)
  const saved=n=>page.waitForFunction(n=>JSON.parse(localStorage.getItem('selah.v1')).verse===n,n)
  const at=async n=>{
    await page.waitForFunction(n=>Math.abs(document.querySelector('#v'+n)?.getBoundingClientRect().top-80)<2,n)
  }
  const resumed=async n=>{
    await click('nav a[href="#today"]')
    await page.waitForSelector('.resume')
    assert.equal((await page.innerText('.resume')).trim(),'Continue John 3:'+n)
    await click('.resume')
    await at(n)
  }
  await open('JHN.3','JHN.3.36')
  assert.equal((await stored()).verse,undefined)
  await scrollTo(20)
  await saved(20)
  await scrollTo(15)
  await saved(15)
  await page.evaluate(()=>scrollTo(0,0))
  await page.waitForTimeout(1300)
  assert.equal((await stored()).verse,15)
  await scrollTo(30)
  await resumed(15)
  await resumed(15)
  await page.reload()
  await at(15)
  await page.selectOption('#translation-picker','KJV')
  await at(15)
  await page.selectOption('#translation-picker','NLT')
  await at(15)
  await click('nav a[href="#bible"]')
  await page.waitForSelector('.books')
  await page.goBack()
  await at(15)
  await page.goBack()
  await page.waitForSelector('.resume')
  assert.equal((await stored()).verse,15)
  await view('today')
  await open('JHN.3','JHN.3.36')
  await at(15)

  const other=await page.context().newPage()
  await other.goto(page.url().split('#')[0]+'#notes')
  await other.waitForSelector('.tabs')
  await other.evaluate(()=>{
    const study=JSON.parse(localStorage.getItem('selah.v1'))
    localStorage.setItem('selah.v1',JSON.stringify({...study,notes:{...study.notes,'GEN.1.1':'From another tab'}}))
  })
  await other.close()
  await page.waitForTimeout(200)
  await scrollTo(12)
  await saved(12)
  await scrollTo(18)
  await setHidden(page,true)
  assert.equal((await stored()).verse,18)
  await setHidden(page,false)
  assert.equal((await stored()).notes['GEN.1.1'],'From another tab')

  await click('[data-action="read JHN.3"]')
  await page.getByText('Mark unread').waitFor()
  let study=await stored()
  assert.deepEqual([study.last,study.verse,study.read],['JHN.4',undefined,{'JHN.3':true}])
  await scrollTo(5)
  await page.evaluate(()=>{location.hash='bible/JHN'})
  await page.waitForSelector('.chapters .read')
  assert.deepEqual(await page.locator('.chapters .read').evaluateAll(nodes=>nodes.map(n=>n.ariaLabel)),['3, read'])
  await view('chapters')
  await click('nav a[href="#bible"]')
  assert.equal((await page.innerText('main .primary')).trim(),'Continue John 4')
  await open('JHN.3','JHN.3.36')
  await click('[data-action="read JHN.3"]')
  await page.getByText('Mark chapter read').waitFor()
  assert.deepEqual((await stored()).read,{})
  await view('chapter-end')

  await scrollTo(20)
  await open('JHN.3.16','JHN.3.36')
  await page.waitForSelector('#v16.focus')
  assert.equal((await stored()).verse,undefined)
  await scrollTo(20)
  await saved(20)
  await open('JHN.3','JHN.3.36')
  await at(20)
  await page.evaluate(()=>{
    location.hash='today'
    Object.defineProperty(document.fonts,'ready',{configurable:true,value:new Promise(done=>{window.finishFonts=done})})
  })
  await click('.resume')
  await at(20)
  await scrollTo(10)
  await saved(10)
  await page.evaluate(()=>{window.finishFonts();delete document.fonts.ready})
  await page.waitForTimeout(100)
  await at(10)
  await open('MRK.16','MRK.16.20')
  await click('[data-action="read MRK.16"]')
  assert.equal((await stored()).last,'LUK.1')
  await open('REV.22','REV.22.21')
  await click('[data-action="read REV.22"]')
  assert.equal((await stored()).last,'REV.22')

  await click('nav a[href="#plans"]')
  await page.locator('main .row a').filter({hasText:'Genesis'}).click()
  await click('.center .primary')
  await page.waitForSelector('[data-action="finish"]')
  await click('[data-action="finish"]')
  await page.waitForSelector('.center .art')
  assert.equal((await stored()).read['GEN.1'],true)
}

async function check(engine,width) {
  const browser=await engine.launch()
  try {
    const context=await browser.newContext({viewport:{width,height:width<500?844:1000},hasTouch:width<500})
    const page=await context.newPage()
    page.setDefaultTimeout(9000)
    const errors=[]
    const responses=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('response',r=>{if(r.url().includes('api.nlt.to'))responses.push(r.status())})
    const mobile=width===390
    const live=width===1440 && Date.now()<Date.UTC(2027,0,1) && !!process.env.SELAH_CHECK_TYNDALE
    if (mobile && url.startsWith('file:')) await page.context().setOffline(true)
    await page.route('**/api/scripture/**',r=>r.fulfill({status:503,json:{error:'unconfigured'}}))
    if (!live) {
      await page.route('https://api.nlt.to/**',route=>route.abort())
      await page.route('https://bible-api.com/**',route=>route.abort())
    }
    await page.clock.setFixedTime(new Date(2026,11,20,12))
    const click=s=>page.locator(s).first().click()
    const action=a=>click(`[data-action="${a}"]`)
    const view=async name=>{
      if(['today','bible','plans','diary','notes'].includes(name)) await page.waitForSelector('nav [aria-current][href="#'+name+'"]')
      await page.evaluate(()=>document.fonts.ready)
      const overflow=await page.evaluate(()=>[...document.querySelectorAll('html,.row,dialog[open],.line,nav,.hero,.fields, .narrow, .dates, .tabs')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className||e.tagName))
      assert.deepEqual(overflow,[],name+' overflows at '+width+' '+overflow)
      await page.screenshot({path:`${output}/${width}-${name}.png`})
    }
    if (width===1440 || mobile) await page.addInitScript(()=>{
      const synth=new EventTarget()
      synth.getVoices=()=>synth.empty?[]:[
        {localService:false,lang:'en-US',name:'Remote'},
        {localService:true,lang:'en-US',name:'Samantha',voiceURI:'local:en'},
        {localService:true,lang:'es-ES',name:'María'}
      ]
      synth.speak=utterance=>{window.speech=utterance}
      synth.cancel=()=>{window.cancelled=window.speech;window.speech=null}
      Object.defineProperty(window,'speechSynthesis',{value:synth})
      Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {
        constructor(text){this.text=text}
      }})
    })
    await page.goto(url)
    await page.waitForFunction(()=>document.querySelector('blockquote')?.textContent.startsWith('“'))
    await view('today')
    assert.equal(await page.locator('.dates button:visible').count()>=28,width>760)
    assert.ok(await page.evaluate(()=>[...document.querySelectorAll('nav a')].every(a=>{
      const range=document.createRange()
      range.selectNodeContents(a.lastChild)
      return range.getClientRects().length===1
    })), 'Wrapped navigation at '+width)
    const version=live?'NLT':'KJV'
    assert.ok((await page.innerText('.citation')).includes(version),'Wrong daily translation')
    if (live) assert.ok(responses.includes(200),'No NLT API success')
    const download = 'https://app.bible.com/zReCb3dxvQ'
    await action('profile')
    await click('dialog [data-action="offline-nlt"]')
    assert.equal(await page.getAttribute('dialog .primary','href'),download)
    assert.match(await page.innerText('dialog'),/iPhone/)
    assert.match(await page.innerText('dialog'),/Android/)
    await page.locator('dialog img').evaluate(img=>img.decode())
    if(url.startsWith('file:')) assert.match(await page.getAttribute('dialog img','src'),/^data:image\/png;base64,/)
    await view('offline-nlt')
    await action('close')
    await action('share PSA.23.1')
    assert.ok((await page.innerText('.quote')).includes(version))
    await action('close')
    if(![390,1440].includes(width)){
      for(const route of ['bible','plans','diary','notes']){
        await click('nav a[href="#'+route+'"]')
        await page.waitForURL('**#'+route)
        await view(route)
      }
      return
    }
    await click('.hero .primary')
    await page.waitForSelector('#v1')
    await view('reader')
    assert.equal(await page.locator('.verse').count(),6)
    assert.ok((await page.innerText('.reader .eyebrow')).includes(live?'NEW LIVING TRANSLATION':'KING JAMES VERSION'))
    assert.equal(await page.getAttribute('.reader a[href*="bible.com/"]','href'),'https://www.bible.com/bible/116/PSA.23.1.NLT')
    if(live) assert.match(await page.innerText('#v1'),/all that I need/)
    await click('#v1')
    await click('dialog [data-action^="note "]')
    await page.fill('textarea','A quiet reflection <test>')
    await click('#note .primary')
    await click('#v1')
    await click('dialog [data-action^="highlight "]')
    await page.waitForSelector('#v1.highlight')
    await click('#v1')
    await click('dialog [data-action^="bookmark "]')
    await click('nav a[href="#notes"]')
    await page.getByText('A quiet reflection <test>').waitFor()
    await view('notes')
    for (const tab of ['Bookmarks','Highlights']) {
      await action('tab '+tab)
      await page.waitForSelector('.row h3')
    }
    await click('nav a[href="#plans"]')
    await view('plans')
    await action('new')
    await page.fill('#name','Morning study')
    await page.selectOption('#book','JHN')
    await page.selectOption('#chapter','3')
    await page.selectOption('#from','16')
    await page.selectOption('#to','18')
    await action('add')
    await page.selectOption('#chapter','4')
    await action('add')
    await view('editor')
    await click('#editor .primary')
    await page.getByText('Morning study',{exact:true}).waitFor()
    await view('custom')
    await click('.center .primary')
    await page.waitForSelector('#v16')
    assert.equal(await page.locator('.verse.focus').count(),3)
    assert.match(await page.innerText('#v16'),live?/how God loved/:/God so loved/)
    await click('#listen')
    await click('#play')
    await page.waitForSelector('#v16.speaking')
    await setHidden(page,true)
    assert.ok(await page.evaluate(()=>!window.speech),'Device speech must stop when hidden')
    await setHidden(page,false)
    await page.evaluate(()=>cancelled.onend())
    assert.ok(await page.evaluate(()=>!window.speech))
    assert.equal(await page.locator('#stop').count(),0)
    await click('#listen')
    const recordings=page.locator('dialog .narration a')
    assert.deepEqual(await recordings.evaluateAll(links=>links.map(a=>[a.href,a.rel])),[
      ['https://www.bible.com/audio-bible/116/JHN.3.NLT','noreferrer'],
      ['https://www.bible.com/audio-bible/111/JHN.3.NIV','noreferrer'],
      ['https://www.bible.com/audio-bible/392/JHN.3.CEV','noreferrer'],
      ['https://www.bible.com/audio-bible/1/JHN.3.KJV','noreferrer']
    ])
    assert.match(await page.innerText('dialog'),/Hands-free/)
    assert.match(await page.innerText('dialog'),/verse 16/)
    assert.equal(await page.locator('#voice option').count(),1)
    await page.selectOption('#speed','0.8')
    await view('listen')
    await click('#play')
    await page.waitForSelector('#v16.speaking')
    assert.equal(await page.innerText('.reader .eyebrow'),'KING JAMES VERSION')
    assert.match(await page.evaluate(()=>speech.text),/^For God so loved/)
    assert.deepEqual(await page.evaluate(()=>[speech.rate,speech.voice.name]),[0.8,'Samantha'])
    await view('playing')
    await page.evaluate(()=>speech.onend())
    await page.waitForSelector('#v17.speaking')
    await click('#pause')
    assert.match(await page.innerText('#pause'),/Resume/)
    await click('#pause')
    assert.match(await page.innerText('#pause'),/Pause/)
    await page.waitForSelector('#v17.speaking')
    await click('#stop')
    await page.evaluate(()=>cancelled.onend())
    assert.ok(await page.evaluate(()=>!window.speech))
    assert.equal(await page.locator('.speaking').count(),0)
    assert.match(await page.innerText('#v16'),live?/how God loved/:/God so loved/)
    await click('#listen')
    await page.evaluate(()=>{
      speechSynthesis.empty=true
      speechSynthesis.dispatchEvent(new Event('voiceschanged'))
    })
    assert.equal(await page.isVisible('#play'),false)
    assert.equal(await recordings.last().isVisible(),true)
    assert.match(await page.innerText('#voice-status'),/No English voice/)
    await page.evaluate(()=>{
      speechSynthesis.empty=false
      speechSynthesis.dispatchEvent(new Event('voiceschanged'))
    })
    await click('#play')
    await page.waitForSelector('#v16.speaking')
    await action('finish')
    await page.getByText('1 of 2 readings complete').waitFor()
    assert.ok(await page.evaluate(()=>!window.speech))
    await page.reload()
    await page.getByText('1 of 2 readings complete').waitFor()
    await click('nav a[href="#diary"]')
    await page.getByText('John 3:16–18',{exact:true}).waitFor()
    await view('diary')
    await click('nav a[href="#bible"]')
    await view('bible')
    await click('main [data-action="offline-nlt"]')
    assert.equal(await page.getAttribute('dialog .primary','href'),download)
    await action('close')
    await action('search')
    await page.fill('#query','still waters')
    await page.getByText('Psalm 23:2',{exact:true}).waitFor()
    await view('search')
    await page.fill('#query','John 03:016')
    assert.equal(await page.locator('#results a').first().getAttribute('href'),'#read/JHN.3.16')
    await click('#results a')
    await page.waitForSelector('#v16.focus')
    await click('nav a[href="#notes"]')
    await page.getByText('A quiet reflection <test>').waitFor()
    await click('nav a[href="#plans"]')
    await page.getByText('Morning study').click()
    await click('[data-action^="edit "]')
    await action('up 1')
    await page.fill('#name','Reordered plan')
    await click('#editor .primary')
    await page.getByText('Reordered plan').waitFor()
    assert.equal(await page.locator('.row h3').first().innerText(),'John 4')
    await click('[data-action^="delete "]')
    await click('[data-action^="confirm "]')
    await page.getByRole('heading',{name:'My plans'}).waitFor()
    await page.reload()
    await page.waitForSelector('main .row')
    assert.equal(await page.locator('main').getByText('Reordered plan').count(),0)
    await checkPlace(page,click,view)
    await click('nav a[href="#today"]')
    await page.waitForSelector('blockquote')
    for (const [day,verse] of [[20,'Psalm 23:1'],[21,'Matthew 5:9'],[25,'John 1:14']]) {
      await page.clock.setFixedTime(new Date(2026,11,day,12))
      await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
      await page.waitForFunction(v=>document.querySelector('.citation')?.textContent.includes(v) && document.querySelector('blockquote')?.textContent.startsWith('“'),verse)
    }
    await view('long-verse')
    if (live) {
      await page.goto(url+'#read/PSA.119')
      await page.waitForSelector('#v176')
      assert.equal(await page.locator('.verse').count(),176)
      assert.equal(await page.innerText('.reader .eyebrow'),'NEW LIVING TRANSLATION')
      for (const [ref,last] of [['GEN.1',31],['MAT.5',48],['1JN.4',21],['MAT.17',27]]) {
        await page.goto(url+'#read/'+ref)
        await page.waitForSelector('.reader h1')
        await page.waitForFunction(ref=>document.querySelector('#v1')?.dataset.action==='verse '+ref+'.1',ref)
        await page.waitForSelector('#v'+last)
        assert.equal(await page.innerText('.reader .eyebrow'),'NEW LIVING TRANSLATION',ref)
      }
      await page.clock.setFixedTime(new Date(2027,0,2,12))
      await page.goto(url+'#read/JHN.1')
      await page.waitForSelector('#v51')
      assert.equal(await page.innerText('.reader .eyebrow'),'KING JAMES VERSION')
      assert.equal(await page.getAttribute('.reader .center a','href'),'https://www.bible.com/bible/116/JHN.1.NLT')
      await click('nav a[href="#today"]')
      await page.waitForSelector('.citation a')
      assert.match(await page.innerText('#translation'),/^KJV/)
      assert.match(await page.getAttribute('.citation a','href'),/^https:\/\/www\.bible\.com\/bible\/116\/.+\.NLT$/)
      assert.doesNotMatch(await page.evaluate(()=>localStorage.getItem('selah.v1')), /all that I need/)
    }
    assert.deepEqual(errors,[])
    console.log(engine.name(),width,'passed',mobile?'API blocked, local text verified':responses)
  } finally {
    await browser.close()
  }
}
for(const width of [1440,390,3440,768,320]) await check(width===390?webkit:chromium,width)

if (!url.startsWith('file:')) await import('./editions.mjs')
