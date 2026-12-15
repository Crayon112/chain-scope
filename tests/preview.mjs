import { chromium } from 'playwright-core'
import fs from 'node:fs'
fs.mkdirSync('.cache',{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage()
  page.on('pageerror',e=>console.error(e))
  page.on('console',e=>{if(e.type()==='error')console.error(e.text())})
  for(const dims of process.argv.slice(2)){
    const [width,height]=dims.split('x').map(Number)
    await page.setViewportSize({width,height})
    await page.goto('http://127.0.0.1:4173',{waitUntil:'networkidle'})
    await page.screenshot({path:'.cache/'+dims+'.png'})
    console.log(dims,await page.evaluate(()=>[document.body.scrollHeight,document.body.scrollWidth,document.querySelectorAll('.node').length]))
  }
}finally{await browser.close()}
