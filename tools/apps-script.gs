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

// ===== 文件一改就通知網站更新 =====
// GitHub 內建的排程常常延遲好幾個小時甚至跳過，所以改由這裡每 10 分鐘檢查一次文件，
// 有改過才叫 GitHub 更新（文字每次都更新，圖片辨識最多每小時一次），沒改就什麼都不做。
// 設定：專案設定（齒輪）→ 指令碼屬性 → 新增 GH_TOKEN（GitHub 權杖）→ 回到編輯器選 setupAutoUpdate → 執行一次。
const REPO = 'bobos-storybook/bobos-storybook.github.io';

function setupAutoUpdate() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === 'checkDocs')
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('checkDocs').timeBased().everyMinutes(10).create();
  checkDocs();
  Logger.log('設定完成：之後每 10 分鐘檢查一次文件');
}

function checkDocs() {
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty('GH_TOKEN');
  if (!token) throw new Error('請先在「專案設定 → 指令碼屬性」新增 GH_TOKEN');
  let changed = false;
  ALLOWED.forEach((id) => {
    const t = String(DriveApp.getFileById(id).getLastUpdated().getTime());
    if (props.getProperty('last_' + id) !== t) { props.setProperty('last_' + id, t); changed = true; }
  });
  if (changed) {
    dispatch('update_guide.yml', token);
    props.setProperty('ocr_pending', '1');
  }
  const lastOcr = Number(props.getProperty('last_ocr') || 0);
  if (props.getProperty('ocr_pending') && Date.now() - lastOcr > 60 * 60 * 1000) {
    dispatch('ocr.yml', token);
    props.setProperty('last_ocr', String(Date.now()));
    props.deleteProperty('ocr_pending');
  }
}

function dispatch(workflow, token) {
  const res = UrlFetchApp.fetch('https://api.github.com/repos/' + REPO + '/actions/workflows/' + workflow + '/dispatches', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' },
    payload: JSON.stringify({ ref: 'main' }),
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 204) throw new Error('GitHub 回應 ' + res.getResponseCode() + '：' + res.getContentText());
}
