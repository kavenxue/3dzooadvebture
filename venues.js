// 场馆和动物数据
//
// 坐标说明：
//   - position 为 3D 游戏世界中的实际坐标（受游戏世界尺寸限制，单位为"游戏单位"）。
//   - meters   为该场馆相对喷泉的"地图导览距离（真实米数）"，用于面板和小地图标签显示。
//     若未填写，UI 将使用 position 直接距离作为米数。
//
// 当前游戏世界半径约 ±100 单位。为兼容用户指定的"百米~千米级"导览距离，
// 在 4 个被显式指定方位的场馆上采用缩放系数 SCALE（真实米数 × SCALE = 游戏坐标）：
//   SCALE = 0.1（即 10m 真实距离 ≈ 1 游戏单位）
//
// 方位约定（与 bearing.js 一致）：
//   bearing=0° 正北（-Z），90° 正东（+X），180° 正南（+Z），270° 正西（-X）
//   x = sin(bearing) × r，z = -cos(bearing) × r
export const VENUES = [
    {
        id: 'lion',
        name: '狮子馆',
        icon: '🦁',
        subtitle: '草原之王',
        // 北偏东 45°，距离喷泉 700m
        position: { x: 49.50, z: -49.50 },
        meters: 700,
        color: 0xd4a017,
        buildingColor: 0xf4a261,
        desc: '狮子是非洲草原上最著名的大型猫科动物，以家族群居方式生活。雄狮拥有标志性的鬃毛，咆哮声可传5公里之远。狮群由母狮负责大部分狩猎工作，雄狮则保护领地。',
        life: '10-14年',
        habitat: '非洲草原',
        diet: '肉食性',
        fact: '狮子是唯一群居的猫科动物，一个狮群通常有10-20只成员。'
    },
    {
        id: 'elephant',
        name: '大象馆',
        icon: '🐘',
        subtitle: '陆地巨兽',
        position: { x: -70, z: -40 },
        // 未显式指定，沿用原坐标，meters 与坐标距离一致
        color: 0x808080,
        buildingColor: 0xa8a29e,
        desc: '大象是陆地上最大的哺乳动物，拥有惊人的记忆力和复杂的社会结构。它们用灵活的长鼻子进行觅食、喝水和交流，并通过次声波进行远距离通讯。',
        life: '60-70年',
        habitat: '非洲与亚洲',
        diet: '草食性',
        fact: '大象每天需要饮用200升水，进食150公斤食物。'
    },
    {
        id: 'zebra',
        name: '斑马馆',
        icon: '🦓',
        subtitle: '黑白条纹精灵',
        // 西偏南 30°（bearing = 270° - 30° = 240°），距离喷泉 800m
        position: { x: -69.28, z: 40.00 },
        meters: 800,
        color: 0x2a2a2a,
        buildingColor: 0xe5e7eb,
        desc: '斑马是非洲草原上极具辨识度的奇蹄目动物，黑白相间的条纹是其最显著特征。研究表明，这些条纹能够混淆捕食者视线、驱赶蚊蝇并帮助散热。斑马群体合作觅食，对外敌警觉性极高。',
        life: '20-30年',
        habitat: '非洲草原',
        diet: '草食性',
        fact: '每只斑马的条纹都是独一无二的，就像人类的指纹一样。'
    },
    {
        id: 'panda',
        name: '熊猫馆',
        icon: '🐼',
        subtitle: '国宝萌主',
        // 北偏东 20°，距离喷泉 900m
        position: { x: 30.78, z: -84.57 },
        meters: 900,
        color: 0x2d2d2d,
        buildingColor: 0xf3e8ff,
        desc: '大熊猫是中国独有的珍稀动物，被誉为"活化石"。虽然属于食肉目，但99%的食物是竹子。它们黑白分明的外形和憨态可掬的动作深受全世界人民喜爱。',
        life: '20-30年',
        habitat: '中国四川',
        diet: '以竹为主',
        fact: '大熊猫每天要吃12-38公斤的竹子，一天中有14小时在进食。'
    },
    {
        id: 'penguin',
        name: '企鹅馆',
        icon: '🐧',
        subtitle: '南极绅士',
        position: { x: 0, z: 85 },
        // 未显式指定，沿用原坐标
        color: 0x1e3a8a,
        buildingColor: 0xbae6fd,
        desc: '企鹅是一种不会飞但非常擅长游泳的鸟类，主要分布在南半球。它们的翅膀进化成了鳍状，能在水中以每小时36公里的速度游动。企鹅通过紧密排列的羽毛保持体温。',
        life: '15-20年',
        habitat: '南极及南半球',
        diet: '鱼类、磷虾',
        fact: '帝企鹅父亲会在最严寒的冬天孤身孵蛋长达65天。'
    },
    {
        id: 'monkey',
        name: '猴子馆',
        icon: '🐵',
        subtitle: '丛林精灵',
        // 南偏东 45°（bearing = 135°），距离喷泉 1500m
        position: { x: 106.07, z: 106.07 },
        meters: 1500,
        color: 0x8b4513,
        buildingColor: 0xfcd34d,
        desc: '猴类是灵长目的成员，以智慧和灵活性著称。它们生活在世界各地的森林中，擅长攀爬和使用工具。猴群有复杂的社会等级和丰富的肢体语言交流方式。',
        life: '15-25年',
        habitat: '热带雨林',
        diet: '杂食性',
        fact: '卷尾猴会用石头砸开坚果，展现了惊人的工具使用能力。'
    }
];

export const FOUNTAIN_POS = { x: 0, z: 0 };

// 计算"显示距离（米）"：优先使用 venue.meters，否则用 position 的直接距离
export function getVenueMeters(venue) {
    if (typeof venue.meters === 'number') return venue.meters;
    const dx = venue.position.x - FOUNTAIN_POS.x;
    const dz = venue.position.z - FOUNTAIN_POS.z;
    return Math.sqrt(dx * dx + dz * dz);
}

// 由"任意点"到场馆的"显示距离（米）"。
// 当场馆设置了 meters 时，等比例换算（保持显示米数与游戏世界距离的比例一致）
export function getDisplayDistanceTo(venue, fromX, fromZ) {
    const dx = venue.position.x - fromX;
    const dz = venue.position.z - fromZ;
    const realDist = Math.sqrt(dx * dx + dz * dz);
    if (typeof venue.meters === 'number') {
        // 计算同比例换算系数：venue.meters / |venue.position|
        const ox = venue.position.x - FOUNTAIN_POS.x;
        const oz = venue.position.z - FOUNTAIN_POS.z;
        const baseLen = Math.sqrt(ox * ox + oz * oz) || 1;
        const ratio = venue.meters / baseLen;
        return realDist * ratio;
    }
    return realDist;
}
