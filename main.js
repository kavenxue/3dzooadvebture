// 主游戏入口
import * as THREE from 'three';
import { VENUES, FOUNTAIN_POS, getDisplayDistanceTo } from './venues.js';
import { createWorld } from './world.js';
import { createPlayer, updatePlayerAnim, InputManager, CameraController } from './player.js';
import { drawMinimap } from './minimap.js';
import { bearingFromTo, bearingFromCenter, bearingToDirection, relativeDirection } from './bearing.js';
import { FountainRadar } from './fountainRadar.js';
import { makeDraggable } from './draggable.js';
import { planRoute } from './pathfinder.js';

// ========== 启动健康检查：如果代码执行到这里说明所有 import 都成功了 ==========
window.__GAME_MODULE_LOADED__ = true;

// ========== 基础设置（电影级画质） ==========
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();

// 渐变天空（手绘风+游戏风）
const skyCanvas = document.createElement('canvas');
skyCanvas.width = 8; skyCanvas.height = 256;
const skyCtx = skyCanvas.getContext('2d');
const skyGrad = skyCtx.createLinearGradient(0, 0, 0, 256);
skyGrad.addColorStop(0.0, '#3a86ff');   // 高空深蓝
skyGrad.addColorStop(0.4, '#74c0fc');   // 蔚蓝
skyGrad.addColorStop(0.75, '#ffd6a5');  // 地平线暖黄
skyGrad.addColorStop(1.0, '#ffadad');   // 地表余晖
skyCtx.fillStyle = skyGrad;
skyCtx.fillRect(0, 0, 8, 256);
const skyTex = new THREE.CanvasTexture(skyCanvas);
skyTex.colorSpace = THREE.SRGBColorSpace;
scene.background = skyTex;
scene.fog = new THREE.Fog(0xb6d6f7, 95, 280);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 600);

const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// 现代游戏标配：物理光照 + ACES 电影色调映射 + sRGB 输出
renderer.physicallyCorrectLights = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
container.appendChild(renderer.domElement);

// ========== 灯光（三点光源 + 半球补光） ==========
// 主环境光：稍微调低，让阴影对比更明显
const ambient = new THREE.AmbientLight(0xe6f0ff, 0.35);
scene.add(ambient);

// 主光源（太阳）：暖金色，制造电影感
const sun = new THREE.DirectionalLight(0xfff2c6, 2.6);
sun.position.set(70, 120, 50);
sun.castShadow = true;
sun.shadow.camera.left = -130;
sun.shadow.camera.right = 130;
sun.shadow.camera.top = 130;
sun.shadow.camera.bottom = -130;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 350;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.04;
sun.shadow.radius = 4; // 软阴影
scene.add(sun);

// 副光源（背光/边缘光）：冷蓝色，营造立体感
const rimLight = new THREE.DirectionalLight(0x88aaff, 0.6);
rimLight.position.set(-60, 50, -40);
scene.add(rimLight);

// 半球光：天空蓝 + 地面绿，让阴影部分也有色彩
const hemi = new THREE.HemisphereLight(0x9ec7ff, 0x5a8240, 0.55);
hemi.position.set(0, 50, 0);
scene.add(hemi);

// ========== 世界 ==========
const world = createWorld(scene);

// ========== 玩家 ==========
const player = createPlayer(scene);
const input = new InputManager();
const cameraCtrl = new CameraController(camera, player, renderer.domElement);

// ========== 状态 ==========
let routeQueue = [];        // 已勾选的目的地有序数组（场馆 id）
let visitedIds = new Set();
let nearbyVenue = null;
let startTime = Date.now();
let pathLine = null;
let gameCompleted = false;
let plannedRoute = null;    // { waypoints: [...], totalDist }
let autoWalk = {
    active: false,
    paused: false,
    waypointIdx: 0,
    speedMul: 1.5,           // 自动行走速度倍率
    speedLevels: [1.0, 1.5, 2.5],
    speedIdx: 1,
    waitingAtVenue: false,
    waitTimer: 0
};

// 兼容老接口：当前指引目标（队列中第一个未参观项）
function getCurrentTargetId() {
    for (const id of routeQueue) {
        if (!visitedIds.has(id)) return id;
    }
    return routeQueue[0] || null;
}

// ========== 喷泉视角导览 ==========
const fountainRadar = new FountainRadar({
    onSelect: (id) => {
        toggleVenueInRoute(id);
    }
});

// ========== 路径线（3D 场景中的黄色引导线） ==========
function updatePathLine() {
    if (pathLine) {
        scene.remove(pathLine);
        pathLine.children.forEach(c => {
            c.geometry && c.geometry.dispose();
            c.material && c.material.dispose();
        });
        pathLine.geometry && pathLine.geometry.dispose();
        pathLine.material && pathLine.material.dispose();
        pathLine = null;
    }
    if (!plannedRoute || plannedRoute.waypoints.length === 0) return;

    // 用玩家当前位置作为起点（自动行走时是 currentSegStart，否则是玩家实时位置）
    const points = [];
    const segments = 8;        // 每两航点之间细分点数
    const t0 = Date.now() * 0.003;

    let prev = { x: player.position.x, z: player.position.z };
    for (let w = 0; w < plannedRoute.waypoints.length; w++) {
        const cur = plannedRoute.waypoints[w];
        for (let i = 1; i <= segments; i++) {
            const t = i / segments;
            const x = prev.x + (cur.x - prev.x) * t;
            const z = prev.z + (cur.z - prev.z) * t;
            const y = 0.2 + Math.sin(t * Math.PI * 2 + t0 + w) * 0.12;
            points.push(new THREE.Vector3(x, y, z));
        }
        prev = cur;
    }

    if (points.length < 2) return;

    pathLine = new THREE.Group();

    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineBasicMaterial({ color: 0xfacc15, linewidth: 3, transparent: true, opacity: 0.9 });
    const line = new THREE.Line(geo, mat);
    pathLine.add(line);

    // 路径上的箭头点
    const arrowPts = points.filter((_, i) => i % 4 === 0);
    const arrowGeo = new THREE.BufferGeometry().setFromPoints(arrowPts);
    const arrowMat = new THREE.PointsMaterial({ color: 0xfbbf24, size: 0.7 });
    pathLine.add(new THREE.Points(arrowGeo, arrowMat));

    // 每个航点处放置目标光柱（只针对场馆点）
    plannedRoute.waypoints.forEach((wp, idx) => {
        if (!wp.venueId) return;
        const ringGeo = new THREE.RingGeometry(0.8, 1.6, 24);
        const ringMat = new THREE.MeshBasicMaterial({
            color: visitedIds.has(wp.venueId) ? 0x4ade80 : 0xfacc15,
            transparent: true,
            opacity: 0.8,
            side: THREE.DoubleSide
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(wp.x, 0.05, wp.z);
        pathLine.add(ring);
    });

    scene.add(pathLine);
}

// 重新规划路线（每次队列/玩家起点变化时调用）
function recomputeRoute() {
    if (routeQueue.length === 0) {
        plannedRoute = null;
        updateRouteInfoUI();
        return;
    }
    plannedRoute = planRoute(player.position.x, player.position.z, routeQueue);
    updateRouteInfoUI();
}

// 切换场馆在队列中的状态
function toggleVenueInRoute(id) {
    const idx = routeQueue.indexOf(id);
    if (idx >= 0) {
        routeQueue.splice(idx, 1);
    } else {
        routeQueue.push(id);
    }
    // 同步 fountainRadar 的"高亮目标"为当前指引点
    const cur = getCurrentTargetId();
    fountainRadar.setTarget(cur);
    recomputeRoute();
    updateVenueListUI();
    updatePathLine();
    updateDirectionPanel();
}

// 更新路线汇总信息（按钮可用状态 + 已选数量）
function updateRouteInfoUI() {
    const cnt = document.getElementById('route-count');
    const btn = document.getElementById('auto-walk');
    cnt.textContent = routeQueue.length;
    if (plannedRoute && routeQueue.length > 0) {
        btn.disabled = false;
    } else {
        btn.disabled = !autoWalk.active; // 行走中允许点击停止
    }
}

// ========== UI 构建 ==========
// 统一以"音乐喷泉（园区中心）"为参照：方位与距离均基于喷泉计算，且为静态值
function buildVenueList() {
    const listEl = document.getElementById('venue-list');
    listEl.innerHTML = '';
    VENUES.forEach(v => {
        // 从园区中心（喷泉）到场馆的基准方位（角度 + 中文方位）
        const centerBearing = bearingFromCenter(v.position.x, v.position.z);
        const centerDir = bearingToDirection(centerBearing);
        // 从喷泉到场馆的导览距离（米）
        const centerDist = Math.round(getDisplayDistanceTo(v, FOUNTAIN_POS.x, FOUNTAIN_POS.z));

        const el = document.createElement('div');
        el.className = 'venue-item';
        el.dataset.id = v.id;
        el.innerHTML = `
            <div class="route-num">1</div>
            <div class="venue-icon">${v.icon}</div>
            <div class="venue-info">
                <div class="venue-name">
                    ${v.name}
                    <span class="venue-bearing" title="相对音乐喷泉的方位">
                        <span class="dir-arrow">🧭</span>${centerDir.name}
                    </span>
                </div>
                <div class="venue-meta">
                    <span title="距音乐喷泉的导览距离">
                        <i class="ri-fountain-line text-cyan-300"></i>
                        距喷泉 <span class="dist">${centerDist}</span>m
                    </span>
                    <span class="venue-bearing player-bearing" title="从音乐喷泉看该场馆的方位">
                        <span class="dir-arrow" style="transform:rotate(${centerBearing - 90}deg)">➤</span>
                        <span class="bearing-text">${Math.round(centerBearing)}°</span>
                        <span class="bearing-name">${centerDir.abbr}</span>
                    </span>
                </div>
            </div>
        `;
        el.addEventListener('click', () => {
            if (autoWalk.active) return; // 自动行走中禁止改路线
            toggleVenueInRoute(v.id);
        });
        listEl.appendChild(el);
    });
}

function updateVenueListUI() {
    const currentId = getCurrentTargetId();
    document.querySelectorAll('.venue-item').forEach(el => {
        const id = el.dataset.id;
        const queueIdx = routeQueue.indexOf(id);
        const isQueued = queueIdx >= 0;
        el.classList.toggle('queued', isQueued);
        el.classList.toggle('active', id === currentId);
        el.classList.toggle('current', autoWalk.active && id === currentId);
        el.classList.toggle('visited', visitedIds.has(id));

        // 更新序号
        const numEl = el.querySelector('.route-num');
        if (numEl) numEl.textContent = isQueued ? (queueIdx + 1) : '';

        // 距离/方位均以喷泉为参照（buildVenueList 时已写入静态值），
        // 此处仅更新"当前目标"的高亮状态
        const pb = el.querySelector('.player-bearing');
        if (pb) pb.classList.toggle('hot', id === currentId);
    });
    document.getElementById('visited-count').textContent = visitedIds.size;
    document.getElementById('route-count').textContent = routeQueue.length;
}

// 小地图下方的方向罗盘
function updateDirectionPanel() {
    const panel = document.getElementById('direction-panel');
    const currentId = getCurrentTargetId();
    if (!currentId) {
        panel.style.display = 'none';
        return;
    }
    const v = VENUES.find(vv => vv.id === currentId);
    if (!v) {
        panel.style.display = 'none';
        return;
    }
    panel.style.display = 'flex';

    const bearing = bearingFromTo(player.position.x, player.position.z, v.position.x, v.position.z);
    const dir = bearingToDirection(bearing);
    const dx = v.position.x - player.position.x;
    const dz = v.position.z - player.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    // UI 显示用的"地图导览距离（米）"
    const displayDist = getDisplayDistanceTo(v, player.position.x, player.position.z);

    // 玩家朝向（世界坐标下），用于判断相对方向
    // 约定: rotation.y = atan2(dirX, dirZ), dirZ=-1 时朝 北 => yaw=PI
    // 所以"玩家朝向的方位角" = (180 - yawDeg) % 360 ? 需要实际映射
    // 更简单：直接使用 atan2(forwardX, -forwardZ) 得到玩家朝向的方位角
    const yaw = player.rotation.y;
    const fX = Math.sin(yaw);
    const fZ = Math.cos(yaw);
    let playerBearing = Math.atan2(fX, -fZ) * 180 / Math.PI;
    if (playerBearing < 0) playerBearing += 360;
    const rel = relativeDirection(playerBearing, bearing);

    document.getElementById('dir-target').textContent = `${v.icon} ${v.name} · ${dir.name}`;
    document.getElementById('dir-bearing').textContent = `${Math.round(bearing)}° ${dir.abbr}`;
    document.getElementById('dir-rel').textContent = `${rel.arrow} ${rel.text}`;
    document.getElementById('dir-dist').textContent = Math.round(displayDist);

    // 罗盘指针指向目标方位
    const needle = document.getElementById('dir-needle');
    needle.style.transform = `translate(-50%, -100%) rotate(${bearing}deg)`;
}

// ========== 弹窗 ==========
function openAnimalModal(venueId) {
    const v = VENUES.find(vv => vv.id === venueId);
    if (!v) return;
    document.getElementById('modal-icon').textContent = v.icon;
    document.getElementById('modal-title').textContent = v.name;
    document.getElementById('modal-subtitle').textContent = v.subtitle;
    document.getElementById('modal-desc').textContent = v.desc;
    document.getElementById('modal-life').textContent = v.life;
    document.getElementById('modal-habitat').textContent = v.habitat;
    document.getElementById('modal-diet').textContent = v.diet;
    document.getElementById('modal-fact').textContent = v.fact;
    document.getElementById('animal-modal').classList.add('show');

    if (!visitedIds.has(venueId)) {
        visitedIds.add(venueId);
        // 从队列中移除已访问项
        routeQueue = routeQueue.filter(id => id !== venueId);
        recomputeRoute();
        updateVenueListUI();
        fountainRadar.setVisited(visitedIds);
        fountainRadar.setTarget(getCurrentTargetId());
    }
}

function closeModal() {
    document.getElementById('animal-modal').classList.remove('show');

    // 已全部参观：仅停止自动游览，不弹出"游戏结束"提示，让玩家自由停留在场景中
    if (visitedIds.size >= VENUES.length && !gameCompleted) {
        gameCompleted = true;
        if (autoWalk.active) stopAutoWalk();
    }
}

function nextVenue() {
    // 队列模式：从队列中删除已参观项，跳到下一个
    routeQueue = routeQueue.filter(id => !visitedIds.has(id));
    const cur = getCurrentTargetId();
    fountainRadar.setTarget(cur);
    recomputeRoute();
    updateVenueListUI();
    updatePathLine();
    updateDirectionPanel();
    closeModal();
}

document.getElementById('close-modal').addEventListener('click', closeModal);
document.getElementById('modal-next').addEventListener('click', nextVenue);
document.getElementById('clear-route').addEventListener('click', () => {
    if (autoWalk.active) stopAutoWalk();
    // 清空路线队列
    routeQueue = [];
    plannedRoute = null;
    // 清空"已参观"记录，恢复所有场馆为默认状态
    visitedIds.clear();
    gameCompleted = false;
    nearbyVenue = null;
    // 同步雷达面板的勾选/已参观高亮
    fountainRadar.setTarget(null);
    fountainRadar.setVisited(visitedIds);
    // 顶部"已参观"计数复位
    const vcEl = document.getElementById('visited-count');
    if (vcEl) vcEl.textContent = '0';
    // 隐藏可能残留的提示气泡
    const hint = document.getElementById('hint-bubble');
    if (hint) hint.style.opacity = '0';
    // 隐藏完成弹窗（如果之前打开过）
    const completeModal = document.getElementById('complete-modal');
    if (completeModal) completeModal.classList.remove('show');

    updateVenueListUI();
    updatePathLine();
    updateDirectionPanel();
    updateRouteInfoUI();
});

// 自动游览按钮
document.getElementById('auto-walk').addEventListener('click', () => {
    if (autoWalk.active) {
        stopAutoWalk();
    } else {
        startAutoWalk();
    }
});

// 速度切换
document.getElementById('speed-toggle').addEventListener('click', () => {
    autoWalk.speedIdx = (autoWalk.speedIdx + 1) % autoWalk.speedLevels.length;
    autoWalk.speedMul = autoWalk.speedLevels[autoWalk.speedIdx];
    document.getElementById('speed-label').textContent = autoWalk.speedMul + 'x';
    updateRouteInfoUI();
});

// 自动跳转到场馆：仅当勾选恰好 1 个目的地时生效
document.getElementById('teleport-btn').addEventListener('click', () => {
    if (routeQueue.length === 0) {
        alert('请先在目的地列表中勾选一个场馆');
        return;
    }
    if (routeQueue.length > 1) {
        alert('自动跳转到只能选择一个场馆');
        return;
    }
    // 仅勾选了 1 个：执行跳转
    if (autoWalk.active) stopAutoWalk();
    teleportToVenue(routeQueue[0]);
});

// 把玩家瞬移到目标场馆门前（沿放射道路最终停靠点位置），并面向场馆
function teleportToVenue(venueId) {
    const v = VENUES.find(vv => vv.id === venueId);
    if (!v) return;
    // 计算停靠点：场馆中心朝喷泉方向后退 7 单位，避开建筑碰撞
    const len = Math.sqrt(v.position.x * v.position.x + v.position.z * v.position.z) || 1;
    const arriveR = 7;
    const tx = v.position.x - (v.position.x / len) * arriveR;
    const tz = v.position.z - (v.position.z / len) * arriveR;
    player.position.x = tx;
    player.position.z = tz;
    // 朝向场馆
    const dirX = v.position.x - tx;
    const dirZ = v.position.z - tz;
    player.rotation.y = Math.atan2(dirX, dirZ);
    updatePlayerAnim(player, false, 0);

    // 重新规划（起点已变，路径线刷新）
    recomputeRoute();
    updatePathLine();
    updateDirectionPanel();

    // 闪光提示气泡（不自动弹出场馆介绍，由用户按 E 自行查看）
    showHint(`⚡ 已跳转到 ${v.icon} ${v.name}，按 E 查看详情`);
}

document.getElementById('restart-btn').addEventListener('click', () => {
    location.reload();
});

// 小地图放大/缩小
document.getElementById('toggle-minimap').addEventListener('click', () => {
    const el = document.getElementById('minimap-container');
    el.classList.toggle('expanded');
    const icon = el.querySelector('#toggle-minimap i');
    if (el.classList.contains('expanded')) {
        icon.className = 'ri-fullscreen-exit-line';
    } else {
        icon.className = 'ri-fullscreen-line';
    }
});

// ========== 交互：检查玩家是否靠近场馆 ==========
function checkNearbyVenue() {
    let found = null;
    for (const v of VENUES) {
        const dx = player.position.x - v.position.x;
        const dz = player.position.z - v.position.z;
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d < 10) {
            found = v;
            break;
        }
    }
    nearbyVenue = found;
    const hint = document.getElementById('hint-bubble');
    const currentLoc = document.getElementById('current-location');

    if (found) {
        document.getElementById('hint-text').textContent = `按 E 进入 ${found.name}`;
        hint.classList.add('show');
        currentLoc.textContent = found.name;
    } else {
        hint.classList.remove('show');
        // 根据距离喷泉判断位置
        const fd = Math.sqrt(player.position.x ** 2 + player.position.z ** 2);
        if (fd < 18) {
            currentLoc.textContent = '音乐喷泉广场';
        } else {
            currentLoc.textContent = '园区小道';
        }
    }
}

// ========== 移动逻辑 ==========
function updatePlayer(delta) {
    // 自动行走优先
    if (autoWalk.active) {
        updateAutoWalk(delta);
        return;
    }

    const runSpeed = input.isDown('ShiftLeft') || input.isDown('ShiftRight') ? 2 : 1;
    const speed = 6 * runSpeed * delta;

    let moveX = 0, moveZ = 0;
    if (input.isDown('KeyW') || input.isDown('ArrowUp')) moveZ -= 1;
    if (input.isDown('KeyS') || input.isDown('ArrowDown')) moveZ += 1;
    if (input.isDown('KeyA') || input.isDown('ArrowLeft')) moveX -= 1;
    if (input.isDown('KeyD') || input.isDown('ArrowRight')) moveX += 1;

    const isMoving = moveX !== 0 || moveZ !== 0;

    if (isMoving) {
        // 相对相机方向移动
        const len = Math.sqrt(moveX * moveX + moveZ * moveZ);
        moveX /= len; moveZ /= len;

        const camAngle = cameraCtrl.theta;
        // 相机正前方向量 (朝向target)
        const fwdX = -Math.sin(camAngle);
        const fwdZ = -Math.cos(camAngle);
        const rightX = -Math.cos(camAngle);
        const rightZ = Math.sin(camAngle);

        const dirX = fwdX * -moveZ + rightX * moveX;
        const dirZ = fwdZ * -moveZ + rightZ * moveX;

        const newX = player.position.x + dirX * speed;
        const newZ = player.position.z + dirZ * speed;

        // 边界限制（扩大以覆盖最远场馆）
        if (Math.abs(newX) < 160 && Math.abs(newZ) < 160) {
            // 避免进入场馆建筑中心（限制在围栏外 / 入口）
            let blocked = false;
            for (const v of VENUES) {
                const dx = newX - v.position.x;
                const dz = newZ - v.position.z;
                if (dx * dx + dz * dz < 25) { // 5 米内禁止进入建筑
                    blocked = true; break;
                }
            }
            // 喷泉碰撞（半径8.5）
            if (newX * newX + newZ * newZ < 81) blocked = true;

            if (!blocked) {
                player.position.x = newX;
                player.position.z = newZ;
            }
        }
        // 人物朝向
        player.rotation.y = Math.atan2(dirX, dirZ);
    }

    updatePlayerAnim(player, isMoving, delta);
}

// ========== 自动行走逻辑 ==========
function startAutoWalk() {
    if (routeQueue.length === 0) return;
    // 重新规划（以当前位置为起点）
    recomputeRoute();
    if (!plannedRoute || plannedRoute.waypoints.length === 0) return;

    autoWalk.active = true;
    autoWalk.waypointIdx = 0;
    autoWalk.waitingAtVenue = false;
    autoWalk.waitTimer = 0;

    // UI 状态
    const btn = document.getElementById('auto-walk');
    btn.classList.add('walking');
    document.getElementById('auto-walk-text').textContent = '停止自动游览';
    document.getElementById('auto-walk-status').classList.add('show');
    showHint(`🚶 开始自动游览，共 ${routeQueue.length} 站`);
    updateAutoWalkProgressUI();
    updateVenueListUI();
}

function stopAutoWalk() {
    autoWalk.active = false;
    autoWalk.waitingAtVenue = false;
    autoWalk.waitTimer = 0;

    const btn = document.getElementById('auto-walk');
    btn.classList.remove('walking');
    document.getElementById('auto-walk-text').textContent = '开始自动游览';
    document.getElementById('auto-walk-status').classList.remove('show');
    updateVenueListUI();
    // 玩家停下来
    updatePlayerAnim(player, false, 0);
}

function updateAutoWalkProgressUI() {
    if (!plannedRoute) return;
    const totalVenues = routeQueue.length + visitedIds.size;
    const visitedInQueue = visitedIds.size;
    document.getElementById('auto-walk-progress').textContent =
        `${Math.min(visitedInQueue + 1, totalVenues)}/${totalVenues}`;

    const cur = getCurrentTargetId();
    const v = cur ? VENUES.find(vv => vv.id === cur) : null;
    document.getElementById('auto-walk-status-text').textContent =
        v ? `自动前往 ${v.icon} ${v.name}` : '自动游览中...';
}

function updateAutoWalk(delta) {
    // 停留在场馆等待中
    if (autoWalk.waitingAtVenue) {
        autoWalk.waitTimer -= delta;
        updatePlayerAnim(player, false, delta);
        if (autoWalk.waitTimer <= 0) {
            autoWalk.waitingAtVenue = false;
            // 自动模拟点击"下一站"按钮：等同于用户手动点按钮的效果
            const modal = document.getElementById('animal-modal');
            if (modal.classList.contains('show')) {
                const nextBtn = document.getElementById('modal-next');
                if (nextBtn) {
                    // 添加按钮按下动画反馈
                    nextBtn.classList.add('auto-clicked');
                    setTimeout(() => nextBtn.classList.remove('auto-clicked'), 300);
                }
                // 触发与"下一站"按钮一致的逻辑（移除队列、重算路线、关闭弹窗）
                nextVenue();
            }
            // 路线已重排，重置航点索引
            autoWalk.waypointIdx = 0;
            // 没有更多目的地 -> 结束
            if (!plannedRoute || plannedRoute.waypoints.length === 0) {
                showHint('✅ 自动游览完成！');
                stopAutoWalk();
                return;
            }
            updateAutoWalkProgressUI();
        }
        return;
    }

    if (!plannedRoute || autoWalk.waypointIdx >= plannedRoute.waypoints.length) {
        // 没有可走的航点：尝试重新规划，否则结束
        if (routeQueue.length > 0) {
            recomputeRoute();
            autoWalk.waypointIdx = 0;
            if (!plannedRoute || plannedRoute.waypoints.length === 0) {
                stopAutoWalk();
                return;
            }
        } else {
            stopAutoWalk();
            return;
        }
    }

    const wp = plannedRoute.waypoints[autoWalk.waypointIdx];
    const dx = wp.x - player.position.x;
    const dz = wp.z - player.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);

    // 到达航点
    const arriveR = wp.venueId ? 1.5 : 0.6;
    if (dist < arriveR) {
        // 如果是场馆到达点 -> 触发参观
        if (wp.venueId) {
            const v = VENUES.find(vv => vv.id === wp.venueId);
            if (v && !visitedIds.has(wp.venueId)) {
                openAnimalModal(wp.venueId);
            }
            autoWalk.waitingAtVenue = true;
            autoWalk.waitTimer = 1.5; // 在每个场馆停留 1.5 秒后自动点击"下一站"
            return;
        }
        autoWalk.waypointIdx++;
        return;
    }

    // 朝航点移动
    const speed = 6 * autoWalk.speedMul * delta;
    const moveLen = Math.min(dist, speed);
    const dirX = dx / dist;
    const dirZ = dz / dist;

    const newX = player.position.x + dirX * moveLen;
    const newZ = player.position.z + dirZ * moveLen;

    // 边界 & 喷泉硬碰撞兜底（路径已绕开，此处只防御）
    if (newX * newX + newZ * newZ > 81 && Math.abs(newX) < 115 && Math.abs(newZ) < 115) {
        player.position.x = newX;
        player.position.z = newZ;
    } else {
        // 退化：若被喷泉拦截，跳过当前航点
        autoWalk.waypointIdx++;
    }
    player.rotation.y = Math.atan2(dirX, dirZ);

    updatePlayerAnim(player, true, delta);
}

// 通用提示气泡
function showHint(text, duration = 2500) {
    const hint = document.getElementById('hint-bubble');
    document.getElementById('hint-text').textContent = text;
    hint.classList.add('show');
    clearTimeout(showHint._t);
    showHint._t = setTimeout(() => hint.classList.remove('show'), duration);
}

// ========== 动画更新 ==========
function updateFountain(time, delta) {
    // 主水柱动画（脉冲缩放+旋转）
    if (world.fountainWater) {
        world.fountainWater.rotation.y += delta * 1.5;
        const pulse = 1 + Math.sin(time * 2.5) * 0.25;
        world.fountainWater.scale.set(pulse, 1 + Math.sin(time * 3) * 0.15, pulse);
    }

    // 彩色喷泉灯光（呼吸+色彩变化）
    if (world.fountainLights) {
        world.fountainLights.forEach(({ light, phase }) => {
            light.intensity = 0.5 + Math.abs(Math.sin(time * 1.5 + phase * 1.2)) * 0.8;
        });
    }

    // 多个粒子系统
    if (world.fountainParticles) {
        world.fountainParticles.forEach(p => {
            const positions = p.points.geometry.attributes.position.array;
            const vels = p.velocities;
            const type = p.points.userData.type;
            // 根据类型决定重置高度
            const resetY = type === 'main' ? 7 : (type === 'side' ? 1.6 : 5.2);
            const killY = resetY - 1.5;

            for (let i = 0; i < vels.length; i++) {
                const v = vels[i];
                positions[i * 3] += v.vx;
                positions[i * 3 + 1] += v.vy;
                positions[i * 3 + 2] += v.vz;
                v.vy -= 0.018; // 重力

                if (positions[i * 3 + 1] < killY) {
                    // 重置到原点
                    positions[i * 3] = v.origin.x;
                    positions[i * 3 + 1] = v.origin.y;
                    positions[i * 3 + 2] = v.origin.z;
                    if (type === 'main') {
                        const pulseMul = 0.8 + Math.sin(time * 2) * 0.25;
                        v.vx = (Math.random() - 0.5) * 0.1;
                        v.vy = (0.45 + Math.random() * 0.25) * pulseMul;
                        v.vz = (Math.random() - 0.5) * 0.1;
                    } else if (type === 'side') {
                        // 恢复初始方向
                        const dx = v.origin.x;
                        const dz = v.origin.z;
                        const len = Math.sqrt(dx * dx + dz * dz) || 1;
                        const nx = dx / len;
                        const nz = dz / len;
                        const spread = 0.12;
                        v.vx = nx * (0.25 + Math.random() * 0.15) + (Math.random() - 0.5) * spread;
                        v.vy = 0.28 + Math.random() * 0.15;
                        v.vz = nz * (0.25 + Math.random() * 0.15) + (Math.random() - 0.5) * spread;
                    } else {
                        const a = Math.random() * Math.PI * 2;
                        const speed = 0.1 + Math.random() * 0.12;
                        v.vx = Math.cos(a) * speed;
                        v.vy = 0.2 + Math.random() * 0.1;
                        v.vz = Math.sin(a) * speed;
                    }
                }
            }
            p.points.geometry.attributes.position.needsUpdate = true;
        });
    }

    // 鸟群盘旋
    if (world.flags) {
        world.flags.forEach(bird => {
            const u = bird.userData;
            if (u.orbitSpeed !== undefined) {
                const angle = time * u.orbitSpeed + u.orbitOffset;
                bird.position.x = Math.cos(angle) * u.orbitRadius;
                bird.position.z = Math.sin(angle) * u.orbitRadius;
                bird.rotation.y = -angle + Math.PI / 2;
                // 翅膀扇动
                if (u.wings) {
                    const flap = Math.sin(time * 8) * 0.5;
                    u.wings[0].rotation.z = flap;
                    u.wings[1].rotation.z = -flap;
                }
            }
        });
    }
}

function updateAnimals(time) {
    world.animals.forEach((a, idx) => {
        // 轻微上下呼吸
        const baseY = 0;
        a.position.y = baseY + Math.sin(time * 1.5 + idx) * 0.06;
        // 缓慢左右转头
        a.rotation.y = Math.sin(time * 0.4 + idx * 1.3) * 0.4;
    });
}

function updateVenueGlow(time) {
    const currentId = getCurrentTargetId();
    const queuedSet = new Set(routeQueue);
    world.venues.forEach(vObj => {
        const glow = vObj.mesh.userData.glow;
        if (glow) {
            const isCurrent = currentId === vObj.id;
            const isQueued = queuedSet.has(vObj.id);
            const isVisited = visitedIds.has(vObj.id);
            if (isCurrent) {
                glow.material.opacity = 0.45 + Math.sin(time * 4) * 0.3;
                glow.material.color.set(0xfacc15);
            } else if (isQueued) {
                glow.material.opacity = 0.3 + Math.sin(time * 3) * 0.15;
                glow.material.color.set(0xfb923c);
            } else if (isVisited) {
                glow.material.opacity = 0.2;
                glow.material.color.set(0x4ade80);
            } else {
                glow.material.opacity = 0.4 + Math.sin(time * 2) * 0.2;
            }
        }
    });
}

// ========== 交互按键 ==========
window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyE' && nearbyVenue) {
        openAnimalModal(nearbyVenue.id);
    }
    if (e.code === 'Escape') {
        closeModal();
    }
});

// ========== 时间显示 ==========
function updateGameTime() {
    const elapsed = Math.floor((Date.now() - startTime) / 1000);
    const m = String(Math.floor(elapsed / 60)).padStart(2, '0');
    const s = String(elapsed % 60).padStart(2, '0');
    document.getElementById('game-time').textContent = `${m}:${s}`;
}

// ========== 主循环 ==========
const clock = new THREE.Clock();
const minimapCanvas = document.getElementById('minimap');
let frameCount = 0;

function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.1);
    const time = clock.elapsedTime;

    updatePlayer(delta);
    cameraCtrl.update();
    updateFountain(time, delta);
    updateAnimals(time);
    updateVenueGlow(time);
    checkNearbyVenue();

    const currentId = getCurrentTargetId();

    // 每 3 帧更新一次路径线（性能优化）
    frameCount++;
    if (plannedRoute && frameCount % 3 === 0) {
        updatePathLine();
    }

    // 小地图
    if (frameCount % 2 === 0) {
        drawMinimap(minimapCanvas, player, currentId, visitedIds, plannedRoute, routeQueue);
    }

    // 列表距离更新
    if (frameCount % 30 === 0) {
        updateVenueListUI();
    }

    // 方向罗盘更新（更高频以保证指针流畅）
    if (currentId && frameCount % 6 === 0) {
        updateDirectionPanel();
    }

    // 喷泉雷达 - 玩家位置
    if (frameCount % 5 === 0) {
        fountainRadar.updateFromPlayer(player.position);
    }

    if (frameCount % 15 === 0) {
        updateGameTime();
    }

    renderer.render(scene, camera);
}

// ========== 窗口 resize ==========
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// ========== 加载 & 启动 ==========
function fakeLoading(onComplete) {
    const bar = document.getElementById('loading-bar');
    const text = document.getElementById('loading-text');
    let progress = 0;
    const timer = setInterval(() => {
        progress += 5 + Math.random() * 15;
        if (progress >= 100) {
            progress = 100;
            clearInterval(timer);
            bar.style.width = '100%';
            text.textContent = '100%';
            setTimeout(() => {
                document.getElementById('loading').style.opacity = '0';
                document.getElementById('loading').style.transition = 'opacity 0.5s';
                setTimeout(() => {
                    document.getElementById('loading').style.display = 'none';
                }, 500);
                onComplete();
            }, 300);
        } else {
            bar.style.width = progress + '%';
            text.textContent = Math.floor(progress) + '%';
        }
    }, 150);
}

buildVenueList();
updateVenueListUI();
updateRouteInfoUI();

// ========== 启用面板拖动 ==========
// 园区地图：使用顶部标题栏作为拖动手柄
makeDraggable({
    panelId: 'minimap-container',
    handleId: 'minimap-header',
    storageKey: 'zoo.minimap.pos',
    anchor: 'top-right'
});
// 喷泉视角导览：使用整个标题栏作为拖动手柄（与折叠点击共用，但 NO_DRAG_SELECTOR 会避免按钮冲突）
makeDraggable({
    panelId: 'fountain-radar',
    handleId: 'radar-toggle',
    storageKey: 'zoo.radar.pos',
    anchor: 'bottom-right'
});

fakeLoading(() => {
    startTime = Date.now();
    animate();

    // 新手提示
    setTimeout(() => {
        const hint = document.getElementById('hint-bubble');
        document.getElementById('hint-text').textContent = '使用 WASD 移动，选择左侧场馆开始探索！';
        hint.classList.add('show');
        setTimeout(() => hint.classList.remove('show'), 4000);
    }, 600);
});