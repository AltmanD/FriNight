const criticismZh = /不对|错了|不行|又错|还是不行|搞错|别这样|停下来|回滚|撤销|重来|没听懂|太差|难用/;
const criticismEn = /\b(wrong|incorrect|not right|that's not|undo|revert|still broken|didn't work|not working|nope)\b/i;
const praiseZh = /完美|太好了|太棒了|厉害|优秀|漂亮|正是我要的|就是这样|谢谢|感谢|辛苦了|好耶/;
const praiseEn = /\b(perfect|great|awesome|excellent|nice work|good job|well done|exactly|thanks|thank you|looks good|love it)\b/i;
export function classifyPrompt(text) {
    const t = String(text || '');
    return criticismZh.test(t) || criticismEn.test(t) ? 'criticism' : praiseZh.test(t) || praiseEn.test(t) ? 'praise' : 'neutral';
}
export function emptySentiment() { return { praise: 0, criticism: 0, neutral: 0 }; }
