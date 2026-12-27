/** itinerary.js：依日期和時間排序的行程，上方固定一張小地圖，標記時間衝突 */
import { watchList, addEntry, removeEntry } from "./store.js";
import { openModal, closeModal, showToast, escapeHtml, field, btn, save, showLoadError } from "./utils.js";
import { checkItineraryConflicts } from "./algorithm.js";

const place = (i) => encodeURIComponent(i.location || i.title);

function routeLink(stops) {
    const via = stops.slice(1, -1).map(place).join("%7C");
    return `https://www.google.com/maps/dir/?api=1&origin=${place(stops[0])}&destination=${place(stops[stops.length - 1])}${via ? `&waypoints=${via}` : ""}`;
}

export function renderItineraryPage(container, { session, cleanups }) {
    container.innerHTML = `
        <div class="space-y-4">
            <div id="map-box" class="hidden sticky top-16 z-30 py-2 bg-slate-50 dark:bg-zinc-950">
                <iframe id="map-frame" title="地圖" class="block w-full h-44 rounded-2xl border-0"></iframe>
            </div>
            <button id="add-btn" class="${btn}">新增行程</button>
            <div id="list" class="space-y-4"></div>
        </div>`;
    container.querySelector("#add-btn").addEventListener("click", () => openAddModal(session.code, (date) => closed.delete(date)));
    let closed; // 收合中的日期；第一次載入時只展開第一天
    const list = container.querySelector("#list");
    const box = container.querySelector("#map-box");
    const frame = container.querySelector("#map-frame");
    let selected = ""; // 目前地圖顯示的地點（已編碼）
    const show = (query) => {
        box.classList.toggle("hidden", !query);
        if (query && query !== selected) frame.src = `https://www.google.com/maps?q=${query}&hl=zh-TW&output=embed`;
        selected = query;
    };

    cleanups.push(watchList(session.code, "itinerary", (items) => {
        items.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
        const days = [...new Set(items.map((i) => i.date))];
        if (!closed && days.length) closed = new Set(days.slice(1));
        list.innerHTML = days.map((day) => {
            const today = items.filter((i) => i.date === day);
            const conflicts = checkItineraryConflicts(today);
            return `<details data-day="${escapeHtml(day)}" ${closed.has(day) ? "" : "open"}>
                <summary class="glass-panel cursor-pointer select-none rounded-2xl px-4 py-3 font-bold">${escapeHtml(day)}<span class="ml-2 text-xs font-normal text-slate-400">${today.length} 個行程${Object.keys(conflicts).length ? " ⚠️" : ""}</span></summary>
                <div class="space-y-4 pt-3">
                ${today.length > 1 ? `<a class="block text-right text-sm font-bold text-orange-500" target="_blank" rel="noopener" href="${routeLink(today)}">當日路線 →</a>` : ""}` + today.map((i) => `
                <div data-q="${place(i)}" class="glass-panel cursor-pointer p-4 rounded-2xl flex gap-3 border-l-4 ${conflicts[i.id] ? "border-l-rose-500" : "border-l-orange-500"}">
                    <div class="text-sm font-mono text-slate-400">${escapeHtml(i.startTime)}<br>${escapeHtml(i.endTime)}</div>
                    <div class="flex-1 min-w-0">
                        <h4 class="font-bold">${escapeHtml(i.title)}</h4>
                        <p class="text-xs text-slate-400">📍 ${escapeHtml(i.location || i.title)}</p>
                        ${conflicts[i.id] ? `<p class="text-xs text-rose-500">⚠️ 時間和其他行程重疊</p>` : ""}
                    </div>
                    <a href="https://www.google.com/maps/search/?api=1&query=${place(i)}" target="_blank" rel="noopener" aria-label="在 Google 地圖開啟" title="在 Google 地圖開啟" class="self-center p-2 text-orange-500"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z"/><circle cx="12" cy="10" r="2.5"/></svg></a>
                    <button data-id="${escapeHtml(i.id)}" class="text-xs text-rose-500">刪除</button>
                </div>`).join("") + `</div></details>`;
        }).join("") || `<p class="text-sm text-slate-400">還沒有行程。</p>`;
        const all = items.map(place);
        show(all.includes(selected) ? selected : all[0] || "");
    }, () => showLoadError(container)));

    list.addEventListener("toggle", (e) => {
        const { day } = e.target.dataset;
        if (e.target.open) closed.delete(day);
        else closed.add(day);
    }, true);

    list.addEventListener("click", (e) => {
        const id = e.target.dataset.id;
        if (id) {
            if (confirm("刪除這個行程？")) save(removeEntry(session.code, "itinerary", id));
            return;
        }
        const card = e.target.closest("[data-q]");
        if (card) show(card.dataset.q);
    });
}

function openAddModal(code, onAdd) {
    openModal(`
        <h3 class="text-xl font-bold mb-4">新增行程</h3>
        <div class="space-y-3">
            <input id="m-title" maxlength="60" placeholder="行程名稱" class="${field}">
            <input id="m-location" maxlength="80" placeholder="地點（地圖搜尋用，可不填）" class="${field}">
            <input id="m-date" type="date" class="${field}">
            <div class="grid grid-cols-2 gap-2">
                <input id="m-start" type="time" class="${field}">
                <input id="m-end" type="time" class="${field}">
            </div>
            <div class="flex gap-2">
                <button id="m-cancel" class="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-zinc-800">取消</button>
                <button id="m-submit" class="${btn} flex-1">儲存</button>
            </div>
        </div>`);
    const v = (id) => document.getElementById(id).value.trim();
    document.getElementById("m-cancel").addEventListener("click", closeModal);
    document.getElementById("m-submit").addEventListener("click", () => {
        const entry = { title: v("m-title"), location: v("m-location"), date: v("m-date"), startTime: v("m-start"), endTime: v("m-end") };
        if (!entry.title || !entry.date || !entry.startTime || !entry.endTime) return showToast("請填名稱、日期和時間", "warning");
        if (entry.endTime <= entry.startTime) return showToast("結束時間要晚於開始時間", "warning");
        onAdd(entry.date);
        save(addEntry(code, "itinerary", entry));
        closeModal();
    });
}
