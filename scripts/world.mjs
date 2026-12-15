import {parse} from 'csv-parse/sync'
import {readFile,writeFile,rename} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
import {crops,unpackPSD,energyURL,usdaURL} from './feeds.mjs'
import regions from '../data/regions.json' with {type:'json'}
const {aliases}=regions
const cropNames={...crops,
 '0577400':'扁桃仁','0011000':'活牛','0013000':'生猪','0579305':'鲜樱桃','0224200':'脱脂奶粉','0572220':'葡萄柚','0575100':'鲜食葡萄','0572120':'柠檬及青柠',
 '0813700':'椰干粕','0813300':'棉籽粕','0814200':'鱼粉','0813800':'棕榈仁粕','0813200':'花生粕','0813101':'豆粕（本地口径）','0813500':'葵花籽粕',
 '0459100':'粟','0459900':'混合谷物','4242000':'椰子油','4233000':'棉籽油','4235000':'橄榄油','4243000':'棕榈油','4244000':'棕榈仁油',
 '4232001':'豆油（本地口径）','4236000':'葵花籽油','2231000':'椰干','2223000':'棉籽','2232000':'棕榈仁','2222001':'大豆（本地口径）','2224000':'葵花籽',
 '0585100':'橙汁','0571120':'鲜橙','0579309':'桃及油桃','0579220':'鲜梨','0577907':'带壳开心果','0114200':'肉鸡肉','0451000':'黑麦',
 '0459200':'高粱','0612000':'食糖','0571220':'柑橘','0577901':'带壳核桃'}
const fromYear=2016
const fields=['Production','Domestic Consumption','Imports','Exports']
const electricity={电力:['electricity_generation','electricity_demand'],煤炭:['coal_production','coal_consumption'],石油:['oil_production','oil_consumption'],天然气:['gas_production','gas_consumption'],光伏电力:['solar_electricity'],风电:['wind_electricity'],水电:['hydro_electricity'],核电:['nuclear_electricity'],生物质发电:['biofuel_electricity'],燃煤发电:['coal_electricity'],燃气发电:['gas_electricity'],燃油发电:['oil_electricity']}
function add(items,name,description,code,unit,area,market,year,values,aggregate){
  const group=items[name]??={code,unit,description,markets:{}}
  if(group.unit!==unit||group.code!==code)throw Error('品种或单位不一致 '+name)
  const m=group.markets[area]??={name:market,aggregate,rows:{}}
  const row=m.rows[year]??=[Number(year),null,null,null,null]
  for(const [field,value] of values){
    if(value===''||value==null)continue
    if(!Number.isFinite(+value)||row[field]!=null)throw Error('重复或无效数据 '+name+' '+area+' '+year)
    row[field]=+value
  }
}
function agriculture(bytes,items){
  const lines=unpackPSD(bytes).match(/^.*?,20(?:1[6-9]|[2-9]\d),\d+,\d+,\d+,"(?:Production|Domestic Consumption|Domestic Use|Imports|Exports|Fresh Dom\. Consumption|Total Disappearance)",.*$/gm)
  if(!lines)throw Error('PSD 列变化')
  for(const [code,desc,market,region,y,,,,field,,unit,value] of parse(lines.join('\n'))){
    const special=['Fresh Dom. Consumption','Total Disappearance'].includes(field)
    if(special&&!['0572220','0575100','0572120','0571120','0571220','0612000'].includes(code))continue
    const column=field==='Domestic Use'||special?2:fields.indexOf(field)+1
    const aggregate=/European Union|Belgium-Luxembourg|^Other$/.test(region)
    add(items,cropNames[code]||desc,desc,code,unit,market,aliases[region]||region,y,[[column,value]],aggregate)
    if(special)items[cropNames[code]].use=field==='Total Disappearance'?'总消耗量':'鲜食消费量'
  }
}
function energy(bytes,items){
  for(const r of parse(bytes,{columns:true})){
    if(+r.year<fromYear)continue
    const iso=r.iso_code
    const market=aliases[iso]||aliases[r.country]||r.country
    for(const [name,[p,d]] of Object.entries(electricity)){
      if(!r[p]&&(!d||!r[d]))continue
      add(items,name,p+(d?' / '+d:''),p,'TWh',r.country,market,r.year,[[1,r[p]],[2,d?r[d]:null]],!/^[A-Z]{3}$/.test(iso)&&r.country!=='Kosovo')
    }
  }
}
export function parseWorld(id,bytes,hash){
  const items={}
  if(id==='energy')energy(bytes,items)
  else if(id==='usda')agriculture(bytes,items)
  else throw Error('未知数据集')
  let count=0
  for(const item of Object.values(items)){
    for(const market of Object.values(item.markets)){
      market.rows=Object.values(market.rows).sort((a,b)=>a[0]-b[0])
      count+=market.rows.length
    }
  }
  if(count<(id==='energy'?5000:15000)||Object.keys(items).length<(id==='energy'?10:55))throw Error('全球数据记录异常减少')
  return {items,hash,count,url:id==='energy'?energyURL:usdaURL}
}
const target=id=>new URL('../data/world-'+id+'.json',import.meta.url)
export async function saveWorld(id,bytes,hash){
  const next=parseWorld(id,bytes,hash)
  const path=target(id)
  let prev
  try{prev=JSON.parse(await readFile(path))}catch(e){if(e.code!=='ENOENT')throw e}
  if(prev&&(next.count<prev.count*.95||Object.keys(prev.items).some(n=>!next.items[n])))throw Error('全球数据出现异常缺口')
  const tmp=new URL(path.href+'.'+process.pid+'.tmp')
  await writeFile(tmp,JSON.stringify(next))
  for(let i=0;;i++){
    try{await rename(tmp,path);return}
    catch(e){if(i>=5||!['EACCES','EPERM','EBUSY'].includes(e.code))throw e;await delay(100*2**i)}
  }
}

// Only replace matched country codes in the monthly refreshed OWID aggregate with paired
// values from the same Grapher edition. Retain historical values where a pair is missing.
export async function saveFossils({items,countries},hash){
  const data={}
  for(const [name,markets] of Object.entries(countries)){
    data[name]={url:items[name].url,demandUrl:items[name].demandUrl,markets:{}}
    for(const [country,years] of Object.entries(markets)){
      const rows=Object.values(years).filter(r=>r[1]!=null&&r[2]!=null)
      if(rows.length)data[name].markets[country]=rows
    }
    if(!data[name].markets.World||Object.keys(data[name].markets).length<35)throw Error('分国能源数据覆盖异常')
  }
  const tmp=new URL(target('fossils').href+'.'+process.pid+'.tmp')
  await writeFile(tmp,JSON.stringify({data,hash}))
  await rename(tmp,target('fossils'))
}
export function mergeFuels(energy,fossils){
  for(const [name,extra] of Object.entries(fossils.data)){
    const base=energy.items[name]
    if(!base||base.unit!=='TWh')throw Error('能源表单位不符')
    for(const [country,rows] of Object.entries(extra.markets)){
      const market=base.markets[country]
      if(!market)continue
      const years=new Map(market.rows.map(r=>[r[0],r]))
      const latestPair=market.rows.filter(r=>r[1]!=null&&r[2]!=null).at(-1)?.[0]||0
      if(rows.at(-1)[0]<latestPair)continue
      for(const r of rows){
        if(!years.has(r[0]))energy.count++
        years.set(r[0],r)
      }
      market.grapherYears=rows.map(r=>r[0])
      market.rows=[...years.values()].sort((a,b)=>a[0]-b[0])
    }
    base.productionURL=extra.url
    base.consumptionURL=extra.demandUrl
    base.fossilHash=fossils.hash
  }
  return energy
}
export async function worldEnergy(){
  const energy=JSON.parse(await readFile(target('energy')))
  let extra
  try{extra=JSON.parse(await readFile(target('fossils')))}catch(e){if(e.code!=='ENOENT')throw e}
  return extra?mergeFuels(energy,extra):energy
}
