import * as THREE from 'three';

export class LavaSystem {
  constructor(scene, halfWidth = 12) {
    this.scene = scene;
    this.level = -0.35; // Starts slightly beneath the hardwood floor
    this.riseSpeed = 0.42;
    this.active = false;
    this.frozenTimer = 0;
    this.halfWidth = halfWidth;

    const geo = new THREE.PlaneGeometry(halfWidth * 2 + 1.2, halfWidth * 2 + 1.2, 40, 40);
    geo.rotateX(-Math.PI / 2);

    this.uniforms = {
      uTime: { value: 0 },
      uFreeze: { value: 0 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uFreeze;
        varying vec2 vUv;
        varying float vWave;
        void main() {
          vUv = uv;
          vec3 p = position;
          float amp = mix(0.075, 0.02, uFreeze);
          float w = sin(p.x * 0.7 + uTime * 1.9) * cos(p.z * 0.65 + uTime * 1.6) * amp;
          w += sin(p.x * 1.6 - uTime * 2.3 + p.z * 1.2) * (amp * 0.45);
          p.y += w;
          vWave = w;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uFreeze;
        varying vec2 vUv;
        varying float vWave;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.03;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec2 uv = vUv * 6.5;
          float flow = mix(uTime * 0.24, uTime * 0.015, uFreeze);
          float n1 = fbm(uv + vec2(flow, -flow * 0.7));
          float n2 = fbm(uv * 1.5 - vec2(flow * 0.8, flow * 1.1) + n1 * 1.15);
          float heat = smoothstep(0.22, 0.82, n2);

          vec3 darkCrust = vec3(0.24, 0.03, 0.01);
          vec3 crimson = vec3(0.88, 0.16, 0.02);
          vec3 orange = vec3(1.0, 0.52, 0.05);
          vec3 yellow = vec3(1.0, 0.94, 0.45);

          vec3 lavaCol = mix(darkCrust, crimson, smoothstep(0.0, 0.38, heat));
          lavaCol = mix(lavaCol, orange, smoothstep(0.35, 0.72, heat));
          lavaCol = mix(lavaCol, yellow, smoothstep(0.7, 0.98, heat));
          lavaCol += vec3(0.18, 0.08, 0.0) * (vWave * 4.0 + 0.25);

          // Frozen icy surface tint
          vec3 deepIce = vec3(0.1, 0.36, 0.58);
          vec3 midIce = vec3(0.35, 0.76, 0.95);
          vec3 brightIce = vec3(0.88, 0.98, 1.0);
          vec3 iceCol = mix(deepIce, midIce, smoothstep(0.1, 0.65, heat));
          iceCol = mix(iceCol, brightIce, smoothstep(0.65, 0.95, heat));

          vec3 finalCol = mix(lavaCol, iceCol, uFreeze);
          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.y = this.level;
    this.mesh.visible = false;
    scene.add(this.mesh);

    // Subtle underglow plane/box filling below the lava so looking through edges feels deep
    const sideGeo = new THREE.BoxGeometry(halfWidth * 2 + 1.0, 12, halfWidth * 2 + 1.0);
    const sideMat = new THREE.MeshBasicMaterial({ color: 0x5c1400 });
    this.underMesh = new THREE.Mesh(sideGeo, sideMat);
    this.underMesh.position.y = this.level - 6.08;
    this.underMesh.visible = false;
    scene.add(this.underMesh);

    // Lava warm illumination light that rides right above the surface
    this.light = new THREE.PointLight(0xff5a00, 0, 28, 1.4);
    this.light.position.set(0, 1.2, 0);
    scene.add(this.light);

    // Rising ember particles
    const count = 90;
    const positions = new Float32Array(count * 3);
    this.emberSpeeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * halfWidth * 1.85;
      positions[i * 3 + 1] = Math.random() * 6;
      positions[i * 3 + 2] = (Math.random() - 0.5) * halfWidth * 1.85;
      this.emberSpeeds[i] = 1.2 + Math.random() * 2.2;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xffc857,
      size: 0.22,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.embers = new THREE.Points(pGeo, pMat);
    this.embers.visible = false;
    scene.add(this.embers);
    this.emberMat = pMat;
  }

  reset() {
    this.level = -0.35;
    this.riseSpeed = 0.44;
    this.active = false;
    this.frozenTimer = 0;
    this.mesh.visible = false;
    this.underMesh.visible = false;
    this.embers.visible = false;
    this.light.intensity = 0;
    this.uniforms.uFreeze.value = 0;
    this.mesh.position.y = this.level;
    this.underMesh.position.y = this.level - 6.08;
  }

  activate() {
    this.active = true;
    this.level = -0.08;
    this.mesh.visible = true;
    this.underMesh.visible = true;
    this.embers.visible = true;
    this.light.intensity = 3.2;
  }

  freeze(seconds = 5.5) {
    this.frozenTimer = Math.max(this.frozenTimer, seconds);
  }

  update(dt, elapsed, playerY) {
    this.uniforms.uTime.value = elapsed;

    if (!this.active) return;

    if (this.frozenTimer > 0) {
      this.frozenTimer = Math.max(0, this.frozenTimer - dt);
    }
    const targetFreeze = this.frozenTimer > 0 ? 1 : 0;
    this.uniforms.uFreeze.value += (targetFreeze - this.uniforms.uFreeze.value) * Math.min(1, dt * 5);

    const freezeFactor = this.frozenTimer > 0 ? 0 : 1;
    // Gradual speed ramp with time & height, plus gentle catch-up if player is super far ahead
    const baseSpeed = 0.44 + Math.min(1.55, elapsed * 0.012);
    const gap = playerY - this.level;
    const catchup = gap > 14 ? (gap - 14) * 0.09 : 0;
    this.riseSpeed = baseSpeed + Math.min(1.6, catchup);
    this.level += this.riseSpeed * freezeFactor * dt;

    this.mesh.position.y = this.level;
    this.underMesh.position.y = this.level - 6.08;
    this.light.position.y = this.level + 2.2;
    this.light.color.setHex(this.frozenTimer > 0 ? 0x5ce1ff : 0xff5a00);
    this.light.intensity = this.frozenTimer > 0 ? 2.1 : 3.2 + Math.sin(elapsed * 5.2) * 0.4;
    this.underMesh.material.color.setHex(this.frozenTimer > 0 ? 0x164a72 : 0x5c1400);

    // Update embers
    this.emberMat.color.setHex(this.frozenTimer > 0 ? 0x9ef0ff : 0xffc857);
    const arr = this.embers.geometry.attributes.position.array;
    for (let i = 0; i < this.emberSpeeds.length; i++) {
      const idx = i * 3;
      arr[idx + 1] += this.emberSpeeds[i] * (this.frozenTimer > 0 ? 0.25 : 1) * dt;
      arr[idx] += Math.sin(elapsed * 1.4 + i) * 0.25 * dt;
      if (arr[idx + 1] > this.level + 7.5 || arr[idx + 1] < this.level - 0.5) {
        arr[idx] = (Math.random() - 0.5) * this.halfWidth * 1.85;
        arr[idx + 1] = this.level + Math.random() * 0.4;
        arr[idx + 2] = (Math.random() - 0.5) * this.halfWidth * 1.85;
      }
    }
    this.embers.geometry.attributes.position.needsUpdate = true;
  }
}
