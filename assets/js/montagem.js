// montagem.js — Tela "montar o lanche"
// Mostra, conforme o que o operador cadastrou no painel:
//  - grupos de escolha (ex.: "Escolha o refrigerante", "Ponto da carne"),
//    obrigatórios ou opcionais, com opções que podem estar esgotadas
//  - adicionais com quantidade (ex.: 2x bacon)
//  - retirar ingredientes (ex.: sem cebola)

(function () {
    'use strict';

    const moeda = v => (Number(v) || 0).toFixed(2).replace('.', ',');
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // Categorias que mostram os adicionais quando o item não diz nada
    const CATS_ADICIONAIS_PADRAO = ['hamburgueres-artesanais', 'acompanhamentos'];

    function adicionaisDisponiveis() {
        const sec = (window.cardapioData || cardapioData || []).find(s => s.id === 'adicionais-extras');
        const mostrar = window.mostrarEsgotados && window.mostrarEsgotados();
        return (sec?.itens || []).filter(a => a.ativo !== false && (mostrar || a.disponivel !== false));
    }

    function usaAdicionais(item, categoriaId) {
        if (item.usa_adicionais === 'sim') return true;
        if (item.usa_adicionais === 'nao') return false;
        return CATS_ADICIONAIS_PADRAO.includes(categoriaId);
    }

    // Grupos com as opções disponíveis (as esgotadas não aparecem para o cliente)
    function gruposValidos(item) {
        const mostrar = window.mostrarEsgotados && window.mostrarEsgotados();
        return (item.grupos || [])
            .map(g => ({ ...g, opcoes: (g.opcoes || []).filter(o => o && o.nome && (mostrar || o.disponivel !== false)) }))
            .filter(g => g.nome && g.opcoes.some(o => o.disponivel !== false));
    }

    // O item precisa da tela de montagem?
    function precisaMontar(item, categoriaId) {
        return gruposValidos(item).length > 0
            || (item.remover || []).length > 0
            || (usaAdicionais(item, categoriaId) && adicionaisDisponiveis().length > 0);
    }

    let estado = null;

    function abrir(item, categoriaId, precoBase) {
        fechar();
        const grupos = gruposValidos(item);
        const adics = usaAdicionais(item, categoriaId) ? adicionaisDisponiveis() : [];
        estado = {
            item, categoriaId, precoBase,
            grupos, adics,
            escolhas: grupos.map(() => new Set()),
            qtdAdic: adics.map(() => 0),
            remover: new Set()
        };

        const ov = document.createElement('div');
        ov.className = 'combo-modal-overlay';
        ov.id = 'montagem-overlay';
        ov.innerHTML = `
            <div class="combo-modal montagem-modal" role="dialog" aria-modal="true" aria-labelledby="montagem-titulo">
                <div class="combo-modal-header">
                    <span class="combo-modal-titulo" id="montagem-titulo">${esc(item.nome)}</span>
                    <button class="combo-modal-close" type="button" aria-label="Fechar" data-acao="fechar">✕</button>
                </div>
                <div class="montagem-corpo">
                    ${item.descricao ? `<p class="montagem-desc">${esc(item.descricao)}</p>` : ''}
                    ${grupos.map((g, gi) => htmlGrupo(g, gi)).join('')}
                    ${adics.length ? `
                    <div class="montagem-bloco">
                        <div class="montagem-bloco-titulo"><span>Adicionais</span><span class="montagem-tag">Opcional</span></div>
                        ${adics.map((a, ai) => {
                            const esgotado = a.disponivel === false;
                            return `
                            <div class="montagem-linha ${esgotado ? 'esgotado' : ''}">
                                <div class="montagem-op-info">
                                    <span>${esc(a.nome)}</span>
                                    <span class="montagem-preco">${esgotado ? 'Esgotado' : '+ R$ ' + moeda(a.preco)}</span>
                                </div>
                                ${esgotado ? '' : `
                                <div class="qtd-controle">
                                    <button type="button" class="qtd-btn" data-acao="adic-menos" data-i="${ai}" aria-label="Tirar ${esc(a.nome)}">−</button>
                                    <span class="qtd-valor" id="adic-qtd-${ai}">0</span>
                                    <button type="button" class="qtd-btn" data-acao="adic-mais" data-i="${ai}" aria-label="Mais ${esc(a.nome)}">+</button>
                                </div>`}
                            </div>`;
                        }).join('')}
                    </div>` : ''}
                    ${(item.remover || []).length ? `
                    <div class="montagem-bloco">
                        <div class="montagem-bloco-titulo"><span>Retirar ingrediente</span><span class="montagem-tag">Opcional</span></div>
                        ${item.remover.map((r, ri) => `
                            <label class="montagem-linha">
                                <span class="montagem-op-info"><span>Sem ${esc(r.toLowerCase())}</span></span>
                                <input type="checkbox" data-acao="remover" data-i="${ri}">
                            </label>`).join('')}
                    </div>` : ''}
                </div>
                <div class="montagem-rodape">
                    <p class="montagem-falta" id="montagem-falta"></p>
                    <button type="button" class="combo-btn-add montagem-btn" id="montagem-btn" data-acao="adicionar">Adicionar</button>
                </div>
            </div>`;
        document.body.appendChild(ov);
        document.body.style.overflow = 'hidden';

        ov.addEventListener('click', e => {
            if (e.target === ov) return fechar();
            const alvo = e.target.closest('[data-acao]');
            if (!alvo) return;
            const acao = alvo.dataset.acao, i = Number(alvo.dataset.i);
            if (acao === 'fechar') fechar();
            if (acao === 'adic-mais') mudarAdic(i, 1);
            if (acao === 'adic-menos') mudarAdic(i, -1);
            if (acao === 'adicionar') confirmar();
        });
        ov.addEventListener('change', e => {
            const alvo = e.target;
            if (alvo.dataset.acao === 'opcao') escolherOpcao(Number(alvo.dataset.g), Number(alvo.dataset.o), alvo);
            if (alvo.dataset.acao === 'remover') {
                const nome = estado.item.remover[Number(alvo.dataset.i)];
                alvo.checked ? estado.remover.add(nome) : estado.remover.delete(nome);
            }
        });
        document.addEventListener('keydown', teclaEsc);
        atualizar();
        ov.querySelector('[data-acao="fechar"]').focus();
    }

    function htmlGrupo(g, gi) {
        const min = Number(g.min) || 0, max = Math.max(1, Number(g.max) || 1);
        const tipo = max === 1 ? 'radio' : 'checkbox';
        const regra = min > 0
            ? `Obrigatório · escolha ${min === max ? min : `de ${min} a ${max}`}`
            : `Opcional · até ${max}`;
        return `
        <fieldset class="montagem-bloco">
            <legend class="montagem-bloco-titulo"><span>${esc(g.nome)}</span><span class="montagem-tag ${min > 0 ? 'obrig' : ''}">${regra}</span></legend>
            ${g.opcoes.map((o, oi) => {
                const esgotado = o.disponivel === false;
                const extra = Number(o.preco) > 0 ? '+ R$ ' + moeda(o.preco) : '';
                return `
                <label class="montagem-linha ${esgotado ? 'esgotado' : ''}">
                    <span class="montagem-op-info"><span>${esc(o.nome)}</span>
                        <span class="montagem-preco">${esgotado ? 'Esgotado' : extra}</span></span>
                    <input type="${tipo}" name="grupo-${gi}" data-acao="opcao" data-g="${gi}" data-o="${oi}" ${esgotado ? 'disabled' : ''}>
                </label>`;
            }).join('')}
        </fieldset>`;
    }

    function escolherOpcao(gi, oi, input) {
        const g = estado.grupos[gi], set = estado.escolhas[gi];
        const max = Math.max(1, Number(g.max) || 1);
        if (max === 1) { set.clear(); if (input.checked) set.add(oi); }
        else if (input.checked) {
            if (set.size >= max) { input.checked = false; return; }
            set.add(oi);
        } else set.delete(oi);
        atualizar();
    }

    function mudarAdic(i, delta) {
        const max = Number(estado.adics[i].max) || 5;
        estado.qtdAdic[i] = Math.min(max, Math.max(0, estado.qtdAdic[i] + delta));
        const el = document.getElementById('adic-qtd-' + i);
        if (el) el.textContent = estado.qtdAdic[i];
        atualizar();
    }

    function precoUnitario() {
        let total = estado.precoBase;
        estado.grupos.forEach((g, gi) => estado.escolhas[gi].forEach(oi => { total += Number(g.opcoes[oi].preco) || 0; }));
        estado.adics.forEach((a, ai) => { total += (Number(a.preco) || 0) * estado.qtdAdic[ai]; });
        return total;
    }

    function faltando() {
        for (let gi = 0; gi < estado.grupos.length; gi++) {
            const min = Number(estado.grupos[gi].min) || 0;
            if (estado.escolhas[gi].size < min) return estado.grupos[gi].nome;
        }
        return null;
    }

    function atualizar() {
        const btn = document.getElementById('montagem-btn');
        const aviso = document.getElementById('montagem-falta');
        const falta = faltando();
        btn.textContent = `Adicionar · R$ ${moeda(precoUnitario())}`;
        if (falta) btn.setAttribute('aria-describedby', 'montagem-falta'); else btn.removeAttribute('aria-describedby');
        btn.classList.toggle('incompleto', !!falta);
        aviso.textContent = falta ? `Falta escolher: ${falta}` : '';
    }

    function confirmar() {
        const falta = faltando();
        if (falta) {
            // Leva o cliente até o grupo que falta
            const gi = estado.grupos.findIndex(g => g.nome === falta);
            const bloco = document.querySelectorAll('#montagem-overlay fieldset.montagem-bloco')[gi];
            if (bloco) { bloco.classList.add('destacar'); bloco.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => bloco.classList.remove('destacar'), 1200); }
            return;
        }
        const { item, categoriaId } = estado;
        const escolhas = [];
        estado.grupos.forEach((g, gi) => [...estado.escolhas[gi]].sort().forEach(oi => {
            escolhas.push({ grupo: g.nome, opcao: g.opcoes[oi].nome, preco: Number(g.opcoes[oi].preco) || 0 });
        }));
        const adicionais = [];
        estado.adics.forEach((a, ai) => {
            if (estado.qtdAdic[ai] > 0) adicionais.push({ nome: a.nome, preco: Number(a.preco) || 0, qtd: estado.qtdAdic[ai] });
        });
        const remover = [...estado.remover];
        const unit = precoUnitario();
        const chave = JSON.stringify([item.id, escolhas.map(e => e.opcao), adicionais.map(a => [a.nome, a.qtd]), remover]);

        const igual = carrinho.find(c => c.chave === chave);
        if (igual) igual.quantidade++;
        else carrinho.push({
            id: item.id, nome: item.nome, imagem: item.imagem,
            _categoriaId: categoriaId,
            preco: estado.precoBase, precoTotal: unit, quantidade: 1,
            escolhas, adicionais, remover, chave
        });
        if (typeof salvarCarrinhoLocal === 'function') salvarCarrinhoLocal();
        if (typeof updateContadorCarrinho === 'function') updateContadorCarrinho();
        if (typeof showNotification === 'function') showNotification(`${item.nome} adicionado ao carrinho!`);
        if (typeof pulseFab === 'function') pulseFab();
        fechar();
        if (typeof mostrarUpsell === 'function') setTimeout(() => mostrarUpsell(categoriaId, item.nome), 900);
    }

    function teclaEsc(e) { if (e.key === 'Escape') fechar(); }

    function fechar() {
        const ov = document.getElementById('montagem-overlay');
        if (ov) ov.remove();
        document.removeEventListener('keydown', teclaEsc);
        document.body.style.overflow = '';
        estado = null;
    }

    window.Montagem = { precisaMontar, abrir, fechar };
})();
