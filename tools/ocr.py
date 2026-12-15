"""把攻略裡的圖片做文字辨識（OCR），結果存在 repo，不會動到 Google Doc。

- data/ocr.json：圖片內容雜湊 → 辨識出的文字（同一張圖只辨識一次，換圖才重新辨識）
- data/images.json：每張圖片目前在哪份文件、哪個分頁、第幾張（每次都重建，文件增刪圖片也對得上）
- img/ocr/<雜湊>.webp：縮小後的圖片，給網站顯示
用法：APPS_SCRIPT_URL=... python tools/ocr.py [每次最多辨識幾張，預設 200]
"""
import base64, io, json, os, sys, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
URL = os.environ.get('APPS_SCRIPT_URL', '').strip()
LIMIT = int(sys.argv[1]) if len(sys.argv) > 1 else 200


def call(**params):
    with urllib.request.urlopen(URL + '?' + urllib.parse.urlencode(params), timeout=330) as r:
        data = json.loads(r.read().decode('utf-8'))
    if 'error' in data:
        raise RuntimeError(data['error'])
    return data


def main():
    if not URL:
        print('沒有 APPS_SCRIPT_URL，略過 OCR')
        return
    from PIL import Image
    from opencc import OpenCC
    from rapidocr_onnxruntime import RapidOCR

    s2t = OpenCC('s2tw')
    eng = RapidOCR()
    sources = json.loads((ROOT / 'data/sources.json').read_text('utf-8'))
    cache_path = ROOT / 'data/ocr.json'
    cache = json.loads(cache_path.read_text('utf-8')) if cache_path.exists() else {}
    out_dir = ROOT / 'img/ocr'
    out_dir.mkdir(parents=True, exist_ok=True)

    placements, done, failed = [], 0, 0
    for src in sources:
        old_path = ROOT / 'data/images.json'
        old = json.loads(old_path.read_text('utf-8')) if old_path.exists() else []
        try:
            tab_ids = [t['id'] for t in call(id=src['id'])['tabs']]
        except Exception as e:  # 一份失敗就沿用舊的位置資料
            print(f"{src['name']}: 讀分頁失敗 {e}")
            placements += [p for p in old if p['doc'] == src['name']]
            continue
        # 一個分頁一個分頁列圖片，避免整份文件一次列太久而逾時
        tabs = []
        for tid in tab_ids:
            try:
                got = call(id=src['id'], images=1, tab=tid).get('tabs', [])
                got = [t for t in got if t['id'] == tid]
                if got and 'images' not in got[0]:
                    raise RuntimeError('Apps Script 還是舊版（沒有圖片功能），請更新並部署新版本')
                tabs += got
            except Exception as e:  # 這個分頁失敗就沿用它舊的位置資料
                print(f"  分頁 {tid} 列圖片失敗 {e}")
                placements += [p for p in old if p['doc'] == src['name'] and p['tab'] == tid]
        n = 0
        for tab in tabs:
            for img in tab['images']:
                h = img['hash']
                placements.append({'doc': src['name'], 'docId': src['id'], 'tab': tab['id'], 'title': tab['title'],
                                   'i': img['i'], 'hash': h, 'before': img.get('before', '')})
                n += 1
                if h in cache or done >= LIMIT:
                    continue
                try:
                    blob = call(id=src['id'], img=1, tab=tab['id'], i=img['i'])
                    raw = base64.b64decode(blob['b64'])
                    im = Image.open(io.BytesIO(raw)).convert('RGB')
                    result, _ = eng(raw)
                    text = '\n'.join(s2t.convert(r[1]) for r in (result or []) if float(r[2]) >= 0.5)
                    im.thumbnail((900, 1400))
                    im.save(out_dir / f'{h}.webp', 'WEBP', quality=72)
                    cache[h] = {'text': text, 'w': im.width, 'h': im.height}
                    done += 1
                except Exception as e:
                    failed += 1
                    print(f'  圖片 {tab["title"]} #{img["i"]} 失敗：{e}')
        print(f"{src['name']}: {n} 張圖片")

    # 已經不在文件裡的圖片：刪掉快取和縮圖
    used = {p['hash'] for p in placements}
    for h in [h for h in cache if h not in used]:
        del cache[h]
        (out_dir / f'{h}.webp').unlink(missing_ok=True)
    for f in out_dir.glob('*.webp'):
        if f.stem not in used:
            f.unlink()

    cache_path.write_text(json.dumps(cache, ensure_ascii=False, indent=0) + '\n', 'utf-8')
    (ROOT / 'data/images.json').write_text(json.dumps(placements, ensure_ascii=False, indent=0) + '\n', 'utf-8')
    left = sum(1 for p in placements if p['hash'] not in cache)
    print(f'這次新辨識 {done} 張，失敗 {failed} 張，還沒辨識 {left} 張')


if __name__ == '__main__':
    main()
