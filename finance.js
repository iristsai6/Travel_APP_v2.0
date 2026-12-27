/** finance.js：記帳與分帳結算 */
import { watchGroup, watchList, addEntry, removeEntry } from "./store.js";
import { openModal, closeModal, showToast, escapeHtml, memberNames, field, btn, save, showLoadError } from "./utils.js";
import { calculateSplitwiseDebts } from "./algorithm.js";

const money = (n) => "$" + Math.round(n).toLocaleString();

export function renderFinancePage(container, { session, cleanups }) {
    let group = null;
    let expenses = [];
    container.innerHTML = `
        <div class="space-y-4">
            <div id="summary" class="glass-panel p-5 rounded-2xl"></div>
            <div class="glass-panel p-5 rounded-2xl"><h3 class="font-bold mb-2">誰該付誰</h3><div id="debts" class="flex flex-wrap gap-2 text-sm"></div></div>
            <button id="add-btn" class="${btn}">記一筆帳</button>
            <div id="list" class="space-y-3"></div>
        </div>`;
    const $ = (id) => container.querySelector(id);

    function draw() {
        const total = expenses.reduce((sum, e) => sum + e.amount, 0);
        $("#summary").innerHTML = `<p class="text-sm text-slate-400">總支出</p><p class="text-2xl font-black">${money(total)}</p>` +
            (group?.budget ? `<p class="text-xs ${total > group.budget ? "text-rose-500" : "text-slate-400"}">預算 ${money(group.budget)}，剩 ${money(group.budget - total)}</p>` : "");
        // 一個付款人一張卡片，下面灰色小字列出收款人和金額
        const debts = calculateSplitwiseDebts(expenses);
        $("#debts").innerHTML = [...new Set(debts.map((t) => t.from))].map((from) => `
            <div class="w-44 rounded-2xl p-3 bg-slate-100 dark:bg-zinc-800">
                <p class="font-bold">${escapeHtml(from)}</p>
                ${debts.filter((t) => t.from === from).map((t) => `
                    <div class="flex justify-between items-baseline gap-3 mt-1">
                        <span class="text-xs text-slate-400">付給 ${escapeHtml(t.to)}</span>
                        <span class="text-orange-500 font-bold">${money(t.amount)}</span>
                    </div>`).join("")}
            </div>`).join("") || `<p class="text-slate-400">目前不用轉帳。</p>`;
        $("#list").innerHTML = expenses.map((e) => `
            <div class="glass-panel p-4 rounded-xl flex justify-between gap-3">
                <div class="min-w-0">
                    <h4 class="font-bold text-sm">${escapeHtml(e.title)}</h4>
                    <p class="text-xs text-slate-400">${escapeHtml(e.paidBy)} 付款 ‧ 分給 ${e.splitWith.map(escapeHtml).join("、")}</p>
                </div>
                <div class="text-right shrink-0"><p class="font-bold">${money(e.amount)}</p><button data-id="${escapeHtml(e.id)}" class="text-xs text-rose-500">刪除</button></div>
            </div>`).join("");
    }

    const fail = () => showLoadError(container);
    cleanups.push(watchGroup(session.code, (g) => { group = g; draw(); }, fail));
    cleanups.push(watchList(session.code, "expenses", (list) => {
        expenses = list.sort((a, b) => b.createdAt - a.createdAt);
        draw();
    }, fail));

    $("#add-btn").addEventListener("click", () => group && openAddModal(session, memberNames(group)));
    $("#list").addEventListener("click", (e) => {
        const id = e.target.dataset.id;
        if (id && confirm("刪除這筆帳？")) save(removeEntry(session.code, "expenses", id));
    });
}

function openAddModal(session, names) {
    openModal(`
        <h3 class="text-xl font-bold mb-4">記一筆帳</h3>
        <div class="space-y-3">
            <input id="m-title" maxlength="60" placeholder="品項" class="${field}">
            <input id="m-amount" type="number" min="1" placeholder="金額" class="${field}">
            <label class="block text-sm">誰付的
                <select id="m-payer" class="${field}">${names.map((n) =>
                    `<option ${n === session.name ? "selected" : ""}>${escapeHtml(n)}</option>`).join("")}</select>
            </label>
            <div class="text-sm space-y-1"><p>分給誰</p>${names.map((n, i) =>
                `<label class="inline-flex items-center gap-1 mr-3"><input type="checkbox" class="m-split" value="${i}" checked>${escapeHtml(n)}</label>`).join("")}</div>
            <div class="flex gap-2">
                <button id="m-cancel" class="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-zinc-800">取消</button>
                <button id="m-submit" class="${btn} flex-1">儲存</button>
            </div>
        </div>`);
    document.getElementById("m-cancel").addEventListener("click", closeModal);
    document.getElementById("m-submit").addEventListener("click", () => {
        const title = document.getElementById("m-title").value.trim();
        const amount = Number(document.getElementById("m-amount").value);
        const splitWith = [...document.querySelectorAll(".m-split:checked")].map((c) => names[c.value]);
        if (!title || !(amount > 0) || !splitWith.length) return showToast("請填品項、金額和分攤的人", "warning");
        save(addEntry(session.code, "expenses", { title, amount, paidBy: document.getElementById("m-payer").value, splitWith, createdAt: Date.now() }));
        closeModal();
    });
}
