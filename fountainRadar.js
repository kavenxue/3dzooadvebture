// 喷泉视角雷达面板 - 以音乐喷泉为观测中心，显示各场馆的方位、角度、距离
import { VENUES, FOUNTAIN_POS, getVenueMeters } from './venues.js';
import { bearingFromCenter, bearingFromTo, bearingToDirection } from './bearing.js';

// 计算场馆相对喷泉的静态信息（方位/距离），这些在场馆位置不变时恒定
// dist 为"导览距离（米）"：优先使用 venue.meters，否则用 position 的直接距离
export function computeFountainInfo() {
    return VENUES.map(v => {
        const dist = getVenueMeters(v);
        const bearing = bearingFromCenter(v.position.x, v.position.z);
        const dir = bearingToDirection(bearing);
        return { ...v, dist, bearing, dirName: dir.name, dirAbbr: dir.abbr };
    });
}

const RADAR_RADIUS = 90;    // SVG 中雷达半径
const RADAR_CENTER = 100;   // SVG 中心坐标

// 计算雷达按钮在容器中应该放置的百分比位置
function bearingToSvgPos(bearing, distRatio) {
    const r = RADAR_RADIUS * distRatio;
    const brad = bearing * Math.PI / 180;
    const x = RADAR_CENTER + r * Math.sin(brad);
    const y = RADAR_CENTER - r * Math.cos(brad);
    // SVG viewBox 是 200×200，容器 aspect 1:1，百分比 = x/2
    return { left: x / 2, top: y / 2 };
}

export class FountainRadar {
    constructor(opts) {
        this.onSelect = opts.onSelect || (() => {});
        this.onRouteSort = opts.onRouteSort || (() => {});
        this.data = computeFountainInfo();
        this.maxDist = Math.max(...this.data.map(d => d.dist));
        this.currentSort = 'bearing';
        this.targetId = null;
        this.visitedIds = new Set();

        this.el = document.getElementById('fountain-radar');
        this.radarLayer = document.getElementById('radar-venues-layer');
        this.listEl = document.getElementById('fountain-list');
        this.headerEl = document.getElementById('radar-toggle');
        this.toggleIcon = document.getElementById('radar-toggle-icon');
        this.playerDot = document.getElementById('radar-player');
        this.targetRay = document.getElementById('radar-target-ray');

        this._buildRadarButtons();
        this._bindEvents();
        this.render();
    }

    _buildRadarButtons() {
        this.radarLayer.innerHTML = '';
        this.btnMap = {};
        this.data.forEach(v => {
            const btn = document.createElement('button');
            btn.className = 'radar-venue-btn';
            btn.dataset.id = v.id;
            // 距离按 √ 映射，使近处不太拥挤
            const r = 0.55 + 0.4 * Math.sqrt(v.dist / this.maxDist);
            const pos = bearingToSvgPos(v.bearing, r);
            btn.style.left = pos.left + '%';
            btn.style.top = pos.top + '%';
            btn.innerHTML = `
                <span>${v.icon}</span>
                <span class="venue-tag">${Math.round(v.bearing)}°</span>
            `;
            btn.title = `${v.name} · ${v.dirName} · ${Math.round(v.bearing)}° · ${Math.round(v.dist)}m`;
            btn.addEventListener('click', () => this.onSelect(v.id));
            this.radarLayer.appendChild(btn);
            this.btnMap[v.id] = btn;
        });
    }

    _bindEvents() {
        this.headerEl.addEventListener('click', () => {
            this.el.classList.toggle('collapsed');
            this.toggleIcon.className = this.el.classList.contains('collapsed')
                ? 'ri-arrow-up-s-line text-white/70'
                : 'ri-arrow-down-s-line text-white/70';
        });
        // 排序按钮
        this.el.querySelectorAll('.route-btn').forEach(b => {
            b.addEventListener('click', () => {
                const sort = b.dataset.sort;
                if (sort === 'nearest') {
                    // 选择最近的未参观场馆
                    const unvisited = this.data.filter(v => !this.visitedIds.has(v.id));
                    if (unvisited.length) {
                        const nearest = unvisited.slice().sort((a, b) => a.dist - b.dist)[0];
                        this.onSelect(nearest.id);
                    }
                    return;
                }
                this.currentSort = sort;
                this.el.querySelectorAll('.route-btn').forEach(x => x.classList.toggle('sort-active', x === b));
                this._renderList();
            });
        });
    }

    // 更新玩家雷达位置（世界坐标 -> SVG 坐标）
    updateFromPlayer(playerPos) {
        // 世界 100m 对应雷达半径 90 单位
        const scale = RADAR_RADIUS / 100;
        let px = RADAR_CENTER + (playerPos.x - FOUNTAIN_POS.x) * scale;
        let py = RADAR_CENTER + (playerPos.z - FOUNTAIN_POS.z) * scale;

        // 限制在雷达圆内
        const dx = px - RADAR_CENTER;
        const dy = py - RADAR_CENTER;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > RADAR_RADIUS - 3) {
            const s = (RADAR_RADIUS - 3) / d;
            px = RADAR_CENTER + dx * s;
            py = RADAR_CENTER + dy * s;
        }

        this.playerDot.style.display = '';
        this.playerDot.setAttribute('cx', px);
        this.playerDot.setAttribute('cy', py);

        if (this.targetId) {
            const t = this.data.find(v => v.id === this.targetId);
            if (t) {
                const tx = RADAR_CENTER + (t.position.x - FOUNTAIN_POS.x) * scale;
                const ty = RADAR_CENTER + (t.position.z - FOUNTAIN_POS.z) * scale;
                this.targetRay.style.display = '';
                this.targetRay.setAttribute('x1', px);
                this.targetRay.setAttribute('y1', py);
                this.targetRay.setAttribute('x2', tx);
                this.targetRay.setAttribute('y2', ty);
            }
        } else {
            this.targetRay.style.display = 'none';
        }
    }

    setTarget(id) {
        this.targetId = id;
        this.render();
    }

    setVisited(set) {
        this.visitedIds = new Set(set);
        this.render();
    }

    render() {
        // 更新雷达上的按钮状态
        Object.entries(this.btnMap).forEach(([id, btn]) => {
            btn.classList.toggle('active', id === this.targetId);
            btn.classList.toggle('visited', this.visitedIds.has(id));
        });
        this._renderList();
    }

    _renderList() {
        // 排序
        let list = this.data.slice();
        if (this.currentSort === 'bearing') {
            list.sort((a, b) => a.bearing - b.bearing);
        } else if (this.currentSort === 'distance') {
            list.sort((a, b) => a.dist - b.dist);
        }
        this.listEl.innerHTML = '';
        list.forEach((v, idx) => {
            const li = document.createElement('li');
            li.className = 'fv-item';
            li.classList.toggle('active', v.id === this.targetId);
            li.classList.toggle('visited', this.visitedIds.has(v.id));
            li.dataset.id = v.id;
            // 箭头旋转：0°=向上(北)，bearing 度顺时针旋转
            li.innerHTML = `
                <div class="fv-icon">${v.icon}</div>
                <div>
                    <div class="fv-name">${v.name}</div>
                    <div class="fv-sub">
                        <span class="fv-dir">${v.dirName}</span>
                        <span class="fv-deg">${Math.round(v.bearing)}°</span>
                        <span class="fv-arrow" style="transform: rotate(${v.bearing}deg);">➤</span>
                    </div>
                </div>
                <div class="fv-right">
                    <span class="fv-dist">${Math.round(v.dist)}</span><span class="fv-dist-unit">m</span>
                </div>
            `;
            li.addEventListener('click', () => this.onSelect(v.id));
            this.listEl.appendChild(li);
        });
    }
}
