import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chains,materials} from '../public/catalog.js'
import {illustrations,hierarchy} from '../public/mapping.js'
import {quotes} from '../public/firms.js'
import {codes,parseTrade} from '../scripts/trade.mjs'
const read=id=>JSON.parse(readFileSync(new URL('../data/'+id+'.json',import.meta.url)))
const https=url=>assert.equal(new URL(url).protocol,'https:',url)
test('All GB levels resolve and examples reference actual diagrams',()=>{
  const rows=read('industries')
  const codes=new Set(rows.map(r=>r[0]))
  assert.equal(codes.size,rows.length)
  assert.deepEqual([1,2,3,4].map(n=>rows.filter(([k])=>k.length===n).length),[20,97,473,1382])
  const names=new Set(chains.map(c=>c.name))
  const all=hierarchy(rows).flatMap(a=>a.children)
  for(const d of all){
    assert.ok(d.links.length>0,d.code)
    for(const n of d.links)assert.ok(names.has(n),n)
    assert.ok(d.io>=0&&d.io<20||d.code==='97'&&d.io===-1)
  }
  assert.deepEqual(new Set(all.flatMap(d=>d.links)),names)
  for(const [code,n] of Object.entries(illustrations))assert.ok(codes.has(code)&&code.length===4&&names.has(n),code+n)
})
test('Input and output totals reconcile to source precision',()=>{
  const t=read('china-io')
  assert.equal(t.matrix.length,20)
  https(t.url);https(t.finalUrl)
  t.matrix.forEach((row,i)=>{
    assert.equal(row.length,20)
    assert.ok(row.every(x=>Number.isFinite(x)&&x>=0))
    assert.ok(Math.abs(t.supplied[i]-row.reduce((p,v)=>p+v,0))<.31)
    assert.ok(Math.abs(t.used[i]-t.matrix.reduce((p,r)=>p+r[i],0))<.31)
    assert.ok(Math.abs(t.supplied[i]+t.final[i]-t.output[i]-(t.imports[i]||0))<.11)
  })
})
test('World datasets preserve missing values, units, provenance and annual order',()=>{
  for(const name of ['world-energy','world-usda']){
    const d=read(name);https(d.url)
    let count=0
    for(const series of Object.values(d.items)){
      assert.ok(series.description&&series.unit)
      for(const {rows} of Object.values(series.markets)){
        for(const [i,r] of rows.entries()){
          assert.ok(r[0]>=2016&&(!i||rows[i-1][0]<r[0]))
          assert.ok(r.length===5&&r.every(v=>v===null||Number.isFinite(v)))
          count++
        }
      }
    }
    assert.equal(count,d.count)
  }
})
test('Trade agreements with totals, no duplicate partners, no truncated previews',()=>{
  const {items}=read('trade'),{partners}=read('regions')
  assert.ok(Object.keys(items).length>=100)
  for(const [code,item] of Object.entries(items)){
    assert.equal(codes[code],item.name);https(item.url)
    for(const rows of Object.values(item.flows)){
      if(!rows.length)continue
      const sum=rows.find(r=>r[0]===0)[1]
      const parts=rows.filter(r=>r[0]!==0)
      assert.ok(Math.abs(sum-parts.reduce((s,r)=>s+r[1],0))<=Math.max(50,sum*.001))
      assert.equal(new Set(rows.map(r=>r[0])).size,rows.length)
      assert.ok(parts.every(r=>partners[r[0]]&&r[1]>=0&&(r[2]===null||r[2]>0)))
    }
  }
  assert.throws(()=>parseTrade({count:500,data:Array(500).fill({})},'1001',2025),/截断/)
})
test('All diagram names resolve to profiles, including brands and public bodies',()=>{
  const directory=read('companies')
  const names=new Set(chains.flatMap(c=>c.nodes.flatMap(n=>materials[n].companies)))
  assert.deepEqual(names,new Set(Object.keys(directory)))
  for(const [name,c] of Object.entries(directory)){
    assert.ok(c.issuer&&Array.isArray(c.stocks),name)
    for(const url of [c.web,c.report,c.ir,c.source].filter(Boolean))https(url)
    if(c.report)assert.ok(c.reportTitle&&c.year>=2000&&!/半年|中期|季度|摘要|interim/i.test(c.reportTitle),name)
    if(c.stocks.length)assert.ok(c.web&&(c.report||c.ir),name)
    for(const stock of c.stocks){
      assert.match(stock,/^[A-Z0-9]+:[A-Z0-9.-]+$/)
      const {ths,msn}=quotes(stock)
      assert.ok(ths||msn,name)
      if(ths)https(ths)
      if(msn)https(msn)
    }
  }
  assert.deepEqual(directory.天齐锂业.stocks,['SZ:002466','HK:09696'])
  assert.equal(directory.华为.stocks.length,0)
  assert.equal(directory.阿里云.issuer,'阿里巴巴')
})
