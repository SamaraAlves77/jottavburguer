// admin-operacao.js — Painel: Funcionamento, Entrega, opções do item, esgotado, combo
// Usa as variáveis e funções do admin.html (configData, cardapioData, secaoAtual,
// salvarConfig, salvarCardapio, setStatus, renderizarItens).

(function () {
    'use strict';
    const $ = id => document.getElementById(id);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const DIAS = [
        { i: 1, nome: 'Segunda' }, { i: 2, nome: 'Terça' }, { i: 3, nome: 'Quarta' },
        { i: 4, nome: 'Quinta' }, { i: 5, nome: 'Sexta' }, { i: 6, nome: 'Sábado' }, { i: 0, nome: 'Domingo' }
    ];

    window.opMarcarPendente = () => setStatus('Alteração pendente — clique em Salvar para aplicar.', 'info');

    // ══════════ FUNCIONAMENTO ══════════
    function renderizarFuncionamento() {
        const f = configData.funcionamento || {};
        $('op-usar-horario').checked = f.usar_horario === true || (f.usar_horario === undefined && !!f.dias);
        $('op-pausa').checked = f.pausa_manual === true;
        $('op-pausa-msg').value = f.mensagem_pausa || '';
        $('op-aceita-fora').checked = f.aceita_fora_horario === true;
        const dias = f.dias || {};
        $('op-dias').innerHTML = DIAS.map(d => {
            const turnos = dias[d.i] || [];
            const t1 = turnos[0] || { abre: '18:00', fecha: '23:00' };
            const t2 = turnos[1];
            return `
            <div class="op-dia" data-dia="${d.i}">
              <label class="toggle-ativo" title="Abre neste dia">
                <input type="checkbox" class="op-dia-aberto" ${turnos.length ? 'checked' : ''} onchange="opAlternarDia(this)">
                <span class="toggle-slider"></span>
              </label>
              <span class="op-dia-nome">${d.nome}</span>
              <div class="op-turnos" ${turnos.length ? '' : 'hidden'}>
                <div class="op-turno">
                  <input type="time" class="op-abre" value="${t1.abre}" aria-label="${d.nome}: abre" oninput="opMarcarPendente()">
                  <span>às</span>
                  <input type="time" class="op-fecha" value="${t1.fecha}" aria-label="${d.nome}: fecha" oninput="opMarcarPendente()">
                </div>
                <div class="op-turno op-turno2" ${t2 ? '' : 'hidden'}>
                  <input type="time" class="op-abre2" value="${t2 ? t2.abre : '11:00'}" aria-label="${d.nome}: 2º turno abre" oninput="opMarcarPendente()">
                  <span>às</span>
                  <input type="time" class="op-fecha2" value="${t2 ? t2.fecha : '14:00'}" aria-label="${d.nome}: 2º turno fecha" oninput="opMarcarPendente()">
                  <button type="button" class="btn-icon danger" onclick="opTurno2(this,false)" title="Tirar 2º turno">✕</button>
                </div>
                <button type="button" class="op-link" onclick="opTurno2(this,true)" ${t2 ? 'hidden' : ''}>+ 2º turno (ex.: almoço)</button>
              </div>
              <span class="op-dia-fechado" ${turnos.length ? 'hidden' : ''}>Fechado</span>
            </div>`;
        }).join('');
    }

    window.opAlternarDia = cb => {
        const dia = cb.closest('.op-dia');
        dia.querySelector('.op-turnos').hidden = !cb.checked;
        dia.querySelector('.op-dia-fechado').hidden = cb.checked;
        opMarcarPendente();
    };
    window.opTurno2 = (btn, mostrar) => {
        const dia = btn.closest('.op-dia');
        dia.querySelector('.op-turno2').hidden = !mostrar;
        dia.querySelector('.op-turnos > .op-link').hidden = mostrar;
        opMarcarPendente();
    };

    window.opCopiarHorarioSegunda = () => {
        const dias = [...document.querySelectorAll('.op-dia')];
        const seg = dias.find(d => d.dataset.dia === '1');
        if (!seg || !seg.querySelector('.op-dia-aberto').checked) { setStatus('Ligue e preencha a segunda-feira primeiro.', 'erro'); return; }
        const abre = seg.querySelector('.op-abre').value, fecha = seg.querySelector('.op-fecha').value;
        const tem2 = !seg.querySelector('.op-turno2').hidden;
        const abre2 = seg.querySelector('.op-abre2').value, fecha2 = seg.querySelector('.op-fecha2').value;
        dias.forEach(d => {
            if (d === seg || !d.querySelector('.op-dia-aberto').checked) return;
            d.querySelector('.op-abre').value = abre; d.querySelector('.op-fecha').value = fecha;
            d.querySelector('.op-turno2').hidden = !tem2;
            d.querySelector('.op-turnos > .op-link').hidden = tem2;
            d.querySelector('.op-abre2').value = abre2; d.querySelector('.op-fecha2').value = fecha2;
        });
        setStatus(`Horário ${abre}–${fecha} copiado para os dias abertos. Clique em "Salvar funcionamento".`, 'info');
    };

    window.opSalvarFuncionamento = () => {
        const dias = {};
        document.querySelectorAll('.op-dia').forEach(el => {
            if (!el.querySelector('.op-dia-aberto').checked) return;
            const t = [{ abre: el.querySelector('.op-abre').value, fecha: el.querySelector('.op-fecha').value }];
            if (!el.querySelector('.op-turno2').hidden) t.push({ abre: el.querySelector('.op-abre2').value, fecha: el.querySelector('.op-fecha2').value });
            dias[el.dataset.dia] = t.filter(x => x.abre && x.fecha);
        });
        configData.funcionamento = {
            usar_horario: $('op-usar-horario').checked,
            pausa_manual: $('op-pausa').checked,
            mensagem_pausa: $('op-pausa-msg').value.trim(),
            aceita_fora_horario: $('op-aceita-fora').checked,
            dias
        };
        salvarConfig();
    };

    // ══════════ ENTREGA ══════════
    function renderizarEntrega() {
        const e = configData.entrega || {};
        $('op-tem-entrega').checked = e.entrega !== false;
        $('op-tem-retirada').checked = e.retirada !== false;
        const modo = e.modo_taxa || 'a_combinar';
        document.querySelectorAll('input[name="op-modo-taxa"]').forEach(r => { r.checked = r.value === modo; });
        $('op-taxa-fixa').value = e.taxa_fixa ?? '';
        $('op-outro-bairro').value = e.bairro_nao_listado || 'a_combinar';
        $('op-gratis-acima').value = e.gratis_acima || 0;
        $('op-pedido-minimo').value = e.pedido_minimo || 0;
        $('op-minimo-so-entrega').checked = e.minimo_so_entrega !== false;
        $('op-aviso-taxa').value = e.aviso_taxa || configData.pedido?.aviso_taxa || '';
        opBairros = (e.bairros || []).map(b => ({ ...b }));
        renderizarBairros();
        opMostrarModoTaxa(true);
    }

    let opBairros = [];
    function renderizarBairros() {
        $('op-bairros').innerHTML = opBairros.length ? opBairros.map((b, i) => `
            <div class="op-bairro">
              <label class="toggle-ativo" title="Entrega neste bairro">
                <input type="checkbox" ${b.ativo !== false ? 'checked' : ''} onchange="opBairroCampo(${i},'ativo',this.checked)">
                <span class="toggle-slider"></span>
              </label>
              <input type="text" value="${esc(b.nome)}" placeholder="Nome do bairro" aria-label="Bairro" oninput="opBairroCampo(${i},'nome',this.value)">
              <span class="op-rs">R$</span>
              <input type="number" class="op-bairro-taxa" step="0.50" min="0" value="${b.taxa ?? ''}" aria-label="Taxa ${esc(b.nome)}" oninput="opBairroCampo(${i},'taxa',parseFloat(this.value)||0)">
              <button type="button" class="btn-icon danger" onclick="opExcluirBairro(${i})" title="Excluir ${esc(b.nome)}"><i class="fas fa-trash"></i></button>
            </div>`).join('')
            : '<p class="op-ajuda">Nenhum bairro ainda. Clique em "Novo bairro".</p>';
    }
    window.opBairroCampo = (i, campo, valor) => { opBairros[i][campo] = valor; opMarcarPendente(); };
    window.opNovoBairro = () => {
        opBairros.push({ nome: '', taxa: 0, ativo: true });
        renderizarBairros();
        const campos = document.querySelectorAll('#op-bairros input[type=text]');
        campos[campos.length - 1]?.focus();
        opMarcarPendente();
    };
    window.opExcluirBairro = i => {
        const nome = opBairros[i].nome || 'este bairro';
        if (!confirm(`Excluir o bairro "${nome}"?`)) return;
        opBairros.splice(i, 1); renderizarBairros(); opMarcarPendente();
    };
    window.opMostrarModoTaxa = (semPendente) => {
        const modo = document.querySelector('input[name="op-modo-taxa"]:checked')?.value || 'a_combinar';
        $('op-box-fixa').hidden = modo !== 'fixa';
        $('op-box-bairro').hidden = modo !== 'bairro';
        if (semPendente !== true) opMarcarPendente();
    };

    window.opSalvarEntrega = () => {
        const entrega = $('op-tem-entrega').checked, retirada = $('op-tem-retirada').checked;
        if (!entrega && !retirada) { setStatus('Deixe ligada pelo menos uma forma: entrega ou retirada.', 'erro'); return; }
        const modo = document.querySelector('input[name="op-modo-taxa"]:checked')?.value || 'a_combinar';
        const bairros = opBairros.map(b => ({ nome: String(b.nome || '').trim(), taxa: Number(b.taxa) || 0, ativo: b.ativo !== false })).filter(b => b.nome);
        if (modo === 'bairro' && !bairros.length) { setStatus('Cadastre pelo menos um bairro para cobrar por bairro.', 'erro'); return; }
        const nomes = bairros.map(b => b.nome.toLowerCase());
        if (new Set(nomes).size !== nomes.length) { setStatus('Tem bairro repetido na lista.', 'erro'); return; }
        configData.entrega = {
            entrega, retirada,
            modo_taxa: modo,
            taxa_fixa: parseFloat($('op-taxa-fixa').value) || 0,
            bairros,
            bairro_nao_listado: $('op-outro-bairro').value,
            gratis_acima: parseFloat($('op-gratis-acima').value) || 0,
            pedido_minimo: parseFloat($('op-pedido-minimo').value) || 0,
            minimo_so_entrega: $('op-minimo-so-entrega').checked,
            aviso_taxa: $('op-aviso-taxa').value.trim()
        };
        salvarConfig();
    };

    // ══════════ COMBO E BATATA ══════════
    function renderizarCombo() {
        const c = configData.combo || {};
        $('op-combo-ativo').checked = c.ativo !== false;
        $('op-batata-ativo').checked = configData.batata?.ativo !== false;
        const escolhidas = (c.categorias && c.categorias.length) ? c.categorias : ['hamburgueres-artesanais', 'acompanhamentos', 'bebidas'];
        $('op-combo-cats').innerHTML = cardapioData.filter(s => s.id !== 'adicionais-extras').map(s => `
            <label class="op-check"><input type="checkbox" value="${esc(s.id)}" ${escolhidas.includes(s.id) ? 'checked' : ''}> ${esc(s.nome)}</label>`).join('');
    }
    window.opLerCombo = () => {
        const cats = [...document.querySelectorAll('#op-combo-cats input:checked')].map(i => i.value);
        configLanding.combo = Object.assign({}, configLanding.combo, { ativo: $('op-combo-ativo').checked, categorias: cats });
        configLanding.batata = Object.assign({}, configLanding.batata, { ativo: $('op-batata-ativo').checked });
    };

    // ══════════ ESGOTADO (lista de itens) ══════════
    window.opAlternarEsgotado = (secIdx, itemIdx) => {
        const item = cardapioData[secIdx]?.itens[itemIdx];
        if (!item) return;
        item.disponivel = item.disponivel === false ? true : false;
        renderizarItens();
        setStatus(`"${item.nome}" → ${item.disponivel ? '🟢 Disponível' : '⛔ Esgotado'} — clique em "Salvar no GitHub" para aplicar.`, 'info');
    };

    // ══════════ OPÇÕES DO ITEM (modal) ══════════
    let gruposEdit = [];
    const MODELOS = {
        refri: () => ({ nome: 'Escolha o refrigerante', min: 1, max: 1, opcoes: [{ nome: 'Coca-Cola Lata', preco: 0 }, { nome: 'Guaraná Lata', preco: 0 }] }),
        ponto: () => ({ nome: 'Ponto da carne', min: 1, max: 1, opcoes: [{ nome: 'Ao ponto', preco: 0 }, { nome: 'Bem passada', preco: 0 }] }),
        vazio: () => ({ nome: '', min: 0, max: 1, opcoes: [{ nome: '', preco: 0 }] })
    };

    window.opCarregarExtrasItem = item => {
        gruposEdit = JSON.parse(JSON.stringify(item.grupos || []));
        $('edit-disponivel').checked = item.disponivel !== false;
        $('edit-remover').value = (item.remover || []).join(', ');
        $('edit-usa-adicionais').value = item.usa_adicionais || 'padrao';
        renderizarGrupos();
    };

    function renderizarGrupos() {
        $('edit-grupos').innerHTML = gruposEdit.map((g, gi) => `
          <div class="op-grupo">
            <div class="op-grupo-topo">
              <input type="text" value="${esc(g.nome)}" placeholder="Nome do grupo (ex.: Escolha o refrigerante)" aria-label="Nome do grupo" oninput="opGrupoCampo(${gi},'nome',this.value)">
              <button type="button" class="btn-icon danger" onclick="opExcluirGrupo(${gi})" title="Excluir grupo"><i class="fas fa-trash"></i></button>
            </div>
            <div class="op-grupo-regras">
              <label><input type="checkbox" ${Number(g.min) > 0 ? 'checked' : ''} onchange="opGrupoObrigatorio(${gi},this.checked)"> Obrigatório</label>
              <label>O cliente escolhe até <input type="number" min="1" max="20" value="${Math.max(1, Number(g.max) || 1)}" class="op-num" oninput="opGrupoCampo(${gi},'max',Math.max(1,parseInt(this.value)||1))"></label>
            </div>
            ${(g.opcoes || []).map((o, oi) => `
            <div class="op-opcao-linha">
              <label class="toggle-ativo" title="Disponível (desligado = esgotado)">
                <input type="checkbox" ${o.disponivel !== false ? 'checked' : ''} onchange="opOpcaoCampo(${gi},${oi},'disponivel',this.checked)">
                <span class="toggle-slider"></span>
              </label>
              <input type="text" value="${esc(o.nome)}" placeholder="Opção" aria-label="Opção" oninput="opOpcaoCampo(${gi},${oi},'nome',this.value)">
              <span class="op-rs">+R$</span>
              <input type="number" class="op-bairro-taxa" step="0.50" min="0" value="${o.preco || 0}" aria-label="Preço extra" oninput="opOpcaoCampo(${gi},${oi},'preco',parseFloat(this.value)||0)">
              <button type="button" class="btn-icon danger" onclick="opExcluirOpcao(${gi},${oi})" title="Excluir opção">✕</button>
            </div>`).join('')}
            <button type="button" class="op-link" onclick="opNovaOpcao(${gi})">+ opção</button>
          </div>`).join('');
    }

    window.opAdicionarGrupo = tipo => { gruposEdit.push(MODELOS[tipo]()); renderizarGrupos(); };
    window.opExcluirGrupo = gi => { if (confirm(`Excluir o grupo "${gruposEdit[gi].nome || 'sem nome'}"?`)) { gruposEdit.splice(gi, 1); renderizarGrupos(); } };
    window.opGrupoCampo = (gi, campo, valor) => { gruposEdit[gi][campo] = valor; };
    window.opGrupoObrigatorio = (gi, sim) => { gruposEdit[gi].min = sim ? 1 : 0; };
    window.opOpcaoCampo = (gi, oi, campo, valor) => { gruposEdit[gi].opcoes[oi][campo] = valor; };
    window.opNovaOpcao = gi => { gruposEdit[gi].opcoes.push({ nome: '', preco: 0 }); renderizarGrupos(); };
    window.opExcluirOpcao = (gi, oi) => { gruposEdit[gi].opcoes.splice(oi, 1); renderizarGrupos(); };

    window.opLerExtrasItem = () => {
        const grupos = gruposEdit.map(g => ({
            nome: String(g.nome || '').trim(),
            min: Number(g.min) > 0 ? 1 : 0,
            max: Math.max(1, Number(g.max) || 1),
            opcoes: (g.opcoes || []).map(o => {
                const op = { nome: String(o.nome || '').trim(), preco: Number(o.preco) || 0 };
                if (o.disponivel === false) op.disponivel = false;
                return op;
            }).filter(o => o.nome)
        })).filter(g => g.nome || g.opcoes.length);
        const semNome = grupos.find(g => !g.nome);
        if (semNome) return { erro: 'Dê um nome para cada grupo de opções (ex.: "Escolha o refrigerante").' };
        const vazio = grupos.find(g => !g.opcoes.length);
        if (vazio) return { erro: `O grupo "${vazio.nome}" precisa de pelo menos uma opção.` };
        return {
            disponivel: $('edit-disponivel').checked,
            grupos,
            remover: $('edit-remover').value.split(',').map(s => s.trim()).filter(Boolean),
            usa_adicionais: $('edit-usa-adicionais').value
        };
    };

    window.opAplicarExtras = (item, ex) => {
        if (ex.disponivel) delete item.disponivel; else item.disponivel = false;
        if (ex.grupos.length) item.grupos = ex.grupos; else delete item.grupos;
        if (ex.remover.length) item.remover = ex.remover; else delete item.remover;
        if (ex.usa_adicionais && ex.usa_adicionais !== 'padrao') item.usa_adicionais = ex.usa_adicionais; else delete item.usa_adicionais;
    };

    window.opCopiarParaSecao = () => {
        const ex = opLerExtrasItem();
        if (ex.erro) { alert(ex.erro); return; }
        const sec = cardapioData[secaoAtual];
        if (!confirm(`Copiar as opções (grupos, retirar ingrediente e adicionais) para os ${sec.itens.length} itens de "${sec.nome}"? Isso substitui as opções que eles já têm.`)) return;
        sec.itens.forEach(it => {
            const disp = it.disponivel;
            opAplicarExtras(it, { ...ex, disponivel: disp !== false });
            it.grupos = ex.grupos.length ? JSON.parse(JSON.stringify(ex.grupos)) : undefined;
            if (!it.grupos) delete it.grupos;
        });
        setStatus(`Opções copiadas para "${sec.nome}". Agora clique em "Salvar item" e depois em "Salvar no GitHub".`, 'info');
    };

    // ══════════ ADICIONAIS: disponível e máximo ══════════
    function melhorarAdicionais() {
        const sec = cardapioData.find(s => s.id === 'adicionais-extras');
        if (!sec) return;
        document.querySelectorAll('#lista-adicionais .adicional-row').forEach((row, i) => {
            const a = sec.itens[i];
            if (!a || row.querySelector('.op-adic-extra')) return;
            const extra = document.createElement('div');
            extra.className = 'op-adic-extra';
            extra.innerHTML = `
                <label class="toggle-ativo" title="Disponível (desligado = esgotado)">
                    <input type="checkbox" ${a.disponivel !== false ? 'checked' : ''}>
                    <span class="toggle-slider"></span>
                </label>
                <label class="op-max">máx. <input type="number" min="1" max="20" class="op-num" value="${a.max || 5}" aria-label="Máximo de ${esc(a.nome)} por item"></label>`;
            extra.querySelector('input[type=checkbox]').addEventListener('change', e => {
                if (e.target.checked) delete a.disponivel; else a.disponivel = false;
                opMarcarPendente();
            });
            extra.querySelector('input[type=number]').addEventListener('input', e => {
                a.max = Math.max(1, parseInt(e.target.value) || 5); opMarcarPendente();
            });
            row.insertBefore(extra, row.querySelector('.btn-icon'));
        });
    }
    // Reaplica depois de cada renderização da lista de adicionais
    const renderAdicOriginal = window.renderizarAdicionais;
    if (typeof renderAdicOriginal === 'function') {
        window.renderizarAdicionais = function () { renderAdicOriginal.apply(this, arguments); melhorarAdicionais(); };
    }

    // ══════════ EXIBIÇÃO DE ESGOTADOS ══════════
    function renderizarExibicao() {
        const mostrar = configData.exibicao?.mostrar_esgotados === true;
        document.querySelectorAll('input[name="op-esgotados"]').forEach(r => {
            r.checked = (r.value === 'mostrar') === mostrar;
        });
    }
    window.opSalvarExibicao = () => {
        const v = document.querySelector('input[name="op-esgotados"]:checked')?.value || 'esconder';
        configData.exibicao = Object.assign({}, configData.exibicao, { mostrar_esgotados: v === 'mostrar' });
        salvarConfig();
    };

    window.opRenderizarTudo = () => {
        renderizarExibicao();
        renderizarFuncionamento();
        renderizarEntrega();
        renderizarCombo();
        melhorarAdicionais();
    };
})();
