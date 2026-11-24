export const TASKS = [
    { id: 'coding', label: '写代码', zh: '实现 新增 修复 报错 重构 测试 接口 函数 组件 编译 设计 界面 样式 配色 布局 原型 视觉 图标 部署 上线 服务器 环境 配置 安装 日志 端口 数据 统计 分析 清洗 图表 查询 指标 可视化', en: 'implement|fix|bug|error|refactor|test|function|component|compile|PR|design|UI|UX|layout|style|css|mockup|figma|icon|deploy|server|docker|kubernetes|k8s|ci|nginx|env|install|ssh|data|analyze|dataset|query|sql|chart|plot|pandas|metric' },
    { id: 'reading', label: '阅读翻译', zh: '解释 看看 读一下 总结 翻译 译成 这段什么意思 梳理 调研 对比 选型 哪个好 有没有 为什么 原理 最佳实践', en: 'explain|summarize|translate|translation|what does|walk me through|TL;DR|research|compare|vs|which is better|best practice|why|how does' },
    { id: 'discussion', label: '讨论', zh: '讨论 你觉得 怎么看 聊聊 想法 思路 头脑风暴 利弊 优缺点 意见 方案 计划 规划 拆解 排期 需求 路线图 架构', en: 'discuss|what do you think|opinion|thoughts|brainstorm|pros and cons|should I|plan|roadmap|spec|PRD|breakdown|milestone|architecture' },
    { id: 'office', label: '办公文档', zh: '幻灯片 汇报 表格 公式 透视表 排版 导出PDF', en: 'word|docx|slides|powerpoint|ppt|pptx|excel|xlsx|spreadsheet|pivot' },
    { id: 'writing', label: '写作', zh: '写一篇 文案 润色 改写 扩写 标题 文档 周报', en: 'write|draft|rewrite|polish|blog|copy|essay|docs|readme' },
    { id: 'other', label: '其他', zh: '', en: '' },
];
export const CODE_EXTS = new Set('js ts tsx jsx py go rs java kt swift c cpp cs rb php vue html css scss less svg sql ipynb r yml yaml toml ini conf tf sh ps1 json'.split(' '));
const TEXT_EXTS = new Set('md mdx txt rst tex'.split(' '));
const DEV = new Set('npm pnpm yarn cargo go make pytest jest vitest gradle mvn docker kubectl helm terraform'.split(' '));
const RUN = new Set('python node jupyter duckdb sqlite3 psql ssh systemctl brew apt winget'.split(' '));
export const TASK_CATEGORIES = TASKS.map(t => t.label);
export function classifySession(session) {
    const events = session.events || [];
    const text = events.filter(e => e.k === 'prompt' && !e.isSlash).slice(0, 3).map(e => e.text || '').join('\n').toLowerCase();
    const tools = events.filter(e => e.k === 'tool');
    const count = cat => tools.filter(e => e.cat === cat).length;
    const edits = tools.filter(e => e.cat === 'edit');
    const withExt = edits.filter(e => e.ext);
    const code = withExt.filter(e => CODE_EXTS.has(e.ext)).length;
    const draft = withExt.filter(e => TEXT_EXTS.has(e.ext)).length;
    if ((/翻译|译成|\btranslat\w*/i.test(text)) && !code)
        return { id: 'reading', category: '阅读翻译', confidence: '高' };
    const scores = TASKS.slice(0, 5).map(t => {
        const matches = t.zh.split(' ').filter(w => w && text.replace(/\s+/g, '').includes(w.toLowerCase())).length + t.en.split('|').filter(w => new RegExp('\\b' + w + '\\b', 'i').test(text)).length;
        return matches ? Math.min(4, matches + 2) : 0;
    });
    if (edits.length >= 2 && withExt.length && code / withExt.length >= .5)
        scores[0] += 2;
    if (tools.some(e => DEV.has(e.cmd)))
        scores[0] += 2;
    if (tools.some(e => RUN.has(e.cmd)))
        scores[0]++;
    if (count('read') + count('search') >= 3 && !edits.length)
        scores[1] += 2;
    if (count('web') >= 2)
        scores[1] += 2;
    if (!edits.length && !count('shell'))
        scores[1]++;
    if (events.some(e => e.k === 'mode' && e.mode === 'plan' && e.src !== 'codex') && edits.length <= 1)
        scores[2] += 2;
    if (tools.length <= 2)
        scores[2]++;
    if (!edits.length && !count('shell') && !count('web'))
        scores[2]++;
    if (tools.some(e => e.officeExts?.length))
        scores[3] += 2;
    if (tools.some(e => ['pandoc', 'libreoffice', 'soffice'].includes(e.cmd)))
        scores[3] += 2;
    if (withExt.length && draft / withExt.length >= .5)
        scores[4] += 2;
    const best = Math.max(...scores);
    if (best < 2)
        return { id: 'other', category: '其他', confidence: '低' };
    const tied = scores.map((s, i) => s === best ? i : -1).filter(i => i >= 0);
    const index = code && tied.includes(0) ? 0 : [3, 4, 2, 1, 0].find(i => tied.includes(i));
    const second = [...scores].sort((a, b) => b - a)[1];
    return { id: TASKS[index].id, category: TASKS[index].label, confidence: best >= 5 && best - second >= 2 ? '高' : best >= 3 ? '中' : '低' };
}
