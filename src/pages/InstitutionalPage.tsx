import React from 'react';
import { useApp } from '../context/AppContext';
import { ArrowLeft, ShieldCheck, Mail, HelpCircle, FileText, Lock } from 'lucide-react';

export const InstitutionalPage: React.FC<{ subpage: string }> = ({ subpage }) => {
  const { navigate } = useApp();

  const titles: Record<string, string> = {
    sobre: 'Sobre a Plataforma Caminhões à Venda',
    ajuda: 'Como Funciona a Plataforma',
    seguranca: 'Dicas de Segurança e Boas Práticas',
    termos: 'Termos de Uso e Condições',
    privacidade: 'Política de Privacidade e LGPD',
    contato: 'Fale Conosco | Atendimento'
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-12 space-y-8">
      <button onClick={() => navigate('/')} className="text-xs font-bold text-[#1877f2] flex items-center gap-1 cursor-pointer">
        <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Início
      </button>

      <div className="bg-white dark:bg-slate-800 p-8 sm:p-12 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700 space-y-6">
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
          {titles[subpage] || 'Página Institucional'}
        </h1>

        <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 space-y-4 leading-relaxed">
          {subpage === 'sobre' && (
            <>
              <p>
                O <strong>Caminhões à Venda</strong> é o portal líder especializado em classificados de veículos pesados, caminhões, carretas, implementos, máquinas e peças no Brasil.
              </p>
              <p>
                Nossa missão é conectar compradores a vendedores e revendas qualificadas com agilidade, transparência e contato humano direto pelo WhatsApp.
              </p>
            </>
          )}

          {subpage === 'ajuda' && (
            <>
              <p><strong>1. Como anunciar?</strong> Basta clicar em "Anunciar Grátis", escolher a categoria, preencher as especificações e fotos. O anúncio passará por moderação e será publicado rapidamente.</p>
              <p><strong>2. A negociação é feita pelo site?</strong> Não. Nós conectamos as partes. A negociação e o fechamento do negócio ocorrem diretamente entre comprador e vendedor.</p>
            </>
          )}

          {subpage === 'seguranca' && (
            <>
              <p><strong>Dicas essenciais de segurança:</strong></p>
              <ul className="list-disc pl-5 space-y-2">
                <li>Nunca faça depósitos ou PIX antecipados sem inspecionar o veículo pessoalmente.</li>
                <li>Desconfie de ofertas com preços muito abaixo da tabela de mercado.</li>
                <li>Realize transações e reuniões em locais seguros e movimentados.</li>
              </ul>
            </>
          )}

          {subpage === 'contato' && (
            <div className="space-y-4 pt-4">
              <p>Entre em contato conosco através dos nossos canais oficiais:</p>
              <div className="bg-slate-50 dark:bg-slate-900 p-6 rounded-2xl space-y-2">
                <p><strong>WhatsApp Oficial:</strong> (11) 99999-0000</p>
                <p><strong>E-mail:</strong> contato@caminhoesavenda.com</p>
                <p><strong>Endereço:</strong> Av. Paulista, 1000 - São Paulo - SP</p>
              </div>
            </div>
          )}

          {subpage !== 'sobre' && subpage !== 'ajuda' && subpage !== 'seguranca' && subpage !== 'contato' && (
            <p>Conteúdo oficial em conformidade com a legislação brasileira vigente e diretrizes da LGPD.</p>
          )}
        </div>
      </div>
    </div>
  );
};
