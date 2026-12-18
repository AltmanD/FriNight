import { fnv1a32 } from '../util.js';

// The third line is reserved for the matching weekly signal, when specified.
const catalog = {
    delegator: {
        name: '甩手掌柜', short: '方向你来定，执行交给它。', long: '你把方向盘交出去，只在关键时刻踩一脚刹车。',
        lines: ['下周继续放手，让它多跑两步。', '我来定方向，它来把事情做完。', '我定方向，它们分头做。'],
        match: m => m.scale.subagentRuns > 0,
    },
    reviewer: {
        name: '严格评审官', short: '错的东西，过不了你这关。', long: '错误活不过第二轮，你就是它最怕的 reviewer。',
        lines: ['下周也一样，先拿个例子跑给我看。', '交卷之前，再一起核对一遍。', '这一步先停一下，我们换个做法。'],
        match: m => m.collaboration.labels.reject > 0,
    },
    craftsman: {
        name: '细节控', short: '它写的每一行，你都要过目。', long: '它写的每一行，你都要亲手过一遍。',
        lines: ['下周争取让它的初稿更接近定稿。', '再看一遍，还有一处可以更顺。', '初稿交给它，最后几笔我来。'],
        match: m => m.collaboration.labels.modify > 0,
    },
    nightowl: {
        name: '夜行动物', short: '夜深了，你们还在干活。', long: '城市安静下来，你的 agent 才开始上班。',
        lines: ['下周争取在午夜前收工。', '夜里的灵感，留一点给白天。', '凌晨的想法记下了，睡醒接着聊。'],
        match: m => m.rhythm.peakHour != null && m.rhythm.peakHour < 4,
    },
    cheerleader: {
        name: '夸夸搭档', short: '夸得越多，它越起劲。', long: '你从不吝啬夸奖，它也越干越起劲。',
        lines: ['这次做得好，下周还要夸。', '这一句「做得好」，值得单独说。', '这周夸了好几回，回回都是真心的。'],
        match: m => m.sentiment.praise >= 3,
    },
    deepdiver: {
        name: '长聊选手', short: '一段对话，聊进细处。', long: '这周至少一半的回合，落在同一段长对话里。',
        lines: ['顺着这条线，下周还能往深处问。', '这一长串追问，先在这里夹个书签。', '这一周的对话，都接在同一条线上。'],
        match: m => m.scale.sessions === 1,
    },
    multitasker: {
        name: '多线搭档', short: '好几处开工，都有下文。', long: '这周至少三个项目，各自分到了五分之一的回合。',
        lines: ['几条线都留了头，下周接着做。', '换个项目，也换个脑筋。', '忙了好几天，下周挑一条线接着做。'],
        match: m => m.rhythm.activeDays >= 4,
    },
    reader: {
        name: '资料侦探', short: '读懂一份，再翻下一份。', long: '阅读和翻译占了这周大半的会话，你把资料一份份读了下来。',
        lines: ['这页弄懂了，下周再翻一页。', '读到好问题，先在页边记一笔。', '这一周的会话，合起来像一本读书笔记。'],
        match: m => m.tasks.items.length === 1 && m.tasks.items[0].id === 'reading',
    },
    steady: {
        name: '稳健搭子', short: '放手与把关，刚刚好。', long: '该放权放权，该出手出手，节奏刚刚好。',
        lines: ['下周还是这个节奏，刚刚好。', '下周见，咱们接着聊。', '这周只聊了几句，下回再慢慢展开。'],
        match: m => m.scale.turns > 0 && m.scale.turns < 5,
    },
    resting: {
        name: '休息中', short: '这周，把时间留给自己。', long: '这周你把时间留给了自己。',
        lines: ['下周见，先好好休息。', '充完电，下周再一起干活。', '这周留白，下次有想法再开聊。'],
    },
};

export function matchPersonaCopy(id, metrics, localFrom, annual = false) {
    const entry = Object.hasOwn(catalog, id) ? catalog[id] : catalog.steady;
    const { name, short: taglineShort, long: tagline, lines, match } = entry;
    const generalCount = match ? lines.length - 1 : lines.length;
    const index = match?.(metrics) ? lines.length - 1 : fnv1a32(localFrom + '|' + id) % generalCount;
    if (annual && id === 'resting') return {
        persona: { id, name: '暂无画像', taglineShort: '没有找到会话记录。', tagline: '本机没有保留这一年的会话记录。' },
        options: ['等有了新记录，再来看看。'], index: 0,
    };
    const copy = text => annual ? text.replaceAll('下周', '来年').replaceAll('这一周', '这一年').replaceAll('这周', '这一年') : text;
    return { persona: { id, name, taglineShort: copy(taglineShort), tagline: copy(tagline) }, options: lines.map(copy), index };
}
