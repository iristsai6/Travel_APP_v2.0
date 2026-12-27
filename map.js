/** map.js：用 Google 地圖網址開啟地點與路線（不需要 API 金鑰） */
import { watchList } from "./store.js";
import { escapeHtml, showLoadError } from "./utils.js";

const place = (i) => encodeURIComponent(i.location || i.title);

export function renderMapPage(container, { session, cleanups }) {
    cleanups.push(watchList(session.code, "itinerary", (items) => {
        items.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
        const days = [...new Set(items.map((i) => i.date))];
        container.innerHTML = `<div class="space-y-4">` + (days.map((day) => {
            const stops = items.filter((i) => i.date === day);
            const via = stops.slice(1, -1).map(place).join("%7C");
            const route = `https://www.google.com/maps/dir/?api=1&origin=${place(stops[0])}&destination=${place(stops[stops.length - 1])}${via ? `&waypoints=${via}` : ""}`;
            return `<div class="glass-panel p-5 rounded-2xl space-y-2">
                <h3 class="font-bold">${escapeHtml(day)}</h3>
                ${stops.map((s) => `<a class="block text-sm underline" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${place(s)}">📍 ${escapeHtml(s.location || s.title)}</a>`).join("")}
                ${stops.length > 1 ? `<a class="inline-block text-sm font-bold text-orange-500" target="_blank" rel="noopener" href="${route}">開啟當日路線 →</a>` : ""}
            </div>`;
        }).join("") || `<p class="text-sm text-slate-400">先到「行程」新增地點。</p>`) + `</div>`;
    }, () => showLoadError(container)));
}
