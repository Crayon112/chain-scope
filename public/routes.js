import {chains,materials} from './catalog.js'
import {cases,refs,firmRefs,observations,status} from './sources.js'
import {labels,timeLabel,isOld} from './units.js'
import {gbURL} from './mapping.js'

// Show a single continuous example, without joining unrelated charts or fabricating edges.
const notices={'9100':'ad91','9310':'ad93','9529':'ad95','9620':'ad96','8514':'ad85','8831':'ad88'}
const notice=code=>code.startsWith('941')?'ad94':notices[code]
const cache=new Map()
export function upstream(input){
  if(cache.has(input))return cache.get(input)
  const routes=chains.filter(c=>c.nodes.includes(input)).map(chain=>{
    const nodes=[input],steps=[]
    while(true){
      const edge=chain.links.find(l=>l.to===nodes[0]&&!nodes.includes(l.from))
      if(!edge)break
      steps.unshift(edge)
      nodes.unshift(edge.from)
    }
    return {chain,nodes,steps}
  })
  const route=routes.sort((a,b)=>b.steps.length-a.steps.length)[0]
  cache.set(input,route)
  return route
}

export function routes({paths,examples,classes,feeds,esc,ic,source,external,chainBtn,links}){
  const names=Object.fromEntries(classes),stats=observations(feeds)
  const workbook='https://www.stats.gov.cn/sj/tjbz/gmjjhyfl/202302/P020230213403084213497.xlsx'
  function amount(n){
    const v=stats[n]
    if(!v)return ''
    const [,supply,demand]=v.rows.at(-1),[label,use]=labels(v)
    return [v.area,timeLabel(v),label+' '+supply.toLocaleString('zh-CN',{maximumFractionDigits:4})+v.unit,
      demand==null?'需求量待补':use+' '+demand.toLocaleString('zh-CN',{maximumFractionDigits:4})+v.unit,
      status(v),v.failure?'沿用历史值':isOld(v)?'较早数据':''].filter(Boolean).join(' · ')
  }
  const firmList=n=>materials[n].companies
  function fields(code){
    const [input,use,output]=paths[code],{nodes,steps}=upstream(input)
    return [(examples[code]||[]).join('、'),nodes.join(' → '),use,output,
      nodes.map(n=>n+' / '+firmList(n).join('、')).join(' | '),
      nodes.filter(n=>stats[n]).map(n=>n+' / '+amount(n)).join(' | '),
      [...new Set([...nodes.flatMap(n=>[firmRefs[n],stats[n]?.url,stats[n]?.demandUrl]),...steps.map(l=>refs[l.ref][1])].filter(Boolean))].join(' | '),
      '行业用途推定，企业为节点示例',workbook,cases[notice(code)]||'',refs[notice(code)]?.[1]||'']
  }
  function render(code){
    const [input,use,output]=paths[code],{chain,nodes,steps}=upstream(input)
    const key=notice(code)
    const record=key?`<section class="lane-record" ${source('采购记录',cases[key],refs[key][0],refs[key][1])}><b>相关采购记录</b>　${esc(cases[key])}　${external(refs[key][0],refs[key][1])}</section>`:''
    const rows=nodes.map((name,i)=>{
      const edge=steps[i],v=stats[name],companies=firmList(name)
      const url=firmRefs[name]||refs[(edge||steps[i-1]).ref][1]
      const detail=source(name,'该环节的企业示例，不代表企业间的供货合同。',firmRefs[name]?'企业参考资料':'图谱参考资料',url)
      const relation=edge?refs[edge.ref]:null
      return `<li>
        <div><button class="lane-node" data-detail="${esc(name)}" ${detail}>${esc(name)} ${ic('ChevronRight',14)}</button>
          ${companies.map(n=>`<button class="firm" data-firm="${esc(n)}">${esc(n)}</button>`).join('')}${links(name)}</div>
        ${v?`<p ${source(name,v.note,v.title,v.url)}>${esc(amount(name))}　${external('数据来源',v.url)}${v.demandUrl?external('消费数据',v.demandUrl):''}</p>`:''}
        ${edge?`<p class="lane-step" ${source(name+' → '+edge.to,edge.verb,relation[0],relation[1])}>↓　${esc(edge.verb)}　${external('路径依据',relation[1])}</p>`:''}
      </li>`
    }).join('')
    return `<div class="lane-head"><strong>${code}　${esc(names[code])}</strong>${chainBtn(chain.name,input)}<button data-hide-lane aria-label="收起路径">${ic('X',16)}</button></div>
      ${examples[code]?`<p ${source(names[code],examples[code].join('、'),'国家统计局 · 分类注释',workbook)}>分类举例　${esc(examples[code].join('、'))}　${external('分类注释',workbook)}</p>`:''}
      <ol>${rows}</ol>
      <div class="lane-use" ${source('用途推定',input+' · '+use+'。行业归属参照分类，具体用途与去向为编辑示例。','国家统计局 · 行业范围',gbURL)}>
        <b>用途推定</b>${esc(use)}　⇢　${esc(names[code])}　⇢　${esc(output)}
      </div>
      ${record}<p>展示一种上游路径。虚线部分是可能的投入和下游场景，企业仅为各节点参与者示例。${nodes.some(n=>stats[n])?'数量按所列材料、地区和期间统计，不代表该小类采购量。':'这条路径暂无可核实的供需数量。'}</p>`
  }
  return {fields,render,keywords:code=>[...(examples[code]||[]),...paths[code]].join(' ')}
}
