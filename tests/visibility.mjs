export async function setHidden(page,hidden) {
  await page.evaluate(value=>{
    Object.defineProperty(document,'hidden',{configurable:true,value})
    Object.defineProperty(document,'visibilityState',{configurable:true,value:value?'hidden':'visible'})
    document.dispatchEvent(new Event('visibilitychange'))
  },hidden)
}
