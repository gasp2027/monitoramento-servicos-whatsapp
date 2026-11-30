import {
  Baby,
  CarFront,
  ClipboardCheck,
  GraduationCap,
  Headphones,
  HeartPulse,
  IdCard,
  Leaf,
  ListChecks,
  MessageSquareText,
  Pill,
  School,
  Stethoscope,
  Syringe,
  type LucideIcon,
} from "lucide-react";

/** Ícone e cor de cada serviço, pela ID do cadastro. Serviço novo, sem ícone definido, usa o genérico. */
const POR_ID: Record<string, { icone: LucideIcon; cor: string }> = {
  "svc-1": { icone: IdCard, cor: "oklch(0.55 0.13 158)" }, // Carteira de Identidade - CIN
  "svc-2": { icone: Headphones, cor: "oklch(0.62 0.15 145)" }, // Ouvidoria
  "svc-3": { icone: CarFront, cor: "oklch(0.58 0.12 200)" }, // Renovação da CNH
  "svc-4": { icone: Leaf, cor: "oklch(0.68 0.14 85)" }, // Licenciamento Ambiental
  "svc-5": { icone: GraduationCap, cor: "oklch(0.56 0.12 255)" }, // Boletim Escolar
  "svc-6": { icone: School, cor: "oklch(0.55 0.15 330)" }, // Matrícula Escolar
  "svc-7": { icone: Pill, cor: "oklch(0.58 0.17 25)" }, // Retirada de Medicamento
  "svc-8": { icone: HeartPulse, cor: "oklch(0.55 0.15 295)" }, // Ouvidoria do SUS
  "svc-10": { icone: ListChecks, cor: "oklch(0.55 0.13 158)" }, // Lista de Espera do SUS
  "svc-11": { icone: Baby, cor: "oklch(0.66 0.15 55)" }, // Rede Nascer
  "svc-12": { icone: Syringe, cor: "oklch(0.56 0.12 120)" }, // Vacina VSR para Gestantes
  "svc-13": { icone: Stethoscope, cor: "oklch(0.56 0.15 350)" }, // Medicina Integrativa - CREMIC
  "svc-14": { icone: ClipboardCheck, cor: "oklch(0.56 0.11 195)" }, // Alvarás - SUVISA
  "svc-15": { icone: CarFront, cor: "oklch(0.5 0.09 270)" }, // Consultar Veículo
  "svc-16": { icone: MessageSquareText, cor: "oklch(0.66 0.13 90)" }, // Ouvidoria da Vigilância Sanitária
};
const GENERICO = { icone: MessageSquareText, cor: "oklch(0.5 0.03 200)" };

/** Selo com o ícone do serviço (fundo suave na cor do serviço). */
export function IconeServico({
  servicoId,
  className = "h-5 w-5",
  iconeClassName = "h-3 w-3",
}: {
  servicoId: string;
  className?: string;
  iconeClassName?: string;
}) {
  const { icone: Icone, cor } = POR_ID[servicoId] ?? GENERICO;
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-md ${className}`}
      style={{ color: cor, backgroundColor: `color-mix(in oklab, ${cor} 14%, transparent)` }}
      aria-hidden="true"
    >
      <Icone className={iconeClassName} />
    </span>
  );
}
