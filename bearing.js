// 方位工具：计算从玩家（或指定位置）到目标点的方位角
// 坐标约定: 世界 -Z 方向为正北，+X 为正东，+Z 为正南，-X 为正西
// 返回角度为 0-360，0/360=北，90=东，180=南，270=西

export function bearingFromTo(fromX, fromZ, toX, toZ) {
    const dx = toX - fromX;
    const dz = toZ - fromZ;
    // atan2(dx, -dz) 以北为 0，顺时针增大
    let deg = Math.atan2(dx, -dz) * 180 / Math.PI;
    if (deg < 0) deg += 360;
    return deg;
}

// 距离喷泉（园区中心）的方位角
export function bearingFromCenter(toX, toZ) {
    return bearingFromTo(0, 0, toX, toZ);
}

// 将角度转为 8 方位中文名
export function bearingToDirection(deg) {
    // 北 N(0), 东北 NE(45), 东 E(90), 东南 SE(135), 南 S(180), 西南 SW(225), 西 W(270), 西北 NW(315)
    const names = ['正北', '东北', '正东', '东南', '正南', '西南', '正西', '西北'];
    const abbrs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    // 每 45° 一个方位，使用 22.5° 偏移来四舍五入
    const idx = Math.round(((deg % 360) + 360) % 360 / 45) % 8;
    return { name: names[idx], abbr: abbrs[idx] };
}

// 角度差（返回 -180 ~ 180）
export function angleDiff(a, b) {
    let d = (a - b + 540) % 360 - 180;
    return d;
}

// 相对方向描述（基于玩家当前朝向）
// playerYaw 为玩家 rotation.y 弧度，表示角色朝向
// 世界中 rotation.y=0 时朝 +Z 方向（南）？这里我们统一以北为基准
// 由于原代码中玩家朝向使用 atan2(dirX, dirZ)，当 dirZ=-1 时 yaw=π（朝北），为保持一致直接使用世界方位
export function relativeDirection(playerYawDeg, targetBearingDeg) {
    const diff = angleDiff(targetBearingDeg, playerYawDeg);
    const abs = Math.abs(diff);
    if (abs < 15) return { text: '正前方', arrow: '↑' };
    if (abs > 165) return { text: '正后方', arrow: '↓' };
    if (diff > 0 && abs < 75) return { text: '右前方', arrow: '↗' };
    if (diff > 0 && abs < 105) return { text: '右侧', arrow: '→' };
    if (diff > 0) return { text: '右后方', arrow: '↘' };
    if (abs < 75) return { text: '左前方', arrow: '↖' };
    if (abs < 105) return { text: '左侧', arrow: '←' };
    return { text: '左后方', arrow: '↙' };
}
