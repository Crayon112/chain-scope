// Follow the visible quote-search results in MSN Money. Do not rely on guessed instrument IDs.
import {chromium} from 'playwright-core'
import {readFileSync,existsSync,mkdirSync,appendFileSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
const companies=JSON.parse(readFileSync('data/companies.json'))
const stocks=Array.from(new Set(Object.values(companies).flatMap(c=>c.stocks)))
const markets={SH:/SHANGHAI|SHH|SHG|^SSE$/i,SZ:/SHENZHEN|SHE|^SZSE$/i,HK:/HONG KONG|HKG|HKEX|SEHK/i,BJ:/BEIJING|BSE/i,NYSE:/NYSE|NEW YORK/i,NASDAQ:/NASDAQ|NASD/i,OTC:/OTC|PINK/i,LSE:/LON|LSE/i,TSE:/TOKYO|TYO/i,TWSE:/TAIWAN|TAI|TPE/i,TPEX:/TAI|TWO|TPE/i,ASX:/ASX|AUSTRAL/i,TADAWUL:/SAUDI|TADAWUL/i,STO:/STOCKHOLM|STO/i,HEL:/HELSINKI|HEL/i,EPA:/PARIS|PAR\b/i,CPH:/COPENHAGEN|CPH/i,XETRA:/GERMANY|XETRA|XETR/i,NSE:/NATIONAL STOCK|NSE/i,SGX:/SINGAPORE|SGX|SES/i,SIX:/SWISS|SIX|SWX/i,EBR:/BRUSSELS|BRU/i,WSE:/WARSAW|WSE/i,B3:/BRAZIL|BOVESPA|SAO|B3/i,BMV:/MEXICO|MEX/i,NZX:/ZEALAND|NZX/i}
const clean=t=>t.toUpperCase().replace(/^(0+)(?=\d)/,'').replace(/[.\- /]/g,'')
const output='.cache/checked-msn-ui.ndjson'
mkdirSync('.cache',{recursive:true})
const done=new Map((existsSync(output)?readFileSync(output,'utf8').trim().split(/\r?\n/):[]).filter(Boolean).map(s=>{const row=JSON.parse(s);return [row.stock,row]}))
const jobs=stocks.filter(k=>!done.get(k)?.url&&(!process.argv[2]||new RegExp(process.argv[2]).test(k)))
const browser=await chromium.launch({channel:'chrome',headless:true})
const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:1470,height:900}})
await ctx.route('**/*',r=>['image','font','media'].includes(r.request().resourceType())?r.abort():r.continue())
const home='https://www.msn.com/zh-cn/money/stockdetails/nas-aapl/fi-a1mou2'
const input=p=>p.getByPlaceholder('搜索股票、ETF 等等').first()
const choices=p=>p.locator('button[class*="suggestionEntry"]:visible')
async function pick(page,stock){
 const [market,code]=stock.split(':')
 const query=process.env.BY_NAME==='3'?({'HK:00300':'0300','TPEX:6488':'环球晶','TADAWUL:2222':'Saudi Arabian Oil','BJ:920185':'835185'})[stock]||code:process.env.BY_NAME==='2'?({'HK:00300':'Midea','TPEX:6488':'環球晶','TADAWUL:2222':'Aramco','BJ:920185':'BTR New Material'})[stock]||code:process.env.BY_NAME==='1'
   ? ({'HK:00300':'美的集团','TPEX:6488':'GlobalWafers','TADAWUL:2222':'Saudi Aramco','BJ:920185':'贝特瑞','STO:SKF-B':'SKF','CPH:MAERSK-B':'Maersk','STO:ELUX-B':'Electrolux'})[stock]||Object.values(companies).find(c=>c.stocks.includes(stock)).issuer
   :market==='HK'?String(Number(code)):code
 const row={stock,query,checked:new Date().toISOString()}
 const field=input(page)
 await field.waitFor();await wait(1200)
 await field.fill('',{timeout:6000})
 await wait(250)
 await field.fill(query)
 const opt=choices(page)
 await opt.first().waitFor({timeout:5000}).catch(()=>{})
 await wait(700)
 const all=(await opt.allInnerTexts()).map(v=>v.split(/\n/).map(x=>x.trim()).filter(Boolean))
 row.choices=all.slice(0,8)
 const hit=all.findIndex(a=>clean(a[1]||'')===clean(code)&&markets[market]?.test(a[2]||''))
 if(hit===-1)return row
 row.chosen=all[hit]
 const old=page.url()
 await opt.nth(hit).click({timeout:4000})
 await page.waitForURL(u=>u.href!==old&&/\/fi-[a-z0-9]+/i.test(u.pathname),{timeout:5000}).catch(()=>{})
 for(let i=0;i<15;i++){
  await wait(270)
  const title=await page.title().catch(()=>'')
  if(!title.includes('MSN')||!title.includes(' : '))continue
  const id=page.url().match(/\/fi-([a-z0-9]+)(?:[?#]|$)/i)?.[1]
  const symbol=title.split(' ')[0]
  if(id&&clean(symbol)===clean(code)&&title.includes(row.chosen[0])){
    row.title=title.split(' : ').pop().replace(/ - MSN.*$/,'')
    row.url='https://www.msn.com/zh-cn/money/stockdetails/fi-'+id
    delete row.choices
    break
  }
  row.display=title.slice(0,108)
  row.candidate=page.url()
 }
 return row
}
async function worker(){
 let page,fail=0
 while(jobs.length){
  const stock=jobs.shift()
  let row
  try{
   if(!page){
    page=await ctx.newPage()
    page.setDefaultTimeout(18000)
    await page.goto(home,{waitUntil:'domcontentloaded'})
    await input(page).waitFor()
   }
   row=await pick(page,stock)
   fail=row.choices?.length===0?fail+1:0
  }catch(e){row={stock,error:e.message.slice(0,80)};fail++;await page?.close().catch(()=>{});page=null}
  appendFileSync(output,JSON.stringify(row)+'\n')
  if(fail>=4){console.warn('Search unavailable, pausing worker',stock);break}
  await wait(800)
 }
}
try{await Promise.all([worker(),worker()])}finally{await browser.close()}
console.log('Remaining',jobs.length)
