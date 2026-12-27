/** demo.js：一鍵建立示範旅團（假團員、大阪行程、幾筆帳） */
import { createGroup, addEntry } from "./store.js";

const friends = ["小美", "阿哲", "Jason"];

const itinerary = [
    ["2027-03-16", "14:00", "17:00", "抵達大阪、飯店入住", "難波"],
    ["2027-03-16", "18:00", "21:00", "心齋橋逛街、道頓堀晚餐", "道頓堀"],
    ["2027-03-17", "10:00", "13:00", "大阪城", "大阪城天守閣"],
    ["2027-03-17", "17:00", "19:30", "梅田藍天大廈看夜景", "梅田藍天大廈"],
    ["2027-03-18", "09:00", "20:00", "環球影城", "日本環球影城"],
    ["2027-03-19", "09:30", "17:00", "奈良一日遊：東大寺、看鹿", "奈良公園"],
    ["2027-03-20", "10:00", "12:00", "黑門市場", "黑門市場"],
    ["2027-03-20", "13:00", "17:00", "海遊館", "大阪海遊館"],
    ["2027-03-20", "18:30", "21:00", "新世界吃串炸", "新世界 通天閣"],
    ["2027-03-21", "10:00", "13:00", "買伴手禮、前往機場", "關西國際機場"]
];

export async function createDemoGroup(name) {
    const everyone = [...new Set([name, ...friends])];
    const code = await createGroup({
        name, friends, title: "大阪六天 demo", startDate: "2027-03-16", endDate: "2027-03-21", budget: 120000
    });
    const expenses = [
        ["飯店訂金（範例）", 24000, name],
        ["環球影城門票（範例）", 14000, "小美"],
        ["道頓堀晚餐（範例）", 4800, "阿哲"],
        ["交通票券（範例）", 3200, "Jason"]
    ];
    await Promise.all([
        ...itinerary.map(([date, startTime, endTime, title, location]) =>
            addEntry(code, "itinerary", { date, startTime, endTime, title, location })),
        ...expenses.map(([title, amount, paidBy], i) =>
            addEntry(code, "expenses", { title, amount, paidBy, splitWith: everyone, createdAt: Date.now() + i }))
    ]);
}
