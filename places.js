/** places.js：地點轉座標（OpenStreetMap Nominatim）、距離與交通時間估算 */
const CACHE_KEY = "TRAVEL_APP_PLACES";
let cache = {};
try { cache = JSON.parse(localStorage.getItem(CACHE_KEY)) || {}; } catch { /* 沒有快取就重查 */ }

let queue = Promise.resolve(); // Nominatim 使用規範：每秒最多查一次
const pending = new Set();

export const placeName = (item) => item.location || item.title;

// 示範行程用到的大阪地點（約略座標），查詢服務連不上時地圖仍能標出來
const KNOWN = {
    "關西國際機場": [34.434, 135.244], "心齋橋": [34.675, 135.501], "道頓堀": [34.6687, 135.5013],
    "大阪城": [34.6873, 135.5262], "梅田藍天大廈": [34.7053, 135.4903], "日本環球影城": [34.6654, 135.4323],
    "東大寺": [34.689, 135.8398], "奈良公園": [34.685, 135.843], "黑門市場": [34.6655, 135.5065],
    "大阪海遊館": [34.6545, 135.429], "新世界": [34.6525, 135.506], "難波": [34.6666, 135.501]
};

/** 已知座標回傳 [lat, lng]；查不到回傳 null；還沒查回傳 undefined */
export function coordOf(item) {
    if (item.coord && item.coord.q === placeName(item)) return [item.coord.lat, item.coord.lng];
    return KNOWN[placeName(item)] || cache[placeName(item)];
}

/** 在背景查詢缺少的座標，每查到一個就呼叫 onFound */
export function locate(items, onFound) {
    const near = items.map(coordOf).find(Boolean); // 同一趟旅行的地點，優先找附近的
    for (const item of items) {
        const q = placeName(item);
        if (coordOf(item) !== undefined || pending.has(q)) continue;
        pending.add(q);
        queue = queue.then(async () => {
            const view = near ? `&viewbox=${near[1] - 1},${near[0] + 1},${near[1] + 1},${near[0] - 1}` : "";
            try {
                const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=zh-TW${view}&q=${encodeURIComponent(q)}`);
                if (!res.ok) throw new Error(res.status);
                const [hit] = await res.json();
                cache[q] = hit ? [Number(hit.lat), Number(hit.lon)] : null;
                if (hit) localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
            } catch (err) {
                console.error("查詢地點失敗:", q, err);
                cache[q] = null;
            }
            pending.delete(q);
            onFound();
            await new Promise((done) => setTimeout(done, 1100));
        });
    }
}

/** 兩點直線距離（公里） */
export function distance(a, b) {
    const rad = Math.PI / 180;
    const x = (b[1] - a[1]) * rad * Math.cos(((a[0] + b[0]) / 2) * rad);
    return Math.hypot(x, (b[0] - a[0]) * rad) * 6371;
}

export const MODES = { walk: "步行", train: "電車", taxi: "計程車" };
export const defaultMode = (km) => (km < 1.2 ? "walk" : "train");

/** 用直線距離粗估分鐘數（沒有查班次與路況） */
export function estimate(km, mode) {
    const road = km * 1.25;
    if (mode === "walk") return Math.round((road / 4.5) * 60);
    if (mode === "train") return Math.round(8 + (road / (km > 15 ? 45 : 25)) * 60);
    return Math.round(4 + (road / (km > 15 ? 55 : 20)) * 60);
}
