import { redact } from './redact';

describe('redact', () => {
  it('tapa RFC de persona moral y física', () => {
    expect(redact('Constancia BEC190101AB1 - Edge')).toBe('Constancia [RFC] - Edge');
    expect(redact('Declaración FETL800101XY2.pdf')).toBe('Declaración [RFC].pdf');
  });

  it('tapa la CURP completa, no solo la parte que parece RFC', () => {
    expect(redact('IMSS FETL800101HDFRLS09 alta')).toBe('IMSS [CURP] alta');
  });

  it('tapa correos', () => {
    expect(redact('Re: nómina - ana.lopez@bsecologico.mx - Outlook')).toBe(
      'Re: nómina - [correo] - Outlook',
    );
  });

  it('deja intacto lo demás', () => {
    const title = 'Aspel NOI 11.0 - Empresa 04 - BS ECOLOGICO SA DE CV';
    expect(redact(title)).toBe(title);
    expect(redact('Prenomina_BS.xlsx - Excel')).toBe('Prenomina_BS.xlsx - Excel');
  });
});
