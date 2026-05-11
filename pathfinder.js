// 路径规划工具 - 严格沿"公路网"行走，禁止穿行草地/喷泉
//
// 公路网结构（与 world.js 保持一致）：
//   1) 6 条"放射状主干道"：从喷泉中心 (0,0) 直接通往每个场馆中心。道路宽度约 4m。
//   2) 1 条"外环道路"：半径 95~99 的环形道路。
//
// 由于所有放射道路都汇聚于喷泉中心，最自然且始终沿路的走法是：
//   场馆A → 喷泉中心枢纽 → 场馆B
// 起点 → 第一个场馆时也先回到/经过喷泉中心，再沿对应放射路前往。
//
// 喷泉本体半径约 9，因此道路上最靠近中心的"安全枢纽点"应稍微让开喷泉外缘。

import { VENUES, FOUNTAIN_POS } from './venues.js';

const FOUNTAIN_R = 11;     // 喷泉碰撞外缘 + 安全余量
const VENUE_ARRIVE_R = 7;  // 到达场馆的距离（>5 建筑碰撞）
const ROAD_HUB_R = 12;     // 中心枢纽点（紧贴喷泉外缘的道路上）

// 计算放射道路上、靠近喷泉一侧的"接入点"（道路与喷泉外缘的交点）
function hubPointTowards(targetX, targetZ) {
    const len = Math.sqrt(targetX * targetX + targetZ * targetZ) || 1;
    return {
        x: (targetX / len) * ROAD_HUB_R,
        z: (targetZ / len) * ROAD_HUB_R
    };
}

// 计算到达场馆的最终停靠点（在场馆外缘 VENUE_ARRIVE_R 处，朝向喷泉来路）
function arrivalPointForVenue(venue) {
    const len = Math.sqrt(venue.position.x * venue.position.x + venue.position.z * venue.position.z) || 1;
    return {
        x: venue.position.x - (venue.position.x / len) * VENUE_ARRIVE_R,
        z: venue.position.z - (venue.position.z / len) * VENUE_ARRIVE_R
    };
}

// 判断点是否在某条放射道路上（从喷泉指向 venue 的扇形通道内）
// 返回该道路对应的 venue 角度（弧度），若不在路上返回 null
function whichRoadAmIOn(x, z) {
    const r = Math.sqrt(x * x + z * z);
    if (r < ROAD_HUB_R - 1) return { onCenter: true };
    const myAngle = Math.atan2(z, x);
    let best = null;
    let bestDiff = Infinity;
    for (const v of VENUES) {
        const va = Math.atan2(v.position.z, v.position.x);
        let diff = Math.abs(myAngle - va);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        // 道路宽 4m，对应在距离 r 处的横向角度阈值
        const halfWidth = 2.2; // 含路沿
        const angThresh = Math.atan2(halfWidth, Math.max(r, 1));
        if (diff < angThresh && diff < bestDiff) {
            bestDiff = diff;
            best = { venue: v, angle: va, r };
        }
    }
    return best;
}

// 给定起点和有序场馆 id 列表，规划完整"沿公路"路径
// 返回 { waypoints: [{x,z, venueId?}], totalDist }
//
// 规则：
//  - 起点先汇入"对应方向的放射路"（沿径向走到喷泉枢纽点 hub）
//  - 然后从 hub → 下一目标方向的 hub'（如果方向相同则跳过）→ 场馆停靠点
//  - 严格依次：起点 → hubA → 场馆A停靠 → hubA → hubB → 场馆B停靠 → ...
//    （从场馆离开时，必须先回到对应的 hub 再前往下一段，避免穿草地）
export function planRoute(startX, startZ, venueIds) {
    const waypoints = [];
    let curX = startX, curZ = startZ;
    let totalDist = 0;

    function addWaypoint(p, venueId) {
        const wp = { x: p.x, z: p.z };
        if (venueId) wp.venueId = venueId;
        // 累加距离（与上一个航点 / 起点）
        const prevX = waypoints.length ? waypoints[waypoints.length - 1].x : startX;
        const prevZ = waypoints.length ? waypoints[waypoints.length - 1].z : startZ;
        totalDist += Math.hypot(wp.x - prevX, wp.z - prevZ);
        waypoints.push(wp);
        curX = wp.x; curZ = wp.z;
    }

    // 起点处理：如果不在任何放射路上，先把玩家"导回"喷泉中心枢纽
    // 选择离玩家方位最近的放射路 hub 作为入口
    function ensureOnRoad() {
        const r = Math.sqrt(curX * curX + curZ * curZ);
        // 已经在喷泉广场（r < ROAD_HUB_R）则视为在中心，无需额外路径
        if (r < ROAD_HUB_R + 0.5) return;
        // 找"玩家方向"上最接近的放射路
        const myAngle = Math.atan2(curZ, curX);
        let nearest = VENUES[0];
        let minDiff = Infinity;
        for (const v of VENUES) {
            const va = Math.atan2(v.position.z, v.position.x);
            let diff = Math.abs(myAngle - va);
            if (diff > Math.PI) diff = Math.PI * 2 - diff;
            if (diff < minDiff) { minDiff = diff; nearest = v; }
        }
        // 先将玩家拉到该放射路上（投影到该道路方向上的同距离点）
        const va = Math.atan2(nearest.position.z, nearest.position.x);
        const projected = { x: Math.cos(va) * r, z: Math.sin(va) * r };
        // 横向偏移很小则不必新增中间点；偏大才需要先走到路上
        const lateral = Math.hypot(projected.x - curX, projected.z - curZ);
        if (lateral > 1.5) {
            addWaypoint(projected);
        }
        // 然后沿该路回到 hub
        const hub = hubPointTowards(nearest.position.x, nearest.position.z);
        addWaypoint(hub);
    }

    ensureOnRoad();

    let prevVenue = null;
    for (const id of venueIds) {
        const v = VENUES.find(vv => vv.id === id);
        if (!v) continue;
        const targetHub = hubPointTowards(v.position.x, v.position.z);
        const arrival = arrivalPointForVenue(v);

        // 来自上一个场馆：必须先回到上一个场馆的 hub
        if (prevVenue) {
            const prevHub = hubPointTowards(prevVenue.position.x, prevVenue.position.z);
            // 从场馆停靠点回到 prevHub
            addWaypoint(prevHub);
        }

        // 检查当前位置是否已经在 targetHub 附近（即是同方向）
        const distToTargetHub = Math.hypot(curX - targetHub.x, curZ - targetHub.z);
        if (distToTargetHub > 1.5) {
            // 需要绕中心枢纽切换到目标方向：沿喷泉外缘走一小段弧线
            const fromAngle = Math.atan2(curZ, curX);
            const toAngle = Math.atan2(targetHub.z, targetHub.x);
            let delta = toAngle - fromAngle;
            while (delta > Math.PI) delta -= Math.PI * 2;
            while (delta < -Math.PI) delta += Math.PI * 2;
            const arcSpan = Math.abs(delta);
            // 沿 ROAD_HUB_R 弧线绕过喷泉，每 22.5° 一段
            const segs = Math.max(1, Math.ceil(arcSpan / (Math.PI / 8)));
            for (let i = 1; i <= segs; i++) {
                const a = fromAngle + delta * (i / segs);
                addWaypoint({
                    x: Math.cos(a) * ROAD_HUB_R,
                    z: Math.sin(a) * ROAD_HUB_R
                });
            }
        }

        // 沿目标放射路走到场馆停靠点
        addWaypoint(arrival, id);
        prevVenue = v;
    }

    return { waypoints, totalDist };
}
