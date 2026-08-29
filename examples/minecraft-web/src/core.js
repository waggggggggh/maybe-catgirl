/* ============================================================
   core.js — 常量、方块定义、随机数与噪声（纯逻辑，可被 Node 测试）
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC || (root.MC = {});

  // ---------- 世界尺寸（经典版为有限世界）----------
  MC.W = 256;            // X 轴方块数
  MC.D = 256;            // Z 轴方块数
  MC.H = 80;             // 高度
  MC.CHUNK = 16;         // 区块边长
  MC.CXS = MC.W / MC.CHUNK;   // X 方向区块数 = 16
  MC.CZS = MC.D / MC.CHUNK;   // Z 方向区块数 = 16
  MC.WATER_LEVEL = 30;
  MC.SNOW_LINE = 58;

  // ---------- 方块 ID ----------
  const B = MC.BID = {
    AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SAND: 4, WATER: 5, BEDROCK: 6,
    LOG: 7, LEAVES: 8, PLANK: 9, COBBLE: 10, GLASS: 11, COAL: 12, IRON: 13,
    GOLD: 14, DIAMOND: 15, SNOW: 16, DANDELION: 17, POPPY: 18, TALLGRASS: 19,
    CACTUS: 20, GRAVEL: 21, BIRCH_LOG: 22, BIRCH_LEAVES: 23, TORCH: 24,
    LAVA: 25, AZURE: 26, BRICK: 27, BOOKSHELF: 28, CRAFT_TABLE: 29,
    FURNACE: 30,
    WOOL_WHITE: 31, WOOL_RED: 32, WOOL_ORANGE: 33, WOOL_YELLOW: 34,
    WOOL_GREEN: 35, WOOL_BLUE: 36, WOOL_PURPLE: 37,
    TNT: 38, SAPLING: 39, FENCE: 40, DOOR: 41, DOOR_OPEN: 42,
    FARMLAND: 43,
    WHEAT0: 44, WHEAT1: 45, WHEAT2: 46, WHEAT3: 47,
    WHEAT4: 48, WHEAT5: 49, WHEAT6: 50, WHEAT7: 51,
    BED: 52, FIRE: 53, OBSIDIAN: 54
  };

  // ---------- 物品 ID（非方块物品从 100 开始）----------
  const I = MC.IID = {
    WOOD_PICK: 100, WOOD_AXE: 101, WOOD_SHOVEL: 102, WOOD_SWORD: 103,
    STONE_PICK: 104, STONE_AXE: 105, STONE_SHOVEL: 106, STONE_SWORD: 107,
    PORKCHOP: 108, COAL: 109, STICK: 110,
    IRON_PICK: 114, IRON_AXE: 115, IRON_SHOVEL: 116, IRON_SWORD: 117,
    IRON_INGOT: 118, GOLD_INGOT: 119, COOKED_PORK: 120,
    GUNPOWDER: 121, BONE: 122, BONEMEAL: 123,
    BOW: 124, ARROW: 125, BUCKET: 126, WATER_BUCKET: 127, LAVA_BUCKET: 128,
    WOOD_HOE: 129, STONE_HOE: 130, IRON_HOE: 131,
    SEEDS: 132, WHEAT: 133, BREAD: 134, STRING: 135,
    LEATHER: 136, BEEF: 137, COOKED_BEEF: 138,
    LEATHER_HELMET: 139, LEATHER_CHEST: 140, LEATHER_LEGS: 141, LEATHER_BOOTS: 142,
    IRON_HELMET: 143, IRON_CHEST: 144, IRON_LEGS: 145, IRON_BOOTS: 146,
    FISHING_ROD: 147, FISH: 148, COOKED_FISH: 149,
    FLINT_STEEL: 150
  };

  // ---------- 方块属性表 ----------
  // opaque: 遮挡光线与贴脸隐藏  solid: 有碰撞  cross: 十字植物
  // fluid: 液体  emit: 发光等级  tint: 随生态着色
  const BL = MC.BLOCKS = [];
  function def(id, name, cfg) { cfg.id = id; cfg.name = name; BL[id] = cfg; }
  def(B.AIR, '空气', { opaque: false, solid: false });
  def(B.GRASS, '草方块', { opaque: true, solid: true, tint: true, faces: { top: 'grassTop', side: 'grassSide', bottom: 'dirt' }, icon: 'grassSide' });
  def(B.DIRT, '泥土', { opaque: true, solid: true, faces: 'dirt', icon: 'dirt' });
  def(B.STONE, '石头', { opaque: true, solid: true, faces: 'stone', icon: 'stone' });
  def(B.SAND, '沙子', { opaque: true, solid: true, faces: 'sand', icon: 'sand' });
  def(B.WATER, '水', { opaque: false, solid: false, fluid: true, faces: 'water', icon: 'water' });
  def(B.BEDROCK, '基岩', { opaque: true, solid: true, faces: 'bedrock', icon: 'bedrock' });
  def(B.LOG, '橡木原木', { opaque: true, solid: true, faces: { top: 'logTop', side: 'logSide' }, icon: 'logSide' });
  def(B.LEAVES, '橡树树叶', { opaque: true, solid: true, tint: true, faces: 'leaves', icon: 'leaves' });
  def(B.PLANK, '橡木木板', { opaque: true, solid: true, faces: 'plank', icon: 'plank' });
  def(B.COBBLE, '圆石', { opaque: true, solid: true, faces: 'cobble', icon: 'cobble' });
  def(B.GLASS, '玻璃', { opaque: false, solid: true, faces: 'glass', icon: 'glass' });
  def(B.COAL, '煤矿石', { opaque: true, solid: true, faces: 'coal', icon: 'coal' });
  def(B.IRON, '铁矿石', { opaque: true, solid: true, faces: 'iron', icon: 'iron' });
  def(B.GOLD, '金矿石', { opaque: true, solid: true, faces: 'gold', icon: 'gold' });
  def(B.DIAMOND, '钻石矿石', { opaque: true, solid: true, faces: 'diamond', icon: 'diamond' });
  def(B.SNOW, '雪块', { opaque: true, solid: true, faces: 'snow', icon: 'snow' });
  def(B.DANDELION, '蒲公英', { opaque: false, solid: false, cross: true, faces: 'dandelion', icon: 'dandelion' });
  def(B.POPPY, '虞美人', { opaque: false, solid: false, cross: true, faces: 'poppy', icon: 'poppy' });
  def(B.TALLGRASS, '草丛', { opaque: false, solid: false, cross: true, tint: true, faces: 'tallgrass', icon: 'tallgrass' });
  def(B.CACTUS, '仙人掌', { opaque: true, solid: true, faces: 'cactus', icon: 'cactus' });
  def(B.GRAVEL, '沙砾', { opaque: true, solid: true, faces: 'gravel', icon: 'gravel' });
  def(B.BIRCH_LOG, '白桦原木', { opaque: true, solid: true, faces: { top: 'birchLogTop', side: 'birchLogSide' }, icon: 'birchLogSide' });
  def(B.BIRCH_LEAVES, '白桦树叶', { opaque: true, solid: true, tint: true, faces: 'birchLeaves', icon: 'birchLeaves' });
  def(B.TORCH, '火把', { opaque: false, solid: false, special: 'torch', emit: 14, faces: 'torchFlame', icon: 'torchFlame' });
  def(B.LAVA, '岩浆', { opaque: false, solid: false, fluid: true, emit: 15, faces: 'lava', icon: 'lava' });
  def(B.AZURE, '蓝花美耳草', { opaque: false, solid: false, cross: true, faces: 'azure', icon: 'azure' });
  def(B.BRICK, '红砖块', { opaque: true, solid: true, faces: 'brick', icon: 'brick' });
  def(B.BOOKSHELF, '书架', { opaque: true, solid: true, faces: 'bookshelf', icon: 'bookshelf' });
  def(B.CRAFT_TABLE, '工作台', { opaque: true, solid: true, faces: { top: 'craftTable', side: 'craftTableSide', bottom: 'plank' }, icon: 'craftTable' });
  def(B.FURNACE, '熔炉', { opaque: true, solid: true, faces: { top: 'furnaceTop', side: 'furnaceSide', bottom: 'stone' }, icon: 'furnaceSide' });
  def(B.WOOL_WHITE, '白色羊毛', { opaque: true, solid: true, faces: 'woolWhite', icon: 'woolWhite' });
  def(B.WOOL_RED, '红色羊毛', { opaque: true, solid: true, faces: 'woolRed', icon: 'woolRed' });
  def(B.WOOL_ORANGE, '橙色羊毛', { opaque: true, solid: true, faces: 'woolOrange', icon: 'woolOrange' });
  def(B.WOOL_YELLOW, '黄色羊毛', { opaque: true, solid: true, faces: 'woolYellow', icon: 'woolYellow' });
  def(B.WOOL_GREEN, '绿色羊毛', { opaque: true, solid: true, faces: 'woolGreen', icon: 'woolGreen' });
  def(B.WOOL_BLUE, '蓝色羊毛', { opaque: true, solid: true, faces: 'woolBlue', icon: 'woolBlue' });
  def(B.WOOL_PURPLE, '紫色羊毛', { opaque: true, solid: true, faces: 'woolPurple', icon: 'woolPurple' });
  def(B.TNT, 'TNT', { opaque: true, solid: true, faces: { top: 'tntTop', side: 'tntSide', bottom: 'tntSide' }, icon: 'tntSide' });
  def(B.SAPLING, '树苗', { opaque: false, solid: false, cross: true, tint: true, faces: 'sapling', icon: 'sapling' });
  def(B.FENCE, '栅栏', { opaque: false, solid: true, special: 'fence', faces: 'fence', icon: 'fence' });
  def(B.DOOR, '木门', { opaque: true, solid: true, special: 'door', faces: 'door', icon: 'door' });
  def(B.DOOR_OPEN, '木门(开)', { opaque: false, solid: false, special: 'doorOpen', faces: 'door', icon: 'door', hidden: true });
  def(B.FARMLAND, '耕地', { opaque: true, solid: true, faces: { top: 'farmland', side: 'dirt', bottom: 'dirt' }, icon: 'farmland' });
  def(B.BED, '床', { opaque: true, solid: true, special: 'bed', faces: 'bed', icon: 'bed' });
  def(B.FIRE, '火', { opaque: false, solid: false, special: 'fire', emit: 14, faces: 'fire', icon: 'fire', hidden: true });
  def(B.OBSIDIAN, '黑曜石', { opaque: true, solid: true, faces: 'obsidian', icon: 'obsidian' });

  // 可燃方块（可被火引燃/蔓延；TNT 单独处理为引燃爆炸）
  MC.FLAMMABLE = {};
  for (const id of [B.PLANK, B.LOG, B.BIRCH_LOG, B.LEAVES, B.BIRCH_LEAVES,
    B.WOOL_WHITE, B.WOOL_RED, B.WOOL_ORANGE, B.WOOL_YELLOW,
    B.WOOL_GREEN, B.WOOL_BLUE, B.WOOL_PURPLE,
    B.BOOKSHELF, B.FENCE, B.CRAFT_TABLE, B.BED]) {
    MC.FLAMMABLE[id] = true;
  }
  for (let s = 0; s < 8; s++) {
    def(B.WHEAT0 + s, '小麦(阶段' + (s + 1) + '/8)', {
      opaque: false, solid: false, special: 'wheat', stage: s, faces: 'wheat',
      icon: 'wheat', hidden: true, breakId: B.WHEAT0 + s
    });
  }
  MC.BLOCKS[B.WHEAT7].name = '成熟的小麦';

  // ---------- 物品注册表 ----------
  // stack: 每格最大堆叠  block: 可放置的方块  tool: {kind, tier, speed, dmg, dur}
  // food: {heal}（回复的心数×2 = 生命值）
  const IT = MC.ITEMS = [];
  function defItem(id, name, cfg) { cfg.id = id; cfg.name = name; IT[id] = cfg; }
  for (let id = 1; id <= 54; id++) {
    if (id === B.AIR) continue;
    const bl = BL[id];
    defItem(id, bl.name, {
      stack: 64,
      block: id === B.DOOR_OPEN ? B.DOOR : id,
      icon: bl.icon,
      hard: id === B.WATER || id === B.LAVA ? 0 : 1
    });
  }
  defItem(B.LEAVES, '橡树树叶', { stack: 64, block: B.LEAVES, icon: 'leaves' });
  defItem(B.BIRCH_LEAVES, '白桦树叶', { stack: 64, block: B.BIRCH_LEAVES, icon: 'birchLeaves' });
  defItem(B.STONE, '石头', { stack: 64, block: B.STONE, icon: 'stone' });
  defItem(B.GRASS, '草方块', { stack: 64, block: B.GRASS, icon: 'grassSide' });
  defItem(I.WOOD_PICK, '木镐', { stack: 1, tool: { kind: 'pick', tier: 1, speed: 2.5, dmg: 2, dur: 60 }, icon: 'woodPick' });
  defItem(I.WOOD_AXE, '木斧', { stack: 1, tool: { kind: 'axe', tier: 1, speed: 2.5, dmg: 3, dur: 60 }, icon: 'woodAxe' });
  defItem(I.WOOD_SHOVEL, '木锹', { stack: 1, tool: { kind: 'shovel', tier: 1, speed: 3, dmg: 1.5, dur: 60 }, icon: 'woodShovel' });
  defItem(I.WOOD_SWORD, '木剑', { stack: 1, tool: { kind: 'sword', tier: 1, speed: 1, dmg: 4, dur: 60 }, icon: 'woodSword' });
  defItem(I.STONE_PICK, '石镐', { stack: 1, tool: { kind: 'pick', tier: 2, speed: 4, dmg: 3, dur: 132 }, icon: 'stonePick' });
  defItem(I.STONE_AXE, '石斧', { stack: 1, tool: { kind: 'axe', tier: 2, speed: 4, dmg: 4, dur: 132 }, icon: 'stoneAxe' });
  defItem(I.STONE_SHOVEL, '石锹', { stack: 1, tool: { kind: 'shovel', tier: 2, speed: 4, dmg: 2.5, dur: 132 }, icon: 'stoneShovel' });
  defItem(I.STONE_SWORD, '石剑', { stack: 1, tool: { kind: 'sword', tier: 2, speed: 1, dmg: 5, dur: 132 }, icon: 'stoneSword' });
  defItem(I.PORKCHOP, '生猪排', { stack: 64, food: { heal: 8 }, icon: 'porkchop' });
  defItem(I.COAL, '煤炭', { stack: 64, icon: 'coalItem' });
  defItem(I.STICK, '木棍', { stack: 64, icon: 'stick' });
  defItem(I.IRON_PICK, '铁镐', { stack: 1, tool: { kind: 'pick', tier: 3, speed: 6, dmg: 4, dur: 251 }, icon: 'ironPick' });
  defItem(I.IRON_AXE, '铁斧', { stack: 1, tool: { kind: 'axe', tier: 3, speed: 6, dmg: 5, dur: 251 }, icon: 'ironAxe' });
  defItem(I.IRON_SHOVEL, '铁锹', { stack: 1, tool: { kind: 'shovel', tier: 3, speed: 6, dmg: 3.5, dur: 251 }, icon: 'ironShovel' });
  defItem(I.IRON_SWORD, '铁剑', { stack: 1, tool: { kind: 'sword', tier: 3, speed: 1, dmg: 6, dur: 251 }, icon: 'ironSword' });
  defItem(I.IRON_INGOT, '铁锭', { stack: 64, icon: 'ironIngot' });
  defItem(I.GOLD_INGOT, '金锭', { stack: 64, icon: 'goldIngot' });
  defItem(I.COOKED_PORK, '熟猪排', { stack: 64, food: { heal: 12 }, icon: 'cookedPork' });
  defItem(I.GUNPOWDER, '火药', { stack: 64, icon: 'gunpowder' });
  defItem(I.BONE, '骨头', { stack: 64, icon: 'bone' });
  defItem(I.BONEMEAL, '骨粉', { stack: 64, icon: 'bonemeal' });
  defItem(I.BOW, '弓', { stack: 1, tool: { kind: 'bow', tier: 0, speed: 1, dmg: 0, dur: 385 }, icon: 'bow' });
  defItem(I.ARROW, '箭', { stack: 64, icon: 'arrowItem' });
  defItem(I.BUCKET, '铁桶', { stack: 16, icon: 'bucket' });
  defItem(I.WATER_BUCKET, '水桶', { stack: 1, icon: 'waterBucket' });
  defItem(I.LAVA_BUCKET, '岩浆桶', { stack: 1, icon: 'lavaBucket' });
  defItem(I.WOOD_HOE, '木锄', { stack: 1, tool: { kind: 'hoe', tier: 1, speed: 1, dmg: 1, dur: 60 }, icon: 'woodHoe' });
  defItem(I.STONE_HOE, '石锄', { stack: 1, tool: { kind: 'hoe', tier: 2, speed: 1, dmg: 1.5, dur: 132 }, icon: 'stoneHoe' });
  defItem(I.IRON_HOE, '铁锄', { stack: 1, tool: { kind: 'hoe', tier: 3, speed: 1, dmg: 2, dur: 251 }, icon: 'ironHoe' });
  defItem(I.SEEDS, '小麦种子', { stack: 64, icon: 'seeds' });
  defItem(I.WHEAT, '小麦', { stack: 64, icon: 'wheatItem' });
  defItem(I.BREAD, '面包', { stack: 64, food: { heal: 10 }, icon: 'bread' });
  defItem(I.STRING, '线', { stack: 64, icon: 'string' });
  defItem(I.LEATHER, '皮革', { stack: 64, icon: 'leather' });
  defItem(I.BEEF, '生牛肉', { stack: 64, food: { heal: 6 }, icon: 'beef' });
  defItem(I.COOKED_BEEF, '牛排', { stack: 64, food: { heal: 10 }, icon: 'cookedBeef' });
  const armorDefs = [
    [I.LEATHER_HELMET, '皮革帽子', 'helmet', 1, 55, 'leatherHelmet'],
    [I.LEATHER_CHEST, '皮革外套', 'chest', 3, 80, 'leatherChest'],
    [I.LEATHER_LEGS, '皮革裤子', 'leggings', 2, 75, 'leatherLegs'],
    [I.LEATHER_BOOTS, '皮革靴子', 'boots', 1, 65, 'leatherBoots'],
    [I.IRON_HELMET, '铁头盔', 'helmet', 2, 165, 'ironHelmet'],
    [I.IRON_CHEST, '铁胸甲', 'chest', 6, 240, 'ironChest'],
    [I.IRON_LEGS, '铁护腿', 'leggings', 5, 225, 'ironLegs'],
    [I.IRON_BOOTS, '铁靴子', 'boots', 2, 195, 'ironBoots']
  ];
  for (const a of armorDefs) {
    defItem(a[0], a[1], { stack: 1, armor: { kind: a[2], points: a[3], dur: a[4] }, icon: a[5] });
  }
  defItem(I.FISHING_ROD, '钓鱼竿', { stack: 1, tool: { kind: 'rod', tier: 0, speed: 1, dmg: 0, dur: 65 }, icon: 'fishingRod' });
  defItem(I.FISH, '生鱼', { stack: 64, food: { heal: 4 }, icon: 'fish' });
  defItem(I.COOKED_FISH, '熟鱼', { stack: 64, food: { heal: 8 }, icon: 'cookedFish' });
  defItem(I.FLINT_STEEL, '打火石', { stack: 1, tool: { kind: 'flint', tier: 0, speed: 1, dmg: 0, dur: 65 }, icon: 'flintSteel' });

  // ---------- 挖掘时间与掉落表 ----------
  // breakTime(id): 徒手挖掘时间（秒）；toolNeed: 需要镐类工具的等级（0=不需要）
  MC.BREAK = {};
  function defBreak(id, time, need, tool) {
    MC.BREAK[id] = { time: time, need: need || 0, tool: tool || null };
  }
  defBreak(B.GRASS, 0.5, 0, 'shovel');
  defBreak(B.DIRT, 0.5, 0, 'shovel');
  defBreak(B.SAND, 0.45, 0, 'shovel');
  defBreak(B.GRAVEL, 0.55, 0, 'shovel');
  defBreak(B.SNOW, 0.4, 0, 'shovel');
  defBreak(B.LOG, 1.4, 0, 'axe');
  defBreak(B.BIRCH_LOG, 1.4, 0, 'axe');
  defBreak(B.PLANK, 1.4, 0, 'axe');
  defBreak(B.BOOKSHELF, 1.3, 0, 'axe');
  defBreak(B.CRAFT_TABLE, 1.4, 0, 'axe');
  defBreak(B.CACTUS, 0.4, 0, null);
  defBreak(B.LEAVES, 0.2, 0, null);
  defBreak(B.BIRCH_LEAVES, 0.2, 0, null);
  defBreak(B.GLASS, 0.2, 0, null);
  defBreak(B.TORCH, 0.1, 0, null);
  defBreak(B.DANDELION, 0.05, 0, null);
  defBreak(B.POPPY, 0.05, 0, null);
  defBreak(B.AZURE, 0.05, 0, null);
  defBreak(B.TALLGRASS, 0.05, 0, null);
  defBreak(B.STONE, 3.5, 1, 'pick');
  defBreak(B.COBBLE, 3.5, 1, 'pick');
  defBreak(B.BRICK, 3.5, 1, 'pick');
  defBreak(B.FURNACE, 3.5, 1, 'pick');
  defBreak(B.COAL, 4, 1, 'pick');
  defBreak(B.IRON, 4.5, 1, 'pick');
  defBreak(B.GOLD, 4.5, 1, 'pick');
  defBreak(B.DIAMOND, 5, 1, 'pick');
  defBreak(B.BEDROCK, Infinity, 99, null);
  defBreak(B.WOOL_WHITE, 0.8, 0, null);
  defBreak(B.WOOL_RED, 0.8, 0, null);
  defBreak(B.WOOL_ORANGE, 0.8, 0, null);
  defBreak(B.WOOL_YELLOW, 0.8, 0, null);
  defBreak(B.WOOL_GREEN, 0.8, 0, null);
  defBreak(B.WOOL_BLUE, 0.8, 0, null);
  defBreak(B.WOOL_PURPLE, 0.8, 0, null);
  defBreak(B.TNT, 0.1, 0, null);
  defBreak(B.SAPLING, 0.05, 0, null);
  defBreak(B.FENCE, 2, 0, 'axe');
  defBreak(B.DOOR, 2.5, 0, 'axe');
  defBreak(B.DOOR_OPEN, 2.5, 0, 'axe');
  defBreak(B.FARMLAND, 0.6, 0, 'shovel');
  defBreak(B.BED, 0.5, 0, null);
  defBreak(B.FIRE, 0.05, 0, null);
  defBreak(B.OBSIDIAN, 10, 3, 'pick');
  for (let s = 0; s < 8; s++) defBreak(B.WHEAT0 + s, 0.05, 0, null);

  // 破坏方块后掉落的物品；格式 [物品ID, 数量] 或 {item, n, chance(概率)}
  MC.DROPS = {};
  MC.DROPS[B.GRASS] = [B.DIRT, 1];
  MC.DROPS[B.DIRT] = [B.DIRT, 1];
  MC.DROPS[B.STONE] = [B.COBBLE, 1];
  MC.DROPS[B.SAND] = [B.SAND, 1];
  MC.DROPS[B.GRAVEL] = [B.GRAVEL, 1];
  MC.DROPS[B.SNOW] = [B.SNOW, 1];
  MC.DROPS[B.LOG] = [B.LOG, 1];
  MC.DROPS[B.BIRCH_LOG] = [B.BIRCH_LOG, 1];
  MC.DROPS[B.PLANK] = [B.PLANK, 1];
  MC.DROPS[B.COBBLE] = [B.COBBLE, 1];
  MC.DROPS[B.BRICK] = [B.BRICK, 1];
  MC.DROPS[B.BOOKSHELF] = [B.BOOKSHELF, 1];
  MC.DROPS[B.CRAFT_TABLE] = [B.CRAFT_TABLE, 1];
  MC.DROPS[B.FURNACE] = [B.FURNACE, 1];
  MC.DROPS[B.WOOL_WHITE] = [B.WOOL_WHITE, 1];
  MC.DROPS[B.WOOL_RED] = [B.WOOL_RED, 1];
  MC.DROPS[B.WOOL_ORANGE] = [B.WOOL_ORANGE, 1];
  MC.DROPS[B.WOOL_YELLOW] = [B.WOOL_YELLOW, 1];
  MC.DROPS[B.WOOL_GREEN] = [B.WOOL_GREEN, 1];
  MC.DROPS[B.WOOL_BLUE] = [B.WOOL_BLUE, 1];
  MC.DROPS[B.WOOL_PURPLE] = [B.WOOL_PURPLE, 1];
  MC.DROPS[B.TNT] = [B.TNT, 1];
  MC.DROPS[B.SAPLING] = [B.SAPLING, 1];
  MC.DROPS[B.FENCE] = [B.FENCE, 1];
  MC.DROPS[B.DOOR] = [B.DOOR, 1];
  MC.DROPS[B.DOOR_OPEN] = [B.DOOR, 1];
  MC.DROPS[B.FARMLAND] = [B.DIRT, 1];
  MC.DROPS[B.BED] = [B.BED, 1];
  MC.DROPS[B.OBSIDIAN] = [B.OBSIDIAN, 1];
  MC.DROPS[B.FIRE] = null;
  MC.DROPS[B.TALLGRASS] = { item: I.SEEDS, n: 1, chance: 0.35 };
  for (let s = 0; s < 8; s++) MC.DROPS[B.WHEAT0 + s] = null; // 小麦掉落由游戏特殊处理
  MC.DROPS[B.COAL] = [I.COAL, 1];
  MC.DROPS[B.IRON] = [B.IRON, 1];
  MC.DROPS[B.GOLD] = [B.GOLD, 1];
  MC.DROPS[B.DIAMOND] = [B.DIAMOND, 1];
  MC.DROPS[B.CACTUS] = [B.CACTUS, 1];
  MC.DROPS[B.TORCH] = [B.TORCH, 1];
  MC.DROPS[B.LEAVES] = { item: B.SAPLING, n: 1, chance: 0.06 };
  MC.DROPS[B.BIRCH_LEAVES] = { item: B.SAPLING, n: 1, chance: 0.06 };
  MC.DROPS[B.GLASS] = null;
  MC.DROPS[B.DANDELION] = null;
  MC.DROPS[B.POPPY] = null;
  MC.DROPS[B.AZURE] = null;
  MC.DROPS[B.TALLGRASS] = null;

  // ---------- 熔炉：冶炼配方与燃料 ----------
  MC.SMELT = [
    { in: B.IRON, out: I.IRON_INGOT, time: 10 },
    { in: B.GOLD, out: I.GOLD_INGOT, time: 10 },
    { in: B.SAND, out: B.GLASS, time: 8 },
    { in: B.COBBLE, out: B.STONE, time: 8 },
    { in: I.PORKCHOP, out: I.COOKED_PORK, time: 8 },
    { in: I.BEEF, out: I.COOKED_BEEF, time: 8 },
    { in: I.FISH, out: I.COOKED_FISH, time: 8 }
  ];
  MC.SMELT_OF = {};
  for (const s of MC.SMELT) MC.SMELT_OF[s.in] = s;
  // 燃料：每份可冶炼的秒数
  MC.FUEL = {};
  MC.FUEL[I.COAL] = 80;
  MC.FUEL[B.PLANK] = 15;
  MC.FUEL[B.LOG] = 15;
  MC.FUEL[B.BIRCH_LOG] = 15;
  MC.FUEL[B.CRAFT_TABLE] = 15;
  MC.FUEL[B.BOOKSHELF] = 15;
  MC.FUEL[B.FENCE] = 15;
  MC.FUEL[I.STICK] = 5;

  // ---------- 合成配方 ----------
  // grid: 3 行字符串，字母对应 materials 中的物品；支持在网格中平移匹配
  MC.RECIPES = [
    { name: '木板×4', grid: ['L'], mat: { L: B.LOG }, out: [B.PLANK, 4] },
    { name: '白桦木板×4', grid: ['L'], mat: { L: B.BIRCH_LOG }, out: [B.PLANK, 4] },
    { name: '木棍×4', grid: ['P', 'P'], mat: { P: B.PLANK }, out: [I.STICK, 4] },
    { name: '工作台', grid: ['PP', 'PP'], mat: { P: B.PLANK }, out: [B.CRAFT_TABLE, 1] },
    { name: '火把×4', grid: ['C', 'S'], mat: { C: I.COAL, S: I.STICK }, out: [B.TORCH, 4] },
    { name: '木镐', grid: ['PPP', ' S ', ' S '], mat: { P: B.PLANK, S: I.STICK }, out: [I.WOOD_PICK, 1] },
    { name: '木斧', grid: ['PP', 'PS', ' S'], mat: { P: B.PLANK, S: I.STICK }, out: [I.WOOD_AXE, 1] },
    { name: '木锹', grid: ['P', 'S', 'S'], mat: { P: B.PLANK, S: I.STICK }, out: [I.WOOD_SHOVEL, 1] },
    { name: '木剑', grid: ['P', 'P', 'S'], mat: { P: B.PLANK, S: I.STICK }, out: [I.WOOD_SWORD, 1] },
    { name: '石镐', grid: ['PPP', ' S ', ' S '], mat: { P: B.COBBLE, S: I.STICK }, out: [I.STONE_PICK, 1] },
    { name: '石斧', grid: ['PP', 'PS', ' S'], mat: { P: B.COBBLE, S: I.STICK }, out: [I.STONE_AXE, 1] },
    { name: '石锹', grid: ['P', 'S', 'S'], mat: { P: B.COBBLE, S: I.STICK }, out: [I.STONE_SHOVEL, 1] },
    { name: '石剑', grid: ['P', 'P', 'S'], mat: { P: B.COBBLE, S: I.STICK }, out: [I.STONE_SWORD, 1] },
    { name: '铁镐', grid: ['PPP', ' S ', ' S '], mat: { P: I.IRON_INGOT, S: I.STICK }, out: [I.IRON_PICK, 1] },
    { name: '铁斧', grid: ['PP', 'PS', ' S'], mat: { P: I.IRON_INGOT, S: I.STICK }, out: [I.IRON_AXE, 1] },
    { name: '铁锹', grid: ['P', 'S', 'S'], mat: { P: I.IRON_INGOT, S: I.STICK }, out: [I.IRON_SHOVEL, 1] },
    { name: '铁剑', grid: ['P', 'P', 'S'], mat: { P: I.IRON_INGOT, S: I.STICK }, out: [I.IRON_SWORD, 1] },
    { name: '熔炉', grid: ['CCC', 'C C', 'CCC'], mat: { C: B.COBBLE }, out: [B.FURNACE, 1] },
    { name: 'TNT', grid: ['GSG', 'SGS', 'GSG'], mat: { G: I.GUNPOWDER, S: B.SAND }, out: [B.TNT, 1] },
    { name: '骨粉×3', grid: ['B'], mat: { B: I.BONE }, out: [I.BONEMEAL, 3] },
    { name: '弓', grid: [' SX', 'S X', ' SX'], mat: { S: I.STICK, X: I.STRING }, out: [I.BOW, 1] },
    { name: '箭×4', grid: ['S', 'B'], mat: { S: I.STICK, B: I.BONE }, out: [I.ARROW, 4] },
    { name: '铁桶', grid: ['I I', ' I '], mat: { I: I.IRON_INGOT }, out: [I.BUCKET, 1] },
    { name: '木锄', grid: ['PP', ' S', ' S'], mat: { P: B.PLANK, S: I.STICK }, out: [I.WOOD_HOE, 1] },
    { name: '石锄', grid: ['PP', ' S', ' S'], mat: { P: B.COBBLE, S: I.STICK }, out: [I.STONE_HOE, 1] },
    { name: '铁锄', grid: ['PP', ' S', ' S'], mat: { P: I.IRON_INGOT, S: I.STICK }, out: [I.IRON_HOE, 1] },
    { name: '面包', grid: ['WWW'], mat: { W: I.WHEAT }, out: [I.BREAD, 1] },
    { name: '床', grid: ['WWW', 'PPP'], mat: { W: B.WOOL_WHITE, P: B.PLANK }, out: [B.BED, 1] },
    { name: '钓鱼竿', grid: ['  S', 'SXS', 'S X'], mat: { S: I.STICK, X: I.STRING }, out: [I.FISHING_ROD, 1] },
    { name: '皮革帽子', grid: ['LLL', 'L L'], mat: { L: I.LEATHER }, out: [I.LEATHER_HELMET, 1] },
    { name: '皮革外套', grid: ['L L', 'LLL', 'LLL'], mat: { L: I.LEATHER }, out: [I.LEATHER_CHEST, 1] },
    { name: '皮革裤子', grid: ['LLL', 'L L', 'L L'], mat: { L: I.LEATHER }, out: [I.LEATHER_LEGS, 1] },
    { name: '皮革靴子', grid: ['L L', 'L L'], mat: { L: I.LEATHER }, out: [I.LEATHER_BOOTS, 1] },
    { name: '铁头盔', grid: ['III', 'I I'], mat: { I: I.IRON_INGOT }, out: [I.IRON_HELMET, 1] },
    { name: '铁胸甲', grid: ['I I', 'III', 'III'], mat: { I: I.IRON_INGOT }, out: [I.IRON_CHEST, 1] },
    { name: '铁护腿', grid: ['III', 'I I', 'I I'], mat: { I: I.IRON_INGOT }, out: [I.IRON_LEGS, 1] },
    { name: '铁靴子', grid: ['I I', 'I I'], mat: { I: I.IRON_INGOT }, out: [I.IRON_BOOTS, 1] },
    { name: '打火石', grid: ['I', 'C'], mat: { I: I.IRON_INGOT, C: I.COAL }, out: [I.FLINT_STEEL, 1] }
  ];

  MC.getFaceTile = function (id, f) {
    const b = BL[id]; if (!b) return 'stone';
    if (b.cross || b.special) return b.faces;
    if (typeof b.faces === 'string') return b.faces;
    return f === 0 ? b.faces.top : (f === 1 ? b.faces.bottom : b.faces.side);
  };
  MC.isOpaque = function (id) { return (BL[id] && BL[id].opaque) || false; };
  MC.isSolid = function (id) { return (BL[id] && BL[id].solid) || false; };

  // ---------- 贴图图集布局（与 textures.js 一致）----------
  MC.TILE_NAMES = [
    'grassTop', 'grassSide', 'dirt', 'stone', 'sand', 'water', 'bedrock',
    'logSide', 'logTop', 'leaves', 'plank', 'cobble', 'glass', 'coal', 'iron',
    'gold', 'diamond', 'snow', 'dandelion', 'poppy', 'tallgrass', 'cactus',
    'gravel', 'birchLogSide', 'birchLogTop', 'birchLeaves', 'torchStick',
    'torchFlame', 'lava', 'azure', 'brick', 'bookshelf',
    'craftTable', 'craftTableSide', 'mob', 'creeperFace',
    'woodPick', 'woodAxe', 'woodShovel', 'woodSword',
    'stonePick', 'stoneAxe', 'stoneShovel', 'stoneSword',
    'porkchop', 'coalItem', 'stick',
    'furnaceTop', 'furnaceSide',
    'woolWhite', 'woolRed', 'woolOrange', 'woolYellow',
    'woolGreen', 'woolBlue', 'woolPurple',
    'tntTop', 'tntSide', 'sapling', 'fence', 'door',
    'ironPick', 'ironAxe', 'ironShovel', 'ironSword',
    'ironIngot', 'goldIngot', 'cookedPork', 'gunpowder', 'bone', 'bonemeal',
    'farmland', 'wheat', 'string', 'seeds', 'wheatItem', 'bread',
    'bow', 'arrowItem', 'bucket', 'waterBucket', 'lavaBucket',
    'woodHoe', 'stoneHoe', 'ironHoe',
    'bed', 'bedBlanket', 'leather', 'beef', 'cookedBeef',
    'leatherHelmet', 'leatherChest', 'leatherLegs', 'leatherBoots',
    'ironHelmet', 'ironChest', 'ironLegs', 'ironBoots',
    'fishingRod', 'fish', 'cookedFish',
    'fire', 'obsidian', 'flintSteel'
  ];
  MC.TILE_SIZE = 16;      // 每个贴图 16px
  MC.TILE_CELL = 18;      // 图集格子 18px（贴图四周各 1px 复制边，防止 mipmap 渗色）
  MC.ATLAS_SIZE = 256;    // 图集 256×256
  MC.ATLAS_PER = Math.floor(MC.ATLAS_SIZE / MC.TILE_CELL); // 每行格子数
  MC.tileIndex = function (name) { return MC.TILE_NAMES.indexOf(name); };
  // 贴图在图集中的像素位置（左上角，含 1px 边距）
  MC.tileRect = function (i) {
    const tx = (i % MC.ATLAS_PER) * MC.TILE_CELL + 1;
    const ty = Math.floor(i / MC.ATLAS_PER) * MC.TILE_CELL + 1;
    return { x: tx, y: ty, w: MC.TILE_SIZE, h: MC.TILE_SIZE };
  };
  // 计算某个贴图在图集中的 UV 矩形（贴图内容向内缩 1/4 像素，防边缘采样）
  MC.makeTileUvs = function (names) {
    const out = {};
    for (let i = 0; i < names.length; i++) {
      const r = MC.tileRect(i);
      const eps = 0.25 / MC.ATLAS_SIZE;
      out[names[i]] = {
        u0: r.x / MC.ATLAS_SIZE + eps,
        v0: r.y / MC.ATLAS_SIZE + eps,
        u1: (r.x + MC.TILE_SIZE) / MC.ATLAS_SIZE - eps,
        v1: (r.y + MC.TILE_SIZE) / MC.ATLAS_SIZE - eps
      };
    }
    return out;
  };

  // ---------- 数学工具 ----------
  MC.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  MC.lerp = function (a, b, t) { return a + (b - a) * t; };
  MC.smoothstep = function (a, b, v) {
    const t = MC.clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

  // ---------- 随机数 ----------
  MC.mulberry32 = function (seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  };
  // 整数散列 → [0,1)
  MC.hash2i = function (x, y, seed) {
    let h = (seed >>> 0) ^ Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
    h = Math.imul(h ^ h >>> 13, 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  MC.hash3i = function (x, y, z, seed) {
    let h = (seed >>> 0) ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x9e3779b9);
    h = Math.imul(h ^ h >>> 15, 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };

  // ---------- 值噪声（2D / 3D）----------
  MC.VNoise2 = function (seed) { this.seed = seed >>> 0; };
  MC.VNoise2.prototype.lat = function (x, y) { return MC.hash2i(x, y, this.seed); };
  MC.VNoise2.prototype.noise = function (x, y) {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = this.lat(x0, y0), b = this.lat(x0 + 1, y0);
    const c = this.lat(x0, y0 + 1), d = this.lat(x0 + 1, y0 + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  MC.VNoise3 = function (seed) { this.seed = seed >>> 0; };
  MC.VNoise3.prototype.lat = function (x, y, z) { return MC.hash3i(x, y, z, this.seed); };
  MC.VNoise3.prototype.noise = function (x, y, z) {
    const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
    const fx = x - x0, fy = y - y0, fz = z - z0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
    const c000 = this.lat(x0, y0, z0), c100 = this.lat(x0 + 1, y0, z0);
    const c010 = this.lat(x0, y0 + 1, z0), c110 = this.lat(x0 + 1, y0 + 1, z0);
    const c001 = this.lat(x0, y0, z0 + 1), c101 = this.lat(x0 + 1, y0, z0 + 1);
    const c011 = this.lat(x0, y0 + 1, z0 + 1), c111 = this.lat(x0 + 1, y0 + 1, z0 + 1);
    const x00 = c000 + (c100 - c000) * sx, x10 = c010 + (c110 - c010) * sx;
    const x01 = c001 + (c101 - c001) * sx, x11 = c011 + (c111 - c011) * sx;
    const y0v = x00 + (x10 - x00) * sy, y1v = x01 + (x11 - x01) * sy;
    return y0v + (y1v - y0v) * sz;
  };

  // 分形布朗运动叠加
  MC.fbm2 = function (n, x, y, oct, lac, gain) {
    lac = lac || 2; gain = gain || 0.5;
    let amp = 1, f = 1, sum = 0, norm = 0;
    for (let i = 0; i < oct; i++) {
      sum += amp * n.noise(x * f, y * f);
      norm += amp; amp *= gain; f *= lac;
    }
    return sum / norm;
  };
  MC.fbm3 = function (n, x, y, z, oct, lac, gain) {
    lac = lac || 2; gain = gain || 0.5;
    let amp = 1, f = 1, sum = 0, norm = 0;
    for (let i = 0; i < oct; i++) {
      sum += amp * n.noise(x * f, y * f, z * f);
      norm += amp; amp *= gain; f *= lac;
    }
    return sum / norm;
  };
})(typeof window !== 'undefined' ? window : globalThis);
