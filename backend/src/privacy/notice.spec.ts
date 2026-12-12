import { buildNotice } from './notice';

const firm = {
  firm_name: 'Despacho Demo',
  address: 'Av. Reforma 1, Ciudad de México',
  contact_email: 'privacidad@despacho.test',
  full_notice_url: 'https://despacho.test/aviso',
};

describe('aviso de privacidad simplificado', () => {
  it('lleva los datos del despacho y el enlace al aviso integral', () => {
    const notice = buildNotice(firm);
    for (const value of Object.values(firm)) expect(notice?.text).toContain(value);
    expect(notice?.full_notice_url).toBe(firm.full_notice_url);
  });

  it('sin enlace, el aviso integral se pide por correo', () => {
    const notice = buildNotice({ ...firm, full_notice_url: '' });
    expect(notice?.full_notice_url).toBeNull();
    expect(notice?.text).toContain('Pida el aviso integral');
  });

  it.each(['firm_name', 'address', 'contact_email'] as const)('sin %s no hay aviso', (field) => {
    expect(buildNotice({ ...firm, [field]: '' })).toBeNull();
  });

  it('la versión cambia solo si cambia el texto', () => {
    const { version } = buildNotice(firm) ?? {};
    expect(version).toMatch(/^[0-9a-f]{8}$/);
    expect(buildNotice({ ...firm })?.version).toBe(version);
    expect(buildNotice({ ...firm, address: 'Otra calle 2' })?.version).not.toBe(version);
  });
});
