/** map.js：頁面內嵌 Google 地圖，並可開啟地點與路線（不需要 API 金鑰） */
import { watchList } from "./store.js";
import { escapeHtml, showLoadError } from "./utils.js";

const place = (i) => encodeURIComponent(i.location || i.title);

export function renderMapPage(container, { session, cleanups }) {
    let selected = ""; // 目前地圖顯示的地點（已編碼）
    container.innerHTML = `<div class="space-y-4">
        <iframe id="map-frame" title="地圖" class="hidden w-full h-80 rounded-2xl border-0" loading="lazy"></iframe>
        <div id="map-list" class="space-y-4"></div></div>`;
    const frame = container.querySelector("#map-frame");
    const list = container.querySelector("#map-list");
    const show = (query) => {
        frame.classList.toggle("hidden", !query);
        if (query && query !== selected) frame.src = `https://www.google.com/maps?q=${query}&hl=zh-TW&output=embed`;
        selected = query;
    };
    list.addEventListener("click", (e) => {
        const button = e.target.closest("[data-q]");
        if (!button) return;
        show(button.dataset.q);
        frame.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });

    cleanups.push(watchList(session.code, "itinerary", (items) => {
        items.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
        const days = [...new Set(items.map((i) => i.date))];
        list.innerHTML = days.map((day) => {
            const stops = items.filter((i) => i.date === day);
            const via = stops.slice(1, -1).map(place).join("%7C");
            const route = `https://www.google.com/maps/dir/?api=1&origin=${place(stops[0])}&destination=${place(stops[stops.length - 1])}${via ? `&waypoints=${via}` : ""}`;
            return `<div class="glass-panel p-5 rounded-2xl space-y-2">
                <h3 class="font-bold">${escapeHtml(day)}</h3>
                ${stops.map((s) => `<button data-q="${place(s)}" class="block text-sm underline text-left">📍 ${escapeHtml(s.location || s.title)}</button>`).join("")}
                ${stops.length > 1 ? `<a class="inline-block text-sm font-bold text-orange-500" target="_blank" rel="noopener" href="${route}">開啟當日路線 →</a>` : ""}
            </div>`;
        }).join("") || `<p class="text-sm text-slate-400">先到「行程」新增地點。</p>`;
        const all = items.map(place);
        show(all.includes(selected) ? selected : all[0] || "");
    }, () => showLoadError(container)));
}
