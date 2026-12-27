// Nexo — o editor de arsenais (conjuntos de itens) como no client: blocos à esquerda, itens com filtros à direita.
// Clique num item põe no bloco escolhido; arrastar também funciona. Nada vai para o LoL antes de "Salvar".
'use strict'
;(() => {
  const FILTROS = [['', 'Todos'], ['Boots', 'Botas'], ['Consumable', 'Consumíveis'], ['Jungle', 'Selva'], ['Damage', 'Dano de Ataque'], ['CriticalStrike', 'Acerto Crítico'], ['AttackSpeed', 'Velocidade de Ataque'], ['OnHit', 'Efeitos ao Contato'], ['ArmorPenetration', 'Penetração de Armadura'],
    ['SpellDamage', 'Poder de Habilidade'], ['Mana', 'Mana'], ['MagicPenetration', 'Penetração Mágica'], ['Health', 'Vida'], ['HealthRegen', 'Regeneração de Vida'], ['Armor', 'Armadura'], ['SpellBlock', 'Resistência Mágica'], ['AbilityHaste', 'Aceleração de Habilidade'], ['NonbootsMovement', 'Movimento'], ['LifeSteal', 'Roubo de Vida'], ['Vision', 'Visão']]
  const MAPAS = [[11, 'Summoner\'s Rift'], [12, 'Howling Abyss']]
  const POR_VEZ = 80
  const numero = n => Number(n || 0).toLocaleString('pt-BR')
  const copia = x => JSON.parse(JSON.stringify(x))

  // caixa: onde desenhar; itens: todos os itens do LoL; conjunto: o que editar (null = novo); fim(mudou): voltar para a lista
  window.EditorArsenal = { abrir(caixa, itens, conjunto, fim) {
    const porId = new Map(itens.map(i => [String(i.id), i]))
    const uid = conjunto?.uid || ''
    let s = conjunto ? copia({ nome: conjunto.nome, campeoes: conjunto.campeoes, mapas: conjunto.mapas, blocos: conjunto.blocos }) : { nome: '', campeoes: [], mapas: [], blocos: [{ type: 'Itens iniciais', items: [] }] }
    let bloco = 0, filtro = '', busca = '', ordem = 'preco', quantos = POR_VEZ, sel = null, salvando = false, mudou = false, arrastando = null
    const img = i => { const u = i && api.img(i.imagem); return u ? `<img alt="" loading="lazy" draggable="false" src="${esc(u)}">` : `<i>${esc(iniciais(i?.nome || '?'))}</i>` }
    const dica = i => esc(i ? `${i.nome} · ${numero(i.preco)} de ouro${i.descricao ? '\n' + i.descricao : ''}` : 'Item que o LoL não tem mais')
    const total = b => b.items.reduce((t, x) => t + (porId.get(String(x.id))?.preco || 0) * (x.count || 1), 0)

    const achados = () => {
      const b = normal(busca)
      return itens.filter(i => (b ? normal(i.nome).includes(b) : i.naLista !== false) && (!filtro || i.categorias?.includes(filtro)))
        .sort(ordem === 'nome' ? (x, y) => x.nome.localeCompare(y.nome) : (x, y) => (x.preco || 0) - (y.preco || 0) || x.nome.localeCompare(y.nome))
    }
    const htmlItens = () => {
      const l = achados()
      return l.slice(0, quantos).map(i => `<button type="button" class="ar-item ${sel === String(i.id) ? 'sel' : ''}" draggable="true" data-ar-item="${i.id}" title="${dica(i)}">${img(i)}<small>${numero(i.preco)}</small></button>`).join('')
        + (l.length > quantos ? `<button type="button" class="bt pequeno" data-ar-mais>Mostrar mais (${l.length - quantos})</button>` : '') || '<p class="suave">Nenhum item assim.</p>'
    }
    // de que o item é feito e no que ele vira
    const htmlArvore = () => {
      const i = porId.get(sel)
      if (!i) return '<p class="suave mini">Clique num item para ver a receita. Dois cliques ou botão direito põem no bloco escolhido.</p>'
      const linha = (ids, nome) => { const l = (ids || []).map(x => porId.get(String(x))).filter(Boolean); return l.length ? `<small>${nome}</small><div>${l.map(x => `<button type="button" class="ar-item" data-ar-item="${x.id}" title="${dica(x)}">${img(x)}<small>${numero(x.preco)}</small></button>`).join('')}</div>` : '' }
      return `<div class="ar-ficha">${img(i)}<div><b>${esc(i.nome)}</b> <span class="ar-ouro">${numero(i.preco)}</span><p>${esc(i.descricao || '')}</p></div><button type="button" class="bt pequeno primario" data-ar-por="${i.id}">Pôr no bloco</button></div>${linha(i.para, 'Vira')}${linha(i.de, 'Feito de')}`
    }
    const htmlBlocos = () => s.blocos.map((b, n) => `<section class="ar-bloco ${n === bloco ? 'on' : ''}" data-ar-bloco="${n}"><header><input class="busca" data-ar-nome-bloco="${n}" maxlength="60" aria-label="Nome do bloco" value="${esc(b.type)}"><span class="ar-ouro">${numero(total(b))}</span>
        <button type="button" data-ar-sobe="${n}" ${n ? '' : 'disabled'} title="Subir" aria-label="Subir bloco">▲</button><button type="button" data-ar-desce="${n}" ${n < s.blocos.length - 1 ? '' : 'disabled'} title="Descer" aria-label="Descer bloco">▼</button><button type="button" data-ar-tira-bloco="${n}" title="Apagar bloco" aria-label="Apagar bloco">✕</button></header>
        <div>${b.items.map((x, k) => { const i = porId.get(String(x.id)); return `<button type="button" class="ar-item" draggable="true" data-ar-tirar="${n}:${k}" title="${dica(i)}\nClique para tirar">${img(i)}${x.count > 1 ? `<small>x${x.count}</small>` : ''}</button>` }).join('') || '<span class="suave mini">Arraste itens para cá.</span>'}</div></section>`).join('')
      + '<button type="button" class="bt pequeno" data-ar-novo-bloco>+ Novo bloco</button>'
    const pintarBlocos = () => { caixa.querySelector('.ar-blocos').innerHTML = htmlBlocos() }
    const pintarItens = () => { caixa.querySelector('.ar-achados').innerHTML = htmlItens() }
    const pintarFicha = () => { caixa.querySelector('.ar-arvore').innerHTML = htmlArvore() }

    const campeoes = [...E.campeoes].filter(c => c.id < 10000)
    caixa.innerHTML = `<div class="ar"><div class="ar-topo"><button type="button" class="bt pequeno fantasma" data-ar-voltar>← Arsenais</button><input class="busca" data-ar-nome maxlength="75" placeholder="Nome do arsenal" aria-label="Nome do arsenal" value="${esc(s.nome)}">
        <select class="busca" data-ar-campeao aria-label="Campeão"></select><select class="busca" data-ar-mapa aria-label="Mapa"><option value="0">Todos os mapas</option>${MAPAS.map(([k, n]) => `<option value="${k}" ${s.mapas.length === 1 && s.mapas[0] === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}${s.mapas.length > 1 ? '<option value="_" selected>Vários mapas</option>' : ''}</select>
        <span class="espaco"></span><button type="button" class="bt pequeno fantasma" data-ar-limpar>Limpar</button><button type="button" class="bt primario" data-ar-salvar>Salvar</button></div>
      <div class="ar-campeoes"></div><div class="ar-duas"><div class="ar-blocos">${htmlBlocos()}</div>
        <div><div class="ck-filtros"><input class="busca" type="search" data-ar-busca placeholder="Buscar item" aria-label="Buscar item" autocomplete="off"><select class="busca" data-ar-filtro aria-label="Tipo de item">${FILTROS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select><select class="busca" data-ar-ordem aria-label="Ordem"><option value="preco">Preço</option><option value="nome">Nome</option></select></div>
          <div class="ar-achados">${htmlItens()}</div><div class="ar-arvore">${htmlArvore()}</div></div></div></div>`
    const pintarCampeoes = () => {
      caixa.querySelector('.ar-campeoes').innerHTML = s.campeoes.map(id => `<button type="button" data-ar-tira-campeao="${id}" title="Tirar ${esc(nomeCampeao(id))}">${avatarCampeao(id, 'peq')}</button>`).join('')
      caixa.querySelector('[data-ar-campeao]').innerHTML = `<option value="0">${s.campeoes.length ? 'Juntar campeão…' : 'Todos os campeões'}</option>${campeoes.filter(c => !s.campeoes.includes(c.id)).map(c => `<option value="${c.id}">${esc(c.nome)}</option>`).join('')}`
    }
    pintarCampeoes()

    function por(id, n = bloco) {
      if (!porId.has(String(id))) return
      if (!s.blocos.length) s.blocos.push({ type: 'Itens', items: [] })
      const b = s.blocos[Math.min(n, s.blocos.length - 1)], ja = b.items.find(x => String(x.id) === String(id))
      if (ja && porId.get(String(id)).categorias?.includes('Consumable')) ja.count = (ja.count || 1) + 1
      else b.items.push({ id: String(id), count: 1 })
      mudou = true; pintarBlocos()
    }
    function tirar(n, k) { const [x] = s.blocos[n].items.splice(k, 1); mudou = true; return x }
    const sair = foi => { caixa.onclick = caixa.oninput = caixa.onchange = caixa.ondblclick = caixa.oncontextmenu = caixa.ondragstart = caixa.ondragover = caixa.ondrop = caixa.ondragend = null; fim(foi) }
    // clique duplo de segurança para o que perde trabalho
    const certeza = (bt, texto) => { if (bt.dataset.certeza) return true; bt.dataset.certeza = '1'; const antes = bt.textContent; bt.textContent = texto; setTimeout(() => { delete bt.dataset.certeza; bt.textContent = antes }, 3000); return false }

    caixa.onclick = async e => {
      const t = e.target.closest('button'), d = t?.dataset
      const secao = e.target.closest('[data-ar-bloco]')
      if (secao && Number(secao.dataset.arBloco) !== bloco) { bloco = Number(secao.dataset.arBloco); for (const x of caixa.querySelectorAll('[data-ar-bloco]')) x.classList.toggle('on', x === secao) }
      if (!t) return
      if ('arVoltar' in d) { if (!mudou || certeza(t, 'Sair sem salvar?')) sair(false); return }
      if (d.arItem) { sel = d.arItem; for (const x of caixa.querySelectorAll('.ar-achados .ar-item')) x.classList.toggle('sel', x.dataset.arItem === sel); return pintarFicha() }
      if (d.arPor) return por(d.arPor)
      if (d.arTirar) { const [n, k] = d.arTirar.split(':').map(Number), x = s.blocos[n].items[k]; if (x.count > 1) { x.count--; mudou = true } else tirar(n, k); return pintarBlocos() }
      if ('arNovoBloco' in d) { s.blocos.push({ type: 'Novo bloco', items: [] }); bloco = s.blocos.length - 1; mudou = true; return pintarBlocos() }
      if (d.arSobe || d.arDesce) { const n = Number(d.arSobe || d.arDesce), m = n + (d.arSobe ? -1 : 1);[s.blocos[n], s.blocos[m]] = [s.blocos[m], s.blocos[n]]; bloco = m; mudou = true; return pintarBlocos() }
      if (d.arTiraBloco) { const n = Number(d.arTiraBloco); if (s.blocos[n].items.length && !certeza(t, 'Certeza?')) return; s.blocos.splice(n, 1); bloco = Math.max(0, Math.min(bloco, s.blocos.length - 1)); mudou = true; return pintarBlocos() }
      if (d.arTiraCampeao) { s.campeoes = s.campeoes.filter(x => x !== Number(d.arTiraCampeao)); mudou = true; return pintarCampeoes() }
      if ('arMais' in d) { quantos += POR_VEZ; return pintarItens() }
      if ('arLimpar' in d) { if (certeza(t, 'Limpar tudo?')) { s.blocos = [{ type: 'Itens iniciais', items: [] }]; bloco = 0; mudou = true; pintarBlocos() } return }
      if (!('arSalvar' in d) || salvando) return
      if (!s.nome.trim()) { aviso('Dê um nome ao arsenal.'); return caixa.querySelector('[data-ar-nome]').focus() }
      const pronto = { title: s.nome.trim(), associatedChampions: s.campeoes, associatedMaps: s.mapas, blocks: s.blocos }
      salvando = t.disabled = true
      try {
        await api.post(uid ? '/api/colecao/salvarArsenal' : '/api/colecao/criarArsenal', uid ? { uid, conjunto: pronto } : { conjuntos: [pronto] })
        aviso('Arsenal salvo.', 'ok')
        if (caixa.isConnected) sair(true)
      } catch (x) { aviso(x.message || 'Não consegui salvar.', 'erro') } finally { salvando = t.disabled = false }
    }
    caixa.ondblclick = e => { const t = e.target.closest('.ar-achados [data-ar-item]'); if (t) por(t.dataset.arItem) }
    caixa.oncontextmenu = e => { const t = e.target.closest('[data-ar-item]'); if (t) { e.preventDefault(); por(t.dataset.arItem) } }
    caixa.oninput = e => {
      const t = e.target
      if (t.matches('[data-ar-nome]')) { s.nome = t.value; mudou = true }
      else if (t.matches('[data-ar-nome-bloco]')) { s.blocos[t.dataset.arNomeBloco].type = t.value; mudou = true }
      else if (t.matches('[data-ar-busca]')) { busca = t.value; quantos = POR_VEZ; pintarItens() }
    }
    caixa.onchange = e => {
      const t = e.target
      if (t.matches('[data-ar-filtro]')) { filtro = t.value; quantos = POR_VEZ; pintarItens() }
      else if (t.matches('[data-ar-ordem]')) { ordem = t.value; pintarItens() }
      else if (t.matches('[data-ar-mapa]')) { if (t.value !== '_') { s.mapas = Number(t.value) ? [Number(t.value)] : []; mudou = true } }
      else if (t.matches('[data-ar-campeao]') && Number(t.value)) { s.campeoes.push(Number(t.value)); mudou = true; pintarCampeoes() }
    }
    caixa.ondragstart = e => {
      const t = e.target.closest('[data-ar-item], [data-ar-tirar]')
      if (!t) return
      arrastando = t.dataset.arItem ? { id: t.dataset.arItem } : { de: t.dataset.arTirar.split(':').map(Number) }
      e.dataTransfer.setData('text/plain', 'item'); e.dataTransfer.effectAllowed = 'copyMove'
    }
    caixa.ondragover = e => { if (arrastando && e.target.closest('[data-ar-bloco]')) e.preventDefault() }
    caixa.ondrop = e => {
      const b = e.target.closest('[data-ar-bloco]')
      if (!arrastando || !b) return
      e.preventDefault()
      const n = Number(b.dataset.arBloco), alvo = e.target.closest('[data-ar-tirar]')
      if (arrastando.id) return por(arrastando.id, n)
      const x = tirar(...arrastando.de), k = alvo ? Number(alvo.dataset.arTirar.split(':')[1]) : s.blocos[n].items.length
      s.blocos[n].items.splice(k, 0, x)
      pintarBlocos()
    }
    caixa.ondragend = () => { arrastando = null }
  } }
})()
