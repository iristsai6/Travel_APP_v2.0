/** about.js：暱稱、我的組別與離開旅團 */
import { getSession, leaveGroup, joinGroup, watchGroup, watchList, updateGroup, updateEntry } from "./store.js";
import { showToast, escapeHtml, field, btn, save } from "./utils.js";

const GROUP_LETTERS = ["A", "B", "C", "D", "E", "F"];

export function renderAboutPage(container, { session, cleanups, refresh }) {
    let group = null, items = [], managing = false;
    container.innerHTML = `
        <div class="max-w-md mx-auto glass-panel rounded-3xl p-6 space-y-4">
            <label class="block text-sm">暱稱<input id="name-input" maxlength="20" value="${escapeHtml(session.name)}" class="${field}"></label>
            <button id="save-btn" class="${btn} w-full">儲存</button>
            <p class="text-xs text-slate-400">已記的帳會保留原本的暱稱。</p>
            <div id="my-group" class="space-y-2"></div>
            <div id="manage" class="space-y-2"></div>
            <button id="leave-btn" class="w-full py-3 rounded-xl text-rose-500 bg-rose-500/10">離開這個旅團</button>
        </div>`;
    container.querySelector("#save-btn").addEventListener("click", async () => {
        const name = container.querySelector("#name-input").value.trim();
        if (!name) return showToast("暱稱不可空白", "warning");
        try {
            await joinGroup(getSession().code, name);
            // 組別是用暱稱記的，改名時一起搬過去
            const mine = group?.team?.[session.name];
            if (mine && name !== session.name) {
                const team = { ...group.team, [name]: mine };
                delete team[session.name];
                await updateGroup(session.code, { team });
            }
            showToast("已更新", "success");
            refresh();
        } catch {
            showToast("更新失敗", "error");
        }
    });
    const box = container.querySelector("#my-group");
    const groupNames = () => group?.groups || ["A", "B", "C"];
    const manage = container.querySelector("#manage");
    const labelOf = (g) => group?.groupNames?.[g] || `${g} 組`;
    const chip = "px-4 py-2 rounded-full bg-slate-200 dark:bg-zinc-800 text-sm font-bold";
    function drawGroups() {
        if (!group) return;
        const mine = group.team?.[session.name] || "";
        box.innerHTML = `<p class="text-sm">我的組別</p><div class="flex flex-wrap gap-2">
            ${[...groupNames(), ""].map((g) => `<button type="button" data-my="${escapeHtml(g)}" aria-pressed="${g === mine}" class="${chip} ${g === mine ? "!bg-orange-500 !text-white" : ""}">${g ? escapeHtml(labelOf(g)) : "未分組"}</button>`).join("")}
        </div>`;
        // 正在改名時不重畫，免得打到一半的字不見
        if (manage.contains(document.activeElement) && document.activeElement.matches("input")) return;
        manage.innerHTML = `<button type="button" data-manage aria-expanded="${managing}" class="${chip}">修改組別</button>`
            + (managing ? groupNames().map((g) => `<div class="flex items-center gap-2">
                <b class="w-5 text-orange-500">${g}</b>
                <input data-rename="${g}" maxlength="12" aria-label="${g} 組名稱" placeholder="${g} 組" value="${escapeHtml(group.groupNames?.[g] || "")}" class="flex-1 min-w-0 px-3 py-2 rounded-lg bg-slate-100 dark:bg-zinc-800 text-base">
                ${groupNames().length > 1 ? `<button type="button" data-remove="${g}" class="px-3 py-2 rounded-lg text-sm text-rose-500 bg-rose-500/10">刪除</button>` : ""}
            </div>`).join("")
            + (groupNames().length < GROUP_LETTERS.length ? `<button type="button" data-add-group class="${chip}">＋ 新增組別</button>` : "") : "");
    }
    manage.addEventListener("click", (e) => {
        const button = e.target.closest("button");
        if (!button || !group) return;
        const id = button.dataset.remove;
        if ("manage" in button.dataset) managing = !managing;
        else if ("addGroup" in button.dataset) {
            group.groups = [...groupNames(), GROUP_LETTERS.find((g) => !groupNames().includes(g))].sort();
            save(updateGroup(session.code, { groups: group.groups }));
        } else if (id) {
            if (!confirm(`刪除「${labelOf(id)}」？這組的行程會改成「全部一起」，組員變成未分組。`)) return;
            group.groups = groupNames().filter((g) => g !== id);
            group.team = Object.fromEntries(Object.entries(group.team || {}).map(([name, g]) => [name, g === id ? "" : g]));
            group.groupNames = { ...group.groupNames };
            delete group.groupNames[id];
            save(updateGroup(session.code, { groups: group.groups, team: group.team, groupNames: group.groupNames }));
            items.filter((i) => i.group === id).forEach((i) => save(updateEntry(session.code, "itinerary", i.id, { group: "" })));
        }
        drawGroups();
    });
    manage.addEventListener("change", (e) => {
        const id = e.target.dataset.rename;
        if (!id || !group) return;
        group.groupNames = { ...group.groupNames, [id]: e.target.value.trim() };
        save(updateGroup(session.code, { groupNames: group.groupNames }));
        e.target.blur();
        drawGroups();
    });
    box.addEventListener("click", (e) => {
        const button = e.target.closest("button");
        if (!button || !group) return;
        group.team = { ...group.team, [session.name]: button.dataset.my };
        save(updateGroup(session.code, { team: group.team }));
        drawGroups();
    });
    cleanups.push(watchList(session.code, "itinerary", (next) => { items = next; }, () => showToast("行程載入失敗", "error")));
    cleanups.push(watchGroup(session.code, (data) => { group = data; drawGroups(); }, () => showToast("組別載入失敗", "error")));
    container.querySelector("#leave-btn").addEventListener("click", () => {
        if (!confirm(`離開前請記下邀請碼 ${session.code}，之後才能再加入。確定離開？`)) return;
        leaveGroup();
        location.hash = "#home";
        refresh();
    });
}
