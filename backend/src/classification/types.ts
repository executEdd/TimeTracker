// Datos que usan las reglas. Los nombres de la ventana siguen el contrato del evento (snake_case).

export type WindowInput = {
  process_name: string;
  window_title?: string | null;
  file_path?: string | null;
  url?: string | null;
  tab_title?: string | null;
};

export type ClientHints = {
  id: string;
  name: string;
  rfc: string | null;
  aliases: string[];
  folderPaths: string[];
  aspelCompanies: string[];
};

export type ProcessHints = {
  id: string;
  code: number;
  name: string;
  color: string;
  executables: string[];
  keywords: string[];
  urlPatterns: string[];
};

export type ClientRule = 'FOLDER' | 'HEADER' | 'ALIAS';
