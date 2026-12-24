import {omitted} from '../shared/study.ts'

export const nltEnd = Date.UTC(2027,0,1)

function extract(html:string, id:string, chapter:number, start:number, end:number): (string|null)[] {
  const template = document.createElement('template')
  template.innerHTML = html
  const header = template.content.querySelector('.bk_ch_vs_header')?.textContent
  if (!header?.endsWith(', NLT')) throw Error('Unexpected edition')
  const result:(string|null)[]=[]
  for (const [,number,body] of html.matchAll(/<verse_export\b[^>]*\bvn="(\d+)"[^>]*>([\s\S]*?)<\/verse_export>/gi)) {
    const n=Number(number)
    if (!body || n<start || n>end || result[n-start]!==undefined) throw Error('Unexpected verse')
    template.innerHTML=body
    template.content.querySelectorAll('h1,h2,h3,h4,h5,h6,.vn,.tn,.a-tn,.psa-title,.psa-hebrew,script,style').forEach(node=>node.remove())
    template.content.querySelectorAll('p,br').forEach(node=>node.after(' '))
    result[n-start]=template.content.textContent.replace(/\s+/g,' ').trim()
  }
  for (let n=start;n<=end;n++) {
    if (!result[n-start]) {
      if (!omitted.has(`${id}.${chapter}.${n}`)) throw Error('Incomplete chapter')
      result[n-start]=null
    }
  }
  return result
}

export async function nltChapter(id:string, name:string, chapter:number, count:number): Promise<(string|null)[]> {
  const signal=AbortSignal.timeout(7500)
  const verses:(string|null)[]=[]
  for (let start=1;start<=count;start+=50) {
    const end=Math.min(start+49,count)
    const ref=`${name}.${chapter}.${start}-${end}`
    const query=new URLSearchParams({ref,version:'NLT'})
    const response=await fetch('https://api.nlt.to/api/passages?'+query,{signal,referrerPolicy:'no-referrer'})
    if (!response.ok) throw Error('NLT request failed')
    verses.push(...extract(await response.text(),id,chapter,start,end))
  }
  return verses
}
