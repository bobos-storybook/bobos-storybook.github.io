// 楓星故事書小幫手：讓網站讀得到攻略（含每個分頁、每張圖片）的 Google Apps Script。
// 用有「編輯權」的帳號建立並部署，網站的自動更新會來這裡拿資料，
// 不需要開放「檢視者下載」，也不會修改文件。
//
// 部署：script.google.com → 新專案 → 貼上這整份 → 部署 → 新增部署作業
//   類型：網頁應用程式／執行身分：我／存取權：所有人 → 複製網址存成 GitHub Secret。
// 更新程式後：部署 → 管理部署作業 → 編輯（鉛筆）→ 版本選「新版本」→ 部署（網址不變）。
// 只允許下面列的文件，其他文件一律拒絕。
const ALLOWED = [
  '1rRLlud8iHd8nHgWbZ0VncM8RcWIO1Kv3Hl5Wvh9GrYc', // 故事書任務攻略1~6本
  '1d6eIA_5bX_N9P175Qd-yL1jiS1qTxEaYd8YRH1Cl4Iw', // 故事書任務攻略7~9本
];

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (ALLOWED.indexOf(p.id || '') < 0) return json({ error: 'not allowed' });
  const doc = DocumentApp.openById(p.id);
  const tabs = [];
  const walk = (list) => list.forEach((t) => { tabs.push(t); walk(t.getChildTabs()); });
  walk(doc.getTabs());

  // ?img=1&tab=分頁&i=第幾張：回傳那張圖片（base64）
  if (p.img) {
    const tab = tabs.filter((t) => t.getId() === p.tab)[0];
    if (!tab) return json({ error: 'no tab' });
    const img = tab.asDocumentTab().getBody().getImages()[Number(p.i)];
    if (!img) return json({ error: 'no image' });
    const blob = img.getBlob();
    return json({ mime: blob.getContentType(), b64: Utilities.base64Encode(blob.getBytes()) });
  }

  // ?images=1（可加 &tab=分頁）：列出圖片（內容雜湊＋圖片前面那行文字）。
  // 圖片很多的文件請一個分頁一個分頁問，避免超過執行時間。
  if (p.images) {
    const list = p.tab ? tabs.filter((t) => t.getId() === p.tab) : tabs;
    return json({
      tabs: list.map((t) => ({
        id: t.getId(),
        title: t.getTitle(),
        images: t.asDocumentTab().getBody().getImages().map((img, i) => ({
          i: i,
          hash: hex(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, img.getBlob().getBytes())),
          before: textBefore(img),
        })),
      })),
    });
  }

  // 預設：每個分頁的文字
  return json({
    title: doc.getName(),
    tabs: tabs.map((t) => ({ id: t.getId(), title: t.getTitle(), text: t.asDocumentTab().getBody().getText() })),
  });
}

// 圖片前面最近的一行文字（讓搜尋結果知道這張圖是哪個步驟的）
function textBefore(img) {
  const txt = (x) => (x && x.getText ? x.getText().trim() : '');
  let el = img.getParent();
  if (txt(el)) return txt(el).slice(0, 80);
  for (let k = 0; k < 30 && el; k++) {
    el = el.getPreviousSibling();
    if (txt(el)) return txt(el).split('\n').pop().slice(0, 80);
  }
  return '';
}

function hex(bytes) {
  return bytes.map((b) => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
