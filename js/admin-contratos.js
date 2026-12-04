/* =========================================================
   ADMIN-CONTRATOS.JS
   Aba "Contratos": monta um contrato pra cada marca (dados da
   marca, o combinado e as cláusulas, tudo editável), você assina
   com a sua assinatura salva e gera um link. A marca abre o link,
   lê, desenha a assinatura e pronto: o contrato fica travado,
   com registro de data, hora, IP e o hash do texto.

   O documento em si (modelo de cláusulas, prévia, texto que
   recebe o hash) mora em js/contrato-doc.js, compartilhado com
   a página pública contrato/index.html.
========================================================= */

window.AdminContratos = (function () {

  const Doc = window.ContratoDoc;

  const CAMPOS = [
    "marca_nome", "marca_documento", "marca_endereco", "marca_representante", "marca_representante_documento",
    "marca_email", "marca_whatsapp", "entregaveis", "valor", "prazo_entrega", "ajustes", "uso_imagem", "pagamento", "foro",
  ];
  const CAMPOS_CONFIG = ["nome", "documento", "endereco", "email", "instagram", "chave_pix", "cidade"];

  const STATUS = {
    rascunho:    { texto: "Rascunho", classe: "pilula-lead" },
    enviado:     { texto: "Aguardando assinatura", classe: "pilula-conversando" },
    visualizado: { texto: "Visualizado pela marca", classe: "pilula-conversando" },
    assinado:    { texto: "Assinado", classe: "pilula-cliente" },
  };

  let config = {};
  let contratosCache = [];
  let propostasCache = [];
  let contratoAtual = null;     // linha do banco que está aberta (null = novo)
  let propostaIdAtual = null;
  let clausulasAtual = [];
  let ultimoCampoTexto = null;  // onde os botões de {variável} escrevem
  let modoAba = "editar";

  function $(id) { return document.getElementById(id); }
  function copia(obj) { return JSON.parse(JSON.stringify(obj)); }

  /* =========================================================
     TELA
  ========================================================= */

  async function render(container) {
    container.innerHTML = `
      <div class="cartao">
        <div class="grupo-modo-prospeccao" style="margin-bottom:12px;">
          <button type="button" class="botao-modo-prospeccao ativo" id="botaoAbaEditarCont">Editar</button>
          <button type="button" class="botao-modo-prospeccao" id="botaoAbaPreviaCont">Prévia</button>
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
          <button type="button" class="btn btn-secundario" id="botaoMeusDadosCont">${ICONES.lapis(16)} Meus dados e assinatura</button>
          <span id="textoMeusDadosCont" style="font-size:.8rem; color:var(--tinta-suave); cursor:pointer;" title="Abrir meus dados"></span>
          <button type="button" class="btn btn-secundario" id="botaoNovoCont" style="margin-left:auto;">${ICONES.mais(16)} Novo contrato</button>
        </div>
      </div>

      <div id="avisoCont"></div>

      <div id="areaEditarCont">
        <fieldset class="campos-contrato" id="camposCont">
          <div class="cartao">
            <h2>Marca (contratante)</h2>
            <div class="campo-admin" id="caixaPuxarPropostaCont">
              <label for="campoPuxarPropostaCont">Puxar dados de uma proposta (opcional)</label>
              <select id="campoPuxarPropostaCont"><option value="">Escolha uma proposta...</option></select>
            </div>
            <div class="linha-campos">
              <div class="campo-admin">
                <label for="campo_marca_nome">Nome da marca ou razão social</label>
                <input id="campo_marca_nome" placeholder="Ex: Nagaru Acessórios Ltda.">
              </div>
              <div class="campo-admin">
                <label for="campo_marca_documento">CNPJ (ou CPF)</label>
                <input id="campo_marca_documento" inputmode="numeric" placeholder="00.000.000/0000-00">
              </div>
            </div>
            <div class="campo-admin">
              <label for="campo_marca_endereco">Endereço</label>
              <input id="campo_marca_endereco" placeholder="Rua, número, bairro, cidade/UF, CEP">
            </div>
            <div class="linha-campos">
              <div class="campo-admin">
                <label for="campo_marca_representante">Quem assina pela marca (opcional)</label>
                <input id="campo_marca_representante" placeholder="Nome completo">
              </div>
              <div class="campo-admin">
                <label for="campo_marca_representante_documento">CPF de quem assina (opcional)</label>
                <input id="campo_marca_representante_documento" inputmode="numeric" placeholder="000.000.000-00">
              </div>
            </div>
            <div class="linha-campos">
              <div class="campo-admin">
                <label for="campo_marca_email">E-mail da marca</label>
                <input id="campo_marca_email" type="email" placeholder="contato@marca.com.br">
              </div>
              <div class="campo-admin">
                <label for="campo_marca_whatsapp">WhatsApp (opcional)</label>
                <input id="campo_marca_whatsapp" placeholder="(11) 90000-0000">
              </div>
            </div>
          </div>

          <div class="cartao">
            <h2>O combinado</h2>
            <div class="campo-admin">
              <label for="campo_entregaveis">Entregáveis (um por linha)</label>
              <textarea id="campo_entregaveis" style="min-height:80px;"></textarea>
            </div>
            <div class="linha-campos">
              <div class="campo-admin">
                <label for="campo_valor">Valor total (R$)</label>
                <input id="campo_valor" type="number" min="0" step="0.01">
                <span id="textoExtensoCont" style="font-size:.76rem; color:var(--tinta-suave);"></span>
              </div>
              <div class="campo-admin">
                <label for="campo_prazo_entrega">Prazo de entrega</label>
                <input id="campo_prazo_entrega">
              </div>
            </div>
            <div class="linha-campos">
              <div class="campo-admin">
                <label for="campo_ajustes">Ajustes incluídos</label>
                <input id="campo_ajustes">
              </div>
              <div class="campo-admin">
                <label for="campo_uso_imagem">Uso de imagem</label>
                <input id="campo_uso_imagem">
              </div>
            </div>
            <div class="linha-campos">
              <div class="campo-admin">
                <label for="campo_pagamento">Forma de pagamento</label>
                <input id="campo_pagamento">
              </div>
              <div class="campo-admin">
                <label for="campo_foro">Foro (cidade/UF)</label>
                <input id="campo_foro" placeholder="Ex: Santo Antônio da Platina/PR">
              </div>
            </div>
          </div>

          <div class="cartao">
            <div class="barra-filtros" style="margin-bottom:6px;">
              <h2 style="flex:1;">Cláusulas</h2>
              <button type="button" class="btn btn-secundario" id="botaoRestaurarModeloCont">Voltar pro meu modelo</button>
              <button type="button" class="btn btn-secundario" id="botaoSalvarModeloCont">Salvar como meu modelo</button>
            </div>
            <p style="font-size:.8rem; color:var(--tinta-suave); margin:0 0 4px;">Clique num campo de texto e depois numa variável pra inserir. Elas são trocadas pelos dados acima.</p>
            <div class="variaveis-contrato" id="variaveisCont">
              ${Doc.VARIAVEIS.map(([v, rotulo]) => `<button type="button" data-variavel="${v}" title="${attrEsc(rotulo)}">${v}</button>`).join("")}
            </div>
            <div id="areaClausulasCont"></div>
            <button type="button" class="btn btn-secundario" id="botaoAddClausulaCont">${ICONES.mais(16)} Adicionar cláusula</button>
          </div>
        </fieldset>

        <div class="cartao cartao-acoes-contrato" id="cartaoAcoesCont">
          <div class="carimbo-assinado" id="carimboCont" hidden>${ICONES.checklist(16)} Assinado</div>
          <div style="display:flex; gap:10px; flex-wrap:wrap;" id="botoesAcaoCont"></div>
          <div id="areaLinkCont" style="margin-top:12px;"></div>
        </div>
      </div>

      <div id="areaPreviaCont" hidden>
        <div style="max-width:780px; margin:0 auto 20px;" id="previaCont"></div>
      </div>

      <div class="cartao" style="margin-top:20px;">
        <div class="barra-filtros">
          <h2 style="flex:1;">Contratos</h2>
          <div class="campo-busca">
            ${ICONES.busca(16)}
            <input type="text" id="campoBuscaCont" placeholder="Buscar por marca">
          </div>
        </div>
        <div class="tabela-wrap">
          <table class="tabela-admin">
            <thead><tr><th>Marca</th><th>Valor</th><th>Status</th><th>Criado em</th><th></th></tr></thead>
            <tbody id="corpoHistoricoCont"><tr><td colspan="5" class="vazio-explicativo">Carregando...</td></tr></tbody>
          </table>
        </div>
      </div>
    `;

    ligarEventos();

    const [configRes, contratosRes, propostasRes] = await Promise.all([
      window.banco.from("contratos_config").select("*").eq("id", 1).maybeSingle(),
      window.banco.from("contratos").select("*").order("criado_em", { ascending: false }),
      window.banco.from("propostas").select("id, cliente_nome, cliente_whatsapp, itens, total, prazo_entrega, formas_pagamento, criado_em").order("criado_em", { ascending: false }),
    ]);

    if (configRes.error) avisoFaltando(container, "contratos_config (rode o adicionar-contratos.sql)", configRes.error);
    if (contratosRes.error) avisoFaltando(container, "contratos (rode o adicionar-contratos.sql)", contratosRes.error);

    config = configRes.data || {};
    contratosCache = contratosRes.data || [];
    propostasCache = propostasRes.error ? [] : (propostasRes.data || []);

    renderOpcoesPropostas();
    atualizarResumoMeusDados();
    novoContrato();
    renderHistorico();
  }

  function ligarEventos() {
    $("botaoAbaEditarCont").addEventListener("click", () => alternarAba("editar"));
    $("botaoAbaPreviaCont").addEventListener("click", () => alternarAba("previa"));
    $("botaoMeusDadosCont").addEventListener("click", abrirMeusDados);
    $("textoMeusDadosCont").addEventListener("click", abrirMeusDados);
    $("botaoNovoCont").addEventListener("click", () => { novoContrato(); mostrarToast("Contrato novo, em branco"); });
    $("campoPuxarPropostaCont").addEventListener("change", puxarDaProposta);
    $("botaoAddClausulaCont").addEventListener("click", () => {
      clausulasAtual.push({ titulo: "", texto: "" });
      renderClausulas();
      const inputs = document.querySelectorAll("[data-clausula-titulo]");
      if (inputs.length) inputs[inputs.length - 1].focus();
    });
    $("botaoRestaurarModeloCont").addEventListener("click", () => {
      if (!confirm("Trocar as cláusulas deste contrato pelo seu modelo? O que você mudou aqui nas cláusulas se perde.")) return;
      clausulasAtual = copia(modeloDeClausulas());
      renderClausulas();
    });
    $("botaoSalvarModeloCont").addEventListener("click", salvarComoModelo);
    $("campo_valor").addEventListener("input", atualizarExtenso);
    $("campoBuscaCont").addEventListener("input", () => renderHistorico($("campoBuscaCont").value));

    $("variaveisCont").querySelectorAll("[data-variavel]").forEach((botao) => {
      botao.addEventListener("mousedown", (e) => e.preventDefault()); // não tira o foco do campo
      botao.addEventListener("click", () => inserirVariavel(botao.dataset.variavel));
    });
    document.querySelectorAll("#camposCont input, #camposCont textarea").forEach((campo) => {
      campo.addEventListener("focus", () => { ultimoCampoTexto = campo; });
    });
  }

  function alternarAba(modo) {
    modoAba = modo;
    $("botaoAbaEditarCont").classList.toggle("ativo", modo === "editar");
    $("botaoAbaPreviaCont").classList.toggle("ativo", modo === "previa");
    $("areaEditarCont").hidden = modo !== "editar";
    $("areaPreviaCont").hidden = modo !== "previa";
    if (modo === "previa") $("previaCont").innerHTML = Doc.renderHtml(contratoParaDocumento(), config);
  }

  /* =========================================================
     FORMULÁRIO
  ========================================================= */

  function modeloDeClausulas() {
    return Array.isArray(config.clausulas_padrao) && config.clausulas_padrao.length ? config.clausulas_padrao : Doc.MODELO_CLAUSULAS;
  }

  function novoContrato() {
    contratoAtual = null;
    propostaIdAtual = null;
    CAMPOS.forEach((campo) => { $("campo_" + campo).value = ""; });
    $("campo_entregaveis").value = Doc.CAMPOS_PADRAO.entregaveis;
    $("campo_prazo_entrega").value = Doc.CAMPOS_PADRAO.prazo_entrega;
    $("campo_ajustes").value = Doc.CAMPOS_PADRAO.ajustes;
    $("campo_uso_imagem").value = Doc.CAMPOS_PADRAO.uso_imagem;
    $("campo_pagamento").value = Doc.CAMPOS_PADRAO.pagamento;
    $("campo_foro").value = config.cidade || "";
    $("campoPuxarPropostaCont").value = "";
    clausulasAtual = copia(modeloDeClausulas());
    renderClausulas();
    atualizarExtenso();
    atualizarEstado();
    alternarAba("editar");
  }

  function abrirContrato(c) {
    contratoAtual = c;
    propostaIdAtual = c.proposta_id || null;
    CAMPOS.forEach((campo) => { $("campo_" + campo).value = c[campo] ?? ""; });
    $("campoPuxarPropostaCont").value = "";
    clausulasAtual = Array.isArray(c.clausulas) && c.clausulas.length ? copia(c.clausulas) : copia(modeloDeClausulas());
    renderClausulas();
    atualizarExtenso();
    atualizarEstado();
    alternarAba("editar");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function dadosDoFormulario() {
    const dados = {};
    CAMPOS.forEach((campo) => { dados[campo] = $("campo_" + campo).value.trim(); });
    dados.valor = Number(dados.valor) || 0;
    dados.clausulas = clausulasAtual
      .map((cl) => ({ titulo: (cl.titulo || "").trim(), texto: (cl.texto || "").trim() }))
      .filter((cl) => cl.titulo || cl.texto);
    dados.proposta_id = propostaIdAtual;
    return dados;
  }

  // O que vai pra prévia: o formulário + as assinaturas que já existirem.
  function contratoParaDocumento() {
    const base = contratoAtual ? { ...contratoAtual } : {};
    if (!contratoAtual || !contratoAtual.contratada_assinou_em) Object.assign(base, dadosDoFormulario());
    return base;
  }

  function atualizarExtenso() {
    const valor = Number($("campo_valor").value) || 0;
    $("textoExtensoCont").textContent = valor > 0 ? Doc.valorPorExtenso(valor) : "";
  }

  function inserirVariavel(variavel) {
    const campo = ultimoCampoTexto && document.body.contains(ultimoCampoTexto) ? ultimoCampoTexto : null;
    if (!campo || campo.disabled) {
      mostrarToast("Clique primeiro no texto onde a variável vai entrar", "erro");
      return;
    }
    const inicio = campo.selectionStart ?? campo.value.length;
    const fim = campo.selectionEnd ?? campo.value.length;
    campo.value = campo.value.slice(0, inicio) + variavel + campo.value.slice(fim);
    campo.selectionStart = campo.selectionEnd = inicio + variavel.length;
    campo.dispatchEvent(new Event("input"));
    campo.focus();
  }

  /* ---------- cláusulas ---------- */

  function renderClausulas() {
    const area = $("areaClausulasCont");
    if (!clausulasAtual.length) {
      area.innerHTML = `<p class="vazio-explicativo" style="text-align:left; padding:8px 0;">Nenhuma cláusula. Adicione uma ou volte pro seu modelo.</p>`;
      return;
    }
    area.innerHTML = clausulasAtual.map((cl, i) => `
      <div class="clausula-editor">
        <div class="clausula-editor-topo">
          <span class="numero">Cláusula ${i + 1}</span>
          <input data-clausula-titulo="${i}" value="${attrEsc(cl.titulo)}" placeholder="Título da cláusula">
          <button type="button" class="btn-icone" data-subir="${i}" title="Subir" ${i === 0 ? "disabled" : ""}>${ICONES.subir(16)}</button>
          <button type="button" class="btn-icone" data-descer="${i}" title="Descer" ${i === clausulasAtual.length - 1 ? "disabled" : ""}><span style="display:inline-block; transform:rotate(180deg);">${ICONES.subir(16)}</span></button>
          <button type="button" class="btn-icone" data-remover-clausula="${i}" title="Remover">${ICONES.lixeira(16)}</button>
        </div>
        <textarea data-clausula-texto="${i}" placeholder="Texto da cláusula. Cada linha vira um parágrafo.">${escapeHtml(cl.texto)}</textarea>
      </div>`).join("");

    area.querySelectorAll("[data-clausula-titulo]").forEach((input) => {
      input.addEventListener("input", () => { clausulasAtual[Number(input.dataset.clausulaTitulo)].titulo = input.value; });
      input.addEventListener("focus", () => { ultimoCampoTexto = input; });
    });
    area.querySelectorAll("[data-clausula-texto]").forEach((textarea) => {
      textarea.addEventListener("input", () => { clausulasAtual[Number(textarea.dataset.clausulaTexto)].texto = textarea.value; });
      textarea.addEventListener("focus", () => { ultimoCampoTexto = textarea; });
    });
    area.querySelectorAll("[data-subir]").forEach((b) => b.addEventListener("click", () => moverClausula(Number(b.dataset.subir), -1)));
    area.querySelectorAll("[data-descer]").forEach((b) => b.addEventListener("click", () => moverClausula(Number(b.dataset.descer), 1)));
    area.querySelectorAll("[data-remover-clausula]").forEach((b) => b.addEventListener("click", () => {
      const i = Number(b.dataset.removerClausula);
      const titulo = clausulasAtual[i].titulo || `cláusula ${i + 1}`;
      if (!confirm(`Remover "${titulo}"?`)) return;
      clausulasAtual.splice(i, 1);
      renderClausulas();
    }));
  }

  function moverClausula(i, direcao) {
    const j = i + direcao;
    if (j < 0 || j >= clausulasAtual.length) return;
    [clausulasAtual[i], clausulasAtual[j]] = [clausulasAtual[j], clausulasAtual[i]];
    renderClausulas();
  }

  async function salvarComoModelo() {
    const clausulas = dadosDoFormulario().clausulas;
    if (!clausulas.length) { mostrarToast("Não tem cláusula pra salvar", "erro"); return; }
    if (!confirm("Salvar estas cláusulas como o seu modelo? Todo contrato novo vai começar com elas.")) return;
    const { data, error } = await window.banco.from("contratos_config").upsert({ id: 1, clausulas_padrao: clausulas, atualizado_em: new Date().toISOString() }).select().single();
    if (error) { mostrarToast("Não consegui salvar o modelo: " + error.message, "erro"); return; }
    config = data;
    mostrarToast("Modelo salvo. Os próximos contratos começam com estas cláusulas.");
  }

  /* ---------- puxar da proposta ---------- */

  function renderOpcoesPropostas() {
    const select = $("campoPuxarPropostaCont");
    if (!propostasCache.length) { $("caixaPuxarPropostaCont").hidden = true; return; }
    select.innerHTML = `<option value="">Escolha uma proposta...</option>` + propostasCache.map((p) =>
      `<option value="${p.id}">${escapeHtml(p.cliente_nome)} · ${formatarMoeda(p.total)} · ${formatarData(p.criado_em)}</option>`).join("");
  }

  function puxarDaProposta() {
    const p = propostasCache.find((x) => x.id === $("campoPuxarPropostaCont").value);
    if (!p) return;
    propostaIdAtual = p.id;
    $("campo_marca_nome").value = p.cliente_nome || "";
    if (p.cliente_whatsapp) $("campo_marca_whatsapp").value = p.cliente_whatsapp;
    $("campo_valor").value = Number(p.total) || 0;
    if (p.prazo_entrega) $("campo_prazo_entrega").value = p.prazo_entrega;
    if (p.formas_pagamento) $("campo_pagamento").value = p.formas_pagamento.replace(/\s*\n+\s*/g, "; ");
    const itens = (Array.isArray(p.itens) ? p.itens : []).filter((i) => (i.descricao || "").trim());
    if (itens.length) {
      $("campo_entregaveis").value = itens.map((i) => {
        const q = Number(i.quantidade) || 1;
        return (q > 1 ? `${q}x ` : "") + i.descricao.trim();
      }).join("\n");
    }
    atualizarExtenso();
    mostrarToast("Dados da proposta preenchidos. Complete CNPJ, endereço e e-mail da marca.");
  }

  /* =========================================================
     ESTADO (rascunho, aguardando, assinado) E BOTÕES
  ========================================================= */

  function estadoAtual() {
    if (!contratoAtual || !contratoAtual.contratada_assinou_em) return "rascunho";
    if (contratoAtual.assinado_em) return "assinado";
    return "aguardando";
  }

  function atualizarEstado() {
    const estado = estadoAtual();
    $("camposCont").disabled = estado !== "rascunho";

    const aviso = $("avisoCont");
    if (estado === "aguardando") {
      const visto = contratoAtual.visualizado_em ? ` A marca abriu o link em ${Doc.dataHora(contratoAtual.visualizado_em)}.` : " A marca ainda não abriu o link.";
      aviso.innerHTML = `
        <div class="aviso-contrato info">
          <span>Você assinou em ${escapeHtml(Doc.dataHora(contratoAtual.contratada_assinou_em))} e o contrato está aguardando a marca.${escapeHtml(visto)}</span>
          <button type="button" class="btn btn-secundario" id="botaoDesassinarCont">${ICONES.lapis(16)} Editar contrato</button>
        </div>`;
      $("botaoDesassinarCont").addEventListener("click", desassinar);
    } else if (estado === "assinado") {
      aviso.innerHTML = `
        <div class="aviso-contrato ok">
          <span>Assinado pela marca: ${escapeHtml(contratoAtual.assinante_nome)} (${escapeHtml(Doc.formatarDocumento(contratoAtual.assinante_documento))}), em ${escapeHtml(Doc.dataHora(contratoAtual.assinado_em))}. O contrato está travado e não pode mais ser alterado.</span>
        </div>`;
    } else {
      aviso.innerHTML = "";
    }

    $("carimboCont").hidden = estado !== "assinado";

    const botoes = $("botoesAcaoCont");
    if (estado === "rascunho") {
      botoes.innerHTML = `
        <button type="button" class="btn btn-secundario" id="botaoSalvarCont">Salvar rascunho</button>
        <button type="button" class="btn btn-primario" id="botaoAssinarCont">${ICONES.lapis(16)} Assinar e gerar link</button>
        <button type="button" class="btn btn-secundario" id="botaoVerPreviaCont">Ver prévia</button>`;
      $("botaoSalvarCont").addEventListener("click", () => salvarRascunho(false));
      $("botaoAssinarCont").addEventListener("click", assinarEGerarLink);
      $("botaoVerPreviaCont").addEventListener("click", () => { alternarAba("previa"); window.scrollTo({ top: 0, behavior: "smooth" }); });
      $("areaLinkCont").innerHTML = "";
    } else {
      botoes.innerHTML = `
        ${estado === "aguardando" ? `
          <button type="button" class="btn btn-primario" id="botaoWhatsappCont">${ICONES.whatsapp(16)} Enviar por WhatsApp</button>
          <button type="button" class="btn btn-secundario" id="botaoEmailCont">${ICONES.envelope(16)} Enviar por e-mail</button>` : ""}
        <button type="button" class="btn btn-secundario" id="botaoPdfCont">${ICONES.baixar(16)} Baixar PDF</button>
        <button type="button" class="btn btn-secundario" id="botaoDuplicarCont">${ICONES.copiar(16)} Duplicar pra outra marca</button>`;
      if (estado === "aguardando") {
        $("botaoWhatsappCont").addEventListener("click", enviarPorWhatsapp);
        $("botaoEmailCont").addEventListener("click", enviarPorEmail);
      }
      $("botaoPdfCont").addEventListener("click", () => window.open(linkPublico(contratoAtual.token, "imprimir=1"), "_blank", "noopener"));
      $("botaoDuplicarCont").addEventListener("click", () => duplicar(contratoAtual.id));
      mostrarLink(contratoAtual.token);
    }
  }

  /* =========================================================
     SALVAR / ASSINAR / DESASSINAR
  ========================================================= */

  async function salvarRascunho(silencioso) {
    const dados = dadosDoFormulario();
    if (!dados.marca_nome) {
      mostrarToast("Preencha o nome da marca antes de salvar", "erro");
      $("campo_marca_nome").focus();
      return null;
    }

    let resultado;
    if (contratoAtual) {
      resultado = await window.banco.from("contratos").update(dados).eq("id", contratoAtual.id).select().single();
    } else {
      resultado = await window.banco.from("contratos").insert({ ...dados, status: "rascunho" }).select().single();
    }
    if (resultado.error) {
      mostrarToast("Não consegui salvar: " + resultado.error.message, "erro");
      return null;
    }
    contratoAtual = resultado.data;
    await recarregarLista();
    if (!silencioso) mostrarToast("Rascunho salvo");
    return contratoAtual;
  }

  function faltandoParaAssinar(dados) {
    const faltando = [];
    if (!dados.marca_nome) faltando.push("nome da marca");
    if (!dados.valor) faltando.push("valor");
    if (!dados.entregaveis) faltando.push("entregáveis");
    if (!dados.clausulas.length) faltando.push("cláusulas");
    return faltando;
  }

  function faltandoMeusDados() {
    const faltando = [];
    if (!(config.nome || "").trim()) faltando.push("seu nome");
    if (![11, 14].includes(String(config.documento || "").replace(/\D/g, "").length)) faltando.push("seu CPF ou CNPJ");
    if (!config.assinatura) faltando.push("sua assinatura");
    return faltando;
  }

  async function assinarEGerarLink() {
    const dados = dadosDoFormulario();
    const faltaContrato = faltandoParaAssinar(dados);
    if (faltaContrato.length) { mostrarToast("Falta preencher: " + faltaContrato.join(", "), "erro"); return; }

    const faltaMeus = faltandoMeusDados();
    if (faltaMeus.length) {
      mostrarToast("Antes de assinar, complete: " + faltaMeus.join(", "), "erro");
      abrirMeusDados();
      return;
    }

    if (!dados.marca_documento || !dados.marca_endereco) {
      if (!confirm("O CNPJ ou o endereço da marca está em branco. Quer assinar mesmo assim? (Dá pra mandar sem, mas o contrato fica mais fraco.)")) return;
    }
    if (!confirm(`Assinar o contrato com ${dados.marca_nome} e gerar o link?\n\nDepois de assinado, o texto fica travado. Se precisar mudar, use "Editar contrato" (isso tira a sua assinatura e você assina de novo).`)) return;

    const salvo = await salvarRascunho(true);
    if (!salvo) return;

    const agora = new Date().toISOString();
    const minhaFoto = {};
    CAMPOS_CONFIG.forEach((campo) => { minhaFoto[campo] = (config[campo] || "").trim(); });
    const paraTexto = { ...salvo, contratada: minhaFoto, contratada_assinou_em: agora };

    const { data, error } = await window.banco.from("contratos").update({
      contratada: minhaFoto,
      contratada_assinatura: config.assinatura,
      contratada_assinou_em: agora,
      texto_final: Doc.textoPlano(paraTexto, config, agora),
      status: "enviado",
      visualizado_em: null,
    }).eq("id", salvo.id).select().single();

    if (error) { mostrarToast("Não consegui assinar: " + error.message, "erro"); return; }
    contratoAtual = data;
    await recarregarLista();
    atualizarEstado();
    const link = linkPublico(contratoAtual.token);
    try {
      await navigator.clipboard.writeText(link);
      mostrarToast("Assinado! O link já foi copiado, é só colar pra marca.");
    } catch (e) {
      mostrarToast("Assinado! Copie o link abaixo e mande pra marca.");
    }
    $("cartaoAcoesCont").scrollIntoView({ behavior: "smooth", block: "center" });
    $("campoLinkCont").select();
  }

  async function desassinar() {
    if (!confirm("Editar o contrato tira a sua assinatura. Enquanto você não assinar de novo, o link mostra que o contrato está sendo ajustado. Continuar?")) return;
    const { data, error } = await window.banco.from("contratos").update({
      contratada: null,
      contratada_assinatura: null,
      contratada_assinou_em: null,
      texto_final: null,
      visualizado_em: null,
      status: "rascunho",
    }).eq("id", contratoAtual.id).select().single();
    if (error) { mostrarToast("Não consegui liberar a edição: " + error.message, "erro"); return; }
    contratoAtual = data;
    await recarregarLista();
    atualizarEstado();
    mostrarToast("Liberado pra editar. Quando terminar, assine de novo.");
  }

  /* =========================================================
     LINK / ENVIO
  ========================================================= */

  function linkPublico(token, extra) {
    const base = window.location.origin + window.location.pathname.replace(/admin\/.*$/, "contrato/");
    return `${base}?id=${encodeURIComponent(token)}${extra ? "&" + extra : ""}`;
  }

  function mostrarLink(token) {
    const assinado = estadoAtual() === "assinado";
    $("areaLinkCont").innerHTML = `
      <div class="caixa-link-contrato">
        <label for="campoLinkCont">${assinado ? "Link do contrato assinado (a marca também consegue baixar o PDF por ele)" : "Link pra enviar à marca"}</label>
        <div class="caixa-link-contrato-linha">
          <input id="campoLinkCont" readonly value="${attrEsc(linkPublico(token))}">
          <button type="button" class="btn btn-primario" id="botaoCopiarLinkCont">${ICONES.copiar(16)} Copiar link</button>
          <a class="btn btn-secundario" href="${attrEsc(linkPublico(token))}" target="_blank" rel="noopener">Abrir</a>
        </div>
      </div>`;
    $("campoLinkCont").addEventListener("focus", (e) => e.target.select());
    $("botaoCopiarLinkCont").addEventListener("click", () => {
      navigator.clipboard.writeText(linkPublico(token))
        .then(() => mostrarToast("Link copiado. Agora é só colar pra marca."))
        .catch(() => mostrarToast("Não consegui copiar sozinho, selecione o texto", "erro"));
    });
  }

  function mensagemEnvio() {
    return `Oi! Segue o contrato da nossa parceria pra você ler e assinar online, leva 1 minutinho e não precisa de gov.br: ${linkPublico(contratoAtual.token)}`;
  }

  function enviarPorWhatsapp() {
    const digitos = (contratoAtual.marca_whatsapp || "").replace(/\D/g, "");
    const numero = digitos ? (digitos.length <= 11 ? "55" + digitos : digitos) : "";
    window.open(`https://wa.me/${numero}?text=${encodeURIComponent(mensagemEnvio())}`, "_blank", "noopener");
  }

  function enviarPorEmail() {
    const assunto = `Contrato de parceria · ${contratoAtual.marca_nome} × Laura Oliveira`;
    const corpo = `${mensagemEnvio()}\n\nQualquer dúvida, é só me chamar.\n\nLaura Oliveira`;
    window.location.href = `mailto:${encodeURIComponent(contratoAtual.marca_email || "")}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(corpo)}`;
  }

  /* =========================================================
     MEUS DADOS E ASSINATURA
  ========================================================= */

  function atualizarResumoMeusDados() {
    const falta = faltandoMeusDados();
    $("textoMeusDadosCont").textContent = falta.length ? "Falta: " + falta.join(", ") : `${config.nome} · assinatura salva`;
    $("textoMeusDadosCont").style.color = falta.length ? "var(--terracota-escuro)" : "var(--tinta-suave)";
  }

  // O endereço fica guardado num texto só (é assim que entra no contrato),
  // montado a partir de rua, número, bairro, cidade e CEP.
  function montarEndereco(p) {
    const partes = [];
    if (p.rua) partes.push(p.rua);
    if (p.numero) partes.push("nº " + p.numero.replace(/\s*,\s*/g, " - "));
    if (p.bairro) partes.push("bairro " + p.bairro);
    if (p.cidade) partes.push(p.cidade);
    if (p.cep) partes.push("CEP " + p.cep);
    return partes.join(", ");
  }

  function separarEndereco(texto) {
    const t = String(texto || "");
    const pega = (re) => { const m = t.match(re); return m ? m[1].trim() : ""; };
    const numero = pega(/,\s*nº\s*([^,]+)/i);
    const bairro = pega(/,\s*bairro\s+([^,]+)/i);
    const cep = pega(/CEP\s*([\d.\-]+)/i);
    let rua = t;
    if (numero || bairro || cep) rua = t.split(/,\s*(?:nº|bairro|CEP)/i)[0];
    return { rua: rua.trim(), numero, bairro, cep };
  }

  function formatarCep(cep) {
    const d = String(cep || "").replace(/\D/g, "");
    return d.length === 8 ? d.replace(/(\d{5})(\d{3})/, "$1-$2") : String(cep || "").trim();
  }

  function abrirMeusDados() {
    const end = separarEndereco(config.endereco);
    const docSalvo = String(config.documento || "");
    const digitosSalvos = docSalvo.replace(/\D/g, "");
    const digitosPix = String(config.chave_pix || "").replace(/\D/g, "");
    let documentoSugerido = docSalvo;
    let avisoDocumento = "";
    if (docSalvo && ![11, 14].includes(digitosSalvos.length)) {
      if (digitosSalvos.length === 8 && digitosPix.length === 14 && digitosPix.startsWith(digitosSalvos)) {
        // Nome de MEI ("60.311.622 FULANA") traz só o começo do CNPJ; o CNPJ completo é a chave Pix.
        documentoSugerido = Doc.formatarDocumento(digitosPix);
        avisoDocumento = `Corrigi pra o CNPJ completo (estava "${docSalvo}"). Confira e clique em Salvar.`;
      } else {
        avisoDocumento = `O que está salvo ("${docSalvo}") tem ${digitosSalvos.length} números. Coloque só o CPF (11 números) ou o CNPJ completo (14 números).`;
      }
    }
    abrirModalAdmin("Meus dados e assinatura", `
      <p style="font-size:.82rem; color:var(--tinta-suave); margin:0 0 14px;">Estes dados entram como "Contratada" em todo contrato. Ficam guardados no banco, protegidos pelo seu login (não aparecem no código do site).</p>
      <div class="campo-admin"><label for="meu_nome">Nome completo</label><input id="meu_nome" value="${attrEsc(config.nome)}"></div>
      <div class="linha-campos">
        <div class="campo-admin"><label for="meu_documento">CPF ou CNPJ (só os números)</label><input id="meu_documento" inputmode="numeric" placeholder="00.000.000/0000-00" value="${attrEsc(documentoSugerido)}">${avisoDocumento ? `<span style="font-size:.76rem; color:var(--terracota-escuro);">${escapeHtml(avisoDocumento)}</span>` : ""}</div>
        <div class="campo-admin"><label for="meu_chave_pix">Chave Pix</label><input id="meu_chave_pix" value="${attrEsc(config.chave_pix)}"></div>
      </div>
      <div class="linha-campos" style="grid-template-columns: 2fr 1fr;">
        <div class="campo-admin"><label for="meu_rua">Rua</label><input id="meu_rua" value="${attrEsc(end.rua)}" placeholder="Rua José Corrêa Gomes"></div>
        <div class="campo-admin"><label for="meu_numero">Número</label><input id="meu_numero" value="${attrEsc(end.numero)}" placeholder="75, casa"></div>
      </div>
      <div class="linha-campos">
        <div class="campo-admin"><label for="meu_bairro">Bairro</label><input id="meu_bairro" value="${attrEsc(end.bairro)}"></div>
        <div class="campo-admin"><label for="meu_cep">CEP</label><input id="meu_cep" inputmode="numeric" value="${attrEsc(end.cep)}" placeholder="00000-000"></div>
      </div>
      <div class="linha-campos">
        <div class="campo-admin"><label for="meu_email">E-mail</label><input id="meu_email" type="email" value="${attrEsc(config.email)}"></div>
        <div class="campo-admin"><label for="meu_instagram">Instagram</label><input id="meu_instagram" value="${attrEsc(config.instagram)}" placeholder="@_alauraoliveira"></div>
      </div>
      <div class="campo-admin"><label for="meu_cidade">Cidade/UF (aparece na data e no foro)</label><input id="meu_cidade" value="${attrEsc(config.cidade)}" placeholder="Santo Antônio da Platina/PR"></div>

      <div class="campo-admin">
        <label>Sua assinatura</label>
        <div id="areaMinhaAssinatura"></div>
      </div>

      <div class="linha-botoes-modal">
        <button type="button" class="btn btn-secundario" id="botaoCancelarMeusDados">Cancelar</button>
        <button type="button" class="btn btn-primario" id="botaoSalvarMeusDados">Salvar</button>
      </div>
    `);

    let pad = null;
    const area = $("areaMinhaAssinatura");

    function mostrarQuadro() {
      area.innerHTML = `
        <div class="quadro-assinatura" id="quadroMinhaAssinatura">
          <canvas id="canvasMinhaAssinatura"></canvas>
          <div class="linha-quadro"></div>
          <div class="dica-quadro">assine aqui com o mouse ou o dedo</div>
        </div>
        <button type="button" class="btn btn-secundario" id="botaoLimparMinhaAssinatura" style="margin-top:8px;">Limpar</button>`;
      pad = Doc.criarPadAssinatura($("canvasMinhaAssinatura"), () => {
        $("quadroMinhaAssinatura").classList.toggle("preenchido", !pad.vazio());
      });
      $("botaoLimparMinhaAssinatura").addEventListener("click", () => pad.limpar());
    }

    if (config.assinatura) {
      area.innerHTML = `
        <div class="quadro-assinatura" style="display:flex; justify-content:center; align-items:center; height:120px;">
          <img src="${attrEsc(config.assinatura)}" alt="Sua assinatura" style="max-height:90px; max-width:90%;">
        </div>
        <button type="button" class="btn btn-secundario" id="botaoRefazerAssinatura" style="margin-top:8px;">Desenhar de novo</button>`;
      $("botaoRefazerAssinatura").addEventListener("click", mostrarQuadro);
    } else {
      mostrarQuadro();
    }

    $("botaoCancelarMeusDados").addEventListener("click", fecharModalAdmin);
    $("botaoSalvarMeusDados").addEventListener("click", async () => {
      const dados = { id: 1, atualizado_em: new Date().toISOString() };
      CAMPOS_CONFIG.filter((campo) => campo !== "endereco").forEach((campo) => { dados[campo] = $("meu_" + campo).value.trim(); });
      dados.endereco = montarEndereco({
        rua: $("meu_rua").value.trim(),
        numero: $("meu_numero").value.trim().replace(/^n[ºo°.]*\s*/i, ""),
        bairro: $("meu_bairro").value.trim(),
        cidade: dados.cidade,
        cep: formatarCep($("meu_cep").value),
      });
      if (pad && !pad.vazio()) dados.assinatura = pad.paraImagem();

      const digitosDoc = dados.documento.replace(/\D/g, "");
      if (dados.documento && ![11, 14].includes(digitosDoc.length)) {
        mostrarToast(`No campo CPF ou CNPJ vão só os números: 11 (CPF) ou 14 (CNPJ). Agora tem ${digitosDoc.length}.`, "erro");
        $("meu_documento").focus();
        return;
      }
      if (digitosDoc.length === 11 || digitosDoc.length === 14) dados.documento = Doc.formatarDocumento(digitosDoc);

      const botao = $("botaoSalvarMeusDados");
      botao.disabled = true;
      const { data, error } = await window.banco.from("contratos_config").upsert(dados).select().single();
      botao.disabled = false;
      if (error) { mostrarToast("Não consegui salvar: " + error.message, "erro"); return; }

      const cidadeAntiga = config.cidade;
      config = data;
      if (estadoAtual() === "rascunho" && (!$("campo_foro").value || $("campo_foro").value === cidadeAntiga)) $("campo_foro").value = config.cidade || "";
      atualizarResumoMeusDados();
      fecharModalAdmin();
      mostrarToast("Seus dados foram salvos");
    });
  }

  /* =========================================================
     HISTÓRICO
  ========================================================= */

  async function recarregarLista() {
    const { data } = await window.banco.from("contratos").select("*").order("criado_em", { ascending: false });
    contratosCache = data || [];
    renderHistorico($("campoBuscaCont") ? $("campoBuscaCont").value : "");
  }

  function renderHistorico(filtro) {
    const corpo = $("corpoHistoricoCont");
    if (!corpo) return;
    const termo = (filtro || "").toLowerCase().trim();

    if (!contratosCache.length) {
      corpo.innerHTML = `
        <tr class="linha-exemplo">
          <td>Marca Exemplo <span class="selo-exemplo">exemplo</span></td>
          <td>${formatarMoeda(497)}</td>
          <td><span class="pilula pilula-conversando">Aguardando assinatura</span></td>
          <td>${formatarData(dataDeHoje())}</td>
          <td></td>
        </tr>`;
      return;
    }

    const lista = !termo ? contratosCache : contratosCache.filter((c) => (c.marca_nome || "").toLowerCase().includes(termo));
    if (!lista.length) {
      corpo.innerHTML = `<tr><td colspan="5" class="vazio-explicativo">Nenhum contrato encontrado.</td></tr>`;
      return;
    }

    corpo.innerHTML = lista.map((c) => {
      const st = STATUS[c.status] || STATUS.rascunho;
      return `
        <tr data-id="${c.id}" style="cursor:pointer;">
          <td>${escapeHtml(c.marca_nome)}</td>
          <td>${formatarMoeda(c.valor)}</td>
          <td>${c.assinado_em
            ? `<span class="pilula pilula-cliente">${ICONES.checklist(13)}&nbsp;Assinado</span><br><span class="texto-mini-cont">em ${formatarData(c.assinado_em)}</span>`
            : `<span class="pilula ${st.classe}">${st.texto}</span>`}</td>
          <td>${formatarData(c.criado_em)}</td>
          <td class="celula-acoes">
            ${c.contratada_assinou_em ? `<button class="btn-icone" data-copiar-link="${attrEsc(c.token)}" title="Copiar link do contrato">${ICONES.copiar(16)}</button>
            <a class="btn-icone" href="${attrEsc(linkPublico(c.token))}" target="_blank" rel="noopener" title="Abrir link do contrato">${ICONES.enviar(16)}</a>` : ""}
            <button class="btn-icone" data-duplicar="${c.id}" title="Duplicar pra outra marca">${ICONES.mais(16)}</button>
            <button class="btn-icone" data-apagar="${c.id}" title="Apagar">${ICONES.lixeira(16)}</button>
          </td>
        </tr>`;
    }).join("");

    corpo.querySelectorAll("tr[data-id]").forEach((linha) => {
      linha.addEventListener("click", (e) => {
        if (e.target.closest("button") || e.target.closest("a")) return;
        const c = contratosCache.find((x) => x.id === linha.dataset.id);
        if (c) abrirContrato(c);
      });
    });
    corpo.querySelectorAll("[data-copiar-link]").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      navigator.clipboard.writeText(linkPublico(b.dataset.copiarLink))
        .then(() => mostrarToast("Link copiado"))
        .catch(() => mostrarToast("Não consegui copiar sozinho, abra o contrato e copie o link", "erro"));
    }));
    corpo.querySelectorAll("[data-duplicar]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); duplicar(b.dataset.duplicar); }));
    corpo.querySelectorAll("[data-apagar]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); apagar(b.dataset.apagar); }));
  }

  async function duplicar(id) {
    const original = contratosCache.find((x) => x.id === id);
    if (!original) return;
    // Abre como contrato novo (sem salvar), com tudo copiado menos os dados da marca.
    novoContrato();
    ["entregaveis", "valor", "prazo_entrega", "ajustes", "uso_imagem", "pagamento", "foro"].forEach((campo) => { $("campo_" + campo).value = original[campo] ?? ""; });
    clausulasAtual = Array.isArray(original.clausulas) && original.clausulas.length ? copia(original.clausulas) : copia(modeloDeClausulas());
    renderClausulas();
    atualizarExtenso();
    window.scrollTo({ top: 0, behavior: "smooth" });
    $("campo_marca_nome").focus();
    mostrarToast("Copiei o combinado e as cláusulas. Preencha os dados da nova marca.");
  }

  async function apagar(id) {
    const c = contratosCache.find((x) => x.id === id);
    if (!c) return;
    const aviso = c.assinado_em
      ? `Este contrato com ${c.marca_nome} JÁ FOI ASSINADO. Se apagar, o link e o registro das assinaturas somem pra sempre. Baixe o PDF antes. Apagar mesmo assim?`
      : `Apagar o contrato com ${c.marca_nome}? O link dele para de funcionar.`;
    if (!confirm(aviso)) return;
    const { error } = await window.banco.from("contratos").delete().eq("id", id);
    if (error) { mostrarToast("Não consegui apagar: " + error.message, "erro"); return; }
    contratosCache = contratosCache.filter((x) => x.id !== id);
    if (contratoAtual && contratoAtual.id === id) novoContrato();
    renderHistorico($("campoBuscaCont").value);
    mostrarToast("Contrato apagado");
  }

  return { render };
})();
