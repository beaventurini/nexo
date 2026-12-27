// Preferências salvas com o nome antigo passam para o novo, uma vez só. Carrega antes dos outros scripts.
'use strict'
;(() => {
  try {
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith('lollite.')) continue
      const novo = 'nexo.' + k.slice(8)
      if (localStorage.getItem(novo) === null) localStorage.setItem(novo, localStorage.getItem(k))
      localStorage.removeItem(k)
    }
  } catch {}
  const abrir = (nome) => new Promise((ok, falha) => {
    const r = indexedDB.open(nome, 1)
    r.onupgradeneeded = () => r.result.createObjectStore('fundo')
    r.onsuccess = () => ok(r.result)
    r.onerror = () => falha(r.error)
  })
  const fim = (tx) => new Promise((ok, falha) => { tx.oncomplete = () => ok(); tx.onerror = () => falha(tx.error) })
  window.fundoMigrado = (async () => {
    if (!(await indexedDB.databases()).some((b) => b.name === 'lollite')) return
    const velho = await abrir('lollite'), novo = await abrir('nexo')
    const tx = velho.transaction('fundo'), loja = tx.objectStore('fundo')
    const chaves = loja.getAllKeys(), valores = loja.getAll()
    await fim(tx)
    const escrita = novo.transaction('fundo', 'readwrite')
    chaves.result.forEach((k, i) => escrita.objectStore('fundo').put(valores.result[i], k))
    await fim(escrita)
    velho.close(); novo.close()
    indexedDB.deleteDatabase('lollite')
  })().catch(() => {})
})()
