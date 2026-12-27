/** home.js：建立 / 加入旅團，以及旅團大廳 */
import { createGroup, joinGroup, watchGroup, isOnline } from "./store.js";
import { showToast, escapeHtml, memberNames, field, btn, showLoadError } from "./utils.js";
import { startCountdownTimer } from "./algorithm.js";
import { createDemoGroup } from "./demo.js";

export function renderOnboardingPage(container, { refresh }) {
    const invited = new URLSearchParams(location.search).get("group") || "";
    container.innerHTML = `
        <div class="max-w-md mx-auto space-y-4 py-6 animate-fade-in">
            <button id="demo-btn" class="${btn} w-full">看 demo（大阪六天範例）</button>
            <div class="glass-panel p-6 rounded-2xl space-y-3">
                <h3 class="text-lg font-bold">你的暱稱</h3>
                <input id="name-input" maxlength="20" placeholder="朋友怎麼叫你" class="${field}">
                <p class="text-xs text-slate-400">換裝置時輸入同一個暱稱，帳目才會算在一起。</p>
            </div>
            <div class="glass-panel p-6 rounded-2xl space-y-3">
                <h3 class="text-lg font-bold">加入旅團</h3>
                <input id="code-input" maxlength="8" placeholder="8 碼邀請碼" value="${escapeHtml(invited)}" class="${field} font-mono uppercase tracking-widest">
                <button id="join-btn" class="${btn} w-full">加入</button>
            </div>
            <div class="glass-panel p-6 rounded-2xl space-y-3">
                <h3 class="text-lg font-bold">建立新旅團</h3>
                <input id="title-input" maxlength="40" placeholder="例如：2027 東京之旅" class="${field}">
                <div class="grid grid-cols-2 gap-2">
                    <label class="text-xs">出發<input type="date" id="start-input" class="${field}"></label>
                    <label class="text-xs">回程<input type="date" id="end-input" class="${field}"></label>
                </div>
                <input type="number" min="0" id="budget-input" placeholder="總預算（可不填）" class="${field}">
                <button id="create-btn" class="${btn} w-full">建立</button>
            </div>
        </div>`;

    const $ = (id) => container.querySelector(id);
    const submit = async (button, action) => {
        button.disabled = true;
        try {
            await action();
            history.replaceState(null, "", location.pathname + "#home");
            refresh();
        } catch (err) {
            console.error(err);
            showToast(err.message === "NOT_FOUND" ? "找不到這個邀請碼" : "操作失敗，請稍後再試", "error");
            button.disabled = false;
        }
    };

    $("#join-btn").addEventListener("click", (e) => {
        const name = $("#name-input").value.trim();
        const code = $("#code-input").value.trim().toUpperCase();
        if (!name || !code) return showToast("請填暱稱和邀請碼", "warning");
        submit(e.currentTarget, () => joinGroup(code, name));
    });

    $("#demo-btn").addEventListener("click", (e) => {
        submit(e.currentTarget, () => createDemoGroup($("#name-input").value.trim() || "我"));
    });

    $("#create-btn").addEventListener("click", (e) => {
        const name = $("#name-input").value.trim();
        const title = $("#title-input").value.trim();
        const startDate = $("#start-input").value;
        const endDate = $("#end-input").value;
        if (!name || !title || !startDate || !endDate) return showToast("請填暱稱、名稱和日期", "warning");
        if (endDate < startDate) return showToast("回程不能早於出發", "warning");
        submit(e.currentTarget, () => createGroup({ name, title, startDate, endDate, budget: Number($("#budget-input").value) || 0 }));
    });
}

export function renderHomePage(container, { session, cleanups }) {
    let timer;
    cleanups.push(() => clearInterval(timer));
    cleanups.push(watchGroup(session.code, (group) => {
        clearInterval(timer);
        if (!group) return showLoadError(container);
        container.innerHTML = `
            <div class="space-y-4 animate-fade-in">
                <div class="rounded-3xl bg-gradient-to-br from-slate-900 to-indigo-950 p-8 text-white shadow-xl space-y-2">
                    <h2 class="text-3xl font-extrabold">${escapeHtml(group.title)}</h2>
                    <p class="text-indigo-200 text-sm">${escapeHtml(group.startDate)} ~ ${escapeHtml(group.endDate)}</p>
                    <div id="countdown" class="grid grid-cols-4 gap-2 max-w-sm pt-3"></div>
                </div>
                <div class="glass-panel rounded-2xl p-6 space-y-3">
                    <h4 class="text-sm text-slate-400">邀請碼</h4>
                    <p class="text-2xl font-mono font-bold tracking-widest">${escapeHtml(session.code)}</p>
                    ${isOnline
                        ? `<button id="share-btn" class="${btn}">複製邀請連結</button>`
                        : `<p class="text-xs text-slate-400">單機模式下，朋友無法用邀請碼加入。</p>`}
                </div>
                <div class="glass-panel rounded-2xl p-6">
                    <h4 class="text-sm text-slate-400 mb-2">團員</h4>
                    <p>${memberNames(group).map(escapeHtml).join("、")}</p>
                </div>
            </div>`;
        container.querySelector("#share-btn")?.addEventListener("click", async () => {
            const url = `${location.origin}${location.pathname}?group=${session.code}`;
            try {
                await navigator.clipboard.writeText(url);
                showToast("已複製邀請連結", "success");
            } catch {
                showToast("無法複製，請手動分享邀請碼", "warning");
            }
        });
        timer = startCountdownTimer(group.startDate, container.querySelector("#countdown"));
    }, () => showLoadError(container)));
}
