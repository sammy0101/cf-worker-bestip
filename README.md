# Cloudflare 優選 IP 測速平台

這是一個基於 Cloudflare Workers 運作的輕量化優選 IP 收集、測速與訂閱發佈平台。系統會定期從多個優良的第三方來源抓取 CIDR 網段，自動進行隨機抽樣、多執行緒測速、過濾，並保存最優質的節點 IP 提供下載。

本專案採用**優雅的模組化架構**設計，並導入了**前端動態網址源管理**與**動態官方 IP 安全過濾防線**，確保所有匯出的 IP 皆 100% 屬於官方原生機房節點。

---

## 🚀 一鍵部署 (One-Click Deploy)

點選下方按鈕，即可直接將此專案發佈至您的 Cloudflare 帳戶中：

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/sammy0101/cf-worker-bestip)

> ⚠️ **一鍵部署後的重要提醒**：
> 1. 部署完成後，請務必至 Cloudflare Workers 後台建立一個 **KV 命名空間**，命名為 `IP_STORAGE`，並綁定至您的 Worker。
> 2. 請至 **「Settings」 (設定) -> 「Variables」 (變數)** 設定您的加密管理員密碼 `ADMIN_PASSWORD`。

---

## 🌟 核心功能特色

* ⚙️ **前端動態網址來源管理（KV 存儲）**：支援直接在前端控制面板點選「⚙️ 來源管理」彈窗。您可以像編輯筆記本一樣自由「增、刪、改」您的訂閱網址（每行一個），數據會即時儲存至您的 Cloudflare KV 資料庫。系統亦提供「一鍵載入系統預設」的功能。
* 🛡️ **動態官方安全過濾（防範惡意 IP 注入）**：系統在抓取 IP 時，會**動態從 Cloudflare 官方 API** (`https://api.cloudflare.com/client/v4/ips`) 獲取最新的官方 IPv4 網段，自動剔除任何意外混入的第三方「反代 IP」或惡意監聽伺服器，確保連線隱私與傳輸安全。
* 🔄 **純粹更新與獨立測速架構**：
  * **🔄 立即更新庫**：僅從來源網址抓取與抽樣官方 IP 寫入 `cloudflare_ips`（完整 IP 庫），不執行測速，避免佔用定時測速額度。
  * **💻 本地優選**：直接從 `⚙️ IP 來源網址` 分批抽取並通過官方白名單過濾的 IP，隨機抽樣最多 `BROWSER_TEST_MAX_IPS = 1000` 個節點在瀏覽器端並發延遲優選，挑出延遲最低前 20 名後接續執行 2MB 下載頻寬測速，結果獨立儲存至 `browser_fast_ips`。
  * **⚡ 優選 IP 測速**：針對右側當前分頁（`後端優選` 或 `本地優選`）的前 20 個節點重新進行 2MB 下載頻寬測速並排序回存。
  * **⏰ 後端定時排程（每 6 小時）**：自動更新完整庫並在安全子請求硬上限（`SAFE_SUBREQUEST_LIMIT = 45`）內抽樣測速寫入 `cloudflare_fast_ips`。
* 📊 **雙欄式黃金分割工作台 (60/40 Split-Pane)**：左側為控制中心、支援端口與擬真終端控制台；右側為具備 `🚀 後端優選` / `💻 本地優選` 分頁切換的五欄對齊列表（機房、IP 位址、延遲、速度、操作）。

---

## 📂 專案模組檔案結構

```text
你的專案目錄/
├── wrangler.toml           # 專案設定檔 (含每 6 小時定時排程配置)
├── .github/
│   └── workflows/
│       └── deploy.yml      # GitHub Actions 手動部署腳本 (workflow_dispatch)
└── src/
    ├── config.js           # 靜態常數、預設訂閱優化源與機房代碼
    ├── utils.js            # 基礎工具 (IP 轉換、CIDR 位元遮罩檢查、JSON 回應、CORS)
    ├── auth.js             # 權限驗證、Session 登入、Token 生成
    ├── ip.js               # IP 解析、動態安全校驗、分批來源抽取、前/後端測速 API、KV 動態來源管理
    ├── html.js             # 前端 HTML 介面與 CSS 樣式
    └── index.js            # 路由調度與排程入口
```

---

## 🌐 自訂子網域 API 串接與設定教學

本系統支援透過不同的**子網域首碼（Subdomain Prefixes）**直接獲取對應的純文字 API 數據。

### ⚠️ 重要限制說明（為什麼預設的 `.workers.dev` 無法使用子網域？）
Cloudflare 預設分配的 `xxx.workers.dev` 網域其 SSL 憑證僅支援單級子網域（`*.workers.dev`）。如果您嘗試存取 `fast.xxx.workers.dev`，會因為憑證不匹配與 DNS 無法解析而失敗。

**若要使用子網域 API 功能，您必須綁定您自己的「自訂網域」（Custom Domain，例如 `yourdomain.com`）：**

1. 登入 Cloudflare 後台，點選您的 Worker 專案（`cf-worker-bestip`）。
2. 切換到 **「Settings」（設定）** -> **「Triggers」（觸發器）** 索引標籤。
3. 找到 **「Custom Domains」（自訂網域）**，點選 **「Add Custom Domain」** 新增：
   - `fast.yourdomain.com` (後端優選 IP 清單)
   - `browser.yourdomain.com` (本地優選結果清單)
   - `all.yourdomain.com` (完整 IP 庫)

### 📊 子網域 API 連結對照表

在主控台點選 **「🔌 複製 API 連結 ▼」**，系統會自動在最前方替換或補上對應的子網域（純主機名稱，不含 `https://`）：

| 複製按鈕 | 自動生成之子網域 | 對應路徑端點 | 獲取數據內容 |
| :--- | :--- | :--- | :--- |
| **複製後端優選 API** | `fast.yourdomain.com` | `/fast-ips.txt` | 🚀 **後端自動優選 IP** (每 6 小時自動更新 / 可手動二次測速) |
| **複製本地優選結果 API** | `browser.yourdomain.com` | `/browser-ips.txt` | 💻 **本地優選結果** (由前端「💻 本地優選」抽取來源測速後上傳) |
| **複製完整 IP 庫 API** | `all.yourdomain.com` | `/ip.txt` | 📦 **完整備用 IP 庫** (經過官方白名單校驗的所有 IP) |

---

## 🛠️ GitHub Actions 手動部署指南

Wrangler（Cloudflare 官方編譯工具）會自動順著 `src/index.js` 的 `import` 宣告將所有拆分的檔案打包壓縮。本專案的 `.github/workflows/deploy.yml` 採用 **手動觸發（`workflow_dispatch`）**，避免每次推送文件或代碼時意外覆蓋線上 Worker。

### 步驟 1：配置本地 `wrangler.toml`

```toml
name = "cf-worker-bestip"
main = "src/index.js"
compatibility_date = "2024-03-01"

# KV 命名空間綁定
[[kv_namespaces]]
binding = "IP_STORAGE"
id = "KV_ID_PLACEHOLDER"

# ----------------- 每 6 小時定時任務觸發設定 -----------------
[triggers]
crons = ["0 */6 * * *"]
```

### 步驟 2：配置 GitHub Actions 工作流
`.github/workflows/deploy.yml` 已設定為手動觸發：

```yaml
name: Deploy Worker

on:
  workflow_dispatch:  # 僅支援在 GitHub 網頁上手動點擊按鈕部署

jobs:
  deploy:
    runs-on: ubuntu-latest
    name: Deploy to Cloudflare
    steps:
      - name: Checkout Code
        uses: actions/checkout@v4

      # 部署前：將 wrangler.toml 的 KV_ID_PLACEHOLDER 替換成 GitHub Secrets 的 KV ID
      - name: Replace KV ID in wrangler.toml
        run: |
          sed -i 's/KV_ID_PLACEHOLDER/${{ secrets.CF_KV_ID }}/g' wrangler.toml

      - name: Deploy Worker
        uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
```

### 步驟 3：在 GitHub 設定 Secrets 與手動執行部署
1. 前往您 GitHub 專案的 **Settings -> Secrets and variables -> Actions**，新增：
   - `CLOUDFLARE_API_TOKEN`：您的 Cloudflare 編輯權限 API Token。
   - `CLOUDFLARE_ACCOUNT_ID`：您的 Cloudflare 帳戶 ID。
   - `CF_KV_ID`：您建立的 KV 命名空間 ID。
2. 部署時，前往 GitHub 專案 **Actions -> Deploy Worker -> Run workflow** 手動點擊執行。

---

## 🔒 敏感資料安全指引

為了安全性，**請不要將您的管理密碼明文寫入 GitHub 代碼中**：
1. 進入 Cloudflare Dashboard 的 Worker 專案頁面。
2. 點選 **「Settings」（設定）** -> **「Variables」（變數）**。
3. 在 **「Environment Variables」（環境變數）** 點選 **「Add variable」**：
   * **Name**：`ADMIN_PASSWORD`
   * **Value**：您的自訂管理員密碼
   * **類型**：請務必點選 **「Encrypt」**（加密成密鑰，隱藏明文顯示）。
4. 點選右下角 **「Save and deploy」**（儲存並部署）。
