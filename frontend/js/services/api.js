/**
 * FILE: js/services/api.js
 * MÔ TẢ: Gọi backend Node.js. Địa chỉ backend khai báo một chỗ duy nhất trong js/common.js (API_ORIGIN).
 */
async function apiGet(path, timeoutMs = 8000) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
        const response = await fetch(`${API_ORIGIN}${path}`, { signal: ctl.signal });
        if (!response.ok) throw new Error(`Lỗi HTTP ${response.status}`);
        const data = await response.json();
        if (data && data.error) throw new Error(data.error);
        return data;
    } finally { clearTimeout(timer); }
}

/* Dữ liệu bản đồ: ưu tiên database; nếu backend chưa chạy thì dùng bản lưu kèm data/map-data.json
   nên bản đồ và tìm đường vẫn hoạt động. */
async function fetchMapData(rootPath = '../..') {
    const saved = fetch(`${rootPath}/data/map-data.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    try {
        const data = await apiGet('/api/map-data', 3500);
        if (!Array.isArray(data.nodes) || !data.nodes.length) throw new Error('Database chưa có dữ liệu bản đồ');
        return { ...data, photos: (await saved)?.photos || {}, source: 'database' };
    } catch (error) {
        console.info('Bản đồ đang dùng dữ liệu lưu kèm (không kết nối được backend):', error.message);
        const data = await saved;
        return data ? { ...data, source: 'file' } : null;
    }
}

async function fetchActivities() {
    const data = await apiGet('/api/activities');
    return Array.isArray(data.activities) ? data.activities : [];
}
