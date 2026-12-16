import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { soundEngine } from './soundEngine.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const TYPE_MAP = {
  p: 'pawn',
  r: 'rook',
  n: 'knight',
  b: 'bishop',
  q: 'queen',
  k: 'king',
};

function squareToWorld(sq) {
  const col = FILES.indexOf(sq[0]);
  const rankIdx = parseInt(sq[1], 10) - 1;
  return new THREE.Vector3((col - 3.5) * 1.0, 0, (3.5 - rankIdx) * 1.0);
}

function createCarvedStoneBumpTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    const grain = 115 + Math.floor(Math.random() * 45);
    data[i] = grain;
    data[i + 1] = grain;
    data[i + 2] = grain;
    data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  // Subtle chiseled stone veins & cracks
  ctx.strokeStyle = 'rgba(40,40,40,0.38)';
  ctx.lineWidth = 1.2;
  for (let c = 0; c < 18; c++) {
    ctx.beginPath();
    let x = Math.random() * size;
    let y = Math.random() * size;
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (Math.random() - 0.5) * 44;
      y += (Math.random() - 0.5) * 44;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createRuneLabelTexture(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = 'rgba(200, 157, 84, 0.58)';
  ctx.font = '600 30px "Cinzel", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.toUpperCase(), 32, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createMarbleTileTexture(isLight) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = isLight ? '#999080' : '#1f232b';
  ctx.fillRect(0, 0, size, size);

  // Subtle weathered stone mottling
  for (let i = 0; i < 42; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 12 + Math.random() * 34;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const tone = isLight
      ? (i % 2 === 0 ? 'rgba(225, 218, 204, 0.14)' : 'rgba(92, 85, 72, 0.14)')
      : (i % 2 === 0 ? 'rgba(56, 62, 76, 0.18)' : 'rgba(12, 14, 18, 0.22)');
    g.addColorStop(0, tone);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  // Natural marble veins & hairline age cracks
  for (let v = 0; v < 7; v++) {
    ctx.strokeStyle = isLight ? 'rgba(72, 66, 56, 0.22)' : 'rgba(145, 152, 168, 0.14)';
    ctx.lineWidth = 0.8 + Math.random() * 1.4;
    ctx.beginPath();
    let x = Math.random() * size;
    let y = Math.random() * size;
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (Math.random() - 0.5) * 70;
      y += (Math.random() - 0.5) * 70;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Chiseled tile bevel border
  ctx.strokeStyle = isLight ? 'rgba(42, 38, 32, 0.34)' : 'rgba(6, 7, 10, 0.60)';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, size - 8, size - 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createTorchGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 224, 130, 0.92)');
  grad.addColorStop(0.28, 'rgba(255, 138, 42, 0.52)');
  grad.addColorStop(0.65, 'rgba(200, 72, 16, 0.15)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createDustPuffTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(205, 198, 184, 0.65)');
  grad.addColorStop(0.5, 'rgba(155, 148, 136, 0.28)');
  grad.addColorStop(1, 'rgba(120, 115, 108, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export class WizardScene3D {
  constructor(canvasContainer, speechFloatingEl, callbacks) {
    this.container = canvasContainer;
    this.speechEl = speechFloatingEl;
    this.callbacks = callbacks;

    this.archetypes = new Map(); // 'pawn' | 'rook' ... -> THREE.Object3D template
    this.pieceActors = new Map(); // square ('e2') -> { root, body, weapon, color, type, square, baseYaw }
    this.tileMeshes = new Map(); // square -> Mesh
    this.tileMarkers = new Map(); // square -> { legalGroup, captureRing }
    this.fragments = []; // active flying shattered stone chunks
    this.dustPuffs = []; // expanding stone impact dust puffs
    this.perimeterRubble = []; // settled stone shards around board perimeter (max 45)
    this.sparks = []; // collision sparks
    this.torchLights = [];
    this.torchFlames = [];

    this.cameraMode = '3d'; // '3d' | '3d-top' | '3d-roleplay'
    this.flipped = false;
    this.roleplaySquare = null;
    this.activeSpeech = null; // { worldPos, square, expireAt }
    this.protestingSquare = null;
    this.isAnimating = false;
    this._animEpoch = 0;
    this.shakeIntensity = 0;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.clock = new THREE.Clock();

    this.stoneBump = createCarvedStoneBumpTexture();
    this.dustTexture = createDustPuffTexture();
    this.materials = this.createFactionMaterials();

    this.initRendererAndScene();
    this.buildHogwartsChamber();
    this.bindEvents();
    this.startLoop();
  }

  createFactionMaterials() {
    return {
      wBody: new THREE.MeshStandardMaterial({
        color: 0xe6decb,
        roughness: 0.48,
        metalness: 0.14,
        bumpMap: this.stoneBump,
        bumpScale: 0.022,
        vertexColors: true,
      }),
      wTrim: new THREE.MeshStandardMaterial({
        color: 0xc59a52,
        roughness: 0.42,
        metalness: 0.62,
        bumpMap: this.stoneBump,
        bumpScale: 0.010,
        vertexColors: true,
      }),
      wWeapon: new THREE.MeshStandardMaterial({
        color: 0xd0cbc0,
        roughness: 0.36,
        metalness: 0.72,
        vertexColors: true,
      }),
      bBody: new THREE.MeshStandardMaterial({
        color: 0x2a2e38,
        roughness: 0.40,
        metalness: 0.28,
        bumpMap: this.stoneBump,
        bumpScale: 0.024,
        vertexColors: true,
      }),
      bTrim: new THREE.MeshStandardMaterial({
        color: 0x768090,
        roughness: 0.38,
        metalness: 0.74,
        vertexColors: true,
      }),
      bWeapon: new THREE.MeshStandardMaterial({
        color: 0x5c626f,
        roughness: 0.34,
        metalness: 0.80,
        vertexColors: true,
      }),
      wFrag: new THREE.MeshStandardMaterial({
        color: 0xd8d0be,
        roughness: 0.78,
        metalness: 0.04,
        vertexColors: false,
      }),
      bFrag: new THREE.MeshStandardMaterial({
        color: 0x2d333f,
        roughness: 0.65,
        metalness: 0.14,
        vertexColors: false,
      }),
    };
  }

  initRendererAndScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0d1016);
    this.scene.fog = new THREE.FogExp2(0x0d1016, 0.025);

    const w = this.container.clientWidth || 800;
    const h = this.container.clientHeight || 600;

    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 80);
    this.updateResponsiveFov();
    const initPreset = this.get3DCameraPreset('3d');
    this.camera.position.copy(initPreset.pos);
    this._wasPortrait = (w / h) < 1.0;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.touchAction = 'none';

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.target.set(0, 0.35, 0);
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 24.0;
    this.controls.maxPolarAngle = Math.PI * 0.465;
    this.controls.update();
    this.controls.addEventListener('start', () => {
      this._camTweenId = (this._camTweenId || 0) + 1;
    });

    // Atmospheric Hogwarts Chamber Lighting + Cool Moonlight Rim Separation
    const hemi = new THREE.HemisphereLight(0x9cb4e0, 0x2a2017, 0.65);
    this.scene.add(hemi);

    const moonDir = new THREE.DirectionalLight(0xa8c2f0, 1.38);
    moonDir.position.set(-5.5, 11.5, 6.5);
    moonDir.castShadow = true;
    moonDir.shadow.mapSize.set(1024, 1024);
    moonDir.shadow.camera.near = 2;
    moonDir.shadow.camera.far = 28;
    const d = 6.2;
    moonDir.shadow.camera.left = -d;
    moonDir.shadow.camera.right = d;
    moonDir.shadow.camera.top = d;
    moonDir.shadow.camera.bottom = -d;
    moonDir.shadow.bias = -0.0005;
    this.scene.add(moonDir);

    const rimDir = new THREE.DirectionalLight(0x8ab4f8, 1.05);
    rimDir.position.set(5.0, 9.0, -8.0);
    this.scene.add(rimDir);
  }

  buildHogwartsChamber() {
    this.boardGroup = new THREE.Group();
    this.scene.add(this.boardGroup);

    // Dungeon stone floor abyss beneath the raised chess dais
    const floorGeo = new THREE.PlaneGeometry(46, 46);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0c0e12,
      roughness: 0.92,
      metalness: 0.05,
      bumpMap: this.stoneBump,
      bumpScale: 0.04,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.36;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Stepped lower stone dais beneath the main board plinth
    const daisGeo = new THREE.BoxGeometry(10.1, 0.18, 10.1);
    const daisMat = new THREE.MeshStandardMaterial({
      color: 0x13161b,
      roughness: 0.88,
      metalness: 0.06,
      bumpMap: this.stoneBump,
      bumpScale: 0.03,
    });
    const dais = new THREE.Mesh(daisGeo, daisMat);
    dais.position.y = -0.34;
    dais.receiveShadow = true;
    this.boardGroup.add(dais);

    // Outer carved stone plinth frame
    const frameGeo = new THREE.BoxGeometry(9.05, 0.32, 9.05);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x1a1d22,
      roughness: 0.80,
      metalness: 0.08,
      bumpMap: this.stoneBump,
      bumpScale: 0.025,
    });
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.position.y = -0.19;
    frame.receiveShadow = true;
    frame.castShadow = true;
    this.boardGroup.add(frame);

    // Inner aged-brass inlay border trim
    const trimGeo = new THREE.BoxGeometry(8.24, 0.12, 8.24);
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x8b6d3b,
      roughness: 0.42,
      metalness: 0.72,
    });
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.position.y = -0.064;
    trim.receiveShadow = true;
    this.boardGroup.add(trim);

    // 64 Carved Marble Stone Squares
    const tileGeo = new THREE.BoxGeometry(0.98, 0.12, 0.98);
    const lightMarbleTex = createMarbleTileTexture(true);
    const darkMarbleTex = createMarbleTileTexture(false);
    const baseLightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: lightMarbleTex,
      roughness: 0.72,
      metalness: 0.04,
      bumpMap: this.stoneBump,
      bumpScale: 0.018,
    });
    const baseDarkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: darkMarbleTex,
      roughness: 0.56,
      metalness: 0.12,
      bumpMap: this.stoneBump,
      bumpScale: 0.020,
    });

    // 3D Floating Legal Move & Capture Rune Rings (clear visual signifiers above stone tiles)
    const dotGeo = new THREE.CircleGeometry(0.14, 24);
    const dotRingGeo = new THREE.RingGeometry(0.17, 0.22, 24);
    const capRingGeo = new THREE.RingGeometry(0.36, 0.44, 32);
    const brassMarkerMat = new THREE.MeshBasicMaterial({
      color: 0xdba958,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const crimsonMarkerMat = new THREE.MeshBasicMaterial({
      color: 0xe0422d,
      transparent: true,
      opacity: 0.90,
      depthWrite: false,
    });

    for (let col = 0; col < 8; col++) {
      for (let rankIdx = 0; rankIdx < 8; rankIdx++) {
        const sq = `${FILES[col]}${rankIdx + 1}`;
        const isLight = (col + rankIdx) % 2 === 1;
        const mat = (isLight ? baseLightMat : baseDarkMat).clone();

        const tile = new THREE.Mesh(tileGeo, mat);
        const pos = squareToWorld(sq);
        tile.position.set(pos.x, -0.06, pos.z);
        tile.receiveShadow = true;
        tile.userData = {
          square: sq,
          isLight,
          baseColor: mat.color.clone(),
        };

        this.boardGroup.add(tile);
        this.tileMeshes.set(sq, tile);

        const legalGroup = new THREE.Group();
        const dotMesh = new THREE.Mesh(dotGeo, brassMarkerMat);
        const ringMesh = new THREE.Mesh(dotRingGeo, brassMarkerMat);
        legalGroup.add(dotMesh, ringMesh);
        legalGroup.rotation.x = -Math.PI / 2;
        legalGroup.position.set(pos.x, 0.008, pos.z);
        legalGroup.visible = false;
        this.boardGroup.add(legalGroup);

        const captureRing = new THREE.Mesh(capRingGeo, crimsonMarkerMat);
        captureRing.rotation.x = -Math.PI / 2;
        captureRing.position.set(pos.x, 0.008, pos.z);
        captureRing.visible = false;
        this.boardGroup.add(captureRing);

        this.tileMarkers.set(sq, { legalGroup, captureRing });
      }
    }

    // 8 Atmospheric Outer Hogwarts Gothic Stone Columns & Lintel Beams around Chamber Perimeter
    const colShaftGeo = new THREE.CylinderGeometry(0.50, 0.62, 13.2, 8);
    const colCapGeo = new THREE.BoxGeometry(1.42, 0.44, 1.42);
    const colMat = new THREE.MeshStandardMaterial({
      color: 0x171a22,
      roughness: 0.88,
      metalness: 0.06,
      bumpMap: this.stoneBump,
      bumpScale: 0.03,
    });
    const colPositions = [];
    for (let c = 0; c < 8; c++) {
      const ang = (c * Math.PI * 2) / 8 + Math.PI / 8;
      const cx = Math.cos(ang) * 14.5;
      const cz = Math.sin(ang) * 14.5;
      colPositions.push(new THREE.Vector3(cx, 0, cz));

      const shaft = new THREE.Mesh(colShaftGeo, colMat);
      shaft.position.set(cx, 6.2, cz);
      shaft.receiveShadow = true;
      this.scene.add(shaft);

      const base = new THREE.Mesh(colCapGeo, colMat);
      base.position.set(cx, -0.15, cz);
      this.scene.add(base);

      const capital = new THREE.Mesh(colCapGeo, colMat);
      capital.position.set(cx, 12.8, cz);
      this.scene.add(capital);
    }

    // Overhead stone lintel arches connecting perimeter columns
    for (let c = 0; c < 8; c++) {
      const p0 = colPositions[c];
      const p1 = colPositions[(c + 1) % 8];
      const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
      const span = p0.distanceTo(p1);
      const beamGeo = new THREE.BoxGeometry(span, 0.68, 0.72);
      const beam = new THREE.Mesh(beamGeo, colMat);
      beam.position.set(mid.x, 13.25, mid.z);
      beam.rotation.y = Math.atan2(p0.z - p1.z, p1.x - p0.x);
      this.scene.add(beam);
    }

    // Crisp golden engraved coordinate runes visible cleanly on the stone rim
    const labelGeo = new THREE.PlaneGeometry(0.34, 0.34);
    for (let i = 0; i < 8; i++) {
      const fMat = new THREE.MeshBasicMaterial({
        map: createRuneLabelTexture(FILES[i]),
        transparent: true,
        depthWrite: false,
      });
      const fPlane = new THREE.Mesh(labelGeo, fMat);
      fPlane.rotation.x = -Math.PI / 2;
      fPlane.position.set((i - 3.5) * 1.0, 0.002, 4.32);
      this.boardGroup.add(fPlane);

      const rMat = new THREE.MeshBasicMaterial({
        map: createRuneLabelTexture(String(i + 1)),
        transparent: true,
        depthWrite: false,
      });
      const rPlane = new THREE.Mesh(labelGeo, rMat);
      rPlane.rotation.x = -Math.PI / 2;
      rPlane.position.set(-4.32, 0.002, (3.5 - i) * 1.0);
      this.boardGroup.add(rPlane);
    }

    // 4 Hogwarts Iron & Stone Torch Braziers with Multi-Layer Flames + Warm Halo Glow
    const pillarGeo = new THREE.CylinderGeometry(0.24, 0.34, 2.05, 8);
    const bowlGeo = new THREE.CylinderGeometry(0.40, 0.18, 0.30, 8);
    const brazierMat = new THREE.MeshStandardMaterial({
      color: 0x242830,
      roughness: 0.68,
      metalness: 0.42,
      bumpMap: this.stoneBump,
      bumpScale: 0.02,
    });
    const flameOuterGeo = new THREE.ConeGeometry(0.23, 0.62, 8);
    const flameOuterMat = new THREE.MeshBasicMaterial({ color: 0xff7b1c, transparent: true, opacity: 0.88 });
    const flameInnerGeo = new THREE.ConeGeometry(0.12, 0.42, 7);
    const flameInnerMat = new THREE.MeshBasicMaterial({ color: 0xffe48a });
    const glowTex = createTorchGlowTexture();

    [
      [-5.1, -5.1],
      [5.1, -5.1],
      [-5.1, 5.1],
      [5.1, 5.1],
    ].forEach(([px, pz], idx) => {
      const pillar = new THREE.Mesh(pillarGeo, brazierMat);
      pillar.position.set(px, 0.68, pz);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      this.scene.add(pillar);

      const bowl = new THREE.Mesh(bowlGeo, brazierMat);
      bowl.position.set(px, 1.82, pz);
      this.scene.add(bowl);

      const flameGroup = new THREE.Group();
      flameGroup.position.set(px, 2.16, pz);
      const outer = new THREE.Mesh(flameOuterGeo, flameOuterMat);
      const inner = new THREE.Mesh(flameInnerGeo, flameInnerMat);
      inner.position.y = -0.06;
      flameGroup.add(outer, inner);
      this.scene.add(flameGroup);

      const glowMat = new THREE.SpriteMaterial({
        map: glowTex,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const glowSprite = new THREE.Sprite(glowMat);
      glowSprite.position.set(px, 2.26, pz);
      glowSprite.scale.set(2.4, 2.4, 1);
      this.scene.add(glowSprite);

      this.torchFlames.push({ mesh: flameGroup, glow: glowSprite, phase: idx * 1.7 });

      const tLight = new THREE.PointLight(0xff8c38, 8.2, 18, 1.6);
      tLight.position.set(px, 2.42, pz);
      this.scene.add(tLight);
      this.torchLights.push({ light: tLight, baseIntensity: 8.2, phase: idx * 2.1 });
    });

    // Enchanted Floating Chamber Dust & Torch Ember Motes (1 single Points draw call)
    const moteCount = 55;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 12;
      motePos[i * 3 + 1] = 0.2 + Math.random() * 5.2;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 12;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xffcf7a,
      size: 0.065,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.chamberMotes = new THREE.Points(moteGeo, moteMat);
    this.scene.add(this.chamberMotes);

    this.piecesGroup = new THREE.Group();
    this.scene.add(this.piecesGroup);

    // Off-scene low-poly cylinder hit proxies for ultra-fast CPU raycasting (~512 tris vs 275k tris)
    this.hitProxyGroup = new THREE.Group();
    this.hitCylinderGeo = new THREE.CylinderGeometry(0.38, 0.40, 1.45, 8);
    this.hitProxyMat = new THREE.MeshBasicMaterial();
    this._tileMeshArray = Array.from(this.tileMeshes.values());
    this.paused = false;

    this.fxGroup = new THREE.Group();
    this.scene.add(this.fxGroup);
  }

  async loadBlenderModels(url = '/models/wizard_chess_set.glb') {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);

    for (const typeName of Object.values(TYPE_MAP)) {
      const node = gltf.scene.getObjectByName(`piece_${typeName}`);
      if (node) {
        this.archetypes.set(typeName, node);
      }
    }

    if (this.archetypes.size < 6) {
      throw new Error(`Incomplete GLB archetypes loaded (${this.archetypes.size}/6)`);
    }
    return true;
  }

  instantiatePieceActor(typeCode, colorCode, square) {
    const typeName = TYPE_MAP[typeCode];
    const template = this.archetypes.get(typeName);
    if (!template) return null;

    const root = template.clone(true);
    const isWhite = colorCode === 'w';

    let bodyNode = null;
    let weaponNode = null;

    root.traverse((child) => {
      if (child.name.endsWith('_body')) bodyNode = child;
      if (child.name.endsWith('_weapon')) weaponNode = child;

      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        child.userData.pieceSquare = square;

        const hasVC = Boolean(child.geometry?.attributes?.color);
        const origMatName = child.material?.name || '';
        let mat;
        if (origMatName.includes('Weapon')) {
          mat = isWhite ? this.materials.wWeapon : this.materials.bWeapon;
        } else if (origMatName.includes('Trim') || origMatName.includes('Bronze')) {
          mat = isWhite ? this.materials.wTrim : this.materials.bTrim;
        } else {
          mat = isWhite ? this.materials.wBody : this.materials.bBody;
        }
        if (!hasVC && mat.vertexColors) {
          const fallback = mat.clone();
          fallback.vertexColors = false;
          mat = fallback;
        }
        child.material = mat;
      }
    });

    const pos = squareToWorld(square);
    const baseYaw = isWhite ? Math.PI : 0;
    root.position.copy(pos);
    root.rotation.set(0, baseYaw, 0);

    this.piecesGroup.add(root);

    const hitProxy = new THREE.Mesh(this.hitCylinderGeo, this.hitProxyMat);
    hitProxy.position.set(pos.x, 0.72, pos.z);
    hitProxy.userData.pieceSquare = square;
    hitProxy.updateMatrixWorld(true);
    this.hitProxyGroup.add(hitProxy);

    const actor = {
      root,
      hitProxy,
      basePos: pos.clone(),
      body: bodyNode,
      weapon: weaponNode,
      weaponRestRot: weaponNode ? weaponNode.rotation.clone() : new THREE.Euler(),
      weaponRestPos: weaponNode ? weaponNode.position.clone() : new THREE.Vector3(),
      color: colorCode,
      type: typeCode,
      square,
      baseYaw,
    };
    this.pieceActors.set(square, actor);
    return actor;
  }

  updateActorSquareRef(actor, newSquare) {
    actor.square = newSquare;
    const pos = squareToWorld(newSquare);
    actor.basePos.copy(pos);
    if (actor.hitProxy) {
      actor.hitProxy.position.set(pos.x, 0.72, pos.z);
      actor.hitProxy.userData.pieceSquare = newSquare;
      actor.hitProxy.updateMatrixWorld(true);
    }
    actor.root.traverse((child) => {
      if (child.isMesh) {
        child.userData.pieceSquare = newSquare;
      }
    });
  }

  setPaused(paused) {
    this.paused = paused;
    if (!paused) {
      this.clock.getDelta(); // prevent large dt jump on resume
    }
  }

  cancelAnimations() {
    this._animEpoch++;
    this.isAnimating = false;
  }

  clearRubble() {
    for (const m of this.perimeterRubble) {
      this.fxGroup.remove(m);
      m.geometry?.dispose();
    }
    this.perimeterRubble = [];
    for (const frag of this.fragments) {
      this.fxGroup.remove(frag.mesh);
      frag.mesh.traverse?.((ch) => {
        if (ch.isMesh && ch.geometry) ch.geometry.dispose();
      });
    }
    this.fragments = [];
  }

  syncBoardFromChess(chess) {
    // Clear existing actors & rebuild cleanly (used on new game, undo, or promotion)
    for (const actor of this.pieceActors.values()) {
      this.piecesGroup.remove(actor.root);
      if (actor.hitProxy) this.hitProxyGroup.remove(actor.hitProxy);
    }
    this.pieceActors.clear();

    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = board[r][c];
        if (!cell) continue;
        const sq = `${FILES[c]}${8 - r}`;
        this.instantiatePieceActor(cell.type, cell.color, sq);
      }
    }
  }

  updateTileHighlights({ chess, selectedSquare, legalMoves, lastMove, dangerSquare, protestSquare, roleplaySquare }) {
    const prevRoleplay = this.roleplaySquare;
    this.roleplaySquare = roleplaySquare;
    this.protestingSquare = protestSquare;

    const inCheck = chess.inCheck();
    const turnColor = chess.turn();
    const legalMap = new Map();
    for (const m of legalMoves || []) {
      legalMap.set(m.to, m);
    }

    for (const [sq, tile] of this.tileMeshes.entries()) {
      const mat = tile.material;
      mat.color.copy(tile.userData.baseColor);
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;

      const piece = chess.get(sq);
      const moveInfo = legalMap.get(sq);

      if (lastMove && (lastMove.from === sq || lastMove.to === sq)) {
        mat.emissive.setHex(0x5c461f);
        mat.emissiveIntensity = 0.45;
      }
      if (sq === roleplaySquare) {
        mat.emissive.setHex(0x2a5c8a);
        mat.emissiveIntensity = 0.65;
      }
      if (sq === selectedSquare) {
        mat.emissive.setHex(0xc89d54);
        mat.emissiveIntensity = 0.72;
      }
      if (moveInfo) {
        if (moveInfo.captured) {
          mat.emissive.setHex(0xb83728);
          mat.emissiveIntensity = 0.78;
        } else {
          mat.emissive.setHex(0x8a6d38);
          mat.emissiveIntensity = 0.48;
        }
      }
      if (sq === dangerSquare || sq === protestSquare) {
        mat.emissive.setHex(0xd94826);
        mat.emissiveIntensity = 0.85;
      }
      if (inCheck && piece?.type === 'k' && piece?.color === turnColor) {
        mat.emissive.setHex(0xe0281e);
        mat.emissiveIntensity = 0.95;
      }

      const markers = this.tileMarkers.get(sq);
      if (markers) {
        markers.legalGroup.visible = Boolean(moveInfo && !moveInfo.captured);
        markers.captureRing.visible = Boolean(moveInfo && moveInfo.captured);
      }
    }

    if (this.cameraMode === '3d-roleplay' && roleplaySquare && roleplaySquare !== prevRoleplay) {
      this.alignRoleplayCamera(roleplaySquare);
    }
  }

  updateResponsiveFov() {
    if (!this.camera) return;
    const aspect = Math.max(this.camera.aspect || 1.33, 0.5);
    const baseTanHalfV = Math.tan(THREE.MathUtils.degToRad(20)); // 40deg vertical FOV on desktop
    const minTanHalfH = 0.48; // Keep full 8-column board + rim framed horizontally on portrait screens
    const requiredTanHalfV = Math.max(baseTanHalfV, minTanHalfH / aspect);
    const targetFov = Math.min(68, THREE.MathUtils.radToDeg(2 * Math.atan(requiredTanHalfV)));
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
  }

  get3DCameraPreset(mode) {
    const isPortrait = (this.camera?.aspect || 1.33) < 1.0;
    if (mode === '3d-top') {
      const zTilt = this.flipped ? -0.01 : 0.01;
      const yTop = isPortrait ? 12.6 : 12.6;
      return { pos: new THREE.Vector3(0, yTop, zTilt), target: new THREE.Vector3(0, 0.25, 0) };
    }
    const zMag = isPortrait ? 10.6 : 7.8;
    const yVal = isPortrait ? 9.8 : 6.5;
    const zSide = this.flipped ? -zMag : zMag;
    return { pos: new THREE.Vector3(0, yVal, zSide), target: new THREE.Vector3(0, isPortrait ? 0.2 : 0.35, 0) };
  }

  setCameraMode(mode) {
    this.cameraMode = mode;
    this.updateResponsiveFov();
    if (mode === '3d' || mode === '3d-top') {
      this.controls.enabled = true;
      const { pos, target } = this.get3DCameraPreset(mode);
      this.smoothCameraTo(pos, target);
    } else if (mode === '3d-roleplay' && this.roleplaySquare) {
      this.alignRoleplayCamera(this.roleplaySquare);
    }
  }

  setFlipped(flipped) {
    this.flipped = flipped;
    if (this.cameraMode === '3d' || this.cameraMode === '3d-top') {
      this.setCameraMode(this.cameraMode);
    }
  }

  alignRoleplayCamera(square) {
    const actor = this.pieceActors.get(square);
    const pos = actor ? actor.root.position.clone() : squareToWorld(square);
    const dirSign = actor?.color === 'b' ? -1 : 1; // Behind the piece's shoulders looking across board
    const camPos = new THREE.Vector3(pos.x + 0.55 * dirSign, 2.25, pos.z + 2.35 * dirSign);
    const lookTarget = new THREE.Vector3(pos.x * 0.4, 0.75, pos.z - 2.6 * dirSign);
    this.smoothCameraTo(camPos, lookTarget);
  }

  smoothCameraTo(targetCamPos, targetLookAt, durationMs = 560) {
    const camId = (this._camTweenId = (this._camTweenId || 0) + 1);
    const startPos = this.camera.position.clone();
    const startTarget = this.controls.target.clone();
    const t0 = performance.now();

    const step = (now) => {
      if (camId !== this._camTweenId) return;
      const p = Math.min(1, (now - t0) / durationMs);
      const ease = 1 - Math.pow(1 - p, 3);
      this.camera.position.lerpVectors(startPos, targetCamPos, ease);
      this.controls.target.lerpVectors(startTarget, targetLookAt, ease);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  showFloatingSpeech(square, text, mood = 'confident') {
    const actor = this.pieceActors.get(square);
    const basePos = actor ? actor.root.position.clone() : squareToWorld(square);
    basePos.y += actor?.type === 'k' || actor?.type === 'q' ? 1.85 : 1.45;

    this.speechEl.textContent = text;
    this.speechEl.dataset.mood = mood;
    this.speechEl.classList.remove('hidden');

    this.activeSpeech = {
      square,
      worldPos: basePos,
      expireAt: performance.now() + 4200,
    };
  }

  triggerProtestHeadShake(square) {
    const actor = this.pieceActors.get(square);
    if (!actor) return;
    soundEngine.playPieceProtest();

    const baseYaw = actor.root.rotation.y;
    const t0 = performance.now();
    const dur = 540;

    const shakeStep = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const decay = 1 - p;
      actor.root.rotation.y = baseYaw + Math.sin(p * Math.PI * 7) * 0.36 * decay;
      actor.root.rotation.z = Math.sin(p * Math.PI * 5) * 0.08 * decay;
      if (p < 1) {
        requestAnimationFrame(shakeStep);
      } else {
        actor.root.rotation.y = baseYaw;
        actor.root.rotation.z = 0;
      }
    };
    requestAnimationFrame(shakeStep);
  }

  spawnShatterExplosion(worldPos, victimColor, strikeDir, isHeavyPiece = false, isEmbodiedVictim = false, victimActor = null) {
    const isWhite = victimColor === 'w';
    const stoneMat = isWhite ? this.materials.wFrag : this.materials.bFrag;
    const trimMat = isWhite ? this.materials.wTrim : this.materials.bTrim;
    const count = isHeavyPiece ? 34 : 26;

    // Clone victim's weapon to toss spinning violently across the chamber
    if (victimActor?.weapon) {
      const thrownWpn = victimActor.weapon.clone(true);
      thrownWpn.traverse((ch) => {
        if (ch.isMesh) {
          ch.material = isWhite ? this.materials.wWeapon : this.materials.bWeapon;
          if (!ch.geometry?.attributes?.color && ch.material.vertexColors) {
            const cMat = ch.material.clone();
            cMat.vertexColors = false;
            ch.material = cMat;
          }
          ch.castShadow = true;
        }
      });
      thrownWpn.position.set(worldPos.x, 0.85, worldPos.z);
      this.fxGroup.add(thrownWpn);
      this.fragments.push({
        mesh: thrownWpn,
        vel: new THREE.Vector3(
          strikeDir.x * 3.8 + (Math.random() - 0.5) * 1.8,
          4.8 + Math.random() * 1.8,
          strikeDir.z * 3.8 + (Math.random() - 0.5) * 1.8
        ),
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18),
        bornAt: performance.now(),
        lifeMs: 3600,
        isWeapon: true,
        canKeepRubble: false,
      });
    }

    for (let i = 0; i < count; i++) {
      const scale = 0.07 + Math.random() * 0.14;
      const geo = i % 3 === 0 ? new THREE.DodecahedronGeometry(scale, 0) : new THREE.TetrahedronGeometry(scale * 1.25, 0);
      let mat = stoneMat;
      if (i % 5 === 0) {
        const trimFallback = trimMat.clone();
        trimFallback.vertexColors = false;
        mat = trimFallback;
      }
      const mesh = new THREE.Mesh(geo, mat);

      mesh.scale.set(0.7 + Math.random() * 0.9, 0.5 + Math.random() * 0.8, 0.7 + Math.random() * 0.9);
      mesh.position.set(
        worldPos.x + (Math.random() - 0.5) * 0.36,
        0.18 + Math.random() * 1.05,
        worldPos.z + (Math.random() - 0.5) * 0.36
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.fxGroup.add(mesh);

      const burstAngle = Math.random() * Math.PI * 2;
      const radialSpeed = 1.6 + Math.random() * 3.8;
      const vel = new THREE.Vector3(
        Math.cos(burstAngle) * radialSpeed + strikeDir.x * (2.4 + Math.random() * 2.2),
        2.2 + Math.random() * 4.2,
        Math.sin(burstAngle) * radialSpeed + strikeDir.z * (2.4 + Math.random() * 2.2)
      );

      this.fragments.push({
        mesh,
        vel,
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        bornAt: performance.now(),
        lifeMs: 4200 + Math.random() * 1800,
        isWeapon: false,
        canKeepRubble: i < 5,
      });
    }

    // 10 Stone Impact Dust Puff Billboards
    const puffGeo = new THREE.PlaneGeometry(0.45, 0.45);
    for (let p = 0; p < 10; p++) {
      const puffMat = new THREE.MeshBasicMaterial({
        map: this.dustTexture,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const puff = new THREE.Mesh(puffGeo, puffMat);
      puff.position.set(
        worldPos.x + (Math.random() - 0.5) * 0.45,
        0.22 + Math.random() * 0.55,
        worldPos.z + (Math.random() - 0.5) * 0.45
      );
      this.fxGroup.add(puff);
      const a = Math.random() * Math.PI * 2;
      const spd = 0.6 + Math.random() * 1.4;
      this.dustPuffs.push({
        mesh: puff,
        vel: new THREE.Vector3(Math.cos(a) * spd, 0.55 + Math.random() * 0.8, Math.sin(a) * spd),
        bornAt: performance.now(),
        lifeMs: 900,
      });
    }

    // Fiery steel-on-stone impact sparks
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffb84d });
    const sparkGeo = new THREE.BoxGeometry(0.035, 0.035, 0.14);
    for (let s = 0; s < 16; s++) {
      const sp = new THREE.Mesh(sparkGeo, sparkMat);
      sp.position.set(worldPos.x, 0.72, worldPos.z);
      this.fxGroup.add(sp);
      const a = Math.random() * Math.PI * 2;
      const spd = 3.0 + Math.random() * 5.0;
      this.sparks.push({
        mesh: sp,
        vel: new THREE.Vector3(Math.cos(a) * spd, 1.5 + Math.random() * 3.8, Math.sin(a) * spd),
        bornAt: performance.now(),
        lifeMs: 420,
      });
    }

    this.shakeIntensity = isEmbodiedVictim ? 0.38 : isHeavyPiece ? 0.18 : 0.11;
    soundEngine.playStoneShatter(isHeavyPiece ? 1.25 : 1.0);
  }

  /**
   * Animates autonomous piece march, violent weapon strike + victim stone shattering,
   * castling rook march, en passant strike, and Checkmate King sword-drop!
   */
  async animateChessMove(moveResult, isGameOverCheckmate = false, embodiedVictimHit = false) {
    const epoch = this._animEpoch;
    this.isAnimating = true;

    const fromSq = moveResult.from;
    const toSq = moveResult.to;
    const attacker = this.pieceActors.get(fromSq);

    if (!attacker) {
      this.isAnimating = false;
      return;
    }

    // Determine victim actor (handling En Passant where victim sits on [toFile][fromRank]!)
    let victimSq = toSq;
    if (moveResult.flags && moveResult.flags.includes('e')) {
      victimSq = `${toSq[0]}${fromSq[1]}`;
    }
    const victim = moveResult.captured ? this.pieceActors.get(victimSq) : null;

    const startPos = attacker.root.position.clone();
    const targetPos = squareToWorld(toSq);
    const delta = new THREE.Vector3().subVectors(targetPos, startPos);
    const totalDist = delta.length();
    const moveDir = delta.clone().normalize();
    const marchYaw = Math.atan2(moveDir.x, moveDir.z);

    // 1. Rotate smoothly to face march direction
    if (!(await this.tweenValue(170, (p) => {
      attacker.root.rotation.y = this.lerpAngle(attacker.baseYaw, marchYaw, p);
    }))) return;

    if (victim) {
      // Stop 0.72m short of victim to wind up and unleash melee weapon strike!
      const stopDist = Math.max(0.15, totalDist - 0.72);
      const duelStandPos = startPos.clone().addScaledVector(moveDir, stopDist);
      const isKnight = attacker.type === 'n';
      const walkMs = Math.min(720, Math.max(320, stopDist * 195));

      soundEngine.playStoneSlide(walkMs / 1000);
      let lastStepIdx = -1;

      if (!(await this.tweenValue(walkMs, (p) => {
        const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        attacker.root.position.lerpVectors(startPos, duelStandPos, ease);

        if (isKnight) {
          attacker.root.position.y = Math.sin(p * Math.PI) * 0.72;
          attacker.root.rotation.x = -Math.sin(p * Math.PI) * 0.28;
        } else {
          // Heavy living stone march stomp!
          const stepCycles = Math.max(2, Math.round(stopDist * 2.5));
          const stepWave = Math.abs(Math.sin(p * Math.PI * stepCycles));
          attacker.root.position.y = stepWave * 0.075;
          attacker.root.rotation.z = Math.sin(p * Math.PI * stepCycles) * 0.055;
          const curStep = Math.floor(p * stepCycles);
          if (curStep !== lastStepIdx && p > 0.08 && p < 0.94) {
            lastStepIdx = curStep;
            soundEngine.playFootstepThud(0.16);
          }
        }
      }))) return;
      attacker.root.position.y = 0;
      attacker.root.rotation.x = 0;
      attacker.root.rotation.z = 0;

      // Face directly toward victim (handles En Passant side-slash too!)
      const victimWorldPos = victim.root.position.clone();
      const strikeVec = new THREE.Vector3().subVectors(victimWorldPos, attacker.root.position).normalize();
      const strikeYaw = Math.atan2(strikeVec.x, strikeVec.z);
      attacker.root.rotation.y = strikeYaw;

      // Victim turns in alarm toward attacker right before impact!
      victim.root.rotation.y = Math.atan2(-strikeVec.x, -strikeVec.z);

      // 2. Wind-up weapon overhead!
      const wpn = attacker.weapon;
      const baseWpnX = attacker.weaponRestRot.x;
      if (!(await this.tweenValue(210, (p) => {
        const ease = 1 - Math.pow(1 - p, 2);
        if (wpn) wpn.rotation.x = baseWpnX - 0.95 * ease;
        attacker.root.rotation.x = -0.10 * ease;
      }))) return;

      soundEngine.playSwordSwing();

      // 3. Violent lunge & downward smash!
      if (!(await this.tweenValue(115, (p) => {
        const ease = p * p;
        if (wpn) wpn.rotation.x = baseWpnX - 0.95 + 2.05 * ease;
        attacker.root.rotation.x = -0.10 + 0.24 * ease;
      }))) return;

      // 4. SHATTER VICTIM INTO FLYING STONE FRAGMENTS + THROWN WEAPON + DUST!
      const heavy = ['q', 'r', 'k'].includes(attacker.type) || ['q', 'r'].includes(victim.type);
      this.spawnShatterExplosion(victimWorldPos, victim.color, strikeVec, heavy, embodiedVictimHit, victim);
      this.piecesGroup.remove(victim.root);
      if (victim.hitProxy) this.hitProxyGroup.remove(victim.hitProxy);
      this.pieceActors.delete(victimSq);

      // Brief dramatic hit-stop pause & weapon recovery while stepping onto conquered square
      if (!(await this.tweenValue(340, (p) => {
        const ease = 1 - Math.pow(1 - p, 3);
        attacker.root.position.lerpVectors(duelStandPos, targetPos, ease);
        if (wpn) wpn.rotation.x = baseWpnX + 1.10 * (1 - ease);
        attacker.root.rotation.x = 0.14 * (1 - ease);
      }))) return;
    } else {
      // Non-capture autonomous walk (or Knight cavalry jump over pieces!)
      const isKnight = attacker.type === 'n';
      const walkMs = Math.min(760, Math.max(320, totalDist * 190));
      if (!isKnight) soundEngine.playStoneSlide(walkMs / 1000);
      else soundEngine.playFootstepThud(0.22);

      let lastStepIdx = -1;
      if (!(await this.tweenValue(walkMs, (p) => {
        const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        attacker.root.position.lerpVectors(startPos, targetPos, ease);

        if (isKnight) {
          attacker.root.position.y = Math.sin(p * Math.PI) * 0.95;
          attacker.root.rotation.x = -Math.sin(p * Math.PI * 2) * 0.22;
        } else {
          const stepCycles = Math.max(2, Math.round(totalDist * 2.4));
          attacker.root.position.y = Math.abs(Math.sin(p * Math.PI * stepCycles)) * 0.065;
          attacker.root.rotation.z = Math.sin(p * Math.PI * stepCycles) * 0.05;
          const curStep = Math.floor(p * stepCycles);
          if (curStep !== lastStepIdx && p > 0.1 && p < 0.92) {
            lastStepIdx = curStep;
            soundEngine.playFootstepThud(0.14);
          }
        }
      }))) return;
      if (isKnight) soundEngine.playFootstepThud(0.28);
    }

    // Handle Castling Rook simultaneous slide (Kingside 'k' or Queenside 'q')
    if (moveResult.flags && (moveResult.flags.includes('k') || moveResult.flags.includes('q'))) {
      const rankChar = toSq[1];
      const isKingside = moveResult.flags.includes('k');
      const rookFrom = `${isKingside ? 'h' : 'a'}${rankChar}`;
      const rookTo = `${isKingside ? 'f' : 'd'}${rankChar}`;
      const rookActor = this.pieceActors.get(rookFrom);
      if (rookActor) {
        const rStart = rookActor.root.position.clone();
        const rEnd = squareToWorld(rookTo);
        soundEngine.playStoneSlide(0.35);
        if (!(await this.tweenValue(340, (p) => {
          rookActor.root.position.lerpVectors(rStart, rEnd, 1 - Math.pow(1 - p, 3));
        }))) return;
        this.pieceActors.delete(rookFrom);
        this.updateActorSquareRef(rookActor, rookTo);
        this.pieceActors.set(rookTo, rookActor);
      }
    }

    if (epoch !== this._animEpoch) return;

    // Settle attacker back to faction forward stance
    const homeYaw = attacker.color === 'w' ? Math.PI : 0;
    attacker.root.position.copy(targetPos);
    attacker.root.rotation.z = 0;
    attacker.root.rotation.x = 0;
    if (!(await this.tweenValue(160, (p) => {
      attacker.root.rotation.y = this.lerpAngle(attacker.root.rotation.y, homeYaw, p);
    }))) return;
    attacker.baseYaw = homeYaw;

    this.pieceActors.delete(fromSq);
    this.updateActorSquareRef(attacker, toSq);
    this.pieceActors.set(toSq, attacker);

    // Handle Pawn Promotion model upgrade!
    if (moveResult.promotion) {
      this.piecesGroup.remove(attacker.root);
      if (attacker.hitProxy) this.hitProxyGroup.remove(attacker.hitProxy);
      this.pieceActors.delete(toSq);
      this.instantiatePieceActor(moveResult.promotion, attacker.color, toSq);
      soundEngine.playSwordDrop();
    }

    // Iconic Philosopher's Stone Checkmate: Defeated King bows and drops his royal greatsword!
    if (isGameOverCheckmate) {
      const defeatedColor = attacker.color === 'w' ? 'b' : 'w';
      for (const act of this.pieceActors.values()) {
        if (act.type === 'k' && act.color === defeatedColor) {
          soundEngine.playSwordDrop();
          const wpn = act.weapon;
          if (!(await this.tweenValue(680, (p) => {
            const ease = p * p;
            if (act.body) act.body.rotation.x = 0.28 * ease;
            if (wpn) {
              wpn.position.y = act.weaponRestPos.y - 0.88 * ease;
              wpn.position.z = act.weaponRestPos.z + 0.42 * ease;
              wpn.rotation.x = act.weaponRestRot.x + 1.48 * ease;
              wpn.rotation.z = 0.35 * ease;
            }
          }))) return;
          break;
        }
      }
    }

    if (epoch === this._animEpoch) {
      this.isAnimating = false;
    }
  }

  lerpAngle(a, b, t) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }

  tweenValue(durationMs, onUpdate) {
    const epoch = this._animEpoch;
    return new Promise((resolve) => {
      const t0 = performance.now();
      const tick = (now) => {
        if (epoch !== this._animEpoch) {
          resolve(false);
          return;
        }
        const p = Math.min(1, (now - t0) / durationMs);
        onUpdate(p);
        if (p < 1) {
          requestAnimationFrame(tick);
        } else {
          resolve(true);
        }
      };
      requestAnimationFrame(tick);
    });
  }

  bindEvents() {
    let downPos = { x: 0, y: 0 };
    const activePointers = new Set();
    let downPointerId = null;
    let wasMultiTouch = false;

    this.renderer.domElement.addEventListener('pointerdown', (e) => {
      activePointers.add(e.pointerId);
      if (activePointers.size > 1) {
        wasMultiTouch = true;
      } else {
        wasMultiTouch = false;
        downPointerId = e.pointerId;
        downPos = { x: e.clientX, y: e.clientY };
      }
    });

    this.renderer.domElement.addEventListener('pointerup', (e) => {
      activePointers.delete(e.pointerId);
      const multiTouchActive = wasMultiTouch;
      if (activePointers.size === 0) {
        wasMultiTouch = false;
      }
      if (this.isAnimating || multiTouchActive || e.pointerId !== downPointerId) return;

      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      const tapThreshold = e.pointerType === 'touch' ? 16 : 7;
      if (dist > tapThreshold) return; // Was an OrbitControls drag, not a tap/click

      const sq = this.pickSquareFromEvent(e);
      if (sq) {
        this.callbacks.onSquareClick?.(sq);
      }
    });

    this.renderer.domElement.addEventListener('pointercancel', (e) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size === 0) {
        wasMultiTouch = false;
      }
    });

    let hoverRafPending = false;
    let lastMoveEvent = null;
    let lastHoverSquare = null;

    this.renderer.domElement.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || this.isAnimating || this.paused) return;
      lastMoveEvent = e;
      if (hoverRafPending) return;
      hoverRafPending = true;
      requestAnimationFrame(() => {
        hoverRafPending = false;
        if (this.isAnimating || this.paused || !lastMoveEvent) return;
        const sq = this.pickSquareFromEvent(lastMoveEvent);
        this.renderer.domElement.style.cursor = sq ? 'pointer' : 'grab';
        if (sq !== lastHoverSquare) {
          lastHoverSquare = sq;
          this.callbacks.onSquareHover?.(sq);
        }
      });
    });

    window.addEventListener('resize', () => this.handleResize());
  }

  pickSquareFromEvent(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);

    // Raycast against low-poly off-scene hit proxies (~512 tris instead of 275k sculpted tris)
    const pieceHits = this.raycaster.intersectObjects(this.hitProxyGroup.children, false);
    if (pieceHits.length > 0) {
      const sq = pieceHits[0].object.userData?.pieceSquare;
      if (sq) return sq;
    }

    const tileHits = this.raycaster.intersectObjects(this._tileMeshArray, false);
    if (tileHits.length > 0) {
      return tileHits[0].object.userData.square || null;
    }
    return null;
  }

  handleResize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.updateResponsiveFov();
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    const isPortrait = (w / h) < 1.0;
    if (!this.isAnimating && (this.cameraMode === '3d' || this.cameraMode === '3d-top') && isPortrait !== this._wasPortrait) {
      this._wasPortrait = isPortrait;
      this.setCameraMode(this.cameraMode);
    }
  }

  startLoop() {
    const animate = () => {
      requestAnimationFrame(animate);
      if (this.paused) return;

      const dt = Math.min(0.05, this.clock.getDelta());
      const elapsed = this.clock.elapsedTime;
      const now = performance.now();

      // Subtle living breathing sway on idle stone pieces & anxious tremble on endangered piece
      if (!this.isAnimating) {
        for (const [sq, actor] of this.pieceActors.entries()) {
          if (sq === this.protestingSquare) {
            actor.root.position.x = actor.basePos.x + Math.sin(elapsed * 34) * 0.018;
          } else {
            actor.root.position.x = actor.basePos.x;
            actor.root.rotation.z = Math.sin(elapsed * 1.4 + sq.charCodeAt(0)) * 0.008;
          }
        }
      }

      // Flickering Hogwarts Torch Braziers + Halo Glow + Drifting Chamber Motes
      for (const t of this.torchLights) {
        t.light.intensity = t.baseIntensity + Math.sin(elapsed * 9.5 + t.phase) * 0.95 + Math.cos(elapsed * 17 + t.phase) * 0.50;
      }
      for (const f of this.torchFlames) {
        const s = 0.92 + Math.sin(elapsed * 12 + f.phase) * 0.14;
        f.mesh.scale.set(s, 0.88 + Math.cos(elapsed * 15 + f.phase) * 0.20, s);
        if (f.glow) {
          const g = 2.25 + Math.sin(elapsed * 10 + f.phase) * 0.25;
          f.glow.scale.set(g, g, 1);
        }
      }
      if (this.chamberMotes) {
        const posAttr = this.chamberMotes.geometry.attributes.position;
        for (let i = 0; i < posAttr.count; i++) {
          let y = posAttr.getY(i) + dt * 0.16;
          if (y > 5.4) y = 0.2;
          posAttr.setY(i, y);
        }
        posAttr.needsUpdate = true;
      }

      // Physics update for shattered stone chunks & thrown weapons
      for (let i = this.fragments.length - 1; i >= 0; i--) {
        const frag = this.fragments[i];
        const age = now - frag.bornAt;
        if (age > frag.lifeMs) {
          this.fxGroup.remove(frag.mesh);
          frag.mesh.traverse?.((ch) => {
            if (ch.isMesh && ch.geometry) ch.geometry.dispose();
          });
          this.fragments.splice(i, 1);
          continue;
        }

        frag.vel.y -= 13.5 * dt; // Gravity
        frag.mesh.position.addScaledVector(frag.vel, dt);
        frag.mesh.rotation.x += frag.rotVel.x * dt;
        frag.mesh.rotation.y += frag.rotVel.y * dt;
        frag.mesh.rotation.z += frag.rotVel.z * dt;

        // Bounce on board surface or lower dungeon floor
        const inBoard = Math.abs(frag.mesh.position.x) < 4.5 && Math.abs(frag.mesh.position.z) < 4.5;
        const groundY = inBoard ? 0.04 : -0.31;
        if (frag.mesh.position.y < groundY) {
          frag.mesh.position.y = groundY;
          frag.vel.y = Math.abs(frag.vel.y) * 0.34;
          frag.vel.x *= 0.68;
          frag.vel.z *= 0.68;
          frag.rotVel.multiplyScalar(0.65);

          // Keep up to 45 perimeter stone rubble chunks outside playable squares
          const outsideBoard = Math.abs(frag.mesh.position.x) > 4.3 || Math.abs(frag.mesh.position.z) > 4.3;
          if (frag.canKeepRubble && outsideBoard && frag.vel.lengthSq() < 0.08 && age > 650) {
            this.fragments.splice(i, 1);
            this.perimeterRubble.push(frag.mesh);
            if (this.perimeterRubble.length > 45) {
              const oldest = this.perimeterRubble.shift();
              this.fxGroup.remove(oldest);
              oldest.geometry?.dispose();
            }
            continue;
          }
        }

        // Fade down scale at end of life
        if (age > frag.lifeMs - 700) {
          const rem = Math.max(0.01, (frag.lifeMs - age) / 700);
          frag.mesh.scale.multiplyScalar(0.96 + 0.04 * rem);
        }
      }

      // Expanding stone impact dust puffs
      for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
        const puff = this.dustPuffs[i];
        const age = now - puff.bornAt;
        if (age > puff.lifeMs) {
          this.fxGroup.remove(puff.mesh);
          puff.mesh.material.dispose();
          this.dustPuffs.splice(i, 1);
          continue;
        }
        const t = age / puff.lifeMs;
        puff.mesh.position.addScaledVector(puff.vel, dt);
        puff.vel.multiplyScalar(0.94);
        const s = 1.0 + t * 2.4;
        puff.mesh.scale.set(s, s, 1);
        puff.mesh.material.opacity = 0.70 * (1 - t);
        puff.mesh.quaternion.copy(this.camera.quaternion);
      }

      // Physics update for collision sparks
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const sp = this.sparks[i];
        const age = now - sp.bornAt;
        if (age > sp.lifeMs) {
          this.fxGroup.remove(sp.mesh);
          sp.mesh.geometry.dispose();
          this.sparks.splice(i, 1);
          continue;
        }
        sp.vel.y -= 9.8 * dt;
        sp.mesh.position.addScaledVector(sp.vel, dt);
        sp.mesh.lookAt(sp.mesh.position.clone().add(sp.vel));
      }

      // Camera impact shake decay
      if (this.shakeIntensity > 0.002) {
        this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
        this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
        this.shakeIntensity *= 0.86;
      } else {
        this.shakeIntensity = 0;
      }

      // Project 3D speech bubble onto screen
      if (this.activeSpeech) {
        if (now > this.activeSpeech.expireAt) {
          this.speechEl.classList.add('hidden');
          this.activeSpeech = null;
        } else {
          const actor = this.pieceActors.get(this.activeSpeech.square);
          const anchor = actor ? actor.root.position.clone() : this.activeSpeech.worldPos.clone();
          if (actor) anchor.y += actor.type === 'k' || actor.type === 'q' ? 1.85 : 1.42;

          const proj = anchor.project(this.camera);
          if (proj.z < 1) {
            const x = (proj.x * 0.5 + 0.5) * this.container.clientWidth;
            const y = (-proj.y * 0.5 + 0.5) * this.container.clientHeight;
            const pad = Math.min(140, Math.floor(this.container.clientWidth * 0.42));
            this.speechEl.style.left = `${Math.min(this.container.clientWidth - pad, Math.max(pad, x))}px`;
            this.speechEl.style.top = `${Math.max(48, y)}px`;
          }
        }
      }

      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    animate();
  }
}
