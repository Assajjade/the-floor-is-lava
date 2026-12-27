import * as THREE from 'three';

export class PlayerCharacter {
  constructor(scene) {
    this.group = new THREE.Group();
    this.bodyRoot = new THREE.Group();
    this.group.add(this.bodyRoot);

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xffcfa3, roughness: 0.65 });
    const hoodieMat = new THREE.MeshStandardMaterial({ color: 0x2d9cdb, roughness: 0.72 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2f3b52, roughness: 0.8 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xff6b35, roughness: 0.55 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xff4757, roughness: 0.6 });
    const packMat = new THREE.MeshStandardMaterial({ color: 0xffc312, roughness: 0.65 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1d1a18 });

    // Torso (hoodie)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.62, 0.34), hoodieMat);
    torso.position.y = 0.88;
    torso.castShadow = true;
    this.bodyRoot.add(torso);

    // Backpack
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.18), packMat);
    pack.position.set(0, 0.9, -0.24);
    pack.castShadow = true;
    this.bodyRoot.add(pack);

    // Head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.46, 0.46), skinMat);
    head.position.y = 1.43;
    head.castShadow = true;
    this.bodyRoot.add(head);

    // Eyes (facing +Z local forward)
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.04), eyeMat);
    eyeL.position.set(-0.1, 1.45, 0.23);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.1;
    this.bodyRoot.add(eyeL, eyeR);

    // Cute smile
    const smile = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.04), eyeMat);
    smile.position.set(0, 1.33, 0.23);
    this.bodyRoot.add(smile);

    // Backwards cap
    const capTop = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.5), capMat);
    capTop.position.set(0, 1.68, 0);
    capTop.castShadow = true;
    const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.26), capMat);
    capBrim.position.set(0, 1.63, -0.28);
    this.bodyRoot.add(capTop, capBrim);

    // Arms (pivoted at shoulder)
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.39, 1.12, 0);
    const armMeshL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.5, 0.18), hoodieMat);
    armMeshL.position.y = -0.22;
    armMeshL.castShadow = true;
    const handL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), skinMat);
    handL.position.y = -0.5;
    this.leftArm.add(armMeshL, handL);

    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.39, 1.12, 0);
    const armMeshR = armMeshL.clone();
    const handR = handL.clone();
    this.rightArm.add(armMeshR, handR);
    this.bodyRoot.add(this.leftArm, this.rightArm);

    // Legs (pivoted at hip)
    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.16, 0.57, 0);
    const legMeshL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.46, 0.22), pantsMat);
    legMeshL.position.y = -0.23;
    legMeshL.castShadow = true;
    const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.31), shoeMat);
    shoeL.position.set(0, -0.5, 0.04);
    shoeL.castShadow = true;
    this.leftLeg.add(legMeshL, shoeL);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.16, 0.57, 0);
    const legMeshR = legMeshL.clone();
    const shoeR = shoeL.clone();
    this.rightLeg.add(legMeshR, shoeR);
    this.bodyRoot.add(this.leftLeg, this.rightLeg);

    // Shield Aura bubble
    this.shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.08, 18, 14),
      new THREE.MeshBasicMaterial({
        color: 0xffdd57,
        transparent: true,
        opacity: 0.25,
        wireframe: true,
      })
    );
    this.shieldMesh.position.y = 0.92;
    this.shieldMesh.visible = false;
    this.group.add(this.shieldMesh);

    // Super-jump glowing ring under feet
    this.boostAura = new THREE.Mesh(
      new THREE.TorusGeometry(0.45, 0.05, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xa8ff57, transparent: true, opacity: 0.85 })
    );
    this.boostAura.rotation.x = Math.PI / 2;
    this.boostAura.position.y = 0.12;
    this.boostAura.visible = false;
    this.group.add(this.boostAura);

    // Landing blob shadow projected directly beneath player (HUGE for 3D platforming feel!)
    const shadowGeo = new THREE.CircleGeometry(0.5, 24);
    shadowGeo.rotateX(-Math.PI / 2);
    this.dropShadow = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({
        color: 0x0b0604,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      })
    );
    this.dropShadow.position.y = 0.03;
    scene.add(this.dropShadow);

    scene.add(this.group);

    this.animPhase = 0;
    this.squash = 1;
    this.effects = [];
    this.scene = scene;
  }

  spawnRing(pos, color = 0xffffff) {
    const geo = new THREE.RingGeometry(0.22, 0.36, 20);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, pos.y + 0.08, pos.z);
    this.scene.add(mesh);
    this.effects.push({ mesh, life: 0, maxLife: 0.36, scaleRate: 4.5, type: 'ring' });
  }

  spawnBurst(pos, color = 0xffd166, count = 8) {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.11, 0.11),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 })
      );
      mesh.position.set(pos.x, pos.y + 0.15, pos.z);
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 2.2 + Math.random() * 2.6;
      this.scene.add(mesh);
      this.effects.push({
        mesh,
        life: 0,
        maxLife: 0.42,
        vx: Math.cos(angle) * spd,
        vy: 1.5 + Math.random() * 2.8,
        vz: Math.sin(angle) * spd,
        type: 'spark',
      });
    }
  }

  triggerSquash(target = 0.72) {
    this.squash = target;
  }

  update(dt, state) {
    const { pos, yaw, horizSpeed, grounded, vy, shadowY, hasShield, hasBoost, isFirstPerson } = state;

    this.group.position.copy(pos);
    this.group.rotation.y = yaw;
    this.bodyRoot.visible = !isFirstPerson;

    // Squash & stretch recovery
    this.squash += (1 - this.squash) * Math.min(1, dt * 14);
    const sxz = 1 / Math.sqrt(Math.max(0.5, this.squash));
    this.bodyRoot.scale.set(sxz, this.squash, sxz);

    // Limb animation
    if (grounded && horizSpeed > 0.35) {
      this.animPhase += dt * (4.5 + horizSpeed * 1.15);
      const swing = Math.sin(this.animPhase) * Math.min(0.85, horizSpeed * 0.11);
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArm.rotation.x = -swing * 0.85;
      this.rightArm.rotation.x = swing * 0.85;
      this.bodyRoot.position.y = Math.abs(Math.cos(this.animPhase)) * 0.06;
    } else if (!grounded) {
      // Mid-air flail pose!
      this.animPhase += dt * 10;
      const wave = Math.sin(this.animPhase) * 0.25;
      this.leftArm.rotation.x = -2.4 + wave;
      this.rightArm.rotation.x = -2.4 - wave;
      this.leftLeg.rotation.x = vy > 0 ? -0.45 : 0.35;
      this.rightLeg.rotation.x = vy > 0 ? 0.35 : -0.35;
      this.bodyRoot.position.y = 0;
    } else {
      // Idle breathe
      this.animPhase += dt * 2.5;
      this.leftLeg.rotation.x *= 0.8;
      this.rightLeg.rotation.x *= 0.8;
      this.leftArm.rotation.x *= 0.8;
      this.rightArm.rotation.x *= 0.8;
      this.bodyRoot.position.y = Math.sin(this.animPhase) * 0.025;
    }

    // Power-up visuals
    this.shieldMesh.visible = hasShield && !isFirstPerson;
    this.shieldMesh.rotation.y += dt * 1.6;
    this.boostAura.visible = hasBoost && !isFirstPerson;
    if (hasBoost) {
      this.boostAura.position.y = 0.15 + Math.sin(this.animPhase * 2) * 0.08;
    }

    // Drop shadow projection
    if (shadowY !== null && shadowY > -10) {
      const dist = Math.max(0, pos.y - shadowY);
      const scale = Math.max(0.42, 1 - dist * 0.08);
      this.dropShadow.visible = true;
      this.dropShadow.position.set(pos.x, shadowY + 0.035, pos.z);
      this.dropShadow.scale.set(scale, scale, scale);
      this.dropShadow.material.opacity = Math.max(0.12, 0.52 - dist * 0.055);
    } else {
      this.dropShadow.visible = false;
    }

    // Update effects
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.life += dt;
      const t = e.life / e.maxLife;
      if (t >= 1) {
        this.scene.remove(e.mesh);
        e.mesh.geometry.dispose();
        e.mesh.material.dispose();
        this.effects.splice(i, 1);
        continue;
      }
      if (e.type === 'ring') {
        const s = 1 + t * e.scaleRate;
        e.mesh.scale.set(s, s, s);
        e.mesh.material.opacity = 0.85 * (1 - t);
      } else {
        e.vy -= 12 * dt;
        e.mesh.position.x += e.vx * dt;
        e.mesh.position.y += e.vy * dt;
        e.mesh.position.z += e.vz * dt;
        e.mesh.rotation.x += 5 * dt;
        e.mesh.rotation.y += 6 * dt;
        e.mesh.material.opacity = 1 - t;
      }
    }
  }
}
