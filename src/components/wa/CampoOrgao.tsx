import { orgaosDosServicos, rotuloOrgao } from "@/lib/wa/orgaos";

/**
 * Seletor de órgão dos filtros. Os órgãos vêm dos próprios serviços cadastrados; o valor "todos" é sem filtro.
 * Serviços ainda sem órgão ficam fora da lista, mas aparecem em "Todos os órgãos".
 */
export function CampoOrgao({
  id,
  servicos,
  value,
  onChange,
  className,
}: {
  id: string;
  servicos: { orgao: string; ordem: number }[];
  value: string;
  onChange: (orgao: string) => void;
  className: string;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs text-muted-foreground" htmlFor={id}>
        Órgão
      </label>
      <select id={id} className={className} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="todos">Todos os órgãos</option>
        {orgaosDosServicos(servicos).map((o) => (
          <option key={o} value={o}>
            {rotuloOrgao(o) === o ? o : `${rotuloOrgao(o)} — ${o.replace(/\s*\([^()]+\)\s*$/, "")}`}
          </option>
        ))}
      </select>
    </div>
  );
}
