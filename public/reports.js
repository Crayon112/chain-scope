// 留存单篇公报的原始数值。和自动检查的序列分开，便于逐个追溯。
function report(title,published,url,period,values,note,phase='',area='中国'){
  return Object.entries(values).map(([name,[amount,unit,scope]])=>({
    name,title,published,url,area,unit,phase,note:scope||note,compare:false,
    kind:period.includes('-')?'ytd':'year',rows:[[period,amount,null]]
  }))
}
const steel='https://worldsteel.org/media/press-releases/2026/december-2025-crude-steel-production-2025-global-crude-steel-production/'
function survey(name,title,published,url,period,amount,unit,note,kind='month'){
  return {name,title,published,url,area:'中国',unit,note,kind,phase:'调研',compare:false,rows:[[period,amount,null]]}
}
const car='https://www.miit.gov.cn/jgsj/zbys/qcgy/art/2026/art_cb0183be256840ac9bcbba97ece8c751.html'
const copper='https://youse.mysteel.com/a/26120714/8CA6F13872BE08D8.html'
export const reports=[
  {name:'木浆',title:'中国造纸协会 · 中国造纸工业年度报告',area:'中国',unit:'万吨',kind:'year',basis:'production',
    url:'https://www.gdpaper.cn/uploadfiles/2026/05/20260507090521521.pdf#page=14',demandUrl:'https://www.gdpaper.cn/uploadfiles/2026/05/20260507090521521.pdf#page=15',
    note:'全国造纸工业调查。消耗量含进口木浆，未计净进口与库存变化，产消差不等于短缺。',compare:true,rows:[['2025',2749,5450]]},
  {name:'人造板',title:'大材研究 · 木材网',published:'2026-10-13',area:'中国',unit:'亿立方米',kind:'year',basis:'production',
    url:'https://www.chinatimber.org/index.php/news/detail.html?id=86523',note:'中国人造板产量和消费量，消费为约数。未计进出口与库存变化。',compare:true,rows:[['2025',3.5307,3.3195]]},
  {name:'人造板',title:'国家林草局 · 中国绿色时报',published:'2025-09-25',area:'中国',unit:'亿立方米',kind:'year',basis:'production',
    url:'https://www.forestry.gov.cn/c/www/gglcgy/643662.jhtml',note:'中国人造板产业报告，消费量为约数。未计进出口与库存变化。',compare:true,rows:[['2024',3.4917,3.2967]]},
  survey('多晶硅','Mysteel · 多晶硅','2026-12-09','https://xny.mysteel.com/a/26120913/A64AE4A6127C5DE9.html','2026-11',8.61,'万吨','中国多晶硅企业当月产量，行业调研口径。'),
  survey('三元材料','Mysteel · 三元正极材料','2026-12-14','https://xny.mysteel.com/a/26121411/3299153400869CAF.html','2026-11',7.69,'万吨','新样本初步调研，仅三元正极材料，不含前驱体。'),
  survey('磷酸铁锂','隆众资讯 · 磷酸铁锂','2026-12-09','https://www.mysteel.com/oilchem/a/26120913/ED54AD3CC214ECC7.html','2026-11',60.13,'万吨','国内当月产量调研，样本与期货报告的预估口径可能不同。'),
  survey('精炼铜','Mysteel · 电解铜','2026-12-07',copper,'2026-11',105.06,'万吨','国内 60 家电解铜生产企业当月产量调研，样本产能覆盖率 99.41%。'),
  survey('精炼铜','Mysteel · 电解铜','2026-12-07',copper,'2026-11',1250.38,'万吨','国内 60 家电解铜生产企业累计产量。','ytd'),
  survey('硫酸镍','Mysteel · 硫酸镍','2026-11-04','https://xny.mysteel.com/a/26110417/0FF08B229F9970A0.html','2026-10',4.68,'万镍吨','60 家样本企业，硫酸镍实物产量 21.29 万吨，折合镍金属约 4.68 万吨，不含进口。'),
  ...[['month',210.9,205],['ytd',1661.8,1646.1]].map(([kind,production,sales])=>({
    name:'新能源汽车',title:'工信部 · 汽车工业运行',url:car,published:'2026-12-10',area:'中国',unit:'万辆',kind,
    compare:false,rows:[['2026-11',production,null]],note:'汽车行业产销统计，销量 '+sales+' 万辆。销量与国内终端需求不同，产量也可能与规上工业统计有差异。'
  })),
  ...report('工信部 · 锂离子电池行业','2026-09-15','https://www.miit.gov.cn/gxsj/tjfx/dzxx/art/2026/art_09763880ab3b4f3da2dcd747b0a4058d.html','2026-06',{
    消费电池:[40,'GWh'],储能电池:[420,'GWh'],动力电池:[785,'GWh'],
    负极材料:[300,'万吨','全国锂电池负极材料产量约值。'],
    碳酸锂:[62,'万吨','仅电池级碳酸锂产量，不含净进口，与总供给的覆盖范围不同。']
  },'全国锂离子电池累计产量，按电芯容量统计。','测算'),
  ...report('中国光伏行业协会 · 中国工业报','2026-11-27','https://m.chinaidr.com/news/260826.html','2026-09',{
    多晶硅:[88.2,'万吨'],光伏硅片:[465.5,'GW'],光伏电池片:[412.2,'GW'],光伏组件:[315.4,'GW']
  },'协会披露的前三季度光伏制造环节累计产量约值。转载日期见来源。','约数'),
  ...report('工信部 · 电子信息制造业','2026-11-30','https://www.miit.gov.cn/jgsj/yxj/xxfb/art/2026/art_12b9d065b9984b409cd6be5ae4aef33a.html','2026-10',{
    集成电路:[4976,'亿块']
  },'规模以上电子信息制造业累计产量。与统计局同口径数字可能源于同一份统计。'),
  ...['中国','全球'].flatMap(area=>report('世界钢铁协会 · 粗钢年报','2026-01-23',steel,'2025',{
    粗钢:[area==='中国'?960.8:1849.4,'百万吨']
  },'世界钢铁协会年度汇总，原表保留至 0.1 百万吨。','',area))
]

// Sales, installation and exports are context only. Never pass them to the production selector.
const batteries='https://wap.stockstar.com/detail/IG2026121500020639'
export const marketNotes={
  工业原木:{
    title:'国家林草局 · 农村绿皮书',url:'https://www.forestry.gov.cn/lyj/1/lcdt/20260430/669286.html',published:'2026-04-30',period:'中国 · 2025 年',
    rows:[['国内木材产量',13937]],unit:'万立方米',note:'木材总量与 FAO 工业原木的边界不同，此处仅作中国市场背景参考。'
  },
  ...Object.fromEntries([['动力电池',177.1,1422.7,30.1],['储能电池',84.4,750.9,23.1]].map(([name,sales,ytd,exports])=>[name,{
    title:'中国汽车动力电池产业创新联盟 · 智通财经转引',url:batteries,published:'2026-12-15',
    period:'2026 年 11 月',unit:'GWh',rows:[['当月销量',sales],['1–11 月销量',ytd],['当月出口',exports],...(name==='动力电池'?[['国内装车',123.3]]:[])],
    note:'联盟披露动力和储能电池当月合计生产 263.7 GWh，未将合计产量分摊。出口已包含在销量中。'
  }])),
  硫酸钴:{
    title:'Mysteel · 硫酸钴月报',url:'https://xny.mysteel.com/a/26120810/631CD0ED030C0F03.html',published:'2026-12-08',
    period:'2026 年 11 月',note:'公开摘要未明确折钴基准。该报告仅供查阅，未与按金属钴计的历史序列合并。'
  }
}
