// modal_carrinho.js - Lógica de UI do Carrinho, Checkout e Geolocalização

// =======================================================
// VARIÁVEIS DE ESTADO E REFERÊNCIAS DO DOM (Globais)
// =======================================================
let carrinhoModal, fecharModalBtn, carrinhoBtn, contadorCarrinho, fabCarrinho, fabContadorCarrinho, carrinhoItensContainer, carrinhoTotalSpan, notificacao, btnFinalizar, customizacaoModal, fecharCustomizacaoBtn, btnAdicionarCustomizado, listaAdicionaisContainer;
let btnAnexarLocalizacao;
let localizacaoStatus;
let coordenadasEnviadas = '';

// =======================================================
// FUNÇÕES DE UTILIDADE E UI
// =======================================================

function mostrarModal(modalElement, mostrar) {
    if (!modalElement) return;
    modalElement.style.display = mostrar ? 'block' : 'none';
    document.body.style.overflow = mostrar ? 'hidden' : 'auto';
}

function formatarMoeda(valor) {
    const num = parseFloat(valor) || 0;
    return num.toFixed(2).replace('.', ',');
}

function showNotification(message) {
    if (!notificacao) return;
    notificacao.textContent = message;
    notificacao.classList.add('show');
    setTimeout(() => {
        notificacao.classList.remove('show');
    }, 2000);
}

function updateContadorCarrinho() {
    const totalItens = (carrinho || []).reduce((acc, item) => acc + (item.quantidade || 0), 0);
    if (contadorCarrinho) contadorCarrinho.textContent = totalItens;
    if (fabContadorCarrinho) fabContadorCarrinho.textContent = totalItens;
    // Contador da barra de baixo (celular), criada pelo navbar.js
    if (typeof window.atualizarContadorCarrinho === 'function') window.atualizarContadorCarrinho(totalItens);
}

function renderizarCarrinho() {
    if (!carrinhoItensContainer || !carrinhoTotalSpan) return;

    carrinhoItensContainer.innerHTML = '';
    let totalCarrinho = 0;

    if (carrinho.length === 0) {
        carrinhoItensContainer.innerHTML = '<p class="carrinho-vazio">Seu carrinho está vazio.</p>';
        carrinhoTotalSpan.textContent = formatarMoeda(0);
        if (btnFinalizar) btnFinalizar.disabled = true;
        return;
    }

    if (btnFinalizar) btnFinalizar.disabled = false;

    carrinho.forEach((item, index) => {
        // CORREÇÃO: usa nullish coalescing para evitar falsy 0
        const precoUnitario = item.precoTotal ?? item.preco ?? 0;
        const precoTotalItem = precoUnitario * item.quantidade;
        totalCarrinho += precoTotalItem;

        const itemDiv = document.createElement('div');
        itemDiv.classList.add('carrinho-item');
        itemDiv.setAttribute('data-index', index);

        const linhas = detalhesItem(item);
        const adicionaisHTML = linhas.length
            ? `<div class="item-adicionais">${linhas.map(l => `<span>${escHtml(l)}</span>`).join('')}</div>`
            : '';

        itemDiv.innerHTML = `
            <div class="item-info">
                <span class="item-nome">${item.nome} (x${item.quantidade})</span>
                <span class="item-preco">R$ ${formatarMoeda(precoTotalItem)}</span>
                ${adicionaisHTML}
            </div>
            <div class="item-controles">
                <div class="qtd-controle">
                    <button class="qtd-btn" onclick="alterarQuantidade(${index}, -1)" aria-label="Tirar um de ${item.nome}">−</button>
                    <span class="qtd-valor">${item.quantidade}</span>
                    <button class="qtd-btn" onclick="alterarQuantidade(${index}, 1)" aria-label="Mais um de ${item.nome}">+</button>
                </div>
                <button class="remover-item" onclick="removerItem(${index})" aria-label="Remover ${item.nome}"><i class="fas fa-trash"></i></button>
            </div>
        `;
        carrinhoItensContainer.appendChild(itemDiv);
    });

    carrinhoTotalSpan.textContent = formatarMoeda(totalCarrinho);
    atualizarResumoPedido();
}

function escHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Linhas de detalhe de um item: escolhas, adicionais (com quantidade) e o que retirar
function detalhesItem(item) {
    const linhas = [];
    (item.escolhas || []).forEach(e => {
        linhas.push(`${e.grupo}: ${e.opcao}${e.preco ? ` (+ R$ ${formatarMoeda(e.preco)})` : ''}`);
    });
    (item.adicionais || []).forEach(a => {
        const q = a.qtd || 1;
        linhas.push(`+ ${q > 1 ? q + 'x ' : ''}${a.nome} (R$ ${formatarMoeda((a.preco || 0) * q)})`);
    });
    (item.remover || []).forEach(r => linhas.push(`Sem ${String(r).toLowerCase()}`));
    return linhas;
}

function subtotalCarrinho() {
    return (carrinho || []).reduce((s, i) => s + (i.precoTotal ?? i.preco ?? 0) * (i.quantidade || 1), 0);
}

function bairroAtual() {
    const sel = document.getElementById('bairro-select');
    const txt = document.getElementById('bairro-cliente');
    if (sel && !sel.hidden && sel.value && sel.value !== '__outro__') return sel.value;
    return txt ? txt.value.trim() : '';
}

// Resumo: produtos + entrega + total, e dicas (grátis acima, pedido mínimo)
function atualizarResumoPedido() {
    const cfg = window.siteConfig || {};
    const subtotal = subtotalCarrinho();
    const ehEntrega = tipoRecebimento === 'entrega';
    const el = id => document.getElementById(id);
    if (!el('resumo-pedido')) return;

    el('resumo-produtos').textContent = 'R$ ' + formatarMoeda(subtotal);
    let total = subtotal, textoEntrega = '';
    const dicas = [];
    let taxa = { valor: 0 };

    if (ehEntrega && window.Loja) {
        taxa = Loja.calcularTaxa(cfg, subtotal, bairroAtual());
        if (taxa.valor === null) textoEntrega = (taxa.texto || 'a combinar').toLowerCase();
        else if (taxa.valor === 0) textoEntrega = 'Grátis';
        else { textoEntrega = 'R$ ' + formatarMoeda(taxa.valor); total += taxa.valor; }
        const ce = Loja.cfgEntrega(cfg);
        if (ce.gratisAcima > 0 && subtotal < ce.gratisAcima) {
            dicas.push(`Faltam R$ ${formatarMoeda(ce.gratisAcima - subtotal)} para a entrega grátis.`);
        }
    }
    el('resumo-linha-entrega').hidden = !ehEntrega;
    el('resumo-entrega').textContent = textoEntrega;
    el('resumo-total').textContent = 'R$ ' + formatarMoeda(total) + (ehEntrega && taxa.valor === null ? ' + entrega' : '');

    if (window.Loja) {
        const ce = Loja.cfgEntrega(cfg);
        const valeMinimo = ce.pedidoMinimo > 0 && (ehEntrega || !ce.minimoSoEntrega);
        if (valeMinimo && subtotal < ce.pedidoMinimo) {
            dicas.push(`Pedido mínimo${ce.minimoSoEntrega ? ' para entrega' : ''}: R$ ${formatarMoeda(ce.pedidoMinimo)}. Faltam R$ ${formatarMoeda(ce.pedidoMinimo - subtotal)}.`);
        }
    }
    el('resumo-dica').textContent = dicas.join(' ');

    // Aviso "verifique a taxa com a atendente" só quando a taxa é a combinar
    const aviso = el('aviso-taxa-entrega');
    if (aviso) aviso.hidden = !(ehEntrega && taxa.valor === null && !taxa.naoEntrega);
    return { subtotal, taxa, total };
}

function alterarQuantidade(index, delta) {
    const item = carrinho[index];
    if (!item) return;
    const nova = (item.quantidade || 1) + delta;
    if (nova <= 0) { removerItem(index); return; }
    item.quantidade = nova;
    try { localStorage.setItem('carrinhoJottaV', JSON.stringify(carrinho)); } catch(e) {}
    renderizarCarrinho();
    updateContadorCarrinho();
}

let ultimoRemovido = null;
let timerDesfazer = null;

function removerItem(index) {
    if (!carrinho || index < 0 || index >= carrinho.length) return;
    const [removido] = carrinho.splice(index, 1);
    ultimoRemovido = { item: removido, index };
    try { localStorage.setItem('carrinhoJottaV', JSON.stringify(carrinho)); } catch(e) {}
    renderizarCarrinho();
    updateContadorCarrinho();
    mostrarDesfazer(removido.nome);
}

// Aviso "Removido · Desfazer" dentro do carrinho (some em 6s)
function mostrarDesfazer(nome) {
    let barra = document.getElementById('barra-desfazer');
    if (!barra) {
        barra = document.createElement('div');
        barra.id = 'barra-desfazer';
        barra.className = 'barra-desfazer';
        barra.setAttribute('role', 'status');
        const total = document.querySelector('.carrinho-total-container');
        if (total) total.parentNode.insertBefore(barra, total);
        else return;
    }
    barra.innerHTML = '';
    const txt = document.createElement('span');
    txt.textContent = `${nome} removido.`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Desfazer';
    btn.addEventListener('click', desfazerRemocao);
    barra.append(txt, btn);
    barra.hidden = false;
    clearTimeout(timerDesfazer);
    timerDesfazer = setTimeout(() => { barra.hidden = true; ultimoRemovido = null; }, 6000);
}

function desfazerRemocao() {
    if (!ultimoRemovido) return;
    const { item, index } = ultimoRemovido;
    carrinho.splice(Math.min(index, carrinho.length), 0, item);
    ultimoRemovido = null;
    try { localStorage.setItem('carrinhoJottaV', JSON.stringify(carrinho)); } catch(e) {}
    const barra = document.getElementById('barra-desfazer');
    if (barra) barra.hidden = true;
    renderizarCarrinho();
    updateContadorCarrinho();
}

// =======================================================
// LÓGICA DE GEOLOCALIZAÇÃO
// =======================================================

function solicitarLocalizacao() {
    if (!localizacaoStatus || !btnAnexarLocalizacao) return;

    coordenadasEnviadas = '';
    localizacaoStatus.textContent = 'Buscando sua localização...';
    btnAnexarLocalizacao.disabled = true;

    if (!navigator.geolocation) {
        localizacaoStatus.textContent = 'Geolocalização não é suportada pelo seu navegador.';
        btnAnexarLocalizacao.disabled = false;
        return;
    }

    navigator.geolocation.getCurrentPosition(
        (position) => {
            const lat = position.coords.latitude;
            const lon = position.coords.longitude;
            // Salva as coordenadas REAIS do cliente
            coordenadasEnviadas = `${lat},${lon}`;
            localizacaoStatus.textContent = '✅ Localização anexada com sucesso!';
            localizacaoStatus.style.color = '#45a135';
            btnAnexarLocalizacao.disabled = false;
            btnAnexarLocalizacao.innerHTML = '<i class="fas fa-check-circle"></i> Localização Anexada!';
        },
        (error) => {
            coordenadasEnviadas = '';
            let mensagemErro = 'Erro ao obter localização.';
            if (error.code === error.PERMISSION_DENIED) {
                mensagemErro = 'Permissão negada. Habilite a localização no seu navegador.';
            } else if (error.code === error.TIMEOUT) {
                mensagemErro = 'Tempo esgotado. Tente novamente.';
            }
            localizacaoStatus.textContent = mensagemErro;
            localizacaoStatus.style.color = '#e53935';
            btnAnexarLocalizacao.disabled = false;
            btnAnexarLocalizacao.innerHTML = '<i class="fas fa-map-marker-alt"></i> Tentar Novamente';
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
}

// =======================================================
// LÓGICA DE CHECKOUT (WhatsApp)
// =======================================================

// Entrega ou retirada (padrão: entrega)
let tipoRecebimento = 'entrega';
let ultimoLinkWhatsApp = '';

function aplicarTipoRecebimento(tipo) {
    tipoRecebimento = tipo === 'retirada' ? 'retirada' : 'entrega';
    document.querySelectorAll('.tipo-btn').forEach(btn => {
        const ativo = btn.dataset.tipo === tipoRecebimento;
        btn.classList.toggle('ativo', ativo);
        btn.setAttribute('aria-checked', ativo ? 'true' : 'false');
    });
    const ehEntrega = tipoRecebimento === 'entrega';
    const camposEntrega = document.getElementById('campos-entrega');
    if (camposEntrega) camposEntrega.hidden = !ehEntrega;
    if (!ehEntrega) { limparErro('erro-bairro'); limparErro('erro-endereco'); }
    limparErro('erro-pedido');
    atualizarResumoPedido();
}

// Liga/desliga entrega e retirada e monta a lista de bairros, conforme o painel
function configurarEntrega() {
    if (!window.Loja) return;
    const ce = Loja.cfgEntrega(window.siteConfig);
    const btnEntrega = document.querySelector('.tipo-btn[data-tipo="entrega"]');
    const btnRetirada = document.querySelector('.tipo-btn[data-tipo="retirada"]');
    const grupo = document.querySelector('.tipo-recebimento');
    if (btnEntrega) btnEntrega.hidden = !ce.entrega;
    if (btnRetirada) btnRetirada.hidden = !ce.retirada;
    if (grupo) grupo.classList.toggle('uma-opcao', !(ce.entrega && ce.retirada));
    if (!ce.entrega && ce.retirada) tipoRecebimento = 'retirada';
    if (ce.entrega && !ce.retirada) tipoRecebimento = 'entrega';

    const sel = document.getElementById('bairro-select');
    const txt = document.getElementById('bairro-cliente');
    if (sel && txt && ce.modo === 'bairro' && ce.bairros.length) {
        const ordenados = [...ce.bairros].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
        sel.innerHTML = '<option value="">Escolha o seu bairro</option>' +
            ordenados.map(b => `<option value="${escHtml(b.nome)}">${escHtml(b.nome)} — ${Number(b.taxa) ? 'R$ ' + formatarMoeda(b.taxa) : 'grátis'}</option>`).join('') +
            '<option value="__outro__">Meu bairro não está na lista</option>';
        sel.hidden = false;
        txt.hidden = true;
        txt.placeholder = 'Digite o nome do seu bairro';
        sel.addEventListener('change', () => {
            const outro = sel.value === '__outro__';
            txt.hidden = !outro;
            if (outro) txt.focus();
            sel.classList.remove('campo-invalido'); limparErro('erro-bairro');
            atualizarResumoPedido();
        });
    }
    if (txt) txt.addEventListener('input', atualizarResumoPedido);
}

function mostrarErro(idErro, idCampo, texto) {
    const erro = document.getElementById(idErro);
    const campo = document.getElementById(idCampo);
    if (erro) erro.textContent = texto;
    if (campo) campo.classList.add('campo-invalido');
}

function limparErro(idErro) {
    const erro = document.getElementById(idErro);
    if (erro) erro.textContent = '';
}

function setupCheckout() {
    document.querySelectorAll('.tipo-btn').forEach(btn => {
        btn.addEventListener('click', () => aplicarTipoRecebimento(btn.dataset.tipo));
    });
    // O erro some assim que o cliente corrige o campo
    [['nome-cliente','erro-nome'], ['bairro-cliente','erro-bairro'], ['bairro-select','erro-bairro'],
     ['endereco-cliente','erro-endereco'], ['forma-pagamento','erro-pagamento']].forEach(([idCampo, idErro]) => {
        const campo = document.getElementById(idCampo);
        if (!campo) return;
        const limpar = () => { campo.classList.remove('campo-invalido'); limparErro(idErro); };
        campo.addEventListener('input', limpar);
        campo.addEventListener('change', limpar);
        // Confere ao sair do campo (só se o cliente já mexeu nele)
        campo.addEventListener('blur', () => {
            if (!campo.dataset.tocado) return;
            if (idCampo === 'bairro-cliente' || idCampo === 'endereco-cliente' || idCampo === 'bairro-select') {
                if (tipoRecebimento !== 'entrega') return;
            }
            if (!campo.value.trim()) {
                const textos = {
                    'nome-cliente': 'Digite seu nome.',
                    'bairro-cliente': 'Digite o bairro para a entrega.',
                    'endereco-cliente': 'Digite rua e número para a entrega.',
                    'bairro-select': 'Escolha o seu bairro.',
                    'forma-pagamento': 'Escolha como vai pagar.'
                };
                mostrarErro(idErro, idCampo, textos[idCampo]);
            }
        });
        campo.addEventListener('input', () => { campo.dataset.tocado = '1'; });
        campo.addEventListener('focus', () => { if (campo.value) campo.dataset.tocado = '1'; });
    });
    // Texto do aviso pode vir do config.json (pedido.aviso_taxa)
    const avisoCfg = window.siteConfig?.pedido?.aviso_taxa;
    const avisoEl = document.getElementById('aviso-taxa-texto');
    if (avisoCfg && avisoEl) avisoEl.textContent = avisoCfg;

    const reenviar = document.getElementById('btn-reenviar-pedido');
    if (reenviar) reenviar.addEventListener('click', () => { if (ultimoLinkWhatsApp) window.open(ultimoLinkWhatsApp, '_blank'); });
    const voltar = document.getElementById('btn-voltar-pedido');
    if (voltar) voltar.addEventListener('click', () => mostrarTelaEnviado(false));
    const concluir = document.getElementById('btn-concluir-pedido');
    if (concluir) concluir.addEventListener('click', concluirPedido);

    configurarEntrega();
    aplicarTipoRecebimento(tipoRecebimento);
}

function mostrarTelaEnviado(mostrar) {
    const form = document.getElementById('carrinho-finalizar');
    const enviado = document.getElementById('pedido-enviado');
    const itens = document.getElementById('carrinho-itens');
    const total = document.querySelector('.carrinho-total-container');
    if (form) form.hidden = mostrar;
    if (itens) itens.hidden = mostrar;
    if (total) total.hidden = mostrar;
    if (enviado) enviado.hidden = !mostrar;
}

function validarPedido(nome, bairro, endereco, pagamento) {
    const faltando = [];
    limparErro('erro-pedido');
    if (!nome) { mostrarErro('erro-nome', 'nome-cliente', 'Digite seu nome.'); faltando.push('nome-cliente'); }
    if (tipoRecebimento === 'entrega') {
        const sel = document.getElementById('bairro-select');
        const usandoLista = sel && !sel.hidden && sel.value !== '__outro__';
        if (!bairro) {
            const campo = usandoLista ? 'bairro-select' : 'bairro-cliente';
            mostrarErro('erro-bairro', campo, usandoLista ? 'Escolha o seu bairro.' : 'Digite o bairro para a entrega.');
            faltando.push(campo);
        } else if (window.Loja && Loja.calcularTaxa(window.siteConfig, subtotalCarrinho(), bairro).naoEntrega) {
            mostrarErro('erro-bairro', usandoLista ? 'bairro-select' : 'bairro-cliente', 'Ainda não entregamos nesse bairro. Você pode escolher "Retirar no local".');
            faltando.push(usandoLista ? 'bairro-select' : 'bairro-cliente');
        }
        if (!endereco) { mostrarErro('erro-endereco', 'endereco-cliente', 'Digite rua e número para a entrega.'); faltando.push('endereco-cliente'); }
    }
    if (!pagamento) { mostrarErro('erro-pagamento', 'forma-pagamento', 'Escolha como vai pagar.'); faltando.push('forma-pagamento'); }
    // Pedido mínimo e horário (só depois dos campos, para não confundir)
    if (!faltando.length && window.Loja) {
        const ce = Loja.cfgEntrega(window.siteConfig);
        const sub = subtotalCarrinho();
        const valeMinimo = ce.pedidoMinimo > 0 && (tipoRecebimento === 'entrega' || !ce.minimoSoEntrega);
        if (valeMinimo && sub < ce.pedidoMinimo) {
            document.getElementById('erro-pedido').textContent =
                `O pedido mínimo${ce.minimoSoEntrega ? ' para entrega' : ''} é R$ ${formatarMoeda(ce.pedidoMinimo)}. Faltam R$ ${formatarMoeda(ce.pedidoMinimo - sub)}.`;
            return false;
        }
        const sit = Loja.situacao(window.siteConfig);
        const aceita = window.siteConfig?.funcionamento?.aceita_fora_horario === true;
        // "Fechar a loja agora" sempre bloqueia; fora do horário depende da opção do painel
        if (!sit.aberto && (!aceita || sit.motivo === 'pausa')) {
            document.getElementById('erro-pedido').textContent = sit.motivo === 'pausa'
                ? (sit.texto || 'Estamos fechados no momento.')
                : `Estamos fechados agora.${sit.proximo ? ' Abrimos ' + sit.proximo + '.' : ''} Seu carrinho fica guardado.`;
            return false;
        }
    }
    if (faltando.length) {
        const primeiro = document.getElementById(faltando[0]);
        if (primeiro) { primeiro.scrollIntoView({ behavior: 'smooth', block: 'center' }); primeiro.focus({ preventScroll: true }); }
        return false;
    }
    return true;
}

function finalizarPedido() {
    if (!carrinho || carrinho.length === 0) {
        alert('Seu carrinho está vazio!');
        return;
    }

    const nomeInput = document.getElementById('nome-cliente');
    const bairroInput = document.getElementById('bairro-cliente');
    const enderecoInput = document.getElementById('endereco-cliente');
    const pagamentoSelect = document.getElementById('forma-pagamento');
    const observacoesInput = document.getElementById('observacoes-pedido');

    const ehEntrega = tipoRecebimento === 'entrega';
    const nome = nomeInput ? nomeInput.value.trim() : '';
    const bairro = ehEntrega ? bairroAtual() : '';
    const endereco = (ehEntrega && enderecoInput) ? enderecoInput.value.trim() : '';
    // Usa o texto da opção (com acento), ex.: "Cartão de Débito"
    const pagamento = (pagamentoSelect && pagamentoSelect.value)
        ? pagamentoSelect.selectedOptions[0].textContent.trim()
        : '';
    const observacoes = observacoesInput ? observacoesInput.value.trim() : '';

    if (!validarPedido(nome, bairro, endereco, pagamento)) return;

    // Usa config.json se disponível
    const wa = (window.siteConfig && window.siteConfig.whatsapp) ? window.siteConfig.whatsapp : {};
    const SEP  = wa.separador       || '━━━━━━━━━━━━━━━━━━━━━━';
    const HDR  = wa.header          || '🍔 *PEDIDO - JottaV BURGUER* 🍔';
    const LBL_DADOS = wa.label_dados || '*📋 DADOS DO CLIENTE:*';
    const LBL_ITENS = wa.label_itens || '*🛒 ITENS DO PEDIDO:*';
    const LBL_TOTAL = wa.label_total || '💵 *TOTAL DO PEDIDO:*';
    const LBL_PAG   = wa.label_pagamento || '💳 *PAGAMENTO:*';
    const LBL_OBS   = wa.label_observacoes || '📝 *OBSERVAÇÕES:*';
    const LBL_LOC   = wa.label_localizacao || '📌 *LOCALIZAÇÃO DO CLIENTE:*';

    // Cabeçalho
    let mensagem = `${HDR}\n`;
    mensagem += `${SEP}\n`;
    mensagem += `${LBL_DADOS}\n`;
    mensagem += `👤 *Nome:* ${nome}\n`;
    if (ehEntrega) {
        mensagem += `🛵 *Recebimento:* ENTREGA\n`;
        mensagem += `📍 *Bairro:* ${bairro}\n`;
        mensagem += `🏠 *Endereço:* ${endereco}\n`;
    } else {
        mensagem += `🏪 *Recebimento:* RETIRAR NO LOCAL\n`;
    }
    mensagem += `${SEP}\n`;

    // Itens do pedido
    mensagem += `${LBL_ITENS}\n\n`;

    let totalPedido = 0;

    carrinho.forEach((item, index) => {
        const precoBase = item.preco ?? 0;
        const precoComAdicionais = item.precoTotal ?? precoBase;
        const totalItem = precoComAdicionais * item.quantidade;
        totalPedido += totalItem;

        const temDetalhe = (item.escolhas || []).length || (item.adicionais || []).length || (item.remover || []).length;
        if (temDetalhe) {
            mensagem += `*${index + 1}. ${item.nome}* (x${item.quantidade})\n`;
            mensagem += `   Preço base: R$ ${formatarMoeda(precoBase)}\n`;
            (item.escolhas || []).forEach(e => {
                mensagem += `   ▸ ${e.grupo}: *${e.opcao}*${e.preco ? ` (+ R$ ${formatarMoeda(e.preco)})` : ''}\n`;
            });
            (item.adicionais || []).forEach(add => {
                const q = add.qtd || 1;
                mensagem += `   ➕ ${q > 1 ? q + 'x ' : ''}${add.nome}: R$ ${formatarMoeda((add.preco || 0) * q)}\n`;
            });
            (item.remover || []).forEach(r => { mensagem += `   🚫 *SEM ${String(r).toUpperCase()}*\n`; });
            mensagem += `   💰 Subtotal: *R$ ${formatarMoeda(totalItem)}*\n\n`;
        } else {
            mensagem += `*${index + 1}. ${item.nome}* (x${item.quantidade}) — R$ ${formatarMoeda(totalItem)}\n\n`;
        }
    });

    const taxaInfo = (ehEntrega && window.Loja) ? Loja.calcularTaxa(window.siteConfig, totalPedido, bairro) : { valor: null };
    mensagem += `${SEP}\n`;
    if (ehEntrega && taxaInfo.valor !== null) {
        mensagem += `🧾 *Produtos:* R$ ${formatarMoeda(totalPedido)}\n`;
        mensagem += `🛵 *Entrega (${bairro}):* ${taxaInfo.valor ? 'R$ ' + formatarMoeda(taxaInfo.valor) : 'Grátis'}\n`;
        mensagem += `${LBL_TOTAL} R$ ${formatarMoeda(totalPedido + taxaInfo.valor)}\n`;
    } else {
        mensagem += `${LBL_TOTAL} R$ ${formatarMoeda(totalPedido)}\n`;
    }
    mensagem += `${LBL_PAG} ${pagamento}\n`;
    if (window.Loja && !Loja.situacao(window.siteConfig).aberto) {
        mensagem += `⏰ *Pedido feito com a loja fechada* — preparar quando abrir\n`;
    }

    if (observacoes) {
        mensagem += `${LBL_OBS} ${observacoes}\n`;
    }

    if (ehEntrega) {
        // Taxa a combinar: o bairro vai em destaque para a atendente responder rápido
        if (taxaInfo.valor === null) {
            mensagem += `${SEP}\n`;
            mensagem += `🛵 *TAXA DE ENTREGA:* a confirmar para o bairro *${bairro}*\n`;
        }

        mensagem += `${SEP}\n`;
        mensagem += `${LBL_LOC}\n`;
        if (coordenadasEnviadas) {
            mensagem += `🗺️ Google Maps: https://www.google.com/maps?q=${coordenadasEnviadas}\n`;
            mensagem += `🚗 Waze: https://waze.com/ul?ll=${coordenadasEnviadas}&navigate=yes\n`;
        } else {
            const cidade = window.siteConfig?.negocio?.cidade || '';
            const estado = window.siteConfig?.negocio?.estado || '';
            const localidade = [cidade, estado].filter(Boolean).join(', ');
            const query = encodeURIComponent([endereco, bairro, localidade].filter(Boolean).join(', '));
            mensagem += `🗺️ Google Maps: https://www.google.com/maps/search/?q=${query}\n`;
            mensagem += `🚗 Waze: https://waze.com/ul?q=${query}\n`;
            mensagem += `_(Gerado pelo endereço informado)_\n`;
        }
    }

    // Número do WhatsApp do config (sem hardcode)
    const numero = window.siteConfig?.negocio?.whatsapp
        || window.siteConfig?.whatsapp?.numero
        || '';
    ultimoLinkWhatsApp = `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`;
    window.open(ultimoLinkWhatsApp, '_blank');

    // Não apaga o carrinho ainda: o cliente confirma na tela seguinte.
    // Assim, se o WhatsApp não abrir ou ele desistir, o pedido não se perde.
    const texto = document.getElementById('pedido-enviado-texto');
    if (texto) {
        texto.textContent = (ehEntrega && taxaInfo.valor === null)
            ? `Agora é só enviar a mensagem no WhatsApp. Confirme com a atendente a taxa de entrega para o bairro ${bairro}.`
            : ehEntrega
            ? 'Agora é só enviar a mensagem no WhatsApp. A atendente confirma o pedido e o tempo de entrega.'
            : 'Agora é só enviar a mensagem no WhatsApp. A atendente avisa quando o pedido estiver pronto para retirar.';
    }
    mostrarTelaEnviado(true);
}

function concluirPedido() {
    carrinho = [];
    try { localStorage.removeItem('carrinhoJottaV'); } catch(e) {}
    ultimoLinkWhatsApp = '';
    coordenadasEnviadas = '';
    if (btnAnexarLocalizacao) {
        btnAnexarLocalizacao.innerHTML = '<i class="fas fa-map-marker-alt"></i> Anexar Localização (Opcional)';
        btnAnexarLocalizacao.disabled = false;
    }
    if (localizacaoStatus) {
        localizacaoStatus.textContent = '';
        localizacaoStatus.style.color = '';
    }
    const obs = document.getElementById('observacoes-pedido');
    if (obs) obs.value = '';
    mostrarTelaEnviado(false);
    renderizarCarrinho();
    updateContadorCarrinho();
    mostrarModal(carrinhoModal, false);
}

// =======================================================
// INICIALIZAÇÃO
// =======================================================

function init() {
    // Garantir que carrinho existe antes de usar
    if (typeof carrinho === 'undefined') window.carrinho = [];

    carrinhoModal = document.getElementById('carrinho-modal');
    fecharModalBtn = carrinhoModal ? carrinhoModal.querySelector('.fechar-modal') : null;
    carrinhoItensContainer = document.getElementById('carrinho-itens');
    carrinhoTotalSpan = document.getElementById('carrinho-total');
    btnFinalizar = document.getElementById('btn-finalizar-pedido');
    btnAnexarLocalizacao = document.getElementById('btn-anexar-localizacao');
    localizacaoStatus = document.getElementById('localizacao-status');

    renderizarCarrinho();
    updateContadorCarrinho();

    if (fecharModalBtn) {
        fecharModalBtn.addEventListener('click', () => mostrarModal(carrinhoModal, false));
    }
    if (btnFinalizar) {
        btnFinalizar.addEventListener('click', finalizarPedido);
    }
    if (btnAnexarLocalizacao) {
        btnAnexarLocalizacao.addEventListener('click', solicitarLocalizacao);
    }
}

document.addEventListener('DOMContentLoaded', init);
