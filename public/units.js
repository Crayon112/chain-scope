// Convert only within a physical dimension and preserve the basis of the measurement.
const conversions={
  吨:['万吨',.0001],百万吨:['万吨',100],亿吨:['万吨',10000],
  金属吨:['万吨钴',.0001],万镍吨:['万吨镍',1],
  亿千瓦时:['TWh',.1],万千瓦:['GW',.01],亿台:['万台',10000],万套:['套',10000],
  '(MT)':['万吨',.0001],'(1000 MT)':['万吨',.1],'(1000 MT CWE)':['万吨胴体重当量',.1],
  '1000 480 lb. Bales':['万吨',.02177243376],'(1000 60 KG BAGS)':['万吨',.006],'(1000 HEAD)':['千头',1]
}
export function convert(unit){
  const [label,factor]=conversions[unit]||[unit,1]
  return {unit:label,factor,value:n=>n==null?null:factor===1?n:Math.round(n*factor*1e4)/1e4}
}
export function worldUnits(group){
  const {unit,value}=convert(group.unit)
  if(group.unit===unit)return group
  const markets={}
  for(const [key,m] of Object.entries(group.markets)){
    markets[key]={...m,rows:m.rows.map(([year,...data])=>[year,...data.map(value)])}
  }
  return {...group,unit,markets,originalUnit:group.unit}
}
export const kinds={month:'单月',ytd:'年内累计',year:'自然年',market:'市场年度',price:'旬价'}
export const chinaYear=()=>new Date(Date.now()+8*36e5).getUTCFullYear()
export function normalize(item){
  const {unit,value,factor}=convert(item.unit)
  const kind=item.kind||(item.id==='usda'?'market':item.rows[0][0].length===4?'year':'month')
  const rawRows=item.rows,rows=rawRows.map(([period,p,d,...rest])=>[period,value(p),value(d),...rest])
  const basis=item.id==='usda'&&item.note.includes('胴体重当量')?'胴体重当量':''
  const compare=item.compare&&!(item.id==='usda'&&item.name==='食糖')
  return {...item,kind,compare,unit:unit+basis,rows,rawRows,originalUnit:item.originalUnit||item.unit,scale:item.scale||factor,
    last:rows.at(-1)[0]}
}
export function phase(v,period=v.rows.at(-1)[0]){
  if(v.phases?.[period])return v.phases[period]
  if(v.phase)return v.phase
  if(v.id==='usda')return +period>=chinaYear()?'可能为预测':''
  if(v.title?.startsWith('USGS'))return period===v.last?'估计':''
  if(v.name==='硫酸镍'&&+period>=2025)return '预测'
  if(['碳酸锂','三元材料','磷酸铁锂'].includes(v.name)&&v.kind==='month'&&
    (['2026-11','2026-12'].includes(period)||period===v.last))return '预估'
  if(v.name==='聚酯纤维'&&v.kind==='year')return '估计'
  return ''
}
export const isEstimate=(v,period)=>/估|预测|测算/.test(phase(v,period))
export function isOld(v,now=new Date()){
  const d=new Date(+now+8*36e5),[y,m]=v.rows.at(-1)[0].split('-').map(Number)
  const gap=d.getUTCFullYear()-y
  return m?gap*12+d.getUTCMonth()+1-m>(v.kind==='month'?2:v.kind==='price'?1:6):gap>=2
}
export function timeLabel(v,period=v?.rows.at(-1)[0]){
  if(!v)return ''
  const [y,m,d]=String(period).split('-').map(Number)
  const range=v.kind==='market'?y+' 市场年度':y+' 年'+(m?' '+(v.kind==='ytd'?'1–':'')+m+' 月':'')+(d?({1:'上旬',11:'中旬',21:'下旬'})[d]:'')
  const mark=phase(v,period)
  return range+(mark?'（'+mark+'）':'')
}
export function labels(v){
  if(v.kind==='price')return ['市场价格','较上旬','涨跌幅']
  if(v.kind==='market'||v.basis==='production')return ['产量',v.id==='usda'&&v.name==='食糖'?'总消耗量':'国内消费量','产消差']
  if(['energy','fossils'].includes(v.id))return ['产量',v.name==='电力'?'电力需求':'消费量','产消差']
  if(v.rows.at(-1)[2]==null)return ['产量','需求量','供需差']
  return ['供应量',v.name==='硫酸钴'?'消费量':'需求量','供需差']
}
export function status(v){
  if(!v)return '仅关系'
  if(v.kind==='price')return '市场价格'
  const [,p,d]=v.rows.at(-1)
  if(d==null)return '仅产量'
  if(!v.compare)return '口径不同'
  if(v.kind==='market'||v.id==='usda'||v.basis==='production')return p===d?'产消相等':p>d?'产量高于消费':'产量低于消费'
  return p===d?'供需平衡':p>d?'供大于需':'供小于需'
}
