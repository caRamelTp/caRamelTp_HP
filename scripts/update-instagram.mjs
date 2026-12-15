// ===================================
// Instagram Photo Works データ自動生成スクリプト
// -----------------------------------
// Instagram の最新投稿と画像を取得し、
//   - assets/data/instagram-photos.js（と docs/ 側）
//   - assets/images/instagram/（と docs/ 側）に画像ファイルをローカル保存
// します。
//
// 対応ソース（どちらかを設定）:
//   1. BEHOLD_FEED_URL … Behold.so の JSON Feed URL（例: https://feeds.behold.so/xxxx）
//                        Facebookアカウント・Meta開発者登録不要。無料枠は最新6投稿まで。
//                        画像をローカル保存するため、月間ビュー上限を実質気にせず運用できます。
//   2. IG_ACCESS_TOKEN … Instagram 公式 API (Instagram Login) の長期アクセストークン
//                        表示枚数を自由に増やしたい場合向け（デフォルト12投稿）。
//
// 使い方:
//   BEHOLD_FEED_URL=https://feeds.behold.so/xxxx node scripts/update-instagram.mjs
//   または
//   IG_ACCESS_TOKEN=... node scripts/update-instagram.mjs
//
// オプション:
//   --force             … 既に保存済みの画像も再ダウンロード
//   --refresh-check     … 公式 API トークンのリフレッシュ時期か確認し、必要なら更新して
//                         --token-out=<file> に新トークンを書き出す（投稿取得は行わない）
//   --force-refresh     … 経過日数に関係なくトークンをリフレッシュ（--refresh-check と併用）
//   --mark-refreshed    … state.json のトークン更新日時を記録する（Secret 保存成功後に実行）
//
// 環境変数:
//   BEHOLD_FEED_URL     … Behold.so JSON Feed URL（優先）
//   IG_ACCESS_TOKEN     … Instagram 長期アクセストークン（BEHOLD_FEED_URL 未設定時に使用）
//   IG_KEEP             … 保存する最大投稿数（デフォルト: 12）
//   IG_API_VERSION      … 任意。公式 API バージョン（例: v22.0）
//   IG_REFRESH_DAYS     … 公式 API トークン自動更新の間隔日数（デフォルト: 30）
// ===================================

import {
    writeFileSync,
    readFileSync,
    mkdirSync,
    existsSync,
    readdirSync,
    unlinkSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HAS_DOCS = existsSync(join(ROOT, 'docs'));
const DEFAULT_USERNAME = 'carameltp_cam';
const KEEP = Math.max(0, Number(process.env.IG_KEEP ?? 50)); // 0 なら全投稿取得
const MAX_CAROUSEL_IMAGES = 10;
const REFRESH_INTERVAL_DAYS = Math.max(2, Number(process.env.IG_REFRESH_DAYS || 30));

const DATA_OUTPUTS = [
    join(ROOT, 'assets', 'data', 'instagram-photos.js'),
    ...(HAS_DOCS ? [join(ROOT, 'docs', 'assets', 'data', 'instagram-photos.js')] : []),
];
const IMAGE_DIRS = [
    join(ROOT, 'assets', 'images', 'instagram'),
    ...(HAS_DOCS ? [join(ROOT, 'docs', 'assets', 'images', 'instagram')] : []),
];
const STATE_FILE = join(ROOT, 'scripts', 'instagram-state.json');

const API_VERSION = (process.env.IG_API_VERSION || 'v22.0').replace(/^\/+|\/+$/g, '');
const IG_API_BASE = process.env.IG_API_VERSION
    ? `https://graph.instagram.com/${API_VERSION}`
    : 'https://graph.instagram.com';
const FB_API_BASE = `https://graph.facebook.com/${API_VERSION}`;

// -----------------------------------
// ユーティリティ
// -----------------------------------
function getArgValue(prefix) {
    const found = process.argv.find(a => a.startsWith(prefix));
    return found ? found.slice(prefix.length) : '';
}

function loadState() {
    try {
        const json = JSON.parse(readFileSync(STATE_FILE, 'utf8'));
        return {
            tokenRefreshedAt: json.tokenRefreshedAt || null,
            tokenExpiresAt: json.tokenExpiresAt || null,
        };
    } catch {
        return { tokenRefreshedAt: null, tokenExpiresAt: null };
    }
}

function saveState(state) {
    mkdirSync(dirname(STATE_FILE), { recursive: true });
    writeFileSync(STATE_FILE, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
}

function sanitizeId(id = '') {
    return String(id).replace(/[^a-zA-Z0-9_-]/g, '');
}

function normalizeCaptionForDedup(caption = '') {
    return String(caption)
        .replace(/[\u200B-\u200F\u2060-\u206F\uFEFF]/g, '') // Instagram 改行用の不可視文字を除去
        .replace(/^\.+/, '')                                 // 先頭のドット . を除去
        .replace(/\s+/g, '')                                 // 改行・空白の差を吸収
        .trim();
}

function filterDuplicateReels(items) {
    const photoCaptions = new Set();
    for (const item of items) {
        if (item.mediaType === 'VIDEO') continue;
        const norm = normalizeCaptionForDedup(item.caption);
        if (norm) photoCaptions.add(norm);
    }

    let skipped = 0;
    const filtered = items.filter((item) => {
        if (item.mediaType !== 'VIDEO') return true;
        const norm = normalizeCaptionForDedup(item.caption);
        if (norm && photoCaptions.has(norm)) {
            skipped++;
            return false;
        }
        return true;
    });

    if (skipped > 0) {
        console.log(`Excluded ${skipped} duplicate reel(s) matching photo captions.`);
    }
    return filtered;
}

function extFromContentType(ct = '') {
    const type = ct.split(';')[0].trim().toLowerCase();
    if (type === 'image/png') return '.png';
    if (type === 'image/webp') return '.webp';
    if (type === 'image/avif') return '.avif';
    return '.jpg';
}

async function fetchJson(url) {
    const res = await fetch(url);
    const text = await res.text();
    let json;
    try {
        json = JSON.parse(text);
    } catch {
        throw new Error(`Invalid JSON response (${res.status}): ${text.slice(0, 200)}`);
    }
    if (!res.ok || json.error) {
        const msg = json?.error?.message || `HTTP ${res.status}`;
        const code = json?.error?.code ? ` (code ${json.error.code})` : '';
        const err = new Error(`API error${code}: ${msg}`);
        err.apiError = json?.error;
        throw err;
    }
    return json;
}

// -----------------------------------
// 方式 1: Behold.so JSON Feed から取得
// -----------------------------------
function pickBeholdImageUrl(node) {
    if (!node || typeof node !== 'object') return null;
    const sizes = node.sizes || {};
    const sizedUrl =
        sizes.large?.mediaUrl ||
        sizes.full?.mediaUrl ||
        sizes.medium?.mediaUrl ||
        sizes.small?.mediaUrl;
    if (sizedUrl) return sizedUrl;
    if (node.mediaType === 'VIDEO') return node.thumbnailUrl || null;
    return node.mediaUrl || node.thumbnailUrl || null;
}

function collectBeholdImageUrls(item) {
    if (item.mediaType === 'CAROUSEL_ALBUM' && Array.isArray(item.children) && item.children.length) {
        const urls = item.children
            .slice(0, MAX_CAROUSEL_IMAGES)
            .map(pickBeholdImageUrl)
            .filter(Boolean);
        if (urls.length) return urls;
    }
    const single = pickBeholdImageUrl(item);
    return single ? [single] : [];
}

async function fetchFromBehold(feedUrl) {
    const json = await fetchJson(feedUrl);
    const isArray = Array.isArray(json);
    const username = (!isArray && json.username) ? json.username : DEFAULT_USERNAME;
    const rawList = isArray ? json : (Array.isArray(json.posts) ? json.posts : []);

    const items = rawList.map(item => ({
        id: item.id,
        permalink: item.permalink,
        caption: item.caption || item.prunedCaption || '',
        timestamp: item.timestamp || '',
        mediaType: item.mediaType || 'IMAGE',
        remoteUrls: collectBeholdImageUrls(item),
    }));

    return { username, items };
}

// -----------------------------------
// 方式 2: Instagram 公式 API から取得 + トークンリフレッシュ
// -----------------------------------
async function handleRefreshCheck(token) {
    const state = loadState();
    const force = process.argv.includes('--force-refresh');
    const tokenOut = getArgValue('--token-out=');
    const metaOut = getArgValue('--meta-out=');

    if (!force && state.tokenRefreshedAt) {
        const elapsedMs = Date.now() - Date.parse(state.tokenRefreshedAt);
        const elapsedDays = elapsedMs / 86400000;
        if (Number.isFinite(elapsedDays) && elapsedDays < REFRESH_INTERVAL_DAYS) {
            console.log(
                `Token refresh not needed yet (${elapsedDays.toFixed(1)} / ${REFRESH_INTERVAL_DAYS} days elapsed).`
            );
            return;
        }
    }

    const url = new URL('https://graph.instagram.com/refresh_access_token');
    url.searchParams.set('grant_type', 'ig_refresh_token');
    url.searchParams.set('access_token', token);

    try {
        const json = await fetchJson(url.toString());
        if (!json.access_token) {
            throw new Error('Refresh response did not include access_token');
        }
        const expiresIn = Number(json.expires_in || 5184000);
        const now = new Date();
        const expiresAt = new Date(now.getTime() + expiresIn * 1000).toISOString();

        if (tokenOut) {
            writeFileSync(tokenOut, json.access_token, { encoding: 'utf8', mode: 0o600 });
        }
        if (metaOut) {
            writeFileSync(
                metaOut,
                JSON.stringify({ tokenRefreshedAt: now.toISOString(), tokenExpiresAt: expiresAt }),
                'utf8'
            );
        }
        console.log(`Token refreshed successfully. New expiration: ${expiresAt.slice(0, 10)}`);
    } catch (err) {
        // 新規発行直後（24時間未満）はリフレッシュ不可だが、投稿取得自体は継続できるため警告のみにする
        console.warn(`Token refresh skipped due to API response: ${err.message}`);
    }
}

function handleMarkRefreshed() {
    const metaIn = getArgValue('--meta-in=');
    const state = loadState();
    if (metaIn && existsSync(metaIn)) {
        const meta = JSON.parse(readFileSync(metaIn, 'utf8'));
        state.tokenRefreshedAt = meta.tokenRefreshedAt || new Date().toISOString();
        state.tokenExpiresAt = meta.tokenExpiresAt || state.tokenExpiresAt;
    } else {
        state.tokenRefreshedAt = new Date().toISOString();
    }
    saveState(state);
    console.log(`Recorded token refresh date: ${state.tokenRefreshedAt}`);
}

async function fetchProfile(token, apiBase, userPath) {
    try {
        const url = new URL(`${apiBase}/${userPath}`);
        url.searchParams.set('fields', userPath === 'me' ? 'user_id,username' : 'id,username');
        url.searchParams.set('access_token', token);
        const json = await fetchJson(url.toString());
        return json.username || DEFAULT_USERNAME;
    } catch (err) {
        console.warn(`Could not fetch profile (${err.message}); using default username.`);
        return DEFAULT_USERNAME;
    }
}

async function resolveFacebookIgUserId(token) {
    const explicit = (process.env.IG_USER_ID || '').trim();
    if (explicit) return explicit;

    // 1) システムユーザーに割り当てられた Instagram アカウントを直接探す
    try {
        const url = new URL(`${FB_API_BASE}/me/assigned_instagram_accounts`);
        url.searchParams.set('fields', 'id,username');
        url.searchParams.set('access_token', token);
        const json = await fetchJson(url.toString());
        const match = (json.data || []).find(a => a.username === DEFAULT_USERNAME) || json.data?.[0];
        if (match?.id) return String(match.id);
    } catch { /* 次の方法へ */ }

    // 2) Facebook ページ経由で紐づく instagram_business_account を探す
    try {
        const url = new URL(`${FB_API_BASE}/me/accounts`);
        url.searchParams.set('fields', 'id,name,instagram_business_account{id,username}');
        url.searchParams.set('access_token', token);
        const json = await fetchJson(url.toString());
        for (const page of json.data || []) {
            if (page.instagram_business_account?.id) {
                return String(page.instagram_business_account.id);
            }
        }
    } catch { /* 下でエラー */ }

    throw new Error(
        'Instagram アカウント ID を自動取得できませんでした。リポジトリの Secret に IG_USER_ID（ビジネス設定の Instagram アカウント ID）を登録してください。'
    );
}

async function fetchMediaList(token, apiBase, userPath, limit) {
    const fieldsWithChildren =
        'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{id,media_type,media_url,thumbnail_url}';
    const fieldsBasic = 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp';

    const fetchPages = async (fields) => {
        const all = [];
        const perPage = limit > 0 ? Math.min(50, limit) : 50;
        const firstUrl = new URL(`${apiBase}/${userPath}/media`);
        firstUrl.searchParams.set('fields', fields);
        firstUrl.searchParams.set('limit', String(perPage));
        firstUrl.searchParams.set('access_token', token);

        let nextUrl = firstUrl.toString();
        let guard = 0;
        while (nextUrl && guard++ < 20) {
            const json = await fetchJson(nextUrl);
            const batch = Array.isArray(json.data) ? json.data : [];
            all.push(...batch);
            if (limit > 0 && all.length >= limit) break;
            nextUrl = json.paging?.next || '';
        }
        return all;
    };

    try {
        return await fetchPages(fieldsWithChildren);
    } catch (err) {
        console.warn(`Retrying /media without nested children field (${err.message})`);
        return await fetchPages(fieldsBasic);
    }
}

function collectGraphImageUrls(item) {
    if (item.media_type === 'CAROUSEL_ALBUM' && Array.isArray(item.children?.data) && item.children.data.length) {
        const urls = [];
        for (const child of item.children.data.slice(0, MAX_CAROUSEL_IMAGES)) {
            const u = child.media_type === 'VIDEO' ? child.thumbnail_url : child.media_url;
            if (u) urls.push(u);
        }
        if (urls.length) return urls;
    }
    if (item.media_type === 'VIDEO') {
        return item.thumbnail_url ? [item.thumbnail_url] : [];
    }
    return item.media_url ? [item.media_url] : [];
}

async function fetchFromGraphApi(token) {
    // IGAA... は Instagram Login API (graph.instagram.com)、EAA... 等は Facebook Graph API / SUAT (graph.facebook.com)
    const isIgLoginToken = token.startsWith('IG');
    const apiBase = isIgLoginToken ? IG_API_BASE : FB_API_BASE;
    const userPath = isIgLoginToken ? 'me' : await resolveFacebookIgUserId(token);

    console.log(`Graph API mode: ${isIgLoginToken ? 'Instagram Login' : 'Facebook / System User'} (${userPath})`);
    const username = await fetchProfile(token, apiBase, userPath);
    // 重複リール除外後でも KEEP 件を満たせるよう余裕を持って取得
    const fetchLimit = KEEP > 0 ? KEEP * 2 + 10 : 0;
    const rawItems = await fetchMediaList(token, apiBase, userPath, fetchLimit);
    const items = rawItems.map(item => ({
        id: item.id,
        permalink: item.permalink,
        caption: item.caption || '',
        timestamp: item.timestamp || '',
        mediaType: item.media_type || 'IMAGE',
        remoteUrls: collectGraphImageUrls(item),
    }));
    return { username, items };
}

function checkTokenExpiryWarning() {
    const state = loadState();
    if (!state.tokenExpiresAt) return;
    const daysLeft = (Date.parse(state.tokenExpiresAt) - Date.now()) / 86400000;
    if (Number.isFinite(daysLeft) && daysLeft <= 14) {
        console.warn(
            `WARNING: Instagram access token expires in ${Math.max(0, Math.floor(daysLeft))} days (${state.tokenExpiresAt.slice(0, 10)}).`
        );
    }
}

// -----------------------------------
// 画像ローカル保存・クリーンアップ
// -----------------------------------
function findExistingFile(baseName) {
    const dir = IMAGE_DIRS[0];
    if (!existsSync(dir)) return null;
    for (const ext of ['.jpg', '.jpeg', '.png', '.webp', '.avif']) {
        const candidate = `${baseName}${ext}`;
        if (existsSync(join(dir, candidate))) return candidate;
    }
    return null;
}

async function ensureImageSaved(url, baseName, force) {
    const existing = !force ? findExistingFile(baseName) : null;
    if (existing) {
        // docs 側に未コピーなら同期しておく
        const srcBuf = readFileSync(join(IMAGE_DIRS[0], existing));
        for (const dir of IMAGE_DIRS.slice(1)) {
            mkdirSync(dir, { recursive: true });
            const dest = join(dir, existing);
            if (!existsSync(dest)) writeFileSync(dest, srcBuf);
        }
        return existing;
    }

    const res = await fetch(url);
    if (!res.ok) {
        throw new Error(`Image download failed (${res.status}) for ${baseName}`);
    }
    const ext = extFromContentType(res.headers.get('content-type') || '');
    const filename = `${baseName}${ext}`;
    const buf = Buffer.from(await res.arrayBuffer());

    for (const dir of IMAGE_DIRS) {
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, filename), buf);
    }
    return filename;
}

function cleanupOldImages(keepFiles) {
    let removed = 0;
    for (const dir of IMAGE_DIRS) {
        if (!existsSync(dir)) continue;
        for (const file of readdirSync(dir)) {
            if (file.startsWith('.')) continue;
            if (!keepFiles.has(file)) {
                unlinkSync(join(dir, file));
                removed++;
            }
        }
    }
    return removed;
}

// -----------------------------------
// メイン
// -----------------------------------
async function main() {
    if (process.argv.includes('--mark-refreshed')) {
        handleMarkRefreshed();
        return;
    }

    const beholdUrl = (process.env.BEHOLD_FEED_URL || '').trim();
    const token = (process.env.IG_ACCESS_TOKEN || '').trim();

    if (process.argv.includes('--refresh-check')) {
        if (!token || !token.startsWith('IG')) {
            console.log('System user token or no IG Login token; skipping 60-day refresh.');
            return;
        }
        await handleRefreshCheck(token);
        return;
    }

    if (!beholdUrl && !token) {
        console.error('Error: 環境変数 BEHOLD_FEED_URL または IG_ACCESS_TOKEN を設定してください。');
        process.exit(1);
    }

    const force = process.argv.includes('--force');
    let source;
    if (beholdUrl) {
        console.log('Source: Behold.so JSON Feed');
        source = await fetchFromBehold(beholdUrl);
    } else {
        console.log('Source: Instagram Graph API');
        checkTokenExpiryWarning();
        source = await fetchFromGraphApi(token);
    }

    const { username, items: fetchedItems } = source;
    console.log(`Fetched ${fetchedItems.length} raw items from @${username}`);
    const rawItems = filterDuplicateReels(fetchedItems);

    const posts = [];
    const keepFiles = new Set();

    for (const item of rawItems) {
        if (KEEP > 0 && posts.length >= KEEP) break;
        const safeId = sanitizeId(item.id);
        if (!safeId) continue;

        const remoteUrls = item.remoteUrls || [];
        if (!remoteUrls.length) continue;

        const localImages = [];
        for (let i = 0; i < remoteUrls.length; i++) {
            const baseName = i === 0 ? safeId : `${safeId}-${i + 1}`;
            try {
                const filename = await ensureImageSaved(remoteUrls[i], baseName, force);
                keepFiles.add(filename);
                localImages.push(`assets/images/instagram/${filename}`);
            } catch (err) {
                console.warn(`Skipped image ${baseName}: ${err.message}`);
            }
        }

        if (!localImages.length) continue;

        const timestamp = item.timestamp || '';
        const date = timestamp ? timestamp.slice(0, 10) : '';

        posts.push({
            id: safeId,
            permalink: item.permalink || `https://www.instagram.com/${username}/`,
            caption: (item.caption || '').trim(),
            timestamp,
            date,
            mediaType: item.mediaType || 'IMAGE',
            image: localImages[0],
            images: localImages,
        });
    }

    const removed = cleanupOldImages(keepFiles);
    if (removed > 0) {
        console.log(`Cleaned up ${removed} old cached image file(s).`);
    }

    const payload = {
        updatedAt: new Date().toISOString(),
        username,
        posts,
    };

    const body = `// 自動生成ファイル（scripts/update-instagram.mjs）。手動編集しないでください。\nwindow.INSTAGRAM_PHOTOS = ${JSON.stringify(payload, null, 2)};\n`;
    for (const out of DATA_OUTPUTS) {
        mkdirSync(dirname(out), { recursive: true });
        writeFileSync(out, body, 'utf8');
        console.log(`wrote ${out}`);
    }

    console.log(`Done: ${posts.length} posts saved (${keepFiles.size} images cached).`);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
