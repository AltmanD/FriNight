"""用仓库的合成周报和浏览器实际下载的 GIF、PNG 生成 README 动图。"""

import argparse
import math
import re
import subprocess
from functools import lru_cache
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageSequence
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SIZE = (760, 530)


def capture(page, url):
    with page.expect_response('**/report.json*') as response:
        page.goto(url)
    report = response.value.json()
    if report['meta']['demo'] is not True or report['share']['demo'] is not True:
        raise ValueError('只允许截取合成演示报告')

    pictures = {}
    for i, scene in enumerate(report['scenes']):
        name = scene['id']
        page.locator('#progress a').nth(i).click()
        page.locator(f'.scene-{name}.is-current .demo-label').wait_for()
        if name == 'scale':
            days = report['metrics']['rhythm']['daily']
            if len(days) != 7 or page.locator('.day').count() != 7:
                raise ValueError('演示周报应展示七个自然日')
            page.locator('#daily-details').click()
            totals = page.locator('.daily-table tfoot td').all_text_contents()
            for col, key in enumerate(('turns', 'toolCalls')):
                expected = report['metrics']['scale'][key]
                if sum(day[key] for day in days) != expected or int(totals[col].replace(',', '')) != expected:
                    raise ValueError('分日明细与周报总量不一致')
            page.keyboard.press('Escape')
            page.locator('dialog').wait_for(state='detached')
            page.locator('#daily-details').blur()
            page.locator('#compare').click()
            previous = report['metrics']['comparison']['turns']
            values = page.locator('.comparison-table tbody tr').first.locator('td').all_text_contents()
            if [int(value.replace(',', '')) for value in values[:2]] != [previous, report['metrics']['scale']['turns']]:
                raise ValueError('上周与本周回合数不一致')
            pictures['comparison'] = Image.open(BytesIO(page.screenshot(animations='disabled'))).convert('RGB')
            page.keyboard.press('Escape')
            page.locator('dialog').wait_for(state='detached')
            page.locator('#compare').blur()
        if name == 'tasks':
            if page.locator('.task-rank-button').count() != len(scene['pie']):
                raise ValueError('任务列表未覆盖全部类别')
        if name == 'work':
            page.locator('#redact-toggle').check()
            aliases = [project['alias'] for project in scene['projects']]
            if page.locator('.scene-work tbody th').all_text_contents() != aliases:
                raise ValueError('未能隐藏项目名')
        if name != 'you':
            page.evaluate('document.fonts.ready')
            pictures[name] = Image.open(BytesIO(page.screenshot(animations='disabled'))).convert('RGB')

    def download(selector):
        with page.expect_download(timeout=90000) as event:
            page.locator(selector).click()
        return Image.open(event.value.path())

    with page.expect_response('**/share.json*') as share:
        page.locator('#share-button').click()
    if share.value.json() != report['share']:
        raise ValueError('分享数据与合成报告不一致')
    # README 展示带署名的样例，日常分享仍保持个人模式。
    page.get_by_role('switch', name='FriNight 署名').check()
    page.get_by_role('heading', name='品牌展示').wait_for()
    page.locator('[data-theme=night]').click()
    page.locator('[data-theme=night][aria-pressed=true]').wait_for()
    with download('.recap-actions .gif') as gif:
        if gif.format != 'GIF' or gif.size != (450, 800) or gif.n_frames != 150:
            raise ValueError('动画周报应为 450 × 800 的 150 帧 GIF')
        # 在 4.5 秒和 13.4 秒取样，避开分镜转场。
        for name, index in [('usage', 45), ('persona', 134)]:
            gif.seek(index)
            pictures[name] = gif.convert('RGB')
    page.get_by_role('button', name='分享图', exact=True).click()
    page.locator('[data-theme=sunset]').click()
    page.locator('[data-theme=sunset][aria-pressed=true]').wait_for()
    with download('.share-actions a') as card:
        if card.format != 'PNG' or card.size != (1080, 1920):
            raise ValueError('分享图应为 1080 × 1920 的 PNG')
        pictures['card'] = card.convert('RGB')
    page.keyboard.press('Escape')
    page.locator('dialog').wait_for(state='detached')
    page.locator('#progress a').first.click()
    page.locator('#library').click()
    page.locator('.library > a').first.wait_for()
    pictures['library'] = Image.open(BytesIO(page.screenshot(animations='disabled'))).convert('RGB')
    with page.expect_response('**/report.json*') as response:
        page.locator('.period-links a').last.click()
    annual = response.value.json()
    if annual['meta']['demo'] is not True or annual['meta']['range']['kind'] != 'year':
        raise ValueError('只允许截取合成年度回顾')
    page.locator('.monthly').wait_for()
    if page.locator('.monthly .day').count() != len(annual['metrics']['year']['months']):
        raise ValueError('月份数量与年度回顾不一致')
    page.evaluate('document.fonts.ready')
    pictures['annual'] = Image.open(BytesIO(page.screenshot(animations='disabled'))).convert('RGB')
    return report, pictures


def preview(channel):
    command = ['node', 'scripts/preview.js', '--port', '0']
    with subprocess.Popen(command, cwd=ROOT, stdout=subprocess.PIPE, encoding='utf8') as server:
        try:
            header = server.stdout.readline()
            url = server.stdout.readline().strip().split('?')[0]
            if '演示数据' not in header or not re.fullmatch(r'http://127\.0\.0\.1:\d+/?', url):
                raise RuntimeError('未能启动本机演示服务')
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(channel=channel)
                page = browser.new_page(viewport={'width': 390, 'height': 720}, device_scale_factor=3,
                                        reduced_motion='reduce', timezone_id='Asia/Shanghai')
                result = capture(page, url)
                browser.close()
                return result
        finally:
            server.terminate()


@lru_cache
def font(size, weight, family):
    face = ImageFont.truetype(ROOT / 'web/fonts' / f'{family}-variable.woff2', size)
    face.set_variation_by_axes([weight])
    return face


def slide(counter, title, first, second, picture):
    # 以两倍尺寸排版，让中英文按可见字形对齐，最后统一缩小。
    page = Image.new('RGB', (1520, 1060), '#E8EEE5')
    draw = ImageDraw.Draw(page)

    def text(x, y, value, size, weight, family='noto-sans-sc', right=False):
        face = font(size, weight, family)
        left, top, x2, y2 = face.getbbox(value)
        label = Image.new('RGBA', (x2 - left + 6, y2 - top + 6))
        ImageDraw.Draw(label).text((3 - left, 3 - top), value, font=face, fill='#10392F')
        label = label.crop(label.getbbox())
        label.thumbnail((806, label.height), Image.Resampling.LANCZOS)
        page.paste(label, (x - label.width if right else x, round(y - label.height / 2)), label)

    for i in range(4):
        dx, dy = math.cos(i * math.pi / 4) * 20, math.sin(i * math.pi / 4) * 20
        draw.line((90 - dx, 69 - dy, 90 + dx, 69 + dy), '#087B53', 7)
        for x, y in [(90 - dx, 69 - dy), (90 + dx, 69 + dy)]:
            draw.ellipse((x - 3.5, y - 3.5, x + 3.5, y + 3.5), '#087B53')
    text(127, 70, 'FriNight', 56, 800, 'manrope')
    text(1454, 70, counter, 40, 650, right=True)
    draw.line((66, 135, 1454, 135), '#B6C7B9', 2)
    text(72, 455, title, 86, 800)
    text(74, 582, first, 46, 500)
    if second:
        text(74, 664, second, 46, 500)
    image = picture.copy()
    image.thumbnail((482, 850), Image.Resampling.LANCZOS)
    x, y = 1172 - image.width // 2, 597 - image.height // 2
    page.paste(image, (x, y))
    draw.rounded_rectangle((x - 2, y - 2, x + image.width + 1, y + image.height + 1),
                           10, outline='#BBCCBF', width=3)
    return page.resize(SIZE, Image.Resampling.LANCZOS)


def encode(series, delay, rows):
    frames = [slide(f'{series}  ·  {i} / {len(rows)}', *row) for i, row in enumerate(rows, 1)]
    data = BytesIO()
    frames[0].save(data, 'GIF', save_all=True, append_images=frames[1:], duration=delay,
                   disposal=2, loop=0, optimize=True)
    with Image.open(data) as gif:
        if gif.n_frames != len(rows) or gif.size != SIZE or gif.info.get('loop') != 0:
            raise ValueError(f'{series}的帧数、尺寸或循环设置错误')
        for frame in ImageSequence.Iterator(gif):
            frame.load()
            if frame.info['duration'] != delay:
                raise ValueError(f'{series}的帧时长错误')
    return data.getvalue()


def build(report, images):
    share = report['share']
    stats = {item['key']: item['display'] for item in share['stats']}
    scenes = {scene['id']: scene for scene in report['scenes']}
    latest = scenes['rhythm']['latest']
    turns = report['metrics']['rhythm']['latest']['sessionTurns']
    tasks = scenes['tasks']['pie'][:3]
    top = tasks[0]
    others = '，'.join(f"{item['label']}占 {item['display']}" for item in tasks[1:])
    split = scenes['together']['split']
    total = report['metrics']['collaboration']['D']
    project = scenes['work']['projects'][0]
    persona = share['persona']['name']
    rate = stats['autoApproveRate']
    first, comma, second = f"「{share['wish']['text']}」".partition('，')

    quick = encode('功能演示', 3100, [
        ('哪天聊得最多？', '点选日期查看回合和工具调用，', '还可以对比两款工具的用量。', images['scale']),
        ('比上周忙吗？', '对照相邻的两个七天，', '看看回合、调用和用量变化。', images['comparison']),
        ('翻翻往期周报', '档案只保存在本机，', '隐藏项目名和会话标题。', images['library']),
        ('这一年的节奏', '逐月查看对话回合，', '统计以本机保留的记录为准。', images['annual']),
        ('本周协作画像', f'这周有 {rate} 的操作自动放行，', f'匹配到「{persona}」。', images['persona']),
        ('15 秒动画周报', '视频可以搭配音乐，', 'GIF 则是无声循环播放。', images['usage']),
        ('挑个喜欢的主题', '暖纸、星夜、落日都能导出', '视频、GIF 和静态分享图。', images['card']),
    ])
    content = encode('周报内容', 2800, [
        (f"{share['hero']['display']} 个回合", f"{stats['sessions']} 个主会话，{stats['tokens']} Tokens，",
         f"按公开价格估算花费 {stats['cost']}。", images['scale']),
        (f"最晚 {latest['display']} 收工", f'那天最后一段会话有 {turns} 个回合，',
         f"当时在{latest['activity']}。", images['rhythm']),
        (f"{top['display']} 的会话在{top['label']}", f"{top['sessionDisplay']}用于{top['label']}，",
         f'{others}。', images['tasks']),
        (f'{rate} 自动放行', f'Claude Code 记录了 {total} 次操作，',
         f"{split['right']['display']} 次自动放行，{split['left']['display']} 次需过目。", images['together']),
        (f"{project['alias']} 占 {project['display']}", f"{project['alias']} 有 {project['turnsDisplay']} 个回合。",
         '项目名可以用代号显示。', images['work']),
        (f'这周是{persona}', first + comma, second, images['persona']),
    ])
    return {'quick-start.gif': quick, 'report-desktop-mobile.gif': content}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--channel', help='使用已安装的浏览器，例如 msedge 或 chrome')
    parser.add_argument('--output', type=Path, default=ROOT / 'docs/assets', help='输出目录，默认 docs/assets')
    args = parser.parse_args()
    files = build(*preview(args.channel))
    args.output.mkdir(parents=True, exist_ok=True)
    for filename, content in files.items():
        target = args.output / filename
        target.write_bytes(content)
        print(target, len(content), 'bytes')
