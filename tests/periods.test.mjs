import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {readSnapshot,validate,retainHistory} from '../scripts/refresh.mjs'
import {fromCasde,fromPrices,fromSteel} from '../scripts/current.mjs'
import {fromNBS} from '../scripts/feeds.mjs'
import {worldEnergy} from '../scripts/world.mjs'
import {prefer} from '../scripts/cache.mjs'
import {seriesByName,selectSeries,status} from '../public/sources.js'
import {convert,isEstimate,timeLabel,worldUnits,labels} from '../public/units.js'
const {feeds}=await readSnapshot()
const groups=seriesByName(feeds)
const pick=options=>selectSeries(groups,options)

test('Canonical units preserve distinct metal, carcass, energy and power bases',()=>{
  for(const [source,n,target,expected] of [
    ['万吨',0,'万吨',0],['万吨',null,'万吨',null],['金属吨',5271,'万吨钴',.5271],
    ['万千瓦',8200,'GW',82],['亿千瓦时',100,'TWh',10],['百万吨',70.8,'万吨',7080],
    ['(1000 MT CWE)',41,'万吨胴体重当量',4.1],['1000 480 lb. Bales',1,'万吨',.0218],
    ['(1000 60 KG BAGS)',90,'万吨',.54],['(1000 HEAD)',55,'千头',55]
  ]){
    const c=convert(source)
    assert.equal(c.unit,target)
    assert.equal(c.value(n),expected)
  }
})
test('Prices never enter the quantity selector, including materials without a production figure',()=>{
  const price=pick({price:true}),stats=pick()
  assert.ok(Object.keys(price).length>=28)
  for(const [name,v] of Object.entries(price)){
    assert.equal(v.unit,'元/吨')
    assert.match(timeLabel(v),/旬/)
    assert.equal(v.rows.at(-1)[2],null)
    assert.notEqual(stats[name]?.kind,'price')
  }
  const synthetic=Object.keys(feeds.prices.items).map((n,i)=>'<tr><td>'+feeds.prices.items[n].spec+'</td><td>千克</td><td>41</td><td>-0.1</td><td>-0.2</td></tr>').join('')
  const html='2026年12月上旬流通领域重要生产资料市场价格变动情况 本期价格（元）比上期价格涨跌（元）涨跌幅（%）'+synthetic
  assert.deepEqual(fromPrices(Buffer.from(html)).多晶硅.rows[0],['2026-12-01',41000,null,null,-.2,-100])
  assert.throws(()=>fromPrices(Buffer.from(html.replace('千克','升'))))
})
test('NBS combined January–February is cumulative only, period filters preserve report links',()=>{
  const rows=Object.values(feeds.nbs.items).map(v=>'<tr><td>'+v.note.split('原表项目为')[1].slice(0,-1)+'</td><td>21</td><td>0.3</td></tr>').join('')
  const bytes=Buffer.from('<title>2026年1—2月份规模以上工业增加值 - 国家统计局</title>'+rows)
  assert.throws(()=>fromNBS(bytes))
  const pair=fromNBS(bytes,true)
  assert.equal(pair.粗钢.kind,'ytd')
  assert.equal(pair.粗钢.rows[0][0],'2026-02')
  const period=feeds.nbsPair.items.粗钢.rows.at(-1)[0]
  assert.equal(pick({period,kind:'ytd'}).粗钢.url,feeds.nbsPair.url)
  assert.equal(pick({period,kind:'month'}).粗钢,undefined)
  const nbs=feeds.nbs.items.集成电路
  const t=nbs.rows.at(-1)[0]
  assert.equal(pick({period:t,kind:'month'}).集成电路.rows.at(-1)[1],nbs.rows.at(-1)[1])
  assert.equal(pick({period:t,kind:'ytd'}).集成电路.rows.at(-1)[1],nbs.additional[0].rows.at(-1)[1])
})
test('Alternative surveys, geography and crop calendars are not averaged or mixed',()=>{
  const steel=pick({area:'报告国合计'}).粗钢
  assert.equal(steel.title,feeds.worldsteel.title)
  assert.equal(steel.unit,'万吨')
  const corn=pick({kind:'market'}).玉米
  assert.equal(labels(corn)[2],'产消差')
  assert.equal(labels(pick().木浆)[1],'国内消费量')
  assert.ok(groups.玉米.some(v=>v.id==='grain'&&v.kind==='year'))
  assert.equal(status(groups.食糖.find(v=>v.id==='usda')),'口径不同')
  assert.ok(groups.新能源汽车.filter(v=>v.kind==='month').length>=2)
  for(const v of Object.values(pick({exclude:true})))assert.ok(!isEstimate(v))
  for(const v of Object.values(pick()))assert.equal(v.title,selectSeries({x:groups[v.name].slice().reverse()}).x.title)
})
test('CASDE selects the last revision for each market year and checks table layout',()=>{
  const periods='2024/25 2025/26 （12 月估计） 2026/27 （11 月预测） 2026/27 （12 月预测）'
  const text=['玉米','大豆','棉花','食糖','食用植物油'].map(name=>
    '中国'+name+'供需平衡表\n'+periods+'\n万吨（10000 tons）\n'+
    (name==='食用植物油'?'生产 9 9 9 9\n豆油 1 2 3 4\n菜籽油 1 2 3 4\n花生油 1 2 3 4\n进口 5 6 7 8':
    (name==='食糖'?'食糖':'')+'产量 101 102 103 104\n消费 201 202 203 204')+'\n市场年度为当年 10 月至下年 9 月\n').join('')
  const items=fromCasde(text)
  assert.deepEqual(items.玉米.rows.at(-1),['2026',104,204])
  assert.equal(items.豆油.rows.at(-1)[2],null)
  assert.equal(items.玉米.phases['2025'],'估计')
  assert.throws(()=>fromCasde(text.replace('103 104','104')))
  assert.throws(()=>fromSteel(Buffer.from('not a bulletin')))
})
test('Every overlapping USDA China period reconciles to the global view after conversion',async()=>{
  const world=JSON.parse(await readFile('data/world-usda.json'))
  assert.equal(world.hash,feeds.usda.hash)
  for(const [name,item] of Object.entries(feeds.usda.items)){
    const m=worldUnits(world.items[name]).markets.CH
    for(const [y,p,c] of item.rows){
      if(+y<2016)continue
      assert.deepEqual(m.rows.find(row=>row[0]===+y)?.slice(1,3),[p,c],name+' '+y)
    }
  }
})
test('OWID country files and world totals retain matching production and consumption sources',async()=>{
  const e=await worldEnergy()
  for(const [name,item] of Object.entries(feeds.fossils.items)){
    const v=e.items[name]
    assert.equal(v.fossilHash,feeds.fossils.hash)
    const market=v.markets.World
    if(market.grapherYears)for(const [y,p,c] of item.rows){
      assert.deepEqual(market.rows.find(r=>r[0]===+y)?.slice(1,3),[p,c])
    }
    assert.equal(v.consumptionURL,item.demandUrl)
  }
})
test('Hourly cache cannot regress periods or discard series on a push',()=>{
  const f=feeds.nbs
  assert.equal(prefer(f,f),false)
  const next=structuredClone(f)
  next.checked=new Date(Date.parse(f.checked)+5000).toISOString()
  assert.equal(prefer(f,next),true)
  delete next.items.粗钢.additional
  assert.throws(()=>prefer(f,next))
  const v=structuredClone(feeds.prices.items)
  v.多晶硅.spec='other'
  assert.throws(()=>retainHistory(v,feeds.prices))
  assert.throws(()=>validate(v,feeds.prices.items))
})
