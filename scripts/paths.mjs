// Lanes use a curated input by ordered GB subclass. The upstream graph stays in catalog.js.
import {readFileSync,writeFileSync} from 'node:fs'
import {materials,chains} from '../public/catalog.js'
import assert from 'node:assert/strict'
const rows=JSON.parse(readFileSync('data/industries.json'))
const leaves=rows.filter(([k])=>k.length===4)
const rules=new Map()
for(const line of readFileSync('scripts/paths.txt','utf8').trim().split(/\r?\n/)){
  if(!line.trim()||line.trim().startsWith('#'))continue
  const [prefix,inputs,use,downstream,extra]=line.trim().split(/\s+/)
  assert(!extra&&downstream&&!rules.has(prefix),line)
  const list=inputs.split(',')
  const members=leaves.filter(([k])=>k.startsWith(prefix)).map(([k])=>k)
  assert(members.length&&(members.length===list.length||list.length===1),line+' '+members.length)
  for(const input of list)assert(materials[input],input+' '+prefix)
  rules.set(prefix,{members,list,use,downstream})
}
const out={}
for(const [code] of leaves){
  const rule=rules.get(code)||rules.get(code.slice(0,3))
  assert(rule,code)
  const {members,list,use,downstream}=rule
  const input=list[members.indexOf(code)]||list[0]
  assert(chains.some(c=>c.nodes.includes(input)))
  out[code]=[input,use,downstream]
}
writeFileSync('data/paths.json',JSON.stringify(out)+'\n')
console.log(leaves.length,'subclasses,',new Set(Object.values(out).map(x=>x[0])).size,'different inputs')
