/**
 * Viajantes em 3D no mapa (three.js, carregado só quando uma rota é traçada).
 *
 * Modelos 3D de verdade, com esqueleto e animação, todos de licença livre
 * (CC0): pessoas do "Ultimate Animated Character Pack" (Quaternius), bicicleta
 * do "Public Transport" (Quaternius), moto do "Starter Kit Racing" (Kenney) e
 * carros do "Car Kit" (Kenney). Ficam em publico/mapa/modelos.
 *
 * A pé: um homem ou uma mulher diferente a cada rota, com tons de pele e
 * roupas variados, andando com a animação de caminhada do próprio modelo.
 * De bicicleta a pessoa pedala; de moto vai sentada com capacete; de carro,
 * as rodas giram. O viajante vira suavemente para o lado em que está indo.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as clonarComEsqueleto } from 'three/addons/utils/SkeletonUtils.js';

const BASE = `${import.meta.env.BASE_URL}mapa/modelos/`;

const PESSOAS = ['casual-male', 'casual-female'];
// tons de pele reais (do mais claro ao mais escuro)
const PELES = ['#f1c9a5', '#e0ac85', '#c68863', '#a86b47', '#8a5234', '#6a3c24', '#4b2a18'];
const ROUPAS = [
  '#c0392b',
  '#2e86de',
  '#16a085',
  '#f39c12',
  '#8e44ad',
  '#d35400',
  '#1abc9c',
  '#e84393',
  '#f1c40f',
  '#ffffff',
];
const sorteio = (lista) => lista[Math.floor(Math.random() * lista.length)];

/* Tamanho de cada coisa em "unidades de cena" (pessoa = 1). */
const ALTURA_PESSOA = 1;
const COMPRIMENTO = { bicicleta: 1.15, moto: 1.45, carro: 2.2 };
// Centro das manoplas nos modelos já normalizados e virados para +Z.
const GUIDOES = {
  bicicleta: { manopla: [0.121, 0.608, 0.283], inclinacao: 0.95 },
  moto: { manopla: [0.285, 0.706, 0.129], inclinacao: 0.64 },
};

const carregador = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();
function carregar(nome) {
  if (!cache.has(nome)) {
    cache.set(
      nome,
      carregador.loadAsync(BASE + nome).catch((erro) => {
        cache.delete(nome);
        throw erro;
      }),
    );
  }
  return cache.get(nome);
}

/** Caixa que envolve o objeto, já com os ossos na pose atual. */
function caixaDe(objeto) {
  objeto.updateMatrixWorld(true);
  objeto.traverse((o) => {
    if (o.isSkinnedMesh) {
      o.skeleton.update();
      o.computeBoundingBox();
    }
  });
  return new THREE.Box3().setFromObject(objeto);
}

function normalizarAltura(objeto, altura) {
  const caixa = caixaDe(objeto);
  const tamanho = caixa.getSize(new THREE.Vector3());
  objeto.scale.multiplyScalar(altura / tamanho.y);
  const c2 = caixaDe(objeto);
  const centro = c2.getCenter(new THREE.Vector3());
  objeto.position.set(
    objeto.position.x - centro.x,
    objeto.position.y - c2.min.y,
    objeto.position.z - centro.z,
  );
}

function normalizarComprimento(objeto, comprimento) {
  const caixa = new THREE.Box3().setFromObject(objeto);
  const tamanho = caixa.getSize(new THREE.Vector3());
  objeto.scale.multiplyScalar(comprimento / Math.max(tamanho.x, tamanho.z));
  const c2 = new THREE.Box3().setFromObject(objeto);
  const centro = c2.getCenter(new THREE.Vector3());
  objeto.position.set(
    objeto.position.x - centro.x,
    objeto.position.y - c2.min.y,
    objeto.position.z - centro.z,
  );
  return new THREE.Box3().setFromObject(objeto);
}

/** Sombra macia no chão (um disco com degradê). */
function sombra(largura, profundidade) {
  const tela = document.createElement('canvas');
  tela.width = tela.height = 64;
  const g = tela.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,0.45)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const malha = new THREE.Mesh(
    new THREE.PlaneGeometry(largura, profundidade),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(tela),
      transparent: true,
      depthWrite: false,
    }),
  );
  malha.rotation.x = -Math.PI / 2;
  malha.position.y = 0.002;
  return malha;
}

/** Pessoa com esqueleto: pele e roupa sorteadas. */
async function criarPessoa() {
  const gltf = await carregar(`pessoa-${sorteio(PESSOAS)}.glb`);
  const modelo = clonarComEsqueleto(gltf.scene);
  const pele = new THREE.Color(sorteio(PELES));
  const roupa = new THREE.Color(sorteio(ROUPAS));
  const trocarRoupa = Math.random() < 0.6;
  modelo.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    const lista = [].concat(o.material).map((m) => {
      const novo = m.clone();
      novo.roughness = 0.75;
      novo.metalness = 0;
      if (/skin/i.test(m.name)) novo.color.copy(pele);
      if (/shirt/i.test(m.name) && trocarRoupa) novo.color.copy(roupa);
      return novo;
    });
    o.material = lista.length === 1 ? lista[0] : lista;
  });
  normalizarAltura(modelo, ALTURA_PESSOA);
  const mixer = new THREE.AnimationMixer(modelo);
  const acao = (nome) => {
    const clipe = gltf.animations.find((a) => a.name === nome);
    return clipe ? mixer.clipAction(clipe) : null;
  };
  const ossos = {};
  modelo.traverse((o) => {
    if (o.isBone) ossos[o.name.replace(/[.:]/g, '')] = o;
  });
  return { modelo, mixer, acao, ossos };
}

/** Pose de quem vai sentado (bicicleta e moto), a partir da animação SitDown. */
function sentar(pessoa) {
  const sentada = pessoa.acao('SitDown');
  if (sentada) {
    sentada.setLoop(THREE.LoopOnce, 1);
    sentada.clampWhenFinished = true;
    sentada.play();
    sentada.time = sentada.getClip().duration;
    pessoa.mixer.update(0);
  }
  // guarda a pose para somar o pedalar por cima
  const base = {};
  for (const [nome, osso] of Object.entries(pessoa.ossos)) base[nome] = osso.quaternion.clone();
  return base;
}

const eixoX = new THREE.Vector3(1, 0, 0);
const giro = new THREE.Quaternion();
function girarOsso(osso, base, angulo) {
  if (!osso || !base) return;
  osso.quaternion.copy(base).multiply(giro.setFromAxisAngle(eixoX, angulo));
}

function orientarOsso(osso, rotacao) {
  const inversaDoPai = osso.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
  osso.quaternion.copy(inversaDoPai.multiply(rotacao));
}

function apontarOsso(osso, filho, alvo) {
  const origem = osso.getWorldPosition(new THREE.Vector3());
  const atual = filho.getWorldPosition(new THREE.Vector3()).sub(origem).normalize();
  const direcao = alvo.clone().sub(origem).normalize();
  const rotacao = new THREE.Quaternion().setFromUnitVectors(atual, direcao);
  orientarOsso(osso, rotacao.multiply(osso.getWorldQuaternion(new THREE.Quaternion())));
}

function segurarGuidao(ossos, { manopla, inclinacao }) {
  const abdome = ossos.Abdomen;
  const inclinar = new THREE.Quaternion().setFromAxisAngle(eixoX, inclinacao);
  orientarOsso(abdome, inclinar.multiply(abdome.getWorldQuaternion(new THREE.Quaternion())));
  const rotacaoDaMao = new THREE.Quaternion().setFromAxisAngle(eixoX, Math.PI * 0.58);
  const eixoDaPalma = new THREE.Vector3(0, 0.048, 0).applyQuaternion(rotacaoDaMao);

  for (const lado of ['L', 'R']) {
    const sinal = lado === 'L' ? 1 : -1;
    const braco = ossos[`UpperArm${lado}`];
    const antebraco = ossos[`LowerArm${lado}`];
    const mao = ossos[`Fist${lado}`];
    const ombro = braco.getWorldPosition(new THREE.Vector3());
    const cotovelo = antebraco.getWorldPosition(new THREE.Vector3());
    const pulso = mao.getWorldPosition(new THREE.Vector3());
    const comprimentoBraco = ombro.distanceTo(cotovelo);
    const comprimentoAntebraco = cotovelo.distanceTo(pulso);
    const alvo = new THREE.Vector3(manopla[0] * sinal, manopla[1], manopla[2]).sub(eixoDaPalma);

    // Dois segmentos de comprimento fixo. O cotovelo dobra para baixo e para fora.
    const eixo = alvo.clone().sub(ombro);
    const alcance = Math.min(eixo.length(), comprimentoBraco + comprimentoAntebraco - 0.0001);
    eixo.normalize();
    const dobra = new THREE.Vector3(sinal * 0.6, -1, -0.15);
    dobra.addScaledVector(eixo, -dobra.dot(eixo)).normalize();
    const avancar =
      (comprimentoBraco ** 2 - comprimentoAntebraco ** 2 + alcance ** 2) / (2 * alcance);
    const afastar = Math.sqrt(Math.max(0, comprimentoBraco ** 2 - avancar ** 2));
    const alvoCotovelo = ombro
      .clone()
      .addScaledVector(eixo, avancar)
      .addScaledVector(dobra, afastar);

    apontarOsso(braco, antebraco, alvoCotovelo);
    apontarOsso(antebraco, mao, alvo);
    orientarOsso(mao, rotacaoDaMao);
  }
}

async function montarAPe() {
  const p = await criarPessoa();
  const andar = p.acao('Walk');
  const parado = p.acao('Idle');
  andar?.play();
  parado?.play();
  if (parado) parado.weight = 0;
  const raiz = new THREE.Group();
  raiz.add(p.modelo, sombra(0.7, 0.7));
  let peso = 1;
  return {
    raiz,
    animar(dt, velocidade) {
      // anda quando se move; respira parado no fim do caminho
      const alvo = velocidade > 0.02 ? 1 : 0;
      peso += (alvo - peso) * Math.min(1, dt * 5);
      if (andar) {
        andar.weight = peso;
        andar.timeScale = 0.6 + Math.min(1.2, velocidade * 1.1);
      }
      if (parado) parado.weight = 1 - peso;
      p.mixer.update(dt);
    },
  };
}

async function montarSobreRodas(meioId, cor) {
  const raiz = new THREE.Group();
  const veiculo = (
    await carregar(meioId === 'bicicleta' ? 'bicicleta.glb' : 'moto.glb')
  ).scene.clone(true);
  const rodas = [];
  veiculo.traverse((o) => {
    if (/wheel/i.test(o.name)) rodas.push(o);
    if (!o.isMesh) return;
    o.material = o.material.clone();
    if (meioId === 'bicicleta') {
      const nomes = [o.name, o.parent?.name].join(' ');
      const roda = /wheel/i.test(nomes);
      o.material.color.set(roda ? '#2b2b2b' : /saddle|handle/i.test(nomes) ? '#3a3330' : cor);
      o.material.roughness = roda ? 0.9 : 0.35;
      o.material.metalness = roda ? 0 : 0.3;
    }
  });
  const caixa = normalizarComprimento(veiculo, COMPRIMENTO[meioId]);
  // os modelos vêm com a frente para lados diferentes: deixa a frente em +Z
  const tamanho = caixa.getSize(new THREE.Vector3());
  const suporte = new THREE.Group();
  suporte.add(veiculo);
  if (tamanho.x > tamanho.z) suporte.rotation.y = Math.PI / 2;
  if (meioId === 'bicicleta') suporte.rotation.y += Math.PI;
  raiz.add(suporte);

  const p = await criarPessoa();
  const base = sentar(p);
  // põe o quadril da pessoa em cima do banco
  raiz.updateMatrixWorld(true);
  const banco = new THREE.Vector3();
  const selim = veiculo.getObjectByName('Saddle');
  const caixaV = new THREE.Box3().setFromObject(suporte);
  if (selim) new THREE.Box3().setFromObject(selim).getCenter(banco);
  else
    banco.set(
      0,
      caixaV.max.y * 0.72,
      caixaV.getCenter(new THREE.Vector3()).z - 0.12 * COMPRIMENTO.moto,
    );
  if (selim) banco.y = new THREE.Box3().setFromObject(selim).max.y;
  p.modelo.updateMatrixWorld(true);
  const quadril = p.ossos.Hips.getWorldPosition(new THREE.Vector3());
  const ajuste =
    meioId === 'bicicleta' ? new THREE.Vector3(0, -0.07, 0.1) : new THREE.Vector3(0, 0.03, 0);
  p.modelo.position.add(banco.sub(quadril)).add(ajuste);
  // Condutor e guidão compartilham a mesma origem e giram juntos nas curvas.
  segurarGuidao(p.ossos, GUIDOES[meioId]);
  if (meioId === 'moto') {
    const capacete = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
      new THREE.MeshStandardMaterial({ color: cor, roughness: 0.25, metalness: 0.2 }),
    );
    const cabeca = p.ossos.Head;
    if (cabeca) {
      const s = 1 / cabeca.getWorldScale(new THREE.Vector3()).x;
      capacete.scale.setScalar(s);
      capacete.position.y = 0.12 * s;
      cabeca.add(capacete);
    }
  }
  raiz.add(p.modelo, sombra(0.6, COMPRIMENTO[meioId] * 1.1));
  let fase = 0;
  return {
    raiz,
    animar(dt, velocidade) {
      fase += dt * (2 + velocidade * 6);
      for (const r of rodas) r.rotation.x += dt * velocidade * 18;
      if (meioId === 'bicicleta') {
        // pedalar: coxas e canelas em oposição
        const a = Math.sin(fase) * 0.45 * Math.min(1, velocidade * 2 + 0.2);
        girarOsso(p.ossos.UpperLegL, base.UpperLegL, a);
        girarOsso(p.ossos.UpperLegR, base.UpperLegR, -a);
        girarOsso(p.ossos.LowerLegL, base.LowerLegL, -a * 0.8);
        girarOsso(p.ossos.LowerLegR, base.LowerLegR, a * 0.8);
      }
    },
  };
}

async function montarCarro() {
  const raiz = new THREE.Group();
  const carro = (await carregar('carro-sedan.glb')).scene.clone(true);
  const rodas = [];
  carro.traverse((o) => {
    if (/wheel/i.test(o.name)) rodas.push(o);
    if (o.isMesh) o.material = o.material.clone();
  });
  const caixa = normalizarComprimento(carro, COMPRIMENTO.carro);
  const tamanho = caixa.getSize(new THREE.Vector3());
  const suporte = new THREE.Group();
  suporte.add(carro);
  if (tamanho.x > tamanho.z) suporte.rotation.y = Math.PI / 2;
  raiz.add(suporte, sombra(1.3, COMPRIMENTO.carro * 1.15));
  return {
    raiz,
    animar(dt, velocidade) {
      for (const r of rodas) r.rotation.x += dt * velocidade * 10;
    },
  };
}

/**
 * Cria o viajante numa tela própria.
 * Devolve uma Promise de { elemento, ancora, atualizar, destruir }.
 * atualizar(segundos, dx, dy, andando): dx/dy = quanto andou na tela (px).
 */
export async function criarViajante3D(meioId, cor, tamanho = 120) {
  const peca =
    meioId === 'carro'
      ? await montarCarro()
      : meioId === 'bicicleta' || meioId === 'moto'
        ? await montarSobreRodas(meioId, cor)
        : await montarAPe();

  const tela = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas: tela, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(tamanho, tamanho, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  tela.className = 'viajante-3d__tela';
  tela.setAttribute('aria-hidden', 'true');

  const cena = new THREE.Scene();
  const longe = meioId === 'carro' ? 1.7 : meioId === 'a-pe' ? 1 : 1.2;
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(0, 2.6 * longe, 2.9 * longe);
  camera.lookAt(0, meioId === 'carro' ? 0.3 : 0.42, 0);
  camera.updateMatrixWorld();
  cena.add(new THREE.HemisphereLight('#ffffff', '#9a8a74', 1.7));
  const sol = new THREE.DirectionalLight('#fff4e2', 2.6);
  sol.position.set(2, 5, 3);
  cena.add(sol);
  const contraluz = new THREE.DirectionalLight('#cfe3ff', 0.8);
  contraluz.position.set(-3, 2, -2);
  cena.add(contraluz);
  cena.add(peca.raiz);

  // ponto da tela onde fica o chão sob o viajante (âncora do marcador)
  const chao = new THREE.Vector3(0, 0, 0).project(camera);
  const ancora = [((chao.x + 1) / 2) * tamanho, ((1 - chao.y) / 2) * tamanho];

  let angulo = 0;
  let alvo = 0;
  let primeiro = true;
  return {
    elemento: tela,
    ancora,
    atualizar(dt, direcao, velocidade) {
      if (direcao.x || direcao.y) {
        alvo = Math.atan2(direcao.x, direcao.y);
        if (primeiro) angulo = alvo;
        primeiro = false;
      }
      // gira suavemente pelo menor caminho
      let delta = alvo - angulo;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      angulo += delta * (1 - Math.exp(-dt * 12));
      peca.raiz.rotation.y = angulo;
      peca.animar(dt, velocidade);
      renderer.render(cena, camera);
    },
    destruir() {
      renderer.dispose();
      renderer.forceContextLoss();
      cena.traverse((o) => {
        o.skeleton?.dispose();
        if (o.geometry?.type === 'PlaneGeometry' || o.geometry?.type === 'SphereGeometry')
          o.geometry.dispose();
        if (o.material)
          [].concat(o.material).forEach((m) => {
            if (m.map?.isCanvasTexture) m.map.dispose();
            m.dispose();
          });
      });
    },
  };
}
