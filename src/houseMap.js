import * as THREE from 'three';

export const ROOM_HALF = 11; // House interior: X,Z in [-11, 11]

export class HouseMap {
  constructor(scene, textures) {
    this.scene = scene;
    this.tex = textures;
    this.root = new THREE.Group();
    scene.add(this.root);

    this.colliders = []; // Static & dynamic AABB platforms
    this.movers = []; // Moving/oscillating platforms
    this.rotators = []; // Rotating ceiling fan blades (visual + riders)
    this.pickups = []; // Coins & powerups
    this.wallSegments = [];
    this.generatedTopY = 0;
    this.nextChunkIndex = 0;

    this._initMaterials();
    this.build();
  }

  _initMaterials() {
    this.mats = {
      floor: new THREE.MeshStandardMaterial({ map: this.tex.floor, roughness: 0.72 }),
      wall: new THREE.MeshStandardMaterial({ map: this.tex.wall, roughness: 0.92, side: THREE.FrontSide }),
      trim: new THREE.MeshStandardMaterial({ color: 0xf7f1e5, roughness: 0.55 }),
      oak: new THREE.MeshStandardMaterial({ map: this.tex.oak, roughness: 0.65 }),
      walnut: new THREE.MeshStandardMaterial({ color: 0x6f4528, roughness: 0.62 }),
      darkWood: new THREE.MeshStandardMaterial({ color: 0x4b2f1c, roughness: 0.7 }),
      rug: new THREE.MeshStandardMaterial({ map: this.tex.rug, roughness: 0.95 }),
      sofaTeal: new THREE.MeshStandardMaterial({ color: 0x3b7d82, map: this.tex.fabric, roughness: 0.9 }),
      sofaCoral: new THREE.MeshStandardMaterial({ color: 0xc85c4f, map: this.tex.fabric, roughness: 0.9 }),
      sofaCream: new THREE.MeshStandardMaterial({ color: 0xe6dac6, map: this.tex.fabric, roughness: 0.88 }),
      bounceOrange: new THREE.MeshStandardMaterial({
        color: 0xff8c1a,
        emissive: 0x552200,
        emissiveIntensity: 0.5,
        roughness: 0.5,
      }),
      bouncePink: new THREE.MeshStandardMaterial({
        color: 0xff5fa2,
        emissive: 0x4a102a,
        emissiveIntensity: 0.45,
        roughness: 0.48,
      }),
      tile: new THREE.MeshStandardMaterial({ map: this.tex.tile, roughness: 0.45 }),
      counterTop: new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.32 }),
      cabinetSage: new THREE.MeshStandardMaterial({ color: 0x7b9885, roughness: 0.62 }),
      steel: new THREE.MeshStandardMaterial({ color: 0xcad3d8, metalness: 0.55, roughness: 0.28 }),
      darkMetal: new THREE.MeshStandardMaterial({ color: 0x2c3036, metalness: 0.45, roughness: 0.45 }),
      bedQuilt: new THREE.MeshStandardMaterial({ map: this.tex.bed, roughness: 0.88 }),
      blanketBlue: new THREE.MeshStandardMaterial({ color: 0x3b82b6, map: this.tex.fabric, roughness: 0.9 }),
      plantGreen: new THREE.MeshStandardMaterial({ color: 0x3f8a4c, roughness: 0.78 }),
      potClay: new THREE.MeshStandardMaterial({ color: 0xb85e3c, roughness: 0.85 }),
      cardboard: new THREE.MeshStandardMaterial({ color: 0xc59a6b, roughness: 0.9 }),
      suitcaseRed: new THREE.MeshStandardMaterial({ color: 0xa93c35, roughness: 0.6 }),
      suitcaseBlue: new THREE.MeshStandardMaterial({ color: 0x365b8c, roughness: 0.6 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xffd43b, metalness: 0.65, roughness: 0.22, emissive: 0x6b4200, emissiveIntensity: 0.45 }),
      art: new THREE.MeshStandardMaterial({ map: this.tex.art, roughness: 0.6 }),
      windowGlow: new THREE.MeshBasicMaterial({ color: 0x9edbff }),
    };
  }

  build() {
    this.clear();

    // Main hardwood floor (visual only — turns to lava!)
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(ROOM_HALF * 2, 0.4, ROOM_HALF * 2),
      this.mats.floor
    );
    floor.position.y = -0.2;
    floor.receiveShadow = true;
    this.root.add(floor);

    // Decorative living room rug
    const rug = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.05, 7.6), this.mats.rug);
    rug.position.set(0, 0.025, 2.2);
    rug.receiveShadow = true;
    this.root.add(rug);

    // Initial walls up to 34m (more added automatically as player climbs)
    this._addWallTier(0, 34);

    // Wall baseboards & wainscoting trims on ground floor
    this._addWallDecor();

    // ===== ZONE 1: RUANG TAMU (0m – 6.6m) =====
    this._buildLivingRoom();

    // ===== ZONE 2: DAPUR & RUANG MAKAN (0m – 6.8m) =====
    this._buildKitchenDining();

    // ===== ZONE 3: BALKON MEZZANINE & KAMAR TIDUR (6.6m – 14.5m) =====
    this._buildMezzanineBedroom();

    // ===== ZONE 4: LOTENG & KIPAS ANGIN (14m – 24m) =====
    this._buildAtticMidSection();

    this.generatedTopY = 23.5;
    this.wallTopY = 34;
    this.nextChunkIndex = 0;
    this.ensureHeight(42);
  }

  clear() {
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.colliders = [];
    this.movers = [];
    this.rotators = [];
    this.pickups = [];
    this.wallSegments = [];
  }

  resetPickups() {
    for (const p of this.pickups) {
      p.collected = false;
      p.mesh.visible = true;
    }
  }

  _addBox(x, yBottom, z, w, h, d, mat, opts = {}) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, yBottom + h / 2, z);
    mesh.castShadow = opts.castShadow !== false;
    mesh.receiveShadow = true;
    this.root.add(mesh);

    if (opts.solid !== false) {
      const col = {
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: yBottom,
        maxY: yBottom + h,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        bounce: opts.bounce || 0,
        label: opts.label || '',
        mesh,
      };
      this.colliders.push(col);
      return col;
    }
    return { mesh };
  }

  _addBounceCushion(x, yBottom, z, w, d, bounce = 16.5, pink = false) {
    const h = 0.34;
    const mat = pink ? this.mats.bouncePink : this.mats.bounceOrange;
    const col = this._addBox(x, yBottom, z, w, h, d, mat, { bounce, label: 'bantal-lompat' });
    // Little white piping indicator on top so bounce pads are super readable
    const stripe = new THREE.Mesh(
      new THREE.RingGeometry(Math.min(w, d) * 0.22, Math.min(w, d) * 0.34, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff5d6, side: THREE.DoubleSide })
    );
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(x, yBottom + h + 0.015, z);
    this.root.add(stripe);
    col.indicator = stripe;
    return col;
  }

  _addMover(x, yBottom, z, w, h, d, mat, axis, amp, speed, phase = 0) {
    const col = this._addBox(x, yBottom, z, w, h, d, mat, { label: 'mover' });
    const mover = {
      col,
      baseX: x,
      baseY: yBottom,
      baseZ: z,
      w,
      h,
      d,
      axis,
      amp,
      speed,
      phase,
      vx: 0,
      vy: 0,
      vz: 0,
    };
    this.movers.push(mover);
    return mover;
  }

  _addCoin(x, y, z) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 14), this.mats.gold);
    mesh.rotation.z = Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.castShadow = false;
    this.root.add(mesh);
    this.pickups.push({
      kind: 'coin',
      mesh,
      baseY: y,
      x,
      z,
      radius: 0.95,
      collected: false,
      phase: Math.random() * Math.PI * 2,
    });
  }

  _addPowerup(x, y, z, kind) {
    const color = kind === 'freeze' ? 0x5ce1ff : kind === 'shield' ? 0xffdd57 : 0xa8ff57;
    const emissive = kind === 'freeze' ? 0x0a5a7a : kind === 'shield' ? 0x6b4f00 : 0x2a6800;
    const geo =
      kind === 'freeze'
        ? new THREE.OctahedronGeometry(0.45, 0)
        : kind === 'shield'
          ? new THREE.DodecahedronGeometry(0.42, 0)
          : new THREE.ConeGeometry(0.38, 0.78, 6);
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.25,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    this.root.add(mesh);

    // Glow halo
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.045, 8, 20),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75 })
    );
    ring.rotation.x = Math.PI / 2;
    mesh.add(ring);

    this.pickups.push({
      kind,
      mesh,
      baseY: y,
      x,
      z,
      radius: 1.15,
      collected: false,
      phase: Math.random() * Math.PI * 2,
    });
  }

  _addWallTier(yStart, yEnd) {
    const h = yEnd - yStart;
    const yMid = yStart + h / 2;
    const thick = 0.6;
    const wallSpecs = [
      [0, yMid, -ROOM_HALF - thick / 2, ROOM_HALF * 2 + thick * 2, h, thick], // Back (-Z)
      [0, yMid, ROOM_HALF + thick / 2, ROOM_HALF * 2 + thick * 2, h, thick], // Front (+Z)
      [-ROOM_HALF - thick / 2, yMid, 0, thick, h, ROOM_HALF * 2], // Left (-X)
      [ROOM_HALF + thick / 2, yMid, 0, thick, h, ROOM_HALF * 2], // Right (+X)
    ];
    for (const [x, y, z, w, hh, d] of wallSpecs) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), this.mats.wall);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
      this.wallSegments.push(m);
    }

    // Wooden corner beams for strong architectural framing
    const corners = [
      [-ROOM_HALF, -ROOM_HALF],
      [ROOM_HALF, -ROOM_HALF],
      [-ROOM_HALF, ROOM_HALF],
      [ROOM_HALF, ROOM_HALF],
    ];
    for (const [cx, cz] of corners) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.7, h, 0.7), this.mats.walnut);
      beam.position.set(cx, yMid, cz);
      this.root.add(beam);
    }

    // Decorative windows on back/left walls
    for (let wy = Math.ceil((yStart + 4) / 10) * 10; wy < yEnd - 2; wy += 10) {
      this._addWindow(0, wy, -ROOM_HALF + 0.04, 0, 5.2, 3.2);
      this._addWindow(-ROOM_HALF + 0.04, wy, 1.5, Math.PI / 2, 4.4, 3.0);
      this._addWindow(ROOM_HALF - 0.04, wy + 5, -1.5, -Math.PI / 2, 4.4, 3.0);
    }
  }

  _addWindow(x, y, z, rotY, w, h) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.mats.windowGlow);
    g.add(glass);
    // Frame
    const fTop = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.22, 0.16), this.mats.trim);
    fTop.position.y = h / 2;
    const fBot = fTop.clone();
    fBot.position.y = -h / 2;
    const fL = new THREE.Mesh(new THREE.BoxGeometry(0.22, h + 0.2, 0.16), this.mats.trim);
    fL.position.x = -w / 2;
    const fR = fL.clone();
    fR.position.x = w / 2;
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, 0.12), this.mats.trim);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.12), this.mats.trim);
    g.add(fTop, fBot, fL, fR, mullionV, mullionH);
    this.root.add(g);
  }

  _addWallDecor() {
    // Ground-floor wooden trim strip
    const trimPositions = [
      [0, 1.0, -ROOM_HALF + 0.06, ROOM_HALF * 2, 0.18, 0.12],
      [0, 1.0, ROOM_HALF - 0.06, ROOM_HALF * 2, 0.18, 0.12],
      [-ROOM_HALF + 0.06, 1.0, 0, 0.12, 0.18, ROOM_HALF * 2],
      [ROOM_HALF - 0.06, 1.0, 0, 0.12, 0.18, ROOM_HALF * 2],
    ];
    for (const [x, y, z, w, h, d] of trimPositions) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.mats.trim);
      t.position.set(x, y, z);
      this.root.add(t);
    }

    // Framed painting above the living room sofa
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.4, 0.14), this.mats.walnut);
    frame.position.set(-4.5, 4.4, -ROOM_HALF + 0.08);
    const art = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 2.0), this.mats.art);
    art.position.set(-4.5, 4.4, -ROOM_HALF + 0.16);
    this.root.add(frame, art);

    // Classic wall clock
    const clockRim = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.14, 24), this.mats.walnut);
    clockRim.rotation.x = Math.PI / 2;
    clockRim.position.set(4.5, 5.2, -ROOM_HALF + 0.08);
    const clockFace = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.76, 0.16, 24),
      new THREE.MeshBasicMaterial({ color: 0xfffaf0 })
    );
    clockFace.rotation.x = Math.PI / 2;
    clockFace.position.set(4.5, 5.2, -ROOM_HALF + 0.08);
    const handH = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.04), this.mats.darkMetal);
    handH.position.set(4.5, 5.36, -ROOM_HALF + 0.18);
    const handM = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.04), this.mats.darkMetal);
    handM.position.set(4.72, 5.2, -ROOM_HALF + 0.18);
    this.root.add(clockRim, clockFace, handH, handM);
  }

  _addPottedPlant(x, y, z, scale = 1) {
    this._addBox(x, y, z, 1.15 * scale, 1.0 * scale, 1.15 * scale, this.mats.potClay, { label: 'pot' });
    const leafMat = this.mats.plantGreen;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58 * scale, 0), leafMat);
      leaf.position.set(x + Math.cos(a) * 0.42 * scale, y + 1.38 * scale + (i % 2) * 0.25, z + Math.sin(a) * 0.42 * scale);
      leaf.castShadow = true;
      this.root.add(leaf);
    }
    const topLeaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68 * scale, 0), leafMat);
    topLeaf.position.set(x, y + 1.85 * scale, z);
    this.root.add(topLeaf);
  }

  _buildLivingRoom() {
    // Low Coffee Table (easy first hop from spawn at 0, 0, 5.5)
    this._addBox(0, 0.62, 2.2, 3.2, 0.28, 1.9, this.mats.oak, { label: 'meja-kopi' });
    for (const lx of [-1.3, 1.3]) {
      for (const lz of [-0.7, 0.7]) {
        this._addBox(lx, 0, 2.2 + lz, 0.2, 0.62, 0.2, this.mats.walnut, { solid: false });
      }
    }
    this._addCoin(0, 1.55, 2.2);

    // Big Cozy L-Shaped Sofa (left side)
    this._addBox(-5.4, 0, 2.6, 2.5, 0.95, 5.6, this.mats.sofaTeal, { label: 'sofa-seat' });
    this._addBox(-6.35, 0.95, 2.6, 0.62, 0.95, 5.6, this.mats.sofaTeal, { label: 'sofa-back' });
    this._addBox(-5.4, 0.95, 5.1, 2.5, 0.55, 0.62, this.mats.sofaTeal, { label: 'sofa-arm' });
    this._addBox(-5.4, 0.95, 0.1, 2.5, 0.55, 0.62, this.mats.sofaTeal, { label: 'sofa-arm' });
    // Spring Cushion on sofa!
    this._addBounceCushion(-5.0, 0.95, 1.5, 1.4, 1.4, 17.0);
    this._addCoin(-5.0, 2.8, 1.5);

    // Coral Armchair (front-right easy step)
    this._addBox(3.4, 0, 4.6, 2.1, 0.95, 2.1, this.mats.sofaCoral, { label: 'armchair' });
    this._addBox(3.4, 0.95, 5.38, 2.1, 0.92, 0.52, this.mats.sofaCoral, { label: 'armchair-back' });
    this._addCoin(3.4, 1.8, 4.5);

    // TV Credenza & Flat-screen TV against back wall
    this._addBox(-0.8, 0, -9.2, 5.6, 1.25, 1.8, this.mats.walnut, { label: 'rak-tv' });
    this._addBox(-0.8, 2.35, -10.55, 4.6, 2.5, 0.25, this.mats.darkMetal, { solid: false });
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(4.25, 2.15),
      new THREE.MeshBasicMaterial({ color: 0x20354a })
    );
    screen.position.set(-0.8, 3.6, -10.4);
    this.root.add(screen);
    this._addCoin(-0.8, 2.1, -9.2);

    // Side Table + Floor Lamp (west wall climb)
    this._addBox(-9.0, 0, 6.2, 2.2, 1.45, 2.2, this.mats.oak, { label: 'meja-samping' });
    // Potted plant stand leading up to floating shelves
    this._addPottedPlant(-9.0, 0, 1.8, 1.15);
    this._addBox(-9.0, 0, -2.5, 2.2, 2.35, 3.0, this.mats.cabinetSage, { label: 'rak-rendah' });
    this._addCoin(-9.0, 3.2, -2.5);

    // Low stepping bookshelf on back-left
    this._addBox(-8.2, 0, -7.8, 2.8, 3.1, 2.2, this.mats.walnut, { label: 'rak-buku-1' });
    this._addPowerup(-8.2, 4.1, -7.8, 'boost');

    // Back wall floating shelves staircase (super readable route up!)
    this._addBox(-4.2, 3.4, -9.5, 3.2, 0.36, 1.8, this.mats.oak, { label: 'rak-dinding-1' });
    this._addBox(0.8, 4.5, -9.5, 3.2, 0.36, 1.8, this.mats.oak, { label: 'rak-dinding-2' });
    this._addCoin(0.8, 5.6, -9.5);
    this._addBox(5.2, 5.4, -9.2, 3.0, 0.36, 1.8, this.mats.oak, { label: 'rak-dinding-3' });

    // Ottoman near center-back to connect living room smoothly
    this._addBox(-0.6, 0, -3.5, 2.4, 0.9, 2.4, this.mats.sofaCream, { label: 'ottoman' });
    this._addBounceCushion(-0.6, 0.9, -3.5, 1.35, 1.35, 15.8, true);

    // Potted plant near right front corner
    this._addPottedPlant(8.6, 0, 8.2, 1.0);
  }

  _buildKitchenDining() {
    // Dining Table (east side)
    this._addBox(6.2, 1.25, 0.8, 4.4, 0.3, 2.8, this.mats.oak, { label: 'meja-makan' });
    for (const lx of [-1.85, 1.85]) {
      for (const lz of [-1.05, 1.05]) {
        this._addBox(6.2 + lx, 0, 0.8 + lz, 0.24, 1.25, 0.24, this.mats.walnut, { solid: false });
      }
    }
    // Dining chairs around the table (easy stepping stones)
    this._addBox(6.2, 0, 3.05, 1.25, 0.88, 1.25, this.mats.walnut, { label: 'kursi-makan' });
    this._addBox(3.45, 0, 0.8, 1.25, 0.88, 1.25, this.mats.walnut, { label: 'kursi-makan' });
    this._addBox(6.2, 0, -1.45, 1.25, 0.88, 1.25, this.mats.walnut, { label: 'kursi-makan' });
    this._addCoin(6.2, 2.35, 0.8);

    // Kitchen Island
    this._addBox(6.0, 0, -4.6, 3.8, 2.15, 2.2, this.mats.cabinetSage, { label: 'kitchen-island' });
    this._addBox(6.0, 2.15, -4.6, 4.1, 0.2, 2.5, this.mats.counterTop, { label: 'island-top' });
    this._addCoin(6.0, 3.2, -4.6);

    // Kitchen Countertop along East wall
    this._addBox(9.4, 0, -5.2, 2.8, 2.35, 7.6, this.mats.tile, { label: 'counter' });
    this._addBox(9.4, 2.35, -5.2, 3.0, 0.22, 7.8, this.mats.counterTop, { label: 'counter-top' });

    // Microwave & Upper Cabinets
    this._addBox(9.6, 2.57, -6.8, 1.4, 1.0, 1.6, this.mats.darkMetal, { label: 'microwave' });
    this._addBox(9.7, 4.2, -3.5, 2.2, 0.45, 3.8, this.mats.cabinetSage, { label: 'rak-piring' });

    // Iconic Tall Double-Door Fridge!
    this._addBox(9.1, 0, 4.2, 2.7, 4.65, 3.1, this.mats.steel, { label: 'kulkas' });
    // Fridge handles & divider seam
    this._addBox(7.72, 2.2, 4.2, 0.08, 0.08, 3.1, this.mats.darkMetal, { solid: false });
    this._addBox(7.68, 2.55, 3.7, 0.14, 1.1, 0.14, this.mats.darkMetal, { solid: false });
    this._addBox(7.68, 1.05, 3.7, 0.14, 0.9, 0.14, this.mats.darkMetal, { solid: false });
    // Freeze power-up right on top of the fridge!
    this._addPowerup(9.1, 5.65, 4.2, 'freeze');

    // Bounce cushion next to fridge (on top of pantry box) leading to Mezzanine!
    this._addBox(9.0, 0, 0.2, 2.4, 3.4, 2.0, this.mats.walnut, { label: 'lemari-dapur' });
    this._addBounceCushion(9.0, 3.4, 0.2, 1.5, 1.5, 17.5);
  }

  _buildMezzanineBedroom() {
    // Cozy Wooden Mezzanine Loft Deck (Y = 6.5m)
    // Back deck
    this._addBox(0, 6.1, -7.8, 21.8, 0.45, 6.2, this.mats.oak, { label: 'loft-back' });
    // Left deck
    this._addBox(-7.8, 6.1, 1.2, 6.2, 0.45, 12.2, this.mats.oak, { label: 'loft-left' });
    // Decorative railing posts (non-blocking thin accents along front edge)
    for (let x = -4.5; x <= 9.5; x += 2.8) {
      this._addBox(x, 6.55, -4.85, 0.22, 1.2, 0.22, this.mats.walnut, { solid: false });
    }
    this._addBox(2.5, 7.65, -4.85, 14.5, 0.18, 0.22, this.mats.walnut, { solid: false });

    // Wooden stepping ramp platforms from floor side to left mezzanine
    this._addBox(-8.8, 4.5, 4.8, 3.2, 0.36, 2.4, this.mats.oak, { label: 'tangga-1' });
    this._addBox(-4.8, 5.5, 6.8, 2.8, 0.36, 2.4, this.mats.oak, { label: 'tangga-2' });

    // King Size Bouncy Bed on Back Mezzanine!
    this._addBox(0.6, 6.55, -8.2, 5.6, 0.65, 4.4, this.mats.walnut, { label: 'bed-frame' });
    // Super bouncy mattress!
    this._addBox(0.6, 7.2, -8.2, 5.2, 0.65, 4.1, this.mats.bedQuilt, {
      bounce: 18.6,
      label: 'kasur-empuk',
    });
    this._addBox(0.6, 7.85, -7.2, 5.2, 0.18, 2.0, this.mats.blanketBlue, { solid: false });
    // Pillows
    this._addBox(-0.9, 7.85, -9.6, 1.6, 0.38, 1.0, this.mats.trim, { bounce: 19.5, label: 'bantal-kasur' });
    this._addBox(2.1, 7.85, -9.6, 1.6, 0.38, 1.0, this.mats.trim, { bounce: 19.5, label: 'bantal-kasur' });
    this._addCoin(0.6, 10.6, -8.2);
    this._addCoin(0.6, 12.2, -8.2);

    // Tall Wardrobe on East side of back loft
    this._addBox(8.4, 6.55, -8.6, 3.8, 4.4, 2.6, this.mats.darkWood, { label: 'lemari-pakaian' });
    this._addPowerup(8.4, 11.95, -8.6, 'shield');
    // Stepping nightstand beside wardrobe
    this._addBox(5.2, 6.55, -8.6, 2.1, 2.0, 2.2, this.mats.oak, { label: 'nakas' });

    // Study Desk + PC Monitor on Left Mezzanine
    this._addBox(-8.2, 6.55, 1.8, 3.4, 1.65, 5.2, this.mats.oak, { label: 'meja-belajar' });
    this._addBox(-9.2, 8.2, 1.8, 0.3, 1.35, 2.4, this.mats.darkMetal, { solid: false });
    const pcGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 1.15),
      new THREE.MeshBasicMaterial({ color: 0x3ec5ff })
    );
    pcGlow.rotation.y = Math.PI / 2;
    pcGlow.position.set(-9.02, 8.88, 1.8);
    this.root.add(pcGlow);
    this._addCoin(-8.0, 9.1, 1.8);

    // Tall Bookshelf Tower on Back-Left Loft
    this._addBox(-8.4, 6.55, -8.2, 3.4, 5.2, 2.8, this.mats.walnut, { label: 'rak-buku-besar' });
    this._addCoin(-8.4, 12.6, -8.2);

    // Front Balcony Bridge with Moving Tray Platform!
    this._addBox(-1.2, 6.55, 8.2, 3.6, 0.4, 3.0, this.mats.oak, { label: 'balkon-depan' });
    this._addMover(4.2, 7.6, 8.0, 3.4, 0.4, 2.6, this.mats.sofaCream, 'x', 2.8, 1.1, 0);
    this._addCoin(4.2, 9.0, 8.0);
  }

  _buildAtticMidSection() {
    // Stacked Suitcases & Cardboard Boxes stepping from 11.7m -> 15m
    this._addBox(-4.2, 11.2, -4.5, 3.0, 0.55, 2.8, this.mats.suitcaseRed, { label: 'koper-merah' });
    this._addCoin(-4.2, 12.6, -4.5);

    this._addBox(-0.6, 12.6, -1.5, 3.0, 0.55, 2.8, this.mats.suitcaseBlue, { label: 'koper-biru' });

    // Giant Ceiling Fan Platform (4 broad wooden blades rotating slowly at Y=14.6m!)
    const hubY = 14.6;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 0.65, 18), this.mats.darkMetal);
    hub.position.set(0, hubY + 0.1, 0);
    this.root.add(hub);
    const fanColHub = this._addBox(0, hubY - 0.15, 0, 2.2, 0.55, 2.2, this.mats.darkMetal, { solid: true, label: 'kipas-hub' });
    void fanColHub;

    // 4 moving satellite blade pads orbiting gently
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2;
      const dist = 4.6;
      const col = this._addBox(
        Math.cos(ang) * dist,
        hubY - 0.1,
        Math.sin(ang) * dist,
        3.2,
        0.34,
        2.2,
        this.mats.oak,
        { label: 'kipas-bilah' }
      );
      this.rotators.push({ col, angle: ang, dist, speed: 0.42, y: hubY - 0.1, w: 3.2, h: 0.34, d: 2.2 });
      this._addCoin(Math.cos(ang) * dist, hubY + 1.35, Math.sin(ang) * dist);
    }

    // Attic Rafter Beams wrapping the walls (Y = 16.5m -> 22.8m)
    const steps = [
      { x: 6.8, y: 16.0, z: -2.0, w: 3.4, d: 2.8, mat: this.mats.cardboard, bounce: 0 },
      { x: 6.2, y: 17.6, z: 3.5, w: 3.4, d: 2.8, mat: this.mats.oak, bounce: 17.2 },
      { x: 1.0, y: 20.6, z: 6.2, w: 3.8, d: 2.6, mat: this.mats.walnut, bounce: 0 },
      { x: -4.8, y: 21.8, z: 4.0, w: 3.4, d: 2.8, mat: this.mats.sofaTeal, bounce: 0 },
      { x: -6.2, y: 23.2, z: -1.8, w: 3.8, d: 3.0, mat: this.mats.cardboard, bounce: 16.8 },
    ];
    for (const s of steps) {
      if (s.bounce > 0) {
        this._addBox(s.x, s.y, s.z, s.w, 0.55, s.d, s.mat, { bounce: s.bounce, label: 'loteng-bounce' });
        this._addBounceCushion(s.x, s.y + 0.55, s.z, 1.5, 1.5, s.bounce);
      } else {
        this._addBox(s.x, s.y, s.z, s.w, 0.5, s.d, s.mat, { label: 'loteng' });
      }
      this._addCoin(s.x, s.y + 1.65, s.z);
    }
    this._addPowerup(-4.8, 23.3, 4.0, 'freeze');
  }

  // Infinite procedural vertical house stacking so survival runs NEVER hit a dead end!
  ensureHeight(targetY) {
    if (targetY + 14 > this.wallTopY) {
      const nextWallTop = Math.ceil((targetY + 26) / 10) * 10;
      this._addWallTier(this.wallTopY, nextWallTop);
      this.wallTopY = nextWallTop;
    }

    while (this.generatedTopY < targetY) {
      const startY = this.generatedTopY + 1.4;

      const mats = [this.mats.oak, this.mats.cardboard, this.mats.sofaTeal, this.mats.sofaCoral, this.mats.walnut, this.mats.suitcaseBlue, this.mats.suitcaseRed];
      let y = startY;
      let angle = this.nextChunkIndex * 1.9 + 0.4;
      const count = 8;
      for (let i = 0; i < count; i++) {
        angle += 0.85 + Math.random() * 0.35;
        const rad = 4.6 + Math.random() * 3.4;
        const x = Math.max(-8.2, Math.min(8.2, Math.cos(angle) * rad));
        const z = Math.max(-8.2, Math.min(8.2, Math.sin(angle) * rad));
        const w = 3.0 + Math.random() * 1.2;
        const d = 2.6 + Math.random() * 1.1;
        const mat = mats[(this.nextChunkIndex + i) % mats.length];

        if (i === 3) {
          this._addMover(x, y, z, w, 0.45, d, mat, i % 2 === 0 ? 'x' : 'z', 2.4, 1.0 + Math.min(0.8, this.nextChunkIndex * 0.08), i);
        } else if (i === 5) {
          this._addBox(x, y, z, w, 0.5, d, mat, { label: 'tower-base' });
          this._addBounceCushion(x, y + 0.5, z, 1.5, 1.5, 18.0, this.nextChunkIndex % 2 === 0);
          y += 1.4; // bonus lift
        } else {
          this._addBox(x, y, z, w, 0.48, d, mat, { label: 'tower' });
        }

        if (i % 2 === 0) {
          this._addCoin(x, y + 1.55, z);
        }
        if (i === 6) {
          const kinds = ['freeze', 'boost', 'shield'];
          this._addPowerup(x, y + 1.65, z, kinds[this.nextChunkIndex % kinds.length]);
        }

        y += 1.55 + Math.random() * 0.55;
      }

      this.generatedTopY = y;
      this.nextChunkIndex++;
    }
  }

  update(dt, elapsed) {
    // Update oscillating movers
    for (const m of this.movers) {
      const prevX = m.col.minX + m.w / 2;
      const prevY = m.col.minY;
      const prevZ = m.col.minZ + m.d / 2;
      const offset = Math.sin(elapsed * m.speed + m.phase) * m.amp;
      let nx = m.baseX;
      let ny = m.baseY;
      let nz = m.baseZ;
      if (m.axis === 'x') nx += offset;
      else if (m.axis === 'y') ny += offset;
      else nz += offset;

      m.vx = (nx - prevX) / Math.max(0.001, dt);
      m.vy = (ny - prevY) / Math.max(0.001, dt);
      m.vz = (nz - prevZ) / Math.max(0.001, dt);

      m.col.minX = nx - m.w / 2;
      m.col.maxX = nx + m.w / 2;
      m.col.minY = ny;
      m.col.maxY = ny + m.h;
      m.col.minZ = nz - m.d / 2;
      m.col.maxZ = nz + m.d / 2;
      m.col.mesh.position.set(nx, ny + m.h / 2, nz);
    }

    // Update rotating ceiling fan blades
    for (const r of this.rotators) {
      const prevX = r.col.minX + r.w / 2;
      const prevZ = r.col.minZ + r.d / 2;
      r.angle += r.speed * dt;
      const nx = Math.cos(r.angle) * r.dist;
      const nz = Math.sin(r.angle) * r.dist;
      r.vx = (nx - prevX) / Math.max(0.001, dt);
      r.vz = (nz - prevZ) / Math.max(0.001, dt);
      r.vy = 0;

      r.col.minX = nx - r.w / 2;
      r.col.maxX = nx + r.w / 2;
      r.col.minZ = nz - r.d / 2;
      r.col.maxZ = nz + r.d / 2;
      r.col.mesh.position.set(nx, r.y + r.h / 2, nz);
    }

    // Spin & bob pickups
    for (const p of this.pickups) {
      if (p.collected) continue;
      p.mesh.rotation.y += dt * (p.kind === 'coin' ? 2.6 : 1.9);
      p.mesh.position.y = p.baseY + Math.sin(elapsed * 3.1 + p.phase) * 0.2;
    }
  }
}
