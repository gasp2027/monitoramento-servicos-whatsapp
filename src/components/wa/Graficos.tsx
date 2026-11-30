import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { SEP_QTD_PCT, corServico, fmtNum, fmtPct, fmtQtdPct } from "@/lib/wa/calc";
import type { Derived } from "@/lib/wa/calc";
import { rotuloOrgao } from "@/lib/wa/orgaos";

export function Painel({
  titulo,
  children,
  descricao,
}: {
  titulo: string;
  descricao?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-6 break-inside-avoid rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-foreground">{titulo}</h2>
      {descricao && <p className="mt-1 text-xs text-muted-foreground">{descricao}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

const eixo = { fontSize: 12, fill: "var(--muted-foreground)" };

export function GraficoEvolucaoDiaria({ d }: { d: Derived }) {
  return (
    <Painel
      titulo="Evolução diária das execuções por serviço"
      descricao="Valores diários por serviço. O zero é exibido no eixo zero; datas sem lançamento não são convertidas em zero."
    >
      <ResponsiveContainer width="100%" height={320}>
        <LineChart data={d.serieDiariaPorServico}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="rotulo" tick={eixo} />
          <YAxis allowDecimals={false} tick={eixo} />
          <Tooltip formatter={(v, n) => [v === null || v === undefined ? "Sem informação" : fmtNum(Number(v)), n]} />
          <Legend />
          {d.servicosVisiveis.map((s) => (
            <Line
              key={s.id}
              type="monotone"
              dataKey={s.id}
              name={s.nomeReduzido}
              stroke={corServico(d.servicos, s.id)}
              strokeWidth={2}
              dot={{ r: 3 }}
              connectNulls={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </Painel>
  );
}

export function GraficoTotalPorDia({ d }: { d: Derived }) {
  return (
    <Painel titulo="Total de execuções por dia">
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={d.totaisPorDia.map((t) => ({ ...t, rotulo: t.data.slice(8) + "/" + t.data.slice(5, 7) }))}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="rotulo" tick={eixo} />
          <YAxis allowDecimals={false} tick={eixo} />
          <Tooltip formatter={(v) => [fmtNum(Number(v)), "Total do dia"]} />
          <Bar dataKey="total" name="Total do dia" fill="var(--primary)" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </Painel>
  );
}

export function GraficoComposicao({ d }: { d: Derived }) {
  return (
    <Painel titulo="Composição diária das execuções por serviço">
      <ResponsiveContainer width="100%" height={320}>
        <BarChart data={d.serieDiariaPorServico}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="rotulo" tick={eixo} />
          <YAxis allowDecimals={false} tick={eixo} />
          <Tooltip
            formatter={(v, n, item) => {
              if (v === null || v === undefined) return ["Sem informação", n];
              const num = Number(v);
              const total = Number((item.payload as Record<string, number>)["__total"] ?? 0);
              const pct = total ? (num / total) * 100 : 0;
              return [`${fmtNum(num)}${SEP_QTD_PCT}(${fmtPct(pct)} do dia)`, n];
            }}
          />
          <Legend />
          {d.servicosVisiveis.map((s) => (
            <Bar
              key={s.id}
              dataKey={s.id}
              stackId="dia"
              name={s.nomeReduzido}
              fill={corServico(d.servicos, s.id)}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </Painel>
  );
}

export function GraficoAcumulado({
  d,
  porServico,
}: {
  d: Derived;
  porServico: boolean;
}) {
  return (
    <Painel
      titulo="Evolução acumulada das execuções"
      descricao="Soma progressiva dos registros diários calculada automaticamente."
    >
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={d.serieAcumulada}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="rotulo" tick={eixo} />
          <YAxis allowDecimals={false} tick={eixo} />
          <Tooltip formatter={(v, n) => [fmtNum(Number(v)), n]} />
          <Legend />
          {porServico ? (
            d.servicosVisiveis.map((s) => (
              <Line
                key={s.id}
                type="monotone"
                dataKey={s.id}
                name={s.nomeReduzido}
                stroke={corServico(d.servicos, s.id)}
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            ))
          ) : (
            <Line
              type="monotone"
              dataKey="__geral"
              name="Acumulado geral"
              stroke="var(--primary)"
              strokeWidth={2}
              dot={{ r: 3 }}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </Painel>
  );
}

const CORES_ORGAO = ["#2F6B63", "#B3862F", "#9B4A3D", "#14282A", "#6B7F5E", "#7A5C8E", "#4A7FA7"];

export function GraficoRankingOrgaos({ d }: { d: Derived }) {
  const data = d.porOrgao.map((p) => ({
    nome: rotuloOrgao(p.orgao),
    total: p.total,
    participacao: p.participacao,
  }));
  return (
    <Painel titulo="Ranking dos órgãos no período">
      <ResponsiveContainer width="100%" height={Math.max(220, data.length * 60)}>
        <BarChart data={data} layout="vertical" margin={{ left: 24 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis type="number" allowDecimals={false} tick={eixo} />
          <YAxis type="category" dataKey="nome" width={110} tick={eixo} />
          <Tooltip
            formatter={(v, _n, item) => [
              fmtQtdPct(Number(v), Number((item.payload as { participacao: number }).participacao)),
              "Execuções",
            ]}
          />
          <Bar dataKey="total" radius={[0, 6, 6, 0]} label={{ position: "right", fontSize: 12 }}>
            {data.map((row, i) => (
              <Cell key={row.nome} fill={CORES_ORGAO[i % CORES_ORGAO.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </Painel>
  );
}

export function GraficoRanking({ d }: { d: Derived }) {
  const data = d.porServico.map((p) => ({
    nome: p.servico.nomeReduzido,
    id: p.servico.id,
    total: p.total,
    participacao: p.participacao,
  }));
  return (
    <Painel titulo="Ranking dos serviços no período">
      <ResponsiveContainer width="100%" height={Math.max(220, data.length * 60)}>
        <BarChart data={data} layout="vertical" margin={{ left: 24 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis type="number" allowDecimals={false} tick={eixo} />
          <YAxis type="category" dataKey="nome" width={150} tick={eixo} />
          <Tooltip
            formatter={(v, _n, item) => [
              fmtQtdPct(Number(v), Number((item.payload as { participacao: number }).participacao)),
              "Execuções",
            ]}
          />
          <Bar dataKey="total" radius={[0, 6, 6, 0]} label={{ position: "right", fontSize: 12 }}>
            {data.map((row) => (
              <Cell key={row.id} fill={corServico(d.servicos, row.id)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </Painel>
  );
}
