# 從 Dokkan-Z 清單產生 js/data/cards.js。圖片仍放在原資料夾，由 cards 連接指向。
import csv
import json
import os
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CSV_PATH = Path(r'C:\Users\user\Desktop\Dokkan-Z卡片') / '清單.csv'
OUT_PATH = ROOT / 'js' / 'data' / 'cards.js'
ART_DIR = ROOT / 'art'
SUPER_PATH = Path(__file__).resolve().parent / 'super_attacks.json'
ATTACK_PATH = Path(__file__).resolve().parent / 'attack_names.json'

SAGA = {
    '01_賽亞人篇': 'saiyan',
    '02_那美克星篇': 'namek',
    '03_人造人沙魯篇': 'cell',
    '04_魔人布歐篇': 'buu',
}

# 屬性沿用七龍珠的五色：力紅、速藍、技綠、體黃、知紫。技能跟珠色同一邊。
ATTR = {
    'STR': ('red', 'atk', '氣功', '火珠傷害'),
    'AGL': ('blue', 'shield', '氣壁', '水珠獲得的護盾'),
    'TEQ': ('green', 'heal', '氣療', '木珠回復量'),
    'PHY': ('yellow', 'atk', '光彈', '光珠傷害'),
    'INT': ('purple', 'atk', '暗擊', '闇珠傷害'),
}

ATK = {'R': 120, 'SR': 168, 'SSR': 220, 'UR': 280, 'LR': 340}
SKILL = {'R': 0.12, 'SR': 0.20, 'SSR': 0.28, 'UR': 0.36, 'LR': 0.44}
RANK = {'R': 2, 'SR': 3, 'SSR': 4, 'UR': 5, 'LR': 6}

PHRASES = {
    'Great Saiyaman 1 & 2': '偉大的賽亞人1號與2號',
    'Great Saiyaman 2/1': '偉大的賽亞人2號／1號',
    'Great Saiyaman 1': '偉大的賽亞人1號',
    'Great Saiyaman 2': '偉大的賽亞人2號',
    'Great Saiyaman': '偉大的賽亞人',
    'Super Saiyan 3': '超級賽亞人3',
    'Super Saiyan 2': '超級賽亞人2',
    'Super Saiyan': '超級賽亞人',
    'Golden Frieza': '黃金弗利沙',
    'Mecha Frieza': '機械弗利沙',
    'Frieza Soldier': '弗利沙兵',
    'Perfect Cell': '完全體沙魯',
    'Cell Jr.': '沙魯小子',
    'Ultimate Gohan': '究極孫悟飯',
    'Mighty Mask': '強力假面',
    'Super Vegito': '超級貝吉特',
    'Super Vegeta': '超級貝吉塔',
    'Super Trunks': '超級特蘭克斯',
    'Super Zarbon': '超級薩博',
    'Majin Vegeta': '魔人貝吉塔',
    'Majin Buu': '魔人布歐',
    'Mr. Buu': '布歐先生',
    'Buu (Super)': '超布歐',
    'Buu (Kid)': '小布歐',
    'Captain Ginyu': '基紐隊長',
    'King Cold': '科德大王',
    'Dr. Gero': '格羅博士',
    'Grand Supreme Kai': '大界王神',
    'West Supreme Kai': '西界王神',
    'South Supreme Kai': '南界王神',
    'Supreme Kai': '界王神',
    'Kibito Kai': '基比特神',
    "Babidi's Fighter": '巴比迪的戰士',
    'Spy Robot': '間諜機器人',
    'Babidi': '巴比迪',
    'Dabura': '達普拉',
    'Spopovich': '史波波維奇',
    'Pui Pui': '普伊普伊',
    'Yajirobe': '亞奇洛貝',
    'Saibaiman': '栽培曼',
    'Chiaotzu': '餃子',
    'Krillin': '克林',
    'Piccolo': '比克',
    'Yamcha': '樂平',
    'Raditz': '拉帝茲',
    'Vegeta': '貝吉塔',
    'Gotenks': '悟天克斯',
    'Vegito': '貝吉特',
    'Trunks': '特蘭克斯',
    'Gohan': '孫悟飯',
    'Goten': '孫悟天',
    'Goku': '孫悟空',
    'Frieza': '弗利沙',
    'Cell': '沙魯',
    'Nappa': '那巴',
    'Tien': '天津飯',
    'Bulma': '布爾瑪',
    'Videl': '比迪麗',
    'Hercule': '撒旦',
    'Recoome': '利庫姆',
    'Burter': '巴特',
    'Jeice': '吉斯',
    'Guldo': '古杜',
    'Zarbon': '薩博',
    'Dodoria': '多多利亞',
    'Appule': '阿普爾',
    'Dende': '丹丹',
    'Nail': '內爾',
    'Kibito': '基比特',
    'Yakon': '亞空',
    'Yamu': '亞姆',
    'Jewel': '珠兒',
    'Killa': '奇拉',
    'Pintar': '品塔',
    'Cui': '基烏伊',
    'Ginyu': '基紐',
    'Pan': '潘',
    'Uub': '烏布',
    'Buu': '布歐',
    'Androids': '人造人',
    'Android': '人造人',
    '(South Supreme Kai)': '（南界王神）',
    '(Ultimate Gohan)': '（究極悟飯）',
    '(Ginyu Force)': '（基紐特戰隊）',
    '(Dokkan Butoden)': '（鬥傳）',
    '(Giant Ape)': '（大猿）',
    '(Perfect Form)': '（完全體）',
    '(Final Form)': '（最終形態）',
    '(Full Power)': '（全力）',
    '(Pure Evil)': '（純惡）',
    '(1st Form)': '（第一形態）',
    '(2nd Form)': '（第二形態）',
    '(3rd Form)': '（第三形態）',
    '(Kaioken)': '（界王拳）',
    '(Gotenks)': '（悟天克斯）',
    '(Piccolo)': '（比克）',
    '(Failure)': '（失敗）',
    '(Future)': '（未來）',
    '(Candy)': '（糖果）',
    '(Youth)': '（少年）',
    '(Angel)': '（天使）',
    '(Super)': '（超級）',
    '(Good)': '（善）',
    '(Teen)': '（青年）',
    '(Kid)': '（幼年）',
    '(SS2)': '（超2）',
    '(SS)': '（超賽）',
    '[AGL]': '（速）',
    '[TEQ]': '（技）',
    '[INT]': '（知）',
    '[STR]': '（力）',
    '[PHY]': '（體）',
}


def is_later_form(earlier, later):
    # 覺醒鏈：同篇章、同屬性，編號 +10（或舊卡的 +3000000），稀有度不下降。
    # 交換／變身的最終卡會在名字後面加上 /。
    if later['type'] != earlier['type'] or later['saga'] != earlier['saga']:
        return False
    if RANK[later['rarity']] < RANK[earlier['rarity']]:
        return False
    gap = int(later['art_id']) - int(earlier['art_id'])
    if gap == 10 and (
        later['name'] == earlier['name'] or later['name'].startswith(earlier['name'] + '/')
    ):
        return True
    return gap == 3000000


def keep_rows(rows):
    by_id = {int(row['art_id']): row for row in rows}
    earlier_ids = set()
    for row in rows:
        art_id = int(row['art_id'])
        for gap in (10, 3000000):
            later = by_id.get(art_id + gap)
            if later and is_later_form(row, later):
                earlier_ids.add(row['art_id'])
                break
    best = {}
    for row in rows:
        if row['art_id'] in earlier_ids:
            continue
        atk = ATK[row['rarity']] + (int(row['art_id']) % 13) - 6
        score = (RANK[row['rarity']], atk, int(row['art_id']))
        key = (row['saga'], translate(row['name']))
        current = best.get(key)
        if current is None or score > current[0]:
            best[key] = (score, row)
    order = {row['art_id']: index for index, row in enumerate(rows)}
    return sorted((item[1] for item in best.values()), key=lambda row: order[row['art_id']])


def translate(name):
    text = ' '.join(name.split())
    for src, dst in sorted(PHRASES.items(), key=lambda item: len(item[0]), reverse=True):
        text = text.replace(src, dst)
    text = text.replace(' & ', '與').replace(' + ', '、').replace('/', '／')
    text = text.replace('(', '（').replace(')', '）')
    text = re.sub(r'#(\d+)', r'\1號', text)
    text = re.sub(r'\s+', '', text)
    return text


def publish_art(card_id, relative):
    # 原檔名有 #、+、[]。瀏覽器把 # 當成網址片段，圖會載不到。改連到 art/編號.png。
    src = ROOT / 'cards' / relative.replace('\\', '/')
    kind = 'icon' if '/小icon/' in relative.replace('\\', '/') else 'card'
    dest = ART_DIR / f'{card_id}-{kind}.png'
    if not src.is_file():
        raise SystemExit(f'missing art {src}')
    ART_DIR.mkdir(exist_ok=True)
    if dest.exists():
        dest.unlink()
    try:
        os.link(src, dest)
    except OSError:
        shutil.copy2(src, dest)
    return f'art/{dest.name}'


def attack_key(name):
    text = re.sub(r'\s+', ' ', name).strip()
    return re.sub(r' \(Extreme\)$', '', text)


def load_attacks():
    names = json.loads(ATTACK_PATH.read_text(encoding='utf-8'))
    moves = json.loads(SUPER_PATH.read_text(encoding='utf-8'))
    return names, moves


def join_attacks(names, table, missing):
    out = []
    for name in names:
        if name == 'None':
            continue
        key = attack_key(name)
        text = table.get(key)
        if not text:
            missing.append(key)
            continue
        if text not in out:
            out.append(text)
    return '、'.join(out)


def build():
    cards = []
    leftovers = []
    missing_attacks = []
    published = set()
    attack_table, supers = load_attacks()
    with CSV_PATH.open(encoding='utf-8-sig', newline='') as handle:
        source = list(csv.DictReader(handle))
    for row in keep_rows(source):
        rarity = row['rarity']
        attr, skill_type, skill_name, skill_verb = ATTR[row['type']]
        skill_value = SKILL[rarity]
        atk = ATK[rarity] + (int(row['art_id']) % 13) - 6
        name = translate(row['name'])
        odd = re.findall(r'[A-Za-z]{2,}', name)
        if odd:
            leftovers.append((odd, row['name'], name))
        percent = round(skill_value * 100)
        moves = supers.get(row['art_id'])
        if not moves:
            missing_attacks.append(row['art_id'] + ' ' + name)
            moves = {'super': [], 'ultra': []}
        cards.append({
            'id': row['art_id'],
            'name': name,
            'attr': attr,
            'atk': atk,
            'rarity': rarity,
            'skillType': skill_type,
            'skillValue': skill_value,
            'skill': f'{skill_name}：{skill_verb} +{percent}%。',
            'super': join_attacks(moves['super'], attack_table, missing_attacks),
            'ultra': join_attacks(moves['ultra'], attack_table, missing_attacks),
            'saga': SAGA[row['saga']],
            'card': publish_art(row['art_id'], row['card_file']),
            'icon': publish_art(row['art_id'], row['icon_file']),
        })
        published.add(f"{row['art_id']}-card.png")
        published.add(f"{row['art_id']}-icon.png")
    if leftovers:
        for odd, src, name in leftovers:
            print('UNTRANSLATED', odd, '<=', ' '.join(src.split()))
            print('  ->', name)
        raise SystemExit(1)
    if ART_DIR.is_dir():
        for child in ART_DIR.glob('*.png'):
            if child.name not in published:
                child.unlink()
    if missing_attacks:
        for item in missing_attacks:
            print('MISSING ATTACK', item)
        raise SystemExit(1)
    lines = [
        '// 由 tools/build_cards.py 產生。必殺技名稱來自 dokkanstats。同一覺醒鏈只留最終形態，同篇章同名只留稀有度最高的一張。',
        'export const CARDS = ' + json.dumps(cards, ensure_ascii=False, indent=2) + ';',
        '',
    ]
    OUT_PATH.write_text('\n'.join(lines), encoding='utf-8')
    longest = max(cards, key=lambda card: len(card['name']))
    print(f'wrote {len(cards)} cards, longest {len(longest["name"])} {longest["name"]}')


if __name__ == '__main__':
    build()
