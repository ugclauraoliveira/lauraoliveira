/* =========================================================
   CONTRATO-DOC.JS
   O "documento" do contrato, usado em dois lugares:
   - na aba Contratos do painel (prévia), e
   - na página pública /contrato/, onde a marca lê e assina.

   Aqui ficam: o modelo padrão de cláusulas, a montagem do
   documento (HTML e texto puro), o número por extenso e o
   quadro onde a pessoa desenha a assinatura.

   O TEXTO PURO é o que vale juridicamente: é ele que ganha a
   "impressão digital" (hash SHA-256) na hora em que você assina.
   Se você mudar este arquivo no futuro, os contratos antigos
   continuam aparecendo certinho, porque a página pública confere
   o hash e, se não bater, mostra o texto que foi guardado.
========================================================= */

window.ContratoDoc = (function () {

  const TITULO = "Contrato de prestação de serviços de criação de conteúdo (UGC) e licença de uso de imagem";

  const CAMPOS_PADRAO = {
    prazo_entrega: "Até 5 dias úteis após receber o produto",
    ajustes: "1 rodada de ajustes",
    uso_imagem: "Tráfego pago e redes sociais da marca por 6 meses",
    pagamento: "Pix, na entrega do conteúdo final",
    entregaveis: "1 vídeo UGC vertical (9:16), de 15 a 30 segundos, com edição e legendas",
  };

  const MODELO_CLAUSULAS = [
    { titulo: "Objeto", texto: "A CONTRATADA produzirá para a CONTRATANTE os seguintes conteúdos no formato UGC (conteúdo criado por criadora):\n{entregaveis}" },
    { titulo: "Produto", texto: "Quando o serviço envolver produto, a CONTRATANTE o enviará à CONTRATADA com o frete pago pela CONTRATANTE.\nO produto fica com a CONTRATADA após a gravação, sem custo, e não é descontado do valor do serviço." },
    { titulo: "Prazo e entrega", texto: "Prazo de entrega: {prazo}.\nO conteúdo final será entregue em arquivo MP4, em alta resolução e sem marca d'água, por link de download ou e-mail." },
    { titulo: "Ajustes", texto: "O valor inclui {ajustes}. A CONTRATANTE enviará todos os pedidos de ajuste em uma única mensagem, em até 5 (cinco) dias úteis após a entrega.\nAjustes adicionais ou mudanças fora do briefing aprovado serão orçados à parte." },
    { titulo: "Valor e pagamento", texto: "Pelo serviço, a CONTRATANTE pagará à CONTRATADA o valor total de {valor} ({valor_extenso}), que já inclui roteiro, gravação, edição, legendas e a licença de uso de imagem descrita neste contrato.\nForma de pagamento: {pagamento}.\nChave Pix da CONTRATADA: {chave_pix}.\nA CONTRATADA emitirá nota fiscal ou recibo do valor recebido." },
    { titulo: "Atraso no pagamento", texto: "O atraso no pagamento gera multa de 2% (dois por cento) sobre o valor devido, mais juros de 1% (um por cento) ao mês." },
    { titulo: "Uso de imagem", texto: "A CONTRATADA autoriza a CONTRATANTE a usar o conteúdo, bem como a imagem, o nome e a voz da CONTRATADA nele contidos, da seguinte forma: {uso_imagem}, contados da data da primeira publicação.\nTerminado esse prazo, a CONTRATANTE deixará de veicular o conteúdo em anúncios, salvo renovação da licença por valor combinado por escrito entre as partes.\nO conteúdo não pode ser editado de forma a mudar o sentido do que a CONTRATADA diz, nem usado para outros produtos ou marcas sem autorização por escrito." },
    { titulo: "Originalidade", texto: "A CONTRATADA garante que o conteúdo é original e que qualquer música, imagem ou outro elemento de terceiros usado nele tem licença para uso comercial." },
    { titulo: "Relação entre as partes", texto: "Este contrato é de prestação de serviço autônomo e não cria vínculo empregatício, societário ou de exclusividade entre as partes." },
    { titulo: "Cancelamento", texto: "Qualquer das partes pode cancelar este contrato por escrito.\nSe a CONTRATANTE cancelar depois do início da produção (roteiro aprovado ou gravação feita), será devido 50% (cinquenta por cento) do valor total. Nos demais casos, as partes combinarão por escrito a devolução de produtos e de valores já pagos, se houver." },
    { titulo: "Assinatura eletrônica", texto: "As partes reconhecem como válida a assinatura deste contrato por meio eletrônico, nos termos do art. 10, § 2º, da Medida Provisória nº 2.200-2/2001 e da Lei nº 14.063/2020.\nO registro de assinaturas ao final deste documento (nome, documento, e-mail, data, hora e endereço IP) e o código de verificação (hash) fazem parte deste contrato." },
    { titulo: "Foro", texto: "Fica eleito o foro da Comarca de {foro} para resolver qualquer questão sobre este contrato." },
  ];

  const VARIAVEIS = [
    ["{marca}", "nome da marca"],
    ["{valor}", "valor em R$"],
    ["{valor_extenso}", "valor por extenso"],
    ["{prazo}", "prazo de entrega"],
    ["{ajustes}", "ajustes incluídos"],
    ["{uso_imagem}", "uso de imagem"],
    ["{pagamento}", "forma de pagamento"],
    ["{chave_pix}", "sua chave Pix"],
    ["{foro}", "cidade do foro"],
    ["{entregaveis}", "lista de entregáveis"],
  ];

  /* ---------- formatação ---------- */

  function esc(texto) {
    return String(texto ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function moeda(valor) {
    return (Number(valor) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  function digitos(texto) {
    return String(texto || "").replace(/\D/g, "");
  }

  function formatarDocumento(doc) {
    const d = digitos(doc);
    if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
    if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
    return String(doc || "").trim();
  }

  function tipoDocumento(doc) {
    return digitos(doc).length === 14 ? "CNPJ" : "CPF";
  }

  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

  // Datas sempre no horário de Brasília, pra não mudar de dia conforme
  // o fuso de quem abre o link.
  function partesData(dataISO) {
    const d = dataISO ? new Date(dataISO) : new Date();
    const p = {};
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
    }).formatToParts(d).forEach((x) => { p[x.type] = x.value; });
    return p;
  }

  function dataPorExtenso(dataISO) {
    const p = partesData(dataISO);
    const dia = Number(p.day);
    return `${dia === 1 ? "1º" : dia} de ${MESES[Number(p.month) - 1]} de ${p.year}`;
  }

  function dataHora(dataISO) {
    if (!dataISO) return "";
    const p = partesData(dataISO);
    return `${p.day}/${p.month}/${p.year} às ${p.hour}:${p.minute}:${p.second} (horário de Brasília)`;
  }

  /* ---------- número por extenso ---------- */

  const UNIDADES = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "catorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
  const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
  const CENTENAS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

  function ate999(n) {
    if (n === 0) return "";
    if (n === 100) return "cem";
    const partes = [];
    const c = Math.floor(n / 100), resto = n % 100;
    if (c) partes.push(CENTENAS[c]);
    if (resto < 20) { if (resto) partes.push(UNIDADES[resto]); }
    else {
      partes.push(DEZENAS[Math.floor(resto / 10)] + (resto % 10 ? " e " + UNIDADES[resto % 10] : ""));
    }
    return partes.join(" e ");
  }

  function inteiroPorExtenso(n) {
    if (n === 0) return "zero";
    const milhoes = Math.floor(n / 1e6), milhares = Math.floor((n % 1e6) / 1000), resto = n % 1000;
    const grupos = [];
    if (milhoes) grupos.push(ate999(milhoes) + (milhoes === 1 ? " milhão" : " milhões"));
    if (milhares) grupos.push(milhares === 1 ? "mil" : ate999(milhares) + " mil");
    if (resto) grupos.push(ate999(resto));
    if (grupos.length === 1) return grupos[0];
    const ultimo = grupos.pop();
    // "mil e quinhentos", "mil, duzentos e trinta"
    const usaE = resto < 100 || resto % 100 === 0;
    return grupos.join(", ") + (usaE ? " e " : ", ") + ultimo;
  }

  function valorPorExtenso(valor) {
    const centavosTotal = Math.round((Number(valor) || 0) * 100);
    const reais = Math.floor(centavosTotal / 100), centavos = centavosTotal % 100;
    const partes = [];
    if (reais > 0) {
      const de = reais >= 1e6 && reais % 1e6 === 0 ? " de" : "";
      partes.push(inteiroPorExtenso(reais) + de + (reais === 1 ? " real" : " reais"));
    }
    if (centavos > 0) partes.push(inteiroPorExtenso(centavos) + (centavos === 1 ? " centavo" : " centavos"));
    return partes.length ? partes.join(" e ") : "zero reais";
  }

  /* ---------- dados ---------- */

  // Antes de você assinar, os seus dados vêm da configuração atual.
  // Depois, vêm da "foto" guardada no contrato.
  function contratadaDe(c, config) {
    return c.contratada || config || {};
  }

  function semPontoFinal(texto) {
    return String(texto || "").trim().replace(/[.;\s]+$/, "");
  }

  // "Tráfego pago..." vira "tráfego pago..." no meio da frase (mas "UGC..." fica igual).
  function minusculaInicio(texto) {
    const t = semPontoFinal(texto);
    return t.length > 1 && t[1] === t[1].toLowerCase() && t[1] !== t[1].toUpperCase() ? t[0].toLowerCase() + t.slice(1) : t;
  }

  function listaEntregaveis(c) {
    return String(c.entregaveis || "").split("\n").map((l) => semPontoFinal(l.replace(/^[-•*\s]+/, ""))).filter(Boolean);
  }

  function variaveis(c, config) {
    const eu = contratadaDe(c, config);
    return {
      marca: (c.marca_nome || "").trim(),
      valor: Number(c.valor) > 0 ? moeda(c.valor) : "",
      valor_extenso: Number(c.valor) > 0 ? valorPorExtenso(c.valor) : "",
      prazo: semPontoFinal(c.prazo_entrega),
      ajustes: minusculaInicio(c.ajustes),
      uso_imagem: minusculaInicio(c.uso_imagem),
      pagamento: semPontoFinal(c.pagamento),
      chave_pix: semPontoFinal(eu.chave_pix),
      foro: semPontoFinal(c.foro || eu.cidade),
    };
  }

  // Troca as {variáveis} por valores. Uma linha que dependa de uma
  // variável vazia some (ex.: "Chave Pix: {chave_pix}" sem chave cadastrada).
  // {entregaveis} vira uma lista: devolvida como linhas que começam com "• ".
  function preencher(texto, c, config) {
    const vars = variaveis(c, config);
    const linhas = [];
    String(texto || "").split("\n").forEach((linha) => {
      if (linha.trim() === "{entregaveis}") {
        listaEntregaveis(c).forEach((item) => linhas.push("• " + item));
        return;
      }
      let vazia = false;
      const nova = linha.replace(/\{(\w+)\}/g, (inteiro, nome) => {
        if (nome === "entregaveis") return listaEntregaveis(c).join("; ");
        if (!(nome in vars)) return inteiro;
        if (!vars[nome]) vazia = true;
        return vars[nome];
      });
      if (!vazia && nova.trim() !== "") linhas.push(nova.trim());
    });
    return linhas;
  }

  function clausulasDe(c) {
    return (Array.isArray(c.clausulas) && c.clausulas.length ? c.clausulas : MODELO_CLAUSULAS)
      .filter((cl) => (cl.titulo || "").trim() || (cl.texto || "").trim());
  }

  function textoContratante(c) {
    const partes = [];
    const nome = (c.marca_nome || "").trim() || "[nome da marca]";
    let frase = nome;
    if (c.marca_documento) frase += `, inscrita no ${tipoDocumento(c.marca_documento)} sob o nº ${formatarDocumento(c.marca_documento)}`;
    if (c.marca_endereco) frase += `, com endereço em ${semPontoFinal(c.marca_endereco)}`;
    if (c.marca_representante) {
      frase += `, neste ato representada por ${c.marca_representante.trim()}`;
      if (c.marca_representante_documento) frase += `, ${tipoDocumento(c.marca_representante_documento)} ${formatarDocumento(c.marca_representante_documento)}`;
    }
    partes.push(frase + ".");
    if (c.marca_email) partes.push(`E-mail: ${c.marca_email.trim()}.`);
    return partes.join(" ");
  }

  function textoContratada(eu) {
    const partes = [];
    let frase = (eu.nome || "").trim() || "[seu nome]";
    if (eu.documento) frase += `, inscrita no ${tipoDocumento(eu.documento)} sob o nº ${formatarDocumento(eu.documento)}`;
    if (eu.endereco) frase += `, com endereço em ${semPontoFinal(eu.endereco)}`;
    partes.push(frase + ".");
    if (eu.email) partes.push(`E-mail: ${eu.email.trim()}.`);
    if (eu.instagram) partes.push(`Instagram: ${eu.instagram.trim()}.`);
    return partes.join(" ");
  }

  function resumo(c) {
    return [
      ["Valor", Number(c.valor) > 0 ? moeda(c.valor) : "—"],
      ["Entrega", semPontoFinal(c.prazo_entrega) || "—"],
      ["Ajustes", semPontoFinal(c.ajustes) || "—"],
      ["Uso de imagem", semPontoFinal(c.uso_imagem) || "—"],
    ];
  }

  function cidadeData(c, config, dataISO) {
    const eu = contratadaDe(c, config);
    const cidade = semPontoFinal(eu.cidade);
    return (cidade ? cidade + ", " : "") + dataPorExtenso(dataISO || c.contratada_assinou_em);
  }

  /* ---------- TEXTO PURO (é o que recebe o hash) ---------- */

  function textoPlano(c, config, dataISO) {
    const eu = contratadaDe(c, config);
    const linhas = [];
    linhas.push(TITULO.toUpperCase());
    linhas.push(cidadeData(c, config, dataISO));
    linhas.push("");
    linhas.push("RESUMO");
    resumo(c).forEach(([rotulo, valor]) => linhas.push(`${rotulo}: ${valor}`));
    linhas.push("");
    linhas.push("CONTRATANTE: " + textoContratante(c));
    linhas.push("CONTRATADA: " + textoContratada(eu));
    linhas.push("");
    linhas.push("As partes acima têm entre si justo e contratado o seguinte:");
    clausulasDe(c).forEach((cl, i) => {
      linhas.push("");
      linhas.push(`CLÁUSULA ${i + 1} · ${(cl.titulo || "").trim().toUpperCase()}`);
      preencher(cl.texto, c, config).forEach((l) => linhas.push(l));
    });
    linhas.push("");
    linhas.push("E, por estarem de acordo, as partes assinam este contrato eletronicamente.");
    return linhas.join("\n");
  }

  async function sha256(texto) {
    const bytes = new TextEncoder().encode(texto);
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  /* ---------- HTML ---------- */

  function htmlParagrafos(linhas) {
    let html = "", lista = [];
    const fecharLista = () => { if (lista.length) { html += `<ul>${lista.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`; lista = []; } };
    linhas.forEach((l) => {
      if (l.startsWith("• ")) lista.push(l.slice(2));
      else { fecharLista(); html += `<p>${esc(l)}</p>`; }
    });
    fecharLista();
    return html;
  }

  function blocoAssinatura(papel, nome, documento, imagem, quando) {
    return `
      <div class="assinatura-doc">
        <div class="assinatura-doc-imagem">${imagem ? `<img src="${esc(imagem)}" alt="Assinatura de ${esc(nome)}">` : `<span class="assinatura-pendente">aguardando assinatura</span>`}</div>
        <div class="assinatura-doc-linha"></div>
        <p class="assinatura-doc-papel">${esc(papel)}</p>
        <p class="assinatura-doc-nome">${esc(nome)}</p>
        ${documento ? `<p class="assinatura-doc-detalhe">${esc(documento)}</p>` : ""}
        ${quando ? `<p class="assinatura-doc-detalhe">Assinado em ${esc(dataHora(quando))}</p>` : ""}
      </div>`;
  }

  function registroAssinaturas(c) {
    const eu = c.contratada || {};
    const linhas = [];
    if (c.contratada_assinou_em) {
      linhas.push(`<tr><td>Contratada</td><td>${esc(eu.nome || "")}<br><span>${esc(tipoDocumento(eu.documento))} ${esc(formatarDocumento(eu.documento))}</span></td><td>${esc(eu.email || "—")}</td><td>${esc(dataHora(c.contratada_assinou_em))}</td><td>painel da contratada</td></tr>`);
    }
    if (c.assinado_em) {
      linhas.push(`<tr><td>Contratante</td><td>${esc(c.assinante_nome || "")}<br><span>${esc(tipoDocumento(c.assinante_documento))} ${esc(formatarDocumento(c.assinante_documento))}</span></td><td>${esc(c.assinante_email || "—")}</td><td>${esc(dataHora(c.assinado_em))}</td><td>${esc(c.assinante_ip || "não registrado")}</td></tr>`);
    }
    if (!linhas.length) return "";
    return `
      <section class="registro-doc">
        <h3>Registro de assinaturas</h3>
        <div class="registro-doc-tabela">
          <table>
            <thead><tr><th>Parte</th><th>Quem assinou</th><th>E-mail</th><th>Data e hora</th><th>IP</th></tr></thead>
            <tbody>${linhas.join("")}</tbody>
          </table>
        </div>
        ${c.hash_documento ? `<p class="registro-doc-hash"><strong>Código de verificação (SHA-256 do texto do contrato):</strong><br><code>${esc(c.hash_documento)}</code></p>` : ""}
        ${c.token ? `<p class="registro-doc-hash"><strong>ID do documento:</strong> <code>${esc(c.token)}</code></p>` : ""}
      </section>`;
  }

  function renderHtml(c, config) {
    const eu = contratadaDe(c, config);
    const nomeMarca = (c.marca_nome || "").trim() || "Marca";
    const clausulas = clausulasDe(c);

    const assinaturaMarca = blocoAssinatura(
      "Contratante",
      c.assinado_em ? c.assinante_nome : (c.marca_representante ? `${nomeMarca} · ${c.marca_representante}` : nomeMarca),
      c.assinado_em ? `${tipoDocumento(c.assinante_documento)} ${formatarDocumento(c.assinante_documento)}` : (c.marca_documento ? `${tipoDocumento(c.marca_documento)} ${formatarDocumento(c.marca_documento)}` : ""),
      c.assinatura_marca, c.assinado_em,
    );
    const assinaturaMinha = blocoAssinatura(
      "Contratada",
      eu.nome || "[seu nome]",
      eu.documento ? `${tipoDocumento(eu.documento)} ${formatarDocumento(eu.documento)}` : "",
      c.contratada_assinatura, c.contratada_assinou_em,
    );

    return `
      <article class="doc-contrato">
        <header class="doc-topo">
          <span class="doc-eyebrow">contrato</span>
          <h1>${esc(nomeMarca)} <span>×</span> Laura Oliveira</h1>
          <p class="doc-data">${esc(cidadeData(c, config))}</p>
        </header>

        <div class="doc-corpo">
          <h2 class="doc-titulo">${esc(TITULO)}</h2>

          <div class="doc-resumo">
            ${resumo(c).map(([rotulo, valor]) => `<div><span>${esc(rotulo)}</span><strong>${esc(valor)}</strong></div>`).join("")}
          </div>

          <section class="doc-partes">
            <div><h3>Contratante</h3><p>${esc(textoContratante(c))}</p></div>
            <div><h3>Contratada</h3><p>${esc(textoContratada(eu))}</p></div>
          </section>

          <p class="doc-abertura">As partes acima têm entre si justo e contratado o seguinte:</p>

          ${clausulas.map((cl, i) => `
            <section class="doc-clausula">
              <h3>Cláusula ${i + 1} · ${esc((cl.titulo || "").trim())}</h3>
              ${htmlParagrafos(preencher(cl.texto, c, config))}
            </section>`).join("")}

          <p class="doc-fechamento">E, por estarem de acordo, as partes assinam este contrato eletronicamente.</p>
          <p class="doc-fechamento doc-data-final">${esc(cidadeData(c, config))}</p>

          <div class="doc-assinaturas">
            ${assinaturaMarca}
            ${assinaturaMinha}
          </div>

          ${registroAssinaturas(c)}
        </div>
      </article>`;
  }

  // Usado quando o hash não bate com o texto montado agora (ex.: este
  // arquivo mudou depois que o contrato foi assinado): mostra o texto
  // exatamente como foi guardado.
  function renderHtmlTextoGuardado(c) {
    const linhas = String(c.texto_final || "").split("\n");
    return `
      <article class="doc-contrato">
        <header class="doc-topo">
          <span class="doc-eyebrow">contrato</span>
          <h1>${esc(c.marca_nome || "Contrato")}</h1>
        </header>
        <div class="doc-corpo doc-texto-guardado">
          ${linhas.map((l) => l.trim() === "" ? "<br>" : /^CLÁUSULA \d+/.test(l) ? `<h3>${esc(l)}</h3>` : `<p>${esc(l)}</p>`).join("")}
          <div class="doc-assinaturas">
            ${blocoAssinatura("Contratante", c.assinante_nome || c.marca_nome || "", c.assinante_documento ? `${tipoDocumento(c.assinante_documento)} ${formatarDocumento(c.assinante_documento)}` : "", c.assinatura_marca, c.assinado_em)}
            ${blocoAssinatura("Contratada", (c.contratada || {}).nome || "", (c.contratada || {}).documento ? `${tipoDocumento(c.contratada.documento)} ${formatarDocumento(c.contratada.documento)}` : "", c.contratada_assinatura, c.contratada_assinou_em)}
          </div>
          ${registroAssinaturas(c)}
        </div>
      </article>`;
  }

  /* ---------- QUADRO DE ASSINATURA ---------- */
  // Um <canvas> onde dá pra assinar com o dedo (celular) ou o mouse.

  function criarPadAssinatura(canvas, aoMudar) {
    const ctx = canvas.getContext("2d");
    let desenhando = false, vazio = true, ultimo = null;

    function ajustarTamanho() {
      const escala = window.devicePixelRatio || 1;
      const largura = canvas.clientWidth, altura = canvas.clientHeight;
      const copia = vazio ? null : canvas.toDataURL();
      canvas.width = Math.round(largura * escala);
      canvas.height = Math.round(altura * escala);
      ctx.setTransform(escala, 0, 0, escala, 0, 0);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#1f2a5c";
      ctx.lineWidth = 2.4;
      if (copia) {
        const img = new Image();
        img.onload = () => ctx.drawImage(img, 0, 0, largura, altura);
        img.src = copia;
      }
    }

    function ponto(evento) {
      const r = canvas.getBoundingClientRect();
      return { x: evento.clientX - r.left, y: evento.clientY - r.top };
    }

    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", (e) => {
      desenhando = true;
      ultimo = ponto(e);
      canvas.setPointerCapture(e.pointerId);
      ctx.beginPath();
      ctx.arc(ultimo.x, ultimo.y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fill();
      if (vazio) { vazio = false; if (aoMudar) aoMudar(); }
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!desenhando) return;
      const atual = ponto(e);
      ctx.beginPath();
      ctx.moveTo(ultimo.x, ultimo.y);
      ctx.lineTo(atual.x, atual.y);
      ctx.stroke();
      ultimo = atual;
    });
    const parar = () => { desenhando = false; };
    canvas.addEventListener("pointerup", parar);
    canvas.addEventListener("pointercancel", parar);
    canvas.addEventListener("pointerleave", parar);

    ajustarTamanho();
    window.addEventListener("resize", ajustarTamanho);

    return {
      limpar() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        vazio = true;
        if (aoMudar) aoMudar();
      },
      vazio: () => vazio,
      // Recorta o espaço em branco em volta e devolve um PNG.
      paraImagem() {
        if (vazio) return "";
        const { width, height } = canvas;
        const dados = ctx.getImageData(0, 0, width, height).data;
        let minX = width, minY = height, maxX = -1, maxY = -1;
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            if (dados[(y * width + x) * 4 + 3] > 10) {
              if (x < minX) minX = x; if (x > maxX) maxX = x;
              if (y < minY) minY = y; if (y > maxY) maxY = y;
            }
          }
        }
        if (maxX < 0) return "";
        const margem = 8;
        minX = Math.max(0, minX - margem); minY = Math.max(0, minY - margem);
        maxX = Math.min(width - 1, maxX + margem); maxY = Math.min(height - 1, maxY + margem);
        const largura = maxX - minX + 1, altura = maxY - minY + 1;
        // Limita o tamanho final pra imagem não ficar pesada.
        const fator = Math.min(1, 600 / largura, 200 / altura);
        const saida = document.createElement("canvas");
        saida.width = Math.max(1, Math.round(largura * fator));
        saida.height = Math.max(1, Math.round(altura * fator));
        saida.getContext("2d").drawImage(canvas, minX, minY, largura, altura, 0, 0, saida.width, saida.height);
        return saida.toDataURL("image/png");
      },
    };
  }

  return {
    TITULO, CAMPOS_PADRAO, MODELO_CLAUSULAS, VARIAVEIS,
    renderHtml, renderHtmlTextoGuardado, textoPlano, sha256,
    criarPadAssinatura, formatarDocumento, valorPorExtenso, dataHora, moeda, esc,
  };
})();
