# 链观 ChainScope

[打开链观](https://crayon112.github.io/chain-scope/) · [行业目录](https://crayon112.github.io/chain-scope/#catalog) · [投入产出](https://crayon112.github.io/chain-scope/#flows) · [全球供需](https://crayon112.github.io/chain-scope/#world) · [中国贸易](https://crayon112.github.io/chain-scope/#trade)

首次打开显示锂电池产业链。在行业全景中可以浏览分类、核对部门金额、比较各地的产量和消费量、追踪贸易伙伴。Pages 站点由 GitHub Actions 在推送时发布，并在每小时第 17 分钟尝试刷新。任务可能延迟或被限流。静态版从已发布的数据快照读取，不能直接触发抓取。

## 运行

使用 Node.js 26 和 npm。在项目目录打开 PowerShell，依赖已安装时执行 `npm.cmd start`，然后打开 [链观](http://127.0.0.1:4173/)。新环境先执行 `npm.cmd ci`。如果系统没有配置本项目锁文件使用的 npm 镜像，可使用 `npm.cmd ci --replace-registry-host=always --registry=https://registry.npmjs.org`。

服务在后台运行即可更新。关闭网页不影响检查。机器休眠、关机或服务退出会暂停采集，重新启动时会检查上一次检查时间。没有配置开机自启或公网托管。默认端口 4173 可用环境变量 `PORT` 调整。请为服务保留对 `data/` 的写入权限。

## 浏览

- 在侧栏展开行业。按 `/` 搜索材料、企业或细分领域。
- 悬浮节点查看指标口径、统计周期、企业参考和路径依据。悬浮或点击箭头查看加工方式。单击切换供需摘要，双击或点击「查看详情」打开历史曲线、逐期原文和上下游列表。触屏设备可直接点按。
- 在筛选中可只看当前材料的上下游路径。图谱支持缩放、拖动、全屏和列表视图。
- 供需看板仅显示有量化记录的节点，可按行业、供需关系和关键词过滤。CSV 按材料在各细分产业链中的位置逐行导出，同一材料可能出现多次，统计量不可重复加总。

## 覆盖与统计口径

首版包含 28 个主题、101 条代表性图谱及 364 个去重节点。467 条路径按图谱分别计数，保留跨行业重复路径。449 个名称包含品牌、集团、业务公司和公共机构，未按控股关系合并。

103 个节点有量化记录，其中 42 个同时含两侧数量，37 个可计算同口径差值。没有资料的数字留空。部分工序合并。线宽不代表物流规模。代表性企业不证明订单或合同，公共采购记录以原公告标注的预算、招标或中标阶段为准。

- [国家统计局行业分类](https://www.stats.gov.cn/sj/tjbz/gmjjhyfl/202302/t20230213_1902780.html)收录 20 门类、97 大类、473 中类及 1,382 小类。关联图谱用于举例，不能推及全部小类。分类名称可用 `python scripts/classification.py 工作簿路径` 重新提取，需要 openpyxl。
- 中国 2023 年投入产出数据来自《中国统计年鉴 2025》的[中间投入](https://www.stats.gov.cn/sj/ndsj/2025/html/C03-21.jpg)与[最终使用](https://www.stats.gov.cn/sj/ndsj/2025/html/C03-22.jpg)。仅展示合并部门的金额，没有向小类分摊。
- 全球供需另有 63 个农产品品种及 12 项能源指标，含各来源披露的地区和汇总区域，不能简单相加。数据起始于 2016 年，按原表单位展示。
- [联合国 Comtrade](https://comtradeplus.un.org/en/trade-statistics) 选取 108 个 HS 编码的中国进出口记录。报告期为最近已采集的年度，按方向分别检查合计。数量为贸易净重，包含估算值。商品范围与图谱材料可能有差别。

| 公开来源 | 自动更新的节点 | 含义 |
|---|---:|---|
| [USGS 年度矿产摘要](https://pubs.usgs.gov/periodicals/mcs2026/) | 30 | 全球矿产或冶炼产量，保留折算口径。锂矿产量不含美国，全球消费量单列，不作相减。 |
| [国家统计局最新发布](https://www.stats.gov.cn/sj/zxfb/) | 16 | 中国规模以上工业企业单月产量，不把年内累计量当作当月值。 |
| [USDA PSD](https://apps.fas.usda.gov/psdonline/app/index.html#/app/downloads) | 34 | 中国市场年度，按起始年标记，含预测期。国内产量减国内消费量未考虑进出口和库存，不代表市场缺货。 |
| [OWID 能源数据库](https://github.com/owid/energy-data) | 7 | 全球年度产量与消费量或发电量，单位 TWh。各序列的统计范围可能不同，不直接作差。 |
| [东亚期货研究院](https://www.eafutures.com/dyyjy) | 1 | 周报中明示的国内碳酸锂月度供需预估。早期月份来自人工核对的平衡表，历史记录保留原文链接。 |

另有 15 个节点来自带链接的历史报告和公告。年报、矿产和行业报告中的单位、来源与估计标记可在详情中查看。相同材料的不同时间、地区、品级或质量口径不宜混用，优先核对原始表格。图谱中的关系与企业名录为人工整理，程序不会自动推断新的交易关系，也无法覆盖付费或未公开的数据。

## 检查与扩展

- `server.mjs` 提供页面、图标和同源 API。运行期间每轮结束约一小时后再次检查。页面每 30 秒轮询服务状态，在已知更新期间每 3 秒读取一次。可从数据来源页手动触发。
- `scripts/feeds.mjs` 定义来源发现与字段解析。`scripts/refresh.mjs` 负责条件请求、内容哈希、非负值与周期校验、失败回退和原子写入。上游改版、跨年尚未发布、网络中断都可能导致检查异常。红色或异常记录要按来源逐项检查。
- `data/snapshot.json` 保留最近一次可用数据，检查和写入时间为 UTC，网页以北京时间显示。手动离线维护时可在服务停止后运行 `npm.cmd run refresh`。避免两个进程同时写同一份快照。
- `public/catalog.js` 维护材料、代表企业、阶段与路径。路径编码的两位数分别是前后两列从 1 开始的节点序号。`public/sources.js` 存放人工统计、企业资料和路径参考。
- 在项目根目录运行 `npm.cmd test` 校验图谱完整性、来源和解析。服务已启动且有本机 Chrome 时可用 `npm.cmd run test:browser` 跑浏览器回归。
- `public/assets/materials.png` 和 `public/assets/industries.png` 是内置 imagegen 生成的示意素材，完整提示词在 [scripts/image-prompt.txt](scripts/image-prompt.txt)。其余通用图标使用 Lucide。
