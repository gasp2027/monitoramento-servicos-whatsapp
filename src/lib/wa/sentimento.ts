import type { Sentimento } from "./avaliacoes";

/**
 * Classificação contextual de sentimento dos comentários (canal WhatsApp).
 *
 * Ordem de decisão:
 * 1. elogio/satisfação clara -> positivo
 * 2. insatisfação/crítica clara ao serviço ou canal -> negativo
 * 3. relato, dúvida, expectativa -> neutro
 * 4. positivo e negativo com peso semelhante -> neutro
 * 5. dúvida real -> neutro
 *
 * Observações:
 * - conteúdo negativo da manifestação (denúncia, problema relatado) não torna
 *   o comentário negativo; o alvo precisa ser o atendimento/canal/serviço;
 * - crítica dirigida a outro canal (app, site, presencial) com elogio ao
 *   WhatsApp = positivo;
 * - expectativa futura não anula um elogio.
 */

/** Expressões positivas (regex, já normalizadas sem acento). */
const POSITIVOS: RegExp[] = [
  /\bparabens\b/, /\botim[oa]s?\b/, /\bexcelente\b/, /\bexcelencia\b/,
  /\bmuito bo[am]\b/, /\bbo[am]\b(?! dia| tarde| noite)/, /\bmelhor\b/,
  /\brapid[oa]s?\b/, /\brapidez\b/, /\bagil\b/, /\bagilidade\b/,
  /\bpratic[oa]s?\b/, /\bpraticidade\b/, /\bfacil\b/, /\bfacilidade\b/,
  /\bfacilit/, /\bsimples\b/, /\bsimplicidade\b/, /\bsem burocracia\b/,
  /\beficien/, /\bobrigad[ao]?\b/, /\bagradec/, /\bagradeç/, /\bgratid/,
  /\bamei\b/, /\badorei\b/, /\bgostei\b/, /\bsatisfeit[oa]\b/, /\bsatisfator/,
  /\bsatisfacao\b/, /\bperfeit[oa]\b/, /\bmaravilh/, /\bnota 10\b/,
  /\batencios/, /\bprestativ/, /\bresolvi\b/, /\bresolveu\b/, /\bresolvid[oa]\b/,
  /\bconsegui\b/, /\bfuncionou\b/, /\brecomendo\b/, /\bsucesso\b/,
  /\btranquil[oa]\b/, /\bfeliz\b/, /\bacolh/, /\bamigavel\b/, /\belogio\b/,
  /\bshow\b/, /\btop\b/, /\butil\b/, /\buteis\b/, /\butilidade\b/,
  /\bajud(ou|aram|a muito)\b/, /\bbem atendid[oa]\b/, /\bfui bem\b/,
  /\btudo (bem|certo|otimo|ok)\b/, /\bdeu certo\b/, /\bsem problema\b/,
  /\bsem dificuldade\b/, /\binformei certo\b/, /\bexemplo de\b/,
  /\bcomodidade\b/, /\bpratica\b/, /\bseguro\b/, /\bclar[oa]\b/,
  /\bnota dez\b/, /\bmuito bem\b/, /\bmuito util\b/, /\bboa iniciativa\b/,
  /\bmais facil\b/, /\bsem sair de casa\b/, /\bde parabens\b/,
];

/** Expressões negativas dirigidas ao atendimento/canal/serviço. */
const NEGATIVOS: RegExp[] = [
  /\bpessim[oa]\b/, /\bruim\b/, /\bhorrivel\b/, /\bterrivel\b/, /\blamentavel\b/,
  /\bdecepcion/, /\binsatisf/, /\bdescaso\b/, /\bvergonha\b/, /\babsurdo\b/,
  /\bpreguica\b/, /\bpouco caso\b/, /\bmal atendid[oa]\b/, /\bmau atendimento\b/,
  /\bnao (foi )?resolvid[oa]\b/, /\bnao resolve\b/, /\bnao resolveu\b/,
  /\bnao resolvi\b/, /\bnao consegui\b/, /\bnao conseguimos\b/,
  /\bnao funciona(ou|)\b/, /\bnao funcionou\b/, /\bnao presta\b/,
  /\bnao obtive\b/, /\bnao fui atendid[oa]\b/, /\bnao recebi\b/,
  /\bnao me atenderam\b/, /\bnao atende\b/, /\bnao adianta\b/,
  /\bnao serve\b/, /\bnao ajuda\b/, /\bnao deu certo\b/, /\bnao tem vaga/,
  /\bnunca tem vaga/, /\bsem vaga/, /\bfalta de vaga/, /\bnao ha vaga/,
  /\bnao abre\b/, /\bnao carrega\b/, /\bnao aparece\b/, /\bnao consta\b/,
  /\bsem resposta\b/, /\bsem retorno\b/, /\bsem sucesso\b/,
  /\bdemor(ado|ada|a muito|ou muito)\b/, /\bmuito demorad/, /\bdemasiad/,
  /\bcomplicad[oa]\b/, /\bconfus[oa]\b/, /\bburocra/, /\bimpossivel\b/,
  /\btravand/, /\btravou\b/, /\bdificuldade\b/, /\bmuito dificil\b/,
  /\bdificil\b/, /\bpior\b/, /\bfalh(a|ou|as)\b/, /\berro\b/, /\bdefeito\b/,
  /\bindisponi/, /\bfora do ar\b/, /\bnao esta funcionando\b/,
  /\bdeixa a desejar\b/, /\bprecari/, /\binsuficiente\b/, /\bnao gostei\b/,
  /\bpessimo atendimento\b/, /\bfrustr/, /\bcansad[oa] de\b/,
];

/** Pedidos de melhoria que expressam falta -> crítica. */
const CRITICA_FALTA: RegExp[] = [
  /\b(precisa|precisam|precisando|falta|faltam|deveria|deveriam|poderia(m)?)\b[^.]{0,40}\bvagas?\b/,
  /\bmais vagas\b[^.]{0,20}\b(precisa|urgente)\b/,
  /\bha mais de\b[^.]{0,30}\b(tentando|esperando|aguardando)\b/,
  /\bmeses? (tentando|esperando)\b/,
  /\bvarias? (vezes|tentativas)\b[^.]{0,30}\bnao\b/,
];

/** Marcas de comentário sem conteúdo avaliativo. */
const VAZIOS =
  /^(sem comentario(s)?|sem mais|nada|nada a declarar|nada a informar|n\/a|na|teste(s)?|test|\.|-|_|x)$/;

/** Expectativa / relato puro. */
const EXPECTATIVA: RegExp[] = [
  /\bespero\b/, /\baguardando\b/, /\baguardo\b/, /\bestou aguardando\b/,
  /\bgostaria de saber\b/, /\bgostaria de\b/, /\bquero saber\b/,
  /\bsolicito\b/, /\bpreciso de informac/,
];

/** Referências a outros canais. */
const OUTROS_CANAIS =
  /\b(aplicativo|app|presencial|site|portal|telefone|balcao|guiche|vapt vupt|detran|cartorio)\b/;

function normalizar(texto: string) {
  return (texto ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function achados(texto: string, lista: RegExp[]) {
  return lista.filter((r) => r.test(texto)).length;
}

/** Positivo precedido de negação ("não foi bom") deixa de ser positivo. */
function positivosValidos(texto: string) {
  let total = 0;
  for (const r of POSITIVOS) {
    const m = r.exec(texto);
    if (!m) continue;
    const antes = texto.slice(Math.max(0, m.index - 20), m.index);
    if (/\b(n[ao]o|nem|nunca|jamais)\b[^.]{0,12}$/.test(antes)) continue;
    total += 1;
  }
  return total;
}

export function classificarSentimento(
  comentario: string,
  notas?: { canal?: number | null; servico?: number | null },
): Sentimento | "" {
  let texto = normalizar(comentario);
  // Só o comentário realmente vazio fica sem classificação. Todo registro não vazio é comentário válido
  // (regra do Word), mesmo com um único caractere ("K", "."): sem sinal avaliativo, fica neutro.
  if (!texto) return "";

  texto = texto.replace(/\b(bom dia|boa tarde|boa noite)\b/g, " ").replace(/\s+/g, " ").trim();
  if (!texto || VAZIOS.test(texto.replace(/[.!]+$/, ""))) return "neutro";

  const pos = positivosValidos(texto);
  const neg = achados(texto, NEGATIVOS) + achados(texto, CRITICA_FALTA);

  if (pos && !neg) return "positivo";
  if (neg && !pos) return "negativo";

  if (pos && neg) {
    // crítica claramente dirigida a outro canal com elogio ao WhatsApp
    if (OUTROS_CANAIS.test(texto) && pos >= neg) return "positivo";
    if (neg - pos >= 2) return "negativo";
    const ressalva = /\b(mas|porem|entretanto|contudo|so que|apesar|ainda assim|ainda nao)\b/.test(texto);
    if (ressalva) return "neutro";
    if (pos - neg >= 2) return "positivo";
    return "neutro";
  }

  // sem sinais textuais: relato, dúvida ou expectativa
  if (achados(texto, EXPECTATIVA) || /\?$/.test(texto)) return "neutro";

  // nota apenas como desempate em casos sem sinal textual
  const nota = notas?.servico ?? notas?.canal ?? null;
  if (typeof nota === "number") {
    if (nota >= 9 && texto.length <= 60) return "neutro";
    if (nota <= 3 && texto.length <= 60) return "neutro";
  }

  return "neutro";
}
