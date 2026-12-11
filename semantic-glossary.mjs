// Chinese → English vocabulary for semantic course search (semantic-search.mjs translateQuery).
// A CJK query is matched greedily, longest term first; each hit adds its English words. English
// values should use words found in course titles and descriptions (tests check they are in the LSA
// vocabulary). Kept in its own file so glossary edits don't invalidate the build's embedding cache.
// Grouped by area; within a group, specific terms first.
export const GLOSSARY = {
  /* ---- research methods, statistics, data ---- */
  因果推断: "causal inference", 因果推理: "causal inference", 因果关系: "causal", 因果: "causal", 推断: "inference", 统计推断: "statistical inference",
  政策研究: "policy research", 政策分析: "policy analysis", 政策评估: "program evaluation policy", 项目评估: "program evaluation", 影响评估: "impact evaluation",
  公共政策: "public policy", 政策: "policy", 研究方法: "research methods", 研究设计: "research design", 研究: "research", 方法论: "methodology", 方法: "methods",
  实证: "empirical", 定量: "quantitative", 定性: "qualitative", 量化研究: "quantitative methods", 质性研究: "qualitative methods", 田野调查: "fieldwork ethnography",
  民族志: "ethnography", 访谈: "interviews qualitative", 实验: "experiments", 随机对照: "randomized experiments", 实验设计: "experimental design",
  计量经济学: "econometrics", 计量: "econometrics", 统计学: "statistics", 统计: "statistics", 概率论: "probability theory", 概率: "probability",
  随机过程: "stochastic processes", 随机: "stochastic random", 回归分析: "regression analysis", 线性回归: "linear regression", 回归: "regression",
  时间序列: "time series", 面板数据: "panel data", 贝叶斯: "bayesian", 抽样: "sampling", 调查: "survey", 问卷: "survey design", 生存分析: "survival analysis",
  多元统计: "multivariate statistics", 非参数: "nonparametric", 假设检验: "hypothesis testing", 置信区间: "inference", 蒙特卡洛: "monte carlo simulation",
  数据科学: "data science", 数据分析: "data analysis", 数据挖掘: "data mining", 大数据: "big data", 数据库: "databases", 数据可视化: "data visualization",
  可视化: "visualization", 图表: "visualization charts", 数据: "data", 预测: "forecasting prediction", 预报: "forecasting", 分类: "classification", 聚类: "clustering",

  /* ---- computing ---- */
  机器学习: "machine learning", 深度学习: "deep learning", 强化学习: "reinforcement learning", 人工智能: "artificial intelligence", 智能: "intelligence",
  自然语言处理: "natural language processing", 自然语言: "natural language", 语音识别: "speech recognition", 语音: "speech", 计算机视觉: "computer vision",
  图像处理: "image processing", 图像识别: "image recognition", 图像: "image", 图片: "image", 照片: "image photography", 视频: "video",
  神经网络: "neural networks", 大模型: "large language models", 大语言模型: "large language models", 语言模型: "language models", 生成式: "generative",
  推荐系统: "recommender systems", 搜索引擎: "information retrieval search", 信息检索: "information retrieval", 知识图谱: "knowledge graphs",
  计算机科学: "computer science", 计算机: "computer", 电脑: "computer", 计算: "computing computation", 算法: "algorithms", 数据结构: "data structures",
  编程: "programming", 程序设计: "programming", 写代码: "programming coding", 代码: "programming code", 程序: "programs software", 软件工程: "software engineering",
  软件开发: "software development", 软件: "software", 操作系统: "operating systems", 计算机网络: "computer networks", 互联网: "internet",
  网络安全: "security cybersecurity cyber", 信息安全: "security", 黑客: "security hacking attacks cyber", 攻击: "attacks", 漏洞: "vulnerabilities security", 隐私: "privacy",
  密码学: "cryptography", 加密: "encryption cryptography", 加密货币: "cryptocurrency", 区块链: "blockchain", 比特币: "bitcoin cryptocurrency",
  分布式系统: "distributed systems", 分布式: "distributed", 并行计算: "parallel computing", 云计算: "cloud computing", 编译器: "compilers programming languages", 编译: "compilers programming languages",
  计算机图形学: "computer graphics", 图形学: "graphics", 游戏: "games", 游戏设计: "game design", 人机交互: "human computer interaction", 用户界面: "user interface",
  交互设计: "interaction design", 用户体验: "user experience", 网页: "web", 网站: "web", 前端: "web", 手机: "mobile", 移动应用: "mobile applications",
  应用程序: "applications", 嵌入式: "embedded systems", 物联网: "internet of things", 量子计算: "quantum computing", 计算理论: "theory of computation",
  机器人: "robotics robotic robots", 机器: "machines", 自动驾驶: "autonomous vehicles", 自主: "autonomous", 无人机: "drones autonomous robotic",

  /* ---- economics, finance, business ---- */
  经济学: "economics", 经济: "economics", 微观经济: "microeconomics", 宏观经济: "macroeconomics", 发展经济学: "development economics", 劳动经济学: "labor economics",
  行为经济学: "behavioral economics", 行为金融: "behavioral finance", 博弈论: "game theory", 博弈: "game theory strategic", 产业组织: "industrial organization",
  国际贸易: "international trade", 贸易: "trade", 进出口: "trade imports exports", 进口: "imports trade", 出口: "exports trade", 关税: "tariffs trade policy",
  国际金融: "international finance", 汇率: "exchange rates", 货币政策: "monetary policy", 货币: "money monetary", 财政: "fiscal public finance", 税收: "taxation",
  通货膨胀: "inflation", 失业: "unemployment", 市场: "markets", 价格: "prices pricing", 定价: "pricing", 拍卖: "auctions", 竞争: "competition",
  不理性: "irrational behavioral", 非理性: "irrational behavioral", 理性: "rational", 决策: "decision making", 选择: "choice decisions", 偏见: "biases",
  金融: "finance", 金融工程: "financial engineering", 金融科技: "fintech financial technology", 量化金融: "quantitative finance", 量化: "quantitative",
  资产定价: "asset pricing", 资产管理: "asset management", 投资: "investment", 投资组合: "portfolio", 股票: "stocks equity", 股市: "stock market equity",
  证券: "securities", 债券: "bonds fixed income", 固定收益: "fixed income", 衍生品: "derivatives", 期权: "options", 期货: "futures", 对冲基金: "hedge funds",
  私募: "private equity", 风险投资: "venture capital", 波动: "volatility", 风险管理: "risk management", 风险: "risk", 公司金融: "corporate finance",
  估值: "valuation", 并购: "mergers acquisitions", 银行: "banking", 保险: "insurance", 房地产: "real estate", 会计: "accounting", 财务会计: "financial accounting",
  管理会计: "managerial accounting", 财务报表: "financial statements", 财报: "financial statements", 财务: "financial accounting", 审计: "auditing",
  商业: "business", 商学: "business", 管理: "management", 战略: "strategy", 营销: "marketing", 市场营销: "marketing", 品牌: "branding marketing", 广告: "advertising",
  消费者: "consumer", 创业: "entrepreneurship", 初创: "startups entrepreneurship", 开公司: "entrepreneurship new ventures", 公司: "company firms corporate",
  领导力: "leadership", 领导: "leadership", 带领: "leadership leading", 团队: "teams", 组织行为: "organizational behavior", 组织: "organizations",
  人力资源: "human resources", 谈判: "negotiation", 讨价还价: "negotiation bargaining", 供应链: "supply chain", 物流: "logistics supply chain",
  运营: "operations", 运营管理: "operations management", 商业分析: "business analytics", 产品管理: "product management", 咨询: "consulting",
  非营利: "nonprofit", 社会企业: "social enterprise", 电子商务: "e-commerce digital",

  /* ---- politics, law, policy, international ---- */
  国际关系: "international relations", 国际事务: "international affairs", 国际: "international", 国家: "countries states", 全球化: "globalization",
  政治学: "political science", 政治: "politics", 政府: "government", 民主: "democracy", 选举: "elections voting", 投票: "voting elections", 竞选: "campaigns elections",
  政党: "political parties", 外交: "diplomacy foreign policy", 外交政策: "foreign policy", 安全研究: "security studies", 国家安全: "national security",
  战争: "war conflict", 冲突: "conflict", 和平: "peace", 恐怖主义: "terrorism", 人权: "human rights", 权利: "rights", 法律: "law", 法学: "law", 国际法: "international law",
  宪法: "constitutional law", 刑法: "criminal law", 合同: "contracts", 知识产权: "intellectual property", 司法: "courts justice", 法院: "courts",
  移民: "immigration migration", 迁移: "migration", 难民: "refugees", 人口: "population demographic", 公民: "citizenship", 城市规划: "urban planning",
  城市: "urban cities", 住房: "housing", 交通: "transportation", 基础设施: "infrastructure", 公共管理: "public administration", 治理: "governance",
  腐败: "corruption", 媒体: "media", 新闻: "journalism news", 传媒: "media", 社交媒体: "social media", 平台: "platforms",

  /* ---- environment, health, society ---- */
  环境: "environmental", 气候变化: "climate change", 全球变暖: "global warming climate change", 气候: "climate", 能源: "energy", 可再生能源: "renewable energy",
  碳排放: "carbon emissions", 可持续发展: "sustainable development", 可持续: "sustainability", 污染: "pollution", 水资源: "water resources",
  海洋: "ocean oceanography marine", 海平面: "sea level", 生态: "ecology", 生物多样性: "biodiversity conservation", 保护: "conservation",
  发展: "development", 贫困: "poverty", 不平等: "inequality", 教育: "education", 学校: "schools education",
  健康: "health", 公共卫生: "public health", 流行病学: "epidemiology", 流行病: "epidemics epidemiology", 传染病: "infectious disease", 疫苗: "vaccines immunology immune infectious disease",
  生物统计: "biostatistics statistical methods health", 医学: "medicine medical", 医疗: "health care medical", 医疗系统: "health care system", 医院: "hospital health care", 医保: "health insurance",
  护理: "nursing", 营养: "nutrition", 药物: "drugs pharmacology pharmaceutical", 新药: "drug development pharmacology pharmaceutical", 药: "drugs", 制药: "pharmaceutical",
  临床试验: "clinical trials", 临床: "clinical", 疾病: "disease", 癌症: "cancer", 精神健康: "mental health", 心理健康: "mental health",
  心理学: "psychology", 心理: "psychology", 认知: "cognitive cognition", 情绪: "emotion", 记忆: "memory", 发展心理: "developmental psychology", 儿童: "children child",
  孩子: "children child", 父母: "parents family", 家庭: "family", 性别: "gender", 女性: "women gender", 种族: "race racial", 族裔: "ethnicity",
  社会学: "sociology", 社会: "social society", 社区: "community", 人类学: "anthropology", 宗教: "religion", 文化: "culture cultural",

  /* ---- humanities and arts ---- */
  历史: "history", 古代: "ancient classical", 中世纪: "medieval", 近代: "modern", 现代: "modern", 哲学: "philosophy", 思想: "thought philosophy",
  思想家: "thinkers philosophy thought", 伦理: "ethics", 道德: "morality ethics", 逻辑: "logic", 美学: "aesthetics", 儒家: "confucian confucianism chinese thought", 道家: "daoism taoism chinese religion",
  佛教: "buddhism", 中国: "china chinese", 日本: "japan japanese", 韩国: "korea korean", 美国: "american united states", 欧洲: "europe european",
  非洲: "africa african", 拉丁美洲: "latin america", 中东: "middle east", 东亚: "east asia", 南亚: "south asia",
  文学: "literature", 小说: "novel fiction", 诗歌: "poetry", 戏剧: "drama theatre", 写作: "writing", 创意写作: "creative writing", 论文: "writing research papers",
  演讲: "public speaking rhetoric", 口才: "public speaking", 修辞: "rhetoric", 翻译: "translation",
  艺术: "art", 艺术史: "art history", 绘画: "painting", 雕塑: "sculpture", 摄影: "photography", 建筑: "architecture", 设计: "design",
  音乐: "music", 作曲: "composition music", 电影: "film cinema cinematic", 拍电影: "filmmaking filmmaker film production cinema", 影视: "film television", 纪录片: "documentary film",
  语言: "language", 语言学: "linguistics", 中文: "chinese", 英语: "english", 日语: "japanese", 法语: "french", 西班牙语: "spanish", 德语: "german",

  /* ---- sciences, math, engineering ---- */
  数学: "mathematics", 线性代数: "linear algebra", 微积分: "calculus", 实分析: "real analysis", 复分析: "complex analysis", 分析: "analysis", 代数: "algebra",
  几何: "geometry", 拓扑: "topology", 数论: "number theory", 微分方程: "differential equations", 数值分析: "numerical analysis", 离散数学: "discrete mathematics",
  组合数学: "combinatorics combinatorial", 图论: "graph theory", 运筹学: "operations research", 运筹: "operations research", 优化: "optimization", 线性规划: "linear programming",
  凸优化: "convex optimization", 物理: "physics", 量子: "quantum", 力学: "mechanics", 电磁: "electromagnetism", 热力学: "thermodynamics", 天文: "astronomy astrophysics",
  宇宙: "cosmology universe", 化学: "chemistry", 有机化学: "organic chemistry", 生物: "biology", 生物学: "biology", 分子: "molecular", 细胞: "cell cellular",
  基因: "genetics genes", 遗传: "genetics heredity inheritance genetic", 基因组: "genomics", 进化: "evolution evolutionary", 生态学: "ecology",
  神经科学: "neuroscience", 神经: "neural neuroscience neurons", 大脑: "brain neuroscience", 脑: "brain", 地球: "earth", 地质: "geology", 地理: "geography",
  地理信息: "gis geographic", 工程: "engineering", 电子: "electrical electronics", 电气工程: "electrical engineering", 电路: "circuits", 机械: "mechanical",
  土木: "civil engineering", 材料: "materials", 化工: "chemical engineering", 生物医学: "biomedical", 控制: "control", 信号处理: "signal processing",
  通信: "communication", 网络: "networks", 社交网络: "social networks", 模拟: "simulation", 仿真: "simulation", 建模: "modeling", 模型: "models",
  文本分析: "text analysis", 文本: "text", 空间: "spatial", 制造: "manufacturing",

  /* ---- course words ---- */
  应用: "applied applications", 理论: "theory", 入门: "introductory introduction", 零基础: "introductory introduction", 初级: "introductory elementary",
  基础: "fundamentals", 中级: "intermediate", 高级: "advanced", 实践: "practicum", 项目: "project", 案例: "case studies", 研讨: "seminar", 研讨课: "seminar",
  专题: "topics", 前沿: "advanced topics",
};
