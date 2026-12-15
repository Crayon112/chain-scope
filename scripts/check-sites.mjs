// Retry ambiguous website responses in a normal browser, without bypassing access controls.
import {chromium} from 'playwright-core'
import {readFileSync,appendFileSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
const records=new Map(readFileSync('.cache/checked-web.ndjson','utf8').trim().split(/\r?\n/).map(JSON.parse).map(r=>[r.key,r]))
const urls=[...new Set(Object.values(JSON.parse(readFileSync('data/companies.json'))).map(c=>c.web).filter(Boolean))]
const jobs=urls.filter(url=>{
 const r=records.get(url)
 return r&&(!r.title||r.error||r.status!==200||/proxy|验证身份|升级维护|无标题/i.test(r.title))&&r.status!==429
})
const browser=await chromium.launch({channel:'chrome',headless:true})
console.log('sites queued',jobs.length)
async function check(){
  while(jobs.length){
    const key=jobs.shift(),time=new Date().toISOString()
    const context=await browser.newContext({locale:'zh-CN',acceptDownloads:false})
    const page=await context.newPage()
    await page.route('**/*',route=>['font','media','image'].includes(route.request().resourceType())?route.abort():route.continue())
    let result={key,time}
    try{
      const r=await page.goto(key,{waitUntil:'domcontentloaded',timeout:11000})
      await wait(800)
      result={...result,status:r?.status(),title:(await page.title()).trim().replace(/\s+/g,' ').slice(0,100),destination:page.url()}
    }catch(e){result.error=e.message.match(/net::(\w+)/)?.[1]||e.name}
    await context.close()
    appendFileSync('.cache/checked-browser.ndjson',JSON.stringify(result)+'\n')
  }
}
try{await Promise.all(Array.from({length:3},check))}finally{await browser.close()}
