import {chains,materials} from './catalog.js'
import {api} from './hub.js'
const exchanges={SH:'上交所',SZ:'深交所',BJ:'北交所',HK:'港交所',NYSE:'纽交所',NASDAQ:'纳斯达克',TWSE:'台湾证交所',TPEX:'台湾柜买',TSE:'东京',LSE:'伦敦',ASX:'澳洲',XETRA:'德国',EPA:'巴黎',EBR:'布鲁塞尔',SGX:'新加坡',STO:'斯德哥尔摩',NZX:'新西兰',SIX:'瑞士',CPH:'哥本哈根',HEL:'赫尔辛基',B3:'巴西',BMV:'墨西哥',TADAWUL:'沙特',NSE:'印度',WSE:'华沙',OTC:'美国场外'}
const exchangeCode={SH:'SHG',SZ:'SHE',HK:'HKG',LSE:'LON',TSE:'TYO',XETRA:'ETR',EPA:'PAR',ASX:'ASX',SIX:'SWX',SGX:'SES',TWSE:'TAI',TPEX:'TWO',STO:'STO',EBR:'BRU',HEL:'HEL',CPH:'CPH',B3:'SAO',NZX:'NZE',WSE:'WAR',NSE:'NSE',BMV:'MEX',TADAWUL:'SAU'}
export function quotes(stock){
  const [market,code]=stock.split(':')
  const us=['NYSE','NASDAQ','OTC'].includes(market)
  const ths=market==='HK'?'https://stockpage.10jqka.com.cn/basicweb/176/HK'+code.slice(1)+'/':us?'https://stockpage.10jqka.com.cn/basicweb/184/'+code+'/':['SH','SZ','BJ'].includes(market)?'https://stockpage.10jqka.com.cn/'+code+'/':null
  const id=us?code:exchangeCode[market]?'126.1.'+(market==='HK'?code.slice(1):code)+'.'+exchangeCode[market]:null
  const msn=stock==='NASDAQ:AAPL'?'https://www.msn.com/zh-cn/money/stockdetails/nas-aapl/fi-a1mou2':id?'https://www.msn.com/zh-cn/money/stockdetails/history/fi-'+encodeURIComponent(id):null
  return {ths,msn,label:(exchanges[market]||market)+' '+code}
}
export function firms({main,esc,ic,external,openDialog,tell}){
  const map=new Map()
  for(const c of chains)for(const n of c.nodes)for(const name of materials[n].companies){
    if(!map.has(name))map.set(name,{name,roles:new Set(),chains:new Set()})
    const row=map.get(name);row.roles.add(n);row.chains.add(c)
  }
  let registry={},query='',filter='',visible=[],request,loaded=false
  const get=async()=>{
    if(loaded)return
    request??=api('companies').then(r=>{if(!r.ok)throw Error('读取失败');return r.json()})
    try{registry=await request;loaded=true}
    catch(err){request=null;throw err}
  }
  const record=n=>registry[n]||{issuer:n,stocks:[]}
  const codes=n=>record(n).stocks.map(t=>quotes(t).label).join('、')
  const find=(n,q)=>[n,record(n).issuer,record(n).full,...record(n).stocks].some(t=>t?.toLowerCase().includes(q))
  const btn=(n,withCode=true)=>`<button class="firm" data-firm="${esc(n)}">${esc(n)}${withCode&&record(n).stocks.length?'<small>'+esc(record(n).stocks[0].split(':')[1])+'</small>':''} ${ic('ChevronRight',12)}</button>`
  const lookup=(n,term)=>external('检索'+term,'https://www.bing.com/search?q='+encodeURIComponent((record(n).full||n)+' '+term))
  const ref=c=>c.cninfo?'https://www.cninfo.com.cn/new/disclosure/stock?stockCode='+c.stocks[0].split(':')[1]+'&orgId='+encodeURIComponent(c.cninfo):null
  function resources(n){
    const c=record(n)
    return `<div class="firm-urls">${c.web?external('官网',c.web):lookup(n,'官网')}${c.report?external((c.year||'')+' 年报',c.report):c.ir?external('财报入口',c.ir):lookup(n,'年报')}</div>`
  }
  function tickers(c){
    return c.stocks.map(t=>{
      const {label,ths,msn}=quotes(t)
      return `<div class="ticker"><b>${esc(label)}</b>${ths?external('同花顺',ths):''}${msn?external('MSN 查询',msn):''}</div>`
    }).join('')||`<small>${esc(c.note||'暂无确认的股票代码')}</small>`
  }
  async function profile(n){
    if(!map.has(n))return
    if(!loaded){try{await get()}catch{return tell('未能加载企业档案，请稍后重试')}}
    const c=record(n),item=map.get(n)
    const reference=ref(c)
    openDialog('企业与机构档案',`<div class="profile"><div class="co-logo">${ic('Building2',26)}</div><div><h2>${esc(n)}</h2><p>${esc(c.full||c.issuer)}</p></div></div>
      ${c.note&&c.stocks.length?'<p class="firm-notice">'+esc(c.note)+'</p>':''}
      <h3>证券信息</h3><div class="tickers">${tickers(c)}</div>
      ${c.stocks.length?'<p>行情按市场和代码跳转。MSN 对部分市场可能仅显示搜索页或无法识别，打开后请核对证券名称。</p>':''}
      <h3>官方网站与报告</h3><div class="firm-docs">
      ${c.web?external(new URL(c.web).hostname,c.web):'官网待核实　'+lookup(n,'官网')}
      ${c.report?external(c.reportTitle||'年报原文',c.report):c.ir?external('披露与报告入口',c.ir):'未收录独立年报　'+lookup(n,'年报')}
      ${reference?external('巨潮资讯 · 发行人公告',reference):''}${c.source?external('机构与业务资料',c.source):''}</div>
      <p>年报标注原披露年度，可能存在更新版本。检索链接用于查找资料，未经核验的结果不能视为官方披露。</p>
      <h3>相关材料与服务</h3><div class="tags">${[...item.roles].map(m=>`<button data-detail="${esc(m)}">${esc(m)}</button>`).join('')}</div>
      <h3>关联图谱</h3><div class="tags">${[...item.chains].map(c=>`<button data-chain="${c.name}" data-select="${c.nodes.find(n=>item.roles.has(n))}">${c.name} ${ic('ArrowRight',13)}</button>`).join('')}</div>`,'drawer')
  }
  function update(){
    const results=document.querySelector('#firm-list')
    if(!results)return
    const q=query.toLowerCase().trim()
    visible=[...map.values()].filter(({name:n,roles})=>{
      const c=record(n)
      if(filter==='linked'&&!c.stocks.length||filter==='unknown'&&c.stocks.length||filter==='missing'&&c.report||filter==='website'&&c.web)return false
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
    main.innerHTML=`<div class="titlebar"><div><h1>企业档案</h1><p>${all.length} 个企业、品牌与机构名称 · ${all.filter(c=>c.stocks.length).length} 个关联证券 · ${all.filter(c=>c.web).length} 个官网入口 · ${all.filter(c=>c.report).length} 个年报链接</p></div><button class="btn" data-firm-csv>${ic('Download',16)}导出</button></div>
      <div class="hub-filter"><label class="hub-search">${ic('Search',16)}<input type="search" id="firm-query" value="${esc(query)}" placeholder="名称、代码或材料" aria-label="搜索企业档案"></label>
      <label>筛选<select id="firm-filter">${Object.entries({'':'全部档案',linked:'关联证券',unknown:'无独立代码或待核实',missing:'待补年报原文',website:'官网待核实'}).map(([k,v])=>`<option value="${k}" ${filter===k?'selected':''}>${v}</option>`).join('')}</select></label><small id="firm-count"></small></div>
      <p class="hub-note">按图谱名称计数，同一发行人的不同品牌可能重复。代码归属和财年请查看档案。官网、年报为资料快照，检索链接用于查找未核实项。MSN 按证券代码查询，部分市场可能无法定位。</p>
      <section class="table-panel firms"><table><thead><tr><th>图谱名称 / 关联主体</th><th>市场与股票代码</th><th>官网与披露</th><th>材料与服务</th></tr></thead><tbody id="firm-list"></tbody></table></section>`
    update()
  }
  function download(){
    const rows=[['图谱名称','相关主体','交易所及代码','归属备注','官网','报告','原文','披露入口','同花顺','MSN 查询','材料及服务']]
    for(const {name:n,roles} of visible){
      const c=record(n)
      for(const t of c.stocks.length?c.stocks:['']){
        const {ths,msn}=t?quotes(t):{}
        rows.push([n,c.full||c.issuer,t,c.note,c.web,c.reportTitle,c.report,c.ir||ref(c),ths,msn,[...roles].join('、')])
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
