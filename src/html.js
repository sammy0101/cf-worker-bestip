// src/html.js
import { VERSION, FAST_IP_COUNT, BROWSER_TEST_MAX_IPS, COLO_MAP, CIDR_SOURCE_URLS } from './config.js';
import { verifyAdmin, getTokenConfig } from './auth.js';
import { getStoredIPs, getStoredSpeedIPs, getStoredBrowserIPs } from './ip.js';

export async function serveHTML(env, request) {
    const isLoggedIn = await verifyAdmin(request, env);

    let data = { count: 0, lastUpdated: null };
    let fastIPs = [];
    let browserFastIPs = [];
    let tokenConfig = null;
    let sessionId = null;

    // 僅在驗證通過後才讀取數據與 tokenConfig，防止未登入頁面外洩憑證
    if (isLoggedIn) {
        data = await getStoredIPs(env);
        const speedData = await getStoredSpeedIPs(env);
        fastIPs = speedData.fastIPs || [];
        const browserData = await getStoredBrowserIPs(env);
        browserFastIPs = browserData.fastIPs || [];
        tokenConfig = await getTokenConfig(env);
        const url = new URL(request.url);
        sessionId = url.searchParams.get('session');
    }

    const html = `<!DOCTYPE html>
<html lang="zh-TW">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Cloudflare 優選 IP 測速平台 (${VERSION})</title>
    <style>
        :root { 
            --primary: #4f46e5;
            --primary-hover: #4338ca;
            --bg-main: #fcfcfd;
            --bg-card: #ffffff;
            --bg-inner: #f4f4f5;
            --border: #e4e4e7;
            --text-main: #09090b;
            --text-sub: #71717a;
            --radius: 12px;
        }
        
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif; line-height: 1.5; background: var(--bg-main); color: var(--text-main); padding: 24px; transition: background 0.3s, color 0.3s; -webkit-font-smoothing: antialiased; }
        .container { max-width: 1280px; margin: 0 auto; }
        
        .header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 32px; padding-bottom: 24px; border-bottom: 1px solid var(--border); }
        .header-content h1 { font-size: 1.5rem; color: var(--text-main); font-weight: 800; letter-spacing: -0.03em; }
        .header-content p { font-size: 0.8rem; color: var(--text-sub); margin-top: 4px; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; }
        .social-link { padding: 6px 14px; border: 1px solid var(--border); border-radius: 8px; text-decoration: none; color: var(--text-sub); background: var(--bg-card); font-size: 0.8rem; font-weight: 600; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); }
        .social-link:hover { color: var(--primary); border-color: var(--primary); background: var(--bg-main); }

        .card { background: var(--bg-card); border-radius: var(--radius); padding: 28px; margin-bottom: 24px; border: 1px solid var(--border); box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.01); }
        .card h2 { font-size: 1.05rem; color: var(--text-main); margin-bottom: 20px; display: flex; align-items: center; gap: 8px; font-weight: 700; letter-spacing: -0.02em; }
        .pane-side .card { padding: 24px 20px 12px 20px; }
        
        .dashboard-grid { display: grid; grid-template-columns: 1.15fr 1fr; gap: 24px; align-items: start; }
        @media (max-width: 1120px) { .dashboard-grid { grid-template-columns: 1fr; } }
        
        .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-bottom: 24px; }
        .stat { background: var(--bg-card); padding: 16px 20px; border-radius: var(--radius); border: 1px solid var(--border); text-align: left; display: flex; flex-direction: column; justify-content: space-between; }
        .stat:hover { border-color: var(--text-sub); }
        .stat-label { font-size: 0.725rem; color: var(--text-sub); font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 6px; }
        .stat-value { font-size: 1.6rem; font-weight: 800; color: var(--text-main); letter-spacing: -0.04em; font-family: monospace; }
        
        .button-group { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
        .button { padding: 8px 16px; border: 1px solid transparent; border-radius: 8px; font-weight: 600; cursor: pointer; transition: all 0.15s cubic-bezier(0.4, 0, 0.2, 1); background: var(--primary); color: white; display: inline-flex; align-items: center; gap: 6px; font-size: 0.85rem; text-decoration: none; height: 38px; }
        .button:hover { background: var(--primary-hover); transform: translateY(-1px); }
        .button:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }
        
        .button-success { background: rgba(16, 185, 129, 0.08); color: #059669; border: 1px solid rgba(16, 185, 129, 0.15); } 
        .button-success:hover { background: rgba(16, 185, 129, 0.12); border-color: #059669; }
        
        .button-secondary { background: var(--bg-card); color: var(--text-main); border: 1px solid var(--border); } 
        .button-secondary:hover { background: var(--bg-inner); border-color: var(--text-sub); }
        
        .button-purple { background: rgba(99, 102, 241, 0.08); color: #4f46e5; border: 1px solid rgba(99, 102, 241, 0.15); } 
        .button-purple:hover { background: rgba(99, 102, 241, 0.12); border-color: #4f46e5; }
        
        .button-slate { background: rgba(113, 113, 122, 0.08); color: #71717a; border: 1px solid rgba(113, 113, 122, 0.15); }
        .button-slate:hover { background: rgba(113, 113, 122, 0.12); border-color: #71717a; }

        .button-warning { background: rgba(245, 158, 11, 0.08); color: #d97706; border: 1px solid rgba(245, 158, 11, 0.15); }
        .button-warning:hover { background: rgba(245, 158, 11, 0.12); border-color: #d97706; }

        .port-box { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
        .port-tag { padding: 4px 10px; border-radius: 6px; font-family: monospace; font-size: 0.85rem; border: 1px solid transparent; font-weight: 700; }
        .tag-http { background: #fef2f2; color: #991b1b; border-color: #fee2e2; } 
        .tag-https { background: #f0f9ff; color: #075985; border-color: #e0f2fe; }

        .tab-group { display: flex; gap: 6px; margin-bottom: 14px; background: var(--bg-inner); padding: 4px; border-radius: 8px; border: 1px solid var(--border); }
        .tab-btn { flex: 1; padding: 6px 10px; border: none; border-radius: 6px; background: transparent; color: var(--text-sub); font-size: 0.78rem; font-weight: 700; cursor: pointer; transition: all 0.15s; }
        .tab-btn.active { background: var(--bg-card); color: var(--primary); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06); }

        /* 五欄等比彈性佈局：防止寬螢幕右側留白過大，同時保證 IP 完整不截斷 */
        .ip-table-header { 
            display: grid; 
            grid-template-columns: minmax(92px, 1.1fr) minmax(max-content, 1.25fr) minmax(56px, 0.65fr) minmax(76px, 0.85fr) minmax(48px, 0.55fr); 
            column-gap: 6px;
            padding: 10px 12px; 
            font-size: 0.725rem; 
            font-weight: 700; 
            color: var(--text-sub); 
            text-transform: uppercase; 
            letter-spacing: 0.08em; 
            border: 1px solid var(--border); 
            border-bottom: none; 
            background: var(--bg-inner); 
            border-top-left-radius: var(--radius); 
            border-top-right-radius: var(--radius); 
            align-items: center; 
        }
        .ip-table-header > span:nth-child(1) { text-align: left; }
        .ip-table-header > span:nth-child(2) { text-align: left; }
        .ip-table-header > span:nth-child(3) { text-align: center; }
        .ip-table-header > span:nth-child(4) { text-align: center; }
        .ip-table-header > span:nth-child(5) { text-align: center; }

        .ip-list { border: 1px solid var(--border); border-bottom-left-radius: var(--radius); border-bottom-right-radius: var(--radius); overflow: hidden; }
        .ip-item { 
            display: grid; 
            grid-template-columns: minmax(92px, 1.1fr) minmax(max-content, 1.25fr) minmax(56px, 0.65fr) minmax(76px, 0.85fr) minmax(48px, 0.55fr); 
            column-gap: 6px;
            align-items: center; 
            padding: 10px 12px; 
            border-bottom: 1px solid var(--border); 
            background: var(--bg-card); 
            transition: background 0.15s ease; 
        }
        .ip-item:hover { background: var(--bg-inner); }
        .ip-item:last-child { border-bottom: none; }
        
        .ip-info { display: contents; }
        
        .colo-badge { 
            font-size: 0.78rem; 
            padding: 0; 
            background: transparent; 
            color: var(--text-sub); 
            font-weight: 600; 
            text-align: left; 
            white-space: nowrap; 
            border: none; 
            width: 100%; 
            display: inline-block; 
            overflow: hidden; 
            text-overflow: ellipsis; 
            letter-spacing: 0.02em; 
        }
        .ip-address { font-family: monospace; font-weight: 700; font-size: 0.825rem; color: var(--text-main); text-align: left; white-space: nowrap; }
        
        .speed-result { 
            font-size: 0.72rem; 
            padding: 2px 6px; 
            border-radius: 6px; 
            background: var(--bg-inner); 
            text-align: center; 
            font-weight: 700; 
            border: 1px solid var(--border); 
            color: var(--text-sub); 
            white-space: nowrap; 
            width: 100%; 
            display: block; 
            box-sizing: border-box;
            justify-self: center;
        }
        .ip-info > span:nth-child(3) { max-width: 68px; }
        .ip-info > span:nth-child(4) { max-width: 88px; }
        .speed-fast-bg { background: rgba(16, 185, 129, 0.08); color: #065f46; border-color: rgba(16, 185, 129, 0.15); } 
        
        .action-btn {
            width: 100%;
            max-width: 48px;
            height: 24px;
            padding: 0;
            border: 1px solid var(--border);
            border-radius: 6px;
            background: var(--bg-card);
            color: var(--text-main);
            font-size: 0.725rem;
            font-weight: 600;
            cursor: pointer;
            transition: .15s;
            justify-self: center;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            box-sizing: border-box;
        }
        .action-btn:hover { background: var(--bg-inner); border-color: var(--text-sub); }

        .small-btn { padding: 4px 10px; border: 1px solid var(--border); border-radius: 6px; background: var(--bg-card); color: var(--text-main); font-size: 0.75rem; font-weight: 600; cursor: pointer; transition: .15s; }
        .small-btn:hover { background: var(--bg-inner); border-color: var(--text-sub); }

        .dropdown { position: relative; display: inline-block; }
        .dropdown-content { 
            display: none; 
            position: absolute; 
            background-color: var(--bg-card); 
            min-width: 210px; 
            box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.03), 0 4px 6px -4px rgba(0, 0, 0, 0.03); 
            z-index: 10; 
            border-radius: var(--radius); 
            border: 1px solid var(--border); 
            top: calc(100% + 4px); 
            left: 0; 
        }
        .dropdown-content::before {
            content: '';
            position: absolute;
            top: -14px;            
            left: 0;
            right: 0;
            height: 14px;          
            background: transparent; 
        }
        .dropdown:hover .dropdown-content { display: block; }
        .dropdown-content a { color: var(--text-main); padding: 10px 16px; text-decoration: none; display: block; font-size: 0.8rem; font-weight: 600; border-bottom: 1px solid var(--border); cursor: pointer; transition: background 0.15s; }
        .dropdown-content a:hover { background: var(--bg-inner); color: var(--primary); }
        .dropdown-content a:first-child { border-top-left-radius: var(--radius); border-top-right-radius: var(--radius); }
        .dropdown-content a:last-child { border-bottom-left-radius: var(--radius); border-bottom-right-radius: var(--radius); border-bottom: none; }

        .terminal-window { margin-top: 24px; border-radius: var(--radius); border: 1px solid #27272a; overflow: hidden; background: #09090b; box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
        .terminal-header { background: #18181b; padding: 10px 18px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #27272a; }
        .terminal-dots { display: flex; gap: 6px; }
        .dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
        .dot-red { background: #ef4444; }
        .dot-yellow { background: #f59e0b; }
        .dot-green { background: #10b981; }
        .terminal-title { color: #a1a1aa; font-size: 0.725rem; font-weight: 700; font-family: monospace; text-transform: uppercase; letter-spacing: 0.06em; }
        .terminal-clear { background: transparent; border: none; color: #52525b; font-size: 0.725rem; font-weight: 600; cursor: pointer; font-family: monospace; transition: color 0.15s; }
        .terminal-clear:hover { color: #fafafa; }
        .log-box { background: #09090b; color: #38bdf8; font-family: "Fira Code", "JetBrains Mono", monospace; font-size: 0.75rem; padding: 16px 20px; height: 180px; overflow-y: auto; border: none; }
        .log-line { margin-bottom: 5px; line-height: 1.5; letter-spacing: 0.01em; }
        .log-error { color: #f87171; }
        .log-info { color: #34d399; }

        .modal { display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(9, 9, 11, 0.4); backdrop-filter: blur(4px); z-index: 1000; justify-content: center; align-items: center; }
        .modal-content { background: var(--bg-card); color: var(--text-main); padding: 32px; border-radius: var(--radius); width: 90%; max-width: 400px; border: 1px solid var(--border); box-shadow: 0 20px 25px -5px rgba(0,0,0,0.05), 0 10px 10px -5px rgba(0,0,0,0.02); }
        .modal h3 { font-size: 1.1rem; margin-bottom: 16px; font-weight: 700; letter-spacing: -0.02em; }
        
        .lock-input, .modal-input { width: 100%; padding: 10px 14px; margin: 12px 0; border: 1px solid var(--border); border-radius: 8px; font-size: 0.9rem; outline: none; background: var(--bg-card); color: var(--text-main); transition: .2s; }
        .lock-input:focus, .modal-input:focus { border-color: var(--primary); box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.1); }
        
        .admin-indicator { position: fixed; top: 24px; right: 24px; z-index: 900; }
        .admin-badge { background: #10b981; color: white; padding: 6px 14px; border-radius: 9999px; font-size: 0.775rem; font-weight: 700; cursor: pointer; display: flex; align-items: center; gap: 6px; box-shadow: 0 4px 12px rgba(16, 185, 129, 0.15); transition: .2s; }
        .admin-badge:hover { transform: scale(1.02); }
        .admin-badge.logged-out { background: #ef4444; box-shadow: 0 4px 12px rgba(239, 68, 68, 0.15); }
        .progress-bar { height: 4px; background: var(--border); border-radius: 9999px; overflow: hidden; margin: 16px 0 12px 0; display: none; }
        .progress-fill { height: 100%; background: var(--primary); width: 0%; transition: width 0.3s; }

        @media (max-width: 768px) {
            body { padding: 16px 12px; }
            .header { flex-direction: column; align-items: flex-start; gap: 12px; padding-bottom: 16px; margin-bottom: 20px; }
            .header div:last-child { width: 100%; }
            .social-link { display: block; text-align: center; width: 100%; }
            .card, .pane-side .card { padding: 20px 16px; margin-bottom: 16px; }
            .stats { grid-template-columns: 1fr; gap: 12px; }
            .stat { padding: 16px; }
            .button-group { gap: 8px; }
            .button { width: 100%; justify-content: center; }
            .dropdown { width: 100%; display: block; }
            .dropdown-content { width: 100%; position: absolute; z-index: 10; }
            .ip-table-header { display: none; }
            .ip-list { border-top-left-radius: var(--radius); border-top-right-radius: var(--radius); }
            .ip-item { grid-template-columns: 1fr auto auto auto; row-gap: 6px; column-gap: 6px; padding: 12px; }
            .ip-info > .ip-address { grid-column: 1 / 4; grid-row: 1; font-size: 0.9rem; }
            .action-btn { grid-column: 4; grid-row: 1; max-width: 52px; padding: 0 8px; font-size: 0.72rem; justify-self: end; }
            .ip-info > .colo-badge { grid-column: 1; grid-row: 2; font-size: 0.75rem; }
            .ip-info > span:nth-child(3) { grid-column: 2; grid-row: 2; min-width: 56px; max-width: none; font-size: 0.7rem; }
            .ip-info > span:nth-child(4) { grid-column: 3 / 5; grid-row: 2; min-width: 74px; max-width: none; font-size: 0.7rem; }
            .log-box { padding: 12px; height: 160px; }
        }

        @media (prefers-color-scheme: dark) {
            :root {
                --primary: #818cf8;             
                --primary-hover: #6366f1;
                --bg-main: #09090b;
                --bg-card: #18181b;
                --bg-inner: #09090b;            
                --border: #27272a;
                --text-main: #fafafa;           
                --text-sub: #a1a1aa;            
            }
            body { background: var(--bg-main); }
            .social-link { background: var(--bg-card); border-color: var(--border); color: var(--text-sub); }
            .social-link:hover { color: var(--primary); border-color: var(--primary); background: var(--bg-inner); }
            .button-secondary { background: var(--bg-card); color: var(--text-main); border-color: var(--border); }
            .button-secondary:hover { background: var(--bg-inner); }
            
            .colo-badge { background: transparent; color: var(--text-sub); border: none; }
            .speed-fast-bg { background: rgba(52, 211, 153, 0.08); color: #a7f3d0; border-color: rgba(52, 211, 153, 0.15); }
            
            .tag-http { background: #450a0a; color: #fecdd3; border-color: #78350f; }
            .tag-https { background: #082f49; color: #bae6fd; border-color: #075985; }
            .progress-bar { background: var(--bg-inner); }
        }
    </style>
</head>
<body>
    <div class="admin-indicator">
        <div class="admin-badge ${isLoggedIn ? '' : 'logged-out'}" onclick="${isLoggedIn ? 'toggleAdminDropdown(event)' : ''}" id="admin-badge">${isLoggedIn ? '🔐 管理員' : '🔒 未登入'}</div>
        ${isLoggedIn ? `<div class="dropdown-content" id="admin-dropdown" style="display:none; position:absolute; right:0; left:auto; top:100%; margin-top:4px; min-width:120px; box-shadow: 0 4px 12px rgba(0,0,0,0.15);"><a onclick="logout()">退出登入</a></div>` : ''}
    </div>

    <div class="container">
        <div class="header">
            <div class="header-content"><h1>Cloudflare 優選 IP 測速平台</h1><p>${VERSION}</p></div>
            <div><a href="https://github.com/sammy0101/cf-worker-bestip" target="_blank" class="social-link">GitHub</a></div>
        </div>

        ${!isLoggedIn ? `
        <div class="card lock-screen" style="text-align: center; padding: 40px 20px;">
            <div style="font-size: 50px; margin-bottom: 10px;">🔒</div>
            <h2 style="justify-content: center;">系統已鎖定</h2>
            <p style="color:var(--text-sub); margin-bottom:20px;">請輸入管理員密碼以查看與下載數據。</p>
            <div style="max-width: 300px; margin: 0 auto; text-align: left;">
                <input type="password" id="main-pass" class="lock-input" placeholder="輸入密碼">
                <div style="margin: 10px 0 20px 0;">
                    <label style="cursor:pointer; color:var(--text-sub); font-size:0.95rem;">
                        <input type="checkbox" id="remember-pass-main" style="margin-right:6px;">記住密碼
                    </label>
                </div>
                <button class="button" onclick="loginMain()" style="width: 100%; justify-content: center;">登入系統</button>
            </div>
        </div>
        ` : `
        <div class="dashboard-grid">
            
            <div class="pane-main">
                <div class="card">
                    <h2>📊 控制中心</h2>
                    
                    <div class="stats">
                        <div class="stat">
                            <div class="stat-label">IP 總數</div>
                            <div class="stat-value">${data.count || 0}</div>
                        </div>
                        <div class="stat">
                            <div class="stat-label">更新時間</div>
                            <div class="stat-value">${data.lastUpdated ? new Date(data.lastUpdated).toLocaleTimeString('en-US', { timeZone: 'Asia/Hong_Kong', hour12: false }) : '從未'}</div>
                        </div>
                        <div class="stat">
                            <div class="stat-label">優質 IP</div>
                            <div class="stat-value" id="fast-ip-count">${fastIPs.length}</div>
                        </div>
                    </div>
                    
                    <div class="button-group">
                        <button class="button" onclick="updateIPs()" id="update-btn">🔄 立即更新庫</button>
                        <button class="button button-success" onclick="startLocalOptimize()" id="local-opt-btn">💻 本地優選</button>
                        <button class="button button-warning" onclick="startSpeedTest()" id="speedtest-btn">⚡ 優選 IP 測速</button>
                        
                        <div class="dropdown"><button class="button button-secondary">📄 線上查看 ▼</button>
                            <div class="dropdown-content">
                                <a href="/fast-ips.txt" target="_blank">🚀 查看後端優選 IP</a>
                                <a href="/browser-ips.txt" target="_blank">💻 查看本地優選結果</a>
                                <a href="/ip.txt" target="_blank">📦 查看完整 IP 庫</a>
                            </div>
                        </div>
                        
                        <div class="dropdown"><button class="button button-purple">🔌 複製 API 連結 ▼</button>
                            <div class="dropdown-content">
                                <a onclick="copyApiUrl('fast')">🚀 複製後端優選 API</a>
                                <a onclick="copyApiUrl('browser')">💻 複製本地優選結果 API</a>
                                <a onclick="copyApiUrl('all')">📦 複製完整 IP 庫 API</a>
                            </div>
                        </div>
                        
                        <button class="button button-slate" onclick="openSourcesModal()">⚙️ 來源管理</button>
                    </div>
                    
                    <div class="terminal-window">
                        <div class="terminal-header">
                            <div class="terminal-dots">
                                <span class="dot dot-red"></span>
                                <span class="dot dot-yellow"></span>
                                <span class="dot dot-green"></span>
                            </div>
                            <span class="terminal-title">Runner Console</span>
                            <button class="terminal-clear" onclick="clearLog()">Clear</button>
                        </div>
                        <div id="log-box" class="log-box"></div>
                    </div>
                </div>

                <div class="card">
                    <h2>📡 支援端口資訊</h2>
                    <div style="margin-bottom: 16px;">
                        <div style="color:#be123c; font-size:0.775rem; font-weight:700; margin-bottom:6px; text-transform:uppercase; letter-spacing:0.05em;">HTTP 支援端口</div>
                        <div class="port-box"><span class="port-tag tag-http">80</span><span class="port-tag tag-http">8080</span><span class="port-tag tag-http">8880</span><span class="port-tag tag-http">2052</span><span class="port-tag tag-http">2082</span><span class="port-tag tag-http">2086</span><span class="port-tag tag-http">2095</span></div>
                    </div>
                    <div>
                        <div style="color:#1d4ed8; font-size:0.775rem; font-weight:700; margin-bottom:6px; text-transform:uppercase; letter-spacing:0.05em;">HTTPS 支援端口</div>
                        <div class="port-box"><span class="port-tag tag-https">443</span><span class="port-tag tag-https">2053</span><span class="port-tag tag-https">2083</span><span class="port-tag tag-https">2087</span><span class="port-tag tag-https">2096</span><span class="port-tag tag-https">8443</span></div>
                    </div>
                </div>
            </div>
            
            <div class="pane-side">
                <div class="card">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                        <h2 style="margin-bottom:0;">🏆 優選 IP 列表</h2>
                        <button class="small-btn" onclick="copyAllFastIPs()">📋 複製所有</button>
                    </div>

                    <div class="tab-group">
                        <button class="tab-btn active" id="tab-fast" onclick="switchListTab('fast')">🚀 後端優選 (${fastIPs.length})</button>
                        <button class="tab-btn" id="tab-browser" onclick="switchListTab('browser')">💻 本地優選 (${browserFastIPs.length})</button>
                    </div>
                    
                    <div class="progress-bar" id="progress"><div class="progress-fill" id="progress-fill"></div></div>
                    <div id="status-text" style="text-align:center; font-size:0.8rem; color:var(--text-sub); margin-bottom:10px;"></div>
                    
                    <div class="ip-table-header">
                        <span>機房</span>
                        <span>IP 位址</span>
                        <span>延遲</span>
                        <span>速度</span>
                        <span>操作</span>
                    </div>
                    <div class="ip-list" id="ip-list">
                        ${fastIPs.length > 0 ? fastIPs.map(item => {
                            const speedLatClass = item.latency < 200 ? 'speed-fast-bg' : '';
                            const speedDownClass = item.speed && item.speed >= 10 ? 'speed-fast-bg' : '';
                            const speedDisplay = item.speed ? `${item.speed} MB/s` : '-';
                            const colo = item.colo || 'UNK';
                            const cnName = COLO_MAP[colo] ? ` (${COLO_MAP[colo]})` : '';
                            const coloDisplay = colo + cnName;
                            const coloStyle = ['HKG', 'SJC', 'LAX', 'TPE'].includes(colo) ? 'color: #10b981; font-weight: 700;' : '';
                            return `<div class="ip-item" data-ip="${item.ip}" data-colo="${colo}" data-latency="${item.latency || 0}"><div class="ip-info"><span class="colo-badge" style="${coloStyle}">${coloDisplay}</span><span class="ip-address">${item.ip}</span><span class="speed-result ${speedLatClass}">${item.latency}ms</span><span class="speed-result ${speedDownClass}">${speedDisplay}</span></div><button class="action-btn" onclick="copyIP('${item.ip}')">複製</button></div>`;
                        }).join('') : '<p style="text-align:center; padding:30px; color:#a1a1aa;">暫無後端優選數據，請點擊「💻 本地優選」或等待定時任務</p>'}
                    </div>
                </div>
            </div>
            
        </div>
        `}
    </div>

    <div class="modal" id="login-modal"><div class="modal-content"><h3>🔐 管理員登入</h3><input type="password" id="admin-pass" class="modal-input" placeholder="輸入密碼"><div style="text-align:right; margin-top: 10px;"><button class="button" onclick="loginModal()">登入</button></div></div></div>

    <div class="modal" id="sources-modal">
        <div class="modal-content" style="max-width: 550px; width: 95%;">
            <h3>⚙️ IP 來源網址管理</h3>
            <p style="font-size:0.775rem; color:var(--text-sub); margin-bottom:12px;">請輸入您的訂閱網址 (每行輸入一個 URL，留空儲存將會還原為系統預設值)：</p>
            <textarea id="sources-textarea" class="modal-input" style="height: 250px; font-family: monospace; font-size: 0.8rem; resize: vertical; line-height: 1.4;" placeholder="https://example.com/ips.txt"></textarea>
            <div style="text-align:right; margin-top: 16px; display: flex; justify-content: space-between; align-items: center;">
                <button class="small-btn" onclick="resetSourcesToDefault()" style="height: 36px; padding: 0 12px; font-size: 0.8rem; border-color: var(--border);">🔄 載入系統預設</button>
                <div>
                    <button class="small-btn" onclick="document.getElementById('sources-modal').style.display='none'" style="height: 36px; padding: 0 12px; font-size: 0.8rem; border-color: var(--border); margin-right: 8px;">取消</button>
                    <button class="button" onclick="saveSources()" style="height: 36px; padding: 0 16px; font-size: 0.8rem;">儲存變更</button>
                </div>
            </div>
        </div>
    </div>

    <script>
        const COLO_MAP = ${JSON.stringify(COLO_MAP)};
        const FAST_IP_COUNT = ${FAST_IP_COUNT};
        const BROWSER_TEST_MAX_IPS = ${BROWSER_TEST_MAX_IPS};
        let sessionId = '${sessionId || ''}';
        let isLoggedIn = ${isLoggedIn};
        let tokenConfig = ${tokenConfig ? JSON.stringify(tokenConfig) : 'null'};
        let activeTab = 'fast';
        let cachedLists = {
            fast: ${JSON.stringify(fastIPs)},
            browser: ${JSON.stringify(browserFastIPs)}
        };

        document.addEventListener('DOMContentLoaded', function() {
            document.addEventListener('keydown', function(e) {
                if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

                if (e.key === 'Enter') {
                    if (!isLoggedIn) {
                        e.preventDefault(); loginMain();
                    } else {
                        const loginModalEl = document.getElementById('login-modal');
                        if (loginModalEl && loginModalEl.style.display === 'flex') { e.preventDefault(); loginModal(); }
                    }
                }
            });

            if (!isLoggedIn) {
                const savedSession = localStorage.getItem('cf_session');
                if (savedSession) {
                    const url = new URL(window.location.href);
                    if (url.searchParams.get('session') !== savedSession) {
                        url.searchParams.set('session', savedSession);
                        window.location.href = url.toString();
                        return;
                    }
                }
                const savedPass = localStorage.getItem('cf_admin_pass');
                const passInput = document.getElementById('main-pass');
                const checkbox = document.getElementById('remember-pass-main');
                if (savedPass && passInput) {
                    passInput.value = savedPass;
                    if (checkbox) checkbox.checked = true;
                    passInput.focus();
                }
            }

            const savedLogs = sessionStorage.getItem('restore_logs');
            if (savedLogs) {
                const logBox = document.getElementById('log-box');
                if (logBox) {
                    logBox.innerHTML = savedLogs;
                    logBox.style.display = 'block';
                    logBox.scrollTop = logBox.scrollHeight;
                }
                sessionStorage.removeItem('restore_logs');
            }
        });

        document.addEventListener('click', function() {
            const dropdown = document.getElementById('admin-dropdown');
            if (dropdown) dropdown.style.display = 'none';
        });

        function toggleAdminDropdown(event) {
            if (event) event.stopPropagation();
            const dropdown = document.getElementById('admin-dropdown');
            if (dropdown) {
                dropdown.style.display = dropdown.style.display === 'none' ? 'block' : 'none';
            }
        }

        function getAuthHeaders(extra = {}) {
            const headers = { ...extra };
            if (sessionId) headers['Authorization'] = 'Bearer ' + sessionId;
            else if (tokenConfig && tokenConfig.token) headers['Authorization'] = 'Token ' + tokenConfig.token;
            return headers;
        }

        function setTestButtonsDisabled(disabled) {
            const localBtn = document.getElementById('local-opt-btn');
            const speedBtn = document.getElementById('speedtest-btn');
            if (localBtn) localBtn.disabled = disabled;
            if (speedBtn) speedBtn.disabled = disabled;
        }

        function renderIPList(list, tab = activeTab) {
            const container = document.getElementById('ip-list');
            if (!container) return;
            if (!list || list.length === 0) {
                const emptyText = tab === 'browser'
                    ? '暫無本地優選數據，請點擊「💻 本地優選」'
                    : '暫無後端優選數據，請點擊「💻 本地優選」或等待定時任務';
                container.innerHTML = \`<p style="text-align:center; padding:30px; color:#a1a1aa;">\${emptyText}</p>\`;
                return;
            }
            let htmlStr = '';
            list.forEach(item => {
                const colo = String(item.colo || 'UNK').replace(/[^A-Za-z0-9_-]/g, '') || 'UNK';
                const cnName = COLO_MAP[colo] ? \` (\${COLO_MAP[colo]})\` : '';
                const coloDisplay = colo + cnName;
                const coloStyle = ['HKG', 'SJC', 'LAX', 'TPE'].includes(colo) ? 'color:#10b981;font-weight:700;' : '';
                const latency = Number(item.latency) || 0;
                const speed = Number(item.speed) || 0;
                const speedLatClass = latency < 200 ? 'speed-fast-bg' : '';
                const speedDownClass = speed >= 10 ? 'speed-fast-bg' : '';
                const speedDisplay = speed ? \`\${speed} MB/s\` : '-';
                htmlStr += \`<div class="ip-item" data-ip="\${item.ip}" data-colo="\${colo}" data-latency="\${latency}"><div class="ip-info"><span class="colo-badge" style="\${coloStyle}">\${coloDisplay}</span><span class="ip-address">\${item.ip}</span><span class="speed-result \${speedLatClass}">\${latency}ms</span><span class="speed-result \${speedDownClass}">\${speedDisplay}</span></div><button class="action-btn" onclick="copyIP('\${item.ip}')">複製</button></div>\`;
            });
            container.innerHTML = htmlStr;
        }

        function updateTabLabels() {
            const tabFast = document.getElementById('tab-fast');
            const tabBrowser = document.getElementById('tab-browser');
            if (tabFast) tabFast.innerText = \`🚀 後端優選 (\${cachedLists.fast.length})\`;
            if (tabBrowser) tabBrowser.innerText = \`💻 本地優選 (\${cachedLists.browser.length})\`;
            const statEl = document.getElementById('fast-ip-count');
            if (statEl) statEl.innerText = cachedLists[activeTab].length;
        }

        function switchListTab(tab) {
            activeTab = tab === 'browser' ? 'browser' : 'fast';
            const tabFast = document.getElementById('tab-fast');
            const tabBrowser = document.getElementById('tab-browser');
            if (tabFast) tabFast.classList.toggle('active', activeTab === 'fast');
            if (tabBrowser) tabBrowser.classList.toggle('active', activeTab === 'browser');
            updateTabLabels();
            renderIPList(cachedLists[activeTab], activeTab);
        }

        function copyIP(ip) {
            if (!navigator.clipboard) {
                const ta = document.createElement('textarea');
                ta.value = ip;
                ta.style.position = 'fixed';
                document.body.appendChild(ta);
                ta.select();
                try {
                    document.execCommand('copy');
                    alert('已複製 IP: ' + ip);
                } catch (err) {
                    alert('複製失敗，請手動複製。');
                }
                document.body.removeChild(ta);
                return;
            }
            navigator.clipboard.writeText(ip).then(() => {
                alert('已複製 IP: ' + ip);
            }).catch(err => {
                alert('複製失敗: ' + err);
            });
        }

        function copyAllFastIPs() {
            const items = document.querySelectorAll('.ip-item');
            const ips = Array.from(items).map(el => el.dataset.ip).join('\\n');
            if (!ips) return alert('沒有可複製的 IP');
            if (!navigator.clipboard) {
                const ta = document.createElement('textarea');
                ta.value = ips;
                ta.style.position = 'fixed';
                document.body.appendChild(ta);
                ta.select();
                try {
                    document.execCommand('copy');
                    alert('已複製所有優選 IP 到剪貼簿');
                } catch (err) {
                    alert('複製失敗，請手動複製。');
                }
                document.body.removeChild(ta);
                return;
            }
            navigator.clipboard.writeText(ips).then(() => {
                alert('已複製所有優選 IP 到剪貼簿');
            }).catch(err => {
                alert('複製失敗: ' + err);
            });
        }

        function addLog(msg, type = 'normal') {
            const box = document.getElementById('log-box'); if (!box) return; box.style.display = 'block';
            box.innerHTML += \`<div class="log-line \${type === 'error' ? 'log-error' : type === 'info' ? 'log-info' : ''}">[\${new Date().toLocaleTimeString()}] \${msg}</div>\`;
            box.scrollTop = box.scrollHeight;
        }
        function clearLog() { const box = document.getElementById('log-box'); if (box) box.innerHTML = ''; }

        async function api(path, method = 'GET', body = null) {
            const headers = getAuthHeaders({ 'Content-Type': 'application/json' });
            const opts = { method, headers };
            if (body) opts.body = JSON.stringify(body);
            let url = path;
            if (method === 'GET' && (sessionId || (tokenConfig && tokenConfig.token))) {
                const sep = path.includes('?') ? '&' : '?';
                url += sessionId ? sep + 'session=' + encodeURIComponent(sessionId) : sep + 'token=' + encodeURIComponent(tokenConfig.token);
            }
            return (await fetch(url, opts)).json();
        }

        async function loginMain() {
            const pwd = document.getElementById('main-pass').value;
            const remember = document.getElementById('remember-pass-main').checked;
            performLogin(pwd, remember);
        }

        async function loginModal() {
            const pwd = document.getElementById('admin-pass').value;
            performLogin(pwd, false);
        }

        async function performLogin(password, remember) {
            if (!password) return alert('請輸入密碼');
            const res = await api('/admin-login', 'POST', { password });
            if (res.success) {
                if (remember) {
                    localStorage.setItem('cf_session', res.sessionId);
                    localStorage.setItem('cf_admin_pass', password);
                } else {
                    localStorage.removeItem('cf_session');
                    localStorage.removeItem('cf_admin_pass');
                }
                const url = new URL(window.location.href);
                url.searchParams.set('session', res.sessionId);
                window.location.href = url.toString();
            } else alert(res.error);
        }

        async function logout() {
            await api('/admin-logout', 'POST');
            localStorage.removeItem('cf_session');
            const url = new URL(window.location.href);
            url.searchParams.delete('session');
            window.location.href = url.toString();
        }

        // 僅更新 IP 庫，不執行測速優選
        async function updateIPs() {
            const btn = document.getElementById('update-btn'); btn.disabled = true; btn.innerText = '更新中...';
            clearLog(); addLog('🚀 從來源抓取最新 IP 庫中...', 'info');
            try {
                const res = await api('/update', 'POST');
                if (res.success) {
                    const logBox = document.getElementById('log-box');

                    if (res.results && res.results.length) {
                        res.results.forEach((item, index) => {
                            setTimeout(() => {
                                if (item.status === 'success') {
                                    addLog("➡️ 來源: " + item.name + " | 提取: " + item.count + " 個", 'info');
                                } else {
                                    addLog("❌ 來源: " + item.name + " | 失敗: " + item.error, 'error');
                                }
                                if (logBox) sessionStorage.setItem('restore_logs', logBox.innerHTML);
                            }, (index + 1) * 150);
                        });
                    }

                    const summaryDelay = (res.results ? res.results.length * 150 : 0) + 200;
                    setTimeout(() => {
                        addLog("✅ 更新成功！目前庫存: " + res.totalIPs + " 個 IP (已套用網段隨機抽樣模式)", 'info');
                        if (logBox) sessionStorage.setItem('restore_logs', logBox.innerHTML);
                    }, summaryDelay);

                    const reloadDelay = summaryDelay + 2000;
                    setTimeout(() => {
                        location.reload();
                    }, reloadDelay);
                } else {
                    addLog('❌ 失敗: ' + res.error, 'error');
                    btn.disabled = false; btn.innerText = '🔄 立即更新庫';
                }
            } catch (e) {
                addLog('❌ ' + e.message, 'error');
                btn.disabled = false; btn.innerText = '🔄 立即更新庫';
            }
        }

        async function runDownloadSpeedTests(targets, progressStart = 0, progressEnd = 100) {
            const progressFill = document.getElementById('progress-fill');
            const statusText = document.getElementById('status-text');
            const finalResults = [];
            const DOWNLOAD_BYTES = 2000000; // 2MB
            let count = 0;

            for (const item of targets) {
                count++;
                statusText.innerText = \`正在測試下載: \${item.ip} (\${count}/\${targets.length})\`;
                let speedMBs = 0;

                try {
                    const start = performance.now();
                    const res = await fetch(\`/speedtest?ip=\${encodeURIComponent(item.ip)}&bytes=\${DOWNLOAD_BYTES}\`, {
                        headers: getAuthHeaders()
                    });
                    const contentType = res.headers.get('Content-Type') || '';
                    if (res.ok && contentType.includes('application/octet-stream')) {
                        const blob = await res.blob();
                        const durationSec = (performance.now() - start) / 1000;
                        if (durationSec > 0 && blob.size > 0) {
                            speedMBs = parseFloat(((blob.size / (1024 * 1024)) / durationSec).toFixed(2));
                        }
                    }
                } catch (e) {
                    speedMBs = 0;
                }

                const node = { ...item, speed: speedMBs };
                finalResults.push(node);
                addLog(\`⚡ [\${node.colo}] \${node.ip} - \${node.latency}ms | 下載速度: \${node.speed} MB/s\`, node.speed >= 10 ? 'info' : 'normal');

                const pct = progressStart + ((count / targets.length) * (progressEnd - progressStart));
                progressFill.style.width = pct + '%';
                await new Promise(r => setTimeout(r, 50));
            }

            finalResults.sort((a, b) => {
                if (b.speed !== a.speed) return b.speed - a.speed;
                return a.latency - b.latency;
            });

            return finalResults;
        }

        // 本地優選：從 ⚙️ IP 來源網址抽取 -> 延遲抽樣 -> 前 20 名 2MB 下載頻寬測速 -> 寫入 browser_fast_ips
        async function startLocalOptimize() {
            clearLog();
            setTestButtonsDisabled(true);
            const progressEl = document.getElementById('progress');
            const progressFill = document.getElementById('progress-fill');
            const statusText = document.getElementById('status-text');
            progressEl.style.display = 'block';
            progressFill.style.width = '0%';

            try {
                addLog('🔍 讀取 ⚙️ IP 來源網址名單...', 'info');
                statusText.innerText = '讀取來源網址中...';
                const srcRes = await api('/cidr-sources');
                if (!srcRes.success || !srcRes.urls || srcRes.urls.length === 0) {
                    addLog('❌ 無可用來源網址，請先於「⚙️ 來源管理」設定', 'error');
                    statusText.innerText = '';
                    return;
                }

                const urls = srcRes.urls;
                const URL_BATCH = 15;
                const uniquePool = new Set();

                for (let i = 0; i < urls.length; i += URL_BATCH) {
                    const batch = urls.slice(i, i + URL_BATCH);
                    statusText.innerText = \`正在從來源網址抽取 IP (\${Math.min(i + batch.length, urls.length)}/\${urls.length})...\`;
                    const extractRes = await api('/extract-source-ips', 'POST', { urls: batch });
                    if (extractRes.success) {
                        (extractRes.results || []).forEach(item => {
                            if (item.status === 'success') {
                                addLog(\`➡️ 來源: \${item.name} | 提取: \${item.count} 個\`, 'info');
                            } else {
                                addLog(\`❌ 來源: \${item.name} | 失敗: \${item.error}\`, 'error');
                            }
                        });
                        (extractRes.ips || []).forEach(ip => uniquePool.add(ip));
                    } else {
                        addLog('❌ 抽取來源失敗: ' + (extractRes.error || '未知錯誤'), 'error');
                    }
                    progressFill.style.width = (Math.min(i + batch.length, urls.length) / urls.length * 15) + '%';
                }

                const pool = Array.from(uniquePool);
                if (pool.length === 0) {
                    addLog('❌ 未從來源網址抽取到任何有效 Cloudflare IP', 'error');
                    statusText.innerText = '';
                    return;
                }

                for (let i = pool.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [pool[i], pool[j]] = [pool[j], pool[i]];
                }

                const targets = pool.slice(0, BROWSER_TEST_MAX_IPS);
                addLog(\`🚀 已抽取 \${pool.length} 個官方 IP，開始進行本地延遲測試 (\${targets.length} 個)...\`, 'info');

                const latencyResults = [];
                const PING_BATCH = 10;
                for (let i = 0; i < targets.length; i += PING_BATCH) {
                    const batch = targets.slice(i, i + PING_BATCH);
                    const done = Math.min(i + batch.length, targets.length);
                    statusText.innerText = \`正在測試延遲: \${done}/\${targets.length} (可用: \${latencyResults.length})\`;

                    const outcomes = await Promise.allSettled(batch.map(async ip => {
                        const start = performance.now();
                        const res = await fetch(\`/speedtest?ip=\${encodeURIComponent(ip)}&bytes=1000\`, {
                            headers: getAuthHeaders()
                        });
                        if (!res.ok) return null;
                        const data = await res.json();
                        if (!data || !data.success) return null;
                        return {
                            ip,
                            latency: Math.round(performance.now() - start),
                            colo: data.colo || 'UNK'
                        };
                    }));

                    for (const out of outcomes) {
                        if (out.status === 'fulfilled' && out.value) {
                            latencyResults.push(out.value);
                        }
                    }

                    progressFill.style.width = (15 + (done / targets.length) * 55) + '%';
                    if (i + PING_BATCH < targets.length) await new Promise(r => setTimeout(r, 40));
                }

                if (latencyResults.length === 0) {
                    addLog('❌ 本地延遲測試未發現任何可用節點', 'error');
                    statusText.innerText = '測速失敗';
                    return;
                }

                latencyResults.sort((a, b) => a.latency - b.latency);
                const topNodes = latencyResults.slice(0, FAST_IP_COUNT);
                addLog(\`⚡ 延遲篩選完成（可用 \${latencyResults.length} 個），對前 \${topNodes.length} 名進行 2MB 下載頻寬測速...\`, 'info');

                const finalResults = await runDownloadSpeedTests(topNodes, 70, 100);

                cachedLists.browser = finalResults;
                switchListTab('browser');

                const uploadRes = await api('/upload-browser-results', 'POST', { fastIPs: finalResults });
                if (uploadRes.success) {
                    addLog('✅ 本地優選結果（已依下載頻寬排序）已同步至雲端 KV (browser_fast_ips)', 'info');
                } else {
                    addLog('⚠️ 同步失敗: ' + (uploadRes.error || '未知錯誤'), 'error');
                }
                statusText.innerText = '本地優選完成 (已依下載頻寬排序)';
            } catch (e) {
                addLog('❌ 本地優選發生錯誤: ' + e.message, 'error');
                statusText.innerText = '執行發生錯誤';
            } finally {
                setTimeout(() => { progressEl.style.display = 'none'; }, 2000);
                setTestButtonsDisabled(false);
            }
        }

        // 對當前分頁列表（後端優選或本地優選）重新執行 2MB 下載頻寬測速
        async function startSpeedTest() {
            const targetTab = activeTab;
            const endpoint = targetTab === 'browser' ? '/browser-ips' : '/fast-ips';
            const uploadEndpoint = targetTab === 'browser' ? '/upload-browser-results' : '/upload-results';
            let targets = [];

            try {
                const res = await api(endpoint);
                if (res && res.fastIPs && res.fastIPs.length) {
                    targets = JSON.parse(JSON.stringify(res.fastIPs));
                }
            } catch (e) {}

            if (!targets.length && cachedLists[targetTab] && cachedLists[targetTab].length) {
                targets = JSON.parse(JSON.stringify(cachedLists[targetTab]));
            }

            if (!targets.length) {
                return addLog('❌ 當前分頁無可用節點，請先點擊「💻 本地優選」或等待定時任務產生優選節點', 'error');
            }

            clearLog();
            setTestButtonsDisabled(true);
            const progressEl = document.getElementById('progress');
            const progressFill = document.getElementById('progress-fill');
            const statusText = document.getElementById('status-text');
            progressEl.style.display = 'block';
            progressFill.style.width = '0%';

            try {
                const label = targetTab === 'browser' ? '本地優選' : '後端優選';
                addLog(\`⚡ 開始對「\${label}」的 \${targets.length} 個節點進行下載頻寬測速 (單節點 2MB)...\`, 'info');

                const finalResults = await runDownloadSpeedTests(targets, 0, 100);
                cachedLists[targetTab] = finalResults;
                updateTabLabels();
                renderIPList(finalResults, targetTab);

                const uploadRes = await api(uploadEndpoint, 'POST', { fastIPs: finalResults });
                if (uploadRes.success) {
                    addLog(\`✅ \${label}結果（已依下載頻寬排序）已同步至雲端 KV\`, 'info');
                } else {
                    addLog('⚠️ 同步失敗: ' + (uploadRes.error || '未知錯誤'), 'error');
                }
                statusText.innerText = '測速完成 (已依下載頻寬排序)';
            } catch (e) {
                addLog('❌ 測速失敗: ' + e.message, 'error');
            } finally {
                setTimeout(() => { progressEl.style.display = 'none'; }, 2000);
                setTestButtonsDisabled(false);
            }
        }

        // 只複製網址本身，不帶 https://
        function copyApiUrl(type) {
            const host = window.location.host;
            const parts = host.split('.');
            const subdomainHost = parts.length >= 3 ? (parts[0] = type, parts.join('.')) : type + '.' + host;
            const url = subdomainHost;

            if (!navigator.clipboard) {
                const ta = document.createElement('textarea');
                ta.value = url;
                ta.style.position = 'fixed';
                document.body.appendChild(ta);
                ta.select();
                try {
                    document.execCommand('copy');
                    alert('已複製網址: ' + url);
                } catch (err) {
                    alert('複製失敗，請手動複製: ' + url);
                }
                document.body.removeChild(ta);
                return;
            }

            navigator.clipboard.writeText(url).then(() => alert('已複製網址: ' + url)).catch(() => alert('複製失敗'));
        }

        async function openSourcesModal() {
            const modal = document.getElementById('sources-modal');
            const textarea = document.getElementById('sources-textarea');
            if (!modal || !textarea) return;

            textarea.value = '讀取中...';
            modal.style.display = 'flex';

            try {
                const res = await api('/cidr-sources');
                if (res.success && res.urls) {
                    textarea.value = res.urls.join('\\n');
                } else {
                    textarea.value = '讀取失敗: ' + (res.error || '未知錯誤');
                }
            } catch (e) {
                textarea.value = '讀取發生錯誤: ' + e.message;
            }
        }

        async function saveSources() {
            const textarea = document.getElementById('sources-textarea');
            if (!textarea) return;

            const urls = textarea.value.split('\\n').map(u => u.trim()).filter(u => u.length > 0);
            try {
                const res = await api('/cidr-sources', 'POST', { urls });
                if (res.success) {
                    alert('來源網址儲存成功！將在下次更新庫或本地優選時生效。');
                    document.getElementById('sources-modal').style.display = 'none';
                } else {
                    alert('儲存失敗: ' + res.error);
                }
            } catch (e) {
                alert('儲存發生錯誤: ' + e.message);
            }
        }

        function resetSourcesToDefault() {
            if (confirm('確定要載入系統預設的訂閱來源嗎？儲存後將覆蓋您目前的自訂名單。')) {
                const defaults = ${JSON.stringify(CIDR_SOURCE_URLS)};
                document.getElementById('sources-textarea').value = defaults.join('\\n');
            }
        }
    </script>
</body>
</html>`;

    return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
