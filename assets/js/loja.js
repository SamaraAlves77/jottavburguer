// loja.js — Horário de funcionamento e regras de entrega
// Tudo vem do config.json (editável no painel). Se o config não tiver estas
// partes, o cardápio funciona como antes: sempre aberto e taxa "a combinar".

(function () {
    'use strict';

    const FUSO = 'America/Fortaleza'; // Parnaíba-PI (UTC-3, sem horário de verão)
    const NOMES_DIA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

    // ── Data e hora na cidade da loja (não no celular do cliente) ──
    function agoraNaLoja() {
        const partes = new Intl.DateTimeFormat('en-US', {
            timeZone: FUSO, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false
        }).formatToParts(new Date());
        const get = t => partes.find(p => p.type === t)?.value;
        const dia = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
        const h = parseInt(get('hour'), 10) % 24;
        const m = parseInt(get('minute'), 10);
        return { dia, minutos: h * 60 + m };
    }

    function paraMinutos(hhmm) {
        const [h, m] = String(hhmm || '00:00').split(':').map(Number);
        return (h || 0) * 60 + (m || 0);
    }

    // Turnos que valem num dia, já resolvendo o que passa da meia-noite
    // (ex.: 18:00–01:00 vale até 24:00 no dia e de 00:00 a 01:00 no dia seguinte)
    function turnosDoDia(cfg, dia) {
        const dias = cfg.dias || {};
        const lista = [];
        (dias[dia] || []).forEach(t => {
            const a = paraMinutos(t.abre), f = paraMinutos(t.fecha);
            if (f > a) lista.push({ a, f, abre: t.abre, fecha: t.fecha });
            else lista.push({ a, f: 24 * 60, abre: t.abre, fecha: t.fecha });
        });
        const ontem = (dia + 6) % 7;
        (dias[ontem] || []).forEach(t => {
            const a = paraMinutos(t.abre), f = paraMinutos(t.fecha);
            if (f <= a && f > 0) lista.push({ a: 0, f, abre: t.abre, fecha: t.fecha, deOntem: true });
        });
        return lista;
    }

    // Situação agora: { aberto, motivo, ate, proximo }
    function situacao(config) {
        const cfg = config?.funcionamento;
        if (!cfg || cfg.usar_horario === false) return { aberto: true, semHorario: true };
        if (cfg.pausa_manual) {
            return { aberto: false, motivo: 'pausa', texto: cfg.mensagem_pausa || 'Estamos fechados no momento.' };
        }
        const { dia, minutos } = agoraNaLoja();
        const atual = turnosDoDia(cfg, dia).find(t => minutos >= t.a && minutos < t.f);
        if (atual) return { aberto: true, ate: atual.fecha };

        // Próxima abertura (hoje mais tarde ou nos próximos 7 dias)
        for (let i = 0; i < 7; i++) {
            const d = (dia + i) % 7;
            const turnos = (cfg.dias?.[d] || []).map(t => ({ a: paraMinutos(t.abre), abre: t.abre }))
                .filter(t => i > 0 || t.a > minutos)
                .sort((x, y) => x.a - y.a);
            if (turnos.length) {
                const quando = i === 0 ? 'hoje' : (i === 1 ? 'amanhã' : NOMES_DIA[d]);
                return { aberto: false, motivo: 'horario', proximo: `${quando} às ${turnos[0].abre}` };
            }
        }
        return { aberto: false, motivo: 'horario' };
    }

    // ── Entrega ───────────────────────────────────────
    function cfgEntrega(config) {
        const e = config?.entrega || {};
        return {
            entrega: e.entrega !== false,
            retirada: e.retirada !== false,
            modo: e.modo_taxa || 'a_combinar',          // a_combinar | fixa | bairro
            taxaFixa: Number(e.taxa_fixa) || 0,
            bairros: (e.bairros || []).filter(b => b && b.nome && b.ativo !== false),
            outroBairro: e.bairro_nao_listado || 'a_combinar', // a_combinar | nao_entrega
            gratisAcima: Number(e.gratis_acima) || 0,
            pedidoMinimo: Number(e.pedido_minimo) || 0,
            minimoSoEntrega: e.minimo_so_entrega !== false,
            aviso: e.aviso_taxa || config?.pedido?.aviso_taxa || ''
        };
    }

    // Taxa para um pedido: { valor (número ou null = a combinar), texto, naoEntrega }
    function calcularTaxa(config, subtotal, bairroEscolhido) {
        const c = cfgEntrega(config);
        if (c.gratisAcima > 0 && subtotal >= c.gratisAcima) return { valor: 0, texto: 'Grátis' };
        if (c.modo === 'fixa') return { valor: c.taxaFixa, texto: c.taxaFixa ? null : 'Grátis' };
        if (c.modo === 'bairro') {
            if (!bairroEscolhido) return { valor: null, texto: 'Escolha o bairro' };
            const b = c.bairros.find(x => x.nome === bairroEscolhido);
            if (b) return { valor: Number(b.taxa) || 0 };
            if (c.outroBairro === 'nao_entrega') return { valor: null, naoEntrega: true, texto: 'Não entregamos nesse bairro' };
            return { valor: null, texto: 'A combinar' };
        }
        return { valor: null, texto: 'A combinar' };
    }

    window.Loja = { situacao, cfgEntrega, calcularTaxa, agoraNaLoja, NOMES_DIA };
})();
