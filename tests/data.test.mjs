import test from 'node:test'
import assert from 'node:assert/strict'
import {chains,materials} from '../public/catalog.js'
import {refs,status,observations,firmRefs} from '../public/sources.js'
import {readSnapshot,jobs,validate,updateFeed} from '../scripts/refresh.mjs'
import {eastLink,fromEast,fromMineral,nbsLink,fromNBS} from '../scripts/feeds.mjs'
const snapshot=await readSnapshot()
const names=new Set(chains.flatMap(c=>c.nodes))
const stats=observations(snapshot.feeds)

test('Every path references a real material, supplier and linked source',()=>{
  for(const chain of chains){
    assert.equal(chain.groups.length,4)
    assert.equal(chain.nodes.length,new Set(chain.nodes).size)
    assert.ok(chain.nodes.includes(chain.focus))
    for(const key of chain.sources)assert.ok(refs[key],key)
    for(const [i,group] of chain.groups.entries())for(const name of group){
      assert.ok(materials[name]?.companies.length,name)
      if(i===0)assert.equal(new URL(firmRefs[name]).protocol,'https:',name)
      if(i>0)assert.ok(chain.links.some(e=>e.to===name),name+' upstream')
      if(i<3)assert.ok(chain.links.some(e=>e.from===name),name+' downstream')
    }
    for(const edge of chain.links){
      assert.ok(refs[edge.ref],edge.ref)
      const stage=chain.groups.findIndex(g=>g.includes(edge.from))
      assert.ok(stage>=0&&chain.groups[stage+1].includes(edge.to),edge.from)
      assert.ok(edge.verb)
    }
  }
  for(const [title,url] of Object.values(refs))assert.equal(new URL(url).protocol,'https:',title)
})
test('NBS monthly production uses the actual month and checks coverage',()=>{
  const url=nbsLink('<a href="./202612/t20261215_1966083.html" title="2026年11月份规模以上工业增加值增长4.6%">')
  assert.equal(url,'https://www.stats.gov.cn/sj/zxfb/202612/t20261215_1966083.html')
  const items=snapshot.feeds.nbs.items
  const rows=Object.values(items).map(v=>'<tr><td>'+v.note.split('原表项目为')[1].slice(0,-1)+'</td><td>42</td><td>3.1</td><td>437</td><td>8.1</td></tr>')
  const html='<title>2026年11月份规模以上工业增加值 - 国家统计局</title>'+rows.join('')
  assert.deepEqual(fromNBS(Buffer.from(html)).钢材.rows,[['2026-11',42,null]])
  assert.throws(()=>fromNBS(Buffer.from(html.replace('钢材','钢产量'))))
})
test('All providers have a usable snapshot and quantity records are part of the graph',()=>{
  for(const {id} of jobs()){
    const f=snapshot.feeds[id]
    assert.ok(f?.success,id)
    validate(f.items)
  }
  validate(stats)
  for(const [name,v] of Object.entries(stats)){
    assert.ok(names.has(name),name)
    assert.ok(v.area&&v.note&&v.unit&&v.title&&v.url)
    assert.ok(v.rows.length>0)
    if(v.rows.at(-1)[2]===null)assert.equal(status(v),'仅产量')
  }
  assert.equal(status(stats.锂矿),'口径不同')
})
test('USGS parser removes superscript footnotes and rejects unsupported headers',()=>{
  const s='Data in metric tons Mineral Commodity Summaries 2024 2025 World total (rounded) 8222,000 8290,000 37,000,000 Global consumption of lithium in 2025 was estimated to be 263,000 tons, up from consumption of 220,000 tons. 8Excludes U.S. production.'
  const item=fromMineral('lithium',2026,s).锂矿
  assert.deepEqual(item.rows.at(-1),['2025',29,26.3])
  assert.throws(()=>fromMineral('lithium',2027,s))
  assert.throws(()=>fromMineral('lithium',2026,s.replace('8Excludes','Excludes')))
})
test('Weekly PDFs require balance and support reporting across the year boundary',()=>{
  const line='2027年01月07日 碳酸锂周报 12月预估碳酸锂总供应153230吨，总需求173298吨，供需差为-20068吨。1月预估碳酸锂总供应156150吨，总需求170869吨，供需差为-14719吨。'
  assert.deepEqual(fromEast(line).碳酸锂.rows,[['2026-12',153230,173298],['2027-01',156150,170869]])
  assert.throws(()=>fromEast(line.replace('-14719','-14255')))
  assert.equal(eastLink('<a href="/preview?id=123&cid=41"><span>碳酸锂周报20270107</span></a>'),'https://www.eafutures.com/preview?id=123&cid=41')
  assert.throws(()=>eastLink('<a href="https://example.com/"><span>碳酸锂周报</span></a>'))
})
test('On failure the previous valid snapshot and source remain unchanged',async()=>{
  const old=snapshot.feeds.east
  const fallback=await updateFeed({id:'test',load:async()=>{throw Error('模拟网络失败')}},old)
  assert.equal(fallback.failure,'模拟网络失败')
  assert.deepEqual(fallback.items,old.items)
  assert.equal(fallback.success,old.success)
  const same=await updateFeed({load:async()=>null},fallback)
  assert.equal(same.failure,null)
  assert.equal(same.updated,old.updated)
  assert.throws(()=>validate({x:{rows:[['2026',-1,null]]}}))
  assert.throws(()=>validate({x:{rows:[['2024',10,null]]}},{x:{rows:[['2025',10,null]]}}))
})
