// Modelos de contrato por serviço. A base é o contrato de Landing Page do estúdio; cada serviço muda objeto, cláusulas próprias e Anexo I.
// Nomes, CNPJ e assinaturas dos sócios vêm do banco (perfil de cada sócio) e nunca ficam neste arquivo.
import { money } from '../../utils/format.ts';

export type ContractKind = 'projeto' | 'servico';
/** Campos que completam o modelo (contracts.details). */
export interface ContractDetails {
  tax_id?: string; address?: string; representative?: string; representative_tax?: string;
  project_name?: string; entry?: number | null; days?: string; months?: string; notice?: string; annex?: string;
  /** Texto editado à mão ou arquivo próprio: o modelo não reescreve mais o contrato. */
  custom_text?: boolean;
}
export interface PartnerData { name: string; tax_id: string }
export interface TemplateInput {
  service: string; kind: ContractKind; details: ContractDetails;
  client_name: string; company_name: string; contract_value: number | null; payment_method: string; partners: PartnerData[];
}

export interface ServiceTemplate {
  service: string; kind: ContractKind; hint: string;
  /** Completa "prestarão serviços de …". */
  object: string;
  /** Cláusulas próprias, somadas às seções 2 (objeto), 5 (obrigações) e 8 (propriedade intelectual). */
  scope?: string[]; duties?: string[]; rights?: string[];
  /** Itens do Anexo I a preencher. */
  annex: string[];
}

export const CUSTOM_SERVICE = 'Outro serviço';
const CLOSING = ['Critérios de aceite, revisões e garantia', 'Condições complementares'];

export const TEMPLATES: ServiceTemplate[] = [
  { service: 'Landing page', kind: 'projeto', hint: 'Página única de campanha ou venda', object: 'criação e desenvolvimento de Landing Page',
    annex: ['Escopo, seções e entregáveis', 'Funcionalidades, integrações e acessos', 'Materiais e responsabilidades', 'Publicação, hospedagem e domínio', ...CLOSING] },
  { service: 'Website institucional', kind: 'projeto', hint: 'Site completo, com várias páginas', object: 'criação e desenvolvimento de website institucional',
    scope: ['Domínio, hospedagem, licenças pagas, produção de textos e de imagens só fazem parte do contrato quando indicados no Anexo I.'],
    annex: ['Páginas e entregáveis', 'Funcionalidades, integrações e acessos', 'Painel de edição e treinamento', 'Materiais e responsabilidades', 'Publicação, hospedagem e domínio', ...CLOSING] },
  { service: 'Identidade visual', kind: 'projeto', hint: 'Logotipo, cores, tipografia e manual', object: 'criação de identidade visual',
    scope: ['Pesquisa de anterioridade, registro de marca no INPI, impressão de materiais e licenças pagas de fontes ou imagens não estão incluídos, salvo previsão expressa no Anexo I.'],
    rights: ['A cessão alcança a proposta aprovada e seus arquivos finais. Estudos e propostas não escolhidos permanecem com os CONTRATADOS.'],
    annex: ['Entregáveis (logotipo, variações, manual e aplicações)', 'Formatos dos arquivos finais', 'Referências e materiais da CONTRATANTE', ...CLOSING] },
  { service: 'Branding', kind: 'projeto', hint: 'Estratégia, posicionamento e marca', object: 'branding, compreendendo a estratégia e a expressão da marca definidas no Anexo I',
    scope: ['Pesquisas de mercado pagas, pesquisa de anterioridade e registro de marca no INPI não estão incluídos, salvo previsão expressa no Anexo I.'],
    duties: ['A CONTRATANTE participará das etapas de pesquisa e validação e responde pela exatidão das informações fornecidas sobre o negócio.'],
    rights: ['A cessão alcança a proposta aprovada e seus arquivos finais. Estudos e propostas não escolhidos permanecem com os CONTRATADOS.'],
    annex: ['Etapas (diagnóstico, posicionamento, nome, verbal e visual)', 'Entregáveis e formatos', 'Participantes e materiais da CONTRATANTE', ...CLOSING] },
  { service: 'Social media', kind: 'servico', hint: 'Gestão mensal de redes sociais', object: 'gestão de redes sociais',
    scope: ['Verba de impulsionamento, captação de foto e vídeo, contratação de influenciadores e atendimento aos seguidores não estão incluídos, salvo previsão expressa no Anexo I.'],
    duties: ['Os conteúdos serão enviados para aprovação da CONTRATANTE antes da publicação. O atraso na aprovação ou no envio de materiais poderá deslocar as publicações do período.',
      'A CONTRATANTE responde pela veracidade das informações e pelas autorizações de uso das imagens que fornecer.',
      'Alcance, engajamento e vendas dependem de fatores externos e das próprias plataformas, e não constituem resultado garantido.'],
    annex: ['Redes sociais atendidas', 'Quantidade e formatos por mês', 'Calendário e prazo de aprovação', 'Relatórios e reuniões', 'Materiais e acessos', 'Condições complementares'] },
  { service: 'Tráfego pago', kind: 'servico', hint: 'Gestão mensal de anúncios', object: 'planejamento e gestão de campanhas de tráfego pago',
    scope: ['A verba de mídia não está incluída no valor deste contrato e será paga pela CONTRATANTE diretamente às plataformas.'],
    duties: ['A CONTRATANTE manterá a titularidade das contas de anúncio e dos meios de pagamento e concederá aos CONTRATADOS os acessos necessários.',
      'Aumentos da verba de mídia dependem de aprovação prévia da CONTRATANTE.',
      'Resultados de campanha dependem de mercado, oferta, atendimento e regras das plataformas, e não são garantidos. Bloqueios ou mudanças feitos pelas plataformas não são imputáveis aos CONTRATADOS, salvo quando causados por eles.'],
    annex: ['Plataformas e contas atendidas', 'Verba de mídia prevista por mês', 'Objetivos e públicos', 'Criativos e páginas (se contratados)', 'Relatórios e reuniões', 'Condições complementares'] },
  { service: 'Produção audiovisual', kind: 'projeto', hint: 'Captação, edição, fotos e vídeos', object: 'produção audiovisual',
    scope: ['Locação, elenco, deslocamento, alimentação, equipamentos extras e licenças de trilha ou de banco de imagens não estão incluídos, salvo previsão expressa no Anexo I.'],
    duties: ['Data, local e participantes da captação serão combinados por escrito. Custos já assumidos em razão de remarcação ou cancelamento pela CONTRATANTE serão comprovados e reembolsados por ela.',
      'A CONTRATANTE obterá as autorizações de uso de imagem, voz e local das pessoas e dos espaços que indicar.'],
    rights: ['Os arquivos brutos só serão entregues quando previstos no Anexo I.'],
    annex: ['Peças, duração e formatos', 'Roteiro, data e local da captação', 'Equipe, equipamentos, trilha e locução', 'Materiais e responsabilidades', ...CLOSING] }
];
const CUSTOM: ServiceTemplate = { service: CUSTOM_SERVICE, kind: 'projeto', hint: 'Consultoria ou texto próprio', object: '', annex: ['Escopo e entregáveis', 'Materiais e responsabilidades', ...CLOSING] };

export const templateOf = (service: string | null | undefined) => TEMPLATES.find(item => item.service === service) ?? CUSTOM;
export const BLANK = '[PREENCHER]';
export const annexOf = (service: string) => templateOf(service).annex.map(item => item + ': ' + BLANK).join('\n');

const list = (items: string[]) => items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' e ' + items.at(-1);
const or = (value: string | undefined | null, blank: string) => value?.trim() || '[' + blank + ']';

/** Texto completo do contrato. Tudo o que ainda falta aparece entre colchetes, em maiúsculas. */
export function buildContract(input: TemplateInput): string {
  const { service, kind, details, partners } = input;
  const model = templateOf(service);
  const studio = input.company_name.trim() || 'BØW Studio';
  const object = model.object || or(service === CUSTOM_SERVICE ? '' : service, 'SERVIÇO CONTRATADO');
  const total = input.contract_value != null ? money(input.contract_value) : 'R$ [VALOR]';
  const project = details.project_name?.trim();
  const people = partners.length ? list(partners.map(person => person.name + ' — CNPJ: ' + or(person.tax_id, 'CNPJ DO SÓCIO'))) : '[NOME E CNPJ DOS SÓCIOS]';
  const terms = or(input.payment_method, 'CONDIÇÕES DE PAGAMENTO').replace(/[.\s]+$/, '');
  const fixed = kind === 'projeto';
  const sections: Array<[title: string, clauses: string[]]> = [
    ['OBJETO E ENTREGÁVEIS', [
      `Os CONTRATADOS prestarão serviços de ${object}${project ? ' para o projeto ' + project : ''}, conforme escopo acordado entre as partes.`,
      'As especificações, quantidades, materiais, critérios de aceite e demais entregáveis são os definidos no Anexo I, que integra este contrato.',
      'Não estão incluídos serviços, licenças, manutenção ou funcionalidades não previstos expressamente no escopo aprovado.',
      ...(model.scope ?? [])
    ]],
    fixed ? ['PRAZO E CONDIÇÕES DE ENTREGA', [
      'O prazo terá início após a assinatura, a confirmação da entrada e o recebimento dos materiais, informações e acessos indispensáveis à execução.',
      `Os CONTRATADOS deverão apresentar a primeira versão do projeto em até ${or(details.days, 'PRAZO')} dias corridos, contados do cumprimento das condições do item 3.1. A entrega da primeira versão não se confunde com a publicação ou aprovação final.`,
      'Atrasos atribuíveis à CONTRATANTE ou mudanças de escopo poderão alterar o cronograma, mediante comunicação e formalização por escrito.',
      'A partir do primeiro dia corrido após a data-limite aplicável, por atraso imputável aos CONTRATADOS na entrega da primeira versão, será aplicado desconto diário de 0,75% (zero vírgula setenta e cinco por cento) sobre o valor total contratado, cumulativo e sem capitalização, limitado ao valor total do contrato. O desconto será abatido do saldo devido ou restituído, se já quitado.'
    ]] : ['VIGÊNCIA E EXECUÇÃO', [
      'A execução terá início após a assinatura, a confirmação do primeiro pagamento e o recebimento dos materiais, informações e acessos indispensáveis.',
      details.months?.trim() ? `Este contrato vigora por ${details.months.trim()} meses, contados da assinatura, e pode ser renovado por acordo escrito entre as partes.` : 'Este contrato vigora por prazo indeterminado, a partir da assinatura.',
      `Qualquer das partes poderá encerrá-lo mediante aviso escrito com antecedência mínima de ${or(details.notice, 'PRAZO DE AVISO')} dias, permanecendo devidos os valores dos serviços prestados até a data do encerramento.`,
      'Atrasos atribuíveis à CONTRATANTE no envio de materiais, acessos ou aprovações poderão alterar o cronograma do período, mediante comunicação por escrito.'
    ]],
    ['PREÇO E PAGAMENTO', [
      `O valor ${fixed ? 'total' : 'mensal'} é de ${total}${fixed && details.entry ? ', com entrada de ' + money(details.entry) : ''}. Condições de pagamento: ${terms}.`,
      'O pagamento ocorrerá em conta/PIX indicada formalmente pelos CONTRATADOS, com recibo ou documento fiscal pertinente e observância das retenções tributárias legalmente aplicáveis.',
      'Após aviso escrito e prazo de 5 (cinco) dias úteis para regularização de parcela vencida e formalmente acordada, os CONTRATADOS poderão suspender os serviços, com ajuste proporcional dos prazos afetados.'
    ]],
    ['OBRIGAÇÕES E APROVAÇÕES', [
      fixed ? 'Compete aos CONTRATADOS planejar, desenvolver, testar e entregar o escopo aprovado, comunicar impedimentos relevantes e corrigir defeitos conforme a garantia aplicável.'
        : 'Compete aos CONTRATADOS planejar e executar o escopo aprovado, comunicar impedimentos relevantes e prestar contas do trabalho conforme o Anexo I.',
      'Compete à CONTRATANTE realizar os pagamentos, indicar um ponto focal, fornecer materiais e acessos legítimos, esclarecer as regras do negócio e responder às solicitações de validação em tempo hábil.',
      ...(model.duties ?? [])
    ]],
    [fixed ? 'ALTERAÇÕES, TESTES E GARANTIA' : 'ALTERAÇÕES DE ESCOPO', [
      'Mudanças de escopo exigem aprovação escrita de eventual orçamento adicional e novo cronograma.' + (fixed ? ' Testes, revisões e garantia constarão no Anexo I, sem prejuízo dos direitos legais.' : '')
    ]],
    ['CONFIDENCIALIDADE, SEGURANÇA E DADOS', [
      'As partes preservam o sigilo de credenciais, código não público, estratégias e informações comerciais ou pessoais acessadas em razão do contrato, ressalvadas obrigações legais.',
      'Quando houver tratamento de dados pessoais, cada parte cumprirá as obrigações que lhe couberem pela LGPD, incluindo controle de acesso, uso limitado à finalidade contratada e medidas razoáveis de segurança. As instruções de tratamento, responsabilidades e eventual uso de fornecedores deverão ser detalhados antes da entrada de dados reais.',
      'Incidentes de segurança que possam afetar dados pessoais da outra parte deverão ser comunicados prontamente, com informações disponíveis para avaliação e providências cabíveis.'
    ]],
    ['PROPRIEDADE INTELECTUAL E TECNOLOGIAS', [
      (fixed ? 'Após quitação integral' : 'Após o pagamento do período correspondente') + ', a CONTRATANTE receberá os direitos patrimoniais sobre os materiais originais desenvolvidos especificamente para ela, na extensão necessária à sua utilização, manutenção, modificação e exploração, ressalvados direitos de terceiros e licenças aplicáveis.',
      'Os CONTRATADOS assegurarão as autorizações e cessões necessárias dos profissionais que participarem da execução.',
      'Os arquivos e acessos a entregar serão aqueles listados no Anexo I. Não se presume a transferência de contas pessoais ou ferramentas internas dos CONTRATADOS.',
      ...(model.rights ?? [])
    ]],
    ['DISPOSIÇÕES FINAIS', [
      `Os CONTRATADOS atuam como pessoas jurídicas, utilizando “${studio}” apenas como identificação profissional. As responsabilidades individuais e obrigações legais seguem este instrumento e a legislação aplicável.`,
      'A assinatura eletrônica é admitida quando permitir identificação dos signatários e verificação da integridade do documento, conforme os meios legalmente aceitos pelas partes.',
      'O foro para controvérsias será o da Comarca de Rio Claro/SP, observadas as normas legais de competência.',
      'Por estarem de acordo, as partes assinam o presente contrato e o Anexo I. Quem assina pela CONTRATANTE declara possuir poderes para representá-la.'
    ]]
  ];
  return [
    ['1. IDENTIFICAÇÃO DAS PARTES',
      `CONTRATANTE: ${or(input.client_name, 'RAZÃO SOCIAL')}, CPF/CNPJ nº ${or(details.tax_id, 'CNPJ')}, com endereço em ${or(details.address, 'ENDEREÇO COMPLETO')}, neste ato por ${or(details.representative, 'NOME DO REPRESENTANTE')}, CPF ${or(details.representative_tax, 'CPF DO REPRESENTANTE')}.`,
      `CONTRATADOS: ${people}, pessoas jurídicas que atuam conjuntamente sob a denominação de apresentação profissional “${studio}”, sem CNPJ próprio.`,
      'As partes celebram o presente contrato, de acordo com as cláusulas seguintes.'].join('\n'),
    ...sections.map(([title, clauses], index) => [`${index + 2}. ${title}`, ...clauses.map((text, order) => `${index + 2}.${order + 1}. ${text}`)].join('\n')),
    ['ANEXO I — ESPECIFICAÇÕES DO ' + (fixed ? 'PROJETO' : 'SERVIÇO'), 'Projeto / cliente: ' + [project, or(input.client_name, 'RAZÃO SOCIAL')].filter(Boolean).join(' / '), details.annex?.trim() ?? annexOf(service)].join('\n')
  ].join('\n\n');
}

/** Campos do modelo que ainda estão em branco no texto. */
export const pendingFields = (body: string) => [...new Set(body.match(/\[[A-ZÀ-Ý][A-ZÀ-Ý0-9 /]*\]/g) ?? [])];

/** Nomes dos campos em branco como aparecem nos avisos. */
export const pendingNames = (body: string) => pendingFields(body).map(item => item === BLANK ? 'itens do Anexo I'
  : item.slice(1, -1).toLocaleLowerCase('pt-BR').replace(/\b(cnpj|cpf)\b/g, word => word.toUpperCase())).join(', ');

export interface BodyBlock { kind: 'heading' | 'text'; label?: string; text: string }
/** Separa títulos e numeração das cláusulas para a tela, o PDF e o DOCX usarem a mesma hierarquia. */
export function parseBody(body: string): BodyBlock[] {
  return body.split('\n').map(line => line.trim()).filter(Boolean).map((line): BodyBlock => {
    if (line.length <= 90 && /^(\d+\. )?[A-ZÀ-Ý][A-ZÀ-Ý ,/—-]{4,}$/.test(line)) return { kind: 'heading', text: line };
    const label = /^(\d+(?:\.\d+)+\.|[A-ZÀ-Ý][^:.[\]]{2,70}:)\s+/.exec(line);
    return label ? { kind: 'text', label: label[1], text: line.slice(label[0].length) } : { kind: 'text', text: line };
  });
}
