/** itinerary.js：行程頁。編號地圖、分組、清單（含交通方式）、課表、勾選批次修改與刪除 */
import { watchList, watchGroup, addEntry, updateEntry, removeEntry, updateGroup } from "./store.js";
import { openModal, closeModal, showToast, escapeHtml, memberNames, field, btn, save, showLoadError } from "./utils.js";
import { checkItineraryConflicts } from "./algorithm.js";
import { coordOf, locate, placeName, distance, estimate, defaultMode, MODES } from "./places.js";
import { createMapView } from "./mapview.js";
import { createTimetable, toMin } from "./timetable.js";

const GROUP_LETTERS = "ABCDEF";
const share = (a, b) => !a.group || !b.group || a.group === b.group;
const chip = "px-3 py-1.5 rounded-full text-xs font-bold bg-slate-200 dark:bg-zinc-800";
const svg = (path) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const PIN = svg('<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z"/><circle cx="12" cy="10" r="2.5"/>');
const PEN = svg('<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1Z"/>');

/** 同組（或全部一起）裡，上一個結束的行程 */
const previousOf = (today, i) => today.slice(0, i).filter((o) => share(o, today[i])).sort((a, b) => a.endTime.localeCompare(b.endTime)).pop();

/** 從上一個行程到這個行程的交通資訊；沒有上一個行程回傳 null */
function legTo(today, i) {
    const prev = previousOf(today, i);
    if (!prev) return null;
    const item = today[i], a = coordOf(prev), b = coordOf(item);
    const km = a && b ? distance(a, b) : null;
    const mode = item.transport?.mode || (km === null ? "train" : defaultMode(km));
    const minutes = km === null ? null : estimate(km, mode);
    const gap = toMin(item.startTime) - toMin(prev.endTime);
    const late = minutes !== null && minutes > gap ? `⚠️ 來不及：兩個行程只空 ${gap} 分，還差 ${minutes - gap} 分` : "";
    return { prev, mode, minutes, late, waiting: a === undefined || b === undefined };
}

const duration = (n) => (n < 60 ? `約 ${n} 分` : `約 ${Math.floor(n / 60)} 小時 ${n % 60} 分`);

function tripDays(group, items) {
    const days = new Set(items.map((i) => i.date));
    const start = Date.parse(group?.startDate), end = Date.parse(group?.endDate);
    if (end >= start && end - start < 15 * 864e5) {
        for (let t = start; t <= end; t += 864e5) days.add(new Date(t).toISOString().slice(0, 10));
    }
    return [...days].sort();
}

export function renderItineraryPage(container, { session, cleanups }) {
    const code = session.code;
    container.innerHTML = `
        <div class="space-y-3">
            <div id="map-box" class="hidden sticky top-16 z-30 py-2 bg-slate-50 dark:bg-zinc-950"></div>
            <div id="team" class="space-y-2 text-xs"></div>
            <div class="flex items-center gap-2">
                <button type="button" id="edit-btn" aria-label="編輯行程" title="編輯行程" class="${chip}">${PEN}</button>
                <button type="button" id="add-btn" class="${chip}">＋ 新增行程</button>
                <span class="flex-1"></span>
                <button type="button" data-view="list" class="${chip}">清單</button>
                <button type="button" data-view="week" class="${chip}">課表</button>
            </div>
            <div id="list" class="space-y-3"></div>
            <div id="week" class="hidden"></div>
            <div id="cart" class="hidden fixed left-0 right-0 bottom-16 lg:bottom-0 lg:left-64 z-40 flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-zinc-900 border-t border-slate-200 dark:border-zinc-800"></div>
        </div>`;
    const $ = (sel) => container.querySelector(sel);
    const list = $("#list"), week = $("#week"), cart = $("#cart"), team = $("#team"), mapBox = $("#map-box");
    const map = createMapView(mapBox, cleanups);
    const timetable = createTimetable(week);
    const picked = new Set();
    const closed = new Set();
    let items = [], group = null, loaded = false, view = "list", editing = false, current = "", alive = true, sure = false;
    cleanups.push(() => { alive = false; });

    const today = (day) => items.filter((i) => i.date === day);
    const byId = (id) => items.find((i) => i.id === id);
    const groupNames = () => group?.groups || ["A", "B"];

    function update(item, patch) {
        Object.assign(item, patch); // 先改畫面，雲端同步隨後到
        items.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
        save(updateEntry(code, "itinerary", item.id, patch));
    }

    function legHtml(leg, item) {
        if (!leg) return "";
        const time = leg.minutes !== null ? duration(leg.minutes) : leg.waiting ? "查詢地點中…" : "地圖找不到地點，無法估時間";
        return `<div class="ml-6 pl-4 border-l-2 border-dashed border-slate-300 dark:border-zinc-700 flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <select data-mode="${escapeHtml(item.id)}" aria-label="到${escapeHtml(item.title)}的交通方式" class="px-2 py-1.5 rounded-lg bg-slate-200 dark:bg-zinc-800 text-base">
                ${Object.entries(MODES).map(([v, t]) => `<option value="${v}" ${v === leg.mode ? "selected" : ""}>${t}</option>`).join("")}
            </select><span>${time}</span>
            ${leg.late ? `<b class="w-full text-rose-500">${leg.late}</b>` : ""}
            ${leg.mode === "train" ? `<input data-line="${escapeHtml(item.id)}" maxlength="40" placeholder="電車班次" value="${escapeHtml(item.transport?.line || "")}" class="w-full max-w-xs px-3 py-2 rounded-lg bg-slate-100 dark:bg-zinc-800 text-base">` : ""}
        </div>`;
    }

    function cardHtml(item, n, stops) {
        const conflict = stops.some((o) => o !== item && share(o, item) && checkItineraryConflicts([item, o])[item.id]);
        const id = escapeHtml(item.id);
        return `<div data-id="${id}" class="glass-panel p-4 rounded-2xl flex items-center gap-3 border-l-4 ${conflict ? "border-l-rose-500" : "border-l-orange-500"}">
            ${editing ? `<input type="checkbox" data-pick="${id}" ${picked.has(item.id) ? "checked" : ""} aria-label="選取 ${escapeHtml(item.title)}" class="w-5 h-5 shrink-0 accent-orange-500">` : ""}
            <div class="text-sm font-mono text-slate-400">${escapeHtml(item.startTime)}<br>${escapeHtml(item.endTime)}</div>
            <div class="flex-1 min-w-0">
                <h4 class="font-bold"><span class="inline-flex items-center justify-center w-5 h-5 mr-1 rounded-full bg-orange-500 text-white text-xs">${n}</span>${escapeHtml(item.title)}</h4>
                <p class="text-xs text-slate-400">📍 ${escapeHtml(placeName(item))}</p>
                ${conflict ? `<p class="text-xs text-rose-500">⚠️ 時間和其他行程重疊</p>` : ""}
                <select data-group="${id}" aria-label="分組" class="mt-1 px-2 py-0.5 rounded-full bg-slate-200 dark:bg-zinc-800 text-base">
                    ${["", ...groupNames()].map((g) => `<option value="${g}" ${(item.group || "") === g ? "selected" : ""}>${g ? `${g} 組` : "全部一起"}</option>`).join("")}
                </select>
            </div>
            <button type="button" data-pin="${id}" aria-label="在上方 Google 地圖顯示" class="p-2 text-orange-500">${PIN}</button>
        </div>`;
    }

    function draw() {
        if (!alive || !loaded || timetable.dragging()) return;
        // 正在打字時先不重畫，離開輸入框後再畫
        if (document.activeElement?.matches("[data-line]") && list.contains(document.activeElement)) return;
        const days = tripDays(group, items);
        const used = [...new Set(items.map((i) => i.date))];
        if (!used.includes(current)) {
            current = used[0] || "";
            used.slice(1).forEach((d) => closed.add(d));
        }
        list.classList.toggle("hidden", view !== "list");
        week.classList.toggle("hidden", view !== "week");
        mapBox.classList.toggle("sticky", view === "list");
        container.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("!bg-orange-500", b.dataset.view === view));
        container.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("!text-white", b.dataset.view === view));
        $("#edit-btn").classList.toggle("text-orange-500", editing);

        const names = group ? memberNames(group) : [];
        const inGroup = (g) => names.filter((n) => (groupNames().includes(group?.team?.[n]) ? group.team[n] : "") === g);
        const row = (g) => `<div class="glass-panel rounded-2xl px-3 py-2 flex flex-wrap items-center gap-2">
            <b class="w-12 text-orange-500">${g ? `${escapeHtml(g)} 組` : "未分組"}</b>
            ${inGroup(g).map((n) => `<button type="button" data-who="${escapeHtml(n)}" class="${chip}">${escapeHtml(n)}</button>`).join("") || `<span class="text-slate-400">還沒有人</span>`}
        </div>`;
        team.innerHTML = `${groupNames().map(row).join("")}${inGroup("").length ? row("") : ""}
            <div class="flex items-center gap-2">
                ${groupNames().length < GROUP_LETTERS.length ? `<button type="button" data-add-group class="${chip}">＋ 新增組別</button>` : ""}
                <span class="text-slate-400">點名字換組</span>
            </div>`;

        if (view === "list") {
            list.innerHTML = used.map((day) => {
                const stops = today(day);
                return `<details data-day="${escapeHtml(day)}" ${closed.has(day) ? "" : "open"}>
                    <summary class="glass-panel cursor-pointer select-none rounded-2xl px-4 py-3 font-bold">${escapeHtml(day)}<span class="ml-2 text-xs font-normal text-slate-400">${stops.length} 個行程</span></summary>
                    <div class="space-y-3 pt-3">${stops.map((item, i) => legHtml(legTo(stops, i), item) + cardHtml(item, i + 1, stops)).join("")}</div>
                </details>`;
            }).join("") || `<p class="text-sm text-slate-400">還沒有行程。</p>`;
        } else {
            const warnings = used.flatMap((day) => today(day).map((item, i, stops) => {
                const leg = legTo(stops, i);
                return leg?.late ? `<p class="text-xs text-rose-500">${escapeHtml(day.slice(5))}　${escapeHtml(leg.prev.title)} → ${escapeHtml(item.title)}（${MODES[leg.mode]}）${leg.late}</p>` : "";
            })).join("");
            timetable.render({ days, items, share, onChange: update, onTap: (item) => openEditor([item]), onDone: draw }, warnings);
        }

        cart.classList.toggle("hidden", !(view === "list" && editing && picked.size));
        cart.innerHTML = `<span class="flex-1 text-sm font-bold">已選 ${picked.size} 個</span>
            <button type="button" data-act="clear" class="${chip}">取消選取</button>
            <button type="button" data-act="delete" class="${chip} !bg-rose-700 !text-white">${sure ? "確定刪除？" : "刪除"}</button>
            <button type="button" data-act="edit" class="${chip} !bg-orange-500 !text-white">修改</button>`;
        map.showDay(current, today(current));
    }

    function stopEditing() {
        editing = false;
        sure = false;
        picked.clear();
        draw();
    }

    /** 新增（selected 為空）或一次修改多個行程 */
    function openEditor(selected) {
        const adding = !selected.length;
        const rows = adding ? [{ title: "", location: "", date: current || group?.startDate || "", startTime: "", endTime: "" }] : selected;
        openModal(`
            <form id="m-form" class="space-y-3 max-h-[75vh] overflow-y-auto">
                <h3 class="text-xl font-bold">${adding ? "新增行程" : `修改行程（${rows.length} 個）`}</h3>
                ${rows.map((r) => `<fieldset class="space-y-2 min-w-0 pt-2 border-t border-slate-200 dark:border-zinc-800">
                    <input name="title" maxlength="60" placeholder="行程名稱" value="${escapeHtml(r.title)}" class="${field}">
                    <input name="location" maxlength="80" placeholder="地點（地圖搜尋用，可不填）" value="${escapeHtml(r.location || "")}" class="${field}">
                    <input name="date" type="date" value="${escapeHtml(r.date)}" class="${field}">
                    <div class="grid grid-cols-2 gap-2">
                        <input name="startTime" type="time" value="${escapeHtml(r.startTime)}" class="${field}">
                        <input name="endTime" type="time" value="${escapeHtml(r.endTime)}" class="${field}">
                    </div></fieldset>`).join("")}
                <div class="flex gap-2">
                    <button type="button" id="m-cancel" class="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-zinc-800">取消</button>
                    <button class="${btn} flex-1">儲存</button>
                </div>
            </form>`);
        const form = document.getElementById("m-form");
        document.getElementById("m-cancel").addEventListener("click", closeModal);
        form.addEventListener("submit", (e) => {
            e.preventDefault();
            const entries = [...form.querySelectorAll("fieldset")].map((set) =>
                Object.fromEntries([...set.querySelectorAll("input")].map((i) => [i.name, i.value.trim()])));
            if (entries.some((v) => !v.title || !v.date || !v.startTime || !v.endTime)) return showToast("請填名稱、日期和時間", "warning");
            if (entries.some((v) => v.endTime <= v.startTime)) return showToast("結束時間要晚於開始時間", "warning");
            closeModal();
            if (adding) {
                current = entries[0].date;
                closed.delete(current);
                save(addEntry(code, "itinerary", entries[0]));
            } else {
                entries.forEach((v, i) => { closed.delete(v.date); current = v.date; update(rows[i], v); });
                stopEditing();
            }
        });
    }

    $("#add-btn").addEventListener("click", () => openEditor([]));
    $("#edit-btn").addEventListener("click", () => {
        if (view === "week") { view = "list"; editing = false; }
        if (editing) return stopEditing();
        editing = true;
        draw();
    });
    container.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => {
        view = b.dataset.view;
        stopEditing();
    }));

    team.addEventListener("click", (e) => {
        const button = e.target.closest("button");
        if (!button || !group) return;
        if ("addGroup" in button.dataset) {
            group.groups = [...groupNames(), GROUP_LETTERS[groupNames().length]];
            save(updateGroup(code, { groups: group.groups }));
        } else {
            const options = groupNames();
            const name = button.dataset.who;
            group.team = { ...group.team, [name]: options[(options.indexOf(group.team?.[name]) + 1) % options.length] };
            save(updateGroup(code, { team: group.team }));
        }
        draw();
    });

    list.addEventListener("click", (e) => {
        const summary = e.target.closest("summary");
        if (summary) {
            const details = summary.parentNode, day = details.dataset.day;
            if (details.open) return closed.add(day); // 這一下是收合
            closed.delete(day);
            current = day;
            return map.showDay(day, today(day));
        }
        const pin = e.target.closest("[data-pin]");
        if (pin) {
            const item = byId(pin.dataset.pin);
            current = item.date;
            map.showDay(current, today(current));
            map.showGoogle(item);
        }
    });

    list.addEventListener("change", (e) => {
        const { pick, group: groupOf, mode, line } = e.target.dataset;
        if (pick) {
            e.target.checked ? picked.add(pick) : picked.delete(pick);
            sure = false;
        } else if (groupOf) {
            update(byId(groupOf), { group: e.target.value });
        } else if (mode) {
            update(byId(mode), { transport: { ...byId(mode).transport, mode: e.target.value } });
        } else if (line) {
            const item = byId(line);
            update(item, { transport: { mode: item.transport?.mode || "train", line: e.target.value.trim() } });
            return;
        }
        draw();
    });
    list.addEventListener("focusout", (e) => { if (e.target.matches("[data-line]")) setTimeout(draw, 100); });

    cart.addEventListener("click", (e) => {
        const act = e.target.dataset.act;
        if (!act) return;
        if (act === "clear") return stopEditing();
        const selected = items.filter((i) => picked.has(i.id));
        if (act === "edit") return openEditor(selected);
        if (!sure) { sure = true; return draw(); } // 刪除要按兩下
        selected.forEach((i) => save(removeEntry(code, "itinerary", i.id)));
        items = items.filter((i) => !picked.has(i.id));
        stopEditing();
    });

    cleanups.push(watchGroup(code, (data) => { group = data; draw(); }, () => showLoadError(container)));
    cleanups.push(watchList(code, "itinerary", (next) => {
        items = next.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
        loaded = true;
        [...picked].forEach((id) => { if (!byId(id)) picked.delete(id); });
        draw();
        locate(items, () => draw());
    }, () => showLoadError(container)));
}
