/** timetable.js：直式課表。上下拖改時間、左右拖換日期、拖底部改長短 */
import { escapeHtml } from "./utils.js";

const PX = 2 / 3; // 每分鐘幾像素
const SNAP = 15;
export const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
export const clock = (n) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
const shortDay = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;

/**
 * @param {HTMLElement} el 容器
 * @param {object} view { days, items, share, onChange(item, patch), onTap(item), onDone() }
 * @returns {() => boolean} 目前是否正在拖曳
 */
export function createTimetable(el) {
    let view, drag = null, from = 8 * 60, to = 22 * 60;

    el.addEventListener("pointerdown", (e) => {
        const bar = e.target.closest(".tt-bar");
        if (!bar || drag) return;
        const item = view.items.find((i) => i.id === bar.dataset.id);
        const s = toMin(item.startTime), end = toMin(item.endTime);
        drag = { bar, item, x: e.clientX, y: e.clientY, s, end, ns: s, ne: end,
            col: view.days.indexOf(item.date), nc: view.days.indexOf(item.date),
            width: (bar.parentNode.clientWidth - 30) / view.days.length, size: e.target.classList.contains("tt-grip") };
        bar.setPointerCapture(e.pointerId);
        bar.classList.add("drag");
    });

    el.addEventListener("pointermove", (e) => {
        if (!drag) return;
        const q = drag;
        const step = Math.round((e.clientY - q.y) / PX / SNAP) * SNAP;
        if (q.size) {
            q.ne = Math.min(Math.max(q.end + step, q.s + SNAP), Math.max(to, q.end));
        } else {
            q.ns = Math.min(Math.max(q.s + step, 0), 24 * 60 - 1 - (q.end - q.s));
            q.ne = q.ns + q.end - q.s;
            q.nc = Math.min(Math.max(q.col + Math.round((e.clientX - q.x) / q.width), 0), view.days.length - 1);
        }
        q.bar.style.top = `${(q.ns - from) * PX}px`;
        q.bar.style.height = `${(q.ne - q.ns) * PX}px`;
        q.bar.style.transform = `translateX(${(q.nc - q.col) * q.width}px)`;
        q.bar.querySelector("small").innerHTML = `${clock(q.ns)}<br>${clock(q.ne)}`;
    });

    const drop = (cancelled) => {
        if (!drag) return;
        const q = drag;
        drag = null;
        q.bar.classList.remove("drag");
        const moved = q.ns !== q.s || q.ne !== q.end || q.nc !== q.col;
        if (!cancelled && moved) view.onChange(q.item, { startTime: clock(q.ns), endTime: clock(q.ne), date: view.days[q.nc] });
        view.onDone();
        if (!cancelled && !moved && !q.size) view.onTap(q.item);
    };
    el.addEventListener("pointerup", () => drop(false));
    el.addEventListener("pointercancel", () => drop(true));

    return {
        dragging: () => Boolean(drag),
        render(next, warnings) {
            view = next;
            const { days, items, share } = view;
            from = Math.min(8 * 60, ...items.map((i) => Math.floor(toMin(i.startTime) / 60) * 60));
            to = Math.max(22 * 60, ...items.map((i) => Math.ceil(toMin(i.endTime) / 60) * 60));
            let grid = "";
            for (let t = from; t <= to; t += 60) grid += `<div class="tt-hour" style="top:${(t - from) * PX}px"><span>${t / 60}:00</span></div>`;
            days.forEach((day, c) => {
                const today = items.filter((i) => i.date === day);
                today.forEach((item, n) => {
                    const s = toMin(item.startTime), end = toMin(item.endTime);
                    const over = today.filter((o) => o !== item && toMin(o.startTime) < end && toMin(o.endTime) > s);
                    const clash = over.some((o) => share(o, item));
                    // 不同組同時段的行程左右並排
                    const lanes = [...new Set([item, ...over].map((i) => i.group || ""))].sort();
                    const split = !clash && over.length ? lanes.length : 1;
                    const lane = split > 1 ? lanes.indexOf(item.group || "") : 0;
                    const col = `(100% - 30px) / ${days.length}`;
                    grid += `<div class="tt-bar${clash ? " clash" : ""}" data-id="${escapeHtml(item.id)}" style="top:${(s - from) * PX}px;height:${(end - s) * PX}px;left:calc(30px + (${col}) * ${c} + (${col}) / ${split} * ${lane} + 1px);width:calc((${col}) / ${split} - 2px)">
                        <b>${n + 1} ${item.group ? `[${escapeHtml(item.group)}] ` : ""}${escapeHtml(item.title)}</b>
                        <small class="block text-slate-400">${escapeHtml(item.startTime)}<br>${escapeHtml(item.endTime)}</small><i class="tt-grip"></i></div>`;
                });
            });
            el.innerHTML = `
                <p class="text-xs text-slate-400 mb-2">上下拖改時間，左右拖換日期；拖卡片底部的橫線改長短。</p>
                <div class="overflow-x-auto"><div style="min-width:${30 + days.length * 52}px">
                    <div class="flex text-xs font-bold text-center mb-3" style="padding-left:30px">${days.map((d) => `<span class="flex-1">${escapeHtml(shortDay(d))}</span>`).join("")}</div>
                    <div class="tt-grid" style="height:${(to - from) * PX}px">${grid}</div>
                </div></div>
                <div class="mt-3 space-y-1">${warnings}</div>`;
        }
    };
}
