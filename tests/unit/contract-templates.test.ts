import assert from 'node:assert/strict';
import { test } from 'node:test';
import { annexOf, buildContract, parseBody, pendingFields, TEMPLATES, type TemplateInput } from '../../src/features/contracts/templates.ts';

const filled = (service: string, kind: 'projeto' | 'servico'): TemplateInput => ({
  service, kind, client_name: 'Café Teste LTDA', company_name: 'Estúdio Teste', contract_value: 4800, payment_method: '50% na assinatura e 50% na entrega.',
  partners: [{ name: 'Sócia Um', tax_id: '00.000.000/0001-00' }, { name: 'Sócio Dois', tax_id: '00.000.000/0002-00' }],
  details: { tax_id: '11.111.111/0001-11', address: 'Rua A, 1', representative: 'Ana Teste', representative_tax: '111.111.111-11', project_name: 'Campanha', entry: 2400, days: '40', months: '6', notice: '30',
    annex: 'Escopo: uma página' }
});

test('cada serviço gera um contrato completo, numerado em sequência e sem campos em branco', () => {
  const texts = TEMPLATES.map(({ service, kind }) => {
    const text = buildContract(filled(service, kind));
    assert.deepEqual(pendingFields(text), [], service);
    const headings = parseBody(text).filter(block => block.kind === 'heading').map(block => block.text);
    assert.equal(headings.length, 10, service);
    headings.slice(0, 9).forEach((heading, index) => assert.ok(heading.startsWith(index + 1 + '. '), heading));
    assert.ok(headings[9].startsWith('ANEXO I'));
    assert.match(text, /Sócia Um — CNPJ: 00\.000\.000\/0001-00 e Sócio Dois/);
    assert.ok(!/undefined|null|\.\.(?!\d)/.test(text), service);
    return text;
  });
  assert.equal(new Set(texts).size, TEMPLATES.length);
});

test('projeto tem prazo e desconto por atraso; mensal tem vigência e aviso de cancelamento', () => {
  const project = buildContract(filled('Landing page', 'projeto'));
  assert.match(project, /em até 40 dias corridos/);
  assert.match(project, /0,75%/);
  assert.match(project, /com entrada de R\$\s2\.400,00/);
  const monthly = buildContract(filled('Social media', 'servico'));
  assert.match(monthly, /O valor mensal é de/);
  assert.match(monthly, /vigora por 6 meses/);
  assert.match(monthly, /antecedência mínima de 30 dias/);
  assert.ok(!monthly.includes('0,75%'));
});

test('campos em branco aparecem para conferência antes do envio', () => {
  const blank = buildContract({ service: 'Tráfego pago', kind: 'servico', details: {}, client_name: '', company_name: '', contract_value: null, payment_method: '', partners: [] });
  const missing = pendingFields(blank);
  for (const name of ['[RAZÃO SOCIAL]', '[VALOR]', '[PRAZO DE AVISO]', '[NOME E CNPJ DOS SÓCIOS]', '[PREENCHER]']) assert.ok(missing.includes(name), name);
  assert.ok(annexOf('Tráfego pago').includes('Verba de mídia'));
});

test('texto livre de contratos antigos continua inteiro', () => {
  const blocks = parseBody('Escopo do projeto\n\nCriação de uma página.\nObservação: sem hospedagem.');
  assert.deepEqual(blocks.map(block => [block.label, block.text].filter(Boolean).join(' ')), ['Escopo do projeto', 'Criação de uma página.', 'Observação: sem hospedagem.']);
});
