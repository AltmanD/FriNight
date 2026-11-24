const STOPWORDS = new Set([
    'the', 'and', 'for', 'that', 'this', 'with', 'you', 'are', 'can', 'please', 'help', 'code', 'file',
    'from', 'have', 'has', 'was', 'were', 'will', 'would', 'should', 'could', 'not', 'but', 'all',
    'any', 'how', 'what', 'why', 'when', 'where', 'which', 'who', 'use', 'using', 'make', 'need',
    'want', 'just', 'like', 'get', 'into', 'out', 'about', 'there', 'their', 'them', 'they', 'your',
    'our', 'its', 'it\'s', 'i', 'me', 'my', 'we', 'us', 'to', 'of', 'in', 'on', 'at', 'is', 'be',
    'do', 'does', 'did', 'an', 'a', 'or', 'if', 'then', 'so', 'as', 'by', 'up', 'one', 'two',
    '这个', '一个', '我们', '你们', '他们', '我', '你', '他', '她', '它', '的', '了', '是', '在',
    '可以', '帮我', '一下', '需要', '问题', '看看', '然后', '现在', '什么', '怎么', '为什么', '如何',
    '这里', '那里', '还是', '就是', '不要', '没有', '已经', '因为', '所以', '但是', '如果', '以及',
    '进行', '使用', '通过', '时候', '可能', '应该', '比较', '一些', '这个项目', '代码', '文件',
    '请', '麻烦', '谢谢', '好的', '继续', '不用', '能否', '是否', '有个', '一下下',
]);
let segmenter = null;
try {
    segmenter = new Intl.Segmenter('zh', { granularity: 'word' });
}
catch {
    segmenter = null;
}
function segment(text) {
    const clean = String(text || '')
        .slice(0, 2000)
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/https?:\/\/\S+/g, ' ');
    if (segmenter) {
        const out = [];
        for (const part of segmenter.segment(clean)) {
            if (part.isWordLike)
                out.push(part.segment);
        }
        return out;
    }
    return clean.split(/[^\p{L}\p{N}_]+/u).filter(Boolean);
}
function isUseful(word) {
    const w = String(word || '').trim();
    if (w.length < 2 || w.length > 24)
        return false;
    if (/^\d+$/.test(w))
        return false;
    if (/^[\W_]+$/.test(w))
        return false;
    if (STOPWORDS.has(w.toLowerCase()))
        return false;
    if (/[㐀-鿿]/.test(w))
        return w.length >= 2;
    return /^[a-zA-Z][a-zA-Z0-9'_.-]{2,}$/.test(w);
}
export function extractKeywords(texts, limit = 12) {
    const counts = new Map();
    for (const text of texts) {
        const local = new Map();
        for (const raw of segment(text)) {
            const w = raw.toLowerCase();
            if (!isUseful(w))
                continue;
            local.set(w, (local.get(w) || 0) + 1);
        }
        for (const [w, c] of local) {
            counts.set(w, (counts.get(w) || 0) + Math.min(c, 3));
        }
    }
    return [...counts.entries()]
        .filter(([, c]) => c >= 2)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
        .slice(0, limit)
        .map(([word, count]) => ({ word, count }));
}
