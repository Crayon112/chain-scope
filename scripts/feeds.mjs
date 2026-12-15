import {convert} from '../public/units.js'
import { extractText } from 'unpdf'
import { parse } from 'csv-parse/sync'
import { unzipSync } from 'fflate'

export const usdaURL = 'https://apps.fas.usda.gov/psdonline/downloads/psd_alldata_csv.zip'
export const energyURL = 'https://raw.githubusercontent.com/owid/energy-data/master/owid-energy-data.csv'
export const eastURL = 'https://www.eafutures.com/dyyjy'
export const mineralURL = (id,year) => 'https://pubs.usgs.gov/periodicals/mcs'+year+'/mcs'+year+'-'+id+'.pdf'

// Each index is a column in the two-year World total row, never a reserve or capacity.
export const minerals = {
  lithium:[['锂矿',0,'锂含量，产量不含美国，消费为全球估计',1]],
  nickel:[['镍矿',0,'镍含量']], cobalt:[['钴矿',0,'钴含量']], graphite:[['天然石墨']],
  copper:[['铜矿',0,'铜含量'],['精炼铜',2,'精炼产量']], aluminum:[['原铝',0,'原铝冶炼量']],
  'bauxite-alumina':[['氧化铝'],['铝土矿',2,'干吨，不含美国',1]],
  'iron-ore':[['铁矿石',0,'可用矿石']], 'iron-steel':[['生铁'],['粗钢',2]],
  silicon:[['工业硅',2,'金属硅，按硅含量计，不含美国',1]], silver:[['银矿',0,'银含量']],gold:[['金矿',0,'金含量']],
  'rare-earths':[['稀土矿',0,'稀土氧化物当量']], phosphate:[['磷矿石']], potash:[['钾盐',0,'氧化钾当量']],
  nitrogen:[['合成氨',0,'按氮含量计']],sulfur:[['硫磺',0,'硫含量，含回收硫']],
  salt:[['原盐']], gypsum:[['石膏']], cement:[['水泥']], lime:[['石灰']],
  zinc:[['锌矿',0,'锌含量']], tin:[['锡矿',0,'锡含量']],lead:[['铅矿',0,'铅含量']],
  fluorspar:[['萤石']],manganese:[['锰矿',0,'锰含量']],tungsten:[['钨矿',0,'钨含量']],
}
const number = s=>Number(s.replaceAll(',',''))
const round = x=>Math.round(x*10000)/10000
export const series=(area,unit,note,rows,compare=true)=>({area,unit,note,rows,compare})
export async function pdfText(bytes) {
  const {text}=await extractText(bytes)
  return text.join('\n')
}
export function fromMineral(id,year,src) {
  const t=src.replace(/\s+/g,' ')
  const unit=t.match(/Data in (thousand |million )?metric (?:dry )?tons/i)
  const factor=unit?.[1]==='million '?100:unit?.[1]==='thousand '?.1:.0001
  const row=t.match(/World total \(rounded\) ([\d, >]+)/i)?.[1].trim().split(/ +/)
  if(!unit||!row||!t.includes('Mineral Commodity Summaries')||!t.includes(String(year-2)+' '+(year-1))) throw Error('年度或表头不匹配')
  const result={}
  for(const [name,col=0,desc='',footnote] of minerals[id]) {
    const rows=[0,1].map(i=>{
      let s=row[col+i]
      if(footnote){
        const n=t.match(/(\d+)Excludes U\.S\. production/i)?.[1]
        if(!n||!s?.startsWith(n))throw Error('未识别统计脚注')
        s=s.slice(n.length)
      }
      if(!s||!/^\d{1,3}(?:,\d{3})*$/.test(s))throw Error('产量字段异常')
      return [String(year-2+i),round(number(s)*factor),null]
    })
    if(id==='lithium'){
      const m=t.match(/Global consumption of lithium in (\d+) was estimated to be ([\d,]+) tons.{1,100}?from consumption of ([\d,]+) tons/i)
      if(!m||+m[1]!==year-1)throw Error('锂消费字段变化')
      rows[0][2]=round(number(m[3])*.0001)
      rows[1][2]=round(number(m[2])*.0001)
    }
    result[name]=series('全球','万吨',[desc,'矿产年报，末年为估计值'].filter(Boolean).join('。'),rows,false)
  }
  return result
}
export function fromEnergy(bytes) {
  const csv=new TextDecoder().decode(bytes).split(/\r?\n/)
  const world=parse([csv[0],...csv.filter(s=>s.startsWith('World,'))].join('\n'),{columns:true})
  const result={}
  for(const [name,key,consumption] of [['石油','oil_production','oil_consumption'],['天然气','gas_production','gas_consumption'],['煤炭','coal_production','coal_consumption'],['光伏电力','solar_electricity'],['风电','wind_electricity'],['水电','hydro_electricity'],['电力','electricity_generation','electricity_demand']]){
    const rows=world.filter(r=>r[key]&&(!consumption||r[consumption])).slice(-10).map(r=>[r.year,+r[key],consumption?+r[consumption]:null])
    if(rows.length<5)throw Error('能源数据字段变化')
    result[name]=series('全球','TWh',key.endsWith('_production')?'按能量折算的产量与消费量，统计范围可能不同。':'按发电量统计，电力需求按发电量及净进口计算。',rows,false)
  }
  return result
}
export function fromEast(text) {
  const t=text.replace(/[\s,，]/g,'')
  const m=t.match(/(20\d\d)年(\d+)月(\d+)日碳酸锂周报/)
  if(!m)throw Error('周报日期不明')
  const rows=[]
  for(const [,month,s,d,b] of t.matchAll(/(\d{1,2})月预估碳酸锂总供应(\d+)吨总需求(\d+)吨供需差为([-+]?\d+)吨/g)) {
    if(+month<1||+month>12||Math.abs(s-d-b)>1)throw Error('月度平衡校验失败')
    const year=+m[1]+(+month-(+m[2])>6?-1:+month-(+m[2])< -6?1:0)
    rows.push([year+'-'+month.padStart(2,'0'),+s,+d])
  }
  if(!rows.length)throw Error('本期未识别到供需量')
  return {碳酸锂:series('中国','吨','东亚期货 '+m[0]+'。供给含净进口，最新月为预估。',rows)}
}
export function eastLink(html) {
  const path=html.match(/href="(\/preview\?id=\d+&(?:amp;)?cid=\d+)"[^>]*>\s*<span>[^<]{0,12}碳酸锂周报/)?.[1]
  if(!path)throw Error('目录中暂无碳酸锂周报')
  return new URL(path.replace('&amp;','&'),eastURL).href
}


export const crops = {
  '0410000':'小麦','0440000':'玉米','0430000':'大麦','0422110':'大米','0452000':'燕麦',
  '2222000':'大豆','2226000':'油菜籽','2221000':'花生','2631000':'棉花',
  '0813100':'豆粕','0813600':'菜籽粕','4232000':'豆油','4239100':'菜籽油','4234000':'花生油',
  '0111000':'牛肉','0113000':'猪肉','0115000':'鸡肉','0223000':'原料奶','0224400':'全脂奶粉',
  '0230000':'黄油','0240000':'奶酪','0711100':'咖啡生豆','0574000':'苹果',
  '0224200':'脱脂奶粉','0814200':'鱼粉','4243000':'棕榈油','4244000':'棕榈仁油',
  '2224000':'葵花籽','4236000':'葵花籽油','0813500':'葵花籽粕','2223000':'棉籽','4233000':'棉籽油','0813300':'棉籽粕','0612000':'食糖',
}
export function unpackPSD(bytes) {
  const [data]=Object.values(unzipSync(bytes,{filter:f=>/psd_alldata\.csv$/i.test(f.name)&&f.originalSize<400e6}))
  if(!data)throw Error('PSD 文件格式不符')
  return new TextDecoder('latin1').decode(data)
}
export function fromUSDA(bytes) {
  // Select China's market years before parsing quoted commodity names. CH is the FAS country code.
  const selected=unpackPSD(bytes).match(/^.*?,CH,"China",20\d\d,.*?,"(?:Production|Domestic Consumption|Domestic Use|Total Disappearance)",.*$/gm)
  if(!selected)throw Error('PSD 中国数据缺失')
  const output={}
  for(const [code,,country,,year,,,,attr,,unit,val] of parse(selected.join('\n'))){
    const name=crops[code]
    if(!name||country!=='CH')continue
    if(attr==='Total Disappearance'&&name!=='食糖')continue
    const metric=convert(unit)
    if(!metric.unit.startsWith('万吨'))throw Error('未知单位 '+unit)
    const note='市场年度，按起始年标注，最近年度可能为预测。国内产量与国内消费量之差，未计入进出口和库存。'+(unit.includes('CWE')?'胴体重当量。':'')
    const item=output[name]??=series('中国','万吨',note+(name==='食糖'?'需求采用总消耗量，含非食用消耗。':''),[],name!=='食糖')
    let row=item.rows.find(v=>v[0]===year)
    if(!row)item.rows.push(row=[year,null,null])
    row[attr==='Production'?1:2]=metric.value(+val)
  }
  for(const [key,v] of Object.entries(output)) {
    v.rows=v.rows.filter(([,p,c])=>p!=null&&c!=null).sort((a,b)=>a[0]-b[0]).slice(-10)
    if(!v.rows.length)delete output[key]
  }
  if(Object.keys(output).length<19)throw Error('PSD 可用材料数异常')
  return output
}


export const nbsURL='https://www.stats.gov.cn/sj/zxfb/'
export function nbsLink(html){
  const path=html.match(/href=["'](\.\/\d{6}\/t\d{8}_\d+\.html)["'][^>]*title=["']20\d\d年(?:1[—–-])?(?:[3-9]|1[0-2])月份规模以上工业增加值/)?.[1]
  return path?new URL(path,nbsURL).href:null
}
const products={
  '水泥（万吨）':'水泥','生铁（万吨）':'生铁','粗钢（万吨）':'粗钢','其中：原铝（电解铝）（万吨）':'原铝',
  '原煤（万吨）':'煤炭','原油（万吨）':'石油','天然气（亿立方米）':'天然气',
  '规模以上工业发电量（亿千瓦时）':'电力','水力发电量（亿千瓦时）':'水电','风力发电量（亿千瓦时）':'风电',
  '硫酸（折100％）（万吨）':'硫酸','烧碱（折100％）（万吨）':'烧碱','乙烯（万吨）':'乙烯','钢材（万吨）':'钢材',
  '平板玻璃（万重量箱）':'平板玻璃','焦炭（万吨）':'焦炭','火力发电量（亿千瓦时）':'火电',
  '工业机器人（套）':'工业机器人','服务机器人（套）':'服务机器人','金属切削机床（万台）':'金属切削机床',
  '其中：新能源汽车（万辆）':'新能源汽车','化学纤维（万吨）':'化学纤维','布（亿米）':'布匹',
  '其中：智能手机（万台）':'智能手机','集成电路（亿块）':'集成电路','太阳能电池（光伏电池）（万千瓦）':'光伏电池片'
}
export function fromNBS(bytes,combined=false){
  const doc=new TextDecoder().decode(bytes)
  const match=doc.match(/<title>\s*(20\d\d)年(?:1[—–-])?(\d{1,2})月份规模以上工业增加值/)
  if(!match||(combined?!/年1[—–-]2月份/.test(match[0]):+match[2]<3)||+match[2]>12||!doc.includes('国家统计局'))throw Error('统计局报表周期不明')
  const period=match[1]+'-'+match[2].padStart(2,'0')
  const out={}
  for(const tr of doc.match(/<tr\b[\s\S]+?<\/tr>/gi)||[]){
    const cells=(tr.match(/<td\b[\s\S]+?<\/td>/gi)||[]).map(s=>s.replace(/<[^>]+>|\s|&[^;]+;/g,'').replaceAll('%','％'))
    const [label,s]=cells
    if(!Object.hasOwn(products,label)||cells.length!==(combined?3:5)||!/^\d+(?:\.\d+)?$/.test(s))continue
    const unit=label.match(/（([^（）]+)）$/)[1]
    const item=series('中国',unit,'国家统计局规模以上工业企业当月产量。'+(label.includes('100')?'折 100% 计。':'')+'原表项目为'+label+'。',[[period,+s,null]],false)
    if(combined){
      item.kind='ytd'
      item.note=item.note.replace('当月','1—2 月累计')
    }else if(/^\d+(\.\d+)?$/.test(cells[3])){
      item.additional=[{...item,kind:'ytd',note:'规模以上工业企业年初至当月累计产量。原表项目为'+label+'。',rows:[[period,+cells[3],null]]}]
    }
    out[products[label]]=item
  }
  if(Object.keys(out).length!==Object.keys(products).length)throw Error('统计局产品或计量单位变化，需复核')
  return out
}

