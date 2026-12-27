/**
 * app.js
 * 總入口：啟動資料層、Hash 路由、深淺模式。
 */
import { initStore, getSession, isOnline } from "./store.js";
import { renderHomePage, renderOnboardingPage } from "./home.js";
import { renderItineraryPage } from "./itinerary.js";
import { renderFinancePage } from "./finance.js";
import { renderMapPage } from "./map.js";
import { renderAboutPage } from "./about.js";
import { showToast, closeModal } from "./utils.js";

const routes = {
    "#home": ["旅團大廳", renderHomePage],
    "#itinerary": ["行程規劃", renderItineraryPage],
    "#finance": ["財務分帳", renderFinancePage],
    "#map": ["地圖導航", renderMapPage],
    "#about": ["我的", renderAboutPage]
};

let cleanups = []; // 離開頁面時要取消的監聽與計時器

function route() {
    cleanups.forEach((fn) => fn());
    cleanups = [];
    closeModal();

    const container = document.getElementById("app-route-view");
    const session = getSession();
    const hash = routes[location.hash] ? location.hash : "#home";
    // 點了別團的邀請連結時，先顯示加入畫面
    const invited = new URLSearchParams(location.search).get("group");
    const needJoin = !session || (invited && invited.toUpperCase() !== session.code);
    const [title, render] = needJoin ? ["開始旅程", renderOnboardingPage] : routes[hash];

    document.getElementById("header-breadcrumb").innerText = title;
    document.getElementById("sidebar-username").innerText = session?.name || "尚未加入";
    document.getElementById("sidebar-group-name").innerText = session ? `邀請碼 ${session.code}` : "未選擇旅團";
    document.getElementById("sidebar-avatar-container").classList.remove("animate-pulse");
    document.querySelectorAll("#app-sidebar nav a, #app-mobile-nav a").forEach((a) =>
        a.classList.toggle("nav-active", a.getAttribute("href") === hash));

    render(container, { session, cleanups, refresh: route });
}

function setupTheme() {
    const root = document.documentElement;
    if (localStorage.getItem("TRAVEL_APP_THEME") === "light") root.classList.remove("dark");
    document.getElementById("theme-toggle-btn").addEventListener("click", () => {
        const isDark = root.classList.toggle("dark");
        localStorage.setItem("TRAVEL_APP_THEME", isDark ? "dark" : "light");
    });
}

async function start() {
    setupTheme();
    try {
        await initStore();
    } catch (err) {
        console.error("Firebase 初始化失敗:", err);
        document.getElementById("app-route-view").innerHTML =
            `<p class="text-center text-sm py-12">無法連線到 Firebase，請檢查網路與 config.js 設定後重新整理。</p>`;
        return;
    }
    if (!isOnline) showToast("單機模式：資料只存在這台裝置", "info");
    window.addEventListener("hashchange", route);
    route();
}

start(); // type="module" 執行時 DOM 已解析完成
