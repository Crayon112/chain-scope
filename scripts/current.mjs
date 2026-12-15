// Parsers for additional official publications. Keep scopes separate even if the material name is shared.
import {series,pdfText,nbsURL,fromNBS} from './feeds.mjs'
import {parse} from 'csv-parse/sync'
const html=b=>new TextDecoder().decode(b)
const plain=s=>s.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi,'').replace(/<[^>]*>|&[a-z]+;/gi,' ').replace(/\s+/g,' ').trim()
const compact=s=>plain(s).replace(/\s/g,'').replaceAll('％','%')
const month=n=>String(n).padStart(2,'0')
const cn=(unit,note,rows,extra={})=>({...series('中国',unit,note,rows,false),...extra})
const requireMatch=(value,msg)=>{if(!value)throw Error(msg);return value}
export const releaseDate=url=>{
  const date=url.match(/\/t(20\d{2})(\d{2})(\d{2})_/)
  return date?date.slice(1,4).join('-'):undefined
}
export function nbsFind(text,pattern){
  const rows=[...text.matchAll(/<a\b[^>]*?href=["'](\.\/\d{6}\/t\d{8}_\d+\.html)["'][^>]*?title=["']([^"']+)["']/gi)]
  return rows.filter(m=>pattern.test(m[2])).map(m=>new URL(m[1],nbsURL).href).sort().at(-1)
}
export function fromGrain(bytes){
  const t=compact(html(bytes))
  const y=requireMatch(t.match(/国家统计局关于(20\d\d)年粮食产量数据的公告/),'粮食公告标题变化')[1]
  requireMatch(t.includes('播种面积（千公顷）总产量（万吨）单位面积产量'),'粮食统计表头变化')
  const items={}
  for(const tr of html(bytes).match(/<tr\b[\s\S]*?<\/tr>/gi)||[]){
    const [name,area,total,yieldKg]=(tr.match(/<td\b[\s\S]*?<\/td>/gi)||[]).map(compact)
    if(!['小麦','玉米'].includes(name))continue
    requireMatch(+total>0&&Math.abs(area*yieldKg/10000-total)<3,'播种面积与产量字段不符')
    items[name]=cn('万吨','全国粮食调查，按自然年收获量统计。表 1 总产量，不含进口及库存。',[[y,+total,null]])
  }
  requireMatch(items.玉米&&items.小麦,'粮食产量缺失')
  return items
}
export function fromCotton(bytes){
  const t=compact(html(bytes))
  const y=requireMatch(t.match(/国家统计局关于(20\d\d)年棉花产量的公告/),'棉花公告标题变化')[1]
  const v=requireMatch(t.match(/全国棉花总产量([\d.]+)万吨/),'棉花产量缺失')
  return {棉花:cn('万吨','全国棉花调查，按自然年收获量统计。',[[y,+v[1],null]])}
}
const priceNames={
 螺纹钢:'螺纹钢',电解铜:'精炼铜',铝锭:'原铝',铅锭:'精炼铅',锌锭:'精炼锌',硫酸:'硫酸',烧碱:'烧碱',
 乙醇:'乙醇',聚乙烯:'聚乙烯',聚丙烯:'聚丙烯',顺丁胶:'合成橡胶',涤纶长丝:'聚酯纤维',磷酸铁锂:'磷酸铁锂',
 液化天然气:'液化天然气',汽油:'汽油',柴油:'柴油',山西优混:'煤炭',焦炭:'焦炭',普通硅酸盐水泥:'水泥',
 浮法平板玻璃:'平板玻璃',多晶硅:'多晶硅',稻米:'大米',小麦:'小麦',玉米:'玉米',棉花:'棉花',大豆:'大豆',豆粕:'豆粕',
 花生:'花生',白糖:'食糖',尿素:'尿素',磷肥:'磷铵',钾肥:'氯化钾',复合肥:'复合肥',纸浆:'木浆'
}
export function fromPrices(bytes){
  const doc=html(bytes)
  const m=requireMatch(compact(doc).match(/(20\d\d)年(\d{1,2})月(上|中|下)旬流通领域重要生产资料市场价格变动情况/),'价格旬报日期变化')
  const period=m[1]+'-'+month(m[2])+'-'+({上:'01',中:'11',下:'21'})[m[3]]
  const items={}
  requireMatch(compact(doc).includes('本期价格（元）比上期价格涨跌（元）涨跌幅（%）'),'价格表头不符')
  for(const tr of doc.match(/<tr\b[\s\S]*?<\/tr>/gi)||[]){
    const cells=(tr.match(/<td\b[\s\S]*?<\/td>/gi)||[]).map(compact)
    const [spec,unit,p,change,percent]=cells
    const name=priceNames[spec?.split('（')[0]]
    if(!name||cells.length!==5)continue
    const factor=unit==='千克'?1000:unit==='吨'?1:null
    requireMatch(factor&&+p>0&&[p,change,percent].every(v=>/^[+-]?\d+(\.\d+)?$/.test(v)),'价格单位或数值变化 '+spec)
    const value=+(p*factor).toFixed(3)
    if(items[name]&&items[name].rows[0][1]!==value)throw Error('同品种多个规格 '+name)
    items[name]=cn('元/吨',spec+' · 流通领域市场价格，较上旬比较。',[[period,value,null,null,+percent,+(change*factor).toFixed(3)]],
      {kind:'price',spec,originalUnit:'元/'+unit,scale:factor})
  }
  requireMatch(Object.keys(items).length>=28,'旬报品种缺失')
  return items
}
export const casdeList='https://scs.moa.gov.cn/jcyj/'
export function casdePage(doc){
  const picks=[...doc.matchAll(/href=["'](\.\/\d{6}\/t\d{8}_\d+\.htm)["'][^>]*title=["']20\d\d年\d{1,2}月中国农产品供需形势分析/g)]
  return new URL(requireMatch(picks[0],'CASDE 目录无报告')[1],casdeList).href
}
export function casdeFile(doc){
  return requireMatch(doc.match(/https:\/\/scs\.moa\.gov\.cn\/jcyj\/\d{6}\/P\d+\.pdf/),'CASDE 附件未找到')[0]
}
export function fromCasde(text){
  const items={}
  const sections=text.replace(/\r/g,'').split(/中国(玉米|大豆|棉花|食糖|食用植物油)供需平衡表/)
  for(let i=1;i<sections.length;i+=2){
    const name=sections[i],chunk=sections[i+1]
    const headers=[...chunk.matchAll(/(20\d\d)\/(\d\d)(?:\s*（\d+\s*月(估计|预测)）)?/g)]
    requireMatch(headers.every(h=>(+h[1]+1)%100===+h[2])&&headers.at(-1)?.[3]==='预测','CASDE 预测期不明确')
    const years=headers.map(h=>h[1])
    const unique=Array.from(new Set(years))
    const start=+requireMatch(chunk.match(/市场年度为当年\s*(\d+)\s*月至下年/),'市场年度不明 '+name)[1]
    requireMatch(years.length>=3&&unique.length>=2&&/万吨（10000 tons/.test(chunk)&&[9,10].includes(start),'CASDE 表头或单位变化')
    const col=(field,table=chunk)=>{
      const row=table.match(new RegExp('(?:^|\\n)'+field+'[ \\t]+([0-9. \\t]+)(?=\\n|$)'))
      const values=row?.[1].trim().split(/\s+/).map(Number)
      requireMatch(values?.length===years.length&&values.every(x=>x>=0),name+field+' 列错位')
      // Two adjacent columns often describe the same target year. Keep the most recent vintage.
      return unique.map(y=>values[years.lastIndexOf(y)])
    }
    const put=(key,p,d)=>{
      const rows=unique.map((y,j)=>[y,p[j],d?d[j]:null])
      const phases=Object.fromEntries(headers.map(h=>[h[1],h[3]||'历史']))
      const note='市场年度从 '+start+' 月至次年 '+(start-1)+' 月。'+(d?'产消差未计进出口及库存变化。':'食用植物油表分项，仅列产量。')
      items[key]=cn('万吨',note,rows,{kind:'market',start,phases,compare:!!d})
    }
    if(name==='食用植物油'){
      const block=chunk.split(/\n进口\s/)[0]
      requireMatch(block.includes('生产 ')&&block.includes('豆油'),'植物油生产段不符')
      for(const oil of ['豆油','菜籽油','花生油'])put(oil,col('(?:其中：)?'+oil,block))
    }else put(name,col(name==='食糖'?'食糖产量':'产量'),col('消费'))
  }
  requireMatch(Object.keys(items).length===7,'CASDE 品种覆盖异常')
  return items
}
const months='January February March April May June July August September October November December'.split(' ')
export const steelIndex='https://worldsteel.org/media/press-releases/'
export function steelPage(doc){
  const paths=doc.match(/https:\/\/worldsteel\.org\/media\/press-releases\/20\d{2}\/[a-z]+-20\d{2}-crude-steel-production\//ig)
  return requireMatch(paths?.[0],'暂无月度粗钢新闻稿')
}
export function fromSteel(bytes){
  const t=plain(html(bytes))
  const m=requireMatch(t.match(/World crude steel production for the (\d+) countries reporting to the World Steel Association \(worldsteel\) was ([\d.]+) million tonnes \(Mt\) in (\w+) (20\d\d)/i),'世界钢协表头变化')
  const china=t.match(/China produced ([\d.]+) Mt in (\w+) (20\d\d)/)
  const mm=months.indexOf(m[3])+1
  requireMatch(mm&&china&&china[2]===m[3]&&china[3]===m[4]&&+m[2]>+china[1],'世界钢协月份不一致')
  const period=m[4]+'-'+month(mm)
  const total=series('报告国合计','百万吨','世界钢协当月 '+m[1]+' 个报告国合计，范围随月份变化。',[[period,+m[2],null]],false)
  const date=t.match(/(\d{1,2}) (\w+) (20\d\d) Brussels/)
  const published=date&&months.includes(date[2])?date[3]+'-'+month(months.indexOf(date[2])+1)+'-'+month(date[1]):undefined
  const item=cn('百万吨','世界钢铁协会月报，中国粗钢产量，原表单位 Mt。',[[period,+china[1],null]],{additional:[total],published})
  return {粗钢:item}
}

const fuels={oil:'石油',gas:'天然气',coal:'煤炭'}
export const fuelURL=(fuel,metric,ext='csv')=>'https://ourworldindata.org/grapher/fossil-fuels.'+ext+'?fuel='+fuel+'&metric='+metric+'&per_capita=total'
export const fuelFiles=Object.keys(fuels).flatMap(f=>['production','consumption'].map(metric=>({fuel:f,metric,url:fuelURL(f,metric)})))
export function fromFuels(csv){
  const items={},countries={}
  for(const [index,{fuel,metric}] of fuelFiles.entries()){
    const name=fuels[fuel],key=fuel[0].toUpperCase()+fuel.slice(1)
    const table=csv[index]
    requireMatch(table.startsWith('Entity,Code,Year,'+key)&&table.split(/\r?\n/)[0]==='Entity,Code,Year,'+key,'能源表结构或单位变化')
    const markets=countries[name]??={}
    for(const [area,iso,year,text] of parse(table,{from_line:2,skip_empty_lines:true})){
      if(!/^\d{4}$/.test(year)||+year<2016||!iso||!text||!Number.isFinite(+text)||+text<0)continue
      if(!/^[A-Z]{3}$/.test(iso)&&iso!=='OWID_WRL')continue
      const rows=markets[area]??={}
      const row=rows[year]??=[+year,null,null,null,null]
      const col=metric==='production'?1:2
      requireMatch(row[col]===null,'能源地区记录重复')
      row[col]=+text
    }
    if(metric==='consumption'){
      const rows=Object.values(markets.World||{}).filter(r=>r[1]>0&&r[2]>0).map(r=>[String(r[0]),r[1],r[2]])
      requireMatch(rows.length>=9&&Object.keys(markets).length>50,'能源序列不完整')
      items[name]={...series('全球','TWh','按能源含量折算，产量和消费量统计范围可能不同，不计算缺口。',rows,false),
        url:fuelURL(fuel,'production'),demandUrl:fuelURL(fuel,'consumption')}
    }
  }
  return {items,countries}
}
export function fromAnnual(bytes){
  const t=compact(html(bytes)).replace(/\[\d+\]/g,'')
  const y=requireMatch(t.match(/中华人民共和国(20\d\d)年国民经济和社会发展统计公报/),'年度公报年份变化')[1]
  const output={}
  const table={
    '布':'亿米','化学纤维':'万吨','成品糖':'万吨','卷烟':'亿支','家用电冰箱':'万台','房间空气调节器':'万台',
    '粗钢':'万吨','钢材':'万吨','精炼铜（电解铜）':'万吨','原铝（电解铝）':'万吨','水泥':'亿吨',
    '硫酸（折100%）':'万吨','烧碱（折100%）':'万吨','乙烯':'万吨','新能源汽车':'万辆','集成电路':'亿块',
    '工业机器人':'万套','太阳能电池（光伏电池）':'万千瓦','原煤':'亿吨','原油':'万吨','天然气':'亿立方米',
    '发电量':'亿千瓦时','火电':'亿千瓦时','水电':'亿千瓦时','风电':'亿千瓦时'
  }
  const synonyms={'布':'布匹','成品糖':'食糖','家用电冰箱':'冰箱','房间空气调节器':'空调','原油':'石油','原煤':'煤炭','发电量':'电力','太阳能电池（光伏电池）':'光伏电池片'}
  const annualRows=(html(bytes).match(/<tr\b[\s\S]*?<\/tr>/gi)||[]).map(tr=>(tr.match(/<td\b[\s\S]*?<\/td>/gi)||[]).map(c=>compact(c).replace(/\[\d+\]/g,'').replace(/^其中：/,'')))
  for(const [label,unit] of Object.entries(table)){
    const name=synonyms[label]||label.split('（')[0]
    const r=annualRows.find(r=>r[0]===label&&r[1]===unit&&r.length===4)
    if(r&&/^[\d.]+$/.test(r[2]))output[name]=cn(unit,'全国年度统计公报，原表项目为'+label+'。'+(['发电量','火电','水电','风电'].includes(label)?'能源统计范围可能与规上工业月报不同。':'规模以上工业企业全年产量。'),[[y,+r[2],null]])
  }
  for(const [key,name] of [['猪肉','猪肉'],['牛肉','牛肉'],['牛奶','原料奶']]){
    const value=t.match(new RegExp(key+'产量([\\d.]+)万吨'))
    if(value)output[name]=cn('万吨','全国年度统计公报，按自然年统计的'+key+'产量。',[[y,+value[1],null]])
  }
  requireMatch(Object.keys(output).length>=18&&output.精炼铜&&output.粗钢,'年度公报表格不全')
  return output
}
export function fromEnergyBulletin(bytes){
  const doc=compact(html(bytes))
  const date=requireMatch(doc.match(/(20\d\d)年([3-9]|1[012])月份能源生产情况/),'能源月报统计期不明')
  const result={}
  for(const [name,key,unit] of [['煤炭','原煤产量','亿吨'],['石油','原油产量','万吨'],['天然气','天然气产量','亿立方米'],['电力','发电量','亿千瓦时']]){
    const values=[...doc.matchAll(new RegExp('规上工业'+key+'([\\d.]+)'+unit,'g'))]
    requireMatch(values.length>=2&&+values[0][1]>0&&+values[1][1]>+values[0][1],'能源月报数据缺失 '+name)
    const period=date[1]+'-'+month(date[2])
    const note='规上工业'+key+'，与统计局工业月报可能同源。'+(unit==='亿吨'?'此表保留到 0.1 亿吨，精度低于工业月报。':'')
    const current=cn(unit,note,[[period,+values[0][1],null]])
    current.additional=[cn(unit,note,[[period,+values[1][1],null]],{kind:'ytd'})]
    result[name]=current
  }
  return result
}

export function currentJobs(download){
  function bulletin(id,title,pattern,parse,url){
    return {id,title,url,parse,async load(old){
      const doc=html((await download(nbsURL)).bytes)
      const recent=nbsFind(doc,pattern)
      const target=recent&&recent>(old.url||'')?recent:old.url||url
      return download(target,target===old.url?old:{})
    }}
  }
  return [
    bulletin('nbsPair','国家统计局 · 1—2 月工业合并期',/20\d\d年1[—–-]2月份规模以上工业增加值/,bytes=>fromNBS(bytes,true),nbsURL+'202603/t20260316_1962782.html'),
    bulletin('nbsEnergy','国家统计局 · 能源生产月报',/20\d\d年([3-9]|1[012])月份能源生产情况/,fromEnergyBulletin,nbsURL+'202612/t20261215_1966079.html'),
    bulletin('prices','国家统计局 · 生产资料旬价',/流通领域重要生产资料市场价格变动情况/,fromPrices,nbsURL+'202612/t20261214_1966062.html'),
    bulletin('grain','国家统计局 · 全国粮食调查',/关于20\d\d年粮食产量数据的公告/,fromGrain,nbsURL+'202612/t20261211_1966059.html'),
    bulletin('cotton','国家统计局 · 棉花产量',/关于20\d\d年棉花产量的公告/,fromCotton,nbsURL+'202512/t20251226_1962156.html'),
    bulletin('annual','国家统计局 · 年度统计公报',/中华人民共和国20\d\d年国民经济和社会发展统计公报/,fromAnnual,nbsURL+'202602/t20260228_1962662.html'),
    {id:'casde',title:'农业农村部 · CASDE 月报',url:casdeList,async load(old){
      const origin=casdePage(html((await download(casdeList)).bytes))
      const pdf=casdeFile(html((await download(origin)).bytes))
      const result=await download(pdf,old.url===pdf?old:{})
      if(result)Object.assign(result,{origin,published:releaseDate(origin)})
      return result
    },parse:async bytes=>fromCasde(await pdfText(bytes))},
    {id:'worldsteel',title:'世界钢铁协会 · 粗钢月报',url:steelIndex,async load(old){
      const url=steelPage(html((await download(steelIndex)).bytes))
      return download(url,url===old.url?old:{})
    },parse:fromSteel},
    {id:'fossils',title:'OWID · 能源研究所分品种表',url:'https://ourworldindata.org/grapher/fossil-fuels',async load(old){
      const texts=[],hashes=[]
      for(const {url} of fuelFiles){
        const source=await download(url,{},90000)
        texts.push(html(source.bytes))
        hashes.push(source.hash)
      }
      const hash=hashes.join('-')
      if(hash===old.hash&&old.items)return null
      return {hash,bytes:texts}
    },parse:fromFuels}
  ]
}
