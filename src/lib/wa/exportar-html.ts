/** Gera um arquivo HTML único com o relatório que está na tela (texto, tabelas e gráficos), sem os controles. */
export function exportarHtml(nomeArquivo: string, titulo: string) {
  const main = document.querySelector("main");
  if (!main) return;

  const clone = main.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('[class~="print:hidden"], script, button, input, select').forEach((el) => el.remove());

  let css = "";
  for (const folha of Array.from(document.styleSheets)) {
    try {
      css += Array.from(folha.cssRules)
        .map((r) => r.cssText)
        .join("\n");
    } catch {
      /* folha de outra origem (fontes): vai por <link> */
    }
  }

  const emitido = new Date().toLocaleString("pt-BR");
  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titulo}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,600;8..60,700&display=swap" rel="stylesheet">
<style>${css}</style>
</head>
<body>
<header style="background:var(--primary);color:var(--primary-foreground);padding:16px 24px">
<h1 style="margin:0;font-size:18px">MONITORAMENTO DE SERVIÇOS WHATSAPP</h1>
<p style="margin:4px 0 0;font-size:13px;opacity:.85">${titulo} · gerado em ${emitido}</p>
</header>
<main style="padding:24px;max-width:1280px;margin:0 auto">${clone.innerHTML}</main>
</body>
</html>`;

  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
