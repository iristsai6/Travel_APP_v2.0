/** about.js：暱稱與離開旅團 */
import { getSession, leaveGroup, joinGroup } from "./store.js";
import { showToast, escapeHtml, field, btn } from "./utils.js";

export function renderAboutPage(container, { session, refresh }) {
    container.innerHTML = `
        <div class="max-w-md mx-auto glass-panel rounded-3xl p-6 space-y-4">
            <label class="block text-sm">暱稱<input id="name-input" maxlength="20" value="${escapeHtml(session.name)}" class="${field}"></label>
            <button id="save-btn" class="${btn} w-full">儲存</button>
            <p class="text-xs text-slate-400">已記的帳會保留原本的暱稱。</p>
            <button id="leave-btn" class="w-full py-3 rounded-xl text-rose-500 bg-rose-500/10">離開這個旅團</button>
        </div>`;
    container.querySelector("#save-btn").addEventListener("click", async () => {
        const name = container.querySelector("#name-input").value.trim();
        if (!name) return showToast("暱稱不可空白", "warning");
        try {
            await joinGroup(getSession().code, name);
            showToast("已更新", "success");
            refresh();
        } catch {
            showToast("更新失敗", "error");
        }
    });
    container.querySelector("#leave-btn").addEventListener("click", () => {
        if (!confirm(`離開前請記下邀請碼 ${session.code}，之後才能再加入。確定離開？`)) return;
        leaveGroup();
        location.hash = "#home";
        refresh();
    });
}
