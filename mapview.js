/** mapview.js：行程頁上方的地圖（OpenStreetMap 編號地圖，可切換成 Google 地圖） */
import { coordOf, placeName, distance } from "./places.js";
import { escapeHtml } from "./utils.js";

function routeUrl(stops) {
    const q = stops.map((s) => encodeURIComponent(placeName(s)));
    if (q.length < 2) return `https://www.google.com/maps/search/?api=1&query=${q[0]}`;
    const via = q.slice(1, -1).join("%7C");
    return `https://www.google.com/maps/dir/?api=1&origin=${q[0]}&destination=${q[q.length - 1]}${via ? `&waypoints=${via}` : ""}`;
}

export function createMapView(box, cleanups) {
    box.innerHTML = `
        <div class="text-right mb-2"><a id="route-link" target="_blank" rel="noopener" class="inline-block px-3 py-1.5 rounded-full bg-slate-200 dark:bg-zinc-800 text-orange-500 text-xs font-bold">看行程 Google 地圖 ↗</a></div>
        <div class="relative h-48 rounded-2xl overflow-hidden isolate bg-slate-200 dark:bg-zinc-800">
            <div id="osm" class="absolute inset-0 z-0"></div>
            <div id="google" class="hidden absolute inset-0 z-10">
                <iframe title="Google 地圖" class="w-full h-full border-0"></iframe>
                <button type="button" class="absolute bottom-2 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-zinc-900 text-orange-400 text-xs font-bold shadow">回編號地圖</button>
            </div>
        </div>`;
    const google = box.querySelector("#google");
    const frame = google.querySelector("iframe");
    const link = box.querySelector("#route-link");
    google.querySelector("button").addEventListener("click", () => google.classList.add("hidden"));

    const L = window.L;
    let map, layer, last = "";
    if (L) {
        map = L.map(box.querySelector("#osm"));
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19, attribution: "© OpenStreetMap contributors"
        }).addTo(map);
        map.setView([25.04, 121.56], 11);
        layer = L.layerGroup().addTo(map);
        cleanups.push(() => map.remove());
    } else {
        box.querySelector("#osm").innerHTML = `<p class="text-xs text-center p-4">地圖載入失敗，請重新整理。</p>`;
    }

    return {
        showGoogle(item) {
            frame.src = `https://www.google.com/maps?q=${encodeURIComponent(placeName(item))}&hl=zh-TW&output=embed`;
            google.classList.remove("hidden");
        },
        /** 顯示某一天的地點（依時間排序好的陣列） */
        showDay(day, stops) {
            box.classList.toggle("hidden", !stops.length);
            if (!stops.length) return;
            link.href = routeUrl(stops);
            const points = stops.map((s, i) => ({ n: i + 1, name: placeName(s), at: coordOf(s) })).filter((p) => p.at);
            const key = day + JSON.stringify(points);
            if (!map || key === last) return;
            last = key;
            google.classList.add("hidden");
            map.invalidateSize();
            layer.clearLayers();
            if (!points.length) return;
            L.polyline(points.map((p) => p.at), { color: "#ea580c", weight: 3, dashArray: "6 6" }).addTo(layer);
            points.forEach((p) => L.marker(p.at, {
                icon: L.divIcon({ className: "map-num", html: String(p.n), iconSize: [24, 24] })
            }).bindTooltip(escapeHtml(p.name)).addTo(layer));
            // 縮放到主要地點；很遠的點（例如機場）只留連線指向它
            const mid = (k) => points.map((p) => p.at[k]).sort((a, b) => a - b)[Math.floor((points.length - 1) / 2)];
            const center = [mid(0), mid(1)];
            const near = points.filter((p) => distance(center, p.at) < 25);
            map.fitBounds((near.length ? near : points).map((p) => p.at), { padding: [30, 30], maxZoom: 15 });
        }
    };
}
