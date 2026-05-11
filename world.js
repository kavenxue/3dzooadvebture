// 构建3D世界：地形、喷泉、场馆、树木等（精细化建模版）
import * as THREE from 'three';
import { VENUES, FOUNTAIN_POS } from './venues.js';

export function createWorld(scene) {
    const world = {
        venues: [],
        animals: [],
        fountainParticles: [],
        fountainWater: null,
        fountainLights: [],
        flags: []
    };

    // ===== 地面（程序化草地纹理 + 起伏地形） =====
    const groundGeo = new THREE.PlaneGeometry(380, 380, 200, 200);
    const positions = groundGeo.attributes.position;
    const colors = new Float32Array(positions.count * 3);
    const grassDark = new THREE.Color(0x3d6b25);
    const grassMid = new THREE.Color(0x5a8f35);
    const grassLight = new THREE.Color(0x88b557);
    const dirtColor = new THREE.Color(0x7a5f3e);
    const sandColor = new THREE.Color(0xd4b896);

    for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i);
        const y = positions.getY(i);
        const dist = Math.sqrt(x * x + y * y);
        // 多层叠加的柏林风格起伏，更自然
        let h = 0;
        if (dist > 20) {
            h = Math.sin(x * 0.08) * Math.cos(y * 0.08) * 1.4
              + Math.sin(x * 0.18 + y * 0.12) * 0.55
              + Math.cos(x * 0.32 + y * 0.27) * 0.18; // 高频细节
            // 远处地形更陡
            if (dist > 60) h += Math.sin(x * 0.04) * Math.cos(y * 0.04) * 1.2;
            positions.setZ(i, h);
        }
        // 多层颜色混合：不同高度/距离不同色
        const noise1 = Math.sin(x * 0.3) * Math.cos(y * 0.3) * 0.5 + 0.5;
        const noise2 = Math.sin(x * 0.7 + y * 0.5) * 0.5 + 0.5;
        let c;
        if (h > 1.0) {
            // 山丘顶部偏黄绿
            c = grassLight.clone().lerp(grassMid, 1 - noise1);
        } else if (h < -0.2 && dist > 30) {
            // 低洼处偏深绿带泥土
            c = grassDark.clone().lerp(dirtColor, 0.3 + noise2 * 0.3);
        } else {
            c = grassMid.clone().lerp(grassLight, noise1);
            c.lerp(grassDark, noise2 * 0.3);
        }
        // 喷泉周围沙地过渡
        if (dist < 22 && dist > 18) {
            c.lerp(sandColor, (22 - dist) / 4 * 0.7);
        }
        // 随机点缀泥土斑块
        if (Math.random() < 0.04) c.lerp(dirtColor, 0.5);
        // 随机点缀亮草
        if (Math.random() < 0.06) c.lerp(grassLight, 0.4);

        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
    }
    groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    groundGeo.computeVertexNormals();
    const groundMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.0,
        flatShading: false
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // 草地"草丛"装饰（程序化生成的小草簇，提升细节）
    const grassClusterGroup = new THREE.Group();
    const grassMat = new THREE.MeshStandardMaterial({
        color: 0x6ea83e, side: THREE.DoubleSide, roughness: 0.95
    });
    for (let i = 0; i < 220; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 25 + Math.random() * 90;
        const gx = Math.cos(angle) * radius;
        const gz = Math.sin(angle) * radius;
        // 避开场馆
        let tooClose = false;
        for (const v of VENUES) {
            const dx = gx - v.position.x, dz = gz - v.position.z;
            if (dx * dx + dz * dz < 80) { tooClose = true; break; }
        }
        if (tooClose) continue;
        // 三片交叉的草叶（X字形）模拟草丛
        const cluster = new THREE.Group();
        for (let k = 0; k < 3; k++) {
            const blade = new THREE.Mesh(
                new THREE.PlaneGeometry(0.6, 0.7),
                grassMat
            );
            blade.position.y = 0.35;
            blade.rotation.y = (k / 3) * Math.PI;
            cluster.add(blade);
        }
        cluster.position.set(gx, 0, gz);
        const s = 0.7 + Math.random() * 0.8;
        cluster.scale.set(s, s, s);
        grassClusterGroup.add(cluster);
    }
    scene.add(grassClusterGroup);

    // ===== 中央广场（大理石拼花） =====
    buildPlaza(scene);

    // ===== 音乐喷泉 =====
    const fountain = createFountain(world);
    fountain.position.set(FOUNTAIN_POS.x, 0, FOUNTAIN_POS.z);
    scene.add(fountain);

    // ===== 场馆 =====
    VENUES.forEach(v => {
        const venue = createVenue(v);
        scene.add(venue);
        world.venues.push({ id: v.id, data: v, mesh: venue });

        const animal = createAnimal(v);
        animal.position.set(v.position.x, 0, v.position.z);
        scene.add(animal);
        world.animals.push(animal);
    });

    // ===== 道路 =====
    VENUES.forEach(v => {
        scene.add(createRoad(FOUNTAIN_POS, v.position));
    });

    // ===== 环形外围道路 =====
    const ringRoad = new THREE.Mesh(
        new THREE.RingGeometry(95, 99, 64),
        new THREE.MeshStandardMaterial({ color: 0x9b9389, roughness: 0.85 })
    );
    ringRoad.rotation.x = -Math.PI / 2;
    ringRoad.position.y = 0.03;
    ringRoad.receiveShadow = true;
    scene.add(ringRoad);

    // 路灯（外环）
    for (let i = 0; i < 20; i++) {
        const angle = (i / 20) * Math.PI * 2;
        const lamp = createStreetLamp();
        lamp.position.set(Math.cos(angle) * 97, 0, Math.sin(angle) * 97);
        scene.add(lamp);
    }

    // ===== 树木 =====
    for (let i = 0; i < 100; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 22 + Math.random() * 105;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;

        let tooClose = false;
        for (const v of VENUES) {
            const dx = x - v.position.x;
            const dz = z - v.position.z;
            if (dx * dx + dz * dz < 400) { tooClose = true; break; }
        }
        if (tooClose) continue;

        const tree = Math.random() < 0.3 ? createPineTree() : createTree();
        tree.position.set(x, 0, z);
        tree.rotation.y = Math.random() * Math.PI * 2;
        const s = 0.8 + Math.random() * 0.7;
        tree.scale.set(s, s, s);
        scene.add(tree);
    }

    // ===== 灌木丛 =====
    for (let i = 0; i < 50; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 25 + Math.random() * 85;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        let tooClose = false;
        for (const v of VENUES) {
            const dx = x - v.position.x;
            const dz = z - v.position.z;
            if (dx * dx + dz * dz < 300) { tooClose = true; break; }
        }
        if (tooClose) continue;

        const bush = createBush();
        bush.position.set(x, 0, z);
        scene.add(bush);
    }

    // ===== 花丛 =====
    for (let i = 0; i < 80; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 12 + Math.random() * 6;
        const flower = createFlower();
        flower.position.set(Math.cos(angle) * radius, 0.1, Math.sin(angle) * radius);
        scene.add(flower);
    }

    // ===== 石头 =====
    for (let i = 0; i < 30; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 30 + Math.random() * 80;
        const rock = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.5 + Math.random() * 0.8, 0),
            new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9, flatShading: true })
        );
        rock.position.set(Math.cos(angle) * radius, 0.3, Math.sin(angle) * radius);
        rock.rotation.set(Math.random(), Math.random(), Math.random());
        rock.castShadow = true;
        rock.receiveShadow = true;
        scene.add(rock);
    }

    // ===== 栅栏（围绕整个动物园） =====
    const fenceGroup = new THREE.Group();
    const fenceRadius = 120;
    const fenceCount = 100;
    for (let i = 0; i < fenceCount; i++) {
        const angle = (i / fenceCount) * Math.PI * 2;
        const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.15, 0.2, 2.8, 8),
            new THREE.MeshStandardMaterial({ color: 0x5c3b1e, roughness: 0.9 })
        );
        post.position.set(Math.cos(angle) * fenceRadius, 1.4, Math.sin(angle) * fenceRadius);
        post.castShadow = true;
        fenceGroup.add(post);

        // 横梁
        if (i % 2 === 0) {
            const nextAngle = ((i + 1) / fenceCount) * Math.PI * 2;
            const nx = Math.cos(nextAngle) * fenceRadius;
            const nz = Math.sin(nextAngle) * fenceRadius;
            const cx = (Math.cos(angle) * fenceRadius + nx) / 2;
            const cz = (Math.sin(angle) * fenceRadius + nz) / 2;
            const rail1 = new THREE.Mesh(
                new THREE.BoxGeometry(0.1, 0.1, 7.6),
                new THREE.MeshStandardMaterial({ color: 0x6b4423 })
            );
            rail1.position.set(cx, 2.3, cz);
            rail1.lookAt(nx, 2.3, nz);
            fenceGroup.add(rail1);
            const rail2 = rail1.clone();
            rail2.position.y = 0.6;
            fenceGroup.add(rail2);
        }
    }
    scene.add(fenceGroup);

    // ===== 云朵 =====
    for (let i = 0; i < 18; i++) {
        const cloud = createCloud();
        cloud.position.set(
            (Math.random() - 0.5) * 320,
            30 + Math.random() * 25,
            (Math.random() - 0.5) * 320
        );
        scene.add(cloud);
    }

    // ===== 鸟群 =====
    for (let i = 0; i < 6; i++) {
        const bird = createBird();
        bird.position.set(
            (Math.random() - 0.5) * 200,
            20 + Math.random() * 15,
            (Math.random() - 0.5) * 200
        );
        bird.userData.orbitSpeed = 0.2 + Math.random() * 0.3;
        bird.userData.orbitRadius = 30 + Math.random() * 40;
        bird.userData.orbitOffset = Math.random() * Math.PI * 2;
        scene.add(bird);
        world.flags.push(bird);
    }

    return world;
}

// ---- 中央广场：八角形大理石花纹 ----
function buildPlaza(scene) {
    const plazaGeo = new THREE.CircleGeometry(18, 48);
    const plazaMat = new THREE.MeshStandardMaterial({
        color: 0xe7e5e4, roughness: 0.4, metalness: 0.1
    });
    const plaza = new THREE.Mesh(plazaGeo, plazaMat);
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.y = 0.02;
    plaza.receiveShadow = true;
    scene.add(plaza);

    // 同心圆装饰环
    const rings = [
        { r1: 15, r2: 15.6, color: 0x78716c },
        { r1: 12, r2: 12.5, color: 0xd4a017 },
        { r1: 9, r2: 9.4, color: 0x78716c }
    ];
    rings.forEach(({ r1, r2, color }) => {
        const ring = new THREE.Mesh(
            new THREE.RingGeometry(r1, r2, 64),
            new THREE.MeshStandardMaterial({ color, roughness: 0.6 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.04;
        scene.add(ring);
    });

    // 花纹射线（八条）
    for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        const ray = new THREE.Mesh(
            new THREE.PlaneGeometry(0.4, 5),
            new THREE.MeshStandardMaterial({ color: 0xd4a017, roughness: 0.5 })
        );
        ray.rotation.x = -Math.PI / 2;
        ray.rotation.z = angle;
        ray.position.set(Math.cos(angle) * 13.5, 0.05, Math.sin(angle) * 13.5);
        scene.add(ray);
    }

    // 八个长椅
    for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const bench = createBench();
        bench.position.set(Math.cos(angle) * 16, 0, Math.sin(angle) * 16);
        bench.rotation.y = -angle + Math.PI / 2;
        scene.add(bench);
    }
}

// ---- 长椅 ----
function createBench() {
    const g = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.8 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x44403c, roughness: 0.4, metalness: 0.6 });

    // 坐板
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.6), woodMat);
    seat.position.y = 0.6;
    seat.castShadow = true;
    g.add(seat);
    // 靠背
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.8, 0.1), woodMat);
    back.position.set(0, 1.0, -0.25);
    g.add(back);
    // 支架
    for (let s of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.8, 0.5), metalMat);
        leg.position.set(s * 1.05, 0.3, 0);
        g.add(leg);
    }
    return g;
}

// ---- 路灯 ----
function createStreetLamp() {
    const g = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.3, metalness: 0.7 });
    // 底座
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 0.4, 12), poleMat);
    base.position.y = 0.2;
    g.add(base);
    // 主杆
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 5, 12), poleMat);
    pole.position.y = 2.9;
    pole.castShadow = true;
    g.add(pole);
    // 横臂
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 8), poleMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(0.5, 5.2, 0);
    g.add(arm);
    // 灯罩
    const lampHead = new THREE.Mesh(
        new THREE.SphereGeometry(0.35, 16, 12),
        new THREE.MeshStandardMaterial({
            color: 0xfef3c7, emissive: 0xfbbf24, emissiveIntensity: 0.6,
            roughness: 0.3
        })
    );
    lampHead.position.set(1, 5.1, 0);
    g.add(lampHead);
    // 点光源
    const light = new THREE.PointLight(0xfbbf24, 0.3, 10);
    light.position.set(1, 5, 0);
    g.add(light);
    return g;
}

// ---- 真实音乐喷泉 ----
function createFountain(world) {
    const group = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xc8c2b8, roughness: 0.6, metalness: 0.1 });
    const darkStoneMat = new THREE.MeshStandardMaterial({ color: 0x8b857a, roughness: 0.7 });
    const waterMat = new THREE.MeshPhysicalMaterial({
        color: 0x60d3f7, transparent: true, opacity: 0.55,
        roughness: 0.05, metalness: 0.0,
        transmission: 0.6, thickness: 0.5,
        clearcoat: 1.0, clearcoatRoughness: 0.05,
        ior: 1.33
    });
    const goldMat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.2,
        roughness: 0.3, metalness: 0.8
    });

    // 三层水池（从大到小）
    // 第一层：大水池
    const pool1Outer = new THREE.Mesh(
        new THREE.CylinderGeometry(8, 8.5, 1.2, 48),
        stoneMat
    );
    pool1Outer.position.y = 0.6;
    pool1Outer.receiveShadow = true;
    pool1Outer.castShadow = true;
    group.add(pool1Outer);

    // 内凹水面
    const pool1Water = new THREE.Mesh(
        new THREE.CylinderGeometry(7.5, 7.5, 0.4, 48),
        waterMat
    );
    pool1Water.position.y = 1.1;
    group.add(pool1Water);

    // 水池边缘装饰环
    const pool1Rim = new THREE.Mesh(
        new THREE.TorusGeometry(8, 0.25, 12, 48),
        darkStoneMat
    );
    pool1Rim.rotation.x = Math.PI / 2;
    pool1Rim.position.y = 1.2;
    group.add(pool1Rim);

    // 第二层支柱
    const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(1.2, 1.8, 1.5, 24),
        stoneMat
    );
    pedestal.position.y = 2;
    pedestal.castShadow = true;
    group.add(pedestal);

    // 第二层中盘
    const pool2 = new THREE.Mesh(
        new THREE.CylinderGeometry(3.5, 3, 0.5, 32),
        stoneMat
    );
    pool2.position.y = 2.9;
    pool2.castShadow = true;
    group.add(pool2);
    const pool2Water = new THREE.Mesh(
        new THREE.CylinderGeometry(3.2, 3.2, 0.2, 32),
        waterMat
    );
    pool2Water.position.y = 3.2;
    group.add(pool2Water);
    const pool2Rim = new THREE.Mesh(
        new THREE.TorusGeometry(3.5, 0.15, 10, 32),
        darkStoneMat
    );
    pool2Rim.rotation.x = Math.PI / 2;
    pool2Rim.position.y = 3.3;
    group.add(pool2Rim);

    // 第三层支柱
    const pillar2 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.6, 0.9, 1.2, 16),
        stoneMat
    );
    pillar2.position.y = 4;
    group.add(pillar2);

    // 顶层小盘
    const pool3 = new THREE.Mesh(
        new THREE.CylinderGeometry(1.5, 1.2, 0.4, 24),
        stoneMat
    );
    pool3.position.y = 4.8;
    group.add(pool3);
    const pool3Water = new THREE.Mesh(
        new THREE.CylinderGeometry(1.3, 1.3, 0.15, 24),
        waterMat
    );
    pool3Water.position.y = 5.05;
    group.add(pool3Water);

    // 顶部金色装饰
    const topPillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.3, 0.8, 12),
        goldMat
    );
    topPillar.position.y = 5.6;
    group.add(topPillar);

    const topBall = new THREE.Mesh(
        new THREE.SphereGeometry(0.5, 24, 16),
        goldMat
    );
    topBall.position.y = 6.4;
    group.add(topBall);

    // 金色装饰雕花（主水柱底座，8个花瓣）
    for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        const petal = new THREE.Mesh(
            new THREE.SphereGeometry(0.3, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
            goldMat
        );
        petal.position.set(Math.cos(angle) * 0.8, 6.9, Math.sin(angle) * 0.8);
        petal.rotation.x = Math.PI;
        group.add(petal);
    }

    // 主水柱（使用透明锥体+动态缩放）
    const mainWaterGeom = new THREE.CylinderGeometry(0.15, 0.5, 6, 12, 1, true);
    const mainWaterMat = new THREE.MeshStandardMaterial({
        color: 0xa8e6ff, transparent: true, opacity: 0.5,
        side: THREE.DoubleSide, emissive: 0x67e8f9, emissiveIntensity: 0.15
    });
    const mainWater = new THREE.Mesh(mainWaterGeom, mainWaterMat);
    mainWater.position.y = 10;
    group.add(mainWater);
    world.fountainWater = mainWater;

    // 喷泉灯光（彩色LED效果）
    const colorLights = [0xff69b4, 0x00ffff, 0xffff00, 0x00ff7f];
    colorLights.forEach((color, i) => {
        const angle = (i / colorLights.length) * Math.PI * 2;
        const pl = new THREE.PointLight(color, 0.8, 12);
        pl.position.set(Math.cos(angle) * 2, 3, Math.sin(angle) * 2);
        group.add(pl);
        world.fountainLights.push({ light: pl, color, phase: i });
    });
    // 底部环境光
    const bottomLight = new THREE.PointLight(0x4fc3f7, 0.6, 10);
    bottomLight.position.set(0, 1.5, 0);
    group.add(bottomLight);

    // 四周8个小喷嘴
    const nozzleMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.3, metalness: 0.8 });
    for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        const nozzle = new THREE.Mesh(
            new THREE.CylinderGeometry(0.15, 0.2, 0.4, 12),
            nozzleMat
        );
        nozzle.position.set(Math.cos(angle) * 5.5, 1.4, Math.sin(angle) * 5.5);
        nozzle.rotation.z = Math.cos(angle) * 0.3;
        nozzle.rotation.x = Math.sin(angle) * 0.3;
        group.add(nozzle);
    }

    // ===== 粒子系统：主水柱 =====
    const mainParticles = createParticleSystem(500, { x: 0, y: 7, z: 0 }, 'main');
    group.add(mainParticles.points);
    world.fountainParticles.push(mainParticles);

    // ===== 粒子系统：侧面8个小喷嘴 =====
    for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        const sideP = createParticleSystem(80, {
            x: Math.cos(angle) * 5.5,
            y: 1.6,
            z: Math.sin(angle) * 5.5
        }, 'side', angle);
        group.add(sideP.points);
        world.fountainParticles.push(sideP);
    }

    // ===== 顶层小盘粒子 =====
    const topP = createParticleSystem(120, { x: 0, y: 5.2, z: 0 }, 'top');
    group.add(topP.points);
    world.fountainParticles.push(topP);

    return group;
}

// ---- 粒子系统辅助 ----
function createParticleSystem(count, origin, type, sideAngle = 0) {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const velocities = [];
    for (let i = 0; i < count; i++) {
        positions[i * 3] = origin.x;
        positions[i * 3 + 1] = origin.y;
        positions[i * 3 + 2] = origin.z;
        colors[i * 3] = 0.5 + Math.random() * 0.5;
        colors[i * 3 + 1] = 0.8 + Math.random() * 0.2;
        colors[i * 3 + 2] = 1.0;

        let vx = 0, vy = 0, vz = 0;
        if (type === 'main') {
            vx = (Math.random() - 0.5) * 0.1;
            vy = 0.45 + Math.random() * 0.25;
            vz = (Math.random() - 0.5) * 0.1;
        } else if (type === 'side') {
            const spread = 0.12;
            vx = Math.cos(sideAngle) * (0.25 + Math.random() * 0.15) + (Math.random() - 0.5) * spread;
            vy = 0.28 + Math.random() * 0.15;
            vz = Math.sin(sideAngle) * (0.25 + Math.random() * 0.15) + (Math.random() - 0.5) * spread;
        } else { // top
            const a = Math.random() * Math.PI * 2;
            const speed = 0.1 + Math.random() * 0.12;
            vx = Math.cos(a) * speed;
            vy = 0.2 + Math.random() * 0.1;
            vz = Math.sin(a) * speed;
        }
        velocities.push({ vx, vy, vz, origin: { ...origin }, life: Math.random() });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
        size: 0.18,
        transparent: true,
        opacity: 0.9,
        vertexColors: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true
    });
    const points = new THREE.Points(geo, mat);
    points.userData.velocities = velocities;
    points.userData.type = type;
    return { points, velocities };
}

// ============ 场馆建筑：按动物栖息地"差异化"建造（写实风） ============
// 通用入口：根据 venueData.id 分发到对应的建筑构造器
function createVenue(venueData) {
    const group = new THREE.Group();
    group.position.set(venueData.position.x, 0, venueData.position.z);
    group.userData.venueData = venueData;

    // 调用对应的特化建筑构造器
    let architecture;
    switch (venueData.id) {
        case 'lion':     architecture = buildLionVenue(); break;     // 非洲泥土堡（茅草屋顶）
        case 'elephant': architecture = buildElephantVenue(); break; // 缅式列柱石殿
        case 'zebra':    architecture = buildZebraVenue(); break;    // 木梁仓库 + 黑白条纹
        case 'panda':    architecture = buildPandaVenue(); break;    // 川西民居（白墙青瓦）
        case 'penguin':  architecture = buildPenguinVenue(); break;  // 极地科考站圆顶
        case 'monkey':   architecture = buildMonkeyVenue(); break;   // 雨林高脚树屋
        default:         architecture = buildGenericVenue(venueData);
    }
    group.add(architecture);

    // ============ 通用元素：招牌、地面光圈、生态围栏 ============
    addVenueCommons(group, venueData);
    return group;
}

// ---- 通用元素（招牌 / 地面光圈 / 木栅栏 / 装饰）----
function addVenueCommons(group, venueData) {
    const darkWoodMat = new THREE.MeshStandardMaterial({
        color: 0x4a2c1a, roughness: 0.85, metalness: 0.02
    });

    // 围栏（粗木桩，跳过入口方向）
    const fenceRadius = 9.5;
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.95 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x5a3a1c, roughness: 0.9 });
    const postCount = 24;
    const postPositions = [];
    for (let i = 0; i < postCount; i++) {
        const angle = (i / postCount) * Math.PI * 2;
        // 跳过入口方向（朝向喷泉那一侧）
        if (angle > Math.PI * 0.30 && angle < Math.PI * 0.70) continue;
        const cx = Math.cos(angle) * fenceRadius;
        const cz = Math.sin(angle) * fenceRadius;
        const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.13, 0.18, 1.5, 8),
            fenceMat
        );
        post.position.set(cx, 0.75, cz);
        post.castShadow = true;
        group.add(post);
        postPositions.push({ x: cx, z: cz, angle });
    }
    // 横向围栏木条（连接相邻木桩，做出真实围栏感）
    for (let i = 0; i < postPositions.length - 1; i++) {
        const a = postPositions[i], b = postPositions[i + 1];
        const dx = b.x - a.x, dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len > 3) continue; // 跳过断点（入口附近）
        for (const yOff of [0.45, 1.05]) {
            const rail = new THREE.Mesh(
                new THREE.BoxGeometry(len, 0.08, 0.06),
                railMat
            );
            rail.position.set((a.x + b.x) / 2, yOff, (a.z + b.z) / 2);
            rail.rotation.y = Math.atan2(dx, dz) - Math.PI / 2;
            group.add(rail);
        }
    }

    // 招牌（左侧）：木牌 + 支柱 + 顶盖
    const signPost = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.15, 3, 8),
        darkWoodMat
    );
    signPost.position.set(6, 1.5, 2);
    signPost.castShadow = true;
    group.add(signPost);
    const signBoard = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 1.4, 0.15),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7 })
    );
    signBoard.position.set(7.5, 2.5, 2);
    signBoard.castShadow = true;
    group.add(signBoard);
    // 招牌纹理
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 220;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 220);
    grad.addColorStop(0, '#fef3c7');
    grad.addColorStop(1, '#fde68a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 220);
    // 木纹
    ctx.strokeStyle = 'rgba(120, 53, 15, 0.15)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 18; i++) {
        ctx.beginPath();
        ctx.moveTo(0, i * 14 + 4);
        ctx.bezierCurveTo(170, i * 14 + 8, 340, i * 14, 512, i * 14 + 6);
        ctx.stroke();
    }
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 204);
    ctx.font = '130px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(venueData.icon, 110, 110);
    ctx.fillStyle = '#78350f';
    ctx.font = 'bold 56px sans-serif';
    ctx.fillText(venueData.name, 310, 95);
    ctx.fillStyle = '#b45309';
    ctx.font = '28px sans-serif';
    ctx.fillText(venueData.subtitle, 310, 155);
    const signTex = new THREE.CanvasTexture(canvas);
    signBoard.material = new THREE.MeshBasicMaterial({ map: signTex });
    const signTop = new THREE.Mesh(
        new THREE.BoxGeometry(3.6, 0.3, 0.3),
        darkWoodMat
    );
    signTop.position.set(7.5, 3.3, 2);
    group.add(signTop);

    // 地面场馆标识圈（淡化）
    const floorMarker = new THREE.Mesh(
        new THREE.CircleGeometry(9, 32),
        new THREE.MeshStandardMaterial({ color: venueData.color, transparent: true, opacity: 0.15 })
    );
    floorMarker.rotation.x = -Math.PI / 2;
    floorMarker.position.y = 0.05;
    group.add(floorMarker);

    // 发光环（用于高亮目标场馆）
    const glow = new THREE.Mesh(
        new THREE.RingGeometry(8.7, 9.3, 48),
        new THREE.MeshBasicMaterial({ color: venueData.color, transparent: true, opacity: 0.5 })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.08;
    group.add(glow);
    group.userData.glow = glow;
}

// 兜底：若没有特化建筑则使用旧式飞檐（仅占位）
function buildGenericVenue(venueData) {
    const grp = new THREE.Group();
    const buildingMat = new THREE.MeshStandardMaterial({
        color: venueData.buildingColor, roughness: 0.65, metalness: 0.08
    });
    const stoneBaseMat = new THREE.MeshStandardMaterial({
        color: 0x9a948c, roughness: 0.85, metalness: 0.05
    });
    const roofMat = new THREE.MeshStandardMaterial({
        color: 0x7c2020, roughness: 0.55, metalness: 0.1
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
        color: 0x4a2c1a, roughness: 0.7, metalness: 0.05
    });
    const windowMat = new THREE.MeshStandardMaterial({
        color: 0x93c5fd, emissive: 0x60a5fa, emissiveIntensity: 0.35,
        transparent: true, opacity: 0.85, metalness: 0.7, roughness: 0.15
    });

    // 兜底建筑（正常不会触发，6 个 id 都有特化构造器）
    const placeholder = new THREE.Mesh(
        new THREE.BoxGeometry(7, 4.2, 7),
        buildingMat
    );
    placeholder.position.set(0, 2.7, -4);
    placeholder.castShadow = true;
    placeholder.receiveShadow = true;
    grp.add(placeholder);
    // 防止 unused 报错
    void stoneBaseMat; void roofMat; void darkWoodMat; void windowMat;
    return grp;
}

// ============ 共用：石质台阶（梯形 3 级） ============
function makeStoneSteps(grp, mat, width = 3, depthOffset = 1) {
    for (let i = 0; i < 3; i++) {
        const step = new THREE.Mesh(
            new THREE.BoxGeometry(width + i * 0.4, 0.2, 0.5),
            mat
        );
        step.position.set(0, 0.1 + i * 0.2, depthOffset + i * 0.5);
        step.receiveShadow = true;
        step.castShadow = true;
        grp.add(step);
    }
}

// ============ 🦁 狮子馆 · 非洲草原泥土堡（茅草披檐） ============
function buildLionVenue() {
    const grp = new THREE.Group();
    // 泥土砖墙：偏暖的赤陶色，粗糙
    const adobeMat = new THREE.MeshStandardMaterial({ color: 0xc97f45, roughness: 0.95, metalness: 0 });
    const adobeDarker = new THREE.MeshStandardMaterial({ color: 0x9a5a30, roughness: 0.95 });
    const thatchMat = new THREE.MeshStandardMaterial({ color: 0xc7a557, roughness: 1.0, flatShading: true });
    const thatchDark = new THREE.MeshStandardMaterial({ color: 0x8a7438, roughness: 1.0, flatShading: true });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x4a2c1a, roughness: 0.9 });

    // 底座：略带不规则的泥土平台
    const base = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.4, 8.4), adobeDarker);
    base.position.set(0, 0.2, -4); base.receiveShadow = true; grp.add(base);

    // 主体堡垒（圆筒形泥屋更接近非洲传统建筑）
    const main = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.9, 4.0, 24), adobeMat);
    main.position.set(0, 2.4, -4); main.castShadow = true; main.receiveShadow = true; grp.add(main);

    // 墙身的泥土砌缝（一圈水平凹槽）
    for (const y of [1.3, 2.4, 3.5]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(3.7, 0.08, 6, 36), adobeDarker);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, y, -4);
        grp.add(ring);
    }

    // 茅草锥形顶（多层，错落有致）
    const thatch1 = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.6, 24), thatchMat);
    thatch1.position.set(0, 5.7, -4); thatch1.castShadow = true; grp.add(thatch1);
    const thatch2 = new THREE.Mesh(new THREE.ConeGeometry(4.2, 0.6, 24), thatchDark);
    thatch2.position.set(0, 4.4, -4); grp.add(thatch2);
    // 屋顶的木结构尖刺（非洲茅屋顶常有）
    const topStick = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.0, 6), woodMat);
    topStick.position.set(0, 7.5, -4); grp.add(topStick);

    // 圆拱大门（矩形 + 上方半圆）
    const doorH = 2.6;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.6, doorH, 0.25), woodMat);
    door.position.set(0, doorH / 2 + 0.4, -0.45); grp.add(door);
    const doorTop = new THREE.Mesh(
        new THREE.CylinderGeometry(0.8, 0.8, 0.25, 18, 1, false, 0, Math.PI),
        woodMat
    );
    doorTop.rotation.x = Math.PI / 2;
    doorTop.rotation.z = Math.PI;
    doorTop.position.set(0, doorH + 0.4, -0.45);
    grp.add(doorTop);
    // 木板纹（横档）
    for (const py of [1.0, 1.8, 2.6]) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.03), adobeDarker);
        plank.position.set(0, py, -0.32); grp.add(plank);
    }

    // 大门两旁的小窗（简陋方孔）
    for (const sx of [-1.6, 1.6]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.3), woodMat);
        win.position.set(sx, 2.6, -0.6); grp.add(win);
    }

    // 入口前的石阶 + 两根象征性图腾柱
    makeStoneSteps(grp, adobeDarker, 2.6, 0.8);
    for (const sx of [-2.4, 2.4]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.4, 8), woodMat);
        pole.position.set(sx, 1.7, 1.5); pole.castShadow = true; grp.add(pole);
        // 图腾顶部刻痕
        const carve = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), thatchDark);
        carve.position.set(sx, 3.5, 1.5); grp.add(carve);
        // 串挂的小物（叶饰）
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.4, 6), thatchMat);
        leaf.position.set(sx, 3.0, 1.55); grp.add(leaf);
    }

    // 围栏外环境：金黄草地 + 几块裸露的岩石（非洲草原意象）
    for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.4;
        const r = 7.5 + Math.random() * 1.2;
        const rock = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.4 + Math.random() * 0.5, 0),
            new THREE.MeshStandardMaterial({ color: 0x8b7d6b, roughness: 1, flatShading: true })
        );
        rock.position.set(Math.cos(a) * r, 0.3, Math.sin(a) * r - 4);
        rock.rotation.set(Math.random(), Math.random(), Math.random());
        rock.castShadow = true; grp.add(rock);
    }
    // 一棵伞形相思树（非洲特征植物）
    {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 2.6, 8), woodMat);
        trunk.position.set(-6, 1.3, -7); trunk.castShadow = true; grp.add(trunk);
        const canopy = new THREE.Mesh(
            new THREE.SphereGeometry(1.6, 16, 8),
            new THREE.MeshStandardMaterial({ color: 0x556b2f, roughness: 1, flatShading: true })
        );
        canopy.scale.set(1, 0.35, 1);
        canopy.position.set(-6, 3.0, -7); canopy.castShadow = true; grp.add(canopy);
    }
    return grp;
}

// ============ 🐘 大象馆 · 缅式列柱石殿 ============
function buildElephantVenue() {
    const grp = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xb8b0a4, roughness: 0.85, metalness: 0.05 });
    const stoneDark = new THREE.MeshStandardMaterial({ color: 0x8b8276, roughness: 0.9 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4a017, metalness: 0.5, roughness: 0.45 });
    const carpetMat = new THREE.MeshStandardMaterial({ color: 0x8b1a1a, roughness: 0.9 });

    // 三级石质底座（递进形）
    for (let i = 0; i < 3; i++) {
        const w = 9 - i * 0.8;
        const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.45, w), i % 2 ? stoneDark : stoneMat);
        base.position.set(0, 0.225 + i * 0.45, -4);
        base.receiveShadow = true; base.castShadow = true; grp.add(base);
    }

    // 主殿身（柱廊围绕的中央长方体）
    const cella = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.6, 5.2), stoneMat);
    cella.position.set(0, 3.15, -4); cella.castShadow = true; cella.receiveShadow = true; grp.add(cella);

    // 一圈石柱（前后各 4 根，每边 4 根，共 12 根，跳过门口位置）
    const colPositions = [
        [-3.2, -0.5], [-1.0, -0.5], [1.0, -0.5], [3.2, -0.5],   // 前排（中间留门）
        [-3.2, -7.5], [-1.0, -7.5], [1.0, -7.5], [3.2, -7.5],   // 后排
        [-3.2, -3.0], [-3.2, -5.5],                              // 左排
        [3.2, -3.0],  [3.2, -5.5]                                // 右排
    ];
    for (const [px, pz] of colPositions) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 4.2, 14), stoneMat);
        col.position.set(px, 2.45, pz); col.castShadow = true; grp.add(col);
        // 柱头
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.3, 0.9), stoneDark);
        cap.position.set(px, 4.7, pz); grp.add(cap);
        // 柱础
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.25, 0.9), stoneDark);
        base.position.set(px, 0.45, pz); grp.add(base);
    }

    // 阶梯式金顶（4 层缩进，模仿仰光大金塔风格）
    const tiers = [{ s: 5.6, h: 0.4 }, { s: 4.8, h: 0.4 }, { s: 3.8, h: 0.4 }, { s: 2.8, h: 0.4 }];
    let yCur = 5.0;
    for (const t of tiers) {
        const tier = new THREE.Mesh(new THREE.BoxGeometry(t.s, t.h, t.s), goldMat);
        tier.position.set(0, yCur + t.h / 2, -4); tier.castShadow = true; grp.add(tier);
        yCur += t.h;
    }
    // 顶上的金色尖塔
    const stupa = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.8, 16), goldMat);
    stupa.position.set(0, yCur + 0.9, -4); grp.add(stupa);
    const finialBall = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), goldMat);
    finialBall.position.set(0, yCur + 1.95, -4); grp.add(finialBall);

    // 门口红毯
    const carpet = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.04, 4), carpetMat);
    carpet.position.set(0, 0.04, 1.8); carpet.receiveShadow = true; grp.add(carpet);
    // 门洞（深色矩形示意）
    const doorway = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 2.4, 0.2),
        new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 1 })
    );
    doorway.position.set(0, 1.75, -1.0); grp.add(doorway);
    // 门口两侧大象石雕（小型）
    for (const sx of [-1.6, 1.6]) {
        const ele = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 1.0), stoneDark);
        body.position.y = 0.7; ele.add(body);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.55), stoneDark);
        head.position.set(0, 0.85, 0.55); ele.add(head);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.6, 8), stoneDark);
        trunk.position.set(0, 0.55, 0.85); trunk.rotation.x = Math.PI / 4; ele.add(trunk);
        for (const lx of [-0.22, 0.22]) for (const lz of [0.3, -0.3]) {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.5, 6), stoneDark);
            leg.position.set(lx, 0.25, lz); ele.add(leg);
        }
        ele.position.set(sx, 0, 0.6);
        ele.scale.set(0.9, 0.9, 0.9);
        grp.add(ele);
    }

    return grp;
}

// ============ 🦓 斑马馆 · 草原木梁仓库（黑白条纹） ============
function buildZebraVenue() {
    const grp = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf3f0e7, roughness: 0.9 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.85 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.85 });
    const woodDark = new THREE.MeshStandardMaterial({ color: 0x4a2c1a, roughness: 0.85 });
    const tinRoofMat = new THREE.MeshStandardMaterial({ color: 0x607080, roughness: 0.5, metalness: 0.4 });

    // 矩形草原仓库主体
    const main = new THREE.Mesh(new THREE.BoxGeometry(7.4, 3.6, 6.4), wallMat);
    main.position.set(0, 2.0, -4); main.castShadow = true; main.receiveShadow = true; grp.add(main);

    // 黑色斑马条纹（前墙若干条）
    for (let i = 0; i < 6; i++) {
        const x = -3 + i * 1.2 + (Math.random() - 0.5) * 0.2;
        const w = 0.35 + Math.random() * 0.25;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(w, 3.4, 0.05), stripeMat);
        stripe.position.set(x, 2.0, -0.79); grp.add(stripe);
    }
    // 侧墙条纹
    for (const sx of [-3.71, 3.71]) {
        for (let i = 0; i < 5; i++) {
            const z = -7 + i * 1.3;
            const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 3.4, 0.4 + Math.random() * 0.2), stripeMat);
            stripe.position.set(sx, 2.0, z); grp.add(stripe);
        }
    }

    // 双坡铁皮屋顶
    const roofL = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.15, 6.8), tinRoofMat);
    roofL.position.set(-1.6, 4.4, -4); roofL.rotation.z = Math.PI / 7; roofL.castShadow = true; grp.add(roofL);
    const roofR = roofL.clone();
    roofR.position.set(1.6, 4.4, -4); roofR.rotation.z = -Math.PI / 7; grp.add(roofR);
    // 屋脊
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 7), woodDark);
    ridge.position.set(0, 5.05, -4); grp.add(ridge);

    // 木梁外架（仓库特征）
    for (const sx of [-3.7, 3.7]) {
        // X 形支撑
        const beam1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.2, 0.18), woodMat);
        beam1.position.set(sx, 2.0, -1.6); beam1.rotation.z = 0.3; grp.add(beam1);
        const beam2 = beam1.clone();
        beam2.rotation.z = -0.3; beam2.position.z = -6.4; grp.add(beam2);
    }

    // 木门（双扇大滑门）
    for (const sx of [-0.9, 0.9]) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.6, 0.15), woodMat);
        door.position.set(sx, 1.5, -0.7); grp.add(door);
        // 门上斜纹
        const diag = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.04), woodDark);
        diag.position.set(sx, 1.5, -0.62); diag.rotation.z = sx > 0 ? -0.5 : 0.5; grp.add(diag);
    }
    // 滑门轨道
    const rail = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.12, 0.18), woodDark);
    rail.position.set(0, 2.95, -0.65); grp.add(rail);

    // 入口前石阶（短）
    const step = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 0.6), woodDark);
    step.position.set(0, 0.09, 0.5); step.receiveShadow = true; grp.add(step);

    // 草原干草堆
    for (const [px, pz] of [[-5, -7.5], [5.5, -8]]) {
        const hay = new THREE.Mesh(
            new THREE.CylinderGeometry(0.7, 0.85, 1.0, 12),
            new THREE.MeshStandardMaterial({ color: 0xd4b157, roughness: 1, flatShading: true })
        );
        hay.position.set(px, 0.5, pz); hay.castShadow = true; grp.add(hay);
    }
    return grp;
}

// ============ 🐼 熊猫馆 · 川西民居（白墙青瓦 + 月洞门 + 翠竹） ============
function buildPandaVenue() {
    const grp = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf5f1e8, roughness: 0.9 });
    const tileMat = new THREE.MeshStandardMaterial({ color: 0x36454f, roughness: 0.7, metalness: 0.05 });
    const tileDark = new THREE.MeshStandardMaterial({ color: 0x222a30, roughness: 0.7 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x4a2c1a, roughness: 0.85 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8b8276, roughness: 0.9 });

    // 石质台基
    const base = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.5, 7.6), stoneMat);
    base.position.set(0, 0.25, -4); base.receiveShadow = true; grp.add(base);

    // 白墙主体（川西风：白墙 + 木质露梁）
    const main = new THREE.Mesh(new THREE.BoxGeometry(7.6, 3.6, 6.4), wallMat);
    main.position.set(0, 2.3, -4); main.castShadow = true; main.receiveShadow = true; grp.add(main);

    // 上下木腰线
    const trimTop = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.18, 6.6), woodMat);
    trimTop.position.set(0, 4.0, -4); grp.add(trimTop);
    const trimBot = new THREE.Mesh(new THREE.BoxGeometry(7.7, 0.15, 6.5), woodMat);
    trimBot.position.set(0, 0.6, -4); grp.add(trimBot);

    // 露明木梁（横向 3 根）
    for (const py of [1.6, 2.6]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(7.7, 0.15, 0.18), woodMat);
        beam.position.set(0, py, -0.78); grp.add(beam);
    }

    // 悬山式青瓦屋顶（双坡 + 飞翘檐角）
    const roofL = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.18, 7.4), tileMat);
    roofL.position.set(-1.85, 4.95, -4); roofL.rotation.z = Math.PI / 6; roofL.castShadow = true; grp.add(roofL);
    const roofR = roofL.clone();
    roofR.position.set(1.85, 4.95, -4); roofR.rotation.z = -Math.PI / 6; grp.add(roofR);
    // 屋脊压瓦
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 7.8), tileDark);
    ridge.position.set(0, 6.18, -4); grp.add(ridge);
    // 飞翘檐角（4 个）
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.6, 6), tileDark);
        tip.position.set(sx * 4.2, 4.45, -4 + sz * 3.6);
        tip.rotation.z = sx * 0.4;
        tip.rotation.x = -sz * 0.3;
        grp.add(tip);
    }
    // 瓦垄（横向纹理）
    for (let i = 0; i < 8; i++) {
        const z = -7.5 + i * 1.0;
        const tile = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.06, 0.08), tileDark);
        tile.position.set(0, 5.2 + Math.cos(0) * 0.01, z);
        // 调整到屋顶斜面位置
        tile.position.y = 5.6;
        grp.add(tile);
    }

    // 月洞门（圆形入口） —— 用 RingGeometry 做门框
    const moonFrame = new THREE.Mesh(
        new THREE.TorusGeometry(1.1, 0.18, 12, 32),
        woodMat
    );
    moonFrame.position.set(0, 1.8, -0.78); grp.add(moonFrame);
    // 门洞内的深色"门内"
    const inside = new THREE.Mesh(
        new THREE.CircleGeometry(1.05, 32),
        new THREE.MeshStandardMaterial({ color: 0x1a0e08, roughness: 1 })
    );
    inside.position.set(0, 1.8, -0.77); grp.add(inside);
    // 门口石板路
    const path = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 2.4), stoneMat);
    path.position.set(0, 0.55, 0.7); grp.add(path);

    // 院前一对石灯笼
    for (const sx of [-2.4, 2.4]) {
        const lantBase = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.32, 0.45, 8), stoneMat);
        lantBase.position.set(sx, 0.72, 1.3); grp.add(lantBase);
        const lantBody = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), stoneMat);
        lantBody.position.set(sx, 1.2, 1.3); grp.add(lantBody);
        const lantRoof = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.3, 4), tileDark);
        lantRoof.rotation.y = Math.PI / 4;
        lantRoof.position.set(sx, 1.6, 1.3); grp.add(lantRoof);
    }

    // 翠竹丛（馆侧）
    function makeBamboo(x, z, h = 3.5) {
        const bambooMat = new THREE.MeshStandardMaterial({ color: 0x4a8540, roughness: 0.9 });
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, h, 8), bambooMat);
        stalk.position.set(x, h / 2, z); stalk.castShadow = true; grp.add(stalk);
        // 节点
        for (let i = 1; i < 5; i++) {
            const node = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 4, 8), bambooMat);
            node.rotation.x = Math.PI / 2;
            node.position.set(x, (h / 5) * i, z); grp.add(node);
        }
        // 叶子（顶端）
        for (let i = 0; i < 5; i++) {
            const leaf = new THREE.Mesh(
                new THREE.ConeGeometry(0.08, 0.5, 4),
                new THREE.MeshStandardMaterial({ color: 0x6ab04c, flatShading: true })
            );
            const a = (i / 5) * Math.PI * 2;
            leaf.position.set(x + Math.cos(a) * 0.18, h - 0.1 - i * 0.08, z + Math.sin(a) * 0.18);
            leaf.rotation.z = a; leaf.rotation.x = Math.PI / 2.5;
            grp.add(leaf);
        }
    }
    for (let i = 0; i < 14; i++) {
        const a = i / 14 * Math.PI * 2;
        if (a > Math.PI * 0.3 && a < Math.PI * 0.7) continue;
        const r = 5.8 + Math.random() * 1.2;
        makeBamboo(Math.cos(a) * r, Math.sin(a) * r - 4, 2.8 + Math.random() * 1.5);
    }
    return grp;
}

// ============ 🐧 企鹅馆 · 极地科考站（圆顶冰白 + 玻璃幕墙） ============
function buildPenguinVenue() {
    const grp = new THREE.Group();
    const iceMat = new THREE.MeshStandardMaterial({
        color: 0xeaf6ff, roughness: 0.35, metalness: 0.15,
        transparent: true, opacity: 0.95
    });
    const iceCore = new THREE.MeshStandardMaterial({ color: 0xc8e0ee, roughness: 0.6 });
    const glassMat = new THREE.MeshStandardMaterial({
        color: 0x60a5fa, emissive: 0x3b82f6, emissiveIntensity: 0.25,
        transparent: true, opacity: 0.6, metalness: 0.6, roughness: 0.1
    });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xc0c8d0, metalness: 0.85, roughness: 0.3 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });

    // 圆形混凝土地基（雪白）
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 0.4, 32), snowMat);
    pad.position.set(0, 0.2, -4); pad.receiveShadow = true; grp.add(pad);

    // 圆筒形主舱
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.8, 3.2, 32), iceMat);
    drum.position.set(0, 2.0, -4); drum.castShadow = true; drum.receiveShadow = true; grp.add(drum);

    // 玻璃环带（一圈观察窗）
    const ringWindow = new THREE.Mesh(
        new THREE.CylinderGeometry(3.83, 3.83, 1.0, 32, 1, true),
        glassMat
    );
    ringWindow.position.set(0, 2.6, -4); grp.add(ringWindow);
    // 玻璃间的金属分隔
    for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.05, 0.1), metalMat);
        bar.position.set(Math.cos(a) * 3.85, 2.6, Math.sin(a) * 3.85 - 4);
        bar.rotation.y = -a;
        grp.add(bar);
    }
    // 顶部环形装饰条
    const topBand = new THREE.Mesh(new THREE.TorusGeometry(3.85, 0.13, 8, 36), metalMat);
    topBand.rotation.x = Math.PI / 2;
    topBand.position.set(0, 3.6, -4); grp.add(topBand);
    const botBand = topBand.clone();
    botBand.position.y = 0.45; grp.add(botBand);

    // 半球形圆顶
    const dome = new THREE.Mesh(
        new THREE.SphereGeometry(3.8, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
        iceCore
    );
    dome.position.set(0, 3.6, -4); dome.castShadow = true; grp.add(dome);
    // 圆顶顶端的科考小天线
    const antBase = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.4, 8), metalMat);
    antBase.position.set(0, 7.5, -4); grp.add(antBase);
    const antRod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.8, 6), metalMat);
    antRod.position.set(0, 8.6, -4); grp.add(antRod);
    const antBall = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8),
        new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff3b30, emissiveIntensity: 0.6 }));
    antBall.position.set(0, 9.6, -4); grp.add(antBall);

    // 主入口"气闸舱"（一个延伸的小圆筒）
    const airlock = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 1.6, 16), iceMat);
    airlock.rotation.x = Math.PI / 2;
    airlock.position.set(0, 1.5, -0.3); grp.add(airlock);
    const airlockEnd = new THREE.Mesh(new THREE.CircleGeometry(1.0, 16), glassMat);
    airlockEnd.position.set(0, 1.5, 0.5);
    grp.add(airlockEnd);
    // 气闸圆门
    const hatch = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.1, 8, 24), metalMat);
    hatch.position.set(0, 1.5, 0.51); grp.add(hatch);
    const hatchHandle = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.05, 6, 16), metalMat);
    hatchHandle.position.set(0, 1.5, 0.55); grp.add(hatchHandle);

    // 周边雪堆
    for (let i = 0; i < 10; i++) {
        const a = i / 10 * Math.PI * 2;
        if (a > Math.PI * 0.3 && a < Math.PI * 0.7) continue;
        const r = 5.5 + Math.random() * 1.5;
        const snow = new THREE.Mesh(new THREE.SphereGeometry(0.5 + Math.random() * 0.4, 10, 6), snowMat);
        snow.scale.set(1.2, 0.5, 1.2);
        snow.position.set(Math.cos(a) * r, 0.25, Math.sin(a) * r - 4);
        grp.add(snow);
    }
    // 浮冰块（蓝白色）
    for (let i = 0; i < 4; i++) {
        const a = i / 4 * Math.PI * 2 + 0.5;
        const r = 7.8;
        const ice = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 1.0), iceCore);
        ice.position.set(Math.cos(a) * r, 0.25, Math.sin(a) * r - 4);
        ice.rotation.y = Math.random() * Math.PI;
        grp.add(ice);
    }
    return grp;
}

// ============ 🐵 猴子馆 · 雨林高脚树屋（茅草+绳网+蕉叶） ============
function buildMonkeyVenue() {
    const grp = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.9 });
    const woodDark = new THREE.MeshStandardMaterial({ color: 0x5a3820, roughness: 0.9 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xa07c5a, roughness: 0.9 });
    const thatchMat = new THREE.MeshStandardMaterial({ color: 0xc7a557, roughness: 1, flatShading: true });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.85, flatShading: true });
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0xc9a36a, roughness: 1 });

    // 4 根高脚柱（树干式）
    const stiltY = 1.5;
    const stiltPos = [[-2.6, -1.4], [2.6, -1.4], [-2.6, -6.6], [2.6, -6.6]];
    for (const [px, pz] of stiltPos) {
        const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, stiltY * 2, 10), woodMat);
        stilt.position.set(px, stiltY, pz); stilt.castShadow = true; grp.add(stilt);
        // 树根
        const root = new THREE.Mesh(new THREE.ConeGeometry(0.6, 0.4, 8), woodDark);
        root.position.set(px, 0.2, pz); grp.add(root);
    }
    // 平台地板
    const platform = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.4, 6.0), woodDark);
    platform.position.set(0, 3.0, -4); platform.receiveShadow = true; platform.castShadow = true; grp.add(platform);
    // 木板纹（横向）
    for (let i = 0; i < 5; i++) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.05, 0.04), woodMat);
        plank.position.set(0, 3.21, -1.2 - i * 1.1); grp.add(plank);
    }

    // 上层木屋墙
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.6, 5.2), wallMat);
    cabin.position.set(0, 4.5, -4); cabin.castShadow = true; cabin.receiveShadow = true; grp.add(cabin);
    // 圆木墙板（横纹）
    for (let i = 0; i < 5; i++) {
        const log = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 0.18, 5.6, 8),
            woodMat
        );
        log.rotation.z = Math.PI / 2;
        log.position.set(0, 3.5 + i * 0.5, -1.45);
        grp.add(log);
    }

    // 茅草屋顶（双坡 + 蓬松）
    const roofL = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.3, 6.0), thatchMat);
    roofL.position.set(-1.4, 6.4, -4); roofL.rotation.z = Math.PI / 5; roofL.castShadow = true; grp.add(roofL);
    const roofR = roofL.clone();
    roofR.position.set(1.4, 6.4, -4); roofR.rotation.z = -Math.PI / 5; grp.add(roofR);
    // 茅草屋脊
    for (let i = 0; i < 5; i++) {
        const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 5), thatchMat);
        tuft.position.set(0, 7.2, -6.5 + i * 1.2);
        tuft.rotation.x = Math.PI;
        grp.add(tuft);
    }

    // 木梯（从地面到平台）
    const ladderY1 = 0.05, ladderY2 = 3.0;
    for (const sx of [-0.5, 0.5]) {
        const beam = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.06, 3.2, 8),
            woodMat
        );
        beam.position.set(sx, (ladderY1 + ladderY2) / 2, 0.6);
        beam.rotation.x = Math.PI * 0.04;
        grp.add(beam);
    }
    for (let i = 0; i < 6; i++) {
        const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.0, 6), woodMat);
        rung.rotation.z = Math.PI / 2;
        rung.position.set(0, 0.3 + i * 0.5, 0.6 - i * 0.05);
        grp.add(rung);
    }

    // 攀爬绳（垂落几条粗绳）
    for (const sx of [-2.6, 2.6, 0]) {
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 4.0, 6), ropeMat);
        rope.position.set(sx, 5.0, -7.2); grp.add(rope);
    }
    // 平台栏杆
    for (const ang of [0, Math.PI]) {
        for (let i = -2; i <= 2; i++) {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 6), woodMat);
            const x = Math.cos(ang) * 2.9 + (Math.sin(ang) === 0 ? i * 1.4 : 0);
            const z = Math.sin(ang) * 2.9 - 4 + (Math.sin(ang) !== 0 ? i * 1.0 : 0);
            // 简化：仅添加左右栏杆
            if (Math.abs(ang) < 0.01 && Math.abs(i) > 0) {
                post.position.set(i * 1.4, 3.6, -1.2);
                grp.add(post);
            }
        }
    }
    // 大蕉叶环境装饰
    function makeBananaLeaf(x, z, ry = 0) {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 1.4, 6), woodMat);
        stem.position.set(x, 0.7, z); grp.add(stem);
        for (let i = 0; i < 5; i++) {
            const leaf = new THREE.Mesh(
                new THREE.SphereGeometry(0.6, 12, 6, 0, Math.PI),
                leafMat
            );
            leaf.scale.set(1.2, 0.15, 0.5);
            const a = ry + (i / 5) * Math.PI * 2;
            leaf.position.set(x + Math.cos(a) * 0.2, 1.4 + i * 0.05, z + Math.sin(a) * 0.2);
            leaf.rotation.y = a;
            leaf.rotation.z = -0.4;
            grp.add(leaf);
        }
    }
    makeBananaLeaf(-6.0, -7.0, 0.3);
    makeBananaLeaf(5.5, -7.5, 1.1);
    makeBananaLeaf(-7.0, -1.5, 2.2);

    // 馆侧的小猴形雕像（暗示主题）
    const statueBase = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.35, 12),
        new THREE.MeshStandardMaterial({ color: 0x8b8276, roughness: 0.9 }));
    statueBase.position.set(5.5, 0.18, 1); grp.add(statueBase);
    return grp;
}


// ---- 动物构建总入口 ----
// 每个场馆放置多只真实物种动物，分布在围栏内部展示区（x∈[-7,7], z∈[1,8]）
// 通过 朝向/缩放/位置 让群体显得自然、不重复
function createAnimal(v) {
    const group = new THREE.Group();
    const id = v.id;

    // 每个场馆只放置同一种动物，通过年龄/性别变体丰富展示
    // builder = 模型函数，scale = 体型倍率，pos = 展示区局部坐标，rotY = 朝向
    let roster = [];
    if (id === 'lion') {
        // 狮群：1 雄狮 + 2 母狮 + 2 幼狮
        roster = [
            { fn: buildLion, pos: [ 1.5, 4.0], rotY: -0.3, scale: 1.0 },                        // 雄狮（鬃毛大）
            { fn: buildLion, pos: [-3.5, 5.5], rotY:  0.6, scale: 0.85, noMane: true,
              furColor: 0xc09060, bellyColor: 0xddc090 },                                       // 母狮 1
            { fn: buildLion, pos: [ 4.5, 6.5], rotY:  2.2, scale: 0.85, noMane: true,
              furColor: 0xc69870, bellyColor: 0xe0c89a },                                       // 母狮 2
            { fn: buildLion, pos: [-4.8, 3.5], rotY: -0.8, scale: 0.45, noMane: true,
              furColor: 0xd4a878, bellyColor: 0xe8d4a0 },                                       // 幼狮 1
            { fn: buildLion, pos: [ 5.5, 2.5], rotY:  1.4, scale: 0.45, noMane: true,
              furColor: 0xd0a070, bellyColor: 0xe5d098 },                                       // 幼狮 2
        ];
    } else if (id === 'elephant') {
        // 象群：成年象 + 中等象 + 小象（保持一致象种）
        roster = [
            { fn: buildElephant, pos: [ 0.5, 5.5], rotY: -0.4, scale: 1.0 },                    // 成年象
            { fn: buildElephant, pos: [-5.0, 3.5], rotY:  1.0, scale: 0.85 },                   // 中等象
            { fn: buildElephant, pos: [ 5.0, 6.0], rotY:  2.4, scale: 0.9 },                    // 中等象
            { fn: buildElephant, pos: [-2.5, 2.5], rotY:  0.6, scale: 0.5 },                    // 小象 1
            { fn: buildElephant, pos: [ 3.0, 2.8], rotY: -1.0, scale: 0.5 },                    // 小象 2
        ];
    } else if (id === 'zebra') {
        // 斑马群：5 匹平原斑马（成体 + 幼体）
        roster = [
            { fn: buildZebra, pos: [ 1.0, 4.5], rotY: -0.3, scale: 1.0 },
            { fn: buildZebra, pos: [-3.5, 5.5], rotY:  0.5, scale: 0.95 },
            { fn: buildZebra, pos: [ 5.0, 5.5], rotY:  2.3, scale: 0.95 },
            { fn: buildZebra, pos: [-2.0, 2.5], rotY:  1.8, scale: 0.5 },                       // 幼斑马 1
            { fn: buildZebra, pos: [ 4.0, 2.8], rotY:  1.2, scale: 0.5 },                       // 幼斑马 2
        ];
    } else if (id === 'panda') {
        // 熊猫家族：5 只大熊猫（成体 + 亚成体 + 幼崽）
        roster = [
            { fn: buildPanda, pos: [ 1.0, 4.5], rotY: -0.2, scale: 1.0 },                       // 成年大熊猫
            { fn: buildPanda, pos: [-3.5, 5.5], rotY:  0.7, scale: 0.85 },                      // 成年大熊猫
            { fn: buildPanda, pos: [ 5.0, 5.5], rotY: -2.2, scale: 0.85 },                      // 亚成体
            { fn: buildPanda, pos: [-2.0, 2.5], rotY:  1.5, scale: 0.45 },                      // 熊猫宝宝
            { fn: buildPanda, pos: [ 4.5, 2.8], rotY:  1.4, scale: 0.45 },                      // 熊猫宝宝
        ];
    } else if (id === 'penguin') {
        // 企鹅群：6 只帝企鹅（成体 + 幼鸟）
        roster = [
            { fn: buildPenguin, pos: [ 1.5, 4.5], rotY: -0.2, scale: 1.0 },                     // 帝企鹅
            { fn: buildPenguin, pos: [-2.5, 4.5], rotY:  0.0, scale: 1.0 },                     // 帝企鹅
            { fn: buildPenguin, pos: [ 4.0, 5.5], rotY: -0.8, scale: 1.0 },                     // 帝企鹅
            { fn: buildPenguin, pos: [-0.5, 6.5], rotY: -0.6, scale: 0.7 },                     // 亚成体
            { fn: buildPenguin, pos: [-4.5, 3.5], rotY:  0.4, scale: 0.55 },                    // 幼鸟 1
            { fn: buildPenguin, pos: [ 3.5, 7.0], rotY: -0.8, scale: 0.5 },                     // 幼鸟 2
        ];
    } else if (id === 'monkey') {
        // 猴群：6 只猴（同一种类，仅以体型大小区分成体与幼崽）
        roster = [
            { fn: buildMonkey, pos: [ 0.5, 4.0], rotY: -0.3, scale: 1.0 },                      // 成年猴 1
            { fn: buildMonkey, pos: [ 3.5, 6.0], rotY:  2.2, scale: 1.0 },                      // 成年猴 2
            { fn: buildMonkey, pos: [-3.0, 5.5], rotY:  0.6, scale: 0.85 },                     // 亚成体
            { fn: buildMonkey, pos: [ 5.5, 4.5], rotY: -1.5, scale: 0.85 },                     // 亚成体
            { fn: buildMonkey, pos: [-4.5, 3.5], rotY:  1.4, scale: 0.5 },                      // 幼猴 1
            { fn: buildMonkey, pos: [-1.0, 7.0], rotY: -2.0, scale: 0.5 },                      // 幼猴 2
        ];
    }

    roster.forEach(item => {
        const animal = item.fn();
        // 通过遍历子节点支持简单的颜色变体（只针对简单 Mesh 材质替换）
        if (item.furColor !== undefined || item.bellyColor !== undefined ||
            item.skinColor !== undefined || item.faceColor !== undefined ||
            item.cheekColor !== undefined || item.noMane || item.earScale !== undefined) {
            applyAnimalVariant(animal, item);
        }
        animal.scale.setScalar(item.scale);
        animal.position.set(item.pos[0], 0, item.pos[1]);
        if (item.rotY) animal.rotation.y = item.rotY;
        // 朝向所在位置随机微调，让群体不那么整齐
        animal.rotation.y += (Math.random() - 0.5) * 0.15;
        group.add(animal);
    });

    group.userData.animType = id;
    return group;
}

// 颜色/外观变体：根据原始材质颜色识别替换
function applyAnimalVariant(animal, opts) {
    animal.traverse(obj => {
        if (!obj.isMesh || !obj.material || !obj.material.color) return;
        const mat = obj.material;
        const hex = mat.color.getHex();
        // 母狮/幼狮：替换主色
        if (opts.furColor !== undefined && (hex === 0xd4a261 || hex === 0x6b4423)) {
            obj.material = mat.clone();
            obj.material.color.setHex(opts.furColor);
        } else if (opts.bellyColor !== undefined && hex === 0xe9c380) {
            obj.material = mat.clone();
            obj.material.color.setHex(opts.bellyColor);
        }
        // 鬃毛：母狮无鬃毛
        if (opts.noMane && hex === 0x7c3f12) {
            obj.visible = false;
        }
        // 大象皮色变体（亚洲象偏褐）
        if (opts.skinColor !== undefined && (hex === 0x8a8784)) {
            obj.material = mat.clone();
            obj.material.color.setHex(opts.skinColor);
        }
        // 猴子：黑猩猩/金丝猴皮毛与脸色
        if (opts.furColor !== undefined && hex === 0x6b4423) {
            obj.material = mat.clone();
            obj.material.color.setHex(opts.furColor);
        }
        if (opts.faceColor !== undefined && hex === 0xe8c39e) {
            obj.material = mat.clone();
            obj.material.color.setHex(opts.faceColor);
        }
        // 企鹅：阿德利企鹅脸颊白色
        if (opts.cheekColor !== undefined && hex === 0xfde047) {
            obj.material = mat.clone();
            obj.material.color.setHex(opts.cheekColor);
        }
    });
    // 大象耳朵缩小（亚洲象特征）
    if (opts.earScale !== undefined) {
        animal.traverse(obj => {
            if (!obj.isMesh || !obj.geometry) return;
            // 大象的耳朵是 SphereGeometry 半球（thetaLength=PI/2）且 scale.z 极小
            if (obj.geometry.type === 'SphereGeometry' && obj.scale.z < 0.2 && obj.scale.x > 0.8) {
                obj.scale.x *= opts.earScale;
                obj.scale.y *= opts.earScale;
            }
        });
    }
}

// ============ 动物：狮子 ============
function buildLion() {
    const g = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: 0xd4a261, roughness: 0.85 });
    const maneMat = new THREE.MeshStandardMaterial({ color: 0x7c3f12, roughness: 0.95, flatShading: true });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xe9c380, roughness: 0.8 });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a });

    // 身体（椭球体）
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), furMat);
    body.scale.set(1.5, 0.85, 0.9);
    body.position.y = 1.3;
    body.castShadow = true;
    g.add(body);

    // 腹部（白色）
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 12), bellyMat);
    belly.scale.set(1.3, 0.5, 0.8);
    belly.position.set(0, 1.1, 0);
    g.add(belly);

    // 头
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 16), furMat);
    head.position.set(1.4, 1.7, 0);
    head.castShadow = true;
    g.add(head);

    // 口鼻
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), bellyMat);
    muzzle.scale.set(1, 0.7, 1.2);
    muzzle.position.set(1.75, 1.55, 0);
    g.add(muzzle);

    // 鼻子
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), blackMat);
    nose.position.set(2.1, 1.65, 0);
    g.add(nose);

    // 鬃毛（多个小球组成）
    for (let i = 0; i < 20; i++) {
        const angle = (i / 20) * Math.PI * 2;
        const r = 0.75;
        const mane = new THREE.Mesh(
            new THREE.SphereGeometry(0.25 + Math.random() * 0.1, 10, 8),
            maneMat
        );
        mane.position.set(
            1.1 + Math.cos(angle) * 0.1,
            1.7 + Math.sin(angle) * r * 0.9,
            Math.cos(angle + Math.PI / 2) * r * 0.9
        );
        g.add(mane);
    }
    // 鬃毛后方
    for (let i = 0; i < 8; i++) {
        const mane = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), maneMat);
        mane.position.set(
            0.8 + (Math.random() - 0.5) * 0.3,
            1.9 + (Math.random() - 0.5) * 0.3,
            (Math.random() - 0.5) * 0.6
        );
        g.add(mane);
    }

    // 耳朵
    for (let s of [-1, 1]) {
        const ear = new THREE.Mesh(
            new THREE.ConeGeometry(0.15, 0.25, 8),
            furMat
        );
        ear.position.set(1.3, 2.15, s * 0.3);
        g.add(ear);
    }

    // 眼睛
    for (let s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6),
            new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xf59e0b, emissiveIntensity: 0.3 }));
        eye.position.set(1.75, 1.85, s * 0.2);
        g.add(eye);
    }

    // 四肢（带关节）
    for (let i = 0; i < 4; i++) {
        const sx = (i < 2) ? 0.9 : -0.9;
        const sz = (i % 2 === 0) ? 0.45 : -0.45;
        const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.6, 10), furMat);
        upper.position.set(sx, 0.85, sz);
        upper.castShadow = true;
        g.add(upper);
        const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.6, 10), furMat);
        lower.position.set(sx, 0.3, sz);
        g.add(lower);
        const paw = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), blackMat);
        paw.scale.y = 0.6;
        paw.position.set(sx, 0.08, sz);
        g.add(paw);
    }

    // 尾巴
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 1.3, 8), furMat);
    tail.position.set(-1.5, 1.5, 0);
    tail.rotation.z = -0.5;
    g.add(tail);
    const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), maneMat);
    tailTip.position.set(-2, 1.8, 0);
    g.add(tailTip);

    return g;
}

// ============ 动物：大象 ============
function buildElephant() {
    const g = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x8a8784, roughness: 0.95 });
    const darkSkinMat = new THREE.MeshStandardMaterial({ color: 0x6b6864, roughness: 0.95 });
    const ivoryMat = new THREE.MeshStandardMaterial({ color: 0xfffdf5, roughness: 0.4 });

    // 身体
    const body = new THREE.Mesh(new THREE.SphereGeometry(1.5, 20, 16), skinMat);
    body.scale.set(1.4, 1.1, 1.1);
    body.position.y = 2;
    body.castShadow = true;
    g.add(body);

    // 头
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.95, 20, 16), skinMat);
    head.position.set(2.1, 2.2, 0);
    head.castShadow = true;
    g.add(head);

    // 鼻子（多段圆柱组成，自然弯曲）
    const trunkSegments = 6;
    let prevX = 2.8, prevY = 1.8;
    for (let i = 0; i < trunkSegments; i++) {
        const r1 = 0.3 - i * 0.03;
        const r2 = 0.3 - (i + 1) * 0.03;
        const seg = new THREE.Mesh(
            new THREE.CylinderGeometry(r1, r2, 0.45, 12),
            skinMat
        );
        const angle = -0.2 - i * 0.15;
        seg.rotation.z = angle;
        const dx = 0.35 * Math.sin(-angle);
        const dy = -0.35 * Math.cos(-angle);
        prevX += dx;
        prevY += dy;
        seg.position.set(prevX, prevY, 0);
        g.add(seg);
    }

    // 象牙
    for (let s of [-1, 1]) {
        const tusk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.12, 0.7, 8),
            ivoryMat
        );
        tusk.position.set(2.6, 1.7, s * 0.35);
        tusk.rotation.z = -0.4;
        tusk.rotation.x = s * 0.1;
        g.add(tusk);
    }

    // 大耳朵（用变形的圆盘）
    for (let s of [-1, 1]) {
        const earGeom = new THREE.SphereGeometry(0.8, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2);
        const ear = new THREE.Mesh(earGeom, darkSkinMat);
        ear.scale.set(1, 1.2, 0.15);
        ear.position.set(1.7, 2.5, s * 1);
        ear.rotation.z = s * 0.3;
        ear.rotation.y = s * 0.3;
        g.add(ear);
    }

    // 眼睛
    for (let s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8),
            new THREE.MeshStandardMaterial({ color: 0x1a1a1a }));
        eye.position.set(2.4, 2.4, s * 0.55);
        g.add(eye);
    }

    // 四条粗腿
    for (let i = 0; i < 4; i++) {
        const sx = (i < 2) ? 0.9 : -1.1;
        const sz = (i % 2 === 0) ? 0.75 : -0.75;
        const leg = new THREE.Mesh(
            new THREE.CylinderGeometry(0.4, 0.45, 1.8, 14),
            skinMat
        );
        leg.position.set(sx, 0.9, sz);
        leg.castShadow = true;
        g.add(leg);
        // 脚掌
        const foot = new THREE.Mesh(
            new THREE.CylinderGeometry(0.48, 0.4, 0.25, 14),
            darkSkinMat
        );
        foot.position.set(sx, 0.12, sz);
        g.add(foot);
    }

    // 尾巴
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.04, 0.9, 8), skinMat);
    tail.position.set(-1.7, 1.8, 0);
    tail.rotation.z = 0.5;
    g.add(tail);
    const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), darkSkinMat);
    tailTip.position.set(-2.1, 1.4, 0);
    g.add(tailTip);

    return g;
}

// ============ 动物：长颈鹿 ============
function buildGiraffe() {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf4c770, roughness: 0.85 });
    const spotMat = new THREE.MeshStandardMaterial({ color: 0x8b4513, roughness: 0.9 });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0x4a2c1a });

    // 身体
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), bodyMat);
    body.scale.set(1.5, 0.9, 1);
    body.position.y = 3;
    body.castShadow = true;
    g.add(body);

    // 长脖子（弯曲）
    const neckSegments = 5;
    for (let i = 0; i < neckSegments; i++) {
        const t = i / (neckSegments - 1);
        const seg = new THREE.Mesh(
            new THREE.CylinderGeometry(0.3 - t * 0.1, 0.35 - t * 0.1, 0.7, 14),
            bodyMat
        );
        seg.position.set(0.6 + t * 1.2, 3.5 + t * 2.8, 0);
        seg.rotation.z = -0.35;
        seg.castShadow = true;
        g.add(seg);
    }

    // 头
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.45, 0.5), bodyMat);
    head.position.set(2.0, 6.7, 0);
    head.rotation.z = -0.3;
    head.castShadow = true;
    g.add(head);

    // 嘴
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.3, 0.4), bodyMat);
    snout.position.set(2.35, 6.55, 0);
    snout.rotation.z = -0.3;
    g.add(snout);

    // 鹿角
    for (let s of [-1, 1]) {
        const horn = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.06, 0.4, 8),
            hornMat
        );
        horn.position.set(1.85, 7.1, s * 0.18);
        g.add(horn);
        const hornTop = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), hornMat);
        hornTop.position.set(1.85, 7.35, s * 0.18);
        g.add(hornTop);
    }

    // 耳朵
    for (let s of [-1, 1]) {
        const ear = new THREE.Mesh(
            new THREE.ConeGeometry(0.15, 0.3, 8),
            bodyMat
        );
        ear.position.set(1.9, 7, s * 0.35);
        ear.rotation.z = s * 0.5;
        g.add(ear);
    }

    // 眼睛
    for (let s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6),
            new THREE.MeshStandardMaterial({ color: 0x1a1a1a }));
        eye.position.set(2.1, 6.85, s * 0.22);
        g.add(eye);
    }

    // 四条长腿（分两段）
    for (let i = 0; i < 4; i++) {
        const sx = (i < 2) ? 0.85 : -0.85;
        const sz = (i % 2 === 0) ? 0.45 : -0.45;
        const upper = new THREE.Mesh(
            new THREE.CylinderGeometry(0.22, 0.18, 1.4, 10),
            bodyMat
        );
        upper.position.set(sx, 2.2, sz);
        upper.castShadow = true;
        g.add(upper);
        const lower = new THREE.Mesh(
            new THREE.CylinderGeometry(0.17, 0.2, 1.2, 10),
            bodyMat
        );
        lower.position.set(sx, 0.8, sz);
        g.add(lower);
        const hoof = new THREE.Mesh(
            new THREE.CylinderGeometry(0.22, 0.22, 0.15, 10),
            spotMat
        );
        hoof.position.set(sx, 0.1, sz);
        g.add(hoof);
    }

    // 鬃毛（脖子后侧）
    for (let i = 0; i < 6; i++) {
        const t = i / 5;
        const hair = new THREE.Mesh(
            new THREE.BoxGeometry(0.1, 0.3, 0.15),
            spotMat
        );
        hair.position.set(0.4 + t * 1.2, 4 + t * 2.5, 0);
        hair.rotation.z = -0.35;
        g.add(hair);
    }

    // 斑纹（身体+脖子）
    const spotPositions = [
        { x: 0.3, y: 3.2, z: 0.8 }, { x: -0.3, y: 3.3, z: 0.7 },
        { x: 0.8, y: 3, z: -0.7 }, { x: -0.6, y: 3, z: -0.8 },
        { x: 0, y: 3.3, z: -0.8 }, { x: -1, y: 2.8, z: 0.6 },
        { x: 1, y: 3.2, z: 0 }, { x: 0.6, y: 4, z: 0.3 },
        { x: 1, y: 4.8, z: 0.2 }, { x: 1.4, y: 5.6, z: -0.1 }
    ];
    spotPositions.forEach(p => {
        const spot = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), spotMat);
        spot.scale.set(1, 0.3, 1);
        spot.position.set(p.x, p.y, p.z);
        g.add(spot);
    });

    // 尾巴
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.05, 0.9, 8), bodyMat);
    tail.position.set(-1.4, 2.5, 0);
    tail.rotation.z = 0.6;
    g.add(tail);
    const tailTuft = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), spotMat);
    tailTuft.position.set(-1.8, 2.1, 0);
    g.add(tailTuft);

    return g;
}

// ============ 动物：斑马 ============
function buildZebra() {
    const g = new THREE.Group();
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfafaf6, roughness: 0.85 });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 });
    const hoofMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.9 });

    // 身体（短脖子的马形体）
    const body = new THREE.Mesh(new THREE.SphereGeometry(1.05, 22, 16), whiteMat);
    body.scale.set(1.55, 0.95, 0.95);
    body.position.y = 1.85;
    body.castShadow = true;
    g.add(body);

    // 身体黑色条纹（垂直环带）
    const stripeMat = blackMat;
    for (let i = 0; i < 9; i++) {
        const t = i / 8; // 0..1
        const stripe = new THREE.Mesh(
            new THREE.TorusGeometry(0.96 - Math.abs(t - 0.5) * 0.25, 0.06, 8, 22),
            stripeMat
        );
        stripe.position.set(-1.2 + t * 2.4, 1.85, 0);
        stripe.rotation.y = Math.PI / 2;
        stripe.scale.set(0.97, 0.97, 0.6);
        g.add(stripe);
    }

    // 颈部（短而立）
    const neck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.45, 1.2, 14),
        whiteMat
    );
    neck.position.set(1.25, 2.55, 0);
    neck.rotation.z = -0.55;
    neck.castShadow = true;
    g.add(neck);

    // 颈部条纹
    for (let i = 0; i < 4; i++) {
        const t = i / 3;
        const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.42 - t * 0.05, 0.05, 6, 18),
            stripeMat
        );
        ring.position.set(1.0 + t * 0.5, 2.1 + t * 0.85, 0);
        ring.rotation.x = Math.PI / 2;
        ring.rotation.y = -0.55;
        ring.scale.set(1, 1, 0.5);
        g.add(ring);
    }

    // 头
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.55, 0.55), whiteMat);
    head.position.set(2.0, 3.05, 0);
    head.rotation.z = -0.45;
    head.castShadow = true;
    g.add(head);

    // 嘴
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 0.48), whiteMat);
    snout.position.set(2.45, 2.85, 0);
    snout.rotation.z = -0.45;
    g.add(snout);
    // 鼻孔
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), blackMat);
    nose.position.set(2.65, 2.78, 0.12);
    g.add(nose);
    const nose2 = nose.clone();
    nose2.position.z = -0.12;
    g.add(nose2);

    // 头部条纹
    for (let i = 0; i < 4; i++) {
        const stripe = new THREE.Mesh(
            new THREE.BoxGeometry(0.08, 0.6, 0.58),
            stripeMat
        );
        stripe.position.set(1.75 + i * 0.18, 3.05 + i * 0.04, 0);
        stripe.rotation.z = -0.45;
        g.add(stripe);
    }

    // 鬃毛（脖子顶部 - 黑白相间立起的毛）
    for (let i = 0; i < 7; i++) {
        const t = i / 6;
        const hair = new THREE.Mesh(
            new THREE.BoxGeometry(0.1, 0.3, 0.18),
            i % 2 === 0 ? stripeMat : whiteMat
        );
        hair.position.set(0.85 + t * 0.85, 2.5 + t * 0.85, 0);
        hair.rotation.z = -0.55;
        g.add(hair);
    }

    // 耳朵
    for (let s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.3, 10), whiteMat);
        ear.position.set(1.78, 3.4, s * 0.22);
        ear.rotation.z = s * 0.15 - 0.2;
        g.add(ear);
        const earIn = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 8), stripeMat);
        earIn.position.set(1.8, 3.32, s * 0.22);
        earIn.rotation.z = s * 0.15 - 0.2;
        g.add(earIn);
    }

    // 眼睛
    for (let s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), blackMat);
        eye.position.set(2.18, 3.12, s * 0.27);
        g.add(eye);
    }

    // 四条腿
    for (let i = 0; i < 4; i++) {
        const sx = (i < 2) ? 0.85 : -0.85;
        const sz = (i % 2 === 0) ? 0.5 : -0.5;
        // 腿白色基底
        const upper = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 0.16, 0.95, 12),
            whiteMat
        );
        upper.position.set(sx, 1.35, sz);
        upper.castShadow = true;
        g.add(upper);
        const lower = new THREE.Mesh(
            new THREE.CylinderGeometry(0.16, 0.18, 0.85, 12),
            whiteMat
        );
        lower.position.set(sx, 0.5, sz);
        g.add(lower);
        // 腿部黑色条纹
        for (let k = 0; k < 3; k++) {
            const ring = new THREE.Mesh(
                new THREE.TorusGeometry(0.18, 0.04, 6, 14),
                stripeMat
            );
            ring.position.set(sx, 0.25 + k * 0.55, sz);
            ring.rotation.x = Math.PI / 2;
            g.add(ring);
        }
        // 蹄子
        const hoof = new THREE.Mesh(
            new THREE.CylinderGeometry(0.2, 0.2, 0.16, 12),
            hoofMat
        );
        hoof.position.set(sx, 0.08, sz);
        g.add(hoof);
    }

    // 尾巴（细长 + 黑色尾束）
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.85, 8), whiteMat);
    tail.position.set(-1.45, 1.55, 0);
    tail.rotation.z = 0.65;
    g.add(tail);
    const tailTuft = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), stripeMat);
    tailTuft.position.set(-1.85, 1.15, 0);
    tailTuft.scale.set(1, 1.4, 1);
    g.add(tailTuft);

    return g;
}

// ============ 动物：熊猫 ============
function buildPanda() {
    const g = new THREE.Group();
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfafaf7, roughness: 0.9 });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.95 });

    // 身体（圆胖）
    const body = new THREE.Mesh(new THREE.SphereGeometry(1.1, 20, 16), whiteMat);
    body.scale.set(1.1, 1.2, 1.1);
    body.position.y = 1.3;
    body.castShadow = true;
    g.add(body);

    // 头（大圆头）
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.8, 20, 16), whiteMat);
    head.position.set(0, 2.6, 0.2);
    head.castShadow = true;
    g.add(head);

    // 黑眼圈（斜椭圆）
    for (let s of [-1, 1]) {
        const eyeRing = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), blackMat);
        eyeRing.scale.set(1, 1.3, 0.5);
        eyeRing.position.set(s * 0.32, 2.7, 0.78);
        eyeRing.rotation.z = s * 0.3;
        g.add(eyeRing);
        // 眼珠
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8),
            new THREE.MeshStandardMaterial({ color: 0xffffff }));
        eye.position.set(s * 0.32, 2.7, 0.9);
        g.add(eye);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), blackMat);
        pupil.position.set(s * 0.32, 2.7, 0.95);
        g.add(pupil);
    }

    // 鼻子
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), blackMat);
    nose.position.set(0, 2.45, 0.95);
    g.add(nose);

    // 嘴巴
    const mouth = new THREE.Mesh(
        new THREE.TorusGeometry(0.08, 0.02, 8, 16, Math.PI),
        blackMat
    );
    mouth.rotation.x = Math.PI / 2;
    mouth.rotation.z = Math.PI;
    mouth.position.set(0, 2.3, 0.95);
    g.add(mouth);

    // 圆耳朵
    for (let s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), blackMat);
        ear.position.set(s * 0.58, 3.2, 0.1);
        g.add(ear);
    }

    // 四肢（黑色）
    // 前肢
    for (let s of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.22, 1, 10), blackMat);
        arm.position.set(s * 0.8, 1.3, 0.2);
        arm.rotation.z = s * 0.3;
        arm.castShadow = true;
        g.add(arm);
        const paw = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), blackMat);
        paw.position.set(s * 1.1, 0.8, 0.2);
        g.add(paw);
    }
    // 后肢
    for (let s of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.SphereGeometry(0.35, 14, 10), blackMat);
        leg.position.set(s * 0.6, 0.4, 0);
        leg.castShadow = true;
        g.add(leg);
    }

    // 黑色肩带（围脖）
    const collar = new THREE.Mesh(
        new THREE.TorusGeometry(0.9, 0.28, 12, 32),
        blackMat
    );
    collar.rotation.x = Math.PI / 2;
    collar.scale.z = 0.5;
    collar.position.set(0, 1.9, 0.1);
    g.add(collar);

    // 竹子（手里拿着）
    const bamboo = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 1.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.8 })
    );
    bamboo.position.set(1.1, 1.2, 0.5);
    bamboo.rotation.z = 0.3;
    bamboo.rotation.x = -0.3;
    g.add(bamboo);
    // 竹叶
    for (let i = 0; i < 3; i++) {
        const leaf = new THREE.Mesh(
            new THREE.BoxGeometry(0.35, 0.05, 0.1),
            new THREE.MeshStandardMaterial({ color: 0x65a30d })
        );
        leaf.position.set(1.3, 1.6 + i * 0.15, 0.45);
        leaf.rotation.y = i * 0.8;
        g.add(leaf);
    }

    return g;
}

// ============ 动物：企鹅 ============
function buildPenguin() {
    const g = new THREE.Group();
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.7 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f0, roughness: 0.7 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfde047 });

    // 身体（胖梨形）
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.75, 20, 16), blackMat);
    body.scale.set(1, 1.5, 0.95);
    body.position.y = 1.3;
    body.castShadow = true;
    g.add(body);

    // 白肚子
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.68, 20, 16), whiteMat);
    belly.scale.set(0.85, 1.4, 0.6);
    belly.position.set(0, 1.25, 0.3);
    g.add(belly);

    // 头
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 16), blackMat);
    head.position.set(0, 2.5, 0.05);
    head.castShadow = true;
    g.add(head);

    // 脸颊橙色斑（帝企鹅特征）
    for (let s of [-1, 1]) {
        const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), yellowMat);
        cheek.scale.set(1, 0.8, 0.4);
        cheek.position.set(s * 0.4, 2.4, 0.25);
        g.add(cheek);
    }

    // 嘴（长尖三角形）
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.55, 12), orangeMat);
    beak.position.set(0, 2.4, 0.6);
    beak.rotation.x = Math.PI / 2;
    g.add(beak);

    // 眼睛
    for (let s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), whiteMat);
        eye.position.set(s * 0.18, 2.6, 0.45);
        g.add(eye);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6),
            new THREE.MeshStandardMaterial({ color: 0x000 }));
        pupil.position.set(s * 0.18, 2.6, 0.5);
        g.add(pupil);
    }

    // 翅膀
    for (let s of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), blackMat);
        wing.scale.set(0.3, 1.2, 0.7);
        wing.position.set(s * 0.85, 1.3, 0);
        wing.rotation.z = s * 0.2;
        g.add(wing);
    }

    // 脚
    for (let s of [-1, 1]) {
        const foot = new THREE.Mesh(
            new THREE.BoxGeometry(0.35, 0.12, 0.55),
            orangeMat
        );
        foot.position.set(s * 0.22, 0.1, 0.2);
        g.add(foot);
        // 脚趾（3个）
        for (let t = -1; t <= 1; t++) {
            const toe = new THREE.Mesh(
                new THREE.BoxGeometry(0.08, 0.08, 0.12),
                orangeMat
            );
            toe.position.set(s * 0.22 + t * 0.09, 0.08, 0.5);
            g.add(toe);
        }
    }

    return g;
}

// ============ 动物：猴子 ============
function buildMonkey() {
    const g = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
    const faceMat = new THREE.MeshStandardMaterial({ color: 0xe8c39e, roughness: 0.85 });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a });

    // 身体
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.75, 18, 14), furMat);
    body.scale.set(1, 1.2, 0.95);
    body.position.y = 1.2;
    body.castShadow = true;
    g.add(body);

    // 腹部（淡色）
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.6, 14, 10), faceMat);
    belly.scale.set(0.8, 1, 0.45);
    belly.position.set(0, 1.2, 0.3);
    g.add(belly);

    // 头
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.55, 18, 14), furMat);
    head.position.set(0, 2.3, 0.1);
    head.castShadow = true;
    g.add(head);

    // 脸
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 10), faceMat);
    face.scale.set(1, 0.95, 0.55);
    face.position.set(0, 2.25, 0.4);
    g.add(face);

    // 眉脊
    for (let s of [-1, 1]) {
        const brow = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.1), furMat);
        brow.position.set(s * 0.18, 2.45, 0.55);
        g.add(brow);
    }

    // 眼睛
    for (let s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8),
            new THREE.MeshStandardMaterial({ color: 0xffffff }));
        eye.position.set(s * 0.16, 2.35, 0.58);
        g.add(eye);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), blackMat);
        pupil.position.set(s * 0.16, 2.35, 0.65);
        g.add(pupil);
    }

    // 鼻孔
    for (let s of [-1, 1]) {
        const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), blackMat);
        nostril.position.set(s * 0.06, 2.2, 0.7);
        g.add(nostril);
    }

    // 嘴
    const mouth = new THREE.Mesh(
        new THREE.TorusGeometry(0.08, 0.02, 8, 14, Math.PI),
        blackMat
    );
    mouth.rotation.x = Math.PI / 2;
    mouth.rotation.z = Math.PI;
    mouth.position.set(0, 2.08, 0.7);
    g.add(mouth);

    // 耳朵（大圆片）
    for (let s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), faceMat);
        ear.scale.set(1, 1, 0.3);
        ear.position.set(s * 0.55, 2.35, 0);
        ear.rotation.z = s * Math.PI / 2;
        g.add(ear);
    }

    // 手臂（弯曲的）
    for (let s of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.9, 10), furMat);
        arm.position.set(s * 0.75, 1.2, 0);
        arm.rotation.z = s * 0.3;
        arm.castShadow = true;
        g.add(arm);
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), faceMat);
        hand.position.set(s * 1.05, 0.75, 0);
        g.add(hand);
    }

    // 腿
    for (let s of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.7, 10), furMat);
        leg.position.set(s * 0.3, 0.5, 0);
        leg.castShadow = true;
        g.add(leg);
        const foot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), faceMat);
        foot.scale.set(1, 0.5, 1.3);
        foot.position.set(s * 0.3, 0.12, 0.1);
        g.add(foot);
    }

    // 长尾巴（多段）
    const tailSegments = 5;
    for (let i = 0; i < tailSegments; i++) {
        const t = i / (tailSegments - 1);
        const seg = new THREE.Mesh(
            new THREE.CylinderGeometry(0.09 - t * 0.03, 0.1 - t * 0.03, 0.45, 8),
            furMat
        );
        seg.position.set(
            -0.65 - Math.sin(t * Math.PI) * 0.3,
            1.2 + Math.cos(t * Math.PI * 0.7) * 0.7,
            -t * 0.2
        );
        seg.rotation.z = 0.5 - t * 1.8;
        g.add(seg);
    }

    return g;
}

// ============ 动物：斑鬣狗（非洲掠食者） ============
function buildHyena() {
    const g = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: 0xb09376, roughness: 0.9 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x3d2e22, roughness: 0.9 });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a });
    // 身体（前高后低）
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.78, 18, 14), furMat);
    body.scale.set(1.5, 0.85, 0.85);
    body.position.y = 1.05;
    body.castShadow = true;
    g.add(body);
    // 斑点
    for (let i = 0; i < 14; i++) {
        const spot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), darkMat);
        spot.scale.set(1, 0.3, 1);
        spot.position.set(
            -0.9 + Math.random() * 1.6,
            1.05 + (Math.random() - 0.5) * 0.5,
            (Math.random() - 0.5) * 0.7 * (Math.random() > 0.5 ? 1 : -1)
        );
        g.add(spot);
    }
    // 颈鬃（深色立毛，鬣狗特征）
    for (let i = 0; i < 6; i++) {
        const t = i / 5;
        const hair = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 6), darkMat);
        hair.position.set(0.65 + t * 0.4, 1.55 + t * 0.05, 0);
        hair.rotation.z = -0.3;
        g.add(hair);
    }
    // 头（短吻、宽脸）
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), furMat);
    head.scale.set(1.1, 0.95, 0.95);
    head.position.set(1.15, 1.45, 0);
    head.castShadow = true;
    g.add(head);
    // 吻部
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.32), darkMat);
    muzzle.position.set(1.42, 1.32, 0);
    g.add(muzzle);
    // 鼻
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), blackMat);
    nose.position.set(1.62, 1.36, 0);
    g.add(nose);
    // 圆耳朵
    for (let s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), furMat);
        ear.scale.set(1, 1, 0.5);
        ear.position.set(1.0, 1.78, s * 0.25);
        g.add(ear);
    }
    // 眼睛
    for (let s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6),
            new THREE.MeshStandardMaterial({ color: 0xffd700 }));
        eye.position.set(1.32, 1.5, s * 0.18);
        g.add(eye);
    }
    // 四条腿（前长后短，体现鬣狗体形）
    for (let i = 0; i < 4; i++) {
        const sx = (i < 2) ? 0.7 : -0.7;
        const sz = (i % 2 === 0) ? 0.35 : -0.35;
        const len = (i < 2) ? 0.85 : 0.75;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, len, 10), furMat);
        leg.position.set(sx, len / 2, sz);
        leg.castShadow = true;
        g.add(leg);
        const paw = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), darkMat);
        paw.scale.y = 0.6;
        paw.position.set(sx, 0.06, sz);
        g.add(paw);
    }
    // 短尾
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.03, 0.6, 8), furMat);
    tail.position.set(-0.95, 1.15, 0);
    tail.rotation.z = 0.3;
    g.add(tail);
    return g;
}

// ============ 动物：白犀牛 ============
function buildRhino() {
    const g = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x9c9690, roughness: 0.95 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x6e6862, roughness: 0.95 });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xd4cab8, roughness: 0.6 });
    // 庞大身体
    const body = new THREE.Mesh(new THREE.SphereGeometry(1.25, 20, 14), skinMat);
    body.scale.set(1.6, 1.0, 1.05);
    body.position.y = 1.65;
    body.castShadow = true;
    g.add(body);
    // 肩峰
    const hump = new THREE.Mesh(new THREE.SphereGeometry(0.6, 14, 10), skinMat);
    hump.scale.set(1.2, 0.5, 1);
    hump.position.set(0.4, 2.4, 0);
    g.add(hump);
    // 头
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.75, 0.85), skinMat);
    head.position.set(1.85, 1.55, 0);
    head.castShadow = true;
    g.add(head);
    // 大角（前长后短）
    const horn1 = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.7, 12), hornMat);
    horn1.position.set(2.4, 2.05, 0);
    horn1.rotation.z = -0.3;
    g.add(horn1);
    const horn2 = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.35, 10), hornMat);
    horn2.position.set(2.0, 2.05, 0);
    horn2.rotation.z = -0.2;
    g.add(horn2);
    // 耳朵
    for (let s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), darkMat);
        ear.scale.set(1, 1, 0.4);
        ear.position.set(1.5, 2.1, s * 0.5);
        g.add(ear);
    }
    // 眼
    for (let s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6),
            new THREE.MeshStandardMaterial({ color: 0x1a1a1a }));
        eye.position.set(1.95, 1.7, s * 0.42);
        g.add(eye);
    }
    // 四条粗短腿
    for (let i = 0; i < 4; i++) {
        const sx = (i < 2) ? 0.95 : -0.95;
        const sz = (i % 2 === 0) ? 0.65 : -0.65;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 1.4, 12), skinMat);
        leg.position.set(sx, 0.7, sz);
        leg.castShadow = true;
        g.add(leg);
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.32, 0.18, 12), darkMat);
        foot.position.set(sx, 0.09, sz);
        g.add(foot);
    }
    // 尾
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.7, 8), skinMat);
    tail.position.set(-1.5, 1.4, 0);
    tail.rotation.z = 0.4;
    g.add(tail);
    return g;
}

// ============ 动物：角马（牛羚） ============
function buildWildebeest() {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x5a4a3e, roughness: 0.9 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x2b2018, roughness: 0.9 });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.5 });
    // 身体（高肩低臀）
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.95, 18, 14), bodyMat);
    body.scale.set(1.5, 0.95, 0.9);
    body.position.y = 1.55;
    body.castShadow = true;
    g.add(body);
    // 颈部（粗壮、向前下倾）
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.95, 12), bodyMat);
    neck.position.set(1.05, 2.0, 0);
    neck.rotation.z = -0.65;
    neck.castShadow = true;
    g.add(neck);
    // 颈下黑鬃
    for (let i = 0; i < 5; i++) {
        const t = i / 4;
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.25, 0.18), darkMat);
        m.position.set(0.85 + t * 0.5, 1.7 + t * 0.7, 0);
        m.rotation.z = -0.65;
        g.add(m);
    }
    // 头部（牛形）
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.5), darkMat);
    head.position.set(1.85, 2.4, 0);
    head.rotation.z = -0.55;
    head.castShadow = true;
    g.add(head);
    // 吻部
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 0.42), darkMat);
    snout.position.set(2.18, 2.18, 0);
    snout.rotation.z = -0.55;
    g.add(snout);
    // 弯角（向外、向下、向上回弯）
    for (let s of [-1, 1]) {
        const horn1 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.4, 8), hornMat);
        horn1.position.set(1.7, 2.7, s * 0.3);
        horn1.rotation.z = -0.55;
        horn1.rotation.x = s * 0.6;
        g.add(horn1);
        const horn2 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.03, 0.35, 8), hornMat);
        horn2.position.set(1.55, 2.55, s * 0.6);
        horn2.rotation.x = s * 1.2;
        g.add(horn2);
    }
    // 眼
    for (let s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6),
            new THREE.MeshStandardMaterial({ color: 0xffd700 }));
        eye.position.set(1.95, 2.5, s * 0.2);
        g.add(eye);
    }
    // 颈鬃（背部）
    for (let i = 0; i < 5; i++) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.15), darkMat);
        m.position.set(0.4 - i * 0.25, 2.15, 0);
        g.add(m);
    }
    // 四条细腿
    for (let i = 0; i < 4; i++) {
        const sx = (i < 2) ? 0.85 : -0.85;
        const sz = (i % 2 === 0) ? 0.45 : -0.45;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 1.5, 10), darkMat);
        leg.position.set(sx, 0.75, sz);
        leg.castShadow = true;
        g.add(leg);
        const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.13, 10), hornMat);
        hoof.position.set(sx, 0.07, sz);
        g.add(hoof);
    }
    // 尾巴（带黑毛束）
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.95, 8), bodyMat);
    tail.position.set(-1.45, 1.3, 0);
    tail.rotation.z = 0.5;
    g.add(tail);
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), darkMat);
    tuft.scale.set(0.8, 1.5, 0.8);
    tuft.position.set(-1.85, 0.85, 0);
    g.add(tuft);
    return g;
}

// ============ 动物：小熊猫 ============
function buildRedPanda() {
    const g = new THREE.Group();
    const redMat = new THREE.MeshStandardMaterial({ color: 0xb74e2a, roughness: 0.9 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x3d2114, roughness: 0.95 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf0e8d8, roughness: 0.85 });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a });
    // 身体（小巧）
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), redMat);
    body.scale.set(1.4, 0.85, 0.95);
    body.position.y = 0.7;
    body.castShadow = true;
    g.add(body);
    // 头
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), redMat);
    head.position.set(0.55, 1.0, 0);
    head.castShadow = true;
    g.add(head);
    // 白脸
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), whiteMat);
    face.scale.set(1.0, 0.85, 0.55);
    face.position.set(0.7, 0.95, 0);
    g.add(face);
    // 红色泪痕
    for (let s of [-1, 1]) {
        const tear = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.05), redMat);
        tear.position.set(0.78, 0.85, s * 0.13);
        g.add(tear);
    }
    // 黑鼻
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), blackMat);
    nose.position.set(0.92, 0.95, 0);
    g.add(nose);
    // 眼
    for (let s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), blackMat);
        eye.position.set(0.78, 1.05, s * 0.13);
        g.add(eye);
    }
    // 三角白耳
    for (let s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.22, 8), whiteMat);
        ear.position.set(0.42, 1.32, s * 0.22);
        g.add(ear);
        const earIn = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.13, 6), redMat);
        earIn.position.set(0.42, 1.28, s * 0.22);
        g.add(earIn);
    }
    // 四条短腿（黑色）
    for (let i = 0; i < 4; i++) {
        const sx = (i < 2) ? 0.4 : -0.4;
        const sz = (i % 2 === 0) ? 0.28 : -0.28;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 10), darkMat);
        leg.position.set(sx, 0.25, sz);
        leg.castShadow = true;
        g.add(leg);
    }
    // 长环纹尾
    for (let i = 0; i < 6; i++) {
        const t = i / 5;
        const seg = new THREE.Mesh(
            new THREE.SphereGeometry(0.12 + (1 - t) * 0.04, 10, 8),
            i % 2 === 0 ? redMat : darkMat
        );
        seg.position.set(-0.7 - t * 0.7, 0.75 + t * 0.2, 0);
        g.add(seg);
    }
    return g;
}

// ============ 动物：海豹 ============
function buildSeal() {
    const g = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x6b6f76, roughness: 0.5, metalness: 0.05 });
    const lightMat = new THREE.MeshStandardMaterial({ color: 0xa8acb2, roughness: 0.5 });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x141414 });
    // 长椭圆身体（趴卧）
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.7, 18, 12), skinMat);
    body.scale.set(2.2, 0.7, 0.85);
    body.position.y = 0.55;
    body.castShadow = true;
    g.add(body);
    // 腹部浅色
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.65, 16, 10), lightMat);
    belly.scale.set(2.0, 0.4, 0.7);
    belly.position.y = 0.3;
    g.add(belly);
    // 头（圆润抬起）
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), skinMat);
    head.position.set(1.5, 0.85, 0);
    head.castShadow = true;
    g.add(head);
    // 鼻
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), blackMat);
    nose.position.set(1.85, 0.83, 0);
    g.add(nose);
    // 胡须基（鼻边）
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), lightMat);
    muzzle.scale.set(1.0, 0.65, 0.95);
    muzzle.position.set(1.75, 0.78, 0);
    g.add(muzzle);
    // 眼（圆而黑亮）
    for (let s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), blackMat);
        eye.position.set(1.62, 0.95, s * 0.18);
        g.add(eye);
        const hl = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4),
            new THREE.MeshStandardMaterial({ color: 0xffffff }));
        hl.position.set(1.69, 1.0, s * 0.21);
        g.add(hl);
    }
    // 前鳍
    for (let s of [-1, 1]) {
        const flip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 0.25), skinMat);
        flip.position.set(0.7, 0.3, s * 0.7);
        flip.rotation.y = s * 0.4;
        g.add(flip);
    }
    // 后鳍（V 形）
    for (let s of [-1, 1]) {
        const tflip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 0.3), skinMat);
        tflip.position.set(-1.6, 0.35, s * 0.2);
        tflip.rotation.y = s * 0.5;
        g.add(tflip);
    }
    return g;
}

// ============ 动物：巨嘴鸟 ============
function buildToucan() {
    const g = new THREE.Group();
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.7 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.7 });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 });
    const beakTip = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x60a5fa });
    // 身体
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), blackMat);
    body.scale.set(1, 1.3, 0.95);
    body.position.y = 0.95;
    body.castShadow = true;
    g.add(body);
    // 白胸
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), whiteMat);
    chest.scale.set(0.9, 1.0, 0.6);
    chest.position.set(0, 1.05, 0.18);
    g.add(chest);
    // 头
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), blackMat);
    head.position.set(0, 1.7, 0.05);
    head.castShadow = true;
    g.add(head);
    // 大嘴（橙色长锥）
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.85, 14), beakMat);
    beak.position.set(0, 1.65, 0.65);
    beak.rotation.x = Math.PI / 2;
    g.add(beak);
    // 嘴尖（红）
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 10), beakTip);
    tip.position.set(0, 1.65, 1.05);
    tip.rotation.x = Math.PI / 2;
    g.add(tip);
    // 眼睛（蓝眼圈+黑瞳）
    for (let s of [-1, 1]) {
        const ring = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), blueMat);
        ring.position.set(s * 0.18, 1.78, 0.25);
        g.add(ring);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), blackMat);
        pupil.position.set(s * 0.18, 1.78, 0.31);
        g.add(pupil);
    }
    // 翅膀
    for (let s of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), blackMat);
        wing.scale.set(0.3, 0.95, 0.55);
        wing.position.set(s * 0.42, 0.95, 0);
        g.add(wing);
    }
    // 红色尾下羽
    const tailRed = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.18, 0.18), beakTip);
    tailRed.position.set(0, 0.65, -0.3);
    g.add(tailRed);
    // 树枝（脚下站立）
    const branch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 0.7, 8),
        new THREE.MeshStandardMaterial({ color: 0x5a3a1e })
    );
    branch.rotation.z = Math.PI / 2;
    branch.position.y = 0.55;
    g.add(branch);
    // 脚抓
    for (let s of [-1, 1]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.18, 6), beakMat);
        foot.position.set(s * 0.1, 0.65, 0);
        g.add(foot);
    }
    return g;
}

// ---- 道路（带路沿+虚线） ----
function createRoad(from, to) {
    const group = new THREE.Group();
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const length = Math.sqrt(dx * dx + dz * dz);
    const angle = Math.atan2(dz, dx);

    // 主路
    const road = new THREE.Mesh(
        new THREE.PlaneGeometry(length, 4),
        new THREE.MeshStandardMaterial({ color: 0xb5aea3, roughness: 0.9 })
    );
    road.rotation.x = -Math.PI / 2;
    road.rotation.z = -angle;
    road.position.set((from.x + to.x) / 2, 0.04, (from.z + to.z) / 2);
    road.receiveShadow = true;
    group.add(road);

    // 路沿
    for (let s of [-1, 1]) {
        const kerb = new THREE.Mesh(
            new THREE.PlaneGeometry(length, 0.3),
            new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.8 })
        );
        kerb.rotation.x = -Math.PI / 2;
        kerb.rotation.z = -angle;
        const mx = (from.x + to.x) / 2;
        const mz = (from.z + to.z) / 2;
        const nx = -Math.sin(angle) * 2.15 * s;
        const nz = Math.cos(angle) * 2.15 * s;
        kerb.position.set(mx + nx, 0.045, mz + nz);
        group.add(kerb);
    }

    // 中线虚线
    const dashCount = Math.floor(length / 3);
    for (let i = 0; i < dashCount; i++) {
        const t = (i + 0.5) / dashCount;
        const dash = new THREE.Mesh(
            new THREE.PlaneGeometry(1.2, 0.15),
            new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.6 })
        );
        dash.rotation.x = -Math.PI / 2;
        dash.rotation.z = -angle;
        dash.position.set(
            from.x + (to.x - from.x) * t,
            0.05,
            from.z + (to.z - from.z) * t
        );
        group.add(dash);
    }

    return group;
}

// ---- 阔叶树 ----
function createTree() {
    const g = new THREE.Group();
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a3a1e, roughness: 0.95 });
    const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.45, 2.5, 10),
        trunkMat
    );
    trunk.position.y = 1.25;
    trunk.castShadow = true;
    g.add(trunk);

    const leavesColors = [0x2d6a2d, 0x3e8e41, 0x4a9b3a, 0x5da84a, 0x2f7d32];
    const color = leavesColors[Math.floor(Math.random() * leavesColors.length)];
    const leavesMat = new THREE.MeshStandardMaterial({
        color, roughness: 0.85, flatShading: true
    });

    // 多个球簇形成树冠
    for (let i = 0; i < 5; i++) {
        const leaves = new THREE.Mesh(
            new THREE.SphereGeometry(0.9 + Math.random() * 0.5, 10, 8),
            leavesMat
        );
        leaves.position.set(
            (Math.random() - 0.5) * 0.9,
            2.6 + Math.random() * 0.9,
            (Math.random() - 0.5) * 0.9
        );
        leaves.castShadow = true;
        g.add(leaves);
    }
    return g;
}

// ---- 松树 ----
function createPineTree() {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.35, 2.5, 8),
        new THREE.MeshStandardMaterial({ color: 0x5a3a1e, roughness: 0.95 })
    );
    trunk.position.y = 1.25;
    trunk.castShadow = true;
    g.add(trunk);

    const pineMat = new THREE.MeshStandardMaterial({
        color: 0x1e5128, roughness: 0.85, flatShading: true
    });
    // 三层圆锥
    for (let i = 0; i < 3; i++) {
        const cone = new THREE.Mesh(
            new THREE.ConeGeometry(1.3 - i * 0.3, 1.4, 10),
            pineMat
        );
        cone.position.y = 2.3 + i * 1;
        cone.castShadow = true;
        g.add(cone);
    }
    return g;
}

// ---- 灌木 ----
function createBush() {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
        color: 0x4d7c0f, roughness: 0.9, flatShading: true
    });
    for (let i = 0; i < 4; i++) {
        const b = new THREE.Mesh(
            new THREE.SphereGeometry(0.5 + Math.random() * 0.3, 8, 6),
            mat
        );
        b.position.set(
            (Math.random() - 0.5) * 0.8,
            0.4 + Math.random() * 0.2,
            (Math.random() - 0.5) * 0.8
        );
        b.castShadow = true;
        g.add(b);
    }
    return g;
}

// ---- 小花 ----
function createFlower() {
    const g = new THREE.Group();
    const colors = [0xff1493, 0xff4500, 0xffff00, 0xff69b4, 0x9400d3, 0xffffff];
    const color = colors[Math.floor(Math.random() * colors.length)];
    // 茎
    const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.4, 4),
        new THREE.MeshStandardMaterial({ color: 0x228b22 })
    );
    stem.position.y = 0.2;
    g.add(stem);
    // 花瓣（5片）
    for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const petal = new THREE.Mesh(
            new THREE.SphereGeometry(0.08, 8, 6),
            new THREE.MeshStandardMaterial({
                color, emissive: color, emissiveIntensity: 0.15
            })
        );
        petal.position.set(Math.cos(angle) * 0.1, 0.42, Math.sin(angle) * 0.1);
        g.add(petal);
    }
    // 花心
    const center = new THREE.Mesh(
        new THREE.SphereGeometry(0.05, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0xffd700 })
    );
    center.position.y = 0.42;
    g.add(center);
    return g;
}

// ---- 云 ----
function createCloud() {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff, transparent: true, opacity: 0.92, roughness: 1
    });
    for (let i = 0; i < 6; i++) {
        const part = new THREE.Mesh(
            new THREE.SphereGeometry(1.8 + Math.random() * 1.4, 10, 8),
            mat
        );
        part.position.set(
            i * 1.7 - 4,
            Math.random() * 0.8,
            Math.random() * 2.2 - 1.1
        );
        g.add(part);
    }
    return g;
}

// ---- 飞鸟（剪影） ----
function createBird() {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x1f2937 });
    // 身体
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), mat);
    body.scale.set(1, 0.6, 1.5);
    g.add(body);
    // 翅膀
    for (let s of [-1, 1]) {
        const wing = new THREE.Mesh(
            new THREE.BoxGeometry(0.7, 0.05, 0.3),
            mat
        );
        wing.position.set(s * 0.5, 0, 0);
        g.add(wing);
    }
    g.userData.wings = g.children.slice(1);
    return g;
}