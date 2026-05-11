// 玩家角色与控制（游戏级建模 - 程式化卡通风格）
import * as THREE from 'three';

export function createPlayer(scene) {
    const group = new THREE.Group();

    // ========== 材质（PBR 标准材质，配合物理光照） ==========
    const skinMat = new THREE.MeshStandardMaterial({
        color: 0xffd0a8, roughness: 0.55, metalness: 0.0
    });
    const hairMat = new THREE.MeshStandardMaterial({
        color: 0x2a1810, roughness: 0.7, metalness: 0.05
    });
    const shirtMat = new THREE.MeshStandardMaterial({
        color: 0x0284c7, roughness: 0.65, metalness: 0.0
    });
    const shirtAccent = new THREE.MeshStandardMaterial({
        color: 0xfbbf24, roughness: 0.6
    });
    const shirtStripe = new THREE.MeshStandardMaterial({
        color: 0xf8fafc, roughness: 0.6
    });
    const pantsMat = new THREE.MeshStandardMaterial({
        color: 0x1e3a8a, roughness: 0.85, metalness: 0.0
    });
    const beltMat = new THREE.MeshStandardMaterial({
        color: 0x2c1810, roughness: 0.5, metalness: 0.1
    });
    const buckleMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15, roughness: 0.25, metalness: 0.85
    });
    const shoesMat = new THREE.MeshStandardMaterial({
        color: 0x171717, roughness: 0.4, metalness: 0.05
    });
    const shoesSole = new THREE.MeshStandardMaterial({
        color: 0xf5f5f4, roughness: 0.7
    });
    const backpackMat = new THREE.MeshStandardMaterial({
        color: 0xdc2626, roughness: 0.7, metalness: 0.05
    });
    const backpackAccent = new THREE.MeshStandardMaterial({
        color: 0x991b1b, roughness: 0.6
    });
    const hatMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b, roughness: 0.5
    });
    const hatBandMat = new THREE.MeshStandardMaterial({
        color: 0x78350f, roughness: 0.6
    });
    const eyeWhiteMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, roughness: 0.2, metalness: 0.0
    });
    const irisMat = new THREE.MeshStandardMaterial({
        color: 0x1e40af, roughness: 0.15
    });
    const pupilMat = new THREE.MeshStandardMaterial({
        color: 0x0a0a0a, roughness: 0.1
    });

    // 通用：让所有 mesh 投射阴影的辅助函数
    function castShadow(m) { m.castShadow = true; m.receiveShadow = true; return m; }

    // ========== 躯干（更符合人体的胶囊+方块组合） ==========
    // 胸部 - 略微梯形，肩宽腰窄
    const chestGeo = new THREE.BoxGeometry(0.78, 0.6, 0.4);
    // 改造为带斜面的形状
    chestGeo.attributes.position.array.forEach((_, i) => {});
    const chest = castShadow(new THREE.Mesh(chestGeo, shirtMat));
    chest.position.y = 1.78;
    group.add(chest);

    // 肩部加宽（梯形效果用两个倒角）
    for (let s of [-1, 1]) {
        const shoulderPad = castShadow(new THREE.Mesh(
            new THREE.SphereGeometry(0.18, 12, 10),
            shirtMat
        ));
        shoulderPad.position.set(s * 0.4, 2.0, 0);
        shoulderPad.scale.set(1.0, 0.7, 1.0);
        group.add(shoulderPad);
    }

    // 腰部
    const waist = castShadow(new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 0.28, 0.34),
        shirtMat
    ));
    waist.position.y = 1.38;
    group.add(waist);

    // T恤前胸黄色横带（探险家标志）
    const stripeBand = castShadow(new THREE.Mesh(
        new THREE.BoxGeometry(0.8, 0.12, 0.42),
        shirtAccent
    ));
    stripeBand.position.y = 1.62;
    group.add(stripeBand);

    // T恤V领装饰
    const collar = castShadow(new THREE.Mesh(
        new THREE.ConeGeometry(0.16, 0.2, 4),
        shirtStripe
    ));
    collar.rotation.x = Math.PI;
    collar.rotation.y = Math.PI / 4;
    collar.position.set(0, 2.0, 0.18);
    collar.scale.set(1, 0.6, 0.4);
    group.add(collar);

    // 脖子
    const neck = castShadow(new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.13, 0.2, 14),
        skinMat
    ));
    neck.position.y = 2.13;
    group.add(neck);

    // ========== 头部（更像Q版人物：稍大、可爱比例） ==========
    const headGroup = new THREE.Group();
    headGroup.position.y = 2.42;
    group.add(headGroup);

    const head = castShadow(new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 24, 20),
        skinMat
    ));
    head.scale.set(0.95, 1.05, 0.92);
    headGroup.add(head);

    // 脸颊红晕
    for (let s of [-1, 1]) {
        const cheek = new THREE.Mesh(
            new THREE.SphereGeometry(0.06, 10, 8),
            new THREE.MeshStandardMaterial({
                color: 0xfb7185, roughness: 0.7, transparent: true, opacity: 0.6
            })
        );
        cheek.position.set(s * 0.18, -0.05, 0.26);
        cheek.scale.set(1.0, 0.6, 0.3);
        headGroup.add(cheek);
    }

    // 头发后部
    const hairBack = castShadow(new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.6),
        hairMat
    ));
    hairBack.position.y = 0.02;
    headGroup.add(hairBack);

    // 刘海（多缕组合，更精致）
    for (let i = 0; i < 5; i++) {
        const bang = castShadow(new THREE.Mesh(
            new THREE.ConeGeometry(0.08, 0.18, 6),
            hairMat
        ));
        const a = -Math.PI / 4 + (i / 4) * (Math.PI / 2);
        bang.position.set(Math.sin(a) * 0.22, 0.18, 0.22 + Math.cos(a) * 0.05);
        bang.rotation.x = 0.3;
        bang.rotation.z = a * 0.3;
        headGroup.add(bang);
    }

    // 鬓角
    for (let s of [-1, 1]) {
        const sideHair = castShadow(new THREE.Mesh(
            new THREE.SphereGeometry(0.08, 10, 8),
            hairMat
        ));
        sideHair.position.set(s * 0.3, 0.05, -0.05);
        sideHair.scale.set(0.5, 1.2, 0.7);
        headGroup.add(sideHair);
    }

    // ========== 探险家帽子（更立体的牛仔帽样式） ==========
    // 帽沿
    const hatBrim = castShadow(new THREE.Mesh(
        new THREE.CylinderGeometry(0.5, 0.5, 0.06, 28),
        hatMat
    ));
    hatBrim.position.y = 0.32;
    headGroup.add(hatBrim);
    // 帽沿前后翘起（用扁球装饰）
    const brimEdge = castShadow(new THREE.Mesh(
        new THREE.TorusGeometry(0.5, 0.04, 8, 28),
        hatBandMat
    ));
    brimEdge.rotation.x = Math.PI / 2;
    brimEdge.position.y = 0.33;
    headGroup.add(brimEdge);
    // 帽顶（圆顶）
    const hatTop = castShadow(new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.32, 0.3, 20),
        hatMat
    ));
    hatTop.position.y = 0.5;
    headGroup.add(hatTop);
    // 帽顶圆弧
    const hatDome = castShadow(new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        hatMat
    ));
    hatDome.position.y = 0.65;
    headGroup.add(hatDome);
    // 帽带
    const hatBand = castShadow(new THREE.Mesh(
        new THREE.CylinderGeometry(0.325, 0.325, 0.07, 20),
        hatBandMat
    ));
    hatBand.position.y = 0.39;
    headGroup.add(hatBand);
    // 帽带星徽
    const hatStar = castShadow(new THREE.Mesh(
        new THREE.OctahedronGeometry(0.05, 0),
        new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.2, metalness: 0.9 })
    ));
    hatStar.position.set(0, 0.39, 0.32);
    headGroup.add(hatStar);

    // ========== 面部细节 ==========
    // 眼睛（白+虹膜+瞳孔三层，有真实感）
    for (let s of [-1, 1]) {
        const eyeGroup = new THREE.Group();
        eyeGroup.position.set(s * 0.11, 0.02, 0.27);
        headGroup.add(eyeGroup);

        const eyeWhite = new THREE.Mesh(
            new THREE.SphereGeometry(0.06, 14, 10),
            eyeWhiteMat
        );
        eyeWhite.scale.set(1.0, 0.85, 0.6);
        eyeGroup.add(eyeWhite);

        const iris = new THREE.Mesh(
            new THREE.SphereGeometry(0.038, 12, 10),
            irisMat
        );
        iris.position.z = 0.025;
        iris.scale.set(1.0, 0.9, 0.5);
        eyeGroup.add(iris);

        const pupil = new THREE.Mesh(
            new THREE.SphereGeometry(0.018, 10, 8),
            pupilMat
        );
        pupil.position.z = 0.04;
        eyeGroup.add(pupil);

        // 高光小白点（让眼睛有神）
        const highlight = new THREE.Mesh(
            new THREE.SphereGeometry(0.008, 6, 4),
            new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        highlight.position.set(0.012, 0.008, 0.05);
        eyeGroup.add(highlight);
    }

    // 眉毛
    for (let s of [-1, 1]) {
        const brow = castShadow(new THREE.Mesh(
            new THREE.BoxGeometry(0.09, 0.025, 0.04),
            hairMat
        ));
        brow.position.set(s * 0.11, 0.12, 0.28);
        brow.rotation.z = s * -0.1;
        headGroup.add(brow);
    }

    // 鼻子
    const nose = castShadow(new THREE.Mesh(
        new THREE.SphereGeometry(0.04, 12, 8),
        skinMat
    ));
    nose.position.set(0, -0.05, 0.32);
    nose.scale.set(0.9, 1.0, 1.1);
    headGroup.add(nose);

    // 嘴巴（带牙齿小细节）
    const mouth = new THREE.Mesh(
        new THREE.TorusGeometry(0.07, 0.014, 10, 16, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0x9f1239, roughness: 0.6 })
    );
    mouth.rotation.x = Math.PI / 2;
    mouth.rotation.z = Math.PI;
    mouth.position.set(0, -0.16, 0.29);
    headGroup.add(mouth);

    // 耳朵
    for (let s of [-1, 1]) {
        const ear = castShadow(new THREE.Mesh(
            new THREE.SphereGeometry(0.07, 12, 10),
            skinMat
        ));
        ear.scale.set(0.55, 1.0, 0.4);
        ear.position.set(s * 0.32, -0.03, -0.02);
        headGroup.add(ear);
        // 耳廓内侧暗一点
        const earInner = new THREE.Mesh(
            new THREE.SphereGeometry(0.045, 10, 8),
            new THREE.MeshStandardMaterial({ color: 0xea9b6e, roughness: 0.7 })
        );
        earInner.scale.set(0.4, 0.8, 0.2);
        earInner.position.set(s * 0.34, -0.03, 0.0);
        headGroup.add(earInner);
    }

    // ========== 手臂（分段关节，更自然的弧度） ==========
    const arms = { L: {}, R: {} };
    for (let s of [-1, 1]) {
        // 整个手臂的旋转中心在肩膀
        const armPivot = new THREE.Group();
        armPivot.position.set(s * 0.42, 2.0, 0);
        group.add(armPivot);

        // 上臂
        const upperArm = castShadow(new THREE.Mesh(
            new THREE.CylinderGeometry(0.11, 0.1, 0.5, 14),
            shirtMat
        ));
        upperArm.position.y = -0.27;
        armPivot.add(upperArm);

        // 短袖袖口（更宽）
        const sleeve = castShadow(new THREE.Mesh(
            new THREE.CylinderGeometry(0.13, 0.115, 0.08, 14),
            shirtAccent
        ));
        sleeve.position.y = -0.05;
        armPivot.add(sleeve);

        // 肘关节
        const elbow = castShadow(new THREE.Mesh(
            new THREE.SphereGeometry(0.1, 12, 10),
            skinMat
        ));
        elbow.position.y = -0.55;
        armPivot.add(elbow);

        // 下臂
        const forearm = castShadow(new THREE.Mesh(
            new THREE.CylinderGeometry(0.085, 0.09, 0.45, 14),
            skinMat
        ));
        forearm.position.y = -0.8;
        armPivot.add(forearm);

        // 腕带（运动手环风格）
        const wristband = castShadow(new THREE.Mesh(
            new THREE.CylinderGeometry(0.095, 0.095, 0.06, 12),
            shirtAccent
        ));
        wristband.position.y = -1.04;
        armPivot.add(wristband);

        // 手（拳头状）
        const hand = castShadow(new THREE.Mesh(
            new THREE.SphereGeometry(0.11, 14, 10),
            skinMat
        ));
        hand.scale.set(0.85, 1.1, 1.15);
        hand.position.y = -1.15;
        armPivot.add(hand);

        // 拇指
        const thumb = castShadow(new THREE.Mesh(
            new THREE.SphereGeometry(0.04, 8, 6),
            skinMat
        ));
        thumb.position.set(s * 0.07, -1.1, 0.06);
        thumb.scale.set(0.6, 1.0, 1.0);
        armPivot.add(thumb);

        (s < 0 ? arms.L : arms.R).group = armPivot;
    }

    // ========== 腿部（分段+鞋子细节） ==========
    const legs = { L: {}, R: {} };
    for (let s of [-1, 1]) {
        const hipGroup = new THREE.Group();
        hipGroup.position.set(s * 0.18, 1.25, 0);
        group.add(hipGroup);

        // 大腿
        const thigh = castShadow(new THREE.Mesh(
            new THREE.CylinderGeometry(0.15, 0.13, 0.55, 14),
            pantsMat
        ));
        thigh.position.y = -0.3;
        hipGroup.add(thigh);

        // 膝盖
        const knee = castShadow(new THREE.Mesh(
            new THREE.SphereGeometry(0.13, 12, 10),
            pantsMat
        ));
        knee.position.y = -0.6;
        hipGroup.add(knee);

        // 小腿
        const calf = castShadow(new THREE.Mesh(
            new THREE.CylinderGeometry(0.12, 0.1, 0.5, 14),
            pantsMat
        ));
        calf.position.y = -0.88;
        hipGroup.add(calf);

        // 裤脚翻折
        const cuff = castShadow(new THREE.Mesh(
            new THREE.CylinderGeometry(0.13, 0.13, 0.07, 14),
            new THREE.MeshStandardMaterial({ color: 0x172554, roughness: 0.85 })
        ));
        cuff.position.y = -1.13;
        hipGroup.add(cuff);

        // 袜口
        const sock = castShadow(new THREE.Mesh(
            new THREE.CylinderGeometry(0.1, 0.1, 0.1, 12),
            new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.85 })
        ));
        sock.position.y = -1.21;
        hipGroup.add(sock);

        // 鞋身（前圆后方）
        const shoe = castShadow(new THREE.Mesh(
            new THREE.BoxGeometry(0.26, 0.16, 0.42),
            shoesMat
        ));
        shoe.position.set(0, -1.3, 0.08);
        hipGroup.add(shoe);

        // 鞋头（圆弧）
        const shoeFront = castShadow(new THREE.Mesh(
            new THREE.SphereGeometry(0.13, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2),
            shoesMat
        ));
        shoeFront.rotation.x = -Math.PI / 2;
        shoeFront.position.set(0, -1.3, 0.3);
        shoeFront.scale.set(1.0, 1.0, 1.2);
        hipGroup.add(shoeFront);

        // 鞋底
        const sole = castShadow(new THREE.Mesh(
            new THREE.BoxGeometry(0.28, 0.05, 0.45),
            shoesSole
        ));
        sole.position.set(0, -1.38, 0.08);
        hipGroup.add(sole);

        // 鞋带（X形）
        for (let k = 0; k < 3; k++) {
            const lace = new THREE.Mesh(
                new THREE.BoxGeometry(0.18, 0.015, 0.03),
                new THREE.MeshStandardMaterial({ color: 0xfafaf9 })
            );
            lace.position.set(0, -1.22 + k * 0.04, 0.18 - k * 0.03);
            hipGroup.add(lace);
        }

        (s < 0 ? legs.L : legs.R).group = hipGroup;
    }

    // ========== 背包（探险家版本） ==========
    const backpack = castShadow(new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.65, 0.28),
        backpackMat
    ));
    backpack.position.set(0, 1.72, -0.32);
    group.add(backpack);

    // 背包顶盖
    const backpackTop = castShadow(new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.1, 0.31),
        backpackAccent
    ));
    backpackTop.position.set(0, 2.07, -0.32);
    group.add(backpackTop);

    // 背包搭扣
    const buckleSmall = castShadow(new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.06, 0.04),
        buckleMat
    ));
    buckleSmall.position.set(0, 2.03, -0.18);
    group.add(buckleSmall);

    // 背包前袋
    const frontPocket = castShadow(new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.35, 0.08),
        backpackAccent
    ));
    frontPocket.position.set(0, 1.72, -0.18);
    group.add(frontPocket);

    // 背包肩带（更粗实）
    for (let s of [-1, 1]) {
        const strap = castShadow(new THREE.Mesh(
            new THREE.BoxGeometry(0.1, 0.55, 0.06),
            backpackMat
        ));
        strap.position.set(s * 0.23, 1.85, -0.1);
        group.add(strap);
        // 肩带搭扣
        const strapBuckle = new THREE.Mesh(
            new THREE.BoxGeometry(0.1, 0.04, 0.04),
            buckleMat
        );
        strapBuckle.position.set(s * 0.23, 1.7, -0.06);
        group.add(strapBuckle);
    }

    // ========== 腰带（带搭扣） ==========
    const belt = castShadow(new THREE.Mesh(
        new THREE.BoxGeometry(0.66, 0.12, 0.36),
        beltMat
    ));
    belt.position.y = 1.24;
    group.add(belt);
    const buckle = castShadow(new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.09, 0.04),
        buckleMat
    ));
    buckle.position.set(0, 1.24, 0.18);
    group.add(buckle);

    // ========== 脚下接地阴影圆（柔和阴影） ==========
    const shadow = new THREE.Mesh(
        new THREE.CircleGeometry(0.5, 24),
        new THREE.MeshBasicMaterial({
            color: 0x000000, transparent: true, opacity: 0.25
        })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.01;
    group.add(shadow);

    // 初始位置
    group.position.set(0, 0, 14);

    // 动画用引用
    group.userData = {
        armL: arms.L.group,
        armR: arms.R.group,
        legL: legs.L.group,
        legR: legs.R.group,
        head: headGroup,
        chest: chest,
        walkTime: 0,
        idleTime: 0,
        groundShadow: shadow
    };

    scene.add(group);
    return group;
}

// ========== 玩家行走动画（更自然的人体动画曲线） ==========
export function updatePlayerAnim(player, isMoving, delta) {
    const u = player.userData;
    if (isMoving) {
        u.walkTime += delta * 9.5;
        const s = Math.sin(u.walkTime);
        const c = Math.cos(u.walkTime);

        // 腿部摆动（带轻微膝盖弯曲感觉）
        u.legL.rotation.x = s * 0.75;
        u.legR.rotation.x = -s * 0.75;

        // 手臂摆动（与腿相反，幅度稍小）
        u.armL.rotation.x = -s * 0.6;
        u.armR.rotation.x = s * 0.6;
        // 手臂略微外展（更自然）
        u.armL.rotation.z = -0.1 - Math.abs(s) * 0.05;
        u.armR.rotation.z = 0.1 + Math.abs(s) * 0.05;

        // 身体上下弹跳
        const bounce = Math.abs(Math.sin(u.walkTime * 2)) * 0.04;
        player.position.y = bounce;

        // 头部轻微点头
        if (u.head) u.head.rotation.x = c * 0.04;
        // 躯干轻微扭转
        if (u.chest) u.chest.rotation.y = s * 0.08;
    } else {
        // 待机动画：缓慢呼吸
        u.idleTime += delta;
        const breathe = Math.sin(u.idleTime * 1.8) * 0.015;

        u.legL.rotation.x *= 0.82;
        u.legR.rotation.x *= 0.82;
        u.armL.rotation.x *= 0.82;
        u.armR.rotation.x *= 0.82;
        u.armL.rotation.z = u.armL.rotation.z * 0.85 + (-0.08) * 0.15;
        u.armR.rotation.z = u.armR.rotation.z * 0.85 + (0.08) * 0.15;

        player.position.y = breathe;
        if (u.head) {
            u.head.rotation.x *= 0.9;
            // 偶尔左右看
            u.head.rotation.y = Math.sin(u.idleTime * 0.5) * 0.15;
        }
        if (u.chest) u.chest.rotation.y *= 0.9;
    }
}

// 键盘输入管理
export class InputManager {
    constructor() {
        this.keys = {};
        window.addEventListener('keydown', (e) => { this.keys[e.code] = true; });
        window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    }
    isDown(code) { return !!this.keys[code]; }
}

// 鼠标视角控制（相机围绕玩家 + 鼠标旋转）
export class CameraController {
    constructor(camera, target, domElement) {
        this.camera = camera;
        this.target = target;
        this.dom = domElement;
        this.distance = 10;
        this.theta = 0;
        this.phi = Math.PI / 4;
        this.isDragging = false;
        this.lastX = 0;
        this.lastY = 0;

        domElement.addEventListener('mousedown', (e) => {
            this.isDragging = true;
            this.lastX = e.clientX;
            this.lastY = e.clientY;
        });
        window.addEventListener('mouseup', () => { this.isDragging = false; });
        window.addEventListener('mousemove', (e) => {
            if (!this.isDragging) return;
            const dx = e.clientX - this.lastX;
            const dy = e.clientY - this.lastY;
            this.lastX = e.clientX;
            this.lastY = e.clientY;
            this.theta -= dx * 0.005;
            this.phi = Math.max(0.2, Math.min(Math.PI / 2.1, this.phi - dy * 0.005));
        });
        domElement.addEventListener('wheel', (e) => {
            this.distance = Math.max(4, Math.min(25, this.distance + e.deltaY * 0.01));
            e.preventDefault();
        }, { passive: false });
    }
    update() {
        const tx = this.target.position.x;
        const ty = this.target.position.y;
        const tz = this.target.position.z;
        const x = tx + this.distance * Math.sin(this.phi) * Math.sin(this.theta);
        const y = ty + this.distance * Math.cos(this.phi);
        const z = tz + this.distance * Math.sin(this.phi) * Math.cos(this.theta);
        this.camera.position.set(x, y + 1, z);
        this.camera.lookAt(tx, ty + 1.5, tz);
    }
    getForwardAngle() {
        return this.theta + Math.PI;
    }
}
