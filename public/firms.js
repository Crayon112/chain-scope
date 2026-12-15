import {chains,materials} from './catalog.js'
import {api} from './hub.js'
const exchanges={SH:'上交所',SZ:'深交所',BJ:'北交所',HK:'港交所',NYSE:'纽交所',NASDAQ:'纳斯达克',TWSE:'台湾证交所',TPEX:'台湾柜买',TSE:'东京',LSE:'伦敦',ASX:'澳洲',XETRA:'德国',EPA:'巴黎',EBR:'布鲁塞尔',SGX:'新加坡',STO:'斯德哥尔摩',NZX:'新西兰',SIX:'瑞士',CPH:'哥本哈根',HEL:'赫尔辛基',B3:'巴西',BMV:'墨西哥',TADAWUL:'沙特',NSE:'印度',WSE:'华沙',OTC:'美国场外'}
export function quotes(stock,stocks={}){
  const [market,code]=stock.split(':')
  const checked=stocks[stock]
  return {ths:checked?.ths.url,msn:checked?.msn.url,label:(exchanges[market]||market)+' '+code,checked}
}
export function firms({main,esc,ic,external,openDialog,tell}){
  const map=new Map()
  for(const c of chains)for(const n of c.nodes)for(const name of materials[n].companies){
    if(!map.has(name))map.set(name,{name,roles:new Set(),chains:new Set()})
    const row=map.get(name);row.roles.add(n);row.chains.add(c)
  }
  let registry={},stocks={},links={},query='',filter='',visible=[],request,loaded=false
  const get=async()=>{
    if(loaded)return
    request??=Promise.all(['companies','audit'].map(async path=>{
      const r=await api(path)
      if(!r.ok)throw Error('读取失败')
      return r.json()
    }))
    try{
      const [directory,audit]=await request
      registry=directory
      stocks=audit.stocks
      links=audit.links
      loaded=true
    }catch(err){request=null;throw err}
  }
  const record=n=>registry[n]||{issuer:n,stocks:[]}
  const codes=n=>record(n).stocks.map(t=>quotes(t).label).join('、')
  const find=(n,q)=>[n,record(n).issuer,record(n).full,...record(n).stocks].some(t=>t?.toLowerCase().includes(q))
  const btn=(n,withCode=true)=>`<button class="firm" data-firm="${esc(n)}">${esc(n)}${withCode&&record(n).stocks.length?'<small>'+esc(record(n).stocks[0].split(':')[1])+'</small>':''} ${ic('ChevronRight',12)}</button>`
  const lookup=(n,term)=>external('检索'+term,'https://www.bing.com/search?q='+encodeURIComponent((record(n).full||n)+' '+term))
  const ref=c=>c.cninfo?'https://www.cninfo.com.cn/new/disclosure/stock?stockCode='+c.stocks[0].split(':')[1]+'&orgId='+encodeURIComponent(c.cninfo):null
  const unavailable=url=>!url||!['PDF 可读','页面可读'].includes(links[url]?.status)
  const statusOf=url=>url?(links[url]?.status||'未核实'):'未收录'
  const docLink=(label,url)=>{
    const result=links[url],note=statusOf(url)
    return '<div class="audit-doc">'+external(label,url)+'<small class="'+(unavailable(url)?'audit-warn':'audit-ok')+'" title="'+esc(result?.date||'')+'">'+esc(note)+'</small></div>'
  }
  function resources(n){
    const c=record(n)
    return '<div class="firm-urls">'+(c.web?docLink(c.webLabel||'官网',c.web):lookup(n,'官网'))+
      (c.report?docLink((c.year||'')+' '+(c.reportKind||'年报'),c.report):c.ir?external('财报入口',c.ir):lookup(n,'年报'))+'</div>'
  }
  const channel=(name,proof)=>{
    if(!proof?.url)return '<small class="audit-warn">'+name+' · '+esc(proof?.reason||'待核验')+'</small>'
    return '<span title="'+esc(proof.label+' · '+proof.date)+'">'+external(name,proof.url)+'</span>'
  }
  function tickers(c,full=false){
    return c.stocks.map(t=>{
      const {label,checked:v}=quotes(t,stocks)
      const proof=v?external(full?v.publisher:'代码依据',v.source):''
      return '<div class="ticker"><b>'+esc(label)+'</b>'+channel('同花顺',v?.ths)+channel('MSN',v?.msn)+proof+
      (full&&v?'<small class="audit-line">'+esc(v.name)+'<br>同花顺 '+esc(v.ths.label||v.ths.reason)+' · '+v.ths.date+'　MSN '+esc(v.msn.label||v.msn.reason)+' · '+v.msn.date+'</small>':'')+'</div>'
    }).join('')||'<small>'+esc(c.note||'暂无确认的股票代码')+'</small>'
  }
  async function profile(n){
    if(!map.has(n))return
    if(!loaded){try{await get()}catch{return tell('未能加载企业档案，请稍后重试')}}
    const c=record(n),item=map.get(n)
    const reference=ref(c)
    openDialog('企业与机构档案',`<div class="profile"><div class="co-logo">${ic('Building2',26)}</div><div><h2>${esc(n)}</h2><p>${esc(c.full||c.issuer)}</p></div></div>
      ${c.note&&c.stocks.length?'<p class="firm-notice">'+esc(c.note)+'</p>':''}
      <h3>证券信息</h3><div class="tickers">${tickers(c,true)}</div>
      ${c.stocks.length?'<p>按发行人及交易所核对代码。仅提供已匹配的个股链接，日期为页面核验日，不能用于判断是否正常交易。</p>':''}
      <h3>官方网站与报告</h3><div class="firm-docs">
      ${c.web?docLink((c.webLabel||'官网')+' · '+new URL(c.web).hostname,c.web):'官网待核实　'+lookup(n,'官网')}
      ${c.report?docLink(c.reportTitle||'年报原文',c.report):c.ir?external('披露与报告入口',c.ir):'未收录独立年报　'+lookup(n,'年报')}
      ${c.report&&c.ir&&c.ir!==c.report?external('更多年度披露',c.ir):''}
      ${reference?external('巨潮资讯 · 发行人公告',reference):''}${c.source?external('机构与业务资料',c.source):''}</div>
      <p>${[c.web,c.report].some(Boolean)?'链接检查于 '+[...new Set([c.web,c.report].map(u=>links[u]?.date).filter(Boolean))].join('、')+'。':''}年报按披露主体、财年标注，可能有更新版本。页面可读或 PDF 可读仅表示网络响应和文件类型通过检查。</p>
      <h3>相关材料与服务</h3><div class="tags">${[...item.roles].map(m=>`<button data-detail="${esc(m)}">${esc(m)}</button>`).join('')}</div>
      <h3>关联图谱</h3><div class="tags">${[...item.chains].map(c=>`<button data-chain="${c.name}" data-select="${c.nodes.find(n=>item.roles.has(n))}">${c.name} ${ic('ArrowRight',13)}</button>`).join('')}</div>`,'drawer')
  }
  function update(){
    const results=document.querySelector('#firm-list')
    if(!results)return
    const q=query.toLowerCase().trim()
    visible=[...map.values()].filter(({name:n,roles})=>{
      const c=record(n)
      if(filter==='linked'&&!c.stocks.length||filter==='unknown'&&c.stocks.length||filter==='missing'&&c.report||filter==='website'&&!unavailable(c.web)&&!c.webLabel)return false
      if(filter==='document'&&(!c.report||!unavailable(c.report)))return false
      if(['ths','msn'].includes(filter)&&!c.stocks.some(k=>!stocks[k]?.[filter]?.url))return false
      return find(n,q)||[...roles].some(r=>r.toLowerCase().includes(q))
    })
    document.querySelector('#firm-count').innerText='匹配 '+visible.length+' 条'
    results.innerHTML=visible.map(({name:n,roles})=>{
      const c=record(n)
      return `<tr><td>${btn(n,false)}<small>${esc(c.full||c.issuer)}</small>${c.stocks.length&&c.note?'<small>'+esc(c.note)+'</small>':''}</td><td>${tickers(c)}</td><td>${resources(n)}</td><td>${[...roles].map(t=>`<button data-detail="${esc(t)}">${esc(t)}</button>`).join('')}</td></tr>`
    }).join('')||'<tr><td colspan="4">没有匹配的档案</td></tr>'
  }
  async function render(){
    history.replaceState(null,'','#companies')
    main.innerHTML='<div id="firms" class="loading">正在读取企业档案…</div>'
    try{await get()}catch{if(document.querySelector('#firms'))main.innerHTML='<div class="empty">读取失败，请重新选择企业档案。</div>';return}
    if(!document.querySelector('#firms'))return
    const all=[...map.keys()].map(record)
    main.innerHTML=`<div class="titlebar"><div><h1>企业档案</h1><p>${all.length} 个企业、品牌与机构名称 · ${all.filter(c=>c.stocks.length).length} 个档案关联证券 · ${all.filter(c=>c.web).length} 个网站入口 · ${all.filter(c=>c.report).length} 个年度披露链接</p></div><button class="btn" data-firm-csv>${ic('Download',16)}导出</button></div>
      <div class="hub-filter"><label class="hub-search">${ic('Search',16)}<input type="search" id="firm-query" value="${esc(query)}" placeholder="名称、代码或材料" aria-label="搜索企业档案"></label>
      <label>筛选<select id="firm-filter">${Object.entries({'':'全部档案',linked:'关联证券',unknown:'无独立代码或待核实',missing:'未收录年度披露',website:'官网缺失或待复核',document:'年报访问待复核',ths:'同花顺未匹配',msn:'MSN 未匹配'}).map(([k,v])=>`<option value="${k}" ${filter===k?'selected':''}>${v}</option>`).join('')}</select></label><small id="firm-count"></small></div>
      <p class="hub-note">行情按市场和代码去重，共 ${Object.keys(stocks).length} 项，同花顺匹配 ${Object.values(stocks).filter(v=>v.ths.url).length} 项，MSN 匹配 ${Object.values(stocks).filter(v=>v.msn.url).length} 项。点击企业名查看核验日期与主体。访问受限仅反映检查时的网络响应。</p>
      <section class="table-panel firms"><table><thead><tr><th>图谱名称 / 关联主体</th><th>市场与股票代码</th><th>官网与披露</th><th>材料与服务</th></tr></thead><tbody id="firm-list"></tbody></table></section>`
    update()
  }
  function download(){
    const rows=[['图谱名称','相关主体','交易所及代码','归属备注','官网','报告','原文','披露入口','同花顺','MSN','材料及服务','代码名录名称','代码依据','同花顺名称或原因','同花顺检查日','MSN 名称或原因','MSN 检查日','网站类型','网站响应','网站检查日','报告响应','报告检查日','披露类型','机构与业务资料']]
    for(const {name:n,roles} of visible){
      const c=record(n)
      for(const t of c.stocks.length?c.stocks:['']){
        const {ths,msn,checked:v}=t?quotes(t,stocks):{}
        rows.push([n,c.full||c.issuer,t,c.note,c.web,c.reportTitle,c.report,c.ir||ref(c),ths,msn,[...roles].join('、'),v?.name,v?.source,v?.ths.label||v?.ths.reason,v?.ths.date,v?.msn.label||v?.msn.reason,v?.msn.date,c.web?(c.webLabel||'官网'):'',statusOf(c.web),links[c.web]?.date,statusOf(c.report),links[c.report]?.date,c.report?(c.reportKind||'年度报告'):'',c.source])
      }
    }
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(r=>r.map(v=>'"'+String(v||'').replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
    a.download='链观-企业档案.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
  }
  main.addEventListener('input',e=>{
    if(e.target.id==='firm-query'){query=e.target.value;update()}
    if(e.target.id==='firm-filter'){filter=e.target.value;update()}
  })
  document.addEventListener('click',e=>{
    const el=e.target.closest('[data-firm],[data-firm-csv]')
    if(!el)return
    if(el.dataset.firm)return profile(el.dataset.firm)
    download()
  })
  return {get,render,profile,btn,codes,find,resources}
}
