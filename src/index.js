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
