# Cloudflare 優選 IP 測速平台 (V4.3.1)

這是一個基於 Cloudflare Workers 運作的輕量化優選 IP 收集、測速與訂閱發佈平台。系統會透過內建來源或自訂訂閱網址抓取 CIDR 網段與 IP，經由 Cloudflare 官方 IPv4 白名單過濾後寫入 KV，並同時提供**後端定時抽樣優選**與**前端本地優選（延遲＋下載頻寬雙階段測速）**兩套獨立訂閱結果。

---

## 🚀 一鍵部署 (One-Click Deploy)

點選下方按鈕，即可將此專案部署至您的 Cloudflare 帳戶：

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/sammy0101/cf-worker-bestip)

> ⚠️ **部署後必要設定**：
> 1. 至 Cloudflare Workers 後台建立一個 **KV 命名空間**，將變數名稱（Binding）設定為 `IP_STORAGE`，並綁定至您的 Worker。
> 2. 至 Worker 的 **「Settings（設定）」 -> 「Variables（變數）」** 新增環境變數 `ADMIN_PASSWORD`（建議點選 **Encrypt** 加密儲存）。

---

## 🌟 核心功能特色

* ⚙️ **前端動態網址來源管理（KV 存儲）**：點擊主控台 **「⚙️ 來源管理」** 即可線上增刪改訂閱網址（每行一個 URL，儲存於 KV 的 `cidr_source_urls`），亦支援一鍵載入 `src/config.js` 預設來源名單。
* 🛡️ **動態官方 IP 安全過濾**：抓取來源時會即時請求 Cloudflare 官方 API（`https://api.cloudflare.com/client/v4/ips`；失敗時自動切換內建官方備用 CIDR 清單），透過無符號位元遮罩對齊比對（`isIpInCidr`），剔除第三方反代或非官方 IP。
* 🔄 **職責分離的更新與雙軌優選流程**：
  * **🔄 立即更新庫**：僅從來源網址抽取並驗證官方 IP 存入 `cloudflare_ips`（完整 IP 庫），不消耗測速 subrequest 額度。
  * **💻 本地優選**：直接讀取 `⚙️ IP 來源網址` 名單，以每批 15 個網址呼叫後端分批抽取（單次請求遠低於 Cloudflare Free 方案 50 次 subrequest 上限），合併去重後隨機抽樣最多 `BROWSER_TEST_MAX_IPS = 1000` 個 IP；先於瀏覽器端並發測試延遲（每批 10 個），挑出延遲最低前 20 名後接續執行單節點 2MB 下載頻寬測速，依速度排序並獨立存入 KV 的 `browser_fast_ips`。
  * **⚡ 優選 IP 測速**：針對右側列表目前所在分頁（`🚀 後端優選` 或 `💻 本地優選`）的節點重新執行 2MB 下載頻寬測速並排序同步至對應的 KV 鍵值。
  * **⏰ 後端雙 Cron 錯開排程（每 6 小時）**：
    * `0 */6 * * *`：專責從來源抓取並更新 `cloudflare_ips`。
    * `5 */6 * * *`：5 分鐘後專責讀取 `cloudflare_ips`，獨享完整 `AUTO_TEST_MAX_IPS = 45` 次抽樣測速額度，穩定篩選出 20 個低延遲節點存入 `cloudflare_fast_ips`。
* 📊 **雙欄式黃金分割工作台與分頁切換**：
  * **左側主面板**：整合數據統計（IP 總數、香港時區更新時間、當前分頁優質 IP 數）、操作按鈕群、Runner Console 瀑布流日誌與 Cloudflare 支援端口參考（HTTP / HTTPS）。
  * **右側側邊欄**：提供 `🚀 後端優選` 與 `💻 本地優選` 分頁切換，展示五欄對齊表格（機房、IP 位址、延遲、下載速度、複製按鈕）與一鍵複製全部功能。
* 🔐 **安全存取與輸入防護**：
  * 未通過 `verifyAdmin` 驗證前，首頁 HTML 不會載入或輸出任何 KV 數據與 `tokenConfig`；公開端點 `/admin-status` 僅回傳布林狀態（`hasAdminPassword`、`hasToken`）。
  * `/speedtest` 強制驗證管理員權限、IPv4 格式與單次最大下載位元數上限（10MB），下載失敗回傳 `502` 以避免誤計頻寬。

---

## 📂 專案模組檔案結構

```text
你的專案目錄/
├── wrangler.toml                 # Worker 名稱、KV 綁定與雙 Cron 錯開排程設定
├── .github/
│   └── workflows/
│       ├── deploy.yml            # GitHub Actions 手動部署腳本 (workflow_dispatch)
│       └── combine-code.yml      # 推送至 main 時自動彙整專案代碼至 combined_project_code.md
└── src/
    ├── config.js                 # 版本號 (V4.3.1)、測速上限常數、預設訂閱源與機房代碼表
    ├── utils.js                  # IPv4 轉換、位元遮罩 CIDR 驗證、JSON 回應與 CORS 工具
    ├── auth.js                   # Session 登入/登出、API Token 產生與權限驗證
    ├── ip.js                     # 來源抓取、官方白名單過濾、分批抽取與前後端測速 API
    ├── html.js                   # 前端控制台、分頁列表、本地優選流程與深色模式樣式
    └── index.js                  # 子網域分流、HTTP 路由調度與雙 Cron 排程入口
```

---

## 🌐 訂閱端點與自訂子網域 API 說明

### 1. 路徑端點總覽

| 路徑 | 方法 | 權限 | 說明 |
| :--- | :--- | :--- | :--- |
| `/` | `GET` | 公開 / 登入後顯示儀表板 | 管理後台介面 |
| `/fast-ips.txt` | `GET` | 公開 | 後端優選 IP 純文字訂閱（加上 `?format=ip` 僅輸出純 IP） |
| `/browser-ips.txt` | `GET` | 公開 | 本地優選結果純文字訂閱（加上 `?format=ip` 僅輸出純 IP） |
| `/ip.txt`、`/ips` | `GET` | 公開 | 完整官方 IP 庫純文字列表 |
| `/fast-ips`、`/browser-ips`、`/raw` | `GET` | 公開 | 對應之 JSON 格式資料 |
| `/itdog-data` | `GET` | 公開 | 回傳後端優選 IP 陣列（`{ ips: [...] }`） |
| `/my-ip` | `GET` | 公開 | 回傳目前訪客 IP 與 Cloudflare 國家／城市／ASN／機房資訊 |
| `/cidr-sources` | `GET` / `POST` | 讀取公開 / 修改需管理員 | 讀取或儲存動態來源網址清單 |
| `/update` | `POST` | 需管理員 | 更新完整 IP 庫（`cloudflare_ips`） |
| `/extract-source-ips` | `POST` | 需管理員 | 分批從指定來源網址抽取並驗證 Cloudflare 官方 IP |
| `/speedtest` | `GET` | 需管理員 | 測試指定 IP 之延遲（`bytes<=1000`）或下載頻寬（`bytes>1000`） |
| `/upload-results` | `POST` | 需管理員 | 更新後端優選結果至 `cloudflare_fast_ips` |
| `/upload-browser-results` | `POST` | 需管理員 | 更新本地優選結果至 `browser_fast_ips` |
| `/admin-login`、`/admin-logout` | `POST` | 公開 / Session | 管理員登入與登出 |
| `/admin-status` | `GET` | 公開 | 回傳 `{ hasAdminPassword, hasToken }` |
| `/admin-token` | `GET` / `POST` | 需管理員 | 檢視或更新 API Token 設定 |

### 2. 自訂子網域 API 設定教學

Cloudflare 預設分配的 `*.workers.dev` 憑證僅支援單層子網域，若需要使用子網域分流功能（例如 `fast.yourdomain.com`），請先將 Worker 綁定您的自訂網域：

1. 登入 Cloudflare 後台，進入 Worker 專案頁面。
2. 前往 **「Settings（設定）」 -> 「Triggers（觸發器）」 -> 「Custom Domains（自訂網域）」**。
3. 新增以下自訂網域（依需求選擇）：
   - `fast.yourdomain.com`（亦支援 `fast-*` 前綴）$\rightarrow$ 回傳後端優選純文字清單
   - `browser.yourdomain.com`（亦支援 `web.*` 前綴）$\rightarrow$ 回傳本地優選純文字清單
   - `all.yourdomain.com`（亦支援 `ips.*`、`raw.*` 前綴）$\rightarrow$ 回傳完整官方 IP 庫

在主控台點擊 **「🔌 複製 API 連結 ▼」** 時，系統會自動替換或補上對應的子網域首碼並複製主機名稱（不含 `https://`）：

| 複製按鈕 | 自動生成之子網域 | 對應路徑端點 | 數據來源（KV Key） |
| :--- | :--- | :--- | :--- |
| **🚀 複製後端優選 API** | `fast.yourdomain.com` | `/fast-ips.txt` | `cloudflare_fast_ips` |
| **💻 複製本地優選結果 API** | `browser.yourdomain.com` | `/browser-ips.txt` | `browser_fast_ips` |
| **📦 複製完整 IP 庫 API** | `all.yourdomain.com` | `/ip.txt` | `cloudflare_ips` |

---

## 🛠️ GitHub Actions 手動部署指南

本專案的 `.github/workflows/deploy.yml` 採用**手動觸發（`workflow_dispatch`）**，避免日常推送文件或合併分支時誤觸線上部署。

### 步驟 1：確認 `wrangler.toml`

```toml
name = "cf-worker-bestip"
main = "src/index.js"
compatibility_date = "2024-03-01"

# KV 命名空間綁定
[[kv_namespaces]]
binding = "IP_STORAGE"
id = "KV_ID_PLACEHOLDER"

# ----------------- 每 6 小時雙階段錯開排程設定 -----------------
[triggers]
crons = ["0 */6 * * *", "5 */6 * * *"]
```

### 步驟 2：在 GitHub 設定 Actions Secrets
前往 GitHub 專案的 **Settings -> Secrets and variables -> Actions**，新增以下三組 Secrets：
1. `CLOUDFLARE_API_TOKEN`：具備 Cloudflare Workers 編輯與部署權限的 API Token。
2. `CLOUDFLARE_ACCOUNT_ID`：您的 Cloudflare 帳戶 ID。
3. `CF_KV_ID`：您建立的 `IP_STORAGE` KV 命名空間 ID（部署流程會自動替換 `wrangler.toml` 中的 `KV_ID_PLACEHOLDER`）。

### 步驟 3：手動觸發部署
前往 GitHub 專案頁面的 **Actions -> Deploy Worker -> Run workflow**，選擇分支後點擊執行即可部署至 Cloudflare。

---

## 🔒 敏感資料安全指引

請勿將管理員密碼明文寫入 Git 儲存庫或 `wrangler.toml` 中：
1. 進入 Cloudflare Dashboard 的 Worker 專案頁面。
2. 點選 **「Settings（設定）」 -> 「Variables（變數）」**。
3. 在 **「Environment Variables（環境變數）」** 新增：
   * **Name**：`ADMIN_PASSWORD`
   * **Value**：您的自訂管理員密碼
   * **類型**：務必選擇 **「Encrypt」** 加密儲存。
4. 點選 **「Save and deploy」** 使設定生效。
