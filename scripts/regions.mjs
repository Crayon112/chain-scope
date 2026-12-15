// Build a public code crosswalk from UN Comtrade partnerAreas.json
// https://comtradeapi.un.org/files/v1/app/reference/partnerAreas.json
import {readFile,writeFile} from 'node:fs/promises'
const {results}=JSON.parse(await readFile(process.argv[2]))
const zh=new Intl.DisplayNames('zh-CN',{type:'region'})
const en=new Intl.DisplayNames('en',{type:'region'})
const partners={0:'世界合计',490:'其他亚洲地区',899:'未列明地区'}
const aliases={'World':'全球','European Union':'欧盟','Other':'其他','Belgium-Luxembourg':'比利时与卢森堡','French West Indies':'法属西印度群岛','Netherlands Antilles':'荷属安的列斯','European Union (27)':'欧盟（27 国）'}
for(const r of results){
  if(r.isGroup||r.id in partners)continue
  const iso=r.PartnerCodeIsoAlpha2?.trim()
  const label=/^[A-Z]{2}$/.test(iso)?zh.of(iso):r.text
  partners[r.id]=label
  if(label===r.text)continue
  for(const key of [r.text,en.of(iso),r.PartnerCodeIsoAlpha3?.trim()])if(key)aliases[key]=label
}
for(const [key,iso] of Object.entries({'Korea, South':'KR','Korea, North':'KP','Burma':'MM','Turkey':'TR','Congo (Brazzaville)':'CG','Congo (Kinshasa)':'CD',"Cote d'Ivoire":'CI','Cabo Verde':'CV','Gambia, The':'GM','Bahamas, The':'BS','Macau':'MO','Sao Tome and Principe':'ST','Vanuatu/New Hebrides':'VU','Belgium (without Luxembourg)':'BE','Reunion':'RE','Hong Kong':'HK','Czech Republic':'CZ','Kosovo':'XK','Taiwan':'TW','Bosnia and Herzegovina':'BA','Trinidad and Tobago':'TT','St. Kitts and Nevis':'KN'}))aliases[key]=zh.of(iso)
await writeFile('data/regions.json',JSON.stringify({partners,aliases}))
