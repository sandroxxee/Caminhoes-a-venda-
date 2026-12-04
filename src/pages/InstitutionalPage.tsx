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
                O <strong>Caminhões à Venda</strong> é um portal brasileiro de anúncios e classificados dedicado à divulgação de caminhões, carretas, implementos rodoviários, máquinas pesadas, equipamentos e peças publicados por terceiros e anunciantes independentes.
              </p>
              <p>
                A plataforma atua na divulgação dos anúncios e na aproximação entre interessados, facilitando o contato direto entre comprador e anunciante. O portal não é necessariamente proprietário dos bens anunciados, não atua como fabricante ou garantidor dos veículos e não conduz diretamente as negociações nem recebe pagamentos referentes à compra e venda entre terceiros.
              </p>
              <p>
                Todas as informações, fotografias, preços, condições comerciais e disponibilidade de cada item são fornecidos pelos respectivos anunciantes e devem ser confirmados diretamente com o responsável pelo anúncio antes de qualquer compromisso.
              </p>
            </>
          )}

          {subpage === 'ajuda' && (
            <>
              <p>
                <strong>1. Como funciona o portal?</strong> O Caminhões à Venda reúne veículos, implementos, máquinas e peças anunciados na plataforma por particulares, transportadores e revendas parceiras.
              </p>
              <p>
                <strong>2. Como publicar um anúncio?</strong> Acesse &ldquo;Anunciar Grátis&rdquo;, escolha a categoria e preencha os dados reais do bem com fotografias atualizadas. O anúncio pode passar por conferência editorial de padronização antes de ficar visível no catálogo. Essa conferência não equivale à vistoria mecânica, perícia documental ou garantia de procedência.
              </p>
              <p>
                <strong>3. A plataforma vende os caminhões ou recebe pagamentos?</strong> Não. A negociação, a conferência documental, a vistoria presencial e o pagamento são tratados diretamente entre comprador e vendedor.
              </p>
              <p>
                <strong>4. Como confirmar preço e disponibilidade?</strong> Como os anúncios são publicados por terceiros, consulte diretamente o anunciante pelos canais exibidos na página do anúncio para confirmar valores, estado de conservação e disponibilidade atual.
              </p>
            </>
          )}

          {subpage === 'seguranca' && (
            <>
              <p>
                Os anúncios exibidos no portal são publicados por anunciantes independentes. Antes de fechar qualquer negócio, adote cuidados essenciais de verificação presencial e documental:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li><strong>Inspeção presencial obrigatória:</strong> verifique pessoalmente o estado mecânico, estrutural, quilometragem, numeração de chassi e motor do veículo ou equipamento antes de qualquer pagamento.</li>
                <li><strong>Conferência documental:</strong> consulte RENAVAM, CRLV-e, débitos, multas, restrições judiciais, gravames financeiros e histórico nos órgãos oficiais (DETRAN/SENATRAN) ou por meio de laudo cautelar independente.</li>
                <li><strong>Confirmação da titularidade e pagamento:</strong> negocie e efetue pagamentos exclusivamente com o proprietário legal ou empresa formalmente autorizada, evitando transferências, sinais ou PIX antecipados para contas de terceiros sem comprovação documental.</li>
                <li><strong>Disponibilidade e condições:</strong> confirme preço, forma de pagamento, garantias legais e disponibilidade diretamente com o anunciante.</li>
                <li><strong>Comunicação de irregularidades:</strong> caso identifique indícios de anúncio irregular ou fraudulento, utilize o canal Fale Conosco para solicitar análise editorial pela plataforma.</li>
              </ul>
            </>
          )}

          {subpage === 'termos' && (
            <div className="space-y-4">
              <p>
                Estes Termos de Uso regulam o acesso e a utilização do portal <strong>Caminhões à Venda</strong>. Ao navegar, cadastrar-se ou publicar anúncios, o usuário declara ciência das condições abaixo.
              </p>
              <div className="space-y-2">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#1877f2]" /> 1. Natureza da Plataforma
                </h2>
                <p>
                  O Caminhões à Venda funciona como portal de classificados e divulgação de veículos, caminhões, máquinas, implementos, equipamentos e peças anunciados por terceiros. A plataforma atua exclusivamente na divulgação dos anúncios e na aproximação entre interessados, não sendo proprietária dos bens publicados por terceiros, nem fabricante, revendedora ou garantidora das negociações celebradas entre usuários.
                </p>
              </div>
              <div className="space-y-2">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#1877f2]" /> 2. Responsabilidade pelos Anúncios e Informações
                </h2>
                <p>
                  Os anúncios são publicados por anunciantes independentes. Todas as informações, fotografias, descrições técnicas, preços, condições comerciais, regularidade documental e disponibilidade são fornecidos sob responsabilidade de cada anunciante, que se compromete a manter dados verdadeiros, atualizados e em conformidade com a legislação brasileira.
                </p>
              </div>
              <div className="space-y-2">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-[#1877f2]" /> 3. Negociação, Vistoria e Pagamento entre Terceiros
                </h2>
                <p>
                  A negociação, a inspeção presencial do bem, a conferência de procedência e documentação, a transferência de propriedade e o pagamento devem ser tratados diretamente entre comprador e vendedor (ou partes responsáveis pela comercialização). A disponibilidade e os valores exibidos nos anúncios estão sempre sujeitos à confirmação direta com o anunciante.
                </p>
              </div>
              <div className="space-y-2">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  4. Conferência Editorial, Selos Cadastrais e Ferramentas Auxiliares
                </h2>
                <p>
                  Eventual revisão editorial de anúncios ou indicação de &ldquo;Cadastro Conferido&rdquo; refere-se exclusivamente a critérios internos de conferência cadastral ou padronização editorial da conta/anúncio, não representando vistoria mecânica, perícia cautelar, atestado de procedência ou garantia de venda. Simuladores de financiamento, fichas informativas em PDF e minutas de recibo, contrato ou avaliação disponibilizados na plataforma são ferramentas auxiliares de referência, sem vínculo bancário, jurídico ou de garantia pela plataforma.
                </p>
              </div>
              <div className="space-y-2">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  5. Deveres Legais, Remoção de Conteúdo e Direitos do Usuário
                </h2>
                <p>
                  A plataforma reserva-se o direito de suspender ou remover anúncios que violem estes Termos ou a legislação aplicável, bem como atender solicitações fundamentadas de remoção e ordens judiciais nos termos do Marco Civil da Internet (Lei nº 12.965/2014). Nenhuma disposição destes Termos limita ou exclui obrigações legais imperativas atribuídas à plataforma ou direitos assegurados ao consumidor pela legislação brasileira (incluindo o Código de Defesa do Consumidor, quando aplicável aos serviços diretamente prestados pela plataforma).
                </p>
              </div>
            </div>
          )}

          {subpage === 'privacidade' && (
            <div className="space-y-4">
              <p>
                Esta Política de Privacidade descreve como o portal <strong>Caminhões à Venda</strong> realiza o tratamento de dados pessoais em conformidade com a Lei Geral de Proteção de Dados Pessoais (LGPD — Lei nº 13.709/2018) e o Marco Civil da Internet (Lei nº 12.965/2014).
              </p>
              <div className="space-y-2">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#1877f2]" /> 1. Dados Coletados e Finalidades
                </h2>
                <p>
                  Coletamos dados cadastrais e de contato fornecidos voluntariamente pelo usuário (como nome, e-mail, telefone/WhatsApp, cidade/UF e dados comerciais de anunciantes) e registros técnicos de acesso necessários para criar contas, publicar anúncios, viabilizar o contato entre interessados e anunciantes, prevenir abusos e cumprir obrigações legais.
                </p>
              </div>
              <div className="space-y-2">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  2. Compartilhamento de Dados
                </h2>
                <p>
                  Quando o interessado envia uma mensagem, proposta ou inicia contato com um anunciante, os dados necessários ao atendimento são disponibilizados ao respectivo anunciante para viabilizar a comunicação direta. Também podemos utilizar provedores de hospedagem, envio de comunicações e publicidade (como cookies e serviços de anúncios), observadas as bases legais aplicáveis.
                </p>
              </div>
              <div className="space-y-2">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  3. Cookies e Preferências
                </h2>
                <p>
                  Utilizamos cookies e armazenamento local para funcionamento do portal, preferências de interface, métricas de uso e exibição de anúncios. O usuário pode gerenciar ou limpar cookies diretamente nas configurações do navegador.
                </p>
              </div>
              <div className="space-y-2">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  4. Direitos do Titular e Canal de Atendimento
                </h2>
                <p>
                  Nos termos do art. 18 da LGPD, o titular pode solicitar confirmação da existência de tratamento, acesso, correção de dados incompletos ou desatualizados, eliminação quando aplicável, revogação de consentimento e informações sobre compartilhamento, entrando em contato pelo canal indicado em &ldquo;Fale Conosco&rdquo;.
                </p>
              </div>
            </div>
          )}

          {subpage === 'contato' && (
            <div className="space-y-4 pt-2">
              <p>
                Utilize os canais abaixo para atendimento sobre funcionamento do portal, cadastro, publicação de anúncios, privacidade (LGPD) ou reporte de anúncios irregulares.
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                Para dúvidas sobre preço, estado de conservação, documentação ou disponibilidade de um veículo específico, consulte diretamente o anunciante na página do respectivo anúncio.
              </p>
              <div className="bg-slate-50 dark:bg-slate-900 p-6 rounded-2xl space-y-2 border border-slate-200 dark:border-slate-700">
                <p className="flex items-center gap-2"><Mail className="w-4 h-4 text-[#1877f2]" /> <strong>E-mail de Atendimento:</strong> contato@caminhoesavenda.com</p>
                <p><strong>WhatsApp de Suporte da Plataforma:</strong> (11) 99999-0000</p>
                <p><strong>Endereço Institucional:</strong> Av. Paulista, 1000 - São Paulo - SP</p>
              </div>
            </div>
          )}

          {subpage !== 'sobre' &&
            subpage !== 'ajuda' &&
            subpage !== 'seguranca' &&
            subpage !== 'termos' &&
            subpage !== 'privacidade' &&
            subpage !== 'contato' && (
              <p>
                O portal Caminhões à Venda atua na divulgação de anúncios publicados por terceiros e na aproximação entre interessados. Consulte nossos Termos de Uso e Política de Privacidade para mais detalhes.
              </p>
            )}
        </div>
      </div>
    </div>
  );
};
