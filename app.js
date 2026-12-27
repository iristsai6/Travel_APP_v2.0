import { initializeFirebase } from "./firebase.js";
import { observeAuthState } from "./auth.js";
import { renderHomePage, renderOnboardingPage } from "./home.js";
import { renderItineraryPage } from "./itinerary.js";
import { renderFinancePage } from "./finance.js";
import { renderMapPage } from "./map.js";
import { renderAboutPage } from "./about.js";
import { showToast } from "./utils.js";

// 全域狀態配置中心
const APP_CONFIG = {
    container: document.getElementById("app-route-view"),
    breadcrumb: document.getElementById("header-breadcrumb"),
    isAuthReady: false // 鎖定狀態，防止未授權時渲染
};

const APP_STATE = {
    currentUser: null
};

/**
 * 系統初始化：優先級控制
 */
async function initializeApplication() {
    setupGlobalThemeController();

    try {
        await initializeFirebase();
        // 監聽器初始化
        observeAuthState((user) => {
            APP_STATE.currentUser = user;
            APP_CONFIG.isAuthReady = true; // 解鎖渲染
            updateGlobalSidebarUI(user);
            handleSpaRouterSwitch(); // 身分異動後觸發路由重新派發
        });
    } catch (err) {
        console.error("Firebase 初始化失敗:", err);
        APP_CONFIG.isAuthReady = true; 
        showToast("系統以離線模式啟動", "warning");
        handleSpaRouterSwitch();
    }

    window.addEventListener("hashchange", handleSpaRouterSwitch);
}

/**
 * 路由守衛與分流引擎
 */
function handleSpaRouterSwitch() {
    if (!APP_CONFIG.isAuthReady) return; // 鎖定期間拒絕渲染

    const hash = window.location.hash || "#home";
    
    // 路由守衛邏輯
    if (!APP_STATE.currentUser && hash !== "#login") {
        window.location.hash = "#login";
        return;
    }

    // 路由分流映射表
    const routes = {
        "#home": { title: "旅團大廳", render: renderHomePage },
        "#onboarding": { title: "旅團註冊", render: renderOnboardingPage },
        "#itinerary": { title: "行程規劃", render: renderItineraryPage },
        "#finance": { title: "財務分帳", render: renderFinancePage },
        "#map": { title: "地圖導航", render: renderMapPage },
        "#about": { title: "個人中心", render: renderAboutPage },
        "#login": { title: "身分認證", render: renderLoginPageView }
    };

    const route = routes[hash] || routes["#home"];
    APP_CONFIG.breadcrumb.innerText = route.title;
    route.render(APP_CONFIG.container, APP_STATE.currentUser);
    
    updateActiveNavigationStyles(hash);
}

/**
 * 渲染登入認證視圖
 */
function renderLoginPageView(container) {
    container.innerHTML = `
        <div class="max-w-md mx-auto glass-panel p-8 rounded-3xl space-y-6 shadow-2xl mt-12 animate-fade-in">
            <h3 class="text-2xl font-black text-center tracking-tight">歡迎使用 TravelApp</h3>
            <div class="space-y-3">
                <input type="email" id="login-email-field" placeholder="電子信箱" class="w-full px-4 py-3 bg-slate-100 dark:bg-zinc-800 border-0 rounded-xl text-sm">
                <input type="password" id="login-pass-field" placeholder="密碼" class="w-full px-4 py-3 bg-slate-100 dark:bg-zinc-800 border-0 rounded-xl text-sm">
                <button id="execute-login-btn" class="w-full py-3 bg-orange-500 text-white rounded-xl font-bold text-sm transition-all hover:opacity-90">進入旅程</button>
            </div>
            <p class="text-center text-xs text-slate-400">目前為沙盒展示模式，點擊按鈕即可一鍵免密碼進入系統體驗。</p>
        </div>
    `;

    document.getElementById("execute-login-btn").addEventListener("click", () => {
        // 沙盒一鍵授權模擬登入
        APP_STATE.currentUser = {
            uid: "mock_user_123",
            email: "demo@travelapp.io",
            displayName: "沙盒體驗官",
            photoURL: "",
            currentGroupId: "MOCK_GROUP_999"
        };
        updateGlobalSidebarUI(APP_STATE.currentUser);
        window.location.hash = "#home";
        showToast("歡迎回來！已切換至展示沙盒模組。", "success");
    });
}

/**
 * 同步更新側邊欄與行動裝置 UI 選單狀態
 */
function updateGlobalSidebarUI(user) {
    const nameNode = document.getElementById("sidebar-username");
    const groupNode = document.getElementById("sidebar-group-name");
    const avatarNode = document.getElementById("sidebar-avatar-container");

    if (user) {
        if (nameNode) nameNode.innerText = user.displayName || "新成員";
        if (groupNode) groupNode.innerText = user.currentGroupId ? "📍 東京酷夏創客隊" : "未加入旅團";
        if (avatarNode) {
            avatarNode.classList.remove("animate-pulse", "bg-slate-300");
            avatarNode.innerHTML = `<img src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80" class="w-full h-full object-cover rounded-full">`;
        }
    } else {
        if (nameNode) nameNode.innerText = "未登入";
        if (groupNode) groupNode.innerText = "請先登入帳號";
    }
}

/**
 * 調整目前作用中導航項目的 Apple / Airbnb 精緻高亮樣式
 */
function updateActiveNavigationStyles(activeHash) {
    const navLinks = document.querySelectorAll('#app-sidebar nav a, #app-mobile-nav a');
    navLinks.forEach(link => {
        const isMatched = link.getAttribute('href') === activeHash;
        if (isMatched) {
            link.className = "flex items-center space-x-3 px-4 py-3 rounded-xl bg-orange-500 text-white shadow-md shadow-orange-500/20 font-bold transition-all text-sm";
        } else {
            link.className = "flex items-center space-x-3 px-4 py-3 rounded-xl hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-400 font-medium transition-all text-sm";
        }
    });
}

/**
 * 初始化全域 Dark Mode 深淺色切換控制器
 */
function setupGlobalThemeController() {
    const toggleBtn = document.getElementById("theme-toggle-btn");
    if (!toggleBtn) return;

    toggleBtn.addEventListener("click", () => {
        const isDark = document.documentElement.classList.contains("dark");
        if (isDark) {
            document.documentElement.classList.remove("dark");
            localStorage.setItem("TRAVEL_APP_THEME", "light");
        } else {
            document.documentElement.classList.add("dark");
            localStorage.setItem("TRAVEL_APP_THEME", "dark");
        }
    });

    // 讀取快取設定
    const savedTheme = localStorage.getItem("TRAVEL_APP_THEME");
    if (savedTheme === "light") {
        document.documentElement.classList.remove("dark");
    }
}

document.addEventListener("DOMContentLoaded", initializeApplication);
