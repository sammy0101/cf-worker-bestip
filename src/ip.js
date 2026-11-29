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
