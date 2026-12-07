// 页面导航与魔方项目下拉（WCA 全部 17 个项目）
import { pList, state } from "./state.js";

export function getPuzzleNotice(puzzle) {
    if (puzzle && (puzzle.local === "444" || puzzle.eventId === "444")) {
        return "四阶打乱仅供个人计时训练，不适合正式 WCA 比赛。";
    }
    return "";
}

export function initNav() {
    // 蓝牙、设置均以卡片弹窗展示
    const bindCardModal = (modalId, buttonId, closeBtnId) => {
        const modal = document.getElementById(modalId);
        const btn = document.getElementById(buttonId);
        const close = () => {
            modal.classList.remove("show");
            btn.setAttribute("aria-expanded", "false");
        };
        btn.onclick = () => {
            modal.classList.add("show");
            btn.setAttribute("aria-expanded", "true");
        };
        document.getElementById(closeBtnId).onclick = close;
        modal.addEventListener("click", (e) => {
            if (e.target === modal) close();
        });
        return { modal, close };
    };

    const cardModals = [
        bindCardModal("bluetoothModal", "navBluetooth", "closeBluetoothBtn"),
        bindCardModal("settingsModal", "navSettings", "closeSettingsBtn"),
    ];

    document.addEventListener("keydown", (e) => {
        if (e.key !== "Escape") return;
        cardModals.forEach(({ modal, close }) => {
            if (modal.classList.contains("show")) close();
        });
    });
}

// 下拉面板越界时返回需要施加的水平偏移（px）；margin 是至少保留的视口边距。
// 先保证右缘，再保证左缘；面板宽度由 CSS 限制在视口内，正常不会两边同时越界。
export function calcPanelShift(rect, viewportWidth, margin = 8) {
    let shift = 0;
    if (rect.right > viewportWidth - margin) shift = viewportWidth - margin - rect.right;
    if (rect.left + shift < margin) shift = margin - rect.left;
    return Math.round(shift);
}

export function initPuzzleDropdown(onChange) {
    const btn = document.getElementById("puzzleMainBtn");
    const list = document.getElementById("puzzleDropdownList");
    const notice = document.getElementById("puzzleNotice");
    let open = false;

    const updateNotice = (puzzle) => {
        if (!notice) return;
        const text = getPuzzleNotice(puzzle);
        notice.textContent = text;
        notice.hidden = !text;
    };

    // 菜单由 pList 动态生成，新增项目时只改 state.js，不会和 HTML 顺序脱节。
    while (list.firstChild) list.removeChild(list.firstChild);
    btn.textContent = state.puzzle.name;
    updateNotice(state.puzzle);

    const close = () => {
        open = false;
        list.classList.remove("show");
        btn.setAttribute("aria-expanded", "false");
    };

    const options = [];
    let lastGroup = "";

    pList.forEach((puzzle) => {
        if (puzzle.group && puzzle.group !== lastGroup) {
            lastGroup = puzzle.group;
            const label = document.createElement("div");
            label.className = "puzzleGroupLabel";
            label.setAttribute("role", "presentation");
            label.textContent = puzzle.group;
            list.appendChild(label);
        }

        const opt = document.createElement("div");
        opt.className = "puzzleOption" + (puzzle.key === state.puzzle.key ? " active" : "");
        opt.setAttribute("role", "menuitem");
        opt.tabIndex = 0;
        opt.textContent = puzzle.name;
        opt.dataset.key = puzzle.key;

        const select = async () => {
            close();
            btn.textContent = puzzle.name;
            options.forEach((o) => o.classList.toggle("active", o === opt));
            updateNotice(puzzle);
            await onChange(puzzle);
        };

        opt.onclick = select;
        opt.onkeydown = (e) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                select();
            }
        };

        list.appendChild(opt);
        options.push(opt);
    });

    // 面板居中挂在按钮下方；窄屏靠右时整体推回视口内，避免右缘被裁。
    // 用 margin-left 叠加偏移，不新增 :root 令牌。
    const clampToViewport = () => {
        list.style.marginLeft = "";
        const rect = list.getBoundingClientRect();
        const shift = calcPanelShift({ left: rect.left, right: rect.right }, window.innerWidth);
        list.style.marginLeft = `${shift}px`;
    };

    btn.onclick = (e) => {
        e.stopPropagation();
        open = !open;
        list.classList.toggle("show", open);
        btn.setAttribute("aria-expanded", String(open));
        if (open) {
            clampToViewport();
            const active = list.querySelector(".puzzleOption.active");
            if (active) active.scrollIntoView({ block: "nearest" });
        }
    };

    // 手机横竖屏切换、地址栏收起都会改变视口宽度，打开时重新钳一次。
    window.addEventListener("resize", () => {
        if (open) clampToViewport();
    });

    document.addEventListener("click", () => {
        if (open) close();
    });
}
