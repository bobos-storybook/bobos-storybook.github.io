// 楓星故事書小幫手：讓網站讀得到攻略（含每個分頁）的 Google Apps Script。
// 用有「編輯權」的帳號建立並部署，網站的自動更新會來這裡拿文字，
// 不需要開放「檢視者下載」。
//
// 部署：script.google.com → 新專案 → 貼上這整份 → 部署 → 新增部署作業
//   類型：網頁應用程式／執行身分：我／存取權：所有人 → 複製網址給網站。
// 只允許下面列的文件，其他文件一律拒絕。
const ALLOWED = [
  '1rRLlud8iHd8nHgWbZ0VncM8RcWIO1Kv3Hl5Wvh9GrYc', // 故事書任務攻略1~6本
  '1d6eIA_5bX_N9P175Qd-yL1jiS1qTxEaYd8YRH1Cl4Iw', // 故事書任務攻略7~9本
];

function doGet(e) {
  const id = (e && e.parameter && e.parameter.id) || '';
  if (ALLOWED.indexOf(id) < 0) return json({ error: 'not allowed' });
  const doc = DocumentApp.openById(id);
  const tabs = [];
  const walk = (list) => list.forEach((t) => {
    tabs.push({ id: t.getId(), title: t.getTitle(), text: t.asDocumentTab().getBody().getText() });
    walk(t.getChildTabs());
  });
  walk(doc.getTabs());
  return json({ title: doc.getName(), tabs: tabs });
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
