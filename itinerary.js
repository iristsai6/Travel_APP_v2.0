/** itinerary.js：依日期和時間排序的行程，標記時間衝突 */
import { watchList, addEntry, removeEntry } from "./store.js";
import { openModal, closeModal, showToast, escapeHtml, field, btn, save, showLoadError } from "./utils.js";
import { checkItineraryConflicts } from "./algorithm.js";

export function renderItineraryPage(container, { session, cleanups }) {
    container.innerHTML = `
        <div class="space-y-4">
            <button id="add-btn" class="${btn}">新增行程</button>
            <div id="list" class="space-y-4"></div>
        </div>`;
    container.querySelector("#add-btn").addEventListener("click", () => openAddModal(session.code));
    const list = container.querySelector("#list");

    cleanups.push(watchList(session.code, "itinerary", (items) => {
        items.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
        const days = [...new Set(items.map((i) => i.date))];
        list.innerHTML = days.map((day) => {
            const today = items.filter((i) => i.date === day);
            const conflicts = checkItineraryConflicts(today);
            return `<h3 class="font-bold pt-2">${escapeHtml(day)}</h3>` + today.map((i) => `
                <div class="glass-panel p-4 rounded-2xl flex gap-3 border-l-4 ${conflicts[i.id] ? "border-l-rose-500" : "border-l-orange-500"}">
                    <div class="text-sm font-mono text-slate-400">${escapeHtml(i.startTime)}<br>${escapeHtml(i.endTime)}</div>
                    <div class="flex-1 min-w-0">
                        <h4 class="font-bold">${escapeHtml(i.title)}</h4>
                        <p class="text-xs text-slate-400">📍 ${escapeHtml(i.location || i.title)}</p>
                        ${conflicts[i.id] ? `<p class="text-xs text-rose-500">⚠️ 時間和其他行程重疊</p>` : ""}
                    </div>
                    <button data-id="${escapeHtml(i.id)}" class="text-xs text-rose-500">刪除</button>
                </div>`).join("");
        }).join("") || `<p class="text-sm text-slate-400">還沒有行程。</p>`;
    }, () => showLoadError(container)));

    list.addEventListener("click", (e) => {
        const id = e.target.dataset.id;
        if (id && confirm("刪除這個行程？")) save(removeEntry(session.code, "itinerary", id));
    });
}

function openAddModal(code) {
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
        save(addEntry(code, "itinerary", entry));
        closeModal();
    });
}
