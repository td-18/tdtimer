// 页面导航与魔方类型下拉
import { pList } from "./state.js";

export function showPage(id, clearTabs = false) {
    document.querySelectorAll(".page").forEach((p) => (p.style.display = "none"));
    const page = document.getElementById(id);
    if (page) page.style.display = "block";
    if (clearTabs) {
        document.querySelectorAll(".tab button").forEach((b) => b.classList.remove("active"));
    }
}

export function showTab(id) {
    document.querySelectorAll(".tab button").forEach((b) => {
        b.classList.toggle("active", b.dataset.tab === id);
    });
    showPage(id);
}

export function initNav() {
    document.querySelectorAll(".tab button").forEach((btn) => {
        btn.onclick = () => showTab(btn.dataset.tab);
    });
    document.getElementById("navBluetooth").onclick = () => showPage("bluetooth", true);
}

export function initPuzzleDropdown(onChange) {
    const btn = document.getElementById("puzzleMainBtn");
    const list = document.getElementById("puzzleDropdownList");
    const options = document.querySelectorAll(".puzzleOption");
    let open = false;

    const close = () => {
        open = false;
        list.classList.remove("show");
        btn.setAttribute("aria-expanded", "false");
    };

    options.forEach((opt, i) => {
        opt.onclick = async () => {
            close();
            btn.textContent = pList[i].name;
            options.forEach((o, j) => o.classList.toggle("active", i === j));
            await onChange(pList[i]);
        };
    });

    btn.onclick = (e) => {
        e.stopPropagation();
        open = !open;
        list.classList.toggle("show", open);
        btn.setAttribute("aria-expanded", String(open));
    };

    document.addEventListener("click", () => {
        if (open) close();
    });
}
