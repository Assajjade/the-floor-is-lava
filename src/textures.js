import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(canvas, rx = 1, ry = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHouseTextures() {
  // Hardwood floor parquet
  const [woodC, wctx] = makeCanvas(256, 256);
  wctx.fillStyle = '#9c6644';
  wctx.fillRect(0, 0, 256, 256);
  const plankH = 32;
  for (let row = 0; row < 8; row++) {
    const shade = (row % 2 === 0 ? 8 : -8) + (Math.random() * 12 - 6);
    wctx.fillStyle = `rgb(${156 + shade}, ${102 + shade * 0.7}, ${68 + shade * 0.5})`;
    wctx.fillRect(0, row * plankH, 256, plankH - 1);
    wctx.strokeStyle = 'rgba(58, 30, 14, 0.35)';
    wctx.lineWidth = 2;
    const joint = ((row * 97) % 256);
    wctx.beginPath();
    wctx.moveTo(joint, row * plankH);
    wctx.lineTo(joint, (row + 1) * plankH);
    wctx.stroke();
    wctx.fillStyle = 'rgba(72, 38, 18, 0.12)';
    for (let g = 0; g < 6; g++) {
      wctx.fillRect(0, row * plankH + 4 + g * 4, 256, 1);
    }
  }

  // Warm cream striped wallpaper
  const [wallC, wallCtx] = makeCanvas(256, 256);
  wallCtx.fillStyle = '#f2e6d0';
  wallCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    wallCtx.fillStyle = 'rgba(218, 198, 168, 0.42)';
    wallCtx.fillRect(x, 0, 14, 256);
  }
  wallCtx.fillStyle = 'rgba(255, 250, 240, 0.25)';
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      wallCtx.beginPath();
      wallCtx.arc(x + 16, y + 32, 3, 0, Math.PI * 2);
      wallCtx.fill();
    }
  }

  // Cozy rug texture
  const [rugC, rctx] = makeCanvas(256, 256);
  rctx.fillStyle = '#a43832';
  rctx.fillRect(0, 0, 256, 256);
  rctx.strokeStyle = '#f0c987';
  rctx.lineWidth = 10;
  rctx.strokeRect(14, 14, 228, 228);
  rctx.strokeStyle = '#f5e1bf';
  rctx.lineWidth = 3;
  rctx.strokeRect(28, 28, 200, 200);
  rctx.fillStyle = '#d98f4e';
  rctx.beginPath();
  rctx.moveTo(128, 66);
  rctx.lineTo(188, 128);
  rctx.lineTo(128, 190);
  rctx.lineTo(68, 128);
  rctx.closePath();
  rctx.fill();
  rctx.fillStyle = '#f0c987';
  rctx.beginPath();
  rctx.arc(128, 128, 22, 0, Math.PI * 2);
  rctx.fill();

  // Fabric weave (sofa / cushions)
  const [fabC, fctx] = makeCanvas(128, 128);
  fctx.fillStyle = '#dcdcdc';
  fctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      fctx.fillStyle = (x + y) % 16 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.08)';
      fctx.fillRect(x, y, 6, 4);
    }
  }

  // Kitchen tile
  const [tileC, tctx] = makeCanvas(256, 256);
  tctx.fillStyle = '#e7e1d6';
  tctx.fillRect(0, 0, 256, 256);
  tctx.strokeStyle = '#bdb4a4';
  tctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    tctx.beginPath();
    tctx.moveTo(i, 0);
    tctx.lineTo(i, 256);
    tctx.stroke();
    tctx.beginPath();
    tctx.moveTo(0, i);
    tctx.lineTo(256, i);
    tctx.stroke();
  }
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if ((r + c) % 2 === 0) {
        tctx.fillStyle = 'rgba(130, 175, 165, 0.25)';
        tctx.fillRect(c * 64 + 3, r * 64 + 3, 58, 58);
      }
    }
  }

  // Quilted bedsheet texture
  const [bedC, bctx] = makeCanvas(256, 256);
  bctx.fillStyle = '#f5f0e8';
  bctx.fillRect(0, 0, 256, 256);
  bctx.strokeStyle = 'rgba(180, 198, 218, 0.55)';
  bctx.lineWidth = 3;
  for (let i = -256; i < 512; i += 40) {
    bctx.beginPath();
    bctx.moveTo(i, 0);
    bctx.lineTo(i + 256, 256);
    bctx.stroke();
    bctx.beginPath();
    bctx.moveTo(i + 256, 0);
    bctx.lineTo(i, 256);
    bctx.stroke();
  }

  // Light wood furniture
  const [oakC, octx] = makeCanvas(256, 256);
  octx.fillStyle = '#d4a373';
  octx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 3) {
    octx.fillStyle = `rgba(120, 72, 34, ${0.06 + Math.random() * 0.08})`;
    octx.fillRect(0, y, 256, 2);
  }

  // Framed painting art
  const [artC, actx] = makeCanvas(256, 192);
  const skyGrad = actx.createLinearGradient(0, 0, 0, 130);
  skyGrad.addColorStop(0, '#5ea9dd');
  skyGrad.addColorStop(1, '#ffe0b5');
  actx.fillStyle = skyGrad;
  actx.fillRect(0, 0, 256, 192);
  actx.fillStyle = '#ff9a52';
  actx.beginPath();
  actx.arc(178, 72, 26, 0, Math.PI * 2);
  actx.fill();
  actx.fillStyle = '#3f6a58';
  actx.beginPath();
  actx.moveTo(0, 192);
  actx.lineTo(72, 92);
  actx.lineTo(154, 152);
  actx.lineTo(205, 110);
  actx.lineTo(256, 165);
  actx.lineTo(256, 192);
  actx.closePath();
  actx.fill();

  return {
    floor: toTexture(woodC, 4, 4),
    wall: toTexture(wallC, 4, 6),
    rug: toTexture(rugC, 1, 1),
    fabric: toTexture(fabC, 2, 2),
    tile: toTexture(tileC, 3, 2),
    bed: toTexture(bedC, 2, 2),
    oak: toTexture(oakC, 1, 1),
    art: toTexture(artC, 1, 1),
  };
}
