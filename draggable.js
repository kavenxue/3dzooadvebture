// 通用面板拖拽模块
// 支持鼠标和触摸事件，自动记忆位置到 localStorage
// 自动避免与按钮、可点击元素冲突（点击交互元素时不触发拖动）

const NO_DRAG_SELECTOR = 'button, a, input, textarea, select, .radar-venue-btn, .fv-item, .venue-item, .route-btn, kbd';

/**
 * 让指定面板可拖动
 * @param {Object} opts
 * @param {string} opts.panelId       - 面板根元素 id
 * @param {string} [opts.handleId]    - 拖动手柄 id（可选，默认整个面板可拖）
 * @param {string} [opts.storageKey]  - 持久化 key（不传则不持久化）
 * @param {string} [opts.anchor]      - 锚点：'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
 *                                       默认根据元素当前 CSS 自动判断
 */
export function makeDraggable(opts) {
    const panel = document.getElementById(opts.panelId);
    if (!panel) return;
    const handle = opts.handleId ? document.getElementById(opts.handleId) : panel;
    if (!handle) return;

    // 自动判断锚点（基于初始 CSS 样式）
    const cs = window.getComputedStyle(panel);
    const anchor = opts.anchor || detectAnchor(cs);
    const storageKey = opts.storageKey;

    // 标记可拖动
    panel.classList.add('draggable-panel');
    handle.classList.add('draggable-handle');

    // 恢复保存的位置
    if (storageKey) {
        try {
            const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
            if (saved && typeof saved.x === 'number' && typeof saved.y === 'number') {
                applyPosition(panel, anchor, saved.x, saved.y);
            }
        } catch (e) { /* ignore */ }
    }

    let dragging = false;
    let moved = false;
    let startMouseX = 0, startMouseY = 0;
    let startPanelX = 0, startPanelY = 0;
    let pointerId = null;

    function onPointerDown(e) {
        // 过滤交互元素
        if (e.target.closest(NO_DRAG_SELECTOR)) return;
        // 仅响应鼠标左键
        if (e.button !== undefined && e.button !== 0) return;

        const rect = panel.getBoundingClientRect();
        startPanelX = rect.left;
        startPanelY = rect.top;

        const point = getPoint(e);
        startMouseX = point.x;
        startMouseY = point.y;

        dragging = true;
        moved = false;
        pointerId = e.pointerId;

        // 捕获指针
        if (handle.setPointerCapture && pointerId !== undefined) {
            try { handle.setPointerCapture(pointerId); } catch (err) {}
        }
    }

    function onPointerMove(e) {
        if (!dragging) return;
        const point = getPoint(e);
        const dx = point.x - startMouseX;
        const dy = point.y - startMouseY;

        // 移动距离超过 4px 才认为是拖动（区分点击）
        if (!moved && Math.abs(dx) + Math.abs(dy) < 4) return;
        if (!moved) {
            moved = true;
            panel.classList.add('dragging');
        }

        let newLeft = startPanelX + dx;
        let newTop = startPanelY + dy;

        // 限制在视口内（保留可见区）
        const w = panel.offsetWidth;
        const h = panel.offsetHeight;
        const minVisible = 40;
        newLeft = Math.max(-w + minVisible, Math.min(window.innerWidth - minVisible, newLeft));
        newTop = Math.max(0, Math.min(window.innerHeight - minVisible, newTop));

        applyPositionLeftTop(panel, anchor, newLeft, newTop);
        e.preventDefault();
    }

    function onPointerUp(e) {
        if (!dragging) return;
        dragging = false;
        panel.classList.remove('dragging');

        if (handle.releasePointerCapture && pointerId !== undefined) {
            try { handle.releasePointerCapture(pointerId); } catch (err) {}
        }
        pointerId = null;

        // 如果发生了拖动，吞掉随后触发的 click 事件
        if (moved) {
            const swallow = (ev) => {
                ev.stopPropagation();
                ev.preventDefault();
                handle.removeEventListener('click', swallow, true);
            };
            handle.addEventListener('click', swallow, true);
            // 兜底：100ms 后移除监听
            setTimeout(() => handle.removeEventListener('click', swallow, true), 100);

            // 持久化
            if (storageKey) {
                const rect = panel.getBoundingClientRect();
                const pos = computeAnchoredPosition(anchor, rect);
                try {
                    localStorage.setItem(storageKey, JSON.stringify(pos));
                } catch (err) {}
            }
        }
        moved = false;
    }

    // 优先使用 Pointer Events（统一鼠标 + 触摸）
    handle.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
}

function getPoint(e) {
    if (e.touches && e.touches[0]) {
        return { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
    return { x: e.clientX, y: e.clientY };
}

function detectAnchor(cs) {
    const hasRight = cs.right !== 'auto' && cs.right !== '';
    const hasBottom = cs.bottom !== 'auto' && cs.bottom !== '';
    if (hasRight && hasBottom) return 'bottom-right';
    if (hasRight) return 'top-right';
    if (hasBottom) return 'bottom-left';
    return 'top-left';
}

// 根据相对锚点的偏移设置位置
function applyPosition(panel, anchor, ox, oy) {
    panel.style.transition = 'none';
    if (anchor === 'top-right') {
        panel.style.right = ox + 'px';
        panel.style.top = oy + 'px';
        panel.style.left = 'auto';
        panel.style.bottom = 'auto';
    } else if (anchor === 'bottom-right') {
        panel.style.right = ox + 'px';
        panel.style.bottom = oy + 'px';
        panel.style.left = 'auto';
        panel.style.top = 'auto';
    } else if (anchor === 'bottom-left') {
        panel.style.left = ox + 'px';
        panel.style.bottom = oy + 'px';
        panel.style.right = 'auto';
        panel.style.top = 'auto';
    } else {
        panel.style.left = ox + 'px';
        panel.style.top = oy + 'px';
        panel.style.right = 'auto';
        panel.style.bottom = 'auto';
    }
}

// 通过 left/top 设置位置（拖拽时使用，更精确）
function applyPositionLeftTop(panel, anchor, left, top) {
    const w = panel.offsetWidth;
    const h = panel.offsetHeight;
    panel.style.transition = 'none';
    if (anchor === 'top-right') {
        panel.style.right = (window.innerWidth - left - w) + 'px';
        panel.style.top = top + 'px';
        panel.style.left = 'auto';
        panel.style.bottom = 'auto';
    } else if (anchor === 'bottom-right') {
        panel.style.right = (window.innerWidth - left - w) + 'px';
        panel.style.bottom = (window.innerHeight - top - h) + 'px';
        panel.style.left = 'auto';
        panel.style.top = 'auto';
    } else if (anchor === 'bottom-left') {
        panel.style.left = left + 'px';
        panel.style.bottom = (window.innerHeight - top - h) + 'px';
        panel.style.right = 'auto';
        panel.style.top = 'auto';
    } else {
        panel.style.left = left + 'px';
        panel.style.top = top + 'px';
        panel.style.right = 'auto';
        panel.style.bottom = 'auto';
    }
}

function computeAnchoredPosition(anchor, rect) {
    if (anchor === 'top-right') {
        return { x: window.innerWidth - rect.right, y: rect.top };
    } else if (anchor === 'bottom-right') {
        return { x: window.innerWidth - rect.right, y: window.innerHeight - rect.bottom };
    } else if (anchor === 'bottom-left') {
        return { x: rect.left, y: window.innerHeight - rect.bottom };
    }
    return { x: rect.left, y: rect.top };
}
