import {readFile,writeFile,rename,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {nbsURL,nbsLink,fromNBS} from './feeds.mjs'
import {saveWorld,saveFossils} from './world.mjs'
import {currentJobs,releaseDate} from './current.mjs'
import {minerals,mineralURL,fromMineral,fromEnergy,fromUSDA,fromEast,pdfText,energyURL,usdaURL,eastURL,eastLink} from './feeds.mjs'
const directory=fileURLToPath(new URL('../data/',import.meta.url))
const path=directory+'snapshot.json'
export const HOUR=3600000
const now=()=>new Date().toISOString()
export async function readSnapshot(){
  try{return JSON.parse(await readFile(path,'utf8'))}
  catch(e){if(e.code==='ENOENT')return {feeds:{}};throw e}
}
export async function persist(data){
  await mkdir(directory,{recursive:true})
  const tmp=path+'.'+process.pid+'.tmp'
  await writeFile(tmp,JSON.stringify(data,null,2)+'\n')
  for(let attempt=0;;attempt++){
    try {await rename(tmp,path);return}
    catch(e){
      if(!['EPERM','EBUSY','EACCES'].includes(e.code)||attempt>=6)throw e
      await delay(80*2**attempt)
    }
  }
}
async function download(url,old={},time=35000) {
  const headers={}
  if(old.etag)headers['If-None-Match']=old.etag
  if(old.modified)headers['If-Modified-Since']=old.modified
  const res=await fetch(url,{headers,signal:AbortSignal.timeout(time)})
  if(res.status===304&&old.items)return null
  if(!res.ok)throw Error('HTTP '+res.status)
  if(new URL(url).hostname!==new URL(res.url).hostname||!res.url.startsWith('https://'))throw Error('请求跳转到未知来源')
  const bytes=new Uint8Array(await res.arrayBuffer())
  const hash=createHash('sha256').update(bytes).digest('hex')
  if(old.items&&old.hash===hash)return null
  return {bytes,url:res.url,hash,etag:res.headers.get('etag'),modified:res.headers.get('last-modified')}
}
export function validate(items,prev={}) {
  if(!Object.keys(items).length)throw Error('空数据')
  for(const name of Object.keys(prev))if(!items[name])throw Error('历史品种缺失')
  for(const [name,{rows,unit,kind,additional}] of Object.entries(items)) {
    if(prev[name]?.unit&&prev[name].unit!==unit)throw Error('原始计量单位变更 '+name)
    if(prev[name]?.additional&&!additional)throw Error('明细序列缺失 '+name)
    if(prev[name]&&(prev[name].area!==items[name].area||prev[name].kind!==kind||prev[name].spec!==items[name].spec))throw Error('统计范围或规格变化 '+name)
    if(additional)validate(additional,prev[name]?.additional||{})
    const last=prev[name]?.rows.at(-1)
    if(!rows.length||(last&&last[0]>rows.at(-1)[0]))throw Error('统计期间倒退')
    for(const [i,[period,p,c]] of rows.entries()) {
      const pattern=kind==='price'?/^\d{4}-(0[1-9]|1[012])-(01|11|21)$/:/^\d{4}(-(0[1-9]|1[012]))?$/
      if(!pattern.test(period)||(i&&period<=rows[i-1][0])||!Number.isFinite(p)||p<0||(c!==null&&(!Number.isFinite(c)||c<0)))throw Error('日期或数量异常')
    }
    if(kind==='price'&&!rows.every(row=>row[2]===null&&Number.isFinite(row[4])&&Number.isFinite(row[5])))throw Error('价格与数量列混淆')
    const value=rows.at(-1)[1]
    if(last?.[1]&&kind!=='ytd'&&(value>last[1]*5||value<last[1]/5))throw Error('数值变化异常，需人工复核')
  }
}
export function jobs(){
  const year=new Date().getUTCFullYear()
  const result=Object.keys(minerals).map(id=>({
    id,title:'USGS · '+minerals[id].map(x=>x[0]).join('、'),url:mineralURL(id,year),
    parse:async bytes=>fromMineral(id,year,await pdfText(bytes)),
  }))
  result.unshift({id:'east',title:'东亚期货 · 碳酸锂周报',url:eastURL,async load(old){
    const index=await download(eastURL)
    const target=eastLink(new TextDecoder().decode(index.bytes))
    const result=await download(target,old.origin===target?old:{},90000)
    if(result)result.origin=target
    return result
  },parse:async bytes=>fromEast(await pdfText(bytes))},
  {id:'nbs',title:'国家统计局 · 工业生产月报',url:nbsURL,parse:fromNBS,async load(old){
    for(let i=0;i<3;i++){
      const list=await download(nbsURL+(i?'index_'+i+'.html':''))
      const url=nbsLink(new TextDecoder().decode(list.bytes))
      if(url)return download(url,url===old.url?old:{})
    }
    throw Error('公告目录无可用月报')
  }},
  {id:'energy',title:'OWID · 世界能源数据',url:energyURL,parse:fromEnergy,time:150000},
  {id:'usda',title:'USDA · 农产品供需数据库',url:usdaURL,parse:fromUSDA,async load(old){
    try{return await download(usdaURL,old,540000)}
    catch(e){
      if(!['terminated','fetch failed'].includes(e.message))throw e
      await delay(3000)
      return download(usdaURL,old,540000)
    }
  }})
  return [...result,...currentJobs(download)]
}
export function retainHistory(items,previous){
  for(const [key,item] of Object.entries(items)){
    const prior=previous.items?.[key]
    if(!prior)continue
    if(prior.unit!==item.unit||prior.area!==item.area||prior.kind!==item.kind)throw Error('序列统计口径变更 '+key)
    if(prior.spec!==item.spec)throw Error('价格规格变化 '+key)
    if(item.rows.at(-1)[0]<prior.rows.at(-1)[0])throw Error('报表期间早于缓存')
    const history=prior.rows.filter(r=>r[0]<item.rows[0][0]).map(r=>{
      const row=r.slice()
      row[3]||=previous.url
      return row
    })
    item.rows=[...history,...item.rows].slice(-36)
    if(item.additional&&prior.additional)retainHistory(item.additional,{items:prior.additional,url:previous.url})
  }
}
export async function updateFeed(job,previous={}) {
  const base={title:job.title,url:job.url,...previous}
  try {
    const downloadResult=job.load?await job.load(previous):await download(job.url,previous.url===job.url?previous:{},job.time)
    if(downloadResult){
      const {bytes,...metadata}=downloadResult
      const parsed=await job.parse(bytes)
      const items=job.id==='fossils'?parsed.items:parsed
      if(['east','nbs','nbsPair','nbsEnergy','prices','worldsteel','annual','grain','cotton'].includes(job.id))retainHistory(items,previous)
      if(job.id==='casde'&&previous.published>metadata.published)throw Error('报告版本倒退')
      validate(items,previous.items)
      if(job.id==='fossils')await saveFossils(parsed,metadata.hash)
      if(['energy','usda'].includes(job.id))await saveWorld(job.id,bytes,metadata.hash)
      const published=metadata.published||Object.values(items)[0]?.published||releaseDate(metadata.url||'')||releaseDate(metadata.origin||'')
      Object.assign(base,metadata,{items,published,updated:now()})
    }
    return {...base,checked:now(),failure:null,success:now()}
  }catch(err){
    console.warn(job.id,err.message)
    return {...base,checked:now(),failure:err.message.slice(0,110)}
  }
}
export async function refresh(snapshot,onProgress=()=>{},force=false) {
  const queue=jobs().filter(job=>force||!(Date.now()-Date.parse(snapshot.feeds[job.id]?.checked)<HOUR-1000))
  if(!queue.length)return
  let save=Promise.resolve()
  await Promise.all(Array.from({length:4},async()=>{
    while(queue.length){
      const job=queue.shift()
      snapshot.feeds[job.id]=await updateFeed(job,snapshot.feeds[job.id])
      onProgress()
      save=save.then(()=>persist(snapshot))
      await save
    }
  }))
  snapshot.lastCheck=now()
  await persist(snapshot)
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const data=await readSnapshot()
  await refresh(data,()=>{},true)
  const bad=Object.values(data.feeds).filter(f=>f.failure)
  console.log('已检查',Object.keys(data.feeds).length,'个数据源，异常',bad.length)
  if(bad.length)process.exitCode=1
}
