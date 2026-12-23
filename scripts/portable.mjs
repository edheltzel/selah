import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {extname} from 'node:path'
import assert from 'node:assert/strict'

const mime = {'.woff2':'font/woff2','.webp':'image/webp','.png':'image/png','.json':'application/json','.svg':'image/svg+xml'}
const files = readdirSync('dist/assets')
writeFileSync('dist/licenses.txt',readFileSync('licenses.txt'))
const read = name => readFileSync('dist/assets/'+name)
let html = readFileSync('dist/index.html','utf8')
  .replace(/<script type="module"[^>]*src="\/assets\/([^"]+)"><\/script>/,(_,name)=>'<script type="module">'+read(name)+'</script>')
  .replace(/<link rel="stylesheet"[^>]*href="\/assets\/([^"]+)">/,(_,name)=>'<style>'+read(name)+'</style>')
  .replace('</body>',()=>'<template id="licenses">'+readFileSync('licenses.txt','utf8')+'</template></body>')
for (const name of files) {
  const type=mime[extname(name)]
  if (type) html=html.replaceAll('/assets/'+name, 'data:'+type+';base64,'+read(name).toString('base64'))
}
assert(!html.includes('/assets/'))
assert(html.includes('data:application/json;base64,'))
assert(html.includes('data:image/png;base64,'+readFileSync('src/assets/nlt-download.png').toString('base64')))
writeFileSync('dist/Selah.html',html)
