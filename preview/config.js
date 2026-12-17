// 設定檔：以後要接真正的 AI，只要改 recognizerUrl 這一個值。
export const CONFIG = {
  // 辨識服務網址（晋偉的 Mac mini 本機 AI，經 Tailscale Funnel）。空字串 = 只能用範例單據。
  recognizerUrl: "https://mac-mini.taild7e31a.ts.net/receipt-api/recognize",
  // 許願收件網址。空字串 = 先請使用者傳到 LINE 官方客服。
  wishUrl: "",
  // 宇智速AI工作室官方 LINE
  lineUrl: "https://line.me/R/ti/p/@551nbgfj",
  appName: "拍單變表",
};
