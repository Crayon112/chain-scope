import {chains} from './catalog.js'
import {routes} from './routes.js'
import {hierarchy,gbURL,illustrations} from './mapping.js'
export const api=path=>fetch('./api/'+path+(document.documentElement.hasAttribute('data-pages')?'.json':''),{cache:'no-store'})
export const pages={catalog:'行业目录',flows:'投入产出',world:'全球供需',trade:'中国贸易'}
const keys=Object.keys(pages)
const fmt=v=>v==null?'—':v.toLocaleString('zh-CN',{maximumFractionDigits:4})
const dates=s=>s?new Date(s).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'尚未检查'
const weight=v=>v==null?'—':(v/1000).toLocaleString('zh-CN',{maximumFractionDigits:6})
const total=x=>x.find(r=>!r[0])
const cn=(a,b)=>a.localeCompare(b,'zh-CN')
const match=(text,q)=>text.toLowerCase().includes(q.trim().toLowerCase())
import {worldUnits,chinaYear} from './units.js'
const aliasHS={锂电池:'850760',电动汽车:'870380',钢轨:null,原铝:'7601',轮胎:'4011',一次性注射器:'901831',原盐:'2501',铅酸电池:'850710',变压器:'8504',冰箱:'8418',风电机组:'850231',工业电机:'8501',光伏组件:'854143',货船:'8901',废铝罐:'7602',水产饲料:null}
export function createHub({ic,esc,external,main,readData,go,tell}){
  const s={page:'catalog',q:'',sector:'',gap:'',io:8,product:'大豆',year:'',region:'',area:'',sort:1,hs:'283691',partner:''}
  let io,classes,sections,global,trade,version=0,exportRows=[],outName,globalVersion,tradeVersion
  const data=()=>readData()
  let paths,examples,lanes
  const commodityHS=name=>aliasHS[name]||Object.keys(data().trade.codes).find(k=>data().trade.codes[k]===name)
  const allProducts=()=>Object.values(data().world).flatMap(x=>x.names)
  const menu=(key,id='',label=pages[key])=>`<button class="hub-link" data-hub="${key}" data-value="${esc(id)}">${esc(label)} ${ic('ArrowUpRight',14)}</button>`
  const graphLinks=name=>chains.filter(c=>c.nodes.includes(name)).map(c=>chainBtn(c.name,name)).join('')
  const chainBtn=(name,n='')=>`<button class="hub-link" data-chain="${esc(name)}" data-select="${esc(n)}">${ic('Workflow',14)}${esc(name)}</button>`
  function links(name){
    const hs=commodityHS(name)
    return (allProducts().includes(name)?menu('world',name):'')+(hs?menu('trade',hs,'中国贸易 · HS '+hs):'')
  }
  const option=(v,label,cur)=>`<option value="${esc(v)}" ${String(v)===String(cur)?'selected':''}>${esc(label)}</option>`
  const select=(key,items,label)=>`<label>${label}<select data-field="${key}" aria-label="${label}">${items.map(([k,t])=>option(k,t,s[key])).join('')}</select></label>`
  const search=(key,ph)=>`<label class="hub-search">${ic('Search',16)}<input data-query="${key}" type="search" value="${esc(s[key])}" aria-label="${ph}" placeholder="${ph}"></label>`
  const source=(title,info,publisher,url)=>`data-evidence="${esc(title)}" data-info="${esc(info)}" data-publisher="${esc(publisher)}" data-url="${esc(url)}"`
  const card=(label,value,note,attrs='')=>`<div class="hub-stat" ${attrs}><small>${label}</small><strong>${value}</strong><small>${note}</small></div>`
  const panel=(title,detail,body,action='')=>`<section class="hub-card"><div class="hub-head"><div><h2>${title}</h2><p>${detail}</p></div>${action}</div>${body}</section>`
  const table=(cols,body)=>`<div class="hub-table"><table><thead><tr>${cols.map(c=>`<th>${c}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>${body?'':'<p class="empty">当前筛选下没有记录</p>'}</div>`
  const fetchJSON=async path=>{const r=await api(path);if(!r.ok)throw Error('读取失败 '+path);return r.json()}
  async function mount(page=s.page,value=''){
    const current=++version
    if(!keys.includes(page))page='catalog'
    s.page=page
    if(value!==''){
      if(page==='flows')s.io=Number(value)
      if(page==='catalog')Object.assign(s,{q:value,sector:'',gap:''})
      if(page==='world')Object.assign(s,{product:value,area:'',year:'',region:'',sort:1})
      if(page==='trade')Object.assign(s,{hs:value,partner:''})
    }
    history.replaceState(null,'','#'+page)
    document.title='链观 · '+pages[page]
    main.innerHTML=`<div class="hub"><div class="hub-top"><div class="hub-nav">${keys.map((k,i)=>`<button data-hub="${k}" class="${k===page?'current':''}">${ic(['Layers','Network','Globe','Route'][i],16)}${pages[k]}</button>`).join('')}</div><button class="btn" data-export-hub disabled>${ic('Download',16)}<span>导出 CSV</span></button></div><div id="hub-body"><p class="loading">正在读取${pages[page]}…</p></div></div>`
    try{
      if(page==='catalog'||page==='flows'){
        io??=await fetchJSON('china-io')
        classes??=await fetchJSON('industries')
        sections??=hierarchy(classes)
        if(page==='catalog'){
          paths??=await fetchJSON('paths')
          examples??=await fetchJSON('examples')
          lanes=routes({paths,examples,classes,feeds:data().feeds,esc,ic,source,external,chainBtn,links})
        }
      }
      if(page==='world'&&globalVersion!==data().revision){
        const sets=await Promise.all(['usda','energy'].map(async key=>[key,await fetchJSON('world-'+key)]))
        global=Object.fromEntries(sets.flatMap(([id,f])=>Object.entries(f.items).map(([name,group])=>[name,{...group,id,url:f.url,hash:f.hash}])))
        globalVersion=data().revision
      }
      if(page==='trade'&&tradeVersion!==data().revision){trade=await fetchJSON('trade');tradeVersion=data().revision}
      if(current!==version||!main.querySelector('#hub-body'))return
      render()
      if(page==='catalog'&&/^\d{4}$/.test(value))main.querySelector('[data-lane="'+value+'"]')?.click()
    }catch(err){
      console.error(err)
      if(current===version&&main.querySelector('#hub-body'))main.querySelector('#hub-body').innerHTML='<p class="empty">读取失败，请重新选择此页重试。</p>'
    }
  }
  function render(){
    const root=main.querySelector('#hub-body')
    if(!root)return
    root.innerHTML=({catalog,flows,world,commerce})[s.page==='trade'?'commerce':s.page]()
    main.querySelector('[data-export-hub]').disabled=exportRows.length<=1
  }
  function catalog(){
    if(location.hash.startsWith('#catalog/'))history.replaceState(null,'','#catalog')
    const divisions=sections.flatMap(a=>a.children),linked=divisions.filter(d=>d.links.length).length
    const stats=Object.values(data().world)
    const controls=select('sector',[['','全部门类'],...sections.map(k=>[k.code,k.code+' '+k.name])],'门类')+
      select('gap',[['','全部小类'],['yes','有重点图谱'],['no','仅有参考路径']],'小类')+search('q','搜索行业、代码、投入或产品')
    const boxes=card('行业分类',fmt(classes.filter(a=>a[0].length===4).length)+' 小类',sections.length+' 门类 · '+divisions.length+' 大类 · '+classes.filter(a=>a[0].length===3).length+' 中类',source('国民经济行业分类','GB/T 4754—2017，按第 1 号修改单修订。','国家统计局',gbURL))+
      card('材料图谱',chains.length+' 条',linked+' 个大类 · '+Object.keys(illustrations).length+' 个小类有重点图谱')+
      card('跨国供需',allProducts().length+' 个品种及指标',fmt(stats.reduce((n,f)=>n+f.count,0))+' 条年度记录')+
      card('中国贸易',data().trade.available.length+' 个 HS 编码','按商品查询进口来源和出口去向')
    const result=[]
    outName='行业分类'
    exportRows=[['门类','大类','中类','小类代码','小类','小类示例','大类关联图谱','参考投入产出部门','分类来源','分类举例','上游节点','用途示例','下游示例','相关企业','节点供需','节点与路径来源','适用范围','分类注释','相关采购记录','采购记录来源']]
    const matches=n=>match(n.code+' '+n.name,s.q)
    for(const a of sections){
      if(s.sector&&a.code!==s.sector)continue
      const rows=[]
      for(const d of a.children){
        const all=matches(a)||matches(d)
        const sub=d.children.map(g=>{
          const leaves=g.children.filter(c=>(!s.gap||Boolean(illustrations[c.code])===(s.gap==='yes'))&&(all||matches(g)||matches(c)||match(lanes.keywords(c.code),s.q)))
          for(const c of leaves)exportRows.push([a.code+a.name,d.code+d.name,g.code+g.name,c.code,c.name,illustrations[c.code]||'',d.links.join('、'),io.labels[d.io]||'',gbURL,...lanes.fields(c.code)])
          if(!leaves.length)return ''
          return `<div class="gb-group"><b>${g.code}　${esc(g.name)}</b><div>${leaves.map(c=>`<span ${source(c.code+' '+c.name,a.name+' › '+d.name+' › '+g.name,'国家统计局 · 分类注释',gbURL)}><button class="lane-toggle" data-lane="${c.code}" aria-expanded="false"><em>${c.code}</em>${esc(c.name)} <i>路径 ${ic('ChevronRight',12)}</i></button> ${illustrations[c.code]?chainBtn(illustrations[c.code]):''}</span>`).join('')}</div></div>`
        }).join('')
        if(!sub)continue
        rows.push(`<article class="division"><details ${s.q?'open':''}><summary>${ic('ChevronRight',15)}<em>${d.code}</em> ${esc(d.name)} <small>${d.children.length} 中类</small></summary>${sub}</details><div class="hub-tags">${d.links.map(n=>chainBtn(n)).join('')||'<small>图谱待补充</small>'}${d.io===-1?'<small>无对应国内部门</small>':menu('flows',d.io,'参考 · '+io.short[d.io])}</div></article>`)
      }
      if(rows.length)result.push(`<section class="hub-card gb"><h2><b>${a.code}</b>${esc(a.name)} <small>${rows.length} 大类</small></h2>${rows.join('')}</section>`)
    }
    return `<div class="hub-stats">${boxes}</div><div class="hub-filter">${controls}<small>匹配 ${fmt(exportRows.length-1)} 个小类</small></div><p class="hub-note">${external('国家统计局 · 行业分类',gbURL)}　全部 ${fmt(Object.keys(paths).length)} 个小类可展开参考路径。点击小类查看上游、企业及用途推定，重点图谱另列。投入产出金额仅适用于合并部门。</p>${result.join('')||'<p class="empty">无匹配项，请调整分类或关键词。</p>'}`
  }
  function flows(){
    const n=s.io
    const label=io.labels[n]
    const title=(i,j)=>io.short[i]+' → '+io.short[j]
    const fact=(i,j)=>source(title(i,j),'2023 年中间使用额 '+fmt(io.matrix[i][j])+' 亿元。'+(i===j?'含本部门内部投入。':'')+'点击切换所选部门。',io.title+' · 表 3-21',io.url)
    const stat=(l,v,sub,link)=>card(l,fmt(v),sub,source(label+' · '+l,'2023 年 · '+fmt(v)+' 亿元',io.title,link))
    const stats=stat('上游投入',io.used[n],'从各部门购入的中间投入',io.url)+stat('下游使用',io.supplied[n],'向各部门提供的中间产品和服务',io.finalUrl)+stat('最终使用',io.final[n],'含消费、资本形成及出口',io.finalUrl)+stat('总产出',io.output[n],'国内生产的全部产出',io.finalUrl)
    const chooser=select('io',io.labels.map((label,i)=>[i,label]),'中心部门')
    const rank=up=>{
      const rows=io.short.map((name,k)=>({name,k,v:up?io.matrix[k][n]:io.matrix[n][k]})).sort((a,b)=>b.v-a.v)
      return panel(up?'上游投入':'下游使用',up?'哪些部门向「'+io.short[n]+'」供给':'「'+io.short[n]+'」向哪些部门供给',`<div class="hub-rank">${rows.map(({name,k,v})=>`<button data-hub="flows" data-value="${k}" ${up?fact(k,n):fact(n,k)}><span>${name}${k===n?' · 内部':''}</span><i><b style="width:${100*v/rows[0].v}%"></b></i><strong>${fmt(v)}</strong></button>`).join('')}</div>`)
    }
    outName='中国投入产出-'+io.year
    exportRows=[['供给部门','使用部门','年度','中间使用额（亿元）','来源'],...io.matrix.flatMap((row,i)=>row.map((v,j)=>[io.labels[i],io.labels[j],io.year,v,io.url]))]
    const max=Math.max(...io.matrix.flat())
    const grid=`<div class="io-wrap"><div class="io-matrix"><b>供给 ↓　使用 →</b>${io.short.map((v,i)=>`<span title="${v}">${i+1}</span>`).join('')}${io.matrix.map((row,i)=>`<span>${i+1}　${io.short[i]}</span>${row.map((v,j)=>`<button aria-label="${title(i,j)} ${fmt(v)} 亿元" data-hub="flows" data-value="${j}" ${fact(i,j)} class="${i===n||j===n?'cross':''}" style="background:rgba(31,101,222,${v===0?0:0.09+0.91*Math.pow(v/max,.33)})"></button>`).join('')}`).join('')}</div></div>`
    return `<div class="hub-filter">${chooser}<small>中国 · ${io.year} 年 · 单位为亿元</small>${external('中间投入表',io.url)} ${external('最终使用表',io.finalUrl)}</div><div class="hub-stats">${stats}</div><p class="hub-note">${label}　·　含部门内部交易。点击条形切换中心部门。金额为合并部门统计，无法据此推算企业采购额和材料吨数。</p><div class="hub-pair">${rank(true)}${rank(false)}</div>${panel('20 部门投入产出矩阵','行表示供给部门，列号与行号对应。颜色越深，金额越高。悬浮显示原表金额，点击进入使用部门。',grid)}`
  }
  function world(){
    if(!global[s.product])s.product=Object.keys(global)[0]
    const group=worldUnits(global[s.product]),ag=group.id==='usda',publisher=ag?'USDA · PSD':'Our World in Data · Energy'
    const feed=data().feeds[group.id]
    const years=Array.from(new Set(Object.values(group.markets).flatMap(m=>m.rows.map(row=>row[0])))).sort((a,b)=>b-a)
    if(!years.includes(+s.year))s.year=String(years.find(y=>y<=chinaYear())??years[0])
    const use=group.use||(s.product==='电力'?'电力需求':'国内消费量')
    const unit=group.unit
    const vintage=y=>ag&&+y>=chinaYear()?y+'（可能为预测）':y
    const paired=(m,y)=>m.grapherYears?.includes(+y)
    const origin=(m,y)=>paired(m,y)?group.productionURL:group.url
    const lst=Object.entries(group.markets).map(([code,m])=>({code,...m,row:m.rows.find(r=>r[0]===+s.year)})).filter(m=>m.row)
    const rows=lst.filter(m=>match([m.name,m.code].join(' '),s.region)).sort((a,b)=>(b.row[s.sort]??-Infinity)-(a.row[s.sort]??-Infinity)||cn(a.name,b.name))
    const productList=Object.keys(global).sort(cn)
    const fields=['产量',use,...(ag?['进口量','出口量']:[])]
    const chooser=select('product',productList.map(n=>[n,n]),'品种')+select('year',years.map(y=>[y,vintage(y)]),ag?'市场年度':'年份')+select('sort',fields.map((n,i)=>[i+1,n+'降序']),'排序')+search('region','搜索国家或地区')
    const note=ag?'市场年度以起始年标注，最近年度可能为预测。'+(group.use==='鲜食消费量'?'鲜食消费不含加工等用途。':group.use==='总消耗量'?'总消耗量含非食用消耗。':'')+'产消差未计进出口和库存。':'发电或能源产量与消费的统计范围可能不同。分电源指标仅提供发电量。'
    const info=`${note} ${group.originalUnit?'原表单位 '+group.originalUnit+'，统一换算为 '+unit+'。':''}汇总地区可能重叠，不可相加。空值显示为横线。`
    const evidence=(m,y)=>source(m.name+' · '+s.product+' · '+vintage(y),unit+' · '+group.description+'。'+info,publisher,origin(m,y))+
      (paired(m,y)?' data-demand="'+esc(group.consumptionURL)+'"':'')
    const cell=(v,index,max)=>`<td class="num"><div class="hub-meter" style="--pct:${!max||v==null?0:Math.max(0,v/max*100)}%;--color:${index===1?'#e2edff':'#def5f0'}">${fmt(v)}</div></td>`
    const comparable=ag&&!group.use
    const diff=r=>r[1]!=null&&r[2]!=null&&r[2]>=0?Math.round((r[1]-r[2])*1e5)/1e5:null
    const rel=r=>comparable?`<td class="num">${fmt(diff(r))}</td>`:''
    const cols=[...fields,...(comparable?['产消差']:[])]
    const maximum=markets=>Math.max(0,...markets.flatMap(row=>row.slice(1,3)))
    const numeric=(r,max)=>cell(r[1],1,max)+(r[2]<0?'<td title="来源为负值，暂不用于比较">原表负值 '+fmt(r[2])+'</td>':cell(r[2],2,max))+(ag?`<td>${fmt(r[3])}</td><td>${fmt(r[4])}</td>`:'')+rel(r)
    const max=maximum(rows.map(m=>m.row))
    const head=['市场',...cols]
    const body=rows.map(m=>`<tr ${evidence(m,s.year)} class="${s.area===m.code?'is-area':''}"><td><button class="hub-name" data-area="${esc(m.code)}">${esc(m.name)}${ic('ChartSpline',15)}</button>${m.aggregate?' <small>汇总</small>':''}</td>${numeric(m.row,max)}</tr>`).join('')
    const current=group.markets[s.area]
    const history=current&&s.area?panel(esc(current.name)+' · '+esc(s.product),'历史序列 · '+esc(unit),table(['年度',...cols],current.rows.slice().reverse().map(r=>`<tr ${evidence(current,r[0])}><td>${vintage(r[0])}</td>${numeric(r,maximum(current.rows))}</tr>`).join('')),'<button class="btn" data-area="">收起</button>'):''
    outName=s.product+'-'+s.year+'-全球供需'
    exportRows=[['品种','原字段','单位','年度','地区代码或原名',...head,'说明','产量来源','消费来源'],...rows.map(m=>[s.product,group.description,unit,s.year,m.code,m.name,...m.row.slice(1,ag?5:3),...(comparable?[diff(m.row)]:[]),info,origin(m,s.year),paired(m,s.year)?group.consumptionURL:group.url])]
    const newer=group.fossilHash&&data().feeds.fossils
    const extra=newer?' '+external('分品种产量',group.productionURL)+' '+external('消费量',group.consumptionURL):''
    const hs=commodityHS(s.product)
    return `<div class="hub-filter">${chooser}</div><div class="hub-tags">${graphLinks(s.product)}${hs?menu('trade',hs,'中国贸易 · HS '+hs):''}</div>${history}${panel(esc(s.product)+' · '+vintage(s.year)+' <small>'+rows.length+' 条地区记录 · '+esc(unit)+'</small>',esc(group.description)+'　·　点击市场名称查看历年数据。',table(head,body),external(publisher,group.url)+extra)}<p class="hub-note">${info} 最近成功检查 ${dates(feed.success)}（北京时间）。${newer?'能源分品种表 '+dates(newer.success)+'。':''}${feed.failure||feed.hash!==group.hash||newer&&(newer.failure||newer.hash!==group.fossilHash)?'最近检查异常或数据正在更新，请核对来源。':''}</p>`
  }
  function commerce(){
    const list=Object.keys(trade.items).sort((a,b)=>cn(trade.codes[a],trade.codes[b]))
    if(!list.length)return '<p class="empty">尚未取得进出口数据，等待首轮核验。</p>'
    if(!trade.items[s.hs])s.hs=list[0]
    const item=trade.items[s.hs], label=item.name
    const publisher='联合国 Comtrade · HS '+s.hs
    const evidence=(dir,name,r)=>source(name+' · 中国'+dir+' · '+label,item.year+' 年 · '+fmt(r[1])+' 美元 · 净重 '+weight(r[2])+' 吨'+(r[3]?'（估算）':'')+'。'+(trade.hs[s.hs]||''),publisher,item.url)
    const chooser=select('hs',list.map(v=>[v,trade.codes[v]+' · '+v]),'商品')+search('partner','按贸易伙伴或代码筛选')
    const bars=[]
    outName='中国贸易-'+s.hs+'-'+item.year
    exportRows=[['商品','HS','官方描述','年份','方向','伙伴代码','伙伴','美元','净重（千克）','净重是否估算','来源']]
    const figures=['M','X'].map((k,i)=>{
      const dir=i?'出口':'进口'
      const offers=item.flows[k],sum=total(offers)
      const name=r=>trade.partners[r[0]]||String(r[0])
      const rows=offers.filter(r=>r[0]&&match(name(r)+' '+r[0],s.partner))
      const a=sum?evidence(dir,'世界合计',sum):''
      const details=rows.map(r=>{
        exportRows.push([label,s.hs,trade.hs[s.hs],item.year,dir,r[0],name(r),r[1],r[2],r[2]==null?'':r[3]?'是':'否',item.url])
        const pct=sum?.[1]>0?100*r[1]/sum[1]:null
        return `<tr ${evidence(dir,name(r),r)}><td>${esc(name(r))}</td><td class="num">${fmt(r[1])}</td><td class="num">${weight(r[2])}${r[3]&&r[2]!=null?' *':''}</td><td class="num"><div class="hub-meter" style="--pct:${pct||0}%;--color:${i?'#def5f0':'#e2edff'}">${pct==null?'—':pct.toFixed(2)+'%'}</div></td></tr>`
      }).join('')
      bars.push(panel(i?'出口去向':'进口来源',rows.length+' 条伙伴记录 · 美元 / 吨',sum?table(['伙伴','金额','净重','金额占比'],details):'<p class="empty">来源未返回该方向的世界合计。</p>'))
      return card(dir+'金额（美元）',fmt(sum?.[1]),'世界合计',a)+card(dir+'净重（吨）',weight(sum?.[2]),sum?.[2]==null?'未披露或无记录':sum[3]?'估算净重':'来源报告净重',a)
    }).join('')
    return `<div class="hub-filter">${chooser}${external('Comtrade · 查看原始记录',item.url)}</div><div class="hub-tags">${graphLinks(label)}${allProducts().includes(label)?menu('world',label):''}</div><div class="hub-stats">${figures}</div><p class="hub-note"><b>中国 · ${item.year} 年 · HS ${s.hs}</b>　${esc(trade.hs[s.hs])}<br>按海关商品范围统计，可能包含多种材料或制品。贸易流量不能代表国内产量或需求。* 为估算净重，未报告或净重为零时显示横线。金额占比分母为该方向的世界合计。<br>上次核验 ${dates(item.checked)}（北京时间） · ${trade.errors[s.hs]?'本轮检查失败，保留上次有效记录。':trade.collecting?'正在分批检查':'已缓存'} · CSV 导出当前筛选的伙伴明细。</p><div class="hub-pair">${bars.join('')}</div>`
  }
  function download(){
    const csv=exportRows.map(row=>row.map(x=>{
      const value=String(x??'')
      return '"'+(typeof x==='string'&&/^[\t\r\n =+@-]/.test(value)?"'":'')+value.replaceAll('"','""')+'"'
    }).join(',')).join('\r\n')
    const el=document.createElement('a')
    el.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}))
    el.download=outName+'.csv';el.click();setTimeout(()=>URL.revokeObjectURL(el.href),2000)
    tell('已导出 '+(exportRows.length-1)+' 条记录')
  }
  main.addEventListener('change',e=>{
    const key=e.target.dataset.field
    if(!key)return
    s[key]=key==='io'||key==='sort'?+e.target.value:e.target.value
    if(key==='product')Object.assign(s,{area:'',year:'',sort:1,region:''})
    if(key==='hs')s.partner=''
    render()
  })
  main.addEventListener('input',e=>{
    const k=e.target.dataset.query
    if(!k||e.isComposing)return
    const pos=e.target.selectionStart
    s[k]=e.target.value
    if(k==='region')s.area=''
    render()
    const field=main.querySelector('[data-query]')
    field.focus({preventScroll:true});field.setSelectionRange(pos,pos)
  })
  document.addEventListener('click',e=>{
    const lane=e.target.closest('[data-lane],[data-hide-lane]')
    if(lane){
      const group=lane.closest('.gb-group')
      const open=group.querySelector('[aria-expanded=true]')
      group.querySelector('.lane')?.remove()
      open?.setAttribute('aria-expanded','false')
      if(lane.dataset.lane&&lane!==open){
        const panel=document.createElement('section')
        panel.className='lane'
        panel.innerHTML=lanes.render(lane.dataset.lane)
        lane.setAttribute('aria-expanded','true')
        group.append(panel)
        history.replaceState(null,'','#catalog/'+lane.dataset.lane)
        panel.scrollIntoView({block:'nearest'})
      }else{
        history.replaceState(null,'','#catalog')
        open?.focus()
      }
      return
    }
    const btn=e.target.closest('[data-hub],[data-area],[data-export-hub]')
    if(!btn)return
    if(btn.dataset.hub)return go(btn.dataset.hub,btn.dataset.value)
    if('area' in btn.dataset){s.area=btn.dataset.area;render();window.scrollTo(0,0);return}
    download()
  })
  return {links,menu,mount,allProducts}
}
