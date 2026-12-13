import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export function iniciarCenaDoTour(painel) {
  const $ = (id) => painel.querySelector(`[data-tour="${id}"]`);
  const base = new URL('./tour/', location.href);
  const palco = $('palco');
  const largura = () => Math.max(1, palco.clientWidth);
  const altura = () => Math.max(1, palco.clientHeight);
  let precisaRenderizar = true;
  let pronto = false;
  const invalidar = () => {
    precisaRenderizar = true;
  };
  const erroAoCarregar = (erro) => {
    console.error(erro);
    $('pt').textContent =
      'Não foi possível abrir a cena. Recarregue a página para tentar novamente.';
    $('pb').hidden = true;
  };
  const touch = matchMedia('(pointer:coarse)').matches;
  const EYE = 1.65;
  // cota do chão (anexo e rua oeste 1 m abaixo; escadaria entre os blocos do anexo)
  const DZW = -1,
    SYP = 52.6,
    ST = { y0: 20.65, y1: 33.575, xtop: -12.225, tread: 0.42, n: 6 };
  function westGround(x, y) {
    if (x >= -3.6) return 0;
    const d = Math.max(0, -3.6 - y, y - (SYP + 3.6));
    const wy = Math.max(0, Math.min(1, 1 - d / 14));
    const wx = Math.max(
      Math.max(0, Math.min(1, (-3.6 - x) / 6)),
      Math.max(0, Math.min(1, 1 - d / 6)),
    );
    return DZW * wy * wx;
  }
  const ANX = [
    { sp: -9.135, y0: 1.0, y1: 20.6, x0: -12.825 },
    { sp: -8.695, y0: 33.625, y1: 53.45, x0: -12.425 },
  ];
  function groundZ(x, y) {
    if (x >= -3.6) return 0;
    for (const b of ANX) {
      if (y >= b.y0 - 0.35 && y <= b.y1 + 0.35) {
        if (x >= b.sp) return 0;
        if (x >= b.x0 - 0.2) return DZW;
      }
    }
    if (y > ST.y0 && y < ST.y1) {
      if (x >= ST.xtop) return 0;
      const k = Math.floor((ST.xtop - x) / ST.tread);
      if (k < ST.n - 1) return (-(k + 1) * -DZW) / ST.n;
    }
    return westGround(x, y);
  }
  const STOPS = [
    ['Cam_Anexo_Escada', 'Anexo e escadaria'],
    ['Cam_Entrada_Oeste', 'Entrada do Mercado'],
    ['Cam_Fachada_Entrada', 'Fachada e entrada'],
    ['Cam_Esquina', 'Esquina'],
    ['Cam_Venda_Redes', 'Venda de redes'],
    ['Cam_Corredor_Anexo', 'Corredor do anexo'],
    ['Cam_Nave_Sul', 'Nave sul'],
    ['Cam_Boxes', 'Boxes'],
    ['Cam_Patio_Torre', 'Pátio e caixa d’água'],
    ['Cam_Nave_Norte', 'Nave norte'],
    ['Cam_Alto', 'Vista elevada'],
    ['Cam_Aereo', 'Vista aérea'],
  ];

  // ---------- arquivos estáticos do levantamento
  const b64 = (s) => {
    const bin = atob(s.trim()),
      u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  };
  async function getBin(nome) {
    const resposta = await fetch(new URL(nome, base));
    if (!resposta.ok) throw new Error(`Falha ao carregar ${nome}`);
    return resposta.arrayBuffer();
  }
  const getJSON = async (n) => JSON.parse(new TextDecoder().decode(await getBin(n)));
  const texURL = (nome) => new URL('tex/' + nome, base).href;

  let need = 0,
    done = 0;
  function tick(add) {
    if (add) need += add;
    else done++;
    $('pb').max = need;
    $('pb').value = done;
    invalidar();
  }

  // ---------- renderer / cena
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true });
  } catch (erro) {
    erroAoCarregar(erro);
    return;
  }
  const ajustarResolucao = () => {
    const pixels = largura() * altura();
    renderer.setPixelRatio(
      Math.min(devicePixelRatio, touch ? 1 : 1.25, Math.sqrt(800_000 / pixels)),
    );
    renderer.setSize(largura(), altura(), false);
  };
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // cena estática: sombra calculada uma vez
  const shadowsDirty = () => {
    renderer.shadowMap.needsUpdate = true;
    invalidar();
  };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, largura() / altura(), 0.05, 900);
  const B = (x, y, z) => new THREE.Vector3(x, z, -y);
  const C = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1),
    Ci = C.clone().invert();
  const toThree = (m) => C.clone().multiply(m).multiply(Ci);

  const manager = new THREE.LoadingManager();
  manager.onStart = () => {};
  const tl = new THREE.TextureLoader();
  const T = (f, srgb = true, rot = 0) => {
    tick(1);
    const t = tl.load(
      texURL(f),
      () => {
        tick();
      },
      undefined,
      () => {
        tick();
      },
    );
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (rot) {
      t.center.set(0.5, 0.5);
      t.rotation = rot;
    }
    return t;
  };

  // céu: fundo em WebP + iluminação de um HDR pequeno
  tick(1);
  getBin('tex/ceu_env.hdr')
    .then((buf) => {
      const d = new RGBELoader().parse(buf);
      const h = new THREE.DataTexture(d.data, d.width, d.height, THREE.RGBAFormat, d.type);
      h.colorSpace = THREE.LinearSRGBColorSpace;
      h.flipY = true;
      h.magFilter = h.minFilter = THREE.LinearFilter;
      h.generateMipmaps = false;
      h.needsUpdate = true;
      h.mapping = THREE.EquirectangularReflectionMapping;
      scene.environment = h;
      scene.environmentRotation = new THREE.Euler(0, -2.1, 0);
      tick();
    })
    .catch((e) => {
      console.error(e);
      tick();
    });
  {
    const bg = T('ceu_fundo.webp');
    bg.mapping = THREE.EquirectangularReflectionMapping;
    bg.wrapS = THREE.ClampToEdgeWrapping;
    scene.background = bg;
    scene.backgroundRotation = new THREE.Euler(0, -2.1, 0);
  }
  const sun = new THREE.DirectionalLight(0xfff1dc, 3.1);
  const toSun = B(-0.26, 0.558, 0.788).normalize(),
    CEN = B(41, 26.3, 0);
  sun.position.copy(CEN).addScaledVector(toSun, 120);
  sun.target.position.copy(CEN);
  sun.castShadow = true;
  const sc = sun.shadow.camera;
  sc.left = -66;
  sc.right = 66;
  sc.top = 56;
  sc.bottom = -56;
  sc.near = 10;
  sc.far = 260;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xdfe8f0, 0x5a5650, 0.25));

  // ---------- materiais (coordenadas do mundo, em metros)
  const tile = T('azulejo_branco.webp'),
    tileN = T('azulejo_nor.webp', false),
    conc = T('concreto_diff.webp'),
    azul = T('azulejo.webp'),
    ondX = T('ondulado_nor.webp', false),
    ondY = T('ondulado_nor.webp', false, Math.PI / 2),
    grade = T('grade_alpha.png', false),
    ondDoor = T('ondulado_nor.webp', false, Math.PI / 2),
    piso = T('piso_d.webp'),
    pisoN = T('piso_n.webp', false),
    pisoR = T('piso_r.webp', false),
    reb = T('reboco_d.webp'),
    rebN = T('reboco_n.webp', false),
    liso = T('liso_d.webp'),
    lisoN = T('liso_n.webp', false),
    pint2 = T('pint2_d.webp'),
    pint2N = T('pint2_n.webp', false),
    mad = T('madeira_d.webp'),
    madN = T('madeira_n.webp', false),
    chapa = T('chapa_d.webp');

  // ---------- desgaste: manchas, sujeira no rodapé e escorridos de chuva (ruído procedural no mundo)
  const NOISE_GLSL = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p*=2.03;a*=.5;}return s;}`;
  function weather(mat, o) {
    o = Object.assign(
      { base: 0.9, g: 0.35, b: 0.22, s: 0.18, top: 99, floor: false, m: 0, mFrom: 0 },
      o,
    );
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      if (prev) prev(sh, r);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
        .replace(
          '#include <worldpos_vertex>',
          '#include <worldpos_vertex>\nvWP=(modelMatrix*vec4(transformed,1.0)).xyz;',
        );
      const F = o.floor
        ? `
      float bl=fbm(vWP.xz*0.45); float sp=fbm(vWP.xz*3.1);
      float k=smoothstep(.45,.8,bl)*${o.b.toFixed(3)}+smoothstep(.62,.9,sp)*${(o.b * 0.6).toFixed(3)};
      diffuseColor.rgb*=1.0-k; wRough=-k*0.6;`
        : `
      float hz=vWP.x+vWP.z;
      float bl=fbm(vec2(hz*0.35,vWP.y*0.5));
      float yb=min(abs(vWP.y-0.0),abs(vWP.y+1.0));
      float gb=(1.0-smoothstep(0.0,${o.base.toFixed(3)},yb))*(0.6+0.4*fbm(vec2(hz*2.5,vWP.y*3.0)));
      float st=smoothstep(.72,.96,vn(vec2(hz*9.0,vWP.y*0.25+hz)))*(0.4+0.6*fbm(vec2(hz,vWP.y)*1.3));
      float k=gb*${o.g.toFixed(3)}+smoothstep(.45,.85,bl)*${o.b.toFixed(3)}+st*${o.s.toFixed(3)};
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.78,.74,.68),clamp(k*1.6,0.,1.))*(1.0-k*0.35); wRough=k*0.15;
      ${
        o.m > 0
          ? `{ float mz=smoothstep(${o.mFrom.toFixed(2)},${(o.mFrom + 0.8).toFixed(2)},vWP.y);
        float mv=fbm(vec2(hz*1.1,vWP.y*0.22))*0.65+fbm(vec2(hz*4.0,vWP.y*0.6))*0.35;
        float ms=smoothstep(.38,.62,mv)*mz;  float wp=smoothstep(.72,.8,fbm(vec2(hz*0.7+7.0,vWP.y*0.9)))*mz;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.11,.115,.10),ms*${o.m.toFixed(2)});
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.77,.73),wp*0.55); }`
          : ''
      }`;
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vWP;float wRough=0.;' + NOISE_GLSL,
        )
        .replace('#include <map_fragment>', '#include <map_fragment>\n{' + F + '}')
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+wRough,0.04,1.0);',
        );
    };
    mat.customProgramCacheKey = () => 'w' + JSON.stringify(o) + (prev ? 's' : '');
    return mat;
  }
  const std = (o) =>
    new THREE.MeshStandardMaterial(
      Object.assign({ roughness: 0.85, metalness: 0, envMapIntensity: 0.6 }, o),
    );
  function split(base, topMap, topTint, h, ratio) {
    base.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, {
        topMap: { value: topMap },
        topTint: { value: new THREE.Color(topTint) },
        splitH: { value: h },
        topScale: { value: ratio },
      });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vWY;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvWY=(modelMatrix*vec4(transformed,1.0)).y;',
        );
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying float vWY;uniform sampler2D topMap;uniform vec3 topTint;uniform float splitH;uniform float topScale;',
        )
        .replace(
          '#include <map_fragment>',
          '#include <map_fragment>\nif(vWY>splitH){diffuseColor.rgb=texture2D(topMap,vMapUv*topScale).rgb*topTint;}',
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nif(vWY>splitH)roughnessFactor=0.9;',
        );
    };
    return base;
  }
  function stripeTex(cols, n) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    const w = 128 / n;
    for (let i = 0; i < n; i++) {
      x.fillStyle = cols[i % cols.length];
      x.fillRect(i * w, 0, w + 1, 128);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function netTex() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    x.clearRect(0, 0, 128, 128);
    x.strokeStyle = '#efe9da';
    x.lineWidth = 5;
    x.lineCap = 'round';
    for (let k = -128; k <= 256; k += 32) {
      x.beginPath();
      x.moveTo(k, 128);
      x.lineTo(k + 96, 22);
      x.stroke();
      x.beginPath();
      x.moveTo(k, 22);
      x.lineTo(k + 96, 128);
      x.stroke();
    }
    x.lineWidth = 9;
    x.beginPath();
    x.moveTo(0, 10);
    x.lineTo(128, 10);
    x.stroke();
    x.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 4; k++) {
      x.beginPath();
      x.arc(k * 32 + 16, 138, 22, 0, 7);
      x.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function telhaTex() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#6e2e1a';
    x.fillRect(0, 0, 256, 256);
    let sd = 7;
    const rnd = () => {
      sd = (sd * 16807) % 2147483647;
      return sd / 2147483647;
    };
    for (let r = 0; r < 8; r++)
      for (let k = 0; k < 8; k++) {
        const x0 = k * 32 + (r % 2) * 16,
          y0 = r * 32,
          v = rnd() * 40 - 20;
        const g = x.createLinearGradient(x0, 0, x0 + 32, 0);
        const b = [150 + v, 70 + v * 0.6, 45 + v * 0.4];
        g.addColorStop(0, `rgb(${b[0] * 0.55},${b[1] * 0.55},${b[2] * 0.55})`);
        g.addColorStop(0.5, `rgb(${b[0]},${b[1]},${b[2]})`);
        g.addColorStop(1, `rgb(${b[0] * 0.6},${b[1] * 0.6},${b[2] * 0.6})`);
        x.fillStyle = g;
        for (const o of [0, -256, 256]) {
          x.fillRect(x0 + 1 + o, y0 + 2, 30, 30);
        }
        x.fillStyle = 'rgba(0,0,0,.35)';
        x.fillRect(x0, y0 + 28, 32, 4);
        if (rnd() < 0.25) {
          x.fillStyle = 'rgba(30,35,25,.25)';
          x.fillRect(x0 + 4, y0 + 4, 24, 22);
        }
      }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.rotation = Math.PI / 2;
    t.center.set(0.5, 0.5);
    return t;
  }
  const MAT = {
    Telha_ceramica: [
      weather(std({ map: telhaTex(), roughness: 0.8, envMapIntensity: 0.7 }), {
        floor: true,
        b: 0.35,
      }),
      2.4,
    ],
    Festa_rosa: [std({ color: 0xe8308a, side: THREE.DoubleSide, roughness: 0.55 }), 1],
    Festa_laranja: [std({ color: 0xf5821f, side: THREE.DoubleSide, roughness: 0.55 }), 1],
    Festa_roxo: [std({ color: 0x7b2fbf, side: THREE.DoubleSide, roughness: 0.55 }), 1],
    Festa_turq: [std({ color: 0x14b8c4, side: THREE.DoubleSide, roughness: 0.55 }), 1],
    Festa_amar: [std({ color: 0xffd21f, side: THREE.DoubleSide, roughness: 0.55 }), 1],
    Festa_verde: [std({ color: 0x3cb043, side: THREE.DoubleSide, roughness: 0.55 }), 1],
    Festa_verm: [std({ color: 0xe02424, side: THREE.DoubleSide, roughness: 0.55 }), 1],
    Festa_azul: [std({ color: 0x1f5fd6, side: THREE.DoubleSide, roughness: 0.55 }), 1],
    Lampada_festa: [new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.6, 0.7) }), 1],
    Toldo_listrado: [
      std({ map: stripeTex(['#f4f4f0', '#1f4fa8'], 8), side: THREE.DoubleSide, roughness: 0.7 }),
      1.2,
    ],
    Toldo_vermelho: [std({ color: 0xa3181a, side: THREE.DoubleSide, roughness: 0.7 }), 1],
    Toldo_azul: [std({ color: 0x1d4f9e, side: THREE.DoubleSide, roughness: 0.7 }), 1],
    Toldo_verde: [std({ color: 0x1f6b3a, side: THREE.DoubleSide, roughness: 0.7 }), 1],
    Rede_azul: [
      std({
        map: stripeTex(['#1c5fc4', '#2a78e0', '#ffffff', '#2a78e0'], 12),
        side: THREE.DoubleSide,
        roughness: 0.95,
      }),
      0.9,
      'uv',
    ],
    Argila: [std({ color: 0xa65a32, roughness: 0.88 }), 1],
    Rede_corda: [std({ color: 0xe6dfcf, side: THREE.DoubleSide, roughness: 0.95 }), 1],
    Rede_franja: [
      std({
        map: netTex(),
        alphaTest: 0.45,
        transparent: false,
        side: THREE.DoubleSide,
        roughness: 0.95,
      }),
      1,
      'uv',
    ],
    Rede_vermelha: [
      std({
        map: stripeTex(['#b3141c', '#d62a2a', '#f2c94c'], 10),
        side: THREE.DoubleSide,
        roughness: 0.95,
      }),
      0.9,
      'uv',
    ],
    Rede_laranja: [
      std({
        map: stripeTex(['#e8790f', '#f5a623', '#c0392b'], 10),
        side: THREE.DoubleSide,
        roughness: 0.95,
      }),
      0.9,
      'uv',
    ],
    Rede_colorida: [
      std({
        map: stripeTex(['#d62a2a', '#f5a623', '#2a9d4a', '#1c5fc4', '#8e44ad'], 15),
        side: THREE.DoubleSide,
        roughness: 0.95,
      }),
      1.2,
      'uv',
    ],
    Moldura_vermelha: [std({ color: 0xb01818, roughness: 0.5 }), 1],
    Moldura_verde: [std({ color: 0x2c8a43, roughness: 0.5 }), 1],
    Moldura_azul: [std({ color: 0x1f47a8, roughness: 0.5 }), 1],
    Moldura_amarela: [std({ color: 0xe2b318, roughness: 0.5 }), 1],
    Placa_branca: [std({ color: 0xeeeeea, roughness: 0.5 }), 1],
    Placa_azul_escura: [std({ color: 0x0b1226, roughness: 0.5 }), 1],
    Letra_vermelha: [std({ color: 0xc4141a, roughness: 0.5 }), 1],
    Letra_branca: [std({ color: 0xffffff, roughness: 0.5 }), 1],
    Palha: [
      std({
        map: stripeTex(['#a87b45', '#c79a5e', '#8a6034'], 9),
        roughness: 0.9,
        side: THREE.DoubleSide,
      }),
      0.25,
    ],
    Aluminio: [std({ color: 0xcfd2d4, roughness: 0.25, metalness: 0.9, envMapIntensity: 1.2 }), 1],
    Plastico_branco: [std({ color: 0xe8e8e4, roughness: 0.4 }), 1],
    Plastico_vermelho: [std({ color: 0xc01414, roughness: 0.4 }), 1],
    Plastico_amarelo: [std({ color: 0xf2c014, roughness: 0.4 }), 1],
    Madeira_clara: [std({ map: mad, normalMap: madN, color: 0xe8d2b0, roughness: 0.75 }), 1.2],
    Chapa_metalica: [
      std({
        map: chapa,
        normalMap: ondX,
        color: 0xb8bcbe,
        roughness: 0.55,
        metalness: 0.45,
        side: THREE.DoubleSide,
      }),
      1.5,
    ],
    Madeira_escura: [std({ map: mad, normalMap: madN, color: 0x8a6a52, roughness: 0.8 }), 1.2],
    Parede_azulejo_pintura: [
      weather(
        split(
          std({ map: tile, normalMap: tileN, roughness: 0.3 }),
          pint2,
          0xf6f3ee,
          1.8,
          0.9 / 2.5,
        ),
        { g: 0.25, b: 0.12, s: 0.1 },
      ),
      0.9,
    ],
    Fachada_azulejo: [
      weather(
        split(
          std({ map: azul, roughness: 0.3, envMapIntensity: 0.9 }),
          conc,
          0x8e8a82,
          4.15,
          0.6 / 3,
        ),
        { g: 0.3, b: 0.15, s: 0.22, m: 0.85, mFrom: 4.3 },
      ),
      0.6,
    ],
    Azulejo_branco_15: [std({ map: tile, normalMap: tileN, roughness: 0.28 }), 0.9],
    Banca_azulejo: [std({ map: tile, normalMap: tileN, roughness: 0.28 }), 0.9],
    Pintura_amarela: [
      weather(std({ map: pint2, normalMap: pint2N, color: 0xf2a818 }), { g: 0.3, b: 0.25, s: 0.3 }),
      2.5,
    ],
    Laje_concreto_pintado: [
      weather(std({ map: pint2, normalMap: pint2N, color: 0xedeae4 }), { g: 0.0, b: 0.2, s: 0.25 }),
      3,
    ],
    Concreto_aparente: [
      weather(std({ map: liso, normalMap: lisoN, color: 0xc9c4ba }), { g: 0.35, b: 0.25, s: 0.35 }),
      3,
    ],
    Reboco_externo_manchado: [
      weather(std({ map: reb, normalMap: rebN, color: 0xb0aa9e, envMapIntensity: 0.9 }), {
        g: 0.4,
        b: 0.2,
        s: 0.35,
        m: 0.8,
        mFrom: 2.2,
      }),
      3,
    ],
    Piso_cimentado: [
      weather(
        std({
          map: piso,
          normalMap: pisoN,
          roughnessMap: pisoR,
          color: 0xc2beb6,
          roughness: 0.85,
          envMapIntensity: 0.5,
        }),
        { floor: true, b: 0.22 },
      ),
      2.5,
    ],
    Calcada: [
      weather(
        std({
          map: piso,
          normalMap: pisoN,
          roughnessMap: pisoR,
          color: 0xe2ded6,
          envMapIntensity: 1,
        }),
        { floor: true, b: 0.25 },
      ),
      2,
    ],
    Rua_paralelepipedo: [
      weather(
        std({
          map: piso,
          normalMap: pisoN,
          color: 0x6a6862,
          roughness: 0.92,
          envMapIntensity: 0.6,
        }),
        { floor: true, b: 0.3 },
      ),
      4,
    ],
    Telha_fibrocimento_X: [
      weather(
        std({ color: 0x55554f, normalMap: ondX, side: THREE.DoubleSide, envMapIntensity: 0.8 }),
        { floor: true, b: 0.35 },
      ),
      1.42,
    ],
    Telha_fibrocimento_Y: [
      weather(
        std({ color: 0x55554f, normalMap: ondY, side: THREE.DoubleSide, envMapIntensity: 0.8 }),
        { floor: true, b: 0.35 },
      ),
      1.42,
    ],
    Aco_tesoura: [std({ color: 0x1d1e1d, roughness: 0.6, metalness: 0.4 }), 1],
    Grade_bandeira: [
      std({
        color: 0x111311,
        alphaMap: grade,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        metalness: 0.5,
        roughness: 0.6,
      }),
      0.45,
    ],
    Luminaria: [std({ color: 0xdddcd8, roughness: 0.4 }), 1],
    Tubo_fluorescente: [new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.58, 1.5) }), 1],
    Vidro_sujo: [std({ color: 0x1b2022, roughness: 0.15, metalness: 0.2, envMapIntensity: 1 }), 1],
  };
  const doorMats = [
    0x8d9093, 0x9fa2a4, 0xcf9a14, 0x2d5a9e, 0x2f6b3b, 0xb7b5ae, 0x8d9093, 0x9a9c9c,
  ].map((c) =>
    weather(
      std({ color: c, normalMap: ondDoor, metalness: 0.5, roughness: 0.5, envMapIntensity: 0.8 }),
      { g: 0.35, b: 0.18, s: 0.3 },
    ),
  );
  const fallback = std({ color: 0xbbbbbb });
  function worldUV(geo, s) {
    const g = geo.index ? geo.toNonIndexed() : geo,
      p = g.attributes.position,
      n = p.count,
      uv = new Float32Array(n * 2);
    const a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      c = new THREE.Vector3(),
      nr = new THREE.Vector3(),
      t = new THREE.Vector3();
    for (let i = 0; i < n; i += 3) {
      a.fromBufferAttribute(p, i);
      b.fromBufferAttribute(p, i + 1);
      c.fromBufferAttribute(p, i + 2);
      nr.subVectors(c, b).cross(t.subVectors(a, b));
      const ax = Math.abs(nr.x),
        ay = Math.abs(nr.y),
        az = Math.abs(nr.z);
      for (let k = 0; k < 3; k++) {
        const v = k === 0 ? a : k === 1 ? b : c;
        let u, w;
        if (ay >= ax && ay >= az) {
          u = v.x;
          w = v.z;
        } else if (ax >= az) {
          u = v.z;
          w = v.y;
        } else {
          u = v.x;
          w = v.y;
        }
        uv[(i + k) * 2] = u / s;
        uv[(i + k) * 2 + 1] = w / s;
      }
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', p);
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.computeVertexNormals();
    return out;
  }
  function toFloat(geo) {
    for (const k of Object.keys(geo.attributes)) {
      const a = geo.attributes[k];
      if (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute) continue;
      const n = a.count,
        s = a.itemSize,
        f = new Float32Array(n * s);
      for (let i = 0; i < n; i++) {
        f[i * s] = a.getX(i);
        if (s > 1) f[i * s + 1] = a.getY(i);
        if (s > 2) f[i * s + 2] = a.getZ(i);
        if (s > 3) f[i * s + 3] = a.getW(i);
      }
      geo.setAttribute(k, new THREE.BufferAttribute(f, s));
    }
    return geo;
  }
  const hash = (s) => {
    let h = 0;
    for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0;
    return Math.abs(h);
  };
  const loader = new GLTFLoader();
  const parseGLB = (buf) => new Promise((ok, err) => loader.parse(buf, '', ok, err));

  /* O modelo tem alguns painéis de "moldura" esticados por engano (um deles
     virava uma parede vermelha de 48 m no meio do salão). Molduras de verdade
     são faixas finas: qualquer face delas maior que 20 m² é descartada. */
  const semFacesGigantes = (geo, limite = 20) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const pos = g.attributes.position;
    const a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      c = new THREE.Vector3();
    const manter = [];
    for (let t = 0; t < pos.count; t += 3) {
      a.fromBufferAttribute(pos, t);
      b.fromBufferAttribute(pos, t + 1);
      c.fromBufferAttribute(pos, t + 2);
      const area = b.sub(a).cross(c.sub(a)).length() / 2;
      if (area <= limite) manter.push(t);
    }
    if (manter.length * 3 === pos.count) return g;
    const nova = new THREE.BufferGeometry();
    for (const [nome, atributo] of Object.entries(g.attributes)) {
      const n = atributo.itemSize;
      const dados = new atributo.array.constructor(manter.length * 3 * n);
      manter.forEach((t, i) => dados.set(atributo.array.subarray(t * n, (t + 3) * n), i * 3 * n));
      nova.setAttribute(nome, new THREE.BufferAttribute(dados, n, atributo.normalized));
    }
    return nova;
  };

  // ---------- prédio: junta todas as peças por material (284 -> ~25 desenhos)
  let structureReady = false;
  tick(1);
  getBin('estrutura.glb')
    .then(parseGLB)
    .then((g) => {
      g.scene.updateMatrixWorld(true);
      const groups = new Map();
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        const mn = o.material && o.material.name;
        let def = MAT[mn],
          key = mn;
        if (mn === 'Porta_enrolar') {
          const i = hash(o.name) % doorMats.length;
          def = [doorMats[i], 0.6];
          key = 'door' + i;
        }
        if (!def) def = [fallback, 1];
        let geo;
        if (def[2] === 'uv' && o.geometry.attributes.uv) {
          const g0 = toFloat(o.geometry.clone()).applyMatrix4(o.matrixWorld);
          geo = g0.index ? g0.toNonIndexed() : g0;
          for (const k of Object.keys(geo.attributes))
            if (k !== 'position' && k !== 'uv') geo.deleteAttribute(k);
          geo.computeVertexNormals();
        } else geo = worldUV(toFloat(o.geometry.clone()).applyMatrix4(o.matrixWorld), def[1]);
        if (/^Moldura_/.test(mn)) geo = semFacesGigantes(geo);
        const shadow = !/Tubo|Luminaria|ENTRADA|Grade/.test(o.name + mn);
        key += shadow ? '' : '_ns';
        if (!groups.has(key)) groups.set(key, { mat: def[0], geos: [], shadow });
        groups.get(key).geos.push(geo);
      });
      for (const { mat, geos, shadow } of groups.values()) {
        const m = new THREE.Mesh(mergeGeometries(geos, false), mat);
        m.castShadow = shadow;
        m.receiveShadow = true;
        m.matrixAutoUpdate = false;
        scene.add(m);
      }
      structureReady = true;
      shadowsDirty();
      tick();
    })
    .catch(erroAoCarregar);

  // ---------- cena: colisão, câmeras e mercadorias (em segundo plano)
  let DATA = null;
  tick(1);

  // plaquinhas de preço escritas à mão (textura de canvas)
  function buildPrecos(L) {
    if (!L.length) return;
    const txt = [
      'R$ 3,00',
      'R$ 4,50',
      'R$ 5,00',
      'R$ 6,00',
      'R$ 7,99',
      'R$ 8,00',
      'R$ 10,00',
      '3 por 10',
      'R$ 2,50 kg',
      'R$ 12,00 kg',
    ];
    const geo = new THREE.PlaneGeometry(0.23, 0.14);
    const dummy = new THREE.Object3D();
    const per = txt.map(() => []);
    L.forEach((l, i) => per[(i * 7 + 3) % txt.length].push(l));
    txt.forEach((t, k) => {
      if (!per[k].length) return;
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 156;
      const x = c.getContext('2d');
      x.fillStyle = '#f3efe4';
      x.fillRect(0, 0, 256, 156);
      x.strokeStyle = 'rgba(120,100,70,.35)';
      x.lineWidth = 6;
      x.strokeRect(3, 3, 250, 150);
      x.fillStyle = k % 2 ? '#b3140f' : '#1d2a5a';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.font = 'bold ' + (t.length > 8 ? 44 : 56) + 'px "Comic Sans MS","Marker Felt",cursive';
      x.save();
      x.translate(128, 80);
      x.rotate(((k % 3) - 1) * 0.04);
      x.fillText(t, 0, 0);
      x.restore();
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const im = new THREE.InstancedMesh(
        geo,
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }),
        per[k].length,
      );
      per[k].forEach((l, i) => {
        const n = new THREE.Vector3(l[3], l[4], l[5]);
        dummy.position.set(l[0], l[1], l[2]).addScaledVector(n, 0.006);
        dummy.lookAt(dummy.position.clone().add(n));
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      });
      im.receiveShadow = true;
      scene.add(im);
    });
  }
  getJSON('cena.json')
    .then((d) => {
      DATA = d;
      if (!d.cams.find((c) => c.n === 'Cam_Entrada_Oeste'))
        d.cams.push({
          n: 'Cam_Entrada_Oeste',
          p: [-5.2, 26.3, 1.65],
          d: [0.995, 0, 0.1],
          lens: 20,
        });
      buildGrid(d.grid);
      tick();
    })
    .catch(erroAoCarregar);

  const PROXY = {
    bananas: [0xc9a238, [0.13, 0.06, 0.09]],
    food_avocado_01: [0x2c3a17, [0.045, 0.06, 0.045]],
    food_lime_01: [0x5b8a22, [0.03, 0.03, 0.03]],
    sweet_potato: [0x7a3b2c, [0.075, 0.04, 0.04]],
    yellow_onion: [0xb8833f, [0.042, 0.04, 0.042]],
  };
  const proxyGeo = new THREE.IcosahedronGeometry(1, 0);
  const assetsCarregados = new Set();
  const assetsEmCarga = new Set();
  let proxiesProntos = false;
  const pontoMaisPerto = (name, d) => {
    let menor = Infinity;
    if (d.piles[name]) {
      const a = d.piles[name];
      for (let i = 0; i < a.length; i += 3) {
        const p = toThree(
          new THREE.Matrix4().setPosition(a[i] / 100, a[i + 1] / 100, a[i + 2] / 100),
        );
        menor = Math.min(menor, camera.position.distanceToSquared(p));
      }
    }
    if (d.inst[name]) {
      for (const r of d.inst[name]) {
        const p = toThree(new THREE.Matrix4().set(...r));
        menor = Math.min(
          menor,
          camera.position.distanceToSquared(new THREE.Vector3().setFromMatrixPosition(p)),
        );
      }
    }
    return menor;
  };
  async function loadAssets(d) {
    const names = [...new Set([...Object.keys(d.piles), ...Object.keys(d.inst)])].sort(
      (a, b) => pontoMaisPerto(a, d) - pontoMaisPerto(b, d),
    );
    if (!proxiesProntos) {
      buildPiles(d);
      proxiesProntos = true;
    }
    invalidar(); // montes leves já aparecem
    for (const name of names.slice(0, touch ? 3 : 5)) {
      if (assetsCarregados.has(name) || assetsEmCarga.has(name)) continue;
      assetsEmCarga.add(name);
      await new Promise((resolve) => {
        if ('requestIdleCallback' in window) requestIdleCallback(resolve, { timeout: 1200 });
        else setTimeout(resolve, 40);
      });
      try {
        const g = await parseGLB(await getBin('assets/' + name + '.glb'));
        g.scene.updateMatrixWorld(true);
        const parts = [];
        g.scene.traverse((o) => {
          if (o.isMesh)
            parts.push([toFloat(o.geometry.clone()).applyMatrix4(o.matrixWorld), o.material]);
        });
        if (d.inst[name]) buildProps(name, parts);
        if (d.piles[name]) buildNear(name, parts);
      } catch (e) {
        console.error(name, e);
      }
      assetsCarregados.add(name);
      assetsEmCarga.delete(name);
      invalidar();
    }
  }
  function mulberry(a) {
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function buildProps(name, parts) {
    const mats = DATA.inst[name].map((r) => toThree(new THREE.Matrix4().set(...r)));
    for (const [geo, mat] of parts) {
      const im = new THREE.InstancedMesh(geo, mat, mats.length);
      mats.forEach((m, i) => im.setMatrixAt(i, m));
      im.computeBoundingSphere();
      im.castShadow = false;
      im.receiveShadow = true;
      im.matrixAutoUpdate = false;
      scene.add(im);
    }
  }
  // frutas: cada fruta tem posição/rotação fixas; longe = forma simples, perto = modelo real
  const piles = {};
  function buildPiles(d) {
    for (const [name, a] of Object.entries(d.piles)) {
      const rnd = mulberry(hash(name)),
        rx = name === 'bananas' ? 0.25 : 6.283;
      const n = a.length / 3,
        mats = new Array(n),
        pos = new Float32Array(n * 3);
      const e = new THREE.Euler(),
        q = new THREE.Quaternion(),
        s = new THREE.Vector3(),
        v = new THREE.Vector3();
      for (let i = 0; i < n; i++) {
        e.set(rnd() * rx, rnd() * rx, rnd() * 6.283);
        q.setFromEuler(e);
        const k = 0.85 + rnd() * 0.3;
        s.set(k, k, k);
        const m = toThree(
          new THREE.Matrix4().compose(
            v.set(a[i * 3] / 100, a[i * 3 + 1] / 100, a[i * 3 + 2] / 100),
            q,
            s,
          ),
        );
        mats[i] = m;
        pos[i * 3] = m.elements[12];
        pos[i * 3 + 1] = m.elements[13];
        pos[i * 3 + 2] = m.elements[14];
      }
      const [col, sz] = PROXY[name] || [0x888888, [0.05, 0.05, 0.05]];
      const passo = touch ? 4 : 3;
      const far = new THREE.InstancedMesh(
        proxyGeo,
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.6, envMapIntensity: 0.6 }),
        Math.ceil(n / passo),
      );
      const S = new THREE.Matrix4().makeScale(sz[0] * 0.9, sz[1] * 0.9, sz[2] * 0.9);
      const matriz = new THREE.Matrix4();
      for (let i = 0; i < n; i += passo)
        far.setMatrixAt(i / passo, matriz.copy(mats[i]).multiply(S));
      far.computeBoundingSphere();
      far.receiveShadow = true;
      far.matrixAutoUpdate = false;
      scene.add(far);
      piles[name] = { mats, pos, near: [] };
    }
  }
  const NEARMAX = 450;
  function buildNear(name, parts) {
    const P = piles[name];
    if (!P) return;
    P.near = parts.map(([geo, mat]) => {
      const im = new THREE.InstancedMesh(geo, mat, Math.min(NEARMAX, P.mats.length));
      im.count = 0;
      im.frustumCulled = false;
      im.receiveShadow = true;
      scene.add(im);
      return im;
    });
    lastNear.set(1e9, 0, 0);
  }
  const lastNear = new THREE.Vector3(1e9, 0, 0);
  function updateNear() {
    const cp = camera.position;
    if (cp.distanceToSquared(lastNear) < 2.25) return;
    lastNear.copy(cp);
    const R = mode === 'fly' || cp.y > 4 ? 0 : touch ? 4 : 6,
      R2 = R * R;
    for (const P of Object.values(piles)) {
      if (!P.near.length) continue;
      let c = 0;
      if (R > 0)
        for (let i = 0, n = P.mats.length; i < n && c < NEARMAX; i++) {
          const dx = P.pos[i * 3] - cp.x,
            dz = P.pos[i * 3 + 2] - cp.z;
          if (dx * dx + dz * dz < R2) {
            for (const im of P.near) im.setMatrixAt(c, P.mats[i]);
            c++;
          }
        }
      for (const im of P.near) {
        im.count = c;
        im.instanceMatrix.needsUpdate = true;
      }
    }
  }

  // ---------- colisão (grade de 10 cm feita a partir da planta)
  let grid = null;
  function buildGrid(gd) {
    grid = { ...gd, bits: b64(gd.b64) };
  }
  function cell(i, j) {
    if (!grid || i < 0 || j < 0 || i >= grid.w || j >= grid.h) return 0;
    const k = j * grid.w + i;
    return (grid.bits[k >> 3] >> (7 - (k & 7))) & 1;
  }
  function blocked(x3, z3) {
    if (!grid) return false;
    const bx = x3,
      by = -z3,
      r = 0.22;
    for (const [dx, dy] of [
      [0, 0],
      [r, 0],
      [-r, 0],
      [0, r],
      [0, -r],
    ])
      if (cell(Math.floor((bx + dx - grid.x0) / grid.r), Math.floor((by + dy - grid.y0) / grid.r)))
        return true;
    return false;
  }

  // ---------- câmera e navegação
  const cv = renderer.domElement;
  const orbit = new OrbitControls(camera, cv);
  orbit.enabled = false;
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.08;
  orbit.enablePan = false;
  orbit.zoomSpeed = 0.65;
  orbit.rotateSpeed = 0.55;
  orbit.screenSpacePanning = false;
  if ('zoomToCursor' in orbit) orbit.zoomToCursor = true;
  orbit.maxPolarAngle = Math.PI * 0.495;
  orbit.minDistance = 3;
  orbit.maxDistance = 220;
  orbit.addEventListener('change', invalidar);
  let mode = 'walk';
  let yaw = 0,
    pitch = 0;
  const pos = new THREE.Vector3();
  const eul = new THREE.Euler(0, 0, 0, 'YXZ');
  const camData = (nome) => DATA.cams.find((c) => c.n === nome);
  const paradas = $('stops');
  const seletor = $('select');
  const botoes = STOPS.map(([, rotulo], indice) => {
    const item = document.createElement('li');
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.disabled = true;
    botao.textContent = rotulo;
    botao.addEventListener('click', () => irParaParada(indice));
    item.append(botao);
    paradas.append(item);
    seletor.add(new Option(rotulo, indice));
    return botao;
  });
  let indiceAtual = 0;
  /* A lista mostra só ONDE a pessoa está agora: ao andar pelo prédio, o
     destaque passa para a parada mais próxima (sem marcar as já visitadas). */
  function marcarParadaAtual(indice) {
    if (indice === indiceAtual && botoes[indice].hasAttribute('aria-current')) return;
    botoes[indiceAtual]?.removeAttribute('aria-current');
    indiceAtual = indice;
    botoes[indice].setAttribute('aria-current', 'step');
    seletor.selectedIndex = indice;
    $('prev').disabled = indice === 0;
    $('next').disabled = indice === STOPS.length - 1;
    $('stopName').textContent = STOPS[indice][1];
    $('stopCount').textContent = `${indice + 1} / ${STOPS.length}`;
  }
  function atualizarParadaMaisPerto() {
    if (mode !== 'walk' || !DATA) return;
    let melhor = -1;
    let distancia = 3.2 * 3.2;
    STOPS.forEach(([nome], indice) => {
      const c = camData(nome);
      if (!c) return;
      const d = pos.distanceToSquared(B(...c.p));
      if (d < distancia) {
        distancia = d;
        melhor = indice;
      }
    });
    if (melhor >= 0) marcarParadaAtual(melhor);
  }
  function irParaParada(indice) {
    limparMovimento();
    corridaNoToque = false;
    correr.setAttribute('aria-pressed', 'false');
    const [nome] = STOPS[indice];
    const c = camData(nome);
    const p = B(...c.p);
    const d = B(...c.d).normalize();
    const alta = c.p[2] > 2.5;
    mode = alta ? 'fly' : 'walk';
    camera.position.copy(p);
    orbit.enabled = alta;
    if (alta) {
      orbit.target.copy(p).addScaledVector(d, Math.max(20, c.p[2] * 1.2));
      orbit.target.y = Math.max(0, orbit.target.y);
      orbit.update();
    } else {
      pos.copy(p);
      yaw = Math.atan2(-d.x, -d.z);
      pitch = Math.asin(d.y);
      camera.quaternion.setFromEuler(eul.set(pitch, yaw, 0));
    }
    palco.dataset.modo = mode;
    botoes[indiceAtual].removeAttribute('aria-current');
    marcarParadaAtual(indice);
    lastNear.set(1e9, 0, 0);
    invalidar();
  }
  $('prev').addEventListener('click', () => irParaParada(indiceAtual - 1));
  $('next').addEventListener('click', () => irParaParada(indiceAtual + 1));
  seletor.addEventListener('change', () => irParaParada(seletor.selectedIndex));

  const teclas = new Set();
  const teclasDeMovimento = /^(Key[WASD]|Arrow(Up|Down|Left|Right))$/;
  let shiftPressionado = false;
  cv.addEventListener('keydown', (evento) => {
    if (!pronto || mode !== 'walk') return;
    shiftPressionado = evento.shiftKey;
    if (!teclasDeMovimento.test(evento.code) || evento.ctrlKey || evento.metaKey || evento.altKey)
      return;
    evento.preventDefault();
    teclas.add(evento.code);
  });
  cv.addEventListener('keyup', (evento) => {
    shiftPressionado = evento.shiftKey;
    teclas.delete(evento.code);
  });
  cv.addEventListener('blur', limparTeclas);

  function limparTeclas() {
    teclas.clear();
    shiftPressionado = false;
  }

  let arrasto = null;
  cv.addEventListener('pointerdown', (evento) => {
    if (!pronto || mode !== 'walk' || arrasto || evento.button !== 0) return;
    arrasto = { id: evento.pointerId, x: evento.clientX, y: evento.clientY };
    cv.setPointerCapture(evento.pointerId);
    if (evento.pointerType !== 'touch') cv.focus({ preventScroll: true });
  });
  cv.addEventListener('pointermove', (evento) => {
    if (mode !== 'walk' || arrasto?.id !== evento.pointerId) return;
    yaw -= (evento.clientX - arrasto.x) * 0.003;
    pitch = Math.max(-1.35, Math.min(1.35, pitch - (evento.clientY - arrasto.y) * 0.003));
    arrasto.x = evento.clientX;
    arrasto.y = evento.clientY;
    camera.quaternion.setFromEuler(eul.set(pitch, yaw, 0));
    invalidar();
  });
  cv.addEventListener('lostpointercapture', (evento) => {
    if (arrasto?.id === evento.pointerId) arrasto = null;
  });

  const joy = $('joy');
  const knob = joy.firstElementChild;
  const correr = $('run');
  let corridaNoToque = false;
  let ponteiroJoystick = null;
  let joyX = 0,
    joyY = 0;
  correr.addEventListener('click', () => {
    corridaNoToque = !corridaNoToque;
    correr.setAttribute('aria-pressed', String(corridaNoToque));
  });

  function moverJoystick(evento) {
    const r = joy.getBoundingClientRect();
    const x = (evento.clientX - r.left - r.width / 2) / (r.width / 2);
    const y = (evento.clientY - r.top - r.height / 2) / (r.height / 2);
    const distancia = Math.hypot(x, y);
    const zonaMorta = 0.12;
    const intensidade = (Math.min(1, distancia) - zonaMorta) / (1 - zonaMorta);
    const escala = distancia > zonaMorta ? intensidade / distancia : 0;
    joyX = x * escala;
    joyY = y * escala;
    knob.style.transform = `translate(${joyX * r.width * 0.24}px,${joyY * r.height * 0.24}px)`;
  }
  joy.addEventListener('pointerdown', (evento) => {
    if (mode !== 'walk' || ponteiroJoystick !== null || evento.button !== 0) return;
    ponteiroJoystick = evento.pointerId;
    joy.setPointerCapture(evento.pointerId);
    moverJoystick(evento);
  });
  joy.addEventListener('pointermove', (evento) => {
    if (evento.pointerId === ponteiroJoystick) moverJoystick(evento);
  });
  joy.addEventListener('lostpointercapture', (evento) => {
    if (evento.pointerId === ponteiroJoystick) zerarJoystick();
  });

  function zerarJoystick() {
    ponteiroJoystick = null;
    joyX = joyY = 0;
    knob.style.transform = '';
  }

  function limparMovimento() {
    limparTeclas();
    if (arrasto && cv.hasPointerCapture(arrasto.id)) cv.releasePointerCapture(arrasto.id);
    if (ponteiroJoystick !== null && joy.hasPointerCapture(ponteiroJoystick)) {
      joy.releasePointerCapture(ponteiroJoystick);
    }
    arrasto = null;
    zerarJoystick();
  }

  window.addEventListener('blur', limparMovimento);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) limparMovimento();
  });

  const fwd = new THREE.Vector3(),
    right = new THREE.Vector3();
  const pressionada = (letra, seta) => teclas.has(letra) || teclas.has(seta);
  function andar(dt) {
    const mx =
      Number(pressionada('KeyD', 'ArrowRight')) - Number(pressionada('KeyA', 'ArrowLeft')) + joyX;
    const mz =
      Number(pressionada('KeyW', 'ArrowUp')) - Number(pressionada('KeyS', 'ArrowDown')) - joyY;
    if (mode !== 'walk' || (!mx && !mz)) return;
    const velocidade = shiftPressionado || corridaNoToque ? 5.2 : 2.4;
    const sp = (velocidade * dt) / Math.max(1, Math.hypot(mx, mz));
    fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    const dx = (fwd.x * mz + right.x * mx) * sp,
      dz = (fwd.z * mz + right.z * mx) * sp;
    if (!blocked(pos.x + dx, pos.z)) pos.x += dx;
    if (!blocked(pos.x, pos.z + dz)) pos.z += dz;
    const olhos = groundZ(pos.x, -pos.z) + EYE;
    pos.y += (olhos - pos.y) * Math.min(1, dt * 9);
    camera.position.copy(pos);
    invalidar();
    atualizarParadaMaisPerto();
  }

  const relogio = new THREE.Clock();
  let ultimoPedidoAssets = 0;
  const tamanho = new ResizeObserver(() => {
    camera.aspect = largura() / altura();
    camera.updateProjectionMatrix();
    ajustarResolucao();
    invalidar();
  });
  tamanho.observe(palco);

  renderer.setAnimationLoop(() => {
    const dt = Math.min(relogio.getDelta(), 0.05);
    if (!pronto) {
      if (!structureReady || !DATA || done < need) return;
      pronto = true;
      botoes.forEach((botao) => {
        botao.disabled = false;
      });
      seletor.disabled = false;
      irParaParada(0);
      $('load').hidden = true;
      palco.dataset.pronto = 'sim';
      void loadAssets(DATA).catch(console.error);
      try {
        buildPrecos(DATA.precos || []);
      } catch (erro) {
        console.error(erro);
      }
    }
    andar(dt);
    if (mode === 'fly' && orbit.enabled) orbit.update();
    if (DATA && performance.now() - ultimoPedidoAssets > 900) {
      ultimoPedidoAssets = performance.now();
      void loadAssets(DATA).catch(console.error);
    }
    if (!precisaRenderizar || document.hidden) return;
    precisaRenderizar = false;
    updateNear();
    renderer.render(scene, camera);
  });
}
