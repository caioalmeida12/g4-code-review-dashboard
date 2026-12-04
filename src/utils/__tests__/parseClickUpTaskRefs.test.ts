import { describe, it, expect } from 'vitest';
import {
  normalizeSearchFromClickUpInput,
  parseClickUpTaskRefs,
} from '../parseClickUpTaskRefs';

describe('parseClickUpTaskRefs', () => {
  it('extrai id de URL com team id', () => {
    expect(parseClickUpTaskRefs('https://app.clickup.com/t/3034181/17tmpu8j09n')).toEqual([
      '17tmpu8j09n',
    ]);
  });

  it('extrai id de URL curta sem team id', () => {
    expect(parseClickUpTaskRefs('https://app.clickup.com/t/17tmpu8j09n')).toEqual([
      '17tmpu8j09n',
    ]);
  });

  it('ignora query e hash', () => {
    expect(
      parseClickUpTaskRefs('https://app.clickup.com/t/3034181/17tmpu8j09n?comment=1#section'),
    ).toEqual(['17tmpu8j09n']);
  });

  it('extrai vários links multilinha com dedupe e ordem de aparição', () => {
    const input = `
https://app.clickup.com/t/3034181/17tmpu8j09n
https://app.clickup.com/t/3034181/17tmpu8hwkr
https://app.clickup.com/t/3034181/17tmpu8j09n
https://app.clickup.com/t/3034181/17tmpu8n3yu
https://app.clickup.com/t/3034181/17tmpu8hqmv
`;
    expect(parseClickUpTaskRefs(input)).toEqual([
      '17tmpu8j09n',
      '17tmpu8hwkr',
      '17tmpu8n3yu',
      '17tmpu8hqmv',
    ]);
  });

  it('aceita links separados por espaço ou vírgula', () => {
    expect(
      parseClickUpTaskRefs(
        'https://app.clickup.com/t/a1, https://app.clickup.com/t/3034181/b2 https://app.clickup.com/t/c3',
      ),
    ).toEqual(['a1', 'b2', 'c3']);
  });

  it('inclui ids crus misturados com links', () => {
    expect(
      parseClickUpTaskRefs('17tmpu8j09n https://app.clickup.com/t/3034181/17tmpu8hwkr'),
    ).toEqual(['17tmpu8j09n', '17tmpu8hwkr']);
  });

  it('retorna vazio para texto sem link nem id de task', () => {
    expect(parseClickUpTaskRefs('socket timeout')).toEqual([]);
  });

  it('ignora URL incompleta só com team id numérico', () => {
    expect(parseClickUpTaskRefs('https://app.clickup.com/t/3034181')).toEqual([]);
  });
});

describe('normalizeSearchFromClickUpInput', () => {
  it('marca paste ClickUp e limpa a barra para ids', () => {
    const result = normalizeSearchFromClickUpInput(`
https://app.clickup.com/t/3034181/17tmpu8j09n
https://app.clickup.com/t/3034181/17tmpu8hwkr
`);
    expect(result).toEqual({
      refs: ['17tmpu8j09n', '17tmpu8hwkr'],
      searchValue: '17tmpu8j09n 17tmpu8hwkr',
      isClickUpPaste: true,
    });
  });

  it('não trata busca textual comum como paste ClickUp', () => {
    const result = normalizeSearchFromClickUpInput('socket timeout');
    expect(result).toEqual({
      refs: [],
      searchValue: 'socket timeout',
      isClickUpPaste: false,
    });
  });

  it('trata id cru sozinho como ref sem marcar paste de link', () => {
    const result = normalizeSearchFromClickUpInput('17tmpu8j09n');
    expect(result.refs).toEqual(['17tmpu8j09n']);
    expect(result.searchValue).toBe('17tmpu8j09n');
    expect(result.isClickUpPaste).toBe(false);
  });
});
