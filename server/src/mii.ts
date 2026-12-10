/**
 * Consulta ao SAP MII Illuminator.
 * Equivalente TypeScript/Node do api_mii.py, embutido no qualityteam.
 */

import { loadConfig, type MiiConfig } from "./miiConfig.js";

export interface LoteResult {
  lote: string;
  maquina: string;
  produto: string;
  descricao: string;
  ordem: string;
  status: string;
  movimento: string;
  movimento_erro?: string;
  qtd: string;
  uom: string;
  erro?: string;
}

function txt(xml: string, tag: string): string {
  const m = xml.match(new RegExp(`<(?:[\\w.-]+:)?${tag}(?=[\\s>])[^>]*>([^<]*)<\\/(?:[\\w.-]+:)?${tag}>`, "i"));
  return m ? m[1].trim() : "";
}

function linhasMii(xml: string): string[] {
  return [...xml.matchAll(/<(?:[\w.-]+:)?Row\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?Row>/gi)]
    .map((match) => match[1]);
}

async function consultarXml(cfg: MiiConfig, params: URLSearchParams): Promise<string> {
  const credenciais = Buffer.from(`${cfg.user}:${cfg.pass}`).toString("base64");
  const response = await fetch(`${cfg.host}/XMII/Illuminator?${params}`, {
    headers: { Authorization: `Basic ${credenciais}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`SAP MII retornou HTTP ${response.status}`);
  return response.text();
}

async function consultarMovimento(cfg: MiiConfig, lote: string): Promise<string> {
  const xml = await consultarXml(cfg, new URLSearchParams({
    QueryTemplate: "Defaults/XacuteQuery",
    Transaction: "AmcorMII/Reports/PlantDBLibraries/trxInvLotHistory",
    OutputParameter: "OutputXML",
    RowCount: "100000",
    Plant: cfg.plant,
    LotNumber: lote,
    "content-type": "text/xml",
  }));
  if (/<(?:[\w.-]+:)?FatalError\b/i.test(xml) || !/<(?:[\w.-]+:)?Rowsets?\b/i.test(xml)) {
    throw new Error("SAP MII não devolveu o histórico do lote.");
  }
  const requestedLot = lote.toLowerCase();
  for (const row of linhasMii(xml).reverse()) {
    const campo = txt(row, "FIELD1");
    if (txt(row, "LOTNO").toLowerCase() === requestedLot && /^[0-9]{3}$/.test(campo)) {
      return campo;
    }
  }
  return "";
}

export async function consultarLote(lote: string): Promise<LoteResult> {
  const cfg = loadConfig();

  if (!cfg.user || !cfg.pass) {
    return { lote, maquina: "", produto: "", descricao: "", ordem: "", status: "", movimento: "", qtd: "", uom: "", erro: "Credenciais MII não configuradas. Acesse /mii para configurar." };
  }

  const params = new URLSearchParams({
    QueryTemplate: cfg.query,
    "Param.1": cfg.plant,
    "Param.2": lote,
    "Content-Type": "text/xml",
    Server: cfg.server,
  });

  let xmlText: string;
  try {
    xmlText = await consultarXml(cfg, params);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return { lote, maquina: "", produto: "", descricao: "", ordem: "", status: "", movimento: "", qtd: "", uom: "", erro: `Falha na conexão: ${msg}` };
  }

  // Verificar erro fatal do MII
  const fatalMatch = xmlText.match(/<FatalError[^>]*>([\s\S]*?)<\/FatalError>/i);
  if (fatalMatch) {
    return { lote, maquina: "", produto: "", descricao: "", ordem: "", status: "", movimento: "", qtd: "", uom: "", erro: fatalMatch[1].trim() };
  }

  const rows = linhasMii(xmlText);
  const requestedLot = lote.trim().toLowerCase();
  const row = rows.filter((candidate) => txt(candidate, "LOTNO").toLowerCase() === requestedLot).at(-1)
    ?? (rows.length === 1 && !txt(rows[0], "LOTNO") ? rows[0] : undefined);
  if (row === undefined) {
    return { lote, maquina: "", produto: "", descricao: "", ordem: "", status: "", movimento: "", qtd: "", uom: "", erro: "Lote não encontrado" };
  }

  const loteEncontrado = txt(row, "LOTNO") || lote;
  let movimento = "";
  let movimentoErro: string | undefined;
  try {
    movimento = await consultarMovimento(cfg, loteEncontrado);
  } catch {
    movimentoErro = "Não foi possível consultar o histórico do lote no SAP MII.";
  }

  return {
    lote:      loteEncontrado,
    maquina:   txt(row, "WRKCTR"),
    produto:   txt(row, "PRODNO"),
    descricao: txt(row, "DESCRPT1"),
    ordem:     txt(row, "PLONO"),
    status:    txt(row, "LOTSTAT"),
    movimento,
    ...(movimentoErro ? { movimento_erro: movimentoErro } : {}),
    qtd:       txt(row, "ACTQTY"),
    uom:       txt(row, "ACTUOM"),
  };
}

export async function consultarLotes(lotes: string[]): Promise<LoteResult[]> {
  // Processa em paralelo com limite de 10 simultâneos para não sobrecarregar o MII
  const BATCH = 10;
  const results: LoteResult[] = [];
  for (let i = 0; i < lotes.length; i += BATCH) {
    const chunk = lotes.slice(i, i + BATCH);
    const chunkResults = await Promise.all(chunk.map(consultarLote));
    results.push(...chunkResults);
  }
  return results;
}
