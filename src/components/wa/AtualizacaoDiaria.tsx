import { useRef, useState } from "react";
import { ORGAOS, montarOrgao, orgaoNoFormato } from "@/lib/wa/orgaos";
import { toast } from "sonner";
import { CheckCircle2, FileSpreadsheet, Loader2, TriangleAlert } from "lucide-react";
import * as XLSX from "xlsx";
import { supabase } from "@/integrations/supabase/client";
import { chamar } from "@/lib/wa/config-api";
import { recarregar } from "@/lib/wa/store";
import {
  ehBigdata,
  ehCanaisDigitais,
  lerBigdata,
  lerPlanilha,
  montarPrevia,
  type AvaliacaoBanco,
  type ExecucaoBanco,
  type Previa,
  type ResultadoPlanilha,
  type ResultadoWord,
  type ServicoBanco,
} from "@/lib/wa/importacao";
import { fmtData, fmtNum } from "@/lib/wa/calc";

const botao =
  "inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50";

async function lerTudo<T>(consulta: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const todos: T[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await consulta(i, i + 999);
    if (error) throw new Error(error.message);
    todos.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  return todos;
}

interface Entrada {
  w: ResultadoWord;
  p: ResultadoPlanilha;
  servicos: ServicoBanco[];
  execucoes: ExecucaoBanco[];
  existentes: AvaliacaoBanco[];
}

export function AtualizacaoDiaria() {
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [lendo, setLendo] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [substituir, setSubstituir] = useState<Record<string, boolean>>({});
  const [criar, setCriar] = useState<Record<string, boolean>>({});
  const [concluido, setConcluido] = useState<Record<string, number> | null>(null);
  const [vinculos, setVinculos] = useState<Record<string, string>>({});
  // Órgão de cada serviço novo a cadastrar (obrigatório); "outro" libera o campo de texto
  const [orgaosNovos, setOrgaosNovos] = useState<Record<string, string>>({});
  const [outroOrgao, setOutroOrgao] = useState<Record<string, boolean>>({});
  const [outroNome, setOutroNome] = useState<Record<string, string>>({});
  const [outroSigla, setOutroSigla] = useState<Record<string, string>>({});
  const entrada = useRef<Entrada | null>(null);

  // "Outro órgão": nome e sigla separados; só vale (e só é gravado) no formato "Nome (SIGLA)"
  function atualizarOutro(chave: string, nome: string, sigla: string) {
    setOutroNome((p) => ({ ...p, [chave]: nome }));
    setOutroSigla((p) => ({ ...p, [chave]: sigla }));
    setOrgaosNovos((p) => ({ ...p, [chave]: montarOrgao(nome, sigla).valor }));
  }

  function aplicar(pr: Previa) {
    setPrevia(pr);
    // valor novo maior que o do banco = dia ainda em andamento; já vem marcado para substituir
    setSubstituir(
      Object.fromEntries(
        pr.execucoes.filter((e) => e.situacao === "diferente" && e.atual !== null && e.quantidade > e.atual).map((e) => [`${e.data}|${e.servicoId}`, true]),
      ),
    );
    setCriar(Object.fromEntries(pr.novosServicos.map((n) => [n.chave, true])));
  }

  /** Troca a decisão de um nome do Word: usar o serviço existente (id) ou cadastrar como novo (null). */
  function decidirVinculo(chave: string, id: string | null) {
    const ent = entrada.current;
    if (!ent) return;
    const vinc = { ...vinculos };
    if (id) vinc[chave] = id;
    else delete vinc[chave];
    setVinculos(vinc);
    aplicar(montarPrevia(ent.w, ent.p, ent.servicos, ent.execucoes, ent.existentes, vinc));
  }

  async function ler() {
    if (arquivos.length === 0) return;
    setLendo(true);
    setPrevia(null);
    setConcluido(null);
    try {
      // Reconhece cada planilha pelo conteúdo (a ordem de envio não importa)
      let bigdata: unknown[][] | null = null;
      let canais: unknown[][] | null = null;
      for (const f of arquivos) {
        const wb = XLSX.read(await f.arrayBuffer(), { type: "array" });
        const linhas = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null });
        if (ehBigdata(linhas)) bigdata = linhas;
        else if (ehCanaisDigitais(linhas)) {
          canais = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: null });
        } else throw new Error(`Não reconheci o conteúdo de "${f.name}". Envie o Bigdata e o Canais Digitais.`);
      }
      if (!bigdata) throw new Error("Falta o Bigdata (quantitativos por serviço).");
      if (!canais) throw new Error("Falta a planilha Canais Digitais (avaliações).");
      const w = lerBigdata(bigdata);
      const p = lerPlanilha(canais);

      const servicosBrutos = await lerTudo<{ id: string; nome: string; id_externo: string | null; ordem: number; inicio_monitoramento: string; situacao: string }>(
        (a, b) =>
          supabase.from("servicos").select("id,nome,id_externo,ordem,inicio_monitoramento,situacao").order("ordem").range(a, b),
      );
      const servicos: ServicoBanco[] = servicosBrutos.map((s) => ({
        id: s.id,
        nome: s.nome,
        id_externo: s.id_externo,
        ordem: s.ordem,
        inicio: s.inicio_monitoramento,
        situacao: s.situacao,
      }));
      const datas = w.datas.length ? w.datas : [...new Set(p.avaliacoes.map((x) => x.data))];
      const execucoes = datas.length
        ? await lerTudo<ExecucaoBanco>((a, b) =>
            supabase.from("execucoes_diarias").select("data,servico_id,quantidade").in("data", datas).order("id").range(a, b),
          )
        : [];
      const existentes = datas.length
        ? await lerTudo<AvaliacaoBanco>((a, b) =>
            supabase
              .from("avaliacoes")
              .select("id_resposta,data,servico,nota_canal,nota_servico,comentario,canal_melhorar,canal_porque,canal_gostou,servico_melhorar,servico_porque,servico_gostou")
              .in("data", datas)
              .order("id")
              .range(a, b),
          )
        : [];

      const ent: Entrada = { w, p, servicos, execucoes, existentes };
      entrada.current = ent;
      // Primeira passada: descobre os serviços novos e, para cada um, o serviço parecido já cadastrado
      const inicial = montarPrevia(w, p, servicos, execucoes, existentes);
      // Nome parecido com um serviço existente já vem vinculado a ele (dá para trocar para "cadastrar novo")
      const vinc = Object.fromEntries(inicial.novosServicos.filter((n) => n.parecido).map((n) => [n.chave, n.parecido!.id]));
      setVinculos(vinc);
      aplicar(montarPrevia(w, p, servicos, execucoes, existentes, vinc));
    } catch (e) {
      toast.error("Não foi possível ler os arquivos: " + (e instanceof Error ? e.message : "erro"));
    } finally {
      setLendo(false);
    }
  }

  async function confirmar() {
    if (!previa) return;
    const semOrgao = previa.novosServicos.filter((n) => criar[n.chave] && !orgaoNoFormato(orgaosNovos[n.chave] ?? ""));
    if (semOrgao.length) {
      toast.error(`Escolha o órgão (ou informe nome e sigla) de: ${semOrgao.map((n) => n.nome).join("; ")}.`);
      return;
    }
    setGravando(true);
    try {
      const novosAtivos = previa.novosServicos.filter((n) => criar[n.chave]);
      const idsNovos = new Set(previa.novosServicos.map((n) => n.id));
      const idsCriados = new Set(novosAtivos.map((n) => n.id));
      const execucoes = previa.execucoes
        .filter((e) => (idsNovos.has(e.servicoId) ? idsCriados.has(e.servicoId) : true))
        .filter((e) => e.situacao === "nova" || (e.situacao === "diferente" && substituir[`${e.data}|${e.servicoId}`]))
        .map((e) => ({ data: e.data, servico_id: e.servicoId, quantidade: e.quantidade, origem: "planilha" }));
      const nomesCriados = new Set(novosAtivos.map((n) => n.nome));
      const novosNomes = new Set(previa.novosServicos.map((n) => n.nome));
      const avaliacoes = previa.avaliacoes
        .filter((a) => (novosNomes.has(a.servico) ? nomesCriados.has(a.servico) : true))
        .map((a) => ({
          id_resposta: a.id_resposta,
          data: a.data,
          servico: a.servico,
          servico_original: a.servico_original,
          canal: a.canal,
          nota_canal: a.nota_canal,
          nota_servico: a.nota_servico,
          canal_melhorar: a.canal_melhorar,
          canal_porque: a.canal_porque,
          canal_gostou: a.canal_gostou,
          servico_melhorar: a.servico_melhorar,
          servico_porque: a.servico_porque,
          servico_gostou: a.servico_gostou,
          comentario: a.comentario,
          sentimento: a.sentimento,
        }));
      const r = await chamar<{ resultado: Record<string, number> }>("importar", {
        payload: {
          arquivo: arquivos.map((f) => f.name).join(" + "),
          substituir: true,
          novos_servicos: novosAtivos.map((n) => ({
            id: n.id,
            nome: n.nome,
            nome_reduzido: n.nome,
            orgao: (orgaosNovos[n.chave] ?? "").trim(),
            inicio_monitoramento: n.inicio,
            id_externo: n.id_externo,
          })),
          execucoes,
          avaliacoes,
          dias: previa.datas.map((data) => ({ data, execucoes_status: "ok", avaliacoes_status: "ok" })),
        },
      });
      setConcluido(r.resultado);
      setPrevia(null);
      toast.success("Atualização gravada.");
      await recarregar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao gravar.");
    } finally {
      setGravando(false);
    }
  }

  const resumo = previa?.resumoAvaliacoes;

  return (
    <section className="rounded-md border bg-card p-5">
      <h3 className="text-lg font-semibold">Atualização diária</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Envie as duas planilhas exportadas: o <strong>Bigdata</strong> (atendimentos por serviço, de um único dia) e os{" "}
        <strong>Canais Digitais</strong> (avaliações). O painel reconhece cada uma pelo conteúdo e usa só o que precisa.
        Nada é gravado antes da sua confirmação, e o que já existe não é duplicado.
      </p>

      <label className="mt-4 flex cursor-pointer items-center gap-3 rounded-md border border-dashed p-4 text-sm hover:bg-accent">
        <FileSpreadsheet className="h-6 w-6 shrink-0 text-[var(--ring)]" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">Selecionar e Anexar as duas Planilhas de uma vez</span>
          <span className="block truncate text-muted-foreground">
            {arquivos.length ? arquivos.map((f) => f.name).join("  ·  ") : "Escolher arquivos"}
          </span>
        </span>
        <input
          type="file"
          multiple
          accept=".xlsx,.xls"
          className="sr-only"
          onChange={(e) => setArquivos(Array.from(e.target.files ?? []))}
        />
      </label>
      <button className={`${botao} mt-4`} disabled={arquivos.length < 2 || lendo} onClick={() => void ler()}>
        {lendo && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />} Ler e conferir
      </button>

      {concluido && (
        <div className="mt-5 flex gap-3 rounded-md border border-[var(--sent-pos)] bg-[var(--sent-pos-soft)] p-4 text-sm">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--sent-pos)]" aria-hidden="true" />
          <p>
            Gravado: {fmtNum(concluido.execucoes_novas ?? 0)} execuções novas
            {concluido.execucoes_atualizadas ? `, ${fmtNum(concluido.execucoes_atualizadas)} atualizadas` : ""} e{" "}
            {fmtNum(concluido.avaliacoes_novas ?? 0)} avaliações novas
            {concluido.avaliacoes_ignoradas ? ` (${concluido.avaliacoes_ignoradas} já existiam)` : ""}. Os gráficos já foram atualizados.
          </p>
        </div>
      )}

      {previa && resumo && (
        <div className="mt-6 space-y-5">
          {previa.avisos.length > 0 && (
            <ul className="space-y-1 rounded-md border border-[var(--ring)] bg-[var(--sent-neu-soft)] p-3 text-sm">
              {previa.avisos.map((a) => (
                <li key={a} className="flex gap-2">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {a}
                </li>
              ))}
            </ul>
          )}

          <div>
            <h4 className="text-sm font-semibold uppercase tracking-wide">Atendimentos do WhatsApp (Bigdata)</h4>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Data</th>
                    <th className="py-2 pr-3 font-medium">Serviço</th>
                    <th className="py-2 pr-3 text-right font-medium">Quantidade</th>
                    <th className="py-2 pr-3 text-right font-medium">No banco</th>
                    <th className="py-2 font-medium">Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {previa.execucoes.map((e) => {
                    const chave = `${e.data}|${e.servicoId}`;
                    return (
                      <tr key={chave} className="border-b last:border-0">
                        <td className="py-2 pr-3">{fmtData(e.data)}</td>
                        <td className="py-2 pr-3">{e.nomeWord}{e.implicito && <span className="ml-2 text-xs text-muted-foreground">(sem registro no Bigdata: 0)</span>}</td>
                        <td className="py-2 pr-3 text-right">{fmtNum(e.quantidade)}</td>
                        <td className="py-2 pr-3 text-right">{e.atual === null ? "—" : fmtNum(e.atual)}</td>
                        <td className="py-2">
                          {e.situacao === "nova" && <span className="text-[var(--sent-pos)]">Nova</span>}
                          {e.situacao === "igual" && <span className="text-muted-foreground">Já lançado (igual)</span>}
                          {e.situacao === "diferente" && (
                            <label className="flex items-center gap-2 text-[var(--sent-neg)]">
                              <input
                                type="checkbox"
                                checked={!!substituir[chave]}
                                onChange={(ev) => setSubstituir({ ...substituir, [chave]: ev.target.checked })}
                              />
                              Valor diferente: substituir
                            </label>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {previa.vinculados.length > 0 && (
            <div className="rounded-md border border-[var(--ring)] bg-[var(--sent-neu-soft)] p-3 text-sm">
              <p className="font-medium">Nomes parecidos com serviços já cadastrados</p>
              <p className="text-xs text-muted-foreground">
                Estes nomes do Word não existem exatamente iguais no banco; foram somados ao serviço parecido, sem criar um novo.
              </p>
              {previa.vinculados.map((v) => (
                <div key={v.chave} className="mt-2 flex flex-wrap items-center gap-2">
                  <span>
                    “{v.nome}” → <strong>{v.servico.nome}</strong>
                  </span>
                  <button type="button" className="rounded border px-2 py-0.5 text-xs hover:bg-accent" onClick={() => decidirVinculo(v.chave, null)}>
                    São serviços diferentes: cadastrar novo
                  </button>
                </div>
              ))}
            </div>
          )}

          {previa.novosServicos.length > 0 && (
            <div className="rounded-md border p-3 text-sm">
              <p className="font-medium">Serviços novos encontrados no Word</p>
              {previa.novosServicos.map((n) => (
                <div key={n.chave} className="mt-2">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={!!criar[n.chave]} onChange={(e) => setCriar({ ...criar, [n.chave]: e.target.checked })} />
                    Cadastrar “{n.nome}” a partir de {fmtData(n.inicio)}
                    {n.id_externo ? ` (ID ${n.id_externo})` : ""}
                  </label>
                  {criar[n.chave] && (
                    <div className="ml-6 mt-1 flex flex-wrap items-center gap-2 text-xs">
                      <label htmlFor={`org-${n.chave}`}>Órgão responsável (obrigatório):</label>
                      <select
                        id={`org-${n.chave}`}
                        className="rounded border border-input bg-card px-2 py-1"
                        value={outroOrgao[n.chave] ? "__outro" : (orgaosNovos[n.chave] ?? "")}
                        onChange={(e) => {
                          const v = e.target.value;
                          setOutroOrgao({ ...outroOrgao, [n.chave]: v === "__outro" });
                          setOrgaosNovos({ ...orgaosNovos, [n.chave]: v === "__outro" ? "" : v });
                        }}
                      >
                        <option value="">Escolha o órgão…</option>
                        {ORGAOS.map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                        <option value="__outro">Outro órgão (digitar)…</option>
                      </select>
                      {outroOrgao[n.chave] && (
                        <>
                          <input
                            className="min-w-64 rounded border border-input bg-card px-2 py-1"
                            placeholder="Nome por extenso (sem a sigla)"
                            aria-label="Nome do órgão por extenso"
                            value={outroNome[n.chave] ?? ""}
                            onChange={(e) => atualizarOutro(n.chave, e.target.value, outroSigla[n.chave] ?? "")}
                          />
                          <input
                            className="w-28 rounded border border-input bg-card px-2 py-1 uppercase"
                            placeholder="SIGLA"
                            aria-label="Sigla do órgão"
                            maxLength={15}
                            value={outroSigla[n.chave] ?? ""}
                            onChange={(e) => atualizarOutro(n.chave, outroNome[n.chave] ?? "", e.target.value)}
                          />
                          <span className="basis-full text-muted-foreground">
                            {orgaosNovos[n.chave]
                              ? `Será gravado como: ${orgaosNovos[n.chave]}`
                              : "Preencha nome e sigla separados, por exemplo: Secretaria de Estado da Saúde + SES."}
                          </span>
                        </>
                      )}
                    </div>
                  )}
                  {n.parecido && (
                    <p className="ml-6 mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--sent-neg)]">
                      <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" /> Parece o mesmo serviço que “{n.parecido.nome}”.
                      <button
                        type="button"
                        className="rounded border px-2 py-0.5 hover:bg-accent"
                        onClick={() => decidirVinculo(n.chave, n.parecido!.id)}
                      >
                        Usar o existente
                      </button>
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          <div>
            <h4 className="text-sm font-semibold uppercase tracking-wide">Avaliações (planilha)</h4>
            <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              <Linha rotulo="Linhas na planilha" valor={resumo.lidas} />
              <Linha rotulo="Outros canais (descartadas)" valor={resumo.descartes.naoWhatsapp} />
              <Linha rotulo="Sem nota do serviço (descartadas)" valor={resumo.descartes.semNotaServico} />
              <Linha rotulo="Sem nome do serviço (descartadas)" valor={resumo.descartes.semServico} />
              <Linha rotulo="Já existentes no banco" valor={resumo.jaExistentes} />
              <Linha rotulo="Serviço fora do monitoramento" valor={resumo.servicoNaoMonitorado} />
              <Linha rotulo="Novas avaliações a gravar" valor={resumo.novas} destaque />
              <Linha rotulo="Comentários válidos" valor={resumo.comentarios} />
              <Linha rotulo="Comentários de teste (excluídos)" valor={resumo.testes} />
              <Linha
                rotulo="Sentimento"
                texto={`${resumo.sentimentos.positivo} positivos · ${resumo.sentimentos.neutro} neutros · ${resumo.sentimentos.negativo} negativos`}
              />
            </dl>
            <p className="mt-2 text-xs text-muted-foreground">
              O sentimento é classificado automaticamente pelas regras do painel.
            </p>
          </div>

          <button className={botao} disabled={gravando} onClick={() => void confirmar()}>
            {gravando && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />} Confirmar e gravar
          </button>
        </div>
      )}
    </section>
  );
}

function Linha({ rotulo, valor, texto, destaque }: { rotulo: string; valor?: number; texto?: string; destaque?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 border-b py-1 ${destaque ? "font-semibold" : ""}`}>
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd>{texto ?? fmtNum(valor ?? 0)}</dd>
    </div>
  );
}
