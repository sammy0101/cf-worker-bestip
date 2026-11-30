# Complete Project Codebase
Generated on: Mon Nov 30 15:54:49 UTC 2026

## File: src/utils.js
````js
// src/utils.js

export function ipToNum(ip) {
    return ip.split('.').reduce((a, b) => a * 256 + parseInt(b, 10), 0) >>> 0;
}

export function numToIp(n) {
    return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}

export function isValidIPv4(ip) {
    return typeof ip === 'string' && /^((25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/.test(ip);
}

export function jsonResponse(data, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
}

export function handleCORS() {
    return new Response(null, {
        headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        }
    });
}

// 檢查某個 IP 是否落在特定的 CIDR 網段內（含無符號位元遮罩網路對齊）
export function isIpInCidr(ip, cidr) {
    try {
        if (!isValidIPv4(ip) || typeof cidr !== 'string') return false;
        const [cidrIp, maskStr] = cidr.split('/');
        if (!isValidIPv4(cidrIp)) return false;
        const maskBits = maskStr === undefined ? 32 : parseInt(maskStr, 10);
        if (isNaN(maskBits) || maskBits < 0 || maskBits > 32) return false;
        if (maskBits === 0) return true;
        const mask = (~0 << (32 - maskBits)) >>> 0;
        return ((ipToNum(ip) & mask) >>> 0) === ((ipToNum(cidrIp) & mask) >>> 0);
    } catch {
        return false;
    }
}

// 檢查 IP 是否屬於 Cloudflare 官方 IP 集
export function isCloudflareIP(ip, cfCidrs) {
    return cfCidrs.some(cidr => isIpInCidr(ip, cidr));
}

````

## File: src/html.js
````js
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

````

## File: src/index.js
````js
// src/index.js
import { serveHTML } from './html.js';
import { handleCORS, jsonResponse } from './utils.js';
import { verifyAdmin, handleAdminLogin, handleAdminLogout, handleAdminStatus, handleAdminToken } from './auth.js';
import { getStoredIPs, updateAllIPs, autoSpeedTestAndStore, handleSpeedTest, handleUploadResults, handleUploadBrowserResults, handleExtractSourceIPs, handleGetFastIPsText, handleGetBrowserIPsText, handleGetFastIPs, handleGetBrowserIPs, handleGetIPs, handleRawIPs, handleItdogData, handleUserIP, handleGetCidrSources, handleSaveCidrSources } from './ip.js';
import { AUTO_TEST_MAX_IPS, SAFE_SUBREQUEST_LIMIT } from './config.js';

const CRON_UPDATE_IPS = '0 */6 * * *';
const CRON_SPEED_TEST = '5 */6 * * *';

export default {
    async scheduled(event, env, ctx) {
        ctx.waitUntil(handleScheduled(event, env));
    },

    async fetch(request, env, ctx) {
        const url = new URL(request.url);
        const path = url.pathname;
        const hostname = url.hostname.toLowerCase();

        if (!env.IP_STORAGE) return new Response('錯誤：KV 未綁定', { status: 500 });
        if (request.method === 'OPTIONS') return handleCORS();

        try {
            if (hostname.startsWith('fast.') || hostname.startsWith('fast-')) return await handleGetFastIPsText(env, request);
            if (hostname.startsWith('browser.') || hostname.startsWith('web.')) return await handleGetBrowserIPsText(env, request);
            if (hostname.startsWith('all.') || hostname.startsWith('ips.') || hostname.startsWith('raw.')) return await handleGetIPs(env, request);

            switch (path) {
                case '/': return await serveHTML(env, request);
                case '/update': if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405); return await handleUpdate(env, request);
                case '/extract-source-ips': if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405); return await handleExtractSourceIPs(env, request);
                case '/upload-results': if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405); return await handleUploadResults(env, request);
                case '/upload-browser-results': if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405); return await handleUploadBrowserResults(env, request);
                case '/ips': return await handleGetIPs(env, request);
                case '/ip.txt': return await handleGetIPs(env, request);
                case '/raw': return await handleRawIPs(env, request);
                case '/fast-ips': return await handleGetFastIPs(env, request);
                case '/fast-ips.txt': return await handleGetFastIPsText(env, request);
                case '/browser-ips': return await handleGetBrowserIPs(env, request);
                case '/browser-ips.txt': return await handleGetBrowserIPsText(env, request);
                case '/speedtest': return await handleSpeedTest(request, env);
                case '/itdog-data': return await handleItdogData(env, request);
                case '/my-ip': return handleUserIP(request);
                case '/admin-login': return await handleAdminLogin(request, env);
                case '/admin-status': return await handleAdminStatus(env);
                case '/admin-logout': return await handleAdminLogout(request, env);
                case '/admin-token': return await handleAdminToken(request, env);

                // 動態網址來源控制端點
                case '/cidr-sources':
                    if (request.method === 'POST') return await handleSaveCidrSources(env, request);
                    return await handleGetCidrSources(env);

                default: return jsonResponse({ error: 'Endpoint not found' }, 404);
            }
        } catch (error) {
            return jsonResponse({ error: error.message }, 500);
        }
    }
};

async function runScheduledUpdateIPs(env) {
    const { uniqueIPs, results, usedSubrequests } = await updateAllIPs(env);
    await env.IP_STORAGE.put('cloudflare_ips', JSON.stringify({
        ips: uniqueIPs,
        lastUpdated: new Date().toISOString(),
        count: uniqueIPs.length,
        sources: results
    }));
    return { uniqueIPs, usedSubrequests };
}

async function handleScheduled(event, env) {
    if (event && event.cron === CRON_UPDATE_IPS) {
        await runScheduledUpdateIPs(env);
        return;
    }

    const stored = await getStoredIPs(env);
    const existingIPs = Array.isArray(stored.ips) ? stored.ips : [];

    // 5 */6 * * *（或手動測試觸發）：直接從 KV 既有 IP 庫抽樣滿額 45 個節點測速
    if (existingIPs.length > 0) {
        await autoSpeedTestAndStore(env, existingIPs, AUTO_TEST_MAX_IPS);
        return;
    }

    // 若首次冷啟動時 KV 尚無任何 IP，則先更新來源並以剩餘額度執行測速
    if (event && (event.cron === CRON_SPEED_TEST || !event.cron || event.cron)) {
        const { uniqueIPs, usedSubrequests } = await runScheduledUpdateIPs(env);
        const remainingBudget = Math.max(0, SAFE_SUBREQUEST_LIMIT - usedSubrequests);
        await autoSpeedTestAndStore(env, uniqueIPs, Math.min(AUTO_TEST_MAX_IPS, remainingBudget));
    }
}

// 僅更新 IP 庫，不執行後端測速優選
async function handleUpdate(env, request) {
    if (!await verifyAdmin(request, env)) return jsonResponse({ error: '需要權限' }, 401);
    const start = Date.now();
    const { uniqueIPs, results } = await updateAllIPs(env);
    await env.IP_STORAGE.put('cloudflare_ips', JSON.stringify({
        ips: uniqueIPs,
        lastUpdated: new Date().toISOString(),
        count: uniqueIPs.length,
        sources: results
    }));

    return jsonResponse({
        success: true,
        duration: (Date.now() - start) + 'ms',
        totalIPs: uniqueIPs.length,
        results: results
    });
}

````

## File: src/auth.js
````js
// src/auth.js
import { jsonResponse } from './utils.js';

export function generateToken() {
    let r = '';
    const c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    for (let i = 0; i < 32; i++) r += c.charAt(Math.floor(Math.random() * c.length));
    return r;
}

export async function getTokenConfig(env) {
    try {
        return JSON.parse(await env.IP_STORAGE.get('token_config'));
    } catch {
        return null;
    }
}

export async function verifyAdmin(request, env) {
    if (!env.ADMIN_PASSWORD) return true;
    try {
        const authHeader = request.headers.get('Authorization');
        if (authHeader && authHeader.startsWith('Bearer ')) {
            if (await env.IP_STORAGE.get(`session_${authHeader.slice(7)}`)) return true;
        }
        const url = new URL(request.url);
        if (url.searchParams.get('session') && await env.IP_STORAGE.get(`session_${url.searchParams.get('session')}`)) return true;

        const tc = await getTokenConfig(env);
        if (tc) {
            if (!tc.neverExpire && new Date(tc.expires) < new Date()) return false;
            const t = url.searchParams.get('token') || (authHeader && authHeader.startsWith('Token ') ? authHeader.slice(6) : null);
            if (t && t === tc.token) {
                tc.lastUsed = new Date().toISOString();
                await env.IP_STORAGE.put('token_config', JSON.stringify(tc));
                return true;
            }
        }
        return false;
    } catch {
        return false;
    }
}

export async function handleAdminLogin(request, env) {
    if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
    try {
        const { password } = await request.json();
        if (!env.ADMIN_PASSWORD) return jsonResponse({ success: false, error: '未設置 ADMIN_PASSWORD' }, 400);
        if (password === env.ADMIN_PASSWORD) {
            let tokenConfig = await getTokenConfig(env);
            if (!tokenConfig) {
                tokenConfig = {
                    token: generateToken(),
                    expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
                    createdAt: new Date().toISOString(),
                    lastUsed: null
                };
                await env.IP_STORAGE.put('token_config', JSON.stringify(tokenConfig));
            }
            const sessionId = generateToken();
            await env.IP_STORAGE.put(
                `session_${sessionId}`,
                JSON.stringify({ loggedIn: true, createdAt: new Date().toISOString() }),
                { expirationTtl: 86400 }
            );
            return jsonResponse({ success: true, sessionId, tokenConfig, message: '登入成功' });
        } else {
            return jsonResponse({ success: false, error: '密碼錯誤' }, 401);
        }
    } catch (e) {
        return jsonResponse({ error: e.message }, 500);
    }
}

export async function handleAdminToken(request, env) {
    if (!await verifyAdmin(request, env)) return jsonResponse({ error: '需要權限' }, 401);
    if (request.method === 'GET') return jsonResponse({ tokenConfig: await getTokenConfig(env) });
    if (request.method === 'POST') {
        const { token, expiresDays, neverExpire } = await request.json();
        const newToken = token ? String(token).trim() : generateToken();
        const validDays = Number(expiresDays) > 0 ? Number(expiresDays) : 30;
        const expiresDate = neverExpire
            ? new Date(Date.now() + 100 * 365 * 24 * 60 * 60 * 1000).toISOString()
            : new Date(Date.now() + validDays * 24 * 60 * 60 * 1000).toISOString();
        const config = {
            token: newToken,
            expires: expiresDate,
            createdAt: new Date().toISOString(),
            lastUsed: null,
            neverExpire: !!neverExpire
        };
        await env.IP_STORAGE.put('token_config', JSON.stringify(config));
        return jsonResponse({ success: true, tokenConfig: config, message: 'Token更新成功' });
    }
    return jsonResponse({ error: 'Method not allowed' }, 405);
}

// 僅回傳布林狀態，絕不向未認證端點暴露 tokenConfig
export async function handleAdminStatus(env) {
    const tc = await getTokenConfig(env);
    return jsonResponse({
        hasAdminPassword: !!env.ADMIN_PASSWORD,
        hasToken: !!tc
    });
}

export async function handleAdminLogout(request, env) {
    try {
        const authHeader = request.headers.get('Authorization');
        let sessionId = null;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            sessionId = authHeader.slice(7);
        } else {
            const url = new URL(request.url);
            sessionId = url.searchParams.get('session');
        }
        if (sessionId) {
            await env.IP_STORAGE.delete(`session_${sessionId}`);
        }
    } catch {}
    return jsonResponse({ success: true });
}

````

## File: src/config.js
````js
// src/config.js

export const VERSION = "V4.3.1";             // 系統版本號
export const FAST_IP_COUNT = 20;             // 優質 IP 數量
export const AUTO_TEST_MAX_IPS = 45;        // 定時任務測速最大數量 (安全限制在 45 以內)
export const SAFE_SUBREQUEST_LIMIT = 45;    // 單次執行外部子請求安全硬上限，防止免費方案部署時超過 50 上限
export const BROWSER_TEST_MAX_IPS = 1000;    // 本地優選瀏覽器抽樣測速最大數量

// IP 來源網址列表 (亞洲優化庫)
export const CIDR_SOURCE_URLS = [
    'https://bestcf.pages.dev/uouin/all.txt',
    'https://bestcf.pages.dev/wetest/ipv4.txt',
    'https://bestcf.pages.dev/moistr/all.txt',
    'https://bestcf.pages.dev/gslege/Cfxyz.txt',
    'https://bestcf.pages.dev/gslege/SG.txt',
    'https://bestcf.pages.dev/gslege/US.txt',
    'https://bestcf.pages.dev/gslege/JP.txt',
    'https://bestcf.pages.dev/cfyes/ipv4.txt',
    'https://bestcf.pages.dev/nirevil/ipv4.txt',
    'https://raw.githubusercontent.com/ymyuuu/IPDB/refs/heads/main/BestCF/bestcfv4.txt',
    'https://bestcf.pages.dev/zhixuanwang/ipv4-onlyip.txt',
    'https://raw.githubusercontent.com/joname1/BestCFip/refs/heads/main/ipv4.txt',
    'https://raw.githubusercontent.com/Senflare/Senflare-IP/refs/heads/main/IPlist-Pro.txt',
    'https://bestcf.pages.dev/vvhan/ipv4.txt',
    'https://bestcf.pages.dev/ircf/ipv4.txt',
    'https://raw.githubusercontent.com/gshtwy/CF-DNS-Clone/refs/heads/main/wetest-cloudflare-v4.txt',
    'https://090227.pages.dev/bestcf?isp=all&ips=20',
    'https://090227.pages.dev/bestcf?isp=ct&ips=50',
];

// 全球機房代碼對照表
export const COLO_MAP = {
    'HKG': '香港', 'TPE': '台北', 'NRT': '東京', 'KIX': '大阪', 'ICN': '首爾', 'FUK': '福岡', 'OKA': '沖繩', 'CTS': '札幌', 'KHH': '高雄',
    'SIN': '新加坡', 'KUL': '吉隆坡', 'BKK': '曼谷', 'MNL': '馬尼拉', 'SGN': '胡志明市', 'HAN': '河內', 'CGK': '雅加達', 'KNO': '棉蘭', 'DPS': '峇里島', 'PNH': '金邊', 'RGN': '仰光', 'VTE': '永珍',
    'LAX': '洛杉磯', 'SJC': '聖荷西', 'SFO': '舊金山', 'SEA': '西雅圖', 'PDX': '波特蘭', 'YVR': '溫哥華', 'SAN': '聖地牙哥', 'PHX': '鳳凰城', 'LAS': '拉斯維加斯', 'SMF': '沙加緬度', 'SLC': '鹽湖城',
    'JFK': '紐約', 'EWR': '紐華克', 'ORD': '芝加哥', 'IAD': '華盛頓', 'MIA': '邁阿密', 'DFW': '達拉斯', 'IAH': '休士頓', 'ATL': '亞特蘭大', 'YYZ': '多倫多', 'YUL': '蒙特婁', 'DEN': '丹佛', 'BOS': '波士頓', 'PHL': '費城', 'DTW': '底特律', 'MSP': '明尼阿波利斯',
    'LHR': '倫敦', 'AMS': '阿姆斯特丹', 'FRA': '法蘭克福', 'CDG': '巴黎', 'MAD': '馬德里', 'ZRH': '蘇黎世', 'MXP': '米蘭', 'VIE': '維也納', 'ARN': '斯德哥爾摩', 'OSL': '奧斯陸', 'CPH': '哥本哈根', 'HEL': '赫爾辛基', 'WAW': '華沙', 'PRG': '布拉格', 'BUD': '布達佩斯', 'OTP': '布加勒斯特', 'ATH': '雅典', 'IST': '伊斯坦堡', 'DUB': '都柏林', 'BRU': '布魯塞爾', 'MUC': '慕尼黑', 'TXL': '柏林', 'LIS': '里斯本', 'FCO': '羅馬', 'BCN': '巴塞隆納',
    'SYD': '雪梨', 'MEL': '墨爾本', 'BNE': '布里斯本', 'PER': '伯斯', 'AKL': '奧克蘭', 'ADL': '阿得雷德', 'CBR': '坎培拉',
    'SCL': '聖地亞哥', 'GRU': '聖保羅', 'EZE': '布宜諾斯艾利斯', 'BOG': '波哥大', 'LIM': '利馬', 'GIG': '里約熱內盧', 'QRO': '克雷塔羅',
    'DXB': '杜拜', 'TLV': '特拉維夫', 'DOH': '杜哈', 'JNB': '約翰尼斯堡', 'CPT': '開普敦', 'BOM': '孟買', 'DEL': '德里', 'MAA': '清奈', 'HYD': '海得拉巴', 'KWI': '科威特', 'RUH': '利雅德', 'MCT': '馬斯喀特'
};

````

## File: src/ip.js
````js
// src/ip.js
import { CIDR_SOURCE_URLS, COLO_MAP, AUTO_TEST_MAX_IPS, FAST_IP_COUNT, SAFE_SUBREQUEST_LIMIT } from './config.js';
import { ipToNum, numToIp, isValidIPv4, jsonResponse, isCloudflareIP } from './utils.js';
import { verifyAdmin } from './auth.js';

const MAX_SPEEDTEST_BYTES = 10 * 1024 * 1024; // 10MB 硬上限
const MAX_EXTRACT_BATCH_URLS = 25;
const FALLBACK_CF_CIDRS = [
    "173.245.48.0/20", "103.21.244.0/22", "103.22.200.0/22", "103.31.4.0/22",
    "141.101.64.0/18", "190.93.240.0/20", "188.114.96.0/20", "197.234.240.0/22",
    "198.41.128.0/17", "162.158.0.0/15", "104.16.0.0/13", "104.24.0.0/14",
    "172.64.0.0/13", "131.0.72.0/22"
];

// 獲取動態來源（優先讀取 KV，若無則讀取 config.js 預設名單）
export async function getCidrSources(env) {
    try {
        const stored = await env.IP_STORAGE.get('cidr_source_urls');
        if (stored) {
            return JSON.parse(stored);
        }
    } catch {}
    return CIDR_SOURCE_URLS;
}

export async function getStoredIPs(env) {
    try { return JSON.parse(await env.IP_STORAGE.get('cloudflare_ips')) || { ips: [] }; } catch { return { ips: [] }; }
}

export async function getStoredSpeedIPs(env) {
    try { return JSON.parse(await env.IP_STORAGE.get('cloudflare_fast_ips')) || { fastIPs: [] }; } catch { return { fastIPs: [] }; }
}

export async function getStoredBrowserIPs(env) {
    try { return JSON.parse(await env.IP_STORAGE.get('browser_fast_ips')) || { fastIPs: [] }; } catch { return { fastIPs: [] }; }
}

async function getOfficialCloudflareCidrs() {
    let officialCidrs = [];
    let usedSubrequests = 1;
    try {
        const cfIpsRes = await fetch('https://api.cloudflare.com/client/v4/ips', {
            signal: AbortSignal.timeout(5000),
            headers: { 'User-Agent': 'CF-Worker' }
        });
        if (cfIpsRes.ok) {
            const data = await cfIpsRes.json();
            if (data.success && data.result && data.result.ipv4_cidrs) {
                officialCidrs = data.result.ipv4_cidrs;
            }
        }
    } catch (e) {
        console.error("無法取得 Cloudflare 官方即時 IP 白名單，將起用備用清單:", e.message);
    }

    if (officialCidrs.length === 0) {
        officialCidrs = FALLBACK_CF_CIDRS;
    }
    return { officialCidrs, usedSubrequests };
}

async function fetchAndExtractFromUrls(urls, officialCidrs) {
    const uniqueIPs = new Set();
    const results = [];
    const cidrRegex = /\b(?:[0-9]{1,3}\.){3}[0-9]{1,3}(?:\/(?:[0-9]{1,2}))?\b/gi;
    let usedSubrequests = 0;

    for (const url of urls) {
        usedSubrequests++;
        try {
            const txt = await fetchURLWithTimeout(url);
            const matches = txt.match(cidrRegex) || [];
            let count = 0;
            matches.forEach(m => {
                if (m.includes('/')) {
                    expandCIDR(m).forEach(ip => {
                        if (isValidIPv4(ip) && isCloudflareIP(ip, officialCidrs)) {
                            uniqueIPs.add(ip);
                            count++;
                        }
                    });
                } else if (isValidIPv4(m) && isCloudflareIP(m, officialCidrs)) {
                    uniqueIPs.add(m);
                    count++;
                }
            });
            results.push({ name: url, status: 'success', count });
        } catch (e) {
            results.push({ name: url, status: 'error', error: e.message });
        }
    }

    return {
        uniqueIPs: Array.from(uniqueIPs).sort((a, b) => ipToNum(a) - ipToNum(b)),
        results,
        usedSubrequests
    };
}

export async function updateAllIPs(env) {
    const urls = await getCidrSources(env);
    const { officialCidrs, usedSubrequests: cfSubrequests } = await getOfficialCloudflareCidrs();
    const { uniqueIPs, results, usedSubrequests: urlSubrequests } = await fetchAndExtractFromUrls(urls, officialCidrs);

    return {
        uniqueIPs,
        results,
        usedSubrequests: cfSubrequests + urlSubrequests
    };
}

// 供前端「本地優選」分批從 ⚙️ IP 來源網址抽取並驗證官方 IP（不覆寫 cloudflare_ips）
export async function handleExtractSourceIPs(env, request) {
    if (!await verifyAdmin(request, env)) return jsonResponse({ error: '需要權限' }, 401);
    try {
        const body = await request.json();
        const rawUrls = Array.isArray(body && body.urls) ? body.urls : await getCidrSources(env);
        const cleanedUrls = rawUrls
            .map(u => String(u).trim())
            .filter(u => u.startsWith('http://') || u.startsWith('https://'))
            .slice(0, MAX_EXTRACT_BATCH_URLS);

        if (cleanedUrls.length === 0) {
            return jsonResponse({ success: true, ips: [], results: [] });
        }

        const { officialCidrs } = await getOfficialCloudflareCidrs();
        const { uniqueIPs, results } = await fetchAndExtractFromUrls(cleanedUrls, officialCidrs);
        return jsonResponse({ success: true, ips: uniqueIPs, results });
    } catch (e) {
        return jsonResponse({ error: e.message }, 500);
    }
}

export function expandCIDR(cidr, maxSample = 10) {
    try {
        const [ip, m] = cidr.split('/');
        if (!isValidIPv4(ip)) return [];
        const mask = parseInt(m, 10);
        if (isNaN(mask) || mask < 0 || mask > 32) return [];
        if (mask === 32) return [ip];

        const maskBits = mask === 0 ? 0 : ((~0 << (32 - mask)) >>> 0);
        const start = (ipToNum(ip) & maskBits) >>> 0;
        const total = Math.pow(2, 32 - mask);
        const res = new Set();
        const sampleSize = total > maxSample ? maxSample : total;

        if (total <= maxSample) {
            for (let i = 0; i < total; i++) {
                res.add(numToIp((start + i) >>> 0));
            }
        } else {
            while (res.size < sampleSize) {
                const randomOffset = Math.floor(Math.random() * total);
                res.add(numToIp((start + randomOffset) >>> 0));
            }
        }
        return Array.from(res);
    } catch {
        return [];
    }
}

export async function autoSpeedTestAndStore(env, ips, limit = AUTO_TEST_MAX_IPS) {
    if (!ips || !ips.length || limit <= 0) {
        return { fastIPs: [], testedCount: 0, skipped: true };
    }

    const randomIPs = [...ips];
    for (let i = randomIPs.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [randomIPs[i], randomIPs[j]] = [randomIPs[j], randomIPs[i]];
    }

    const safeLimit = Math.min(limit, SAFE_SUBREQUEST_LIMIT);
    const targets = randomIPs.slice(0, safeLimit);
    const results = [];
    const BATCH = 5;

    for (let i = 0; i < targets.length; i += BATCH) {
        const batch = targets.slice(i, i + BATCH);
        const outcomes = await Promise.allSettled(batch.map(ip => testIPSpeed(ip)));
        for (const out of outcomes) {
            if (out.status === 'fulfilled' && out.value && out.value.success) {
                results.push({ ip: out.value.ip, latency: Math.round(out.value.latency), colo: out.value.colo });
            }
        }
        if (i + BATCH < targets.length) await new Promise(r => setTimeout(r, 200));
    }

    results.sort((a, b) => a.latency - b.latency);
    const fastIPs = results.slice(0, FAST_IP_COUNT);

    if (fastIPs.length > 0) {
        await env.IP_STORAGE.put('cloudflare_fast_ips', JSON.stringify({
            fastIPs,
            lastTested: new Date().toISOString(),
            count: fastIPs.length,
            source: 'backend_auto'
        }));
    }

    return { fastIPs, testedCount: targets.length, skipped: false };
}

export async function handleSpeedTest(request, env) {
    if (!await verifyAdmin(request, env)) return jsonResponse({ error: '需要權限' }, 401);

    const url = new URL(request.url);
    const ip = url.searchParams.get('ip');
    const rawBytes = parseInt(url.searchParams.get('bytes') || '1000', 10);
    const bytes = isNaN(rawBytes) ? 1000 : Math.min(Math.max(rawBytes, 1000), MAX_SPEEDTEST_BYTES);

    if (!ip || !isValidIPv4(ip)) return jsonResponse({ error: '無效的 IPv4 位址' }, 400);

    try {
        const testUrl = `https://speed.cloudflare.com/__down?bytes=${bytes}`;
        const timeout = bytes > 1000 ? 7000 : 2500;
        const response = await fetch(testUrl, {
            headers: { 'Host': 'speed.cloudflare.com' },
            cf: { resolveOverride: ip },
            signal: AbortSignal.timeout(timeout)
        });
        if (!response.ok) throw new Error(response.statusText);

        if (bytes <= 1000) {
            await response.text();
            const ray = response.headers.get('cf-ray');
            return jsonResponse({ success: true, ip, colo: ray ? ray.split('-').pop() : null, time: new Date() });
        }

        const ray = response.headers.get('cf-ray');
        return new Response(response.body, {
            headers: {
                'Content-Type': 'application/octet-stream',
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Expose-Headers': 'CF-Ray',
                'CF-Ray': ray || ''
            }
        });
    } catch (error) {
        const errStatus = bytes > 1000 ? 502 : 200;
        return jsonResponse({ success: false, ip, error: error.message }, errStatus);
    }
}

export async function testIPSpeed(ip) {
    try {
        const start = Date.now();
        const res = await fetch('https://speed.cloudflare.com/__down?bytes=1000', {
            headers: { 'Host': 'speed.cloudflare.com' },
            cf: { resolveOverride: ip },
            signal: AbortSignal.timeout(2500)
        });
        if (!res.ok) throw new Error('HTTP Error: ' + res.status);
        await res.text();
        const ray = res.headers.get('cf-ray');
        return { success: true, ip, latency: Date.now() - start, colo: ray ? ray.split('-').pop() : null };
    } catch (e) {
        return { success: false, ip, error: e.message };
    }
}

async function validateAndStoreFastIPs(env, kvKey, source, fastIPs) {
    const validated = fastIPs
        .filter(item => item && isValidIPv4(item.ip))
        .slice(0, FAST_IP_COUNT)
        .map(item => ({
            ip: item.ip,
            latency: Number.isFinite(Number(item.latency)) ? Math.round(Number(item.latency)) : 0,
            colo: typeof item.colo === 'string' ? item.colo.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 8) || 'UNK' : 'UNK',
            speed: Number.isFinite(Number(item.speed)) ? Number(item.speed) : 0
        }));

    await env.IP_STORAGE.put(kvKey, JSON.stringify({
        fastIPs: validated,
        lastTested: new Date().toISOString(),
        count: validated.length,
        source
    }));

    return validated;
}

// 後端優選測速上傳（儲存至 cloudflare_fast_ips）
export async function handleUploadResults(env, request) {
    if (!await verifyAdmin(request, env)) return jsonResponse({ error: '需要權限' }, 401);
    try {
        const { fastIPs } = await request.json();
        if (!fastIPs || !Array.isArray(fastIPs)) return jsonResponse({ error: '無效數據' }, 400);
        await validateAndStoreFastIPs(env, 'cloudflare_fast_ips', 'browser_upload', fastIPs);
        return jsonResponse({ success: true });
    } catch (e) {
        return jsonResponse({ error: e.message }, 500);
    }
}

// 本地優選測速上傳（獨立儲存至 browser_fast_ips）
export async function handleUploadBrowserResults(env, request) {
    if (!await verifyAdmin(request, env)) return jsonResponse({ error: '需要權限' }, 401);
    try {
        const { fastIPs } = await request.json();
        if (!fastIPs || !Array.isArray(fastIPs)) return jsonResponse({ error: '無效數據' }, 400);
        await validateAndStoreFastIPs(env, 'browser_fast_ips', 'browser_local_optimize', fastIPs);
        return jsonResponse({ success: true });
    } catch (e) {
        return jsonResponse({ error: e.message }, 500);
    }
}

function formatFastIPsText(list, format) {
    if (format === 'ip') {
        return list.map(i => i.ip).join('\n');
    }
    return list.map(i => {
        const cn = COLO_MAP[i.colo] ? `(${COLO_MAP[i.colo]})` : '';
        const speedStr = i.speed ? ` | ${i.speed} MB/s` : '';
        return `${i.ip}#${i.colo}${cn}:${i.latency}ms${speedStr}`;
    }).join('\n');
}

// 後端優選 IP 純文字 API 導出
export async function handleGetFastIPsText(env, request) {
    const url = new URL(request.url);
    const format = url.searchParams.get('format');
    const data = await getStoredSpeedIPs(env);
    const txt = formatFastIPsText(data.fastIPs || [], format);
    return new Response(txt, { headers: { 'Content-Type': 'text/plain;charset=utf-8' } });
}

// 本地優選結果純文字 API 導出
export async function handleGetBrowserIPsText(env, request) {
    const url = new URL(request.url);
    const format = url.searchParams.get('format');
    const data = await getStoredBrowserIPs(env);
    const txt = formatFastIPsText(data.fastIPs || [], format);
    return new Response(txt, { headers: { 'Content-Type': 'text/plain;charset=utf-8' } });
}

export async function handleGetFastIPs(env, request) { return jsonResponse(await getStoredSpeedIPs(env)); }
export async function handleGetBrowserIPs(env, request) { return jsonResponse(await getStoredBrowserIPs(env)); }
export async function handleGetIPs(env, request) { const d = await getStoredIPs(env); return new Response((d.ips || []).join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); }
export async function handleRawIPs(env, request) { return jsonResponse(await getStoredIPs(env)); }
export async function handleItdogData(env, request) { const d = await getStoredSpeedIPs(env); return jsonResponse({ ips: (d.fastIPs || []).map(i => i.ip) }); }

export async function handleUserIP(request) {
    const cf = request.cf;
    const ip = request.headers.get('CF-Connecting-IP');
    return jsonResponse({
        ip: ip,
        country: cf ? cf.country : 'UNK',
        city: cf ? cf.city : '',
        asn: cf ? cf.asn : '',
        colo: cf ? cf.colo : ''
    });
}

export async function handleGetCidrSources(env) {
    const urls = await getCidrSources(env);
    return jsonResponse({ success: true, urls });
}

export async function handleSaveCidrSources(env, request) {
    if (!await verifyAdmin(request, env)) return jsonResponse({ error: '需要權限' }, 401);
    try {
        const { urls } = await request.json();
        if (!urls || !Array.isArray(urls)) return jsonResponse({ error: '無效數據' }, 400);

        const cleanedUrls = urls.map(u => String(u).trim()).filter(u => u.startsWith('http://') || u.startsWith('https://'));
        await env.IP_STORAGE.put('cidr_source_urls', JSON.stringify(cleanedUrls));
        return jsonResponse({ success: true, urls: cleanedUrls });
    } catch (e) {
        return jsonResponse({ error: e.message }, 500);
    }
}

async function fetchURLWithTimeout(url) {
    const res = await fetch(url, {
        signal: AbortSignal.timeout(8000),
        headers: { 'User-Agent': 'CF-Worker' }
    });
    if (!res.ok) throw new Error('HTTP Error: ' + res.status + ' ' + res.statusText);
    return await res.text();
}

````

## File: README.md
````md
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

````

## File: .github/workflows/combine-code.yml
````yml
name: Generate All Codebase to MD

on:
  push:
    branches:
      - main
    paths-ignore:
      - 'combined_project_code.md' # 避免此檔案自身更新引發無限循環
  workflow_dispatch: # 支援在 GitHub 網頁上手動觸發執行

permissions:
  contents: write

jobs:
  build:
    runs-on: ubuntu-latest

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Combine All Files into MD
        run: |
          OUT_FILE="combined_project_code.md"
          echo "# Complete Project Codebase" > "$OUT_FILE"
          echo "Generated on: $(date)" >> "$OUT_FILE"
          echo "" >> "$OUT_FILE"

          # 遍歷專案內的所有檔案，排除依賴、Git 歷史、打包產物及二進位檔案
          find . -type f \
            -not -path "*/node_modules/*" \
            -not -path "*/.git/*" \
            -not -path "*/dist/*" \
            -not -name "package-lock.json" \
            -not -name "yarn.lock" \
            -not -name "pnpm-lock.yaml" \
            -not -name "$OUT_FILE" \
            -not -name "*.png" \
            -not -name "*.jpg" \
            -not -name "*.jpeg" \
            -not -name "*.gif" \
            -not -name "*.ico" \
            -not -name "*.woff*" \
            -not -name "*.ttf" | while read -r file; do
              
              # 取得相對路徑與副檔名
              rel_path="${file#./}"
              ext="${file##*.}"
              
              # 如果無副檔名，清除變數避免格式混亂
              if [ "$ext" = "$rel_path" ]; then
                ext=""
              fi
              
              # 寫入檔案標題
              echo "## File: $rel_path" >> "$OUT_FILE"
              # 使用四個反單引號（````）包裹，防止內部程式碼的三個反單引號造成排版衝突
              echo "\`\`\`\`$ext" >> "$OUT_FILE"
              cat "$file" >> "$OUT_FILE"
              echo "" >> "$OUT_FILE"
              echo "\`\`\`\`" >> "$OUT_FILE"
              echo "" >> "$OUT_FILE"
          done

      - name: Commit and Push changes
        run: |
          git config --local user.email "github-actions[bot]@users.noreply.github.com"
          git config --local user.name "github-actions[bot]"
          git add combined_project_code.md
          
          if git diff --staged --quiet; then
            echo "No changes in codebase."
          else
            git commit -m "docs: auto-generate complete codebase [skip ci]"
            git push origin main
          fi

````

## File: .github/workflows/deploy.yml
````yml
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

````

## File: wrangler.toml
````toml
name = "cf-worker-bestip"
main = "src/index.js"
compatibility_date = "2024-03-01"

# KV 命名空間綁定
[[kv_namespaces]]
binding = "IP_STORAGE"
id = "KV_ID_PLACEHOLDER"

# ----------------- 每 6 小時雙階段錯開排程設定 -----------------
# 0 */6 * * * : 專責更新完整 IP 庫 (cloudflare_ips)
# 5 */6 * * * : 專責抽樣 45 個節點測速並寫入後端優選清單 (cloudflare_fast_ips)
[triggers]
crons = ["0 */6 * * *", "5 */6 * * *"]

````

