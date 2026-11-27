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
 *
 * Calibração (26/11/2026): os dicionários foram ajustados contra os 5.732
 * comentários já classificados no painel anterior (Lovable), chegando a ~92%
 * de concordância (antes ~85%). Pontos que o painel anterior trata como
 * negativo: ausência de vaga/data/horário, "não consigo", pedidos de melhoria
 * ("poderia", "deveria", "mais vagas") e tentativas repetidas sem sucesso.
 * "ok" isolado é neutro; agradecimento isolado ("obrigada") é positivo.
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
  /\bconsegui\b/, /\bfuncionou\b/, /\brecomendo\b/, /(?<!sem )\bsucesso\b/,
  /\btranquil[oa]\b/, /\bfeliz\b/, /\bacolh/, /\bamigavel\b/, /\belogio\b/,
  /\bshow\b/, /\btop\b/, /\butil\b/, /\buteis\b/, /\butilidade\b/,
  /\bajud(ou|aram|a muito)\b/, /\bbem atendid[oa]\b/, /\bfui bem\b/,
  /\btudo (bem|certo|otimo|ok)\b/, /\bdeu certo\b/, /\bsem problema\b/,
  /\bsem dificuldade\b/, /\binformei certo\b/, /\bexemplo de\b/,
  /\bcomodidade\b/, /\bpratica\b/, /\bseguro\b/, /\bclar[oa]\b/,
  /\bnota dez\b/, /\bmuito bem\b/, /\bmuito util\b/, /\bboa iniciativa\b/,
  /\bmais facil\b/, /\bsem sair de casa\b/, /\bde parabens\b/,
  // variações de escrita, abreviações e elogios curtos
  /\bparab[a-z]{2,6}\b/, /\bot+i?mo+s?\b/, /\bop+timo\b/, /\bex[a-z]?[cs]?[ec]?lente\b/,
  /\bobg[a-z]*\b/, /\bobrig[a-z]*\b/, /\bmto obrig/, /\bvaleu\b/, /\bgratidao\b/,
  /\bsensacional\b/, /\barrasa[a-z]*\b/, /\bmaximo\b/, /\bmagnifico\b/, /\bfantastico\b/, /\bespetacular\b/,
  /\bimpecavel\b/, /\bperfeicao\b/, /\bbacana\b/, /\blegal\b/, /\btop+\b/, /\bam[ei]+i\b/,
  /\bgost[a-z]{0,3}\b/, /\beficaz\b/, /\bintuitiv/, /\bdidatic/, /\bdetalhist/,
  /\bsuperou\b/, /\batendeu\b/, /\bfavoravel\b/, /\bsatisfatori/, /\bconforto\b/,
  /\bdando certo\b/, /\bvale a pena\b/, /\babencoe\b/, /\bcontinuem\b/, /\bfuncion(a|ando) (bem|perfeit)/,
  /\bbem (elaborad|preciso|explicad|organizad|feito)/, /\bfacil de\b/, /\bfaceis\b/,
  /\bagil(izou|idade)\b/, /\bligeiro\b/, /\bdireitinho\b/, /\btudo (okk?|certinho)\b/,
  /\b(ficou|foi|esta|ta|e) (muito |bem |bem mais |tao )?mais (facil|rapid[oa]|pratic[oa]|agil)\b/,
  /\bmuito mais (facil|rapid[oa]|pratic[oa]|agil)\b/, /\bmais (rapid[oa]|facil|pratic[oa])\b/,
  /\bexcelentes\b/, /\bbo+m\b/, /\bo[t]ino\b/, /^mui$/, /^muito$/, /\bsuper\b/, /\bessencial\b/,
  /\bnota (1000|mil)\b/, /\bsem precisar\b/, /\bnao precisa (mais )?(sair|se locomover|ir)\b/, /\bnem precisa\b/,
  /\binteressante\b/, /\bnecessario e\b/, /\bimportante\b/, /\bvalia\b/, /(?<!sem )\bsucesso\b/,
  /[❤\u{1F44D}\u{1F44F}\u{1F60A}\u{1F600}\u{1F970}\u{1F60D}\u{1F499}\u{1F49A}\u{1F496}]/u,
  /^100%?$/, /^10$/, /\b100%/, /\bnota mil\b/, /\bmelhor(ou| que)\b/,
  // erros de digitação frequentes e termos de elogio que faltavam
  /\bp[a-z]{2,4}b[a-z]{1,2}ns\b/, /\b[ei]n?formei certo\b/, /\bpresteza\b/, /(?<!como )\bfunciona\b/,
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
  // impossibilidade / ausência de resultado
  /\bnao (consigo|consegue|conseguia|conseguiu|estou conseguindo|estava conseguindo|conseguir)\b/,
  /\bnao (tem|tinha|temos|ha|havia|existe|existia|aparece(m)?|encontr[a-z]*)\b/,
  /\bnao (me )?(atenderam|atende(u|m)?|deram|deu|responde(u|m)?|ajudou|agradou|ouve|ouvem|esclarece[a-z]*)\b/,
  /\bnao (foi|e) (possivel|atendid[oa])\b/, /\bnao (funciona|funcionando|vale|sei|entendi|entendo|concluiu|conclui)\b/,
  /\bnada (resolve|resolveu|funciona|consta)\b/, /\bresolve nada\b/, /\bsem solucao\b/, /\bnao teve solucao\b/,
  /\bnunca (tem|ha|consigo|consegui|conseguimos|encontr[a-z]*|aparece|funciona|atende[a-z]*|responde[a-z]*|achei|vi)\b/,
  /\b(ainda )?nao (foi )?(entregue|concluid[oa]|finalizad[oa])\b/,
  // falta de vaga/data/horário/disponibilidade
  /\b(sem|nenhum[a]?|pouc[ao]s?|falta(m)?( de)?|nao (tem|ha|existe|tinha)( mais)?|nunca (tem|ha)|cade( as)?|esgotad[oa]s?|lotad[oa]s?|cheio|cheia|indisponivel)\b[^.]{0,25}\b(vagas?|datas?|dias?|horarios?|disponibilidade|disponivel|disponiveis|agenda|agendamentos?|unidades?|opcao|opcoes)\b/,
  /\b(vagas?|datas?|horarios?|agenda)\b[^.]{0,20}\b(esgotad|lotad|acabou|acabaram|indisponi|poucas?|insuficient)/,
  /\btent(ando|ado|ei|o|ativas?|ar)\b[^.]{0,60}\b(agendar|marcar|conseguir|fazer|tirar|renovar|solicitar|ha|\d)/,
  /\b(ha|faz|fazem|mais de|ja)\b[^.]{0,12}\b(dias|semanas|meses|mes|ano|anos|vezes)\b[^.]{0,30}\b(tent|esper|aguard|sem)/,
  // xingamentos e juízo de valor negativo
  /\bbosta\b/, /\bmerda\b/, /\blixo\b/, /\bfraco\b/, /\bfraquissimo\b/, /\bimprestavel\b/, /\bimoral\b/,
  /\binadequad/, /\bestranho\b/, /\blent[oa]s?\b/, /\blerd[oa]\b/, /\bcongestionad/, /\bburr[oa]\b/,
  /\bridicul/, /\bpalhacada\b/, /\benrolacao\b/, /\benrolad[oa]\b/, /\bperd(a|e|endo|i) (de )?(muito )?tempo\b/,
  /\btriste\b/, /\bbugs?\b/, /\binadmissivel\b/, /\blimitad[oa]\b/, /\bnada (pratico|de retorno)\b/,
  /\bzero (satisfacao|de)\b/, /\bnao confio\b/, /\bdemorou\b/, /\bindisponibilidade\b/, /\bnao (envia|enviou|chegou|chega)\b/,
  /\bexpirou\b/, /\ba desejar\b/, /\bfalt(a|ou|am|aram|ando)\b/,
  /\bdesrespeit/, /\bmal ?feito\b/, /\binutil\b/, /\bnegativa\b/,
  /\bcomplexo\b/, /\bdemora\b/, /\bnao ha como\b/, /\bmuito distante\b/,
  /\bnao (aceit|libera|permite|deixa)[a-z]*\b/, /\bnao (esta|estao) (disponivel|funcionando|conseguindo)\b/,
  /\bbaixa\b/, /\bcobranca\b/, /\bsem opcao\b/,
  // críticas implícitas (sem palavra negativa óbvia)
  /\binfelizmente\b/, /\bfrustante\b/, /\bninguem (esclarece|responde|atende|resolve|ajuda|sabe|explica|informa)\b/,
  /\bpela metade\b/, /\bincomplet[oa]s?\b/, /\b(varias|muitas|diversas) vezes\b/,
  /\bnao (ha|teve|tem|havia) (clareza|opcao|data|horario)\b/, /\blastima\b/, /\bfala que (esta|ta) errado\b/,
];

/** Pedidos de melhoria que expressam falta -> crítica. */
const CRITICA_FALTA: RegExp[] = [
  /\b(precisa|precisam|precisando|falta|faltam|deveria|deveriam|poderia(m)?)\b[^.]{0,40}\bvagas?\b/,
  /\bmais vagas\b[^.]{0,20}\b(precisa|urgente)\b/,
  /\bha mais de\b[^.]{0,30}\b(tentando|esperando|aguardando)\b/,
  /\bmeses? (tentando|esperando)\b/,
  /\bvarias? (vezes|tentativas)\b[^.]{0,30}\bnao\b/,
  /\bmais (vagas?|datas?|horarios?|opcoes|opcao|unidades|locais|agilidade|atendentes|disponibilidade|clareza|informacoes)\b/,
  /\b(aumentar|ampliar|abrir|disponibilizar|liberar|melhorar|melhorem|melhore|agilizar|implementar)\b/,
  /\b(deveria|deveriam|devia|poderia|poderiam|podia|seria (bom|melhor|importante)|tem que|tinha que|(?<!resposta |informacao |bem |muito |mais )precisa(m)?( ser| ter| de)?|precisamos|(?<!bem |muito |mais )preciso( de)?)\b/,
  /\b(atendimento|atendente) humano\b/, /\b(falar|conversar) com (um )?(humano|atendente|pessoa)\b/,
];

/** Termos que só pesam contra quando não há elogio nem expectativa (relato). */
const FRACOS: RegExp[] = [
  /\bproblemas?\b/, /\breclama[a-z]*\b/, /\bqueixa\b/, /\bdenuncia\b/,
  /\b(vagas?|disponibilidade|disponivel|disponiveis|tentando|tentei|tento|nunca)\b/,
];

/** Marcas de comentário sem conteúdo avaliativo. */
const VAZIOS =
  /^(sem comentario(s)?|sem mais|nada|nada a declarar|nada a informar|n\/a|na|teste(s)?|test|ok+|okay|\.|-|_|x)$/;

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
  const trechos: [number, number][] = [];
  for (const r of POSITIVOS) {
    const m = r.exec(texto);
    if (!m) continue;
    const antes = texto.slice(Math.max(0, m.index - 20), m.index);
    if (/\b(n[ao]o|nem|nunca|jamais)\b[^.]{0,12}$/.test(antes)) continue;
    // desejo/pedido ("poderia ser mais fácil", "seria bom") não é elogio
    if (/\b(poderia|poderiam|deveria|deveriam|tem que|tinha que|precisa|seria|queria|gostaria)\b[^.,;]{0,25}$/.test(texto.slice(Math.max(0, m.index - 30), m.index))) continue;
    trechos.push([m.index, m.index + m[0].length]);
  }
  // expressões que se sobrepõem ("muito bom" / "bom") contam como um único elogio
  trechos.sort((a, b) => a[0] - b[0]);
  let total = 0;
  let fim = -1;
  for (const [ini, f] of trechos) {
    if (ini >= fim) total += 1;
    fim = Math.max(fim, f);
  }
  return total;
}

/** Trecho depois de "mas/porém/...": é nele que costuma estar a opinião final. */
function depoisDaRessalva(texto: string) {
  const m = /(\b(mas|porem|entretanto|contudo|so que|no entanto|todavia)\b|,\s*mais\s+(?!vagas|datas|horarios|opcoes|unidades|locais|agilidade|atendentes))/.exec(texto);
  return m ? texto.slice(m.index + m[0].length) : null;
}

export function classificarSentimento(
  comentario: string,
  notas?: { canal?: number | null; servico?: number | null },
): Sentimento | "" {
  let texto = normalizar(comentario);
  if (!texto) return "";

  texto = texto.replace(/\b(bom dia|boa tarde|boa noite)\b/g, " ").replace(/\s+/g, " ").trim();
  if (!texto || VAZIOS.test(texto.replace(/[.!]+$/, ""))) return "neutro";

  // "nada a reclamar", "sem queixas": ausência de crítica, não crítica
  texto = texto.replace(/\b(nada|sem nada|nenhum[a]?|nao (tenho|ha|tem)( nada)?)( para| a| de)? (reclama[a-z]*|queixa[s]?|criticar)\b/g, " ok ");

  const pos = positivosValidos(texto);
  const neg = achados(texto, NEGATIVOS) + achados(texto, CRITICA_FALTA);
  const fraco = achados(texto, FRACOS);
  const expectativa = achados(texto, EXPECTATIVA) > 0;

  if (pos && !neg) return "positivo";
  if (neg && !pos) return "negativo";
  // sem negativo claro: termos fracos só contam em relato sem expectativa
  if (!pos && !neg && fraco && !expectativa) return "negativo";

  if (pos && neg) {
    // crítica claramente dirigida a outro canal com elogio ao WhatsApp
    if (OUTROS_CANAIS.test(texto) && pos >= neg) return "positivo";
    // "elogio, mas/porém problema": a ressalva decide; "problema, mas elogio": o elogio decide
    const depois = depoisDaRessalva(texto);
    if (depois) {
      const posD = positivosValidos(depois);
      const negD = achados(depois, NEGATIVOS) + achados(depois, CRITICA_FALTA);
      if (negD && !posD) return "negativo";
      if (posD && !negD) return "positivo";
    }
    if (neg - pos >= 1) return "negativo";
    const ressalva = /\b(mas|porem|entretanto|contudo|so que|apesar|ainda assim|ainda nao)\b/.test(texto);
    if (ressalva) return "neutro";
    if (pos - neg >= 1) return "positivo";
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
