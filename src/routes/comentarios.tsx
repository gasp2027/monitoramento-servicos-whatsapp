import { createFileRoute } from "@tanstack/react-router";
import { Avaliacoes } from "./avaliacoes";

export const Route = createFileRoute("/comentarios")({
  head: () => ({
    meta: [
      { title: "Comentários — Serviços no WhatsApp" },
      {
        name: "description",
        content:
          "Análise dos comentários registrados nas avaliações dos serviços disponibilizados pelo WhatsApp.",
      },
      { property: "og:title", content: "Comentários — Serviços no WhatsApp" },
      {
        property: "og:description",
        content: "Sentimento e comentários dos cidadãos sobre os serviços no WhatsApp.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Avaliacoes modo="comentarios" />,
});
