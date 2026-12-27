// Controles do voice do LoL (sala do grupo e sala do time) para o Nexo.
// O áudio em si roda no Riot Client (plugin voice-chat), não na janela pesada (LeagueClientUx).
// Este módulo só lê o estado e manda comandos pela API local do client (LCU).
// Formato combinado com o núcleo: ver docs/pedidos.md.

import { pastaDados } from '../features/pastaDados.js'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { obterConfig } from '../features/config.js';

const GRUPO = '/lol-premade-voice/v1';
const TIME = '/lol-team-voice/v1';
const INTERVALO_POLLING_MS = 1500;
const ESPERA_EVENTO_MS = 150;
const EU_CHAT = '/lol-chat/v1/me';
const PAUSA_VOLTAR_MS = 5000;
const MAX_TENTATIVAS_MUDO = 5;
// O LoL muta um instante DEPOIS de conectar a sala; por isso a entrada é vigiada por alguns segundos.
const JANELA_ENTRADA_MS = 8000;

// Mesmo registro da janela (%APPDATA%\Nexo\janela.log): só o que aconteceu com o microfone, sem nomes.
function registrarNoArquivo(linha) {
  try {
    const arq = path.join(pastaDados(), 'janela.log');
    fs.mkdirSync(path.dirname(arq), { recursive: true });
    fs.appendFileSync(arq, `${new Date().toISOString()} [voz] ${linha}\n`);
  } catch { /* registro é opcional */ }
}

const ESTADO_VAZIO = Object.freeze({ naSala: false, mudo: false, sala: null, participantes: [] });

// Encaixe usado pelo servidor do núcleo (ver docs/contrato-api.md, "Encaixe do voice").
// Adapta a conexão do núcleo (lcu.pedir/assinar/on) ao formato de registrarVoice abaixo.
export async function registrar({ lcu, rota, emitir, ErroUsuario }) {
  const ouvintes = new Map(); // prefixo -> callbacks
  lcu.on('evento', (ev) => {
    if (!ev || typeof ev.uri !== 'string') return;
    for (const [prefixo, cbs] of ouvintes) if (ev.uri.startsWith(prefixo)) cbs.forEach((cb) => cb(ev));
  });
  const voice = registrarVoice({
    lcu: {
      request: (metodo, caminho, corpo) => lcu.pedir(metodo, caminho, corpo),
      inscrever(prefixo, cb) {
        for (const c of ['/session', '/participants']) {
          if (prefixo === TIME && c === '/participants') continue;
          lcu.assinar(prefixo + c);
        }
        if (!ouvintes.has(prefixo)) ouvintes.set(prefixo, new Set());
        ouvintes.get(prefixo).add(cb);
        return () => ouvintes.get(prefixo)?.delete(cb);
      },
    },
    emitir,
    entrarMudo: () => obterConfig().voiceEntrarMudo === true,
    registro: registrarNoArquivo,
    rotas: {
      post(caminho, handler) {
        rota('POST', caminho, async (corpo) => {
          try {
            return await handler(corpo);
          } catch (e) {
            if (ErroUsuario && e && e.status) throw new ErroUsuario(e.message, e.status);
            throw e;
          }
        });
      },
    },
  });
  // Estado também por GET, para a UI ler ao abrir.
  rota('GET', '/api/voice/estado', async () => voice.estado());
  lcu.on('conectado', () => voice.conectado());
  lcu.on('desconectado', () => voice.desconectado());
  if (lcu.conectado) voice.conectado();
  else emitir('voice', ESTADO_VAZIO); // a UI sempre recebe um estado inicial
  return voice;
}
export default registrar;

export function registrarVoice({ lcu, emitir, rotas, entrarMudo = () => false, registro = () => {} }) {
  if (!lcu || typeof lcu.request !== 'function') throw new Error('registrarVoice: falta lcu.request');
  if (typeof emitir !== 'function') throw new Error('registrarVoice: falta emitir');
  if (!rotas || typeof rotas.post !== 'function') throw new Error('registrarVoice: falta rotas.post');

  let ligado = false;
  let ultimo = ESTADO_VAZIO;
  let ultimoJson = JSON.stringify(ESTADO_VAZIO);
  let timerPolling = null;
  let timerEvento = null;
  let lendo = false;
  let lerDeNovo = false;
  const cancelamentos = [];

  async function pedir(metodo, caminho, corpo) {
    try {
      const r = await lcu.request(metodo, caminho, corpo);
      return r || { status: 0, dados: null };
    } catch {
      return { status: 0, dados: null }; // client fora do ar
    }
  }
  const ok = (r) => r.status >= 200 && r.status < 300;

  // Nomes: a sala de voz não traz o nome do jogador (o campo `name` é um id interno do voice).
  // Pegamos o puuid e buscamos o Riot ID no LCU, com cache (o nome não muda durante a sessão).
  const cacheNomes = new Map(); // puuid -> { nome, tag }
  let meuPuuid = '';

  async function nomeDe(puuid) {
    if (!puuid) return { nome: '', tag: '' };
    if (cacheNomes.has(puuid)) return cacheNomes.get(puuid);
    const r = await pedir('GET', `/lol-summoner/v2/summoners/puuid/${encodeURIComponent(puuid)}`);
    if (!ok(r) || !r.dados) return { nome: '', tag: '' }; // não guarda falha: tenta de novo na próxima leitura
    const x = { nome: r.dados.gameName || r.dados.displayName || '', tag: r.dados.tagLine || '' };
    if (x.nome) cacheNomes.set(puuid, x);
    return x;
  }

  async function lerMeuPuuid() {
    if (meuPuuid) return meuPuuid;
    const r = await pedir('GET', '/lol-summoner/v1/current-summoner');
    if (ok(r) && r.dados && r.dados.puuid) meuPuuid = r.dados.puuid;
    return meuPuuid;
  }

  async function participante(p, puuid) {
    const { nome, tag } = await nomeDe(puuid);
    return {
      nome: nome || 'Jogador',
      tag,
      puuid: puuid || '',
      id: p.participantId || p.id || '',
      eu: !!puuid && puuid === meuPuuid,
      falando: !!p.isSpeaking,
      mudo: !!p.isMuted,
      volume: Number.isFinite(p.volume) ? p.volume : 50,
    };
  }

  // Voz da equipe, separada da do grupo. null = o LoL não oferece agora (fora de partida).
  async function lerEquipe() {
    const disp = await pedir('GET', '/lol-team-voice/v2/availability')
    if (!(ok(disp) && disp.dados && disp.dados.available)) return null
    const time = await pedir('GET', `${TIME}/session`)
    if (!(ok(time) && time.dados && time.dados.id)) return { naSala: false, mudo: false, participantes: [] }
    return {
      naSala: true,
      mudo: !!time.dados.isMuted,
      participantes: await Promise.all((time.dados.participants || []).map((p) => participante(p, p.puuid))),
    }
  }

  // Lê o estado atual: primeiro a sala do grupo; se não houver, a sala do time (dentro da partida).
  // Os campos de cima são os da sala principal; `equipe` traz a voz da equipe à parte.
  async function lerEstado() {
    const novo = await lerPrincipal()
    const equipe = await lerEquipe()
    return equipe ? { ...novo, equipe } : novo
  }

  async function lerPrincipal() {
    await lerMeuPuuid();
    const grupo = await pedir('GET', `${GRUPO}/session`);
    idLido = ''; // '' = fora da sala; null = o LoL não respondeu direito (não dá para saber)
    if (ok(grupo) && grupo.dados && grupo.dados.id) {
      idLido = `grupo:${grupo.dados.id}`;
      // `session.participants` tem id/falando/volume; `/participants` tem o puuid de cada id.
      const lista = await pedir('GET', `${GRUPO}/participants`);
      const puuidPorId = new Map();
      if (ok(lista) && Array.isArray(lista.dados)) {
        for (const x of lista.dados) if (x.participantId) puuidPorId.set(x.participantId, x.puuid || '');
      }
      return {
        naSala: true,
        mudo: !!grupo.dados.isMuted,
        sala: 'grupo',
        participantes: await Promise.all((grupo.dados.participants || []).map((p) =>
          participante(p, p.puuid || puuidPorId.get(p.participantId || p.id) || ''))),
      };
    }
    const time = await pedir('GET', `${TIME}/session`);
    if (ok(time) && time.dados && time.dados.id) {
      // O LoL às vezes deixa a sala do time "sobrando" depois da partida (só com você dentro).
      // Só mostramos a sala do time se o LoL diz que ela está disponível (fase de partida ativa).
      const disp = await pedir('GET', '/lol-team-voice/v2/availability');
      if (!(ok(disp) && disp.dados && disp.dados.available)) {
        return { ...ESTADO_VAZIO, salaAntiga: 'time' }; // escondida; /api/voice/sair ainda consegue fechá-la
      }
      idLido = `time:${time.dados.id}`;
      return {
        naSala: true,
        mudo: !!time.dados.isMuted,
        sala: 'time',
        participantes: await Promise.all((time.dados.participants || []).map((p) => participante(p, p.puuid))),
      };
    }
    if ([grupo, time].some((r) => !ok(r) && r.status !== 404)) idLido = null;
    return ESTADO_VAZIO;
  }

  // "Entrar mutado" (pedido 23/12): muta uma vez a cada sala nova, tanto pelo botão Entrar quanto quando o LoL
  // entra sozinho. Se a pessoa ligar o microfone depois, fica ligado. App aberto com a conversa já rolando: não mexe.
  let idLido = '';
  let salaVista; // undefined = ainda não li nenhuma vez
  let tentativasMudo = 0;
  let pessoaMutou = false; // clicou em "Mutar mic" no app: aí o app nunca religa sozinho
  let entradaAte = 0; // até quando um mudo na sala nova é o LoL entrando mutado
  async function cuidarEntrada(novo) {
    if (idLido === null) return false;
    if (salaVista === undefined || !novo.naSala) { salaVista = idLido; tentativasMudo = 0; entradaAte = 0; return false; }
    if (idLido !== salaVista && !entrarMudo()) { entradaAte = Date.now() + JANELA_ENTRADA_MS; registro(`entrou na voz (${novo.sala}), microfone ${novo.mudo ? 'mudo' : 'ligado'}`); }
    // "Entrar mutado" desligado: o combinado é entrar com o microfone ligado, mesmo que o LoL entre mutando.
    // Exceção: o app acabou de abrir e já viu o microfone mudo fora da voz. Não sabe quem mutou: não mexe.
    if (euMutei === null && micForaMudo === true) entradaAte = 0;
    if (!entrarMudo() && !pessoaMutou && novo.mudo && Date.now() < entradaAte) {
      salaVista = idLido; entradaAte = 0;
      try { await mutarEu(false); registro('o LoL entrou mutado; microfone religado'); } catch { registro('o LoL entrou mutado e não aceitou religar'); }
      return true;
    }
    if (idLido === salaVista) return false;
    if (novo.mudo || !entrarMudo() || tentativasMudo >= MAX_TENTATIVAS_MUDO) {
      if (novo.mudo && (tentativasMudo || entrarMudo())) euMutei = true; // foi escolha da pessoa: não religar por ausência
      else if (tentativasMudo >= MAX_TENTATIVAS_MUDO) console.warn('[voz] não consegui entrar mutado: o LoL não aceitou');
      salaVista = idLido; tentativasMudo = 0;
      return false;
    }
    tentativasMudo++;
    try { await mutarEu(true); } catch { /* tenta de novo na próxima leitura */ }
    return true;
  }

  async function mutarEu(mudo) {
    const antes = euMutei;
    euMutei = mudo; // antes do pedido: a leitura automática não pode desfazer o clique
    try {
      // Vale para o grupo e o time, como na tela oficial. NÃO usar PUT /lol-team-voice/v1/session: nesta versão do LoL
      // esse pedido liga/desliga o filtro de voz, e mutar na partida podia revelar a voz de quem usa o filtro.
      await putFlexivel(`${GRUPO}/self/mute`, mudo);
    } catch (e) { euMutei = antes; throw e; }
  }

  // Volume do MEU microfone (0 a 100): ajuste do LoL, vale para a sala do grupo e a do time.
  // null = o LoL não informou (a tela então não mostra o controle).
  async function lerMicrofone() {
    const r = await pedir('GET', `${GRUPO}/settings`);
    const n = ok(r) && r.dados ? r.dados.micLevel : null;
    return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : null;
  }

  // O LoL desliga o microfone sozinho quando o chat dele acha que você está "ausente" (registro do LoL, 23/12:
  // "Muting mic due to afk chat presence"). Quem avisa que você voltou é a janela oficial; com ela fechada ninguém
  // avisa, e a cada mudança na sala o LoL corta o microfone de novo. Aqui o app faz esse aviso enquanto você está na
  // voz do grupo e religa o microfone. Só religa o que o LoL desligou: se foi a pessoa que mutou, continua mudo.
  let euMutei = null; // true/false; null = ainda não sei (app recém-aberto): na dúvida, não religa
  let viuAusente = false; // o LoL marcou ausente desde a última vez que o microfone estava ligado
  let voltarSoDepois = 0;
  // Com o grupo formado, o LoL também corta o microfone ANTES de você entrar na voz (visto em 23/12, 20:50).
  // Aqui só avisa que você está presente e anota se o corte foi do LoL; quem religa é a leitura já dentro da sala.
  let micForaMudo = null; // última leitura do microfone fora da sala; null = não sei
  async function cuidarForaDaSala() {
    const disp = await pedir('GET', `${GRUPO}/availability`);
    if (!ok(disp) || disp.dados?.voiceChannelAvailable !== true) { micForaMudo = null; return; } // sem grupo: não mexe
    const eu = await pedir('GET', EU_CHAT);
    const ausente = ok(eu) && eu.dados?.availability === 'away';
    if (ausente) viuAusente = true;
    const aj = await pedir('GET', `${GRUPO}/settings`);
    const mudo = ok(aj) && typeof aj.dados?.localMicMuted === 'boolean' ? aj.dados.localMicMuted : null;
    // Só conta como corte do LoL se o app viu o microfone ligado, depois mudo, com você ausente.
    if (euMutei === null && viuAusente && micForaMudo === false && mudo === true) euMutei = false;
    if (mudo !== null) micForaMudo = mudo;
    if (ausente && Date.now() >= voltarSoDepois) {
      voltarSoDepois = Date.now() + PAUSA_VOLTAR_MS;
      await pedir('PUT', EU_CHAT, { ...eu.dados, availability: 'chat' });
    }
  }

  async function cuidarMicrofone(novo) {
    if (!novo.naSala) { await cuidarForaDaSala(); return false; }
    if (micForaMudo !== null) { micForaMudo = null; voltarSoDepois = 0; } // acabou de entrar: religa sem esperar a pausa
    if (novo.sala !== 'grupo') return false;
    const eu = await pedir('GET', EU_CHAT);
    const ausente = ok(eu) && eu.dados?.availability === 'away';
    if (ausente) viuAusente = true;
    if (!novo.mudo) euMutei = false;
    else if (euMutei === null || (!euMutei && !viuAusente)) euMutei = true; // mutou pela janela do LoL
    const religar = novo.mudo && !euMutei;
    if (!ausente && !religar) { viuAusente = false; return false; }
    if (Date.now() < voltarSoDepois) return false;
    voltarSoDepois = Date.now() + PAUSA_VOLTAR_MS;
    // mesmo pedido da janela oficial quando você mexe nela: os dados de volta, com "disponível"
    if (ausente && !ok(await pedir('PUT', EU_CHAT, { ...eu.dados, availability: 'chat' }))) return false;
    if (!religar || euMutei) return false; // euMutei de novo: a pessoa pode ter clicado em Mutar neste meio-tempo
    const r = await pedir('PUT', `${GRUPO}/self/mute`, 0);
    registro(`o LoL desligou o microfone por ausência; religado (status ${r.status})`);
    console.log(`[voz] o LoL desligou o microfone por ausência; religado (status ${r.status})`);
    return ok(r);
  }

  async function atualizar() {
    if (!ligado) return ultimo;
    if (lendo) { lerDeNovo = true; return ultimo; }
    lendo = true;
    try {
      do {
        lerDeNovo = false;
        let novo;
        try { novo = await lerEstado(); if (await cuidarEntrada(novo)) { novo = await lerEstado(); await cuidarEntrada(novo); } if (await cuidarMicrofone(novo)) novo = await lerEstado(); if (novo.naSala) novo.microfone = await lerMicrofone(); } catch { novo = ESTADO_VAZIO; }
        const json = JSON.stringify(novo);
        ultimo = novo;
        if (json !== ultimoJson) { ultimoJson = json; emitir('voice', novo); }
      } while (lerDeNovo && ligado);
    } finally {
      lendo = false;
    }
    return ultimo;
  }

  function agendarLeitura() {
    if (timerEvento) return;
    timerEvento = setTimeout(() => { timerEvento = null; atualizar(); }, ESPERA_EVENTO_MS);
  }

  function ligarEscuta() {
    if (typeof lcu.inscrever === 'function') {
      for (const uri of [GRUPO, TIME]) {
        try {
          const cancelar = lcu.inscrever(uri, agendarLeitura);
          if (typeof cancelar === 'function') cancelamentos.push(cancelar);
        } catch { /* sem eventos: o polling cobre */ }
      }
    }
    // Polling leve sempre ligado como rede de segurança (eventos de "falando" às vezes não chegam).
    timerPolling = setInterval(atualizar, INTERVALO_POLLING_MS);
  }

  function desligarEscuta() {
    while (cancelamentos.length) { try { cancelamentos.pop()(); } catch { /* ignora */ } }
    clearInterval(timerPolling); timerPolling = null;
    clearTimeout(timerEvento); timerEvento = null;
  }

  // Alguns endpoints aceitam booleano, outros número (0/1). Tenta um e cai para o outro.
  async function putFlexivel(caminho, valor) {
    let r = await pedir('PUT', caminho, valor);
    if (!ok(r) && typeof valor === 'boolean') r = await pedir('PUT', caminho, valor ? 1 : 0);
    if (!ok(r)) throw erro(r, 'O client recusou o comando de voice.');
    return r;
  }

  function erro(r, msg) {
    const e = new Error(msg);
    e.status = r && r.status >= 400 ? r.status : 502;
    return e;
  }

  function exigirLigado() {
    if (!ligado) { const e = new Error('O client do LoL não está conectado.'); e.status = 503; throw e; }
  }

  function acharParticipante(corpo, lista = ultimo.participantes) {
    const alvo = corpo || {};
    const nome = alvo.nome ? String(alvo.nome).toLowerCase() : '';
    const p = lista.find((x) =>
      (alvo.puuid && x.puuid === alvo.puuid) ||
      (alvo.id && x.id === alvo.id) ||
      (nome && (x.nome.toLowerCase() === nome || `${x.nome}#${x.tag}`.toLowerCase() === nome)));
    if (!p) { const e = new Error('Essa pessoa não está na sala de voz.'); e.status = 404; throw e; }
    return p;
  }

  // ---- Rotas ----
  rotas.post('/api/voice/estado', async () => atualizar());

  // corpo.sala ('grupo' | 'time') escolhe a voz; sem isso, vale o comportamento antigo.
  rotas.post('/api/voice/entrar', async (corpo) => {
    exigirLigado();
    const disp = corpo?.sala ? null : await pedir('GET', '/lol-team-voice/v2/availability');
    const paraTime = corpo?.sala ? corpo.sala === 'time' : !!(ok(disp) && disp.dados && disp.dados.available);
    const caminho = paraTime ? `${TIME}/session` : `${GRUPO}/session`;
    const r = await pedir('POST', caminho);
    if (r.dados?.message === 'not_enough_members') { // visto no LoL real em 23/12
      const e = new Error('O LoL só abre a voz quando tem mais alguém na sala com você.'); e.status = 409; throw e;
    }
    if (!ok(r)) throw erro(r, 'Não deu para entrar na sala de voz. Você está num grupo ou partida?');
    if (salaVista === undefined) salaVista = ''; // entrou pelo botão antes da 1ª leitura: também conta como sala nova
    return atualizar();
  });

  rotas.post('/api/voice/sair', async (corpo) => {
    exigirLigado();
    const atual = await atualizar();
    const sala = corpo?.sala === 'time' || corpo?.sala === 'grupo' ? corpo.sala : atual.naSala ? atual.sala : atual.salaAntiga;
    if (!sala) return atual;
    const r = await pedir('DELETE', sala === 'time' ? `${TIME}/session` : `${GRUPO}/session`);
    if (!ok(r)) throw erro(r, 'Não deu para sair da sala de voz.');
    return atualizar();
  });

  rotas.post('/api/voice/mutar', async (corpo) => {
    exigirLigado();
    const atual = await atualizar();
    // Voz da equipe com o grupo aberto: mexe só nela, sem tocar nas regras do microfone do grupo.
    const daEquipe = corpo?.sala === 'time' && atual.sala !== 'time' && atual.equipe?.naSala;
    const mudo = typeof corpo?.mudo === 'boolean' ? corpo.mudo : !(daEquipe ? atual.equipe.mudo : atual.mudo);
    if (daEquipe) {
      const r = corpo.nome || corpo.puuid
        ? await pedir('PUT', `${TIME}/participants/${encodeURIComponent(acharParticipante(corpo, atual.equipe.participantes).id)}/mute/${mudo}`)
        : null;
      if (!r) await mutarEu(mudo);
      else if (!ok(r)) throw erro(r, 'Não deu para silenciar na voz da equipe.');
      return atualizar();
    }
    if (corpo && (corpo.nome || corpo.puuid)) {
      // Mutar outra pessoa (só para você).
      const p = acharParticipante(corpo);
      if (atual.sala === 'time') {
        const r = await pedir('PUT', `${TIME}/participants/${encodeURIComponent(p.id)}/mute/${mudo}`);
        if (!ok(r)) throw erro(r, 'Não deu para mutar essa pessoa.');
      } else {
        await putFlexivel(`${GRUPO}/participants/${encodeURIComponent(p.puuid)}/mute`, mudo);
      }
    } else {
      await mutarEu(mudo);
      pessoaMutou = mudo;
      registro(mudo ? 'microfone mutado pelo botão do app' : 'microfone ligado pelo botão do app');
    }
    return atualizar();
  });

  rotas.post('/api/voice/volume', async (corpo) => {
    exigirLigado();
    const volume = Math.round(Number(corpo?.volume));
    if (!Number.isFinite(volume) || volume < 0 || volume > 100) {
      const e = new Error('O volume vai de 0 a 100.'); e.status = 400; throw e;
    }
    const atual = await atualizar();
    const daEquipe = corpo?.sala === 'time' && atual.sala !== 'time' && atual.equipe?.naSala;
    const p = acharParticipante(corpo, daEquipe ? atual.equipe.participantes : undefined);
    if (daEquipe || atual.sala === 'time') {
      const r = await pedir('PUT', `${TIME}/participants/${encodeURIComponent(p.id)}/volume/${volume}`);
      if (!ok(r)) throw erro(r, 'Não deu para mudar o volume.');
    } else {
      const r = await pedir('PUT', `${GRUPO}/participants/${encodeURIComponent(p.puuid)}/volume`, volume);
      if (!ok(r)) throw erro(r, 'Não deu para mudar o volume.');
    }
    return atualizar();
  });

  // Volume do próprio microfone: o mesmo pedido do controle deslizante do painel de voz do LoL.
  rotas.post('/api/voice/microfone', async (corpo) => {
    exigirLigado();
    const volume = typeof corpo?.volume === 'number' ? Math.round(corpo.volume) : NaN;
    if (!Number.isFinite(volume) || volume < 0 || volume > 100) {
      const e = new Error('O volume do microfone vai de 0 a 100.'); e.status = 400; throw e;
    }
    const r = await pedir('PUT', `${GRUPO}/self/micLevel`, volume);
    if (!ok(r)) throw erro(r, 'Não deu para mudar o volume do seu microfone.');
    return atualizar();
  });

  return {
    conectado() {
      if (ligado) return;
      ligado = true;
      ultimoJson = null; // força emitir o estado logo ao conectar, mesmo fora da sala (pedido do design)
      ligarEscuta();
      atualizar();
    },
    desconectado() {
      ligado = false;
      desligarEscuta();
      meuPuuid = ''; // pode voltar com outra conta
      euMutei = null; viuAusente = false; voltarSoDepois = 0; micForaMudo = null;
      salaVista = undefined; tentativasMudo = 0; entradaAte = 0; pessoaMutou = false;
      cacheNomes.clear();
      ultimo = ESTADO_VAZIO;
      const json = JSON.stringify(ESTADO_VAZIO);
      if (json !== ultimoJson) { ultimoJson = json; emitir('voice', ESTADO_VAZIO); }
    },
    parar() {
      ligado = false;
      desligarEscuta();
    },
    estado: () => ultimo,
  };
}
