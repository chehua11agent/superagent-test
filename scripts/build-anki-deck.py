#!/usr/bin/env python3
"""Build a one-click Anki .apkg from the 2607 CET-4 listening words.
Lite deck: Anki built-in TTS for words + bundled audio for the 72 seed examples.
"""
import base64, hashlib, json, os, random, sqlite3, tempfile, time, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'data/cet4-listening'
OUT = ROOT / 'prototype/listening-vocab/downloads'
OUT.mkdir(parents=True, exist_ok=True)
words = json.load(open(DATA / 'words.json'))['words']
families = json.load(open(DATA / 'families.json'))['families']
by_family = {}
for family in families:
    for member in family.get('members', []):
        by_family[member['word'].lower()] = family
audio_map = json.load(open('/tmp/example-audio-map.json')) if Path('/tmp/example-audio-map.json').exists() else {}

now = int(time.time())
now_ms = now * 1000
model_id = 1357913579135
deck_id = 2468024680246
fields = ['Word', 'Phonetic', 'POS', 'Meaning', 'Root', 'Collocations', 'Example', 'Forms', 'Family', 'Audio']
media_names = []
notes = []

for index, word in enumerate(words):
    wid = word['id']
    example = (word.get('examples') or [{}])[0]
    example_en = example.get('en', '')
    example_zh = example.get('zh', '')
    audio_field = ''
    audio_b64 = audio_map.get(example_en)
    if audio_b64:
        filename = f'cet4-example-{wid}.mp3'
        media_names.append((filename, base64.b64decode(audio_b64)))
        audio_field = f'[sound:{filename}]'
    family = by_family.get(wid)
    family_text = ''
    if family:
        family_text = f"{family.get('base', wid)} 家族：" + ' / '.join(f"{m['word']} {m.get('pos','')} {m.get('meaning','')}" for m in family.get('members', []))
    root = word.get('root') or {}
    root_text = (f"{root.get('form','')} — {root.get('note','')}" if root else '')
    forms_text = ' / '.join(f"{f['label']}：{f['w']}" for f in (word.get('forms') or []))
    collocations = '；'.join(word.get('collocations') or [])
    meaning = word.get('meaning', '')
    pos = word.get('pos', '')
    phonetic = word.get('phonetic', '')
    flds = '\x1f'.join([word['word'], phonetic, pos, meaning, root_text, collocations, f"{example_en}\n{example_zh}".strip(), forms_text, family_text, audio_field])
    notes.append((wid, flds, index))

models = {
    str(model_id): {
        'id': model_id, 'name': 'CET4 Listening Word', 'type': 0, 'mod': now, 'usn': 0, 'sortf': 0,
        'did': deck_id,
        'tmpls': [{
            'name': 'Listening', 'ord': 0,
            'qfmt': '<div class="word">{{Word}}</div><div class="phon">{{Phonetic}} <span>{{POS}}</span></div><div class="audio">{{#Audio}}{{Audio}}{{/Audio}}{{^Audio}}{{tts en_US:Word}}{{/Audio}}</div>',
            'afmt': '{{FrontSide}}<hr id="answer"><div class="meaning">{{Meaning}}</div>{{#Root}}<div class="block"><b>词根</b>{{Root}}</div>{{/Root}}{{#Collocations}}<div class="block"><b>搭配</b>{{Collocations}}</div>{{/Collocations}}{{#Example}}<div class="block"><b>例句</b><br>{{Example}}</div>{{/Example}}{{#Forms}}<div class="block"><b>词形</b>{{Forms}}</div>{{/Forms}}{{#Family}}<div class="block"><b>词族</b>{{Family}}</div>{{/Family}}',
            'did': None, 'bqfmt': '', 'bafmt': '', 'bfont': '', 'bsize': 0
        }],
        'flds': [{'name': name, 'ord': i, 'sticky': False, 'rtl': False, 'font': 'Arial', 'size': 20, 'media': []} for i, name in enumerate(fields)],
        'css': '.card{font-family:Arial,"PingFang SC",sans-serif;background:#10131a;color:#e8eef8;text-align:center;padding:24px}.word{font-size:34px;font-weight:700}.phon{color:#8fa3bf;margin:6px 0 14px}.audio{margin:12px}.meaning{font-size:22px;margin:16px 0}.block{text-align:left;max-width:620px;margin:12px auto;padding:10px 12px;border:1px solid #263244;border-radius:8px;line-height:1.6;font-size:15px}.block b{color:#22d3ee;margin-right:8px}',
        'latexPre': '', 'latexPost': '', 'latexsvg': False, 'req': [[0, 'all', [0]]], 'tags': [], 'vers': []
    }
}
decks = {
    str(deck_id): {
        'id': deck_id, 'name': 'CET4 听力词汇 2607（15 天）', 'mod': now, 'usn': 0, 'desc': '按听力语境整理；Anki TTS 读单词，72 个精讲例句带音频。', 'dyn': 0,
        'collapsed': False, 'browserCollapsed': False, 'newToday': [0, 0], 'revToday': [0, 0], 'lrnToday': [0, 0], 'timeToday': [0, 0], 'conf': 1, 'extendNew': 10, 'extendRev': 50
    }
}
dconf = {'1': {'id': 1, 'name': 'Default', 'mod': 0, 'usn': 0, 'maxTaken': 60, 'autoplay': True, 'timer': 0, 'replayq': True, 'dyn': False,
    'new': {'delays': [1, 10], 'ints': [1, 4, 7], 'initialFactor': 2500, 'order': 1, 'perDay': 20},
    'rev': {'perDay': 200, 'ease4': 1.3, 'fuzz': 0.05, 'minSpace': 1, 'ivlFct': 1, 'maxIvl': 36500, 'bury': True, 'hardFactor': 1.2},
    'lapse': {'delays': [10], 'mult': 0, 'minInt': 1, 'leechFails': 8, 'leechAction': 0}, 'conf': {}, 'tags': []}}
conf = {'nextPos': 1, 'estTimes': {}, 'activeDecks': [deck_id], 'curDeck': deck_id, 'newSpread': 0, 'collapseTime': 1200, 'timeLim': 0, 'schedVer': 1, 'dueCounts': True}

with tempfile.TemporaryDirectory() as temp:
    db_path = Path(temp) / 'collection.anki2'
    db = sqlite3.connect(db_path)
    db.executescript('''
    CREATE TABLE col (id integer primary key, crt integer, mod integer, scm integer, ver integer, dty integer, usn integer, ls integer, conf text, models text, decks text, dconf text, tags text);
    CREATE TABLE notes (id integer primary key, guid text, mid integer, mod integer, usn integer, tags text, flds text, sfld integer, csum integer, flags integer, data text);
    CREATE TABLE cards (id integer primary key, nid integer, did integer, ord integer, mod integer, usn integer, type integer, queue integer, due integer, ivl integer, factor integer, reps integer, lapses integer, left integer, odue integer, odid integer, flags integer, data text);
    CREATE TABLE revlog (id integer primary key, cid integer, usn integer, ease integer, ivl integer, lastIvl integer, factor integer, time integer, type integer);
    CREATE TABLE graves (usn integer, oid integer, type integer);
    ''')
    db.execute('INSERT INTO col VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', (1, now, now_ms, now_ms, 11, 0, 0, 0, json.dumps(conf), json.dumps(models), json.dumps(decks), json.dumps(dconf), '{}'))
    for idx, (wid, flds, order) in enumerate(notes):
        nid = int(time.time() * 1000) + idx
        guid = hashlib.sha1(wid.encode()).hexdigest()[:12]
        csum = int(hashlib.sha1(flds.split('\x1f')[0].encode()).hexdigest()[:8], 16)
        db.execute('INSERT INTO notes VALUES (?,?,?,?,?,?,?,?,?,?,?)', (nid, guid, model_id, now, 0, '', flds, 0, csum, 0, ''))
        db.execute('INSERT INTO cards VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', (nid + 1, nid, deck_id, 0, now, 0, 0, 0, order, 0, 0, 0, 0, 0, 0, 0, 0, ''))
    db.commit(); db.close()

    with zipfile.ZipFile(OUT / 'cet4-listening-2607.apkg', 'w', zipfile.ZIP_DEFLATED) as z:
        z.write(db_path, 'collection.anki2')
        media = {}
        for i, (filename, data) in enumerate(media_names):
            media[str(i)] = filename
            z.writestr(str(i), data)
        z.writestr('media', json.dumps(media, ensure_ascii=False))
print('wrote', OUT / 'cet4-listening-2607.apkg', 'notes', len(notes), 'media', len(media_names))
