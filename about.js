/** about.js：暱稱、我的組別與離開旅團 */
import { getSession, leaveGroup, joinGroup, watchGroup, updateGroup } from "./store.js";
import { showToast, escapeHtml, field, btn, save } from "./utils.js";

const GROUP_LETTERS = ["A", "B", "C", "D", "E", "F"];

export function renderAboutPage(container, { session, cleanups, refresh }) {
    let group = null;
    container.innerHTML = `
        <div class="max-w-md mx-auto glass-panel rounded-3xl p-6 space-y-4">
            <label class="block text-sm">暱稱<input id="name-input" maxlength="20" value="${escapeHtml(session.name)}" class="${field}"></label>
            <button id="save-btn" class="${btn} w-full">儲存</button>
            <p class="text-xs text-slate-400">已記的帳會保留原本的暱稱。</p>
            <div id="my-group" class="space-y-2"></div>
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
    const chip = "px-4 py-2 rounded-full bg-slate-200 dark:bg-zinc-800 text-sm font-bold";
    function drawGroups() {
        if (!group) return;
        const mine = group.team?.[session.name] || "";
        box.innerHTML = `<p class="text-sm">我的組別</p><div class="flex flex-wrap gap-2">
            ${[...groupNames(), ""].map((g) => `<button type="button" data-my="${escapeHtml(g)}" aria-pressed="${g === mine}" class="${chip} ${g === mine ? "!bg-orange-500 !text-white" : ""}">${g ? `${escapeHtml(g)} 組` : "未分組"}</button>`).join("")}
            ${groupNames().length < GROUP_LETTERS.length ? `<button type="button" data-add-group class="${chip}">＋ 新增組別</button>` : ""}
        </div>`;
    }
    box.addEventListener("click", (e) => {
        const button = e.target.closest("button");
        if (!button || !group) return;
        if ("addGroup" in button.dataset) {
            group.groups = [...groupNames(), GROUP_LETTERS[groupNames().length]];
            save(updateGroup(session.code, { groups: group.groups }));
        } else {
            group.team = { ...group.team, [session.name]: button.dataset.my };
            save(updateGroup(session.code, { team: group.team }));
        }
        drawGroups();
    });
    cleanups.push(watchGroup(session.code, (data) => { group = data; drawGroups(); }, () => showToast("組別載入失敗", "error")));
    container.querySelector("#leave-btn").addEventListener("click", () => {
        if (!confirm(`離開前請記下邀請碼 ${session.code}，之後才能再加入。確定離開？`)) return;
        leaveGroup();
        location.hash = "#home";
        refresh();
    });
}
