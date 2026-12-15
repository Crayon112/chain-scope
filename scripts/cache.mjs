// Pages runs on a clean checkout. Only restore complete, newer records from the hourly cache.
import {readFile,writeFile,copyFile,mkdir} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {validate} from './refresh.mjs'
const paired=['energy','usda','fossils']
const files=['snapshot.json','trade.json',...paired.map(id=>'world-'+id+'.json')]
const load=async path=>JSON.parse(await readFile(path,'utf8'))
export function prefer(base,next){
  if(!next?.items||!next?.success||!(next.checked>base.checked)||next.success<base.success)return false
  if(base.published&&(!next.published||base.published>next.published))return false
  validate(next.items,base.items)
  for(const [name,item] of Object.entries(base.items)){
    const n=next.items[name]
    if(n.area!==item.area||n.kind!==item.kind||n.spec!==item.spec||n.rows[0][0]>item.rows[0][0]&&n.rows.at(-1)[0]===item.rows.at(-1)[0])return false
  }
  return true
}
export async function cache(action,dir='data'){
  const dest=join(dir,'.hourly')
  if(action==='save'){
    await mkdir(dest,{recursive:true})
    for(const file of files)await copyFile(join(dir,file),join(dest,file))
    return
  }
  if(action!=='restore')throw Error('Expected save or restore')
  let previous
  try{previous=await load(join(dest,'snapshot.json'))}
  catch(e){if(e.code==='ENOENT')return;throw e}
  const base=await load(join(dir,'snapshot.json'))
  let count=0
  for(const [id,feed] of Object.entries(base.feeds)){
    try{
      const next=previous.feeds[id]
      if(!prefer(feed,next))continue
      if(paired.includes(id)){
        const file='world-'+id+'.json'
        const raw=await load(join(dest,file))
        if(raw.hash!==next.hash)throw Error('unmatched country table')
        await copyFile(join(dest,file),join(dir,file))
      }
      base.feeds[id]=next
      count++
    }catch(err){console.warn('Ignoring cached',id,err.message)}
  }
  if(count){
    if(previous.lastCheck>base.lastCheck)base.lastCheck=previous.lastCheck
    await writeFile(join(dir,'snapshot.json'),JSON.stringify(base,null,2)+'\n')
  }
  const saved=await load(join(dest,'trade.json')),trade=await load(join(dir,'trade.json'))
  if(saved.checked>trade.checked&&Object.entries(trade.items).every(([k,t])=>saved.items[k]?.year>=t.year)){
    await copyFile(join(dest,'trade.json'),join(dir,'trade.json'))
  }
  console.log('Restored',count,'newer sources')
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await cache(process.argv[2])
