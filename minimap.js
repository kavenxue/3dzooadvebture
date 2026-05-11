// 小地图绘制 - 增强版（高可识别玩家位置）
import { VENUES, FOUNTAIN_POS, getDisplayDistanceTo } from './venues.js';
import { bearingFromTo, bearingFromCenter, bearingToDirection } from './bearing.js';

const MAP_SIZE = 220;
const WORLD_RANGE = 260; // 世界坐标的范围（±130），保证最远场馆也能显示在地图内

// 玩家历史轨迹（最多保留 80 个点）
const playerTrail = [];
const MAX_TRAIL = 80;
let lastTrailTime = 0;

// 世界坐标 -> 小地图坐标
function worldToMap(x, z) {
    const px = (x / WORLD_RANGE + 0.5) * MAP_SIZE;
    const py = (z / WORLD_RANGE + 0.5) * MAP_SIZE;
    return { x: px, y: py };
}

// 记录玩家轨迹
function recordTrail(player) {
    const now = performance.now();
    if (now - lastTrailTime < 180) return;
    lastTrailTime = now;
    const p = worldToMap(player.position.x, player.position.z);
    const last = playerTrail[playerTrail.length - 1];
    if (last && Math.hypot(last.x - p.x, last.y - p.y) < 1.5) return;
    playerTrail.push(p);
    if (playerTrail.length > MAX_TRAIL) playerTrail.shift();
}

export function drawMinimap(canvas, player, targetVenueId, visitedIds, plannedRoute, routeQueue) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, MAP_SIZE, MAP_SIZE);

    recordTrail(player);

    const time = performance.now() * 0.001;

    // ===== 1. 背景草地（径向渐变） =====
    const grad = ctx.createRadialGradient(MAP_SIZE / 2, MAP_SIZE / 2, 20, MAP_SIZE / 2, MAP_SIZE / 2, MAP_SIZE / 2);
    grad.addColorStop(0, '#5a8b2a');
    grad.addColorStop(0.6, '#3d6b1a');
    grad.addColorStop(1, '#1a2e05');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, MAP_SIZE, MAP_SIZE);

    // ===== 2. 网格（坐标标尺） =====
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    const gridStep = MAP_SIZE / 10;
    for (let i = 1; i < 10; i++) {
        ctx.beginPath();
        ctx.moveTo(i * gridStep, 0);
        ctx.lineTo(i * gridStep, MAP_SIZE);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * gridStep);
        ctx.lineTo(MAP_SIZE, i * gridStep);
        ctx.stroke();
    }

    // 中轴线（更明显）
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(MAP_SIZE / 2, 0);
    ctx.lineTo(MAP_SIZE / 2, MAP_SIZE);
    ctx.moveTo(0, MAP_SIZE / 2);
    ctx.lineTo(MAP_SIZE, MAP_SIZE / 2);
    ctx.stroke();

    // ===== 3. 道路 =====
    const fountain = worldToMap(FOUNTAIN_POS.x, FOUNTAIN_POS.z);
    ctx.strokeStyle = 'rgba(210, 200, 180, 0.55)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    VENUES.forEach(v => {
        const p = worldToMap(v.position.x, v.position.z);
        ctx.beginPath();
        ctx.moveTo(fountain.x, fountain.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
    });
    // 道路中心虚线点缀
    ctx.strokeStyle = 'rgba(255, 240, 200, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([2, 4]);
    VENUES.forEach(v => {
        const p = worldToMap(v.position.x, v.position.z);
        ctx.beginPath();
        ctx.moveTo(fountain.x, fountain.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
    });
    ctx.setLineDash([]);

    // 外围环路
    ctx.strokeStyle = 'rgba(210, 200, 180, 0.5)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(MAP_SIZE / 2, MAP_SIZE / 2, (95 / WORLD_RANGE * MAP_SIZE), 0, Math.PI * 2);
    ctx.stroke();

    // ===== 4. 玩家历史轨迹 =====
    if (playerTrail.length > 1) {
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < playerTrail.length; i++) {
            const alpha = (i / playerTrail.length) * 0.55;
            ctx.strokeStyle = `rgba(255, 180, 180, ${alpha})`;
            ctx.beginPath();
            ctx.moveTo(playerTrail[i - 1].x, playerTrail[i - 1].y);
            ctx.lineTo(playerTrail[i].x, playerTrail[i].y);
            ctx.stroke();
        }
    }

    // ===== 5. 目标路径高亮（完整规划路线，多目的地折线） =====
    if (plannedRoute && plannedRoute.waypoints.length > 0) {
        const playerMap = worldToMap(player.position.x, player.position.z);
        // 把"玩家位置 + 所有航点"组成完整路径
        const routePts = [playerMap, ...plannedRoute.waypoints.map(wp => worldToMap(wp.x, wp.z))];

        // 路径光晕
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.22)';
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(routePts[0].x, routePts[0].y);
        for (let i = 1; i < routePts.length; i++) {
            ctx.lineTo(routePts[i].x, routePts[i].y);
        }
        ctx.stroke();

        // 主路径（流动虚线）
        const dashOffset = -(time * 30) % 16;
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = dashOffset;
        ctx.beginPath();
        ctx.moveTo(routePts[0].x, routePts[0].y);
        for (let i = 1; i < routePts.length; i++) {
            ctx.lineTo(routePts[i].x, routePts[i].y);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineDashOffset = 0;

        // 在每个场馆航点处绘制序号气泡
        let stopIdx = 0;
        plannedRoute.waypoints.forEach(wp => {
            if (!wp.venueId) return;
            stopIdx++;
            const p = worldToMap(wp.x, wp.z);
            // 序号背景
            ctx.fillStyle = '#f97316';
            ctx.beginPath();
            ctx.arc(p.x, p.y - 18, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 9px -apple-system';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(stopIdx), p.x, p.y - 18);
        });

        // 终点箭头
        if (routePts.length >= 2) {
            const last = routePts[routePts.length - 1];
            const prev = routePts[routePts.length - 2];
            const ang = Math.atan2(last.y - prev.y, last.x - prev.x);
            drawArrow(ctx, last.x - Math.cos(ang) * 12, last.y - Math.sin(ang) * 12, ang, '#facc15');
        }
    } else if (targetVenueId) {
        // 兼容回退：单目标直线
        const target = VENUES.find(v => v.id === targetVenueId);
        if (target) {
            const playerMap = worldToMap(player.position.x, player.position.z);
            const targetMap = worldToMap(target.position.x, target.position.z);

            ctx.strokeStyle = 'rgba(250, 204, 21, 0.25)';
            ctx.lineWidth = 8;
            ctx.beginPath();
            ctx.moveTo(playerMap.x, playerMap.y);
            ctx.lineTo(targetMap.x, targetMap.y);
            ctx.stroke();

            const dashOffset = -(time * 30) % 16;
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = 3;
            ctx.setLineDash([8, 6]);
            ctx.lineDashOffset = dashOffset;
            ctx.beginPath();
            ctx.moveTo(playerMap.x, playerMap.y);
            ctx.lineTo(targetMap.x, targetMap.y);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.lineDashOffset = 0;

            const ang = Math.atan2(targetMap.y - playerMap.y, targetMap.x - playerMap.x);
            drawArrow(ctx, targetMap.x - Math.cos(ang) * 12, targetMap.y - Math.sin(ang) * 12, ang, '#facc15');

            const midX = (playerMap.x + targetMap.x) / 2;
            const midY = (playerMap.y + targetMap.y) / 2;
            const bearing = bearingFromTo(player.position.x, player.position.z, target.position.x, target.position.z);
            const dir = bearingToDirection(bearing);
            const label = `${Math.round(bearing)}° ${dir.abbr}`;
            ctx.font = 'bold 10px -apple-system';
            const w = ctx.measureText(label).width + 8;
            ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
            ctx.fillRect(midX - w / 2, midY - 8, w, 14);
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.8)';
            ctx.lineWidth = 1;
            ctx.strokeRect(midX - w / 2, midY - 8, w, 14);
            ctx.fillStyle = '#fde68a';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, midX, midY - 1);
        }
    }

    // ===== 6. 喷泉 =====
    const fountainPulse = 0.5 + Math.sin(time * 2) * 0.5;
    ctx.fillStyle = `rgba(96, 165, 250, ${0.3 + fountainPulse * 0.3})`;
    ctx.beginPath();
    ctx.arc(fountain.x, fountain.y, 10 + fountainPulse * 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#60a5fa';
    ctx.beginPath();
    ctx.arc(fountain.x, fountain.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.font = '12px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⛲', fountain.x, fountain.y - 12);

    // ===== 7. 场馆 =====
    VENUES.forEach(v => {
        const p = worldToMap(v.position.x, v.position.z);
        const visited = visitedIds.has(v.id);
        const isTarget = targetVenueId === v.id;

        // 目标场馆脉冲光环
        if (isTarget) {
            const ringR = 8 + (time * 20) % 14;
            const ringAlpha = Math.max(0, 1 - ((time * 20) % 14) / 14);
            ctx.strokeStyle = `rgba(250, 204, 21, ${ringAlpha * 0.7})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(p.x, p.y, ringR, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = 'rgba(250, 204, 21, 0.3)';
            ctx.beginPath();
            ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
            ctx.fill();
        }

        // 场馆底色
        ctx.fillStyle = visited ? '#4ade80' : '#facc15';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();

        // 已参观打钩
        if (visited) {
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(p.x - 3, p.y);
            ctx.lineTo(p.x - 1, p.y + 2.5);
            ctx.lineTo(p.x + 3, p.y - 2);
            ctx.stroke();
        }

        // 图标
        ctx.font = '14px serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(v.icon, p.x, p.y - 14);

        // 方位徽章：显示从园区中心来看的基准方位（如"北"、"东南"）
        const centerBearing = bearingFromCenter(v.position.x, v.position.z);
        const centerDir = bearingToDirection(centerBearing);
        drawBearingBadge(ctx, p.x, p.y + 12, centerDir.abbr, isTarget);
    });

    // ===== 8. 玩家位置（多层光环，高亮） =====
    const pp = worldToMap(player.position.x, player.position.z);
    const dir = player.rotation.y;

    // 方位刻度环（以玩家为中心的小罗盘刻度）
    ctx.save();
    ctx.translate(pp.x, pp.y);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    const ringR = 22;
    // 主方位 N/E/S/W
    ['N', 'E', 'S', 'W'].forEach((c, i) => {
        const a = i * Math.PI / 2 - Math.PI / 2; // 屏幕 y 向下，北=上=-90°
        const x1 = Math.cos(a) * (ringR - 3);
        const y1 = Math.sin(a) * (ringR - 3);
        const x2 = Math.cos(a) * ringR;
        const y2 = Math.sin(a) * ringR;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        // 文字
        ctx.font = 'bold 8px -apple-system';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = c === 'N' ? '#fca5a5' : 'rgba(255,255,255,0.75)';
        ctx.fillText(c, Math.cos(a) * (ringR + 4), Math.sin(a) * (ringR + 4));
    });
    // 次方位刻度
    for (let i = 0; i < 16; i++) {
        if (i % 4 === 0) continue;
        const a = i * Math.PI / 8 - Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (ringR - 1.5), Math.sin(a) * (ringR - 1.5));
        ctx.lineTo(Math.cos(a) * ringR, Math.sin(a) * ringR);
        ctx.stroke();
    }
    ctx.restore();

    // 视野扇形（模拟玩家视角范围）
    const viewR = 30;
    const viewAngle = Math.PI / 2.2; // 约 82°
    ctx.fillStyle = 'rgba(255, 230, 100, 0.18)';
    ctx.beginPath();
    ctx.moveTo(pp.x, pp.y);
    // 注意：世界中玩家 rotation.y=0 时朝 -Z 方向，小地图中 z 为 y 轴
    // 玩家朝向的小地图方向：x分量=sin(dir), y分量=-cos(dir) （因为 -Z 对应小地图上的"向上"）
    // 但原有指示线用的是 sin(dir), cos(dir)，为保持一致，这里跟随原有约定
    const startA = Math.atan2(Math.cos(dir), Math.sin(dir)) - viewAngle / 2;
    const endA = startA + viewAngle;
    ctx.arc(pp.x, pp.y, viewR, startA, endA);
    ctx.closePath();
    ctx.fill();

    // 视野扇形边缘
    ctx.strokeStyle = 'rgba(255, 220, 80, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 外层脉冲圈（最醒目的识别点）
    const pulse = (time * 1.6) % 1;
    const pulseR = 6 + pulse * 18;
    const pulseAlpha = Math.max(0, 1 - pulse) * 0.9;
    ctx.strokeStyle = `rgba(239, 68, 68, ${pulseAlpha})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pp.x, pp.y, pulseR, 0, Math.PI * 2);
    ctx.stroke();

    // 中层光晕
    const glowGrad = ctx.createRadialGradient(pp.x, pp.y, 0, pp.x, pp.y, 14);
    glowGrad.addColorStop(0, 'rgba(239, 68, 68, 0.7)');
    glowGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(pp.x, pp.y, 14, 0, Math.PI * 2);
    ctx.fill();

    // 朝向指示线
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(pp.x, pp.y);
    ctx.lineTo(pp.x + Math.sin(dir) * 14, pp.y + Math.cos(dir) * 14);
    ctx.stroke();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 玩家核心点（白边 + 红心）
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(pp.x, pp.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(pp.x, pp.y, 4, 0, Math.PI * 2);
    ctx.fill();

    // ===== 9. 指北针 =====
    drawCompass(ctx, MAP_SIZE - 22, 22);

    // ===== 10. 坐标信息 =====
    const coordX = Math.round(player.position.x);
    const coordZ = Math.round(player.position.z);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(4, MAP_SIZE - 20, 90, 16);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 11px -apple-system, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`X:${coordX}  Z:${coordZ}`, 8, MAP_SIZE - 12);

    // ===== 11. 目标距离提示 =====
    if (targetVenueId) {
        const t = VENUES.find(v => v.id === targetVenueId);
        if (t) {
            const d = Math.round(getDisplayDistanceTo(t, player.position.x, player.position.z));
            const label = `→ ${t.icon} ${d}m`;
            ctx.font = 'bold 11px -apple-system';
            const w = ctx.measureText(label).width + 10;
            ctx.fillStyle = 'rgba(250, 204, 21, 0.9)';
            ctx.fillRect(MAP_SIZE - w - 4, MAP_SIZE - 20, w, 16);
            ctx.fillStyle = '#1a1a1a';
            ctx.textAlign = 'left';
            ctx.fillText(label, MAP_SIZE - w + 1, MAP_SIZE - 12);
        }
    }

    // ===== 12. 边框 =====
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, MAP_SIZE - 2, MAP_SIZE - 2);
}

// 绘制箭头
function drawArrow(ctx, x, y, angle, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
}

// 绘制方位徽章（场馆下方显示 N/NE/E/... 简码）
function drawBearingBadge(ctx, x, y, text, hot) {
    ctx.save();
    ctx.font = 'bold 9px -apple-system';
    const metrics = ctx.measureText(text);
    const w = metrics.width + 6;
    const h = 12;
    const rx = x - w / 2;
    const ry = y;
    ctx.fillStyle = hot ? 'rgba(239, 68, 68, 0.85)' : 'rgba(0, 0, 0, 0.7)';
    roundRect(ctx, rx, ry, w, h, 4);
    ctx.fill();
    ctx.strokeStyle = hot ? 'rgba(254, 202, 202, 0.9)' : 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = hot ? '#fff' : '#fde68a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, ry + h / 2 + 0.5);
    ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

// 绘制指北针
function drawCompass(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    // 圆底
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // N 指针（红色）
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(3, 0);
    ctx.lineTo(-3, 0);
    ctx.closePath();
    ctx.fill();

    // S 指针（白色）
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(3, 0);
    ctx.lineTo(-3, 0);
    ctx.closePath();
    ctx.fill();

    // N 字
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 9px -apple-system';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', 0, -6);

    ctx.restore();
}

// 清空轨迹（用于重开游戏）
export function clearTrail() {
    playerTrail.length = 0;
}
