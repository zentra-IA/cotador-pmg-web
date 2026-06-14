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
      alert('Erro ao conectar com o servidor Python.')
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
      alert('Erro ao conectar com o servidor Python.')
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
      alert('Erro ao conectar com o servidor Python.')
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
      setResultado('Erro ao conectar com o servidor Python.')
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
      alert('Digite o produto que deseja pesquisar na tabela geral.')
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
        alert(data.erro || 'Erro ao pesquisar na tabela geral.')
        return
      }

      const novasOpcoes: OpcaoProduto[] = data.opcoes || []

      if (!novasOpcoes.length) {
        alert('Nenhum produto encontrado na tabela geral.')
        return
      }

      setItens((prev) =>
        prev.map((it) =>
          it.item_index === item.item_index
            ? {
                ...it,
                opcoes: novasOpcoes,
                linha_original: `${it.linha_original}  → pesquisa manual: ${termo}`,
              }
            : it
        )
      )

      setBusca('')
    } catch {
      alert('Erro ao conectar com o servidor Python.')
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
    <main className="min-h-screen bg-slate-950 text-white p-6">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">PMG Cotador IA</h1>
          <p className="text-sm text-slate-400">Motor local inteligente com escolha manual de produtos</p>
        </div>

        <div className="flex gap-3">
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
            className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-xl cursor-pointer font-semibold"
          >
            {uploading ? 'Carregando...' : 'Carregar PDF/CSV/XLSX'}
          </label>

          <button
            onClick={copiar}
            className="bg-slate-700 hover:bg-slate-600 px-4 py-2 rounded-xl"
          >
            Copiar Cotação
          </button>

          <button
            onClick={limpar}
            className="bg-slate-700 hover:bg-slate-600 px-4 py-2 rounded-xl"
          >
            Limpar
          </button>

          <button
            onClick={prepararCotacao}
            disabled={loading}
            className="bg-green-600 hover:bg-green-700 px-6 py-2 rounded-xl font-bold disabled:opacity-50"
          >
            {loading ? 'Preparando...' : 'GERAR'}
          </button>
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-4 flex items-center gap-3">
        <label className="text-sm text-slate-300">Cliente:</label>

        <input
          value={cliente}
          onChange={(e) => setCliente(e.target.value)}
          placeholder="Nome do cliente"
          className="bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 w-[300px]"
        />

        <button
          onClick={salvarCliente}
          className="bg-slate-700 hover:bg-slate-600 px-4 py-2 rounded-xl"
        >
          Salvar cliente
        </button>

        <select
          value=""
          onChange={(e) => setCliente(e.target.value)}
          className="bg-slate-950 border border-slate-700 rounded-xl px-4 py-2"
        >
          <option value="">Salvas de clientes</option>
          {clientes.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <p className="text-sm text-slate-400 mb-3">
            Pedido livre. Ex: 5 peças de muçarela scala | azeitona sem caroço | requeijão três marias
          </p>

          <textarea
            value={pedido}
            onChange={(e) => setPedido(e.target.value)}
            placeholder="Digite ou cole o pedido aqui..."
            className="w-full h-[500px] bg-slate-950 border border-slate-700 rounded-xl p-4 outline-none resize-none"
          />
        </section>

        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm text-slate-400">
              {view === 'cliente'
                ? 'Cotação simples para o cliente'
                : 'Visão interna'}
            </p>

            <div className="flex gap-2">
              <button
                onClick={() => setView('cliente')}
                className={`px-3 py-2 rounded-xl text-sm ${
                  view === 'cliente' ? 'bg-blue-600' : 'bg-slate-700'
                }`}
              >
                Visão cliente
              </button>

              <button
                onClick={() => setView('interno')}
                className={`px-3 py-2 rounded-xl text-sm ${
                  view === 'interno' ? 'bg-blue-600' : 'bg-slate-700'
                }`}
              >
                Visão interna
              </button>
            </div>
          </div>

          <pre className="w-full h-[500px] bg-slate-950 border border-slate-700 rounded-xl p-4 whitespace-pre-wrap overflow-auto text-sm">
            {view === 'cliente' ? resultado : interno}
          </pre>
        </section>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mt-4 text-sm text-slate-400">
        Novo fluxo: o sistema sempre mostra opções para você escolher antes de gerar a cotação final.
      </div>

      {modalAberto && item && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-6">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-5xl max-h-[90vh] overflow-hidden">
            <div className="p-5 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">Escolha o produto</h2>
                <p className="text-sm text-slate-400">
                  Item {itemAtual + 1} de {itens.length}: {item.linha_original}
                </p>
              </div>

              <button
                onClick={() => setModalAberto(false)}
                className="bg-slate-700 hover:bg-slate-600 px-4 py-2 rounded-xl"
              >
                Fechar
              </button>
            </div>

            <div className="p-5 border-b border-slate-800 flex gap-3">
              <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    pesquisarNaTabelaGeral()
                  }
                }}
                placeholder="Digite outro produto para pesquisar na tabela geral. Ex: ovo, farinha panko, atum..."
                className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-4 py-3"
              />

              <button
                onClick={pesquisarNaTabelaGeral}
                disabled={buscandoGlobal}
                className="bg-green-600 hover:bg-green-700 px-4 py-2 rounded-xl disabled:opacity-40"
              >
                {buscandoGlobal ? 'Pesquisando...' : 'Pesquisar geral'}
              </button>

              <button
                onClick={voltarItem}
                disabled={itemAtual === 0}
                className="bg-slate-700 hover:bg-slate-600 px-4 py-2 rounded-xl disabled:opacity-40"
              >
                Voltar item
              </button>
            </div>

            <div className="p-5 overflow-auto max-h-[60vh] space-y-4">
              {opcoesFiltradas.length === 0 && (
                <div className="bg-red-950/40 border border-red-800 rounded-xl p-4 text-red-200">
                  Nenhuma opção encontrada nas opções atuais. Digite outro termo acima e clique em “Pesquisar geral” para buscar na tabela inteira.
                </div>
              )}

              {opcoesFiltradas.map((opcao) => (
                <div
                  key={`${opcao.index}-${opcao.produto}`}
                  className="bg-slate-950 border border-slate-800 rounded-2xl p-4 flex items-start justify-between gap-4"
                >
                  <div>
                    <h3 className="font-bold text-lg">{opcao.index + 1}. {opcao.produto}</h3>

                    <p className="text-sm text-slate-400 mt-1">
                      Código: {opcao.cod || '-'} | Vendido por: {opcao.vend_por || '-'}
                    </p>

                    <div className="flex flex-wrap gap-2 mt-3">
                      {opcao.precos.map((preco) => (
                        <span
                          key={`${opcao.produto}-${preco.label}`}
                          className="bg-slate-800 border border-slate-700 px-3 py-1 rounded-lg text-sm"
                        >
                          {preco.label}: {preco.valor}
                        </span>
                      ))}
                    </div>
                  </div>

                  <button
                    onClick={() => escolherProduto(opcao.produto)}
                    className="bg-blue-600 hover:bg-blue-700 px-5 py-3 rounded-xl font-semibold whitespace-nowrap"
                  >
                    Escolher
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
