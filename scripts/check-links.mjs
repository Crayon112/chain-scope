// Check the public destinations listed in the directory. Persist response metadata only.
import {readFileSync,appendFileSync,mkdirSync,existsSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
// Candidate routing only. The client consumes the reviewed snapshot, never these guesses.
function ths(stock){
 const [market,code]=stock.split(':')
 if(market==='HK')return 'https://stockpage.10jqka.com.cn/basicweb/176/HK'+code.slice(1)+'/'
 if(['NYSE','NASDAQ','OTC'].includes(market))return 'https://stockpage.10jqka.com.cn/basicweb/184/'+code+'/'
 return 'https://stockpage.10jqka.com.cn/'+code+'/'
}
const db=JSON.parse(readFileSync('data/companies.json'))
const stocks=Array.from(new Set(Object.values(db).flatMap(c=>c.stocks))).sort()
const [kind,mode]=process.argv.slice(2)
if(!['ths','web','report','ir'].includes(kind))throw Error('Expected ths, web, report or ir')
const quotesMode=kind==='ths'
const jobs=quotesMode?stocks.map(k=>[k,ths(k)]):Array.from(new Set(Object.values(db).map(c=>c[kind]).filter(Boolean))).map(k=>[k,k])
mkdirSync('.cache',{recursive:true})
const file='.cache/checked-'+kind+'.ndjson'
const cached=new Map((existsSync(file)?readFileSync(file,'utf8').split(/\r?\n/):[]).filter(Boolean).map(s=>{let r=JSON.parse(s);return [r.key,r]}))
const queue=jobs.filter(([k,url])=>{
 const prior=cached.get(k)
 return url&&(!prior||prior.url!==url||mode==='all'||mode==='retry'&&prior.status!==200&&prior.status!==206)
})
const startTimes={},paused=new Set()
const pause=quotesMode?1150:750
async function check(key,url){
 const domain=new URL(url).hostname
 if(paused.has(domain))return
 const earliest=Math.max(startTimes[domain]||0,Date.now())
 startTimes[domain]=earliest+pause
 await wait(earliest-Date.now())
 if(paused.has(domain))return
 const time=new Date().toISOString(),signal=AbortSignal.timeout(18000)
 let outcome={key,url,time}
 try{
  const r=await fetch(url,{signal,headers:kind==='report'&&/\.pdf\b/i.test(url)?{Range:'bytes=0-65535'}:{}})
  outcome.status=r.status
  if(r.url!==url)outcome.destination=r.url
  if(r.status===429)paused.add(domain)
  const content=r.headers.get('content-type')||''
  const data=[]
  let received=0
  if(r.body&&r.ok){
   for await(const chunk of r.body){
    data.push(chunk);received+=chunk.length
    if(received>=100000)break
    if(received>=1024&&(Buffer.from(data[0]).includes('%PDF-')||content.includes('/pdf')))break
   }
  }else await r.body?.cancel()
  const bytes=Buffer.concat(data)
  if(bytes.subarray(0,1024).includes('%PDF-'))outcome.document='pdf'
  else{
   const utf=bytes.toString('utf8')
   const html=/charset=["']?(gbk|gb2312|gb18030)/i.test(content+' '+utf.slice(0,1500))&&utf.includes('\uFFFD')?new TextDecoder('gb18030').decode(bytes):utf
   outcome.title=(html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]||'').replace(/\s+/g,' ').trim().slice(0,150)
  }
 }catch(e){outcome.error=e.cause?.code||e.name;outcome.status=0}
 appendFileSync(file,JSON.stringify(outcome)+'\n')
 cached.set(key,outcome)
}
console.log(kind,queue.length,'queued')
await Promise.all(Array.from({length:quotesMode?3:6},async()=>{
 while(queue.length)await check(...queue.shift())
}))
console.log(kind,cached.size,'checked',Array.from(paused))
