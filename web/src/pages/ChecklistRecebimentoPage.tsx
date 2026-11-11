import { useState, FormEvent } from "react";

type StatusItem = "C" | "NC" | "NA" | "";

interface AvaliacaoItem {
  label: string;
  value: StatusItem;
}

const VEICULO_ITEMS: string[] = [
  "Altura do veículo é adequada para a carga?",
  "O lote físico confere com os dados descritos no laudo de análise?",
  "O caminhão está com a parte interna limpa, livre de pó, poeira, vestígios de pragas e resíduos de cargas anteriores?",
  "O caminhão está sem furos, frestas, goteiras ou pontos de umidade internamente?",
  "Há transportes de cargas mistas? Se sim descrever a carga mista no campo de observações.",
  "O caminhão está livre de odores fortes ou estranhos?",
  "O caminhão está em bom estado de conservação?",
];

const PRODUTO_ITEMS: string[] = [
  "Laudo do produto em anexo?",
  "A carga está sem sinais de infestação por pragas ou sinais visíveis de ocorrência destes?",
  "A carga está sem avarias?",
  "O veículo transportado junto com material contaminado/contaminante?",
  "Possui avaria? Se sim, informar quantidade no campo Observação.",
  "Os produtos estão adequadamente paletizados e colocados dentro do veículo?",
];

const POWER_AUTOMATE_URL = import.meta.env.VITE_CHECKLIST_RECEBIMENTO_WEBHOOK ?? "";

function StatusRadio({
  name,
  value,
  onChange,
}: {
  name: string;
  value: StatusItem;
  onChange: (v: StatusItem) => void;
}) {
  return (
    <div className="cr-radio-group">
      {(["C", "NC", "NA"] as StatusItem[]).map((opt) => (
        <label key={opt} className={`cr-radio-label ${value === opt ? "cr-radio-selected" : ""}`}>
          <input
            type="radio"
            name={name}
            value={opt}
            checked={value === opt}
            onChange={() => onChange(opt)}
          />
          {opt}
        </label>
      ))}
    </div>
  );
}

function AvaliacaoSection({
  title,
  items,
  onChange,
}: {
  title: string;
  items: AvaliacaoItem[];
  onChange: (index: number, value: StatusItem) => void;
}) {
  return (
    <div className="cr-section">
      <div className="cr-section-header">{title}</div>
      {items.map((item, i) => (
        <div key={i} className="cr-avaliacao-row">
          <span className="cr-avaliacao-label">{item.label}</span>
          <StatusRadio
            name={`${title}-${i}`}
            value={item.value}
            onChange={(v) => onChange(i, v)}
          />
        </div>
      ))}
    </div>
  );
}

export default function ChecklistRecebimentoPage() {
  const today = new Date().toISOString().slice(0, 10);

  // Cabeçalho
  const [tipo, setTipo] = useState<"materia-prima" | "embalagem">("materia-prima");
  const [dataRecebimento, setDataRecebimento] = useState(today);

  // Dados do produto
  const [produto, setProduto] = useState("");
  const [fabricante, setFabricante] = useState("");
  const [fornecedor, setFornecedor] = useState("");
  const [transportadora, setTransportadora] = useState("");
  const [notaFiscal, setNotaFiscal] = useState("");
  const [quantidade, setQuantidade] = useState("");
  const [lote, setLote] = useState("");
  const [dataFabricacao, setDataFabricacao] = useState("");
  const [dataValidade, setDataValidade] = useState("");

  // Avaliação veículo
  const [veiculoItems, setVeiculoItems] = useState<AvaliacaoItem[]>(
    VEICULO_ITEMS.map((label) => ({ label, value: "" }))
  );

  // Avaliação produto
  const [produtoItems, setProdutoItems] = useState<AvaliacaoItem[]>(
    PRODUTO_ITEMS.map((label) => ({ label, value: "" }))
  );

  // Conclusão
  const [dataConclusao, setDataConclusao] = useState(today);
  const [liberado, setLiberado] = useState<"sim" | "nao" | "">("");
  const [motivo, setMotivo] = useState("");
  const [observacao, setObservacao] = useState("");

  // UI state
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  function updateVeiculo(index: number, value: StatusItem) {
    setVeiculoItems((prev) => prev.map((item, i) => (i === index ? { ...item, value } : item)));
  }

  function updateProduto(index: number, value: StatusItem) {
    setProdutoItems((prev) => prev.map((item, i) => (i === index ? { ...item, value } : item)));
  }

  function resetForm() {
    setTipo("materia-prima");
    setDataRecebimento(today);
    setProduto(""); setFabricante(""); setFornecedor(""); setTransportadora("");
    setNotaFiscal(""); setQuantidade(""); setLote(""); setDataFabricacao(""); setDataValidade("");
    setVeiculoItems(VEICULO_ITEMS.map((label) => ({ label, value: "" })));
    setProdutoItems(PRODUTO_ITEMS.map((label) => ({ label, value: "" })));
    setDataConclusao(today);
    setLiberado("");
    setMotivo("");
    setObservacao("");
    setSubmitted(false);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");

    // Validação básica
    const allVeiculo = veiculoItems.every((i) => i.value !== "");
    const allProduto = produtoItems.every((i) => i.value !== "");
    if (!produto || !lote || !notaFiscal) {
      setError("Preencha pelo menos Produto, Lote e Nota Fiscal.");
      return;
    }
    if (!allVeiculo || !allProduto) {
      setError("Marque C, NC ou NA em todos os itens de avaliação.");
      return;
    }
    if (!liberado) {
      setError("Informe se o produto foi liberado.");
      return;
    }

    const payload = {
      tipo: tipo === "materia-prima" ? "Matéria-Prima" : "Embalagem",
      dataRecebimento,
      produto,
      fabricante,
      fornecedor,
      transportadora,
      notaFiscal,
      quantidade,
      lote,
      dataFabricacao,
      dataValidade,
      avaliacaoVeiculo: veiculoItems.map((i) => ({ item: i.label, status: i.value })),
      avaliacaoProduto: produtoItems.map((i) => ({ item: i.label, status: i.value })),
      dataConclusao,
      produtoLiberado: liberado === "sim" ? "SIM" : "NÃO",
      motivoBloqueio: liberado === "nao" ? motivo : "",
      observacao,
      timestamp: new Date().toISOString(),
    };

    if (!POWER_AUTOMATE_URL) {
      // Dev mode: log e simula sucesso
      console.log("[Checklist Recebimento] payload:", payload);
      setSubmitted(true);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(POWER_AUTOMATE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setSubmitted(true);
    } catch (err: unknown) {
      setError(`Erro ao enviar: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="cr-success">
        <div className="cr-success-icon">✓</div>
        <h2>Checklist enviado!</h2>
        <p>Os dados foram registrados no SharePoint.</p>
        <button className="cr-btn-primary" onClick={resetForm}>
          Novo checklist
        </button>
      </div>
    );
  }

  return (
    <div className="cr-page">
      <div className="cr-header">
        <div>
          <h2 className="cr-title">Check List de Recebimento</h2>
          <p className="cr-subtitle">BS-154-BR-473 — Matérias-Primas e Embalagens</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="cr-form">
        {/* Tipo */}
        <div className="cr-section">
          <div className="cr-section-header">Tipo</div>
          <div className="cr-tipo-row">
            <label className={`cr-tipo-btn ${tipo === "materia-prima" ? "cr-tipo-selected" : ""}`}>
              <input
                type="radio"
                name="tipo"
                value="materia-prima"
                checked={tipo === "materia-prima"}
                onChange={() => setTipo("materia-prima")}
              />
              Matéria-Prima
            </label>
            <label className={`cr-tipo-btn ${tipo === "embalagem" ? "cr-tipo-selected" : ""}`}>
              <input
                type="radio"
                name="tipo"
                value="embalagem"
                checked={tipo === "embalagem"}
                onChange={() => setTipo("embalagem")}
              />
              Embalagem
            </label>
          </div>
        </div>

        {/* Dados do produto */}
        <div className="cr-section">
          <div className="cr-section-header">Dados do Produto</div>
          <div className="cr-grid-2">
            <div className="cr-field">
              <label>Data de Recebimento *</label>
              <input type="date" value={dataRecebimento} onChange={(e) => setDataRecebimento(e.target.value)} required />
            </div>
            <div className="cr-field">
              <label>Produto *</label>
              <input type="text" value={produto} onChange={(e) => setProduto(e.target.value)} placeholder="Nome do produto" required />
            </div>
            <div className="cr-field">
              <label>Fabricante</label>
              <input type="text" value={fabricante} onChange={(e) => setFabricante(e.target.value)} placeholder="Fabricante" />
            </div>
            <div className="cr-field">
              <label>Fornecedor / Distribuidor</label>
              <input type="text" value={fornecedor} onChange={(e) => setFornecedor(e.target.value)} placeholder="Fornecedor" />
            </div>
            <div className="cr-field">
              <label>Transportadora</label>
              <input type="text" value={transportadora} onChange={(e) => setTransportadora(e.target.value)} placeholder="Transportadora" />
            </div>
            <div className="cr-field">
              <label>Nota Fiscal Nº *</label>
              <input type="text" value={notaFiscal} onChange={(e) => setNotaFiscal(e.target.value)} placeholder="Nº NF" required />
            </div>
            <div className="cr-field">
              <label>Quantidade recebida</label>
              <input type="text" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} placeholder="Ex: 3330 kg" />
            </div>
            <div className="cr-field">
              <label>Lote *</label>
              <input type="text" value={lote} onChange={(e) => setLote(e.target.value)} placeholder="Nº do lote" required />
            </div>
            <div className="cr-field">
              <label>Data de Fabricação</label>
              <input type="date" value={dataFabricacao} onChange={(e) => setDataFabricacao(e.target.value)} />
            </div>
            <div className="cr-field">
              <label>Data de Validade</label>
              <input type="date" value={dataValidade} onChange={(e) => setDataValidade(e.target.value)} />
            </div>
          </div>
        </div>

        {/* Avaliação Veículo */}
        <AvaliacaoSection
          title="Avaliação Veículo"
          items={veiculoItems}
          onChange={updateVeiculo}
        />

        {/* Avaliação Produto */}
        <AvaliacaoSection
          title="Avaliação Produto"
          items={produtoItems}
          onChange={updateProduto}
        />

        {/* Conclusão */}
        <div className="cr-section">
          <div className="cr-section-header">Conclusão</div>
          <div className="cr-grid-2">
            <div className="cr-field">
              <label>Data</label>
              <input type="date" value={dataConclusao} onChange={(e) => setDataConclusao(e.target.value)} />
            </div>
            <div className="cr-field">
              <label>Produto liberado? *</label>
              <div className="cr-radio-group">
                <label className={`cr-radio-label ${liberado === "sim" ? "cr-radio-selected cr-radio-green" : ""}`}>
                  <input type="radio" name="liberado" value="sim" checked={liberado === "sim"} onChange={() => setLiberado("sim")} />
                  SIM
                </label>
                <label className={`cr-radio-label ${liberado === "nao" ? "cr-radio-selected cr-radio-red" : ""}`}>
                  <input type="radio" name="liberado" value="nao" checked={liberado === "nao"} onChange={() => setLiberado("nao")} />
                  NÃO
                </label>
              </div>
            </div>
          </div>
          {liberado === "nao" && (
            <div className="cr-field" style={{ marginTop: 12 }}>
              <label>Se NÃO, qual o motivo?</label>
              <textarea
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                rows={3}
                placeholder="Descreva o motivo do bloqueio..."
              />
            </div>
          )}
        </div>

        {/* Observação */}
        <div className="cr-section">
          <div className="cr-section-header">Observação</div>
          <div className="cr-field">
            <textarea
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              rows={4}
              placeholder="Observações gerais, carga mista, avarias, etc."
            />
          </div>
        </div>

        {error && <div className="cr-error">{error}</div>}

        <div className="cr-actions">
          <button type="submit" className="cr-btn-primary" disabled={submitting}>
            {submitting ? "Enviando..." : "Enviar Checklist"}
          </button>
        </div>
      </form>
    </div>
  );
}
