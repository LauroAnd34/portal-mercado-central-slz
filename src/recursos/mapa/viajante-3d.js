/**
 * Viajantes em 3D no mapa (three.js, carregado só quando uma rota é traçada).
 *
 * A pé: uma pessoa diferente a cada rota (homens, mulheres, idosos, pessoa em
 * cadeira de rodas; vários tons de pele, cabelos e roupas). Também bicicleta,
 * moto e carro. Tudo é modelado aqui com formas simples e iluminado, e gira
 * de verdade para o lado em que está indo (vista de cima, como num jogo).
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const PELES = ['#f3d2b3', '#e4b48d', '#c98f68', '#a96c46', '#84502f', '#5a3621'];
const CABELOS = ['#1b1210', '#3a2418', '#6b4226', '#a8763e', '#d9c08a', '#b9b5ae', '#2a2a2a'];
const ROUPAS = [
  '#e4572e',
  '#2e86ab',
  '#f2a541',
  '#3bb273',
  '#7768ae',
  '#e15a97',
  '#f6f1e7',
  '#1f2d3d',
  '#c0392b',
  '#16a085',
];
const CALCAS = ['#24364b', '#3b3b3b', '#5b4636', '#2f4f4f', '#6b5b95', '#1c1c1c'];
const sorteio = (lista) => lista[Math.floor(Math.random() * lista.length)];

const material = (cor, extra = {}) =>
  new THREE.MeshStandardMaterial({ color: cor, roughness: 0.65, metalness: 0, ...extra });

/** Membro com o pivô na ponta de cima (ombro, quadril, joelho...). */
function membro(comprimento, raio, mat) {
  const pivo = new THREE.Group();
  const malha = new THREE.Mesh(
    new THREE.CapsuleGeometry(raio, Math.max(0.001, comprimento - raio * 2), 4, 10),
    mat,
  );
  malha.position.y = -comprimento / 2;
  malha.castShadow = true;
  pivo.add(malha);
  return pivo;
}

/** Sombra macia no chão (textura radial). */
function sombra(raio) {
  const tela = document.createElement('canvas');
  tela.width = tela.height = 64;
  const g = tela.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, 'rgba(10,25,40,0.5)');
  grad.addColorStop(1, 'rgba(10,25,40,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(raio * 2, raio * 2),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(tela),
      transparent: true,
      depthWrite: false,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.002;
  return m;
}

/* ---------------------------------------------------------------- pessoa */
function cabelo(tipo, cor, cabeca) {
  const mat = material(cor, { roughness: 0.85 });
  const g = new THREE.Group();
  const touca = new THREE.Mesh(
    new THREE.SphereGeometry(cabeca * 1.06, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    mat,
  );
  touca.rotation.x = -0.25;
  if (tipo !== 'careca') g.add(touca);
  if (tipo === 'longo') {
    const caimento = new THREE.Mesh(
      new RoundedBoxGeometry(cabeca * 1.9, cabeca * 2.2, cabeca * 0.7, 3, cabeca * 0.3),
      mat,
    );
    caimento.position.set(0, -cabeca * 0.75, -cabeca * 0.6);
    g.add(caimento);
  }
  if (tipo === 'coque') {
    const coque = new THREE.Mesh(new THREE.SphereGeometry(cabeca * 0.45, 12, 10), mat);
    coque.position.set(0, cabeca * 0.75, -cabeca * 0.7);
    g.add(coque);
  }
  if (tipo === 'cacheado' || tipo === 'black') {
    const r = tipo === 'black' ? 0.55 : 0.4;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const bolinha = new THREE.Mesh(new THREE.SphereGeometry(cabeca * r, 10, 8), mat);
      bolinha.position.set(
        Math.cos(a) * cabeca * 0.85,
        cabeca * (0.35 + (i % 2) * 0.25),
        Math.sin(a) * cabeca * 0.85 - cabeca * 0.1,
      );
      g.add(bolinha);
    }
    const topo = new THREE.Mesh(new THREE.SphereGeometry(cabeca * (r + 0.55), 14, 10), mat);
    topo.position.y = cabeca * 0.55;
    g.add(topo);
  }
  if (tipo === 'trancas') {
    for (const lado of [-1, 1]) {
      const tranca = membro(cabeca * 2.4, cabeca * 0.22, mat);
      tranca.position.set(lado * cabeca * 0.75, 0, -cabeca * 0.4);
      tranca.rotation.x = 0.15;
      g.add(tranca);
    }
  }
  return g;
}

function criarPessoa({ sentada = false } = {}) {
  const pele = material(sorteio(PELES), { roughness: 0.55 });
  const corCabelo = sorteio(CABELOS);
  const mulher = Math.random() < 0.5;
  const idosa = Math.random() < 0.2;
  const tipoCabelo = mulher
    ? sorteio(['longo', 'coque', 'cacheado', 'black', 'trancas', 'curto'])
    : sorteio(['curto', 'curto', 'careca', 'cacheado', 'black']);
  const roupa = material(sorteio(ROUPAS), { roughness: 0.8 });
  const calca = material(sorteio(CALCAS), { roughness: 0.85 });
  const sapato = material('#1d1d1f', { roughness: 0.5 });
  const saia = mulher && !sentada && Math.random() < 0.45;

  const pessoa = new THREE.Group();
  const corpo = new THREE.Group(); // sobe e desce ao andar
  pessoa.add(corpo);
  const quadril = 0.92;

  // tronco
  const tronco = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.56, 0.24, 4, 0.1), roupa);
  tronco.position.y = quadril + 0.3;
  tronco.castShadow = true;
  corpo.add(tronco);
  if (saia) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.42, 16, 1, true), roupa);
    s.material = roupa.clone();
    s.material.side = THREE.DoubleSide;
    s.position.y = quadril - 0.12;
    corpo.add(s);
  } else {
    const bacia = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.16, 0.22, 3, 0.06), calca);
    bacia.position.y = quadril;
    corpo.add(bacia);
  }
  // pescoço e cabeça
  const pescoco = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 10), pele);
  pescoco.position.y = quadril + 0.62;
  corpo.add(pescoco);
  const raioCabeca = 0.15;
  const cabeca = new THREE.Group();
  cabeca.position.y = quadril + 0.8;
  const rosto = new THREE.Mesh(new THREE.SphereGeometry(raioCabeca, 20, 16), pele);
  rosto.scale.set(0.92, 1.05, 0.98);
  rosto.castShadow = true;
  cabeca.add(rosto);
  for (const lado of [-1, 1]) {
    const olho = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 8, 6),
      material('#1b1b1b', { roughness: 0.3 }),
    );
    olho.position.set(lado * 0.05, 0.02, raioCabeca * 0.92);
    cabeca.add(olho);
  }
  cabeca.add(cabelo(idosa ? 'curto' : tipoCabelo, idosa ? '#c9c5bf' : corCabelo, raioCabeca));
  if (Math.random() < 0.2) {
    // chapéu de sol
    const chapeu = new THREE.Group();
    const aba = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.02, 24),
      material('#e8d9a8', { roughness: 0.9 }),
    );
    const copa = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.16, 0.12, 20),
      material('#e8d9a8', { roughness: 0.9 }),
    );
    copa.position.y = 0.07;
    chapeu.add(aba, copa);
    chapeu.position.y = raioCabeca * 0.75;
    cabeca.add(chapeu);
  }
  if (Math.random() < 0.25) {
    const oculos = new THREE.Mesh(
      new THREE.TorusGeometry(0.035, 0.008, 6, 16),
      material('#222', { metalness: 0.4 }),
    );
    for (const lado of [-1, 1]) {
      const o = oculos.clone();
      o.position.set(lado * 0.052, 0.02, raioCabeca * 0.95);
      cabeca.add(o);
    }
  }
  corpo.add(cabeca);

  // braços (ombro → cotovelo → mão)
  const bracos = [-1, 1].map((lado) => {
    const ombro = membro(0.3, 0.055, roupa);
    ombro.position.set(lado * 0.26, quadril + 0.54, 0);
    const antebraco = membro(0.28, 0.048, pele);
    antebraco.position.y = -0.3;
    ombro.add(antebraco);
    corpo.add(ombro);
    return { ombro, antebraco };
  });
  // pernas (quadril → joelho → pé)
  const pernas = [-1, 1].map((lado) => {
    const coxa = membro(0.46, 0.075, saia ? pele : calca);
    coxa.position.set(lado * 0.11, quadril - 0.04, 0);
    const canela = membro(0.44, 0.065, saia ? pele : calca);
    canela.position.y = -0.46;
    const pe = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.07, 0.22, 2, 0.03), sapato);
    pe.position.set(0, -0.46, 0.05);
    canela.add(pe);
    coxa.add(canela);
    corpo.add(coxa);
    return { coxa, canela };
  });

  /** Ciclo de caminhada (fase em radianos). */
  const andar = (fase, intensidade = 1) => {
    const s = Math.sin(fase);
    pernas[0].coxa.rotation.x = s * 0.55 * intensidade;
    pernas[1].coxa.rotation.x = -s * 0.55 * intensidade;
    pernas[0].canela.rotation.x = Math.max(0, -Math.cos(fase)) * 0.9 * intensidade;
    pernas[1].canela.rotation.x = Math.max(0, Math.cos(fase)) * 0.9 * intensidade;
    bracos[0].ombro.rotation.x = -s * 0.45 * intensidade;
    bracos[1].ombro.rotation.x = s * 0.45 * intensidade;
    bracos[0].antebraco.rotation.x = -0.35;
    bracos[1].antebraco.rotation.x = -0.35;
    // o corpo desce um pouco quando as duas pernas abrem (pé sempre no chão)
    corpo.position.y = -Math.abs(s) * 0.035 * intensidade;
    tronco.rotation.y = s * 0.08 * intensidade;
    corpo.rotation.z = s * 0.025 * intensidade;
  };
  /** Pose sentada (cadeira, bicicleta, moto). */
  const sentar = () => {
    for (const p of pernas) {
      p.coxa.rotation.x = -Math.PI / 2;
      p.canela.rotation.x = Math.PI / 2;
    }
  };
  return { pessoa, corpo, pernas, bracos, andar, sentar, quadril, tronco, cabeca };
}

/* ---------------------------------------------------------------- rodas */
function roda(raio, largura, corAro = '#c7ccd2') {
  const g = new THREE.Group();
  const pneu = new THREE.Mesh(
    new THREE.TorusGeometry(raio, largura, 10, 28),
    material('#1b1d20', { roughness: 0.9 }),
  );
  const raios = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const r = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, raio * 2, 4),
      material(corAro, { metalness: 0.6, roughness: 0.3 }),
    );
    r.rotation.z = (i / 6) * Math.PI;
    raios.add(r);
  }
  const cubo = new THREE.Mesh(
    new THREE.CylinderGeometry(raio * 0.15, raio * 0.15, largura * 2.4, 12),
    material('#666'),
  );
  cubo.rotation.x = Math.PI / 2;
  g.add(pneu, raios, cubo);
  g.rotation.y = Math.PI / 2; // roda gira no plano YZ (anda para +z)
  pneu.castShadow = true;
  return {
    grupo: g,
    girar: (a) => {
      raios.rotation.z = a;
    },
  };
}

/** Ângulos de duas articulações para o pé chegar ao alvo (plano y/z). */
function ik(quadril, alvo, a, b) {
  const dy = alvo.y - quadril.y;
  const dz = alvo.z - quadril.z;
  const d = Math.min(a + b - 0.001, Math.hypot(dy, dz));
  const base = Math.atan2(dz, -dy); // 0 = reta para baixo
  const cosJoelho = (a * a + b * b - d * d) / (2 * a * b);
  const joelho = Math.PI - Math.acos(Math.max(-1, Math.min(1, cosJoelho)));
  const cosA = (a * a + d * d - b * b) / (2 * a * d);
  const ombro = base + Math.acos(Math.max(-1, Math.min(1, cosA)));
  return { coxa: -ombro, canela: joelho };
}

/* ---------------------------------------------------------------- veículos */
function criarBicicleta(cor) {
  const g = new THREE.Group();
  const quadro = material(cor, { metalness: 0.5, roughness: 0.35 });
  const r = 0.34;
  const rodas = [roda(r, 0.025), roda(r, 0.025)];
  rodas[0].grupo.position.set(0, r, -0.52);
  rodas[1].grupo.position.set(0, r, 0.52);
  g.add(rodas[0].grupo, rodas[1].grupo);
  const tubo = (de, ate, raio = 0.025) => {
    const v = new THREE.Vector3().subVectors(ate, de);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(raio, raio, v.length(), 8), quadro);
    m.position.copy(de).addScaledVector(v, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize());
    g.add(m);
  };
  const eixoT = new THREE.Vector3(0, r, -0.52);
  const eixoF = new THREE.Vector3(0, r, 0.52);
  const pedal = new THREE.Vector3(0, r, 0);
  const selim = new THREE.Vector3(0, 0.95, -0.12);
  const guidao = new THREE.Vector3(0, 1.0, 0.42);
  tubo(eixoT, pedal);
  tubo(pedal, selim);
  tubo(selim, eixoT);
  tubo(pedal, new THREE.Vector3(0, 0.9, 0.38));
  tubo(selim.clone().setY(0.88), new THREE.Vector3(0, 0.9, 0.38));
  tubo(new THREE.Vector3(0, 0.9, 0.38), eixoF);
  tubo(guidao.clone().setX(-0.25), guidao.clone().setX(0.25), 0.02);
  const banco = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.05, 0.24, 2, 0.02), material('#222'));
  banco.position.copy(selim).setY(0.98);
  g.add(banco);
  const pedivela = new THREE.Group();
  pedivela.position.copy(pedal);
  g.add(pedivela);
  return { grupo: g, rodas, pedal, selim, guidao, pedivela };
}

function criarMoto(cor) {
  const g = new THREE.Group();
  const pintura = material(cor, { metalness: 0.4, roughness: 0.3 });
  const r = 0.3;
  const rodas = [roda(r, 0.07, '#9aa0a6'), roda(r, 0.07, '#9aa0a6')];
  rodas[0].grupo.position.set(0, r, -0.62);
  rodas[1].grupo.position.set(0, r, 0.66);
  g.add(rodas[0].grupo, rodas[1].grupo);
  const tanque = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.26, 0.6, 4, 0.11), pintura);
  tanque.position.set(0, 0.72, 0.18);
  tanque.castShadow = true;
  const motor = new THREE.Mesh(
    new RoundedBoxGeometry(0.3, 0.3, 0.42, 3, 0.06),
    material('#3a3f45', { metalness: 0.6, roughness: 0.4 }),
  );
  motor.position.set(0, 0.45, 0.02);
  const banco = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.1, 0.6, 3, 0.04), material('#1c1c1c'));
  banco.position.set(0, 0.78, -0.32);
  const garfo = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 0.75, 8),
    material('#b0b5ba', { metalness: 0.8, roughness: 0.25 }),
  );
  garfo.position.set(0, 0.62, 0.55);
  garfo.rotation.x = -0.35;
  const farol = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 12, 10),
    material('#fff4c2', { emissive: '#ffe08a', emissiveIntensity: 0.8 }),
  );
  farol.position.set(0, 0.92, 0.72);
  const guidao = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 6), material('#222'));
  guidao.rotation.z = Math.PI / 2;
  guidao.position.set(0, 1.0, 0.6);
  g.add(tanque, motor, banco, garfo, farol, guidao);
  return { grupo: g, rodas };
}

function criarCarro(cor) {
  const g = new THREE.Group();
  const pintura = material(cor, { metalness: 0.55, roughness: 0.28 });
  const vidro = material('#20303f', { metalness: 0.3, roughness: 0.1 });
  const base = new THREE.Mesh(new RoundedBoxGeometry(1.7, 0.55, 3.9, 6, 0.2), pintura);
  base.position.y = 0.55;
  base.castShadow = true;
  const cabine = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.55, 2.0, 6, 0.24), vidro);
  cabine.position.set(0, 1.05, -0.2);
  const teto = new THREE.Mesh(new RoundedBoxGeometry(1.46, 0.08, 1.7, 4, 0.04), pintura);
  teto.position.set(0, 1.33, -0.25);
  g.add(base, cabine, teto);
  for (const lado of [-1, 1]) {
    const farol = new THREE.Mesh(
      new RoundedBoxGeometry(0.34, 0.12, 0.05, 2, 0.03),
      material('#fff7d6', { emissive: '#ffe9a6', emissiveIntensity: 0.9 }),
    );
    farol.position.set(lado * 0.55, 0.62, 1.95);
    const lanterna = new THREE.Mesh(
      new RoundedBoxGeometry(0.34, 0.12, 0.05, 2, 0.03),
      material('#c0392b', { emissive: '#7a1a12', emissiveIntensity: 0.6 }),
    );
    lanterna.position.set(lado * 0.55, 0.66, -1.95);
    g.add(farol, lanterna);
  }
  const rodas = [];
  for (const [x, z] of [
    [-0.82, 1.25],
    [0.82, 1.25],
    [-0.82, -1.2],
    [0.82, -1.2],
  ]) {
    const w = roda(0.3, 0.12, '#cfd3d7');
    w.grupo.position.set(x, 0.34, z);
    rodas.push(w);
    g.add(w.grupo);
  }
  return { grupo: g, rodas };
}

function criarCadeira() {
  const g = new THREE.Group();
  const metal = material('#9aa3ab', { metalness: 0.7, roughness: 0.3 });
  const assento = new THREE.Mesh(
    new RoundedBoxGeometry(0.46, 0.06, 0.44, 2, 0.02),
    material('#2b2b2b'),
  );
  assento.position.set(0, 0.52, 0);
  const encosto = new THREE.Mesh(
    new RoundedBoxGeometry(0.46, 0.45, 0.05, 2, 0.02),
    material('#2b2b2b'),
  );
  encosto.position.set(0, 0.78, -0.22);
  g.add(assento, encosto);
  const rodas = [];
  for (const lado of [-1, 1]) {
    const w = roda(0.3, 0.025, '#c7ccd2');
    w.grupo.position.set(lado * 0.3, 0.3, -0.05);
    rodas.push(w);
    g.add(w.grupo);
    const rodinha = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), material('#222'));
    rodinha.position.set(lado * 0.2, 0.05, 0.3);
    const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6), metal);
    haste.position.set(lado * 0.2, 0.3, 0.28);
    g.add(rodinha, haste);
  }
  return { grupo: g, rodas };
}

/* ---------------------------------------------------------------- montagem */
function montar(meioId, cor) {
  const raiz = new THREE.Group();
  let animar = () => {};
  let escala = 1;
  let raioSombra = 0.5;

  if (meioId === 'a-pe' && Math.random() < 0.18) {
    // pessoa em cadeira de rodas
    const cadeira = criarCadeira();
    const p = criarPessoa({ sentada: true });
    p.sentar();
    p.pessoa.position.set(0, 0.58 - p.quadril, 0.02);
    raiz.add(cadeira.grupo, p.pessoa);
    animar = (t) => {
      const fase = t * 4.2;
      cadeira.rodas.forEach((w) => w.girar(-t * 5));
      for (const b of p.bracos) {
        b.ombro.rotation.x = -0.4 + Math.sin(fase) * 0.45;
        b.antebraco.rotation.x = -0.5 - Math.max(0, Math.cos(fase)) * 0.4;
      }
      p.corpo.rotation.x = Math.sin(fase) * 0.06;
    };
    raioSombra = 0.55;
  } else if (meioId === 'a-pe') {
    const p = criarPessoa();
    raiz.add(p.pessoa);
    animar = (t) => p.andar(t * 7);
    raioSombra = 0.4;
  } else if (meioId === 'bicicleta') {
    const bike = criarBicicleta(cor);
    const p = criarPessoa({ sentada: true });
    raiz.add(bike.grupo, p.pessoa);
    p.pessoa.position.set(0, 0.98 - p.quadril, -0.14);
    p.tronco.rotation.x = 0.35; // inclinado para o guidão
    for (const b of p.bracos) {
      b.ombro.rotation.x = -1.05;
      b.antebraco.rotation.x = -0.2;
    }
    p.cabeca.rotation.x = -0.35;
    escala = 0.95;
    animar = (t) => {
      const a = t * 6;
      bike.rodas.forEach((w) => w.girar(-a * 1.1));
      // pedalada: os pés seguem o pedivela (IK de duas juntas)
      p.pernas.forEach((perna, i) => {
        const ang = a + i * Math.PI;
        // pedal no sistema da pessoa (que está deslocada em y e z)
        const alvo = {
          y: bike.pedal.y + Math.sin(ang) * 0.17 - (0.98 - p.quadril) + 0.05,
          z: Math.cos(ang) * 0.17 + 0.14,
        };
        const r = ik({ y: p.quadril - 0.04, z: 0 }, alvo, 0.46, 0.44 + 0.04);
        perna.coxa.rotation.x = r.coxa;
        perna.canela.rotation.x = r.canela;
      });
    };
    raioSombra = 0.7;
  } else if (meioId === 'moto') {
    const moto = criarMoto(cor);
    const p = criarPessoa({ sentada: true });
    raiz.add(moto.grupo, p.pessoa);
    p.pessoa.position.set(0, 0.84 - p.quadril, -0.3);
    p.sentar();
    p.pernas.forEach((perna) => {
      perna.coxa.rotation.x = -1.25;
      perna.canela.rotation.x = 1.6;
    });
    p.corpo.rotation.x = 0.3;
    for (const b of p.bracos) {
      b.ombro.rotation.x = -1.2;
      b.antebraco.rotation.x = -0.15;
    }
    // capacete
    const capacete = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 18, 14),
      material(cor, { metalness: 0.3, roughness: 0.25 }),
    );
    p.cabeca.add(capacete);
    const viseira = new THREE.Mesh(
      new THREE.SphereGeometry(0.192, 18, 10, -0.9, 1.8, 1.1, 0.7),
      material('#1a2633', { metalness: 0.5, roughness: 0.1 }),
    );
    p.cabeca.add(viseira);
    escala = 0.85;
    animar = (t) => {
      moto.rodas.forEach((w) => w.girar(-t * 12));
      raiz.position.y = Math.sin(t * 30) * 0.004;
    };
    raioSombra = 0.75;
  } else {
    const carro = criarCarro(cor);
    raiz.add(carro.grupo);
    escala = 0.42;
    animar = (t) => {
      carro.rodas.forEach((w) => w.girar(-t * 10));
      carro.grupo.position.y = Math.sin(t * 25) * 0.008;
    };
    raioSombra = 2.3;
  }
  raiz.add(sombra(raioSombra));
  raiz.scale.setScalar(escala);
  return { raiz, animar };
}

/**
 * Cria o viajante numa tela própria. Devolve { elemento, atualizar, destruir }.
 * atualizar(segundos, dx, dy, andando): dx/dy = direção na tela (px).
 */
export function criarViajante3D(meioId, cor, tamanho = 120) {
  const tela = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas: tela, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(tamanho, tamanho, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  tela.className = 'viajante-3d__tela';
  tela.setAttribute('aria-hidden', 'true');

  const cena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 3.1, 4.3);
  camera.lookAt(0, 0.55, 0);
  cena.add(new THREE.HemisphereLight('#ffffff', '#8a7a66', 1.6));
  const sol = new THREE.DirectionalLight('#fff3e0', 2.2);
  sol.position.set(2.5, 5, 3);
  cena.add(sol);

  const { raiz, animar } = montar(meioId, cor);
  cena.add(raiz);

  // ponto da tela onde fica o chão sob o viajante (âncora do marcador)
  const chao = new THREE.Vector3(0, 0, 0).project(camera);
  const ancora = [((chao.x + 1) / 2) * tamanho, ((1 - chao.y) / 2) * tamanho];

  let angulo = 0;
  let alvo = 0;
  let tempo = 0;
  return {
    elemento: tela,
    ancora,
    atualizar(dt, dx, dy, andando) {
      if (andando) tempo += dt;
      if (Math.hypot(dx, dy) > 0.15) alvo = Math.atan2(dx, dy);
      // gira suavemente pelo menor caminho
      let delta = alvo - angulo;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      angulo += delta * Math.min(1, dt * 6);
      raiz.rotation.y = angulo;
      animar(tempo);
      renderer.render(cena, camera);
    },
    destruir() {
      renderer.dispose();
      cena.traverse((o) => {
        o.geometry?.dispose?.();
        if (o.material) [].concat(o.material).forEach((m) => m.dispose());
      });
    },
  };
}
