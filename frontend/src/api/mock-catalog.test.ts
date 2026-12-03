import { describe, expect, it } from 'vitest';
import { mockClients } from './mock';
import { saveMockClient, saveMockProcess } from './mock-catalog';
import type { ClientInput } from './provisional';

const nuevo: ClientInput = {
  name: 'Ferretería Norte',
  rfc: 'fno1101015x1',
  type: 'MORAL',
  active: true,
  responsible_user_id: null,
  aliases: [' FN ', 'FN', ''],
  folder_paths: [],
  aspel_companies: [],
};

describe('catálogo (simulación)', () => {
  it('los datos de demo traen las reglas de BS Ecológico', () => {
    expect(mockClients[0]).toMatchObject({
      aliases: ['BS'],
      folder_paths: ['Z:\\Clientes\\BS_ECOLOGICO'],
      aspel_companies: ['Empresa 04'],
    });
  });

  it('da de alta un cliente con el RFC en mayúsculas y los alias limpios', () => {
    const result = saveMockClient(null, nuevo);
    expect(result).toMatchObject({ data: { rfc: 'FNO1101015X1', aliases: ['FN'] } });
  });

  it('rechaza un RFC inválido', () => {
    expect(saveMockClient('c-planeta', { rfc: 'XYZ' })).toMatchObject({ status: 400 });
  });

  it('un alias no puede ser de dos clientes', () => {
    expect(saveMockClient('c-planeta', { aliases: ['bs'] })).toMatchObject({
      status: 409,
      message: 'El alias "bs" ya es de BS Ecológico',
    });
  });

  it('no deja dos actividades con el mismo nombre', () => {
    expect(saveMockProcess('p-atencion', { name: 'nomina' })).toMatchObject({ status: 409 });
  });

  it('edita las palabras clave de una actividad', () => {
    const result = saveMockProcess('p-diot', { keywords: ['envío', 'acuse'] });
    expect(result).toMatchObject({ data: { id: 'p-diot', keywords: ['envío', 'acuse'] } });
  });
});
