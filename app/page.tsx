'use client'

import { useEffect, useMemo, useState } from 'react'

type Preco = {
  label: string
  valor: string
}

type OpcaoProduto = {
  index: number
  produto: string
  cod: string
  vend_por: string
  precos: Preco[]
}

type ItemCotacao = {
  item_index: number
  linha_original: string
  quantidade: number
  unidade: string | null
  produto: string
  mais_barato: boolean
  desconto: boolean
  opcoes: OpcaoProduto[]
}

type Escolha = {
  item_index: number
  produto: string
}

const API_URL = 'https://cota-opmg-production.up.railway.app'

export default function CotadorPage() {
  const [cliente, setCliente] = useState('')
  const [pedido, setPedido] = useState('')
  const [resultado, setResultado] = useState('')
  const [interno, setInterno] = useState('')
  const [view, setView] = useState<'cliente' | 'interno'>('cliente')
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [clientes, setClientes] = useState<string[]>([])

  const [itens, setItens] = useState<ItemCotacao[]>([])
  const [escolhas, setEscolhas] = useState<Record<number, string>>({})
  const [modalAberto, setModalAberto] = useState(false)
  const [itemAtual, setItemAtual] = useState(0)
  const [busca, setBusca] = useState('')
  const [buscandoGlobal, setBuscandoGlobal] = useState(false)

  useEffect(() => {
    carregarClientes()
  }, [])

  const item = itens[itemAtual]

  const opcoesFiltradas = useMemo(() => {
    if (!item) return []
    const termo = busca.trim().toLowerCase()
    if (!termo) return item.opcoes

    return item.opcoes.filter((opcao) =>
      opcao.produto.toLowerCase().includes(termo) ||
      String(opcao.cod).toLowerCase().includes(termo)
    )
  }, [item, busca])

  async function carregarClientes() {
    try {
      const req = await fetch(`${API_URL}/clientes`)
      const data = await req.json()
      setClientes(data.clientes || [])
    } catch {
      setClientes([])
    }
  }

  async function carregarTabela(file: File) {
    setUploading(true)

    try {
      const formData = new FormData()
      formData.append('file', file)

      const req = await fetch(`${API_URL}/upload-tabela`, {
        method: 'POST',
        body: formData,
      })

      const data = await req.json()

      if (data.ok) {
        alert('Tabela carregada com sucesso!')
      } else {
        alert(data.erro || 'Erro ao carregar tabela')
      }
    } catch {
      alert('Erro ao conectar com o servidor.')
    } finally {
      setUploading(false)
    }
  }

  async function salvarCliente() {
    if (!cliente.trim()) {
      alert('Digite o nome do cliente.')
      return
    }

    try {
      const req = await fetch(`${API_URL}/clientes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nome: cliente }),
      })

      const data = await req.json()

      if (data.ok) {
        alert('Cliente salvo!')
        carregarClientes()
      } else {
        alert(data.erro || 'Erro ao salvar cliente')
      }
    } catch {
      alert('Erro ao conectar com o servidor.')
    }
  }

  async function prepararCotacao() {
    if (!pedido.trim()) {
      alert('Digite ou cole um pedido.')
      return
    }

    setLoading(true)
    setResultado('')
    setInterno('')
    setItens([])
    setEscolhas({})
    setItemAtual(0)
    setBusca('')

    try {
      const req = await fetch(`${API_URL}/preparar-cotacao`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pedido }),
      })

      const data = await req.json()

      if (!data.ok) {
        alert(data.erro || 'Erro ao preparar cotação')
        return
      }

      if (data.resultado_direto) {
        setResultado(data.resultado_direto || '')
        setInterno(data.interno_direto || data.resultado_direto || '')
        setView('cliente')
        setModalAberto(false)
        carregarClientes()
        return
      }

      const itensRecebidos: ItemCotacao[] = data.itens || []

      if (!itensRecebidos.length) {
        alert('Nenhum item encontrado no pedido.')
        return
      }

      setItens(itensRecebidos)
      setModalAberto(true)
    } catch {
      alert('Erro ao conectar com o servidor.')
    } finally {
      setLoading(false)
    }
  }

  async function finalizarCotacao(escolhasFinais?: Record<number, string>) {
    const mapa = escolhasFinais || escolhas
    const faltando = itens.filter((item) => !mapa[item.item_index])

    if (faltando.length > 0) {
      alert('Escolha um produto para todos os itens antes de finalizar.')
      return
    }

    const listaEscolhas: Escolha[] = Object.entries(mapa).map(([item_index, produto]) => ({
      item_index: Number(item_index),
      produto,
    }))

    setLoading(true)

    try {
      const req = await fetch(`${API_URL}/finalizar-cotacao`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cliente: cliente || 'Cliente',
          pedido,
          escolhas: listaEscolhas,
        }),
      })

      const data = await req.json()

      setResultado(data.resultado || '')
      setInterno(data.interno || data.resultado || '')
      setView('cliente')
      setModalAberto(false)
      carregarClientes()
    } catch {
      setResultado('Erro ao conectar com o servidor.')
    } finally {
      setLoading(false)
    }
  }

  function escolherProduto(produto: string) {
    if (!item) return

    const novasEscolhas = {
      ...escolhas,
      [item.item_index]: produto,
    }

    setEscolhas(novasEscolhas)
    setBusca('')

    if (itemAtual + 1 < itens.length) {
      setItemAtual(itemAtual + 1)
      return
    }

    finalizarCotacao(novasEscolhas)
  }

  function voltarItem() {
    if (itemAtual > 0) {
      setItemAtual(itemAtual - 1)
      setBusca('')
    }
  }

  async function pesquisarNaTabelaGeral() {
    if (!item) return

    const termo = busca.trim()

    if (!termo) {
      alert('Digite o produto que deseja pesquisar.')
      return
    }

    setBuscandoGlobal(true)

    try {
      const req = await fetch(`${API_URL}/buscar-produtos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ termo }),
      })

      const data = await req.json()

      if (!data.ok) {
        alert(data.erro || 'Erro ao pesquisar.')
        return
      }

      const novasOpcoes: OpcaoProduto[] = data.opcoes || []

      if (!novasOpcoes.length) {
        alert('Nenhum produto encontrado.')
        return
      }

      setItens((prev) =>
        prev.map((it) =>
          it.item_index === item.item_index
            ? {
                ...it,
                opcoes: novasOpcoes,
                linha_original: `${it.linha_original} → pesquisa manual: ${termo}`,
              }
            : it
        )
      )

      setBusca('')
    } catch {
      alert('Erro ao conectar com o servidor.')
    } finally {
      setBuscandoGlobal(false)
    }
  }

  function copiar() {
    const texto = view === 'cliente' ? resultado : interno

    if (!texto.trim()) {
      alert('Nada para copiar.')
      return
    }

    navigator.clipboard.writeText(texto)
    alert('Cotação copiada!')
  }

  function limpar() {
    setPedido('')
    setResultado('')
    setInterno('')
    setItens([])
    setEscolhas({})
    setItemAtual(0)
    setModalAberto(false)
  }

  return (
    <main className="min-h-screen bg-[#050816] text-white px-3 py-4 md:px-8 md:py-6 overflow-x-hidden">
      <div className="mx-auto max-w-7xl space-y-4">
        <header className="rounded-3xl border border-slate-800 bg-slate-900/80 p-4 md:p-6 shadow-2xl">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.25em] text-blue-400">PMG Distribuidora</p>
              <h1 className="mt-1 text-3xl font-black md:text-4xl">Cotador IA</h1>
              <p className="mt-2 text-sm text-slate-400">
                Gere cotações rápidas a partir da tabela PDF, CSV ou XLSX.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 md:flex md:flex-wrap md:justify-end">
              <input
                id="uploadTabela"
                type="file"
                accept=".csv,.xlsx,.xls,.pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) carregarTabela(file)
                }}
              />

              <label
                htmlFor="uploadTabela"
                className="rounded-2xl bg-blue-600 px-4 py-3 text-center text-sm font-bold shadow-lg shadow-blue-950/40 active:scale-95 md:min-w-[150px]"
              >
                {uploading ? 'Carregando...' : 'Carregar tabela'}
              </label>

              <button
                onClick={copiar}
                className="rounded-2xl bg-slate-700 px-4 py-3 text-sm font-semibold active:scale-95"
              >
                Copiar
              </button>

              <button
                onClick={limpar}
                className="rounded-2xl bg-slate-700 px-4 py-3 text-sm font-semibold active:scale-95"
              >
                Limpar
              </button>

              <button
                onClick={prepararCotacao}
                disabled={loading}
                className="col-span-2 rounded-2xl bg-green-600 px-5 py-3 text-sm font-black shadow-lg shadow-green-950/40 active:scale-95 disabled:opacity-50 md:col-span-1"
              >
                {loading ? 'Gerando...' : 'GERAR'}
              </button>
            </div>
          </div>
        </header>

        <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-4 shadow-xl">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <label className="text-sm font-medium text-slate-300">Cliente</label>

            <input
              value={cliente}
              onChange={(e) => setCliente(e.target.value)}
              placeholder="Nome do cliente"
              className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 outline-none focus:border-blue-500 md:max-w-sm"
            />

            <button
              onClick={salvarCliente}
              className="rounded-2xl bg-slate-700 px-4 py-3 text-sm font-semibold active:scale-95"
            >
              Salvar cliente
            </button>

            <select
              value=""
              onChange={(e) => setCliente(e.target.value)}
              className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 outline-none md:max-w-xs"
            >
              <option value="">Clientes salvos</option>
              {clientes.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-4 shadow-xl">
            <div className="mb-3">
              <h2 className="text-lg font-bold">Pedido</h2>
              <p className="text-xs text-slate-400">
                Ex: 5 peças de muçarela scala, azeitona sem caroço, requeijão três marias.
              </p>
            </div>

            <textarea
              value={pedido}
              onChange={(e) => setPedido(e.target.value)}
              placeholder="Digite ou cole o pedido aqui..."
              className="h-[360px] w-full resize-none rounded-2xl border border-slate-700 bg-slate-950 p-4 text-base outline-none focus:border-blue-500 md:h-[520px]"
            />
          </div>

          <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-4 shadow-xl">
            <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold">Resultado</h2>
                <p className="text-xs text-slate-400">
                  {view === 'cliente' ? 'Texto para enviar ao cliente' : 'Visão interna da cotação'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setView('cliente')}
                  className={`rounded-xl px-3 py-2 text-xs font-bold ${
                    view === 'cliente' ? 'bg-blue-600' : 'bg-slate-700'
                  }`}
                >
                  Cliente
                </button>

                <button
                  onClick={() => setView('interno')}
                  className={`rounded-xl px-3 py-2 text-xs font-bold ${
                    view === 'interno' ? 'bg-blue-600' : 'bg-slate-700'
                  }`}
                >
                  Interna
                </button>
              </div>
            </div>

            <pre className="h-[360px] w-full overflow-auto whitespace-pre-wrap rounded-2xl border border-slate-700 bg-slate-950 p-4 text-sm leading-relaxed md:h-[520px]">
              {view === 'cliente' ? resultado : interno}
            </pre>
          </div>
        </section>

        <footer className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3 text-xs text-slate-400">
          Primeiro carregue a tabela. Depois digite o pedido e clique em GERAR.
        </footer>
      </div>

      {modalAberto && item && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-2 md:items-center md:p-6">
          <div className="max-h-[92vh] w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-700 bg-slate-900 shadow-2xl">
            <div className="border-b border-slate-800 p-4 md:p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-black">Escolha o produto</h2>
                  <p className="mt-1 text-sm text-slate-400">
                    Item {itemAtual + 1} de {itens.length}: {item.linha_original}
                  </p>
                </div>

                <button
                  onClick={() => setModalAberto(false)}
                  className="rounded-xl bg-slate-700 px-4 py-2 text-sm"
                >
                  Fechar
                </button>
              </div>
            </div>

            <div className="grid gap-2 border-b border-slate-800 p-4 md:flex md:p-5">
              <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') pesquisarNaTabelaGeral()
                }}
                placeholder="Pesquisar outro produto..."
                className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 outline-none"
              />

              <button
                onClick={pesquisarNaTabelaGeral}
                disabled={buscandoGlobal}
                className="rounded-2xl bg-green-600 px-4 py-3 text-sm font-bold disabled:opacity-40"
              >
                {buscandoGlobal ? 'Pesquisando...' : 'Pesquisar'}
              </button>

              <button
                onClick={voltarItem}
                disabled={itemAtual === 0}
                className="rounded-2xl bg-slate-700 px-4 py-3 text-sm font-bold disabled:opacity-40"
              >
                Voltar
              </button>
            </div>

            <div className="max-h-[62vh] space-y-3 overflow-auto p-4 md:p-5">
              {opcoesFiltradas.length === 0 && (
                <div className="rounded-2xl border border-red-800 bg-red-950/40 p-4 text-red-200">
                  Nenhuma opção encontrada. Pesquise outro termo.
                </div>
              )}

              {opcoesFiltradas.map((opcao) => (
                <div
                  key={`${opcao.index}-${opcao.produto}`}
                  className="rounded-2xl border border-slate-800 bg-slate-950 p-4"
                >
                  <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                    <div>
                      <h3 className="text-base font-black md:text-lg">
                        {opcao.index + 1}. {opcao.produto}
                      </h3>

                      <p className="mt-1 text-sm text-slate-400">
                        Código: {opcao.cod || '-'} | Vendido por: {opcao.vend_por || '-'}
                      </p>

                      <div className="mt-3 flex flex-wrap gap-2">
                        {opcao.precos.map((preco) => (
                          <span
                            key={`${opcao.produto}-${preco.label}`}
                            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-xs"
                          >
                            {preco.label}: {preco.valor}
                          </span>
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={() => escolherProduto(opcao.produto)}
                      className="w-full rounded-2xl bg-blue-600 px-5 py-3 font-bold md:w-auto"
                    >
                      Escolher
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  )
}