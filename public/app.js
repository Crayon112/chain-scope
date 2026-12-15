import icons from './icons.js'
import {createHub,pages,api} from './hub.js'
import {firms} from './firms.js'
import {materials,industries,chains} from './catalog.js'
import {refs,seriesByName,selectSeries,candidates,status,firmRefs,cases} from './sources.js'

const $=s=>document.querySelector(s)
const $$=s=>Array.from(document.querySelectorAll(s))
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const ic=(n,size=18)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">'+(icons[n]||icons.Box)+'</svg>'
const ib=(name,action,label)=>`<button class="icon" data-act="${action}" title="${label}" aria-label="${label}">${ic(name)}</button>`
const external=(title,url)=>`<a class="external" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)} ${ic('ArrowUpRight',14)}</a>`
const number=v=>v==null?'—':v.toLocaleString('zh-CN',{maximumFractionDigits:4})
const fmtTime=(s,date=false)=>!s?'尚未检查':new Date(s).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',...(date?{month:'2-digit',day:'2-digit'}:{}),hour:'2-digit',minute:'2-digit',hour12:false})
const tone={'供大于需':'blue','供小于需':'red','供需平衡':'green','产量低于消费':'red','产量高于消费':'blue','产消相等':'green'}
const badge=st=>`<span class="badge ${tone[st]||''}">${st}</span>`
import {timeLabel,kinds,labels as measure,isOld,phase} from './units.js'
import {reports,marketNotes} from './reports.js'
let groups={},boardStats={},quotes={},priceMode=false
const filters={area:'',kind:'',period:'',quality:''}
const currentItem=name=>(active===1?boardStats:stats)[name]
const age=v=>v.failure?'检查失败，沿用上次数据':isOld(v)?'较早数据':''
const periodText=v=>timeLabel(v)+(age(v)?' · '+age(v):'')
const sourceLinks=v=>external(v.title,v.url)+(v.demandUrl?' '+external('消费数据',v.demandUrl):'')
function original(v){
  if(v.unit===v.originalUnit)return ''
  const period=v.rows.at(-1)[0]
  const raw=v.rawRows.find(r=>r[0]===period)
  const parts=raw.slice(1,3).filter(x=>x!=null).map(x=>number(v.kind==='price'?x/v.scale:x))
  return '原表 '+parts.join(' / ')+' '+v.originalUnit+'，按 '+v.scale+' 倍换算为 '+v.unit+'。'
}
const dateInfo=v=>(v.published?'发布于 '+v.published+' · ':'')+(v.id?'最近成功检查 '+fmtTime(v.success,true):'人工整理 · 固定统计期')
function trendRows(item){
  const year=item.rows.at(-1)[0].slice(0,4)
  return item.rows.filter(r=>item.kind!=='ytd'||r[0].startsWith(year)).slice(-12)
}
function sample(name){
  const {tile}=materials[name]
  if(isNaN(+tile))return '<span class="sample symbol">'+ic(tile,31)+'</span>'
  const size=tile<16?4:5, i=tile<16?+tile:+tile-16
  return `<span class="sample" style="background-image:url(./assets/${size===4?'materials':'industries'}.webp);background-size:${size*100}%;background-position:${(i%size)*100/(size-1)}% ${Math.floor(i/size)*100/(size-1)}%"></span>`
}
const $main=$('main'),modal=$('dialog')
let data,stats={},chain=chains[0],selected=chain.focus,active=0,view='graph',zoom=1,full=false,expanded=new Set([0])
let restricted=false,showCompanies=true,boardFilter='',boardText='',boardSector='',sortDir=1,sortKey='',drag,hoverTimer
const sections=[['Workflow','产业图谱'],['ChartNoAxesCombined','供需看板'],['Database','数据来源'],['Globe','行业全景'],['Building2','企业档案']]
const directory=firms({main:$main,esc,ic,external,openDialog,tell})
const hub=createHub({ic,esc,external,main:$main,readData:()=>data,go:(page,value)=>navigate(3,page,value),tell})
const allNames=[...new Set(chains.flatMap(c=>c.nodes))]
const companies=nodes=>new Set(nodes.flatMap(n=>materials[n].companies))
const connected=(n,c=chain)=>c.links.filter(e=>e.from===n||e.to===n)
function routes(n,c=chain){
  const set=new Set([n])
  const walk=(cur,up)=>{for(const l of c.links)if(l[up?'to':'from']===cur){
    const next=l[up?'from':'to']
    if(!set.has(next)){set.add(next);walk(next,up)}
  }}
  walk(n,true);walk(n,false)
  return set
}
function visible(){
  return restricted?[...routes(selected)]:chain.nodes
}
function tell(msg){
  $('#toast').textContent=msg;$('#toast').classList.add('show')
  clearTimeout(tell.timer);tell.timer=setTimeout(()=>$('#toast').classList.remove('show'),3200)
}
function health(){
  const bad=Object.values(data.feeds).filter(v=>v.failure).length
  $('#health').innerHTML=`<button class="health-info" data-act="sources"><strong><i class="dot ${bad?'warn':''}"></i>${data.running?'正在同步数据':bad?'部分来源异常':'每小时尝试检查'}</strong><small>上次检查 ${fmtTime(data.lastCheck,true)}</small></button>
    ${ib('RefreshCw','refresh','立即检查数据源')}`
  $('#health').classList.toggle('running',data.running)
}
function sidebar(){
  $('#industries').innerHTML=industries.map(({name,icon,chains:children},i)=>{
    const open=expanded.has(i),current=active===0&&i===chain.index
    return `<button title="${name}" data-sector="${i}" aria-expanded="${open}" class="industry ${current?'current':''}">${ic(icon,19)}<span>${name}</span>${ic(open?'ChevronDown':'ChevronRight',15)}</button>
     ${open?`<div class="sub">${children.map(c=>`<button data-chain="${c.name}" class="${active===0&&c===chain?'current':''}">${c.name}</button>`).join('')}</div>`:''}`
  }).join('')
  const current=$('#industries .sub button.current')
  if(current)current.scrollIntoView({block:'nearest'})
}
function navigate(index,page,value){
  active=index;full=false
  if(active!==3)history.replaceState(null,'',location.pathname+location.search+(active===1?(priceMode?'#prices':'#board'):active===2?'#sources':''))
  document.body.classList.remove('menu-open','fullscreen')
  document.title='链观 · '+(active?sections[index][1]:chain.name+'产业链')
  $('#sections').innerHTML=[0,1,3,4,2].map(i=>`<button data-tab="${i}" class="${active===i?'active':''}">${ic(sections[i][0])}${sections[i][1]}</button>`).join('')
  sidebar();hideTip();closeDialog()
  if(index===0)renderMap()
  if(index===1)renderBoard()
  if(index===2)renderSources()
  if(index===3)void hub.mount(page,value)
  if(index===4)void directory.render()
  window.scrollTo(0,0)
}
function switchChain(name,material){
  chain=chains.find(c=>c.name===name)
  selected=material||chain.focus
  zoom=1;restricted=false
  expanded=new Set([chain.index])
  navigate(0)
  requestAnimationFrame(()=>{
    const node=$('.node.selected')
    if(node&&node.getBoundingClientRect().right>innerWidth)node.scrollIntoView({block:'nearest',inline:'center'})
  })
}
function titlebar(){
  const nodes=visible(),count=chain.links.filter(l=>nodes.includes(l.from)&&nodes.includes(l.to)).length
  return `<div class="titlebar">
    <div><h1>${chain.name}产业链 ${ib('Info','about','查看图谱说明与参考资料')}</h1>
    <div class="counts"><span>${ic('Box',15)}${nodes.length} 个节点</span><i></i><span>${ic('GitFork',15)}${count} 条供应路径</span><i></i><span>${ic('Building2',15)}${companies(nodes).size} 家相关企业</span></div></div>
    <div class="actions">
      <div class="seg"><button data-act="graph" class="${view==='graph'?'chosen':''}">${ic('Workflow',16)}图谱</button><button data-act="list" class="${view==='list'?'chosen':''}">${ic('List',17)}列表</button></div>
      <button class="btn ${restricted||!showCompanies?'filtered':''}" data-act="filter">${ic('SlidersHorizontal',16)}筛选</button>
      <button class="btn" data-act="export">${ic('Download',16)}导出</button>
    </div>
  </div>`
}
function renderMap(){
  hideTip()
  $main.innerHTML=titlebar()+(view==='graph'?`<section class="map-panel">
    <div class="viewport"><div id="paper"><div id="graph"></div></div></div>
    <div class="map-foot"><div class="legend"><span><i class="segline selected"></i>关联路径</span><span><i class="segline"></i>其他路径</span></div>
      <div class="zoom">${ib('Minus','minus','缩小')}<button data-act="fit" title="还原比例" id="scale">${Math.round(zoom*100)}%</button>${ib('Plus','plus','放大')}<em></em>${ib('Scan','fit','适应画布')}${ib(full?'Minimize':'Maximize','full',full?'退出全屏':'全屏查看')}</div></div>
  </section>`:listMarkup())+'<section id="summary"></section>'
  if(view==='graph')draw()
  summary()
}
const headerIcons=['Gem','FlaskConical','Layers','Boxes']
function draw(){
  const vp=$('.viewport')
  if(!vp)return
  if(innerWidth<=740)return drawVertical(vp)
  const w=Math.max(680,vp.clientWidth),h=Math.max(365,vp.clientHeight)
  const paper=$('#paper'),graph=$('#graph')
  paper.style.cssText='width:'+w*zoom+'px;height:'+h*zoom+'px'
  graph.style.cssText='width:'+w+'px;height:'+h+'px;transform:scale('+zoom+')'
  const nw=Math.min(224,Math.max(Math.min(161,w*.19),w*.174)),nh=Math.min(90,Math.max(69,(h-76)/5.05))
  const pad=w<920?15:Math.max(26,w*.042)
  const step=(w-2*pad-nw)/3
  const left=i=>pad+step*i
  const nodes=visible(),coords={}
  const graphNodes=chain.groups.map((col,i)=>{
    const local=col.filter(n=>nodes.includes(n))
    const x=left(i)
    const top=66
    const area=h-top-4
    const gap=Math.min(area/local.length,area/2.8,144)
    const mid=top+area/2
    const stage=`<div class="stage s${i}" style="left:${x}px;width:${nw}px"><i>${ic(headerIcons[i],17)}</i>${chain.stages[i]}</div>`
    const arrow=i===3?'':`<div class="progress" style="left:${x+nw/2+75}px;width:${step-150}px"></div>`
    return stage+arrow+local.map((name,j)=>{
      const y=mid+gap*(j-(local.length-1)/2)
      coords[name]={x,y}
      const co=materials[name].companies
      const coName=co[0]
      return `<button class="node ${name===selected?'selected':''}" data-node="${name}" style="left:${x}px;top:${y-nh/2}px;width:${nw}px;height:${nh}px" aria-pressed="${name===selected}">
        ${sample(name)}
        <span class="node-copy"><strong>${name}</strong>${showCompanies?`<small><span>${coName}</span>${co.length>1?'<em>等 '+co.length+' 家</em>':''}</small>`:''}</span>
        ${i>0?'<i class="in port"></i>':''}${i<3?'<i class="out port"></i>':''}
      </button>`
    }).join('')
  }).join('')
  const defs=['#a0b7d5','#387aff'].map((c,i)=>`<marker id="point${i}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0L8 4L0 8Z" fill="${c}"/></marker>`).join('')
  const lines=chain.links.map((l,i)=>{
    const a=coords[l.from],b=coords[l.to]
    if(!a||!b)return ''
    const x1=a.x+nw+2,x2=b.x-8,d=(x2-x1)*.49
    const path=`M ${x1} ${a.y} C ${x1+d} ${a.y} ${x2-d} ${b.y} ${x2} ${b.y}`
    return `<g data-link="${i}" tabindex="0" role="button" aria-label="${l.from}到${l.to}，${l.verb}"><path d="${path}" class="line"/><path d="${path}" class="hit"/></g>`
  }).join('')
  graph.innerHTML=`<svg class="edges" width="${w}" height="${h}"><defs>${defs}</defs>${lines}</svg>`+graphNodes
  emphasize(selected)
}
function drawVertical(vp){
  const w=vp.clientWidth,h=vp.clientHeight,chart=$('#graph')
  $('#paper').style.cssText='width:'+w*zoom+'px;height:'+h*zoom+'px'
  chart.style.cssText='width:'+w+'px;height:'+h+'px;transform:scale('+zoom+')'
  const nodes=visible(),pos={},step=(w-47)/4,nw=Math.min(104,step-5),nh=95
  const cards=chain.groups.map((col,i)=>{
    const group=col.filter(n=>nodes.includes(n))
    const y=15+i*(h-30-nh)/3
    const stage=`<div class="stage s${i}" style="left:4px;top:${y}px;height:${nh}px"><i>${ic(headerIcons[i],15)}</i>${chain.stages[i].replace('上游原材料','原材料').replace('单质与复合养分','肥料养分')}</div>`
    return stage+group.map((n,j)=>{
      const x=40+(w-42)/2+(j-(group.length-1)/2)*(w-45)/group.length
      pos[n]={x,y}
      return `<button class="node ${selected===n?'selected':''}" data-node="${n}" aria-pressed="${selected===n}" style="left:${x-nw/2}px;top:${y}px;width:${nw}px;height:${nh}px">
        ${sample(n)}<span class="node-copy"><strong>${n}</strong>${showCompanies?'<small>'+materials[n].companies[0]+'</small>':''}</span>
      </button>`
    }).join('')
  }).join('')
  const defs=['#a0b7d5','#387aff'].map((c,i)=>`<marker id="point${i}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0L8 4L0 8Z" fill="${c}"/></marker>`).join('')
  const lines=chain.links.map((l,i)=>{
    const a=pos[l.from],b=pos[l.to]
    if(!a||!b)return ''
    const y1=a.y+nh,y2=b.y-1,mid=(y1+y2)/2
    const d=`M${a.x} ${y1} C${a.x} ${mid} ${b.x} ${mid} ${b.x} ${y2}`
    return `<g data-link="${i}" tabindex="0" role="button" aria-label="${l.from}到${l.to}，${l.verb}"><path class="line" d="${d}"/><path class="hit" d="${d}"/></g>`
  }).join('')
  chart.innerHTML=`<svg class="edges" width="${w}" height="${h}"><defs>${defs}</defs>${lines}</svg>`+cards
  emphasize(selected)
}
function emphasize(name){
  const relevant=routes(name)
  $$('.edges g').forEach(g=>{
    const l=chain.links[g.dataset.link]
    if(!l)return
    const focus=relevant.has(l.from)&&relevant.has(l.to)
    g.classList.toggle('focus',focus)
    g.firstElementChild.setAttribute('marker-end',focus?'url(#point1)':'url(#point0)')
  })
  $$('.node').forEach(el=>el.classList.toggle('focus',relevant.has(el.dataset.node)))
}
function pick(name){
  selected=name
  if(restricted||view==='list')renderMap()
  else{
    $$('.node').forEach(el=>{
      el.classList.toggle('selected',el.dataset.node===name)
      el.setAttribute('aria-pressed',el.dataset.node===name)
    })
    emphasize(name);summary()
  }
  if(full||innerWidth<760)detail(name)
}
function changeZoom(z){
  const vp=$('.viewport')
  const x=(vp.scrollLeft+vp.clientWidth/2)/zoom,y=(vp.scrollTop+vp.clientHeight/2)/zoom
  zoom=Math.min(2,Math.max(.6,Math.round(z*10)/10))
  $('#scale').textContent=Math.round(zoom*100)+'%'
  draw()
  vp.scrollLeft=x*zoom-vp.clientWidth/2;vp.scrollTop=y*zoom-vp.clientHeight/2
}

const diff=(s,d)=>Number((s-d).toFixed(4))
function spark(item,i){
  const vals=trendRows(item).map(r=>i===3?diff(r[1],r[2]):r[i])
  if(vals.length<2)return ''
  const lo=Math.min(...vals),hi=Math.max(...vals)
  const d=vals.map((v,j)=>(j?'L':'M')+j*(85/(vals.length-1))+' '+(30-(v-lo)*26/(hi-lo||1))).join(' ')
  return `<svg class="spark" viewBox="0 0 85 36"><defs><linearGradient id="spark${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".2"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path d="${d}L85 36 H0 Z" fill="url(#spark${i})"/><path d="${d}" stroke="currentColor" fill="none" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/></svg>`
}
function metrics(name,withSpark=true,item=stats[name]){
  if(!item)return '<div class="no-quant">暂缺可核实的供需量，可查看上下游路径和相关企业。</div>'
  const [,s,d,,pct,change]=item.rows.at(-1)
  const val=item.kind==='price'?[s,change,pct]:[s,d,item.compare&&d!=null?diff(s,d):null]
  const labels=measure(item)
  return val.map((v,i)=>`<div class="metric m${i+1} ${i===2&&v<0?'neg':''}" data-stat="${name}">
    <div><small>${labels[i]}</small><strong>${v===null?'—':(i===2&&v>0?'+':'')+number(v)}${v!==null?`<em>${item.kind==='price'&&i===2?'%':item.unit}</em>`:''}</strong></div>
    ${withSpark&&v!=null?spark(item,i+1):''}</div>`).join('')
}
function summary(){
  const item=stats[selected]
  $('#summary').innerHTML=`<div class="summary-head"><div><h2>${selected} ${badge(status(item))}</h2>
    <small>${item?item.area+' · '+periodText(item):'供应关系 · '+materials[selected].companies.length+' 家相关企业'}</small></div></div>
    <div class="metrics">${metrics(selected)}</div>
    <button class="details" data-detail="${selected}">查看详情 ${ic('ChevronRight',16)}</button>`
}
function basic(name){
  return `<button class="material-link" data-detail="${name}">${sample(name)}${name}</button>`
}
function figures(name){
  const v=currentItem(name),r=v?.rows.at(-1)
  return `<td>${v?v.area+' · '+periodText(v):'—'}</td><td class="num">${v?number(r[1])+' '+v.unit:'—'}</td><td class="num">${r?.[2]!=null?number(r[2])+' '+v.unit:'—'}</td><td>${badge(status(v))}</td>`
}
function listMarkup(){
  return `<section class="table-panel"><table><thead><tr><th>材料 / 产品</th><th>环节</th>${showCompanies?'<th>相关企业</th>':''}<th>区域与时期</th><th>供应 / 产量</th><th>需求 / 消费</th><th>供需关系</th></tr></thead>
   <tbody>${chain.groups.flatMap((g,i)=>g.filter(n=>visible().includes(n)).map(n=>`<tr data-row="${n}" class="${selected===n?'pick':''}"><td>${basic(n)}</td><td>${chain.stages[i]}</td>${showCompanies?`<td class="co-cell">${materials[n].companies.map(n=>directory.btn(n)).join(' ')}</td>`:''}${figures(n)}</tr>`)).join('')}</tbody></table></section>`
}
function routeMarkup(n,c=chain){
  const pills=items=>items.map(v=>`<button data-chain="${c.name}" data-select="${v}">${v} ${ic('ChevronRight',14)}</button>`).join('')||'<span class="muted">本图未再展开</span>'
  return `<div class="relation"><b>上游供应</b>${pills(c.links.filter(l=>l.to===n).map(l=>l.from))}</div>
    <div class="relation"><b>下游需求</b>${pills(c.links.filter(l=>l.from===n).map(l=>l.to))}</div>`
}
function refLinks(keys){
  return [...new Set(keys)].map(k=>external(...refs[k])).join('')
}
function firmLink(name){
  if(!firmRefs[name])return ''
  const label=firmRefs[name]===refs.batco[1]?'锂电池产业链典型企业':materials[name].companies[0]+'相关资料'
  return external(label,firmRefs[name])
}
function tooltip(name){
  const item=currentItem(name),row=item?.rows.at(-1),c=chain.nodes.includes(name)?chain:chains.find(c=>c.nodes.includes(name))
  return `<div class="tip-head"><b>${name}</b>${badge(status(item))}</div>
   <div class="firm-buttons">${materials[name].companies.map(n=>directory.btn(n)).join('')}</div>
   ${item?`<div class="tip-data"><span>${item.area} · ${periodText(item)}</span>
    <div>${measure(item)[0]} <strong>${number(row[1])} ${item.unit}</strong>　${measure(item)[1]} <strong>${item.kind==='price'?number(row[5])+' '+item.unit:row[2]!=null?number(row[2])+' '+item.unit:'暂无'}</strong></div></div>
    <p>${esc(item.note)} ${esc(original(item))}</p><p>${dateInfo(item)}</p>${marketNotes[name]?'<p>'+marketNotes[name].period+' · 另有'+external(marketNotes[name].title,marketNotes[name].url)+'</p>':''}<div class="tip-src">数据来源　${sourceLinks(item)}</div>`:
     `<p>未获可比数量，需求流向见图中箭头。</p>`}
    <div class="tip-src">路径依据　${refLinks([connected(name,c)[0]?.ref||c.sources[0]])}</div>
    ${firmRefs[name]?'<div class="tip-src">企业参考　'+firmLink(name)+'</div>':''}`
}
function showTip(el,evt){
  clearTimeout(hoverTimer)
  const tip=$('#tip')
  const link=el.dataset.link
  const name=el.dataset.node||el.dataset.row||el.dataset.stat
  if(el.dataset.evidence){
    const {evidence,info,publisher,url}=el.dataset
    tip.innerHTML=`<div class="tip-head"><b>${esc(evidence)}</b></div><p>${esc(info)}</p><div class="tip-src">${external(publisher,url)}${el.dataset.demand?external('消费数据',el.dataset.demand):''}</div>`
  }else if(link!==undefined){
    const l=chain.links[link]
    tip.innerHTML=`<div class="tip-head"><b>${l.from} → ${l.to}</b></div><p>${l.verb} · ${cases[l.ref]||'代表性材料流向，未核实具体企业间交易。'}</p><div class="tip-src">路径依据　${refLinks([l.ref])}</div>`
  }else{
    if(el.dataset.node)emphasize(name)
    tip.innerHTML=tooltip(name)
  }
  const r=el.getBoundingClientRect()
  tip.classList.add('visible')
  const w=tip.offsetWidth,h=tip.offsetHeight
  const near=el.dataset.row||el.dataset.evidence
  let x=near?evt.clientX+12:r.right+9
  if(x+w>innerWidth-10)x=(near?evt.clientX:r.left)-w-9
  let y=r.top+Math.min(r.height/2,48)-h/2
  tip.style.left=Math.max(8,Math.min(x,innerWidth-w-8))+'px'
  tip.style.top=Math.max(8,Math.min(y,innerHeight-h-8))+'px'
}
function hideTip(){
  clearTimeout(hoverTimer);$('#tip').classList.remove('visible')
  if(active===0&&$('.node.selected')?.dataset.node===selected)emphasize(selected)
}
function closeDialog(){if(modal.open)modal.close()}
function openDialog(title,content,classes=''){
  hideTip()
  modal.className=classes
  modal.innerHTML=`<div class="dialog-title"><h2>${title}</h2>${ib('X','close','关闭')}</div><div class="dialog-content">${content}</div>`
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
}
function chart(item){
  const rows=trendRows(item)
  if(!rows.length||item.rows.length<2)return ''
  const [label1,label2]=measure(item),price=item.kind==='price'
  const vals=rows.flatMap(r=>r.slice(1,3)).filter(n=>n!=null)
  let lo=Math.min(...vals),hi=Math.max(...vals)
  const margin=(hi-lo)*.13||1
  lo=Math.max(0,lo-margin);hi+=margin
  const xx=i=>74+350*i/Math.max(1,rows.length-1),yy=v=>25+124*(hi-v)/(hi-lo)
  const lines=[1,2].filter(i=>rows.every(r=>r[i]!=null)).map(i=>{
    const color=i===1?'#286af2':'#06a486'
    return `<polyline fill="none" stroke="${color}" stroke-width="2.5" points="${rows.map((r,j)=>xx(j)+','+yy(r[i])).join(' ')}"/>`+
      rows.map((r,j)=>`<circle cx="${xx(j)}" cy="${yy(r[i])}" r="3.4" fill="${color}"><title>${timeLabel(item,r[0])} · ${number(r[i])} ${item.unit}</title></circle>`).join('')
  }).join('')
  return `<h3>历史趋势 <small>单位 · ${item.unit}</small></h3>
    <div class="chart-key"><span>${label1}</span>${rows.at(-1)[2]!=null?'<span>'+label2+'</span>':''}</div>
    <svg class="history" viewBox="0 0 460 187">${[0,1,2,3].map(i=>{
      const v=lo+(hi-lo)*i/3
      return `<line x1="74" y1="${yy(v)}" x2="426" y2="${yy(v)}" stroke="#e4eaf3" stroke-dasharray="4 3"/><text x="65" y="${yy(v)+4}" text-anchor="end">${number(+v.toFixed(2))}</text>`
    }).join('')}${lines}${rows.map((r,i)=>i===0||i===rows.length-1||i===Math.floor((rows.length-1)/2)?`<text x="${xx(i)}" y="176" text-anchor="middle">${r[0]}</text>`:'').join('')}</svg>
    <details><summary>查看逐期数据和出处</summary><table><thead><tr><th>时期</th><th>${label1}</th><th>${label2}</th><th>来源</th></tr></thead><tbody>
      ${[...item.rows].reverse().map(r=>`<tr><td>${timeLabel(item,r[0])}</td><td>${number(r[1])}</td><td>${number(r[price?5:2])}</td><td>${external('原文',r[3]||item.url)}</td></tr>`).join('')}</tbody></table></details>`
}
function contextPanel(name){
  const v=marketNotes[name]
  if(!v)return ''
  return `<h3>市场补充资料 <small>${v.period}</small></h3>
    ${v.rows?'<div class="context-rows">'+v.rows.map(([name,value])=>`<div><small>${name}</small><b>${number(value)} ${v.unit}</b></div>`).join('')+'</div>':''}
    <p>${v.note}</p>${external(v.title,v.url)}<div class="origin-note">发布于 ${v.published} · 人工整理</div>`
}
function alternatives(name,item){
  const list=groups[name]||[]
  const current=item?.rows.at(-1)[0]
  const cards=list.flatMap((v,index)=>{
    const same=item&&v.kind===item.kind&&v.area===item.area&&v.unit===item.unit&&v.rows.some(r=>r[0]===current)
    const selected=same&&item.title===v.title
    const periods=same&&current!==v.last?[current,v.last]:[v.last]
    return periods.filter(period=>!(selected&&period===current)).map(period=>{
      const row=v.rows.find(r=>r[0]===period)
      const values=row.slice(1,3).filter(x=>x!=null).map(number).join(' / ')
      const aligned=same&&period===current
      return {aligned,html:`<button data-series="${index}" data-product="${name}" data-period="${period}">
        <span>${esc(v.title)} · ${v.area}</span><b>${values} ${v.unit}</b>
        <small>${timeLabel(v,period)} · ${kinds[v.kind]}${aligned?' · 同期同地区':''}</small>${ic('ChevronRight',15)}</button>`}
    })
  })
  if(!cards.length)return ''
  return `<h3>其他来源与口径 <small>点击切换查看</small></h3><div class="alternatives">`+
    cards.sort((a,b)=>Number(b.aligned)-Number(a.aligned)).map(c=>c.html).join('')+
    '</div><p>同一统计期仍可能有样本范围或计量基准差异。不同来源不拼接、不求平均。产消差未计进出口和库存变化。</p>'
}
function detail(name,item=currentItem(name)){
  const relevant=chains.filter(c=>c.nodes.includes(name))
  const c=active===0&&relevant.includes(chain)?chain:relevant[0]
  openDialog('节点详情',`
    <div class="profile">${sample(name)}<div><h2>${name} ${badge(status(item))}</h2><p>${item?item.area+' · '+timeLabel(item):'仅有上下游关系'}</p></div></div>
    <div class="metrics">${metrics(name,false,item)}</div>
      <div class="hub-tags">${hub.links(name)}</div>
    ${item?`<p>${esc(item.note)} ${esc(original(item))}</p>${sourceLinks(item)}
      <div class="origin-note">${dateInfo(item)}</div>${chart(item)}`:''}
    ${contextPanel(name)}${alternatives(name,item)}
    <h3>相关企业与机构</h3><div class="related-firms">${materials[name].companies.map(n=>`<div>${directory.btn(n)}${directory.resources(n)}</div>`).join('')}</div>
    ${firmRefs[name]?'<p>'+firmLink(name)+'</p>':''}
    <h3>${c.name} · 供应关系</h3>${routeMarkup(name,c)}
      ${relevant.flatMap(x=>connected(name,x)).filter(l=>cases[l.ref]).map(l=>'<p>'+cases[l.ref]+' '+external(...refs[l.ref])+'</p>').join('')}
    <p>企业为该环节的代表性参与者，箭头不代表公司之间存在具体采购合同。</p>
    <h3>路径参考</h3><div class="references">${refLinks([...connected(name,c).map(l=>l.ref),...c.sources])}</div>
    <h3>涉及的产业链</h3><div class="tags">${relevant.map(v=>`<button data-chain="${v.name}" data-select="${name}">${v.name} ${ic('ArrowRight',14)}</button>`).join('')}</div>
  `,'drawer')
}


function boardRows(){
  const names=allNames.filter(name=>boardStats[name]&&(priceMode||!boardFilter||status(boardStats[name])===boardFilter)&&
    (!boardSector||chains.some(c=>c.industry===boardSector&&c.nodes.includes(name)))&&
    [name,boardStats[name].spec,...materials[name].companies].join(' ').toLowerCase().includes(boardText.trim().toLowerCase()))
  if(sortKey)names.sort((a,b)=>sortDir*(sortKey==='name'?a.localeCompare(b,'zh-CN'):boardStats[a].rows.at(-1)[0].localeCompare(boardStats[b].rows.at(-1)[0])))
  return names
}
function renderBoard(){
  const options=(items,val)=>Object.entries(items).map(([key,label])=>`<option value="${key}" ${val===key?'selected':''}>${label}</option>`).join('')
  const opts=(items,val)=>options(Object.fromEntries(items.map(x=>[x,x])),val)
  const periods=[...new Set(Object.values(groups).flat().filter(v=>v.kind!=='price').flatMap(v=>v.rows.map(r=>r[0])))].sort().reverse()
  $main.innerHTML=`<div class="titlebar"><div><h1>供需看板</h1><p>${priceMode?'流通领域市场价格统一为元 / 吨，按品种规格记录。涨跌幅对比上旬。':'默认优先中国数据，每个品种选一条序列。点击材料可查看其他来源、原表单位和历史记录。'}</p></div><button class="btn" data-act="export">${ic('Download',16)}导出</button></div>
    <div class="board-tabs"><button data-mode="quantity" aria-pressed="${!priceMode}">供需数量　${Object.keys(stats).length}</button><button data-mode="price" aria-pressed="${priceMode}">价格参考　${Object.keys(quotes).length}</button></div>
    <div class="table-panel"><div class="filters board-filters">
      <label>${ic('Search',17)}<input id="board-search" placeholder="搜索材料、企业" value="${esc(boardText)}"></label>
      <select id="sector" aria-label="行业"><option value="">所有行业</option>${opts(industries.map(v=>v.name),boardSector)}</select>
      ${priceMode?'':`<select id="condition" aria-label="供需关系"><option value="">全部供需关系</option>${opts([...Object.keys(tone),'仅产量','口径不同'],boardFilter)}</select>
      <select data-filter="area" aria-label="区域"><option value="">所有区域</option>${opts(['中国','全球','报告国合计'],filters.area)}</select>
      <select data-filter="kind" aria-label="统计口径"><option value="">全部统计口径</option>${options({month:kinds.month,ytd:kinds.ytd,year:kinds.year,market:kinds.market},filters.kind)}</select>
      <select data-filter="period" aria-label="统计期"><option value="">各自最近一期</option>${opts(periods,filters.period)}</select>
      <select data-filter="quality" aria-label="数据标记">${options({'':'全部数据',exclude:'排除估计和预测',old:'仅较早数据'},filters.quality)}</select>`}
      <button class="reset-board" data-mode="reset">重置</button><small id="total"></small>
    </div>
    <table><thead><tr><th><button data-sort="name">材料 / 产品 ${ic('ArrowUpDown',14)}</button></th><th><button data-sort="period">${priceMode?'统计期':'区域与时期'} ${ic('ArrowUpDown',14)}</button></th>
    ${priceMode?'<th>价格（元 / 吨）</th><th>较上旬（元 / 吨）</th><th>涨跌幅</th>':'<th>供应 / 产量</th><th>需求 / 消费</th><th>供需关系</th>'}<th>来源</th></tr></thead><tbody id="results"></tbody></table></div>
    <p class="hub-note">${priceMode?'旬价为调查期内市场价格，不表示供需量或公司成交价。':'统计期按自然年、市场年度起始年或月份筛选。累计值从当年 1 月起算。产消差未计进出口和库存变化。较早数据指单月距今超过 2 个月、累计超过 6 个月、年度相隔至少 2 年。'}</p>`
  updateBoard()
}
function updateBoard(){
  boardStats=priceMode?quotes:selectSeries(groups,{...filters,old:filters.quality==='old',exclude:filters.quality==='exclude'})
  const items=boardRows()
  $('#total').textContent='共 '+items.length+' 种材料'
  $('#results').innerHTML=items.map(n=>{
    const v=boardStats[n],r=v.rows.at(-1)
    const cells=priceMode?`<td>${periodText(v)}</td><td class="num">${number(r[1])}</td><td class="num">${number(r[5])}</td><td class="num">${number(r[4])}%</td>`:figures(n)
    return `<tr data-row="${n}"><td>${basic(n)}${priceMode?'<small class="spec">'+esc(v.spec)+'</small>':''}</td>${cells}<td>${external(v.title.split(' · ')[0],v.url)}</td></tr>`
  }).join('')||'<tr><td colspan="6" class="empty">没有符合条件的数据</td></tr>'
}
function coverage(f){
  const dates=Object.values(f.items||{}).map(v=>v.rows.at(-1)[0]).sort()
  if(!dates.length)return '—'
  if(Object.values(f.items)[0].kind==='price')return timeLabel(Object.values(f.items)[0])
  const range=dates[0]===dates.at(-1)?dates[0]:dates[0]+' 至 '+dates.at(-1)
  return range+(f.title.startsWith('USDA')?'（含预测）':'')
}
function renderSources(){
  const list=Object.values(data.feeds)
  const t=data.trade
  const broken=list.filter(f=>f.failure)
  $main.innerHTML=`<div class="titlebar"><div><h1>数据来源</h1><p>服务运行时每小时检查，原始数据按各机构发布频率更新。</p></div><button class="btn" data-act="refresh">${ic('RefreshCw',16)}${data.running?'检查中…':'立即检查'}</button></div>
   <section class="table-panel sources"><h2>行业全景与国际数据</h2>
   ${data.hosted?'<p>网页版由 GitHub Actions 每小时尝试检查。受调度和上游限流影响，发布可能延迟。按钮仅重新读取已发布快照。</p>':''}
   <p>国家统计局行业分类与 2023 年投入产出表为固定版本。全球供需随 USDA、OWID 的来源检查更新。中国贸易独立按小时分批核验，遇限流延后，保留上次有效值。</p>
   <div class="hub-tags">${Object.keys(pages).map(k=>hub.menu(k)).join('')}</div>
   <p>${external('联合国 Comtrade','https://comtradeplus.un.org/en/trade-statistics')} · 已取得 ${t.available.length} / ${Object.keys(t.codes).length} 个 HS 编码 · ${t.collecting?'正在检查':Date.parse(t.blockedUntil)>Date.now()?'限流等待中':'上次检查 '+fmtTime(t.checked,true)} · ${Object.keys(t.errors).length} 个异常</p>
   ${Object.entries(t.errors).map(([k,e])=>'<p>'+k+' '+esc(t.codes[k])+' · '+esc(e.error)+'</p>').join('')}</section>
   <section class="table-panel sources"><h2>自动检查 <small>${list.length} 个来源 · ${broken.length} 个异常 · 北京时间</small></h2>
   <p>${Object.values(groups).filter(list=>list.some(v=>v.id&&v.kind!=='price')).length} 个节点有自动检查的数量数据。检查时间只反映抓取状态，统计期以各节点为准。抓取或校验失败时保留上次成功的数值。</p>
   <table><thead><tr><th>公开来源</th><th>各品种最新统计期</th><th>发布日期</th><th>最近成功检查</th><th>状态</th></tr></thead><tbody>
    ${list.map(f=>`<tr><td>${external(f.title,f.url)}</td><td>${coverage(f)}</td><td>${f.published||'—'}</td><td>${fmtTime(f.success,true)}</td><td>${f.failure?badge('读取失败')+' '+esc(f.failure):'<span class="badge green">正常</span>'}</td></tr>`).join('')}
   </tbody></table></section>
   <section class="table-panel sources"><h2>行业资料与人工整理</h2><p>以下报告用于整理工艺路线、行业参与者及部分统计快照，不会自动跟随原文修订。代表企业用于定位相关业务，材料路径不表示交易合同。未获得数据时保留空值。</p>
    <div class="reference-grid">${[...new Map([...reports,...Object.values(marketNotes)].map(v=>[v.url,v])).values()].map(v=>external(v.title+(v.published?' · '+v.published:''),v.url)).join('')}${refLinks(Object.keys(refs))}</div></section>
    <section class="table-panel sources"><h2>上游企业参考</h2><p>各细分产业链首列材料的代表性企业资料，涵盖开采、加工、供应和采购等不同角色。</p>
    <div class="reference-grid">${[...new Set(chains.flatMap(c=>c.groups[0]))].map(n=>external(n+' · '+materials[n].companies[0],firmRefs[n])).join('')}</div></section>`
}
function search(q=''){
  openDialog('全局搜索',`<label class="lookup">${ic('Search',19)}<input autocomplete="off" id="query" value="${esc(q)}" placeholder="输入材料、公司、行业或细分领域" aria-label="全局搜索"></label><div id="matches"></div>`,'search-dialog')
  $('#query').focus();$('#query').select()
  matches(q)
}
function matches(q){
  const query=q.trim().toLowerCase()
  const rows=[]
  for(const c of chains){
    if(!query||[c.name,c.industry].some(s=>s.includes(query)))rows.push([c,null,c.industry])
    if(query)for(const name of c.nodes){
      const co=materials[name].companies.filter(s=>directory.find(s,query))
      if(co.length||name.toLowerCase().includes(query))rows.push([c,name,co.join('、')])
    }
  }
  $('#matches').innerHTML=`<div class="search-hint">${query?'搜索结果 · '+rows.length:'浏览所有产业链'}</div>`+rows.map(([c,n,company])=>`<button data-chain="${c.name}" data-select="${n||''}">
   ${n?sample(n):ic(industries[c.index].icon,22)}<b>${n||c.name}</b><span>${[company,n?c.name:''].filter(Boolean).join(' · ')}</span>${ic('ArrowRight',16)}</button>`).join('')
  if(query){
    const names=[...companies(allNames)].filter(n=>directory.find(n,query))
    $('#matches').insertAdjacentHTML('beforeend',names.map(n=>directory.btn(n)).join(''))
  }
  if(query)$('#matches').insertAdjacentHTML('beforeend',hub.menu('catalog',q,'在行业目录中检索 “'+q+'”')+
    hub.allProducts().filter(n=>n.includes(query)).map(n=>hub.menu('world',n,'全球供需 · '+n)).join('')+
    Object.entries(data.trade.codes).filter(([hs,n])=>n.includes(query)||hs.includes(query)).map(([hs,n])=>hub.menu('trade',hs,'中国贸易 · '+n+' · '+hs)).join(''))
}
function exportFile(){
  const names=active===1?boardRows():visible()
  if(active===1&&priceMode){
    const table=[['材料','规格','统计期','元/吨','较上旬变化（元/吨）','涨跌幅（%）','原单位','原价','发布日期','最近成功检查','来源']]
    for(const n of names){
      const v=quotes[n],r=v.rows.at(-1)
      table.push([n,v.spec,timeLabel(v),r[1],r[5],r[4],v.originalUnit,r[1]/v.scale,v.published,v.success,v.url])
    }
    return downloadTable(table,'价格参考')
  }
  const table=[['行业','细分领域','材料','相关企业','企业参考','区域','统计时期','供应或产量','需求或消费','单位','供需差','供需关系','口径','数量来源','数量链接','下游路径及依据','统计口径','数据标记','供给侧指标','需求侧指标','发布日','最近成功检查','原始单位说明','消费来源','更新情况']]
  for(const n of names){
    const relevant=active===1?chains.filter(c=>c.nodes.includes(n)&&(!boardSector||c.industry===boardSector)):[chain]
    const v=currentItem(n),r=v?.rows.at(-1)
    for(const c of relevant){
      const paths=c.links.filter(l=>l.from===n&&(active===1||names.includes(l.to))).map(l=>l.verb+' → '+l.to+' '+refs[l.ref][1])
      table.push([c.industry,c.name,n,materials[n].companies.join('、'),firmRefs[n],v?.area,v?timeLabel(v):'',r?.[1],r?.[2],v?.unit,v?.compare&&r[2]!=null?diff(r[1],r[2]):'',status(v),v?.note,v?.title,v?.url,paths.join(' | '),v&&kinds[v.kind],v&&phase(v),...(v?measure(v).slice(0,2):['','']),v?.published,v?.success,v&&original(v),v?.demandUrl,v&&age(v)])
    }
  }
  downloadTable(table,active===1?'供需看板':chain.name+'产业链')
}
function downloadTable(table,title){
  const csv=table.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n')
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'}))
  link.download=title+'.csv'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),8000)
}
function filterPanel(){
  openDialog('图谱筛选',`<div class="switches">
    <label><input type="checkbox" id="related" ${restricted?'checked':''}>只显示与「${selected}」相关的上下游路径</label>
    <label><input type="checkbox" id="cos" ${showCompanies?'checked':''}>显示相关企业</label>
    <label>关注节点<select id="focus">${chain.nodes.map(n=>`<option ${selected===n?'selected':''}>${n}</option>`).join('')}</select></label></div>
    <div class="form-actions"><button class="btn" data-act="reset">重置</button><button class="btn blue-btn" data-act="apply">应用筛选</button></div>`)
  $('#focus').onchange=()=>{$('#related').parentNode.lastChild.textContent='只显示与「'+$('#focus').value+'」相关的上下游路径'}
}
async function requestRefresh(){
  if(data.hosted){location.reload();return}
  try{
    const res=await fetch('/api/refresh',{method:'POST',headers:{'X-Chain-Request':'refresh'}})
    const result=await res.json()
    if(!res.ok)return tell(result.error)
    tell('已开始检查各数据源，期间可继续浏览')
    data.running=true;health();if(active===2)renderSources()
  }catch{tell('更新服务暂不可用')}
}
function resize(){
  if(active===0&&view==='graph'){hideTip();draw()}
}
const actions={
  close:closeDialog,home:()=>switchChain(chains[0].name),menu:()=>document.body.classList.toggle('menu-open'),
  collapse:()=>{if(innerWidth<=950)return actions.menu();document.body.classList.toggle('collapsed');resize()},
  search:()=>search(),sources:()=>navigate(2),refresh:requestRefresh,
  help:()=>openDialog('使用说明',`<h3>浏览 ${industries.length} 个行业 · ${chains.length} 条产业链</h3><p>在左侧展开行业或按 / 搜索材料和企业。选择材料后，蓝色箭头显示其上游来源与下游用途。悬浮节点和路径可查看来源，点击材料可切换供需摘要。双击或点「查看详情」可查看历史数据。</p><h3>如何看供需</h3><p>供需差为同一来源、同一时期与单位下的供应减需求。国内产量与消费之差未计进出口和库存，不能直接推断市场短缺。缺失值显示为横线，周期与统计区域以节点为准。</p><h3>数据范围</h3><p>本图收录有公开依据的典型材料流向。路径可能合并中间工序，箭头粗细不表示交易量。企业出现于同一链条不证明有直接交易。缩略图是材料示意。</p><button class="btn" data-act="sources">查看全部数据源 ${ic('ArrowRight',16)}</button>`),
  about:()=>openDialog(chain.name+'产业链',`<p>${chain.industry} · ${chain.stages.join(' → ')}</p><p>展示主要加工与应用路径，省略部分辅材和工序。企业为该环节的参与者示例。可悬浮或点按箭头核对路径依据。</p><h3>参考资料</h3><div class="references">${refLinks([...chain.sources,...chain.links.map(e=>e.ref)])}</div>`),
  graph:()=>{view='graph';renderMap()},list:()=>{view='list';renderMap()},
  minus:()=>changeZoom(zoom-.1),plus:()=>changeZoom(zoom+.1),fit:()=>{changeZoom(1);$('.viewport').scrollTo(0,0)},
  full:()=>{full=!full;document.body.classList.toggle('fullscreen',full);renderMap()},
  filter:filterPanel,export:exportFile,
  reset:()=>{restricted=false;showCompanies=true;selected=chain.focus;closeDialog();renderMap()},
  apply:()=>{showCompanies=$('#cos').checked;restricted=$('#related').checked;selected=$('#focus').value;closeDialog();renderMap()},
}
document.addEventListener('click',e=>{
  if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog();return}
  if(e.target.closest('a'))return
  const el=e.target.closest('button,[data-row],[data-link],[data-act]')
  if(!el)return
  const d=el.dataset
  if(d.act)return actions[d.act]?.()
  if(d.mode){
    if(d.mode!=='reset')priceMode=d.mode==='price'
    for(const key of Object.keys(filters))filters[key]=''
    boardText=boardFilter=boardSector=sortKey=''
    return navigate(1)
  }
  if(d.tab!=null)return navigate(+d.tab)
  if(d.sector!=null){
    const i=+d.sector
    if(document.body.classList.contains('collapsed')){document.body.classList.remove('collapsed');expanded.add(i);resize()}
    else expanded.has(i)?expanded.delete(i):expanded.add(i)
    sidebar()
    const entry=$('[data-sector="'+i+'"]')
    if(expanded.has(i)&&entry.nextElementSibling?.classList.contains('sub'))entry.nextElementSibling.scrollIntoView({block:'nearest'})
    return
  }
  if(d.chain)return switchChain(d.chain,d.select)
  if(d.company)return search(d.company)
  if(d.series!=null){
    const v=groups[d.product][+d.series]
    return detail(d.product,candidates([v],{period:d.period,price:v.kind==='price'})[0])
  }
  if(d.detail||d.row)return detail(d.detail||d.row)
  if(d.node){hideTip();return pick(d.node)}
  if(d.link!=null){
    const l=chain.links[d.link]
    return openDialog('供应路径',`<h2>${l.from} → ${l.to}</h2><p>${l.verb} · ${cases[l.ref]||'箭头表示材料加工或使用关系，未核实具体采购合同与交易量。'}</p><div class="references">${refLinks([l.ref])}</div><div class="form-actions"><button class="btn" data-detail="${l.from}">${l.from}</button><button class="btn" data-detail="${l.to}">${l.to}</button></div>`)
  }
  if(d.sort){sortDir=sortKey===d.sort?-sortDir:1;sortKey=d.sort;updateBoard()}
})
document.addEventListener('dblclick',e=>{const node=e.target.closest('[data-node]');if(node)detail(node.dataset.node)})
document.addEventListener('input',e=>{
  const el=e.target
  if(el.id==='query')matches(el.value)
  if(el.dataset.filter){filters[el.dataset.filter]=el.value;updateBoard()}
  if(el.id==='board-search'){boardText=el.value;updateBoard()}
  if(el.id==='condition'){boardFilter=el.value;updateBoard()}
  if(el.id==='sector'){boardSector=el.value;updateBoard()}
})
document.addEventListener('keydown',e=>{
  if(modal.open){if(e.key==='Enter'&&e.target.id==='query')$('#matches button')?.click();return}
  if(e.key==='Escape'){if(full)actions.full();hideTip();document.body.classList.remove('menu-open')}
  if(e.target.matches('input,select'))return
  if(e.key==='/'||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k')){e.preventDefault();search()}
  if(e.key==='Enter'&&e.target.matches('[data-link]'))e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))
})
const hoverable='[data-node],[data-link],[data-row],[data-stat],[data-evidence]'
document.addEventListener('pointerover',e=>{
  if(e.pointerType==='touch'||modal.open||drag)return
  if(e.target.closest('#tip')){clearTimeout(hoverTimer);return}
  const el=e.target.closest(hoverable)
  if(!el||el.contains(e.relatedTarget))return
  clearTimeout(hoverTimer)
  hoverTimer=setTimeout(()=>showTip(el,e),el.dataset.row?350:180)
})
document.addEventListener('pointerout',e=>{
  const el=e.target.closest(hoverable+',#tip')
  if(!el||el.contains(e.relatedTarget))return
  clearTimeout(hoverTimer)
  hoverTimer=setTimeout(hideTip,150)
})
document.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='mouse'||e.button||!e.target.closest('.viewport')||e.target.closest('button,[data-link]'))return
  const vp=$('.viewport')
  drag={x:e.clientX,y:e.clientY,sx:vp.scrollLeft,sy:vp.scrollTop,vp}
  vp.setPointerCapture(e.pointerId);hideTip()
})
document.addEventListener('pointermove',e=>{
  if(drag)drag.vp.scrollTo(drag.sx+drag.x-e.clientX,drag.sy+drag.y-e.clientY)
})
for(const ev of ['pointerup','pointercancel'])document.addEventListener(ev,()=>drag=null)
document.addEventListener('scroll',()=>{if($('#tip').classList.contains('visible'))hideTip()},true)
window.addEventListener('resize',resize)
async function read(){
  const res=await api('data')
  if(!res.ok)throw Error('暂时无法读取数据')
  data=await res.json()
  groups=seriesByName(data.feeds)
  stats=selectSeries(groups)
  quotes=selectSeries(groups,{price:true})
  health()
}
async function poll(){
  try{
    const next=await (await api('status')).json()
    if(next.revision!==data.revision||next.running!==data.running){
      const was=data.running
      await read()
      if(active===3){if(!data.running)void hub.mount()}
      else if(active===2)renderSources()
      else if(active===1)updateBoard()
      else if(active===0&&view==='list')renderMap()
      else if(active===0)summary()
      if(was&&!data.running)tell('检查完成，详情见数据来源页')
    }
    else if($('#health strong').textContent==='与本地服务断开')health()
  }catch{ $('#health strong').textContent='与本地服务断开' }
  setTimeout(poll,data.running?3000:30000)
}
$$('[data-icon]').forEach(el=>el.innerHTML=ic(el.dataset.icon,el.dataset.icon==='Search'?17:19))
function openLocation(){
  const page=location.hash.slice(1)
  if(/^catalog\/\d{4}$/.test(page))navigate(3,'catalog',page.slice(-4))
  else if(page==='prices'||page==='board'){priceMode=page==='prices';navigate(1)}
  else if(page==='sources')navigate(2)
  else if(page==='companies')navigate(4)
  else if(Object.hasOwn(pages,page))navigate(3,page)
  else navigate(0)
}
window.addEventListener('hashchange',openLocation)
void directory.get().catch(()=>tell('企业档案未加载，可通过企业档案页重试'))
try{await read();openLocation();poll()}catch(err){$main.textContent='读取失败，请刷新后重试。';console.error(err)}

