// Tipos de la API que usa la web, todos derivados del contrato (shared/api.openapi.yaml →
// schema.d.ts). No se escriben a mano: si cambia el contrato, corre `pnpm gen:api` y el
// compilador marca lo que hay que ajustar en las páginas.
import type { components, operations } from './schema';

type Schemas = components['schemas'];

/** Cuerpo JSON de una respuesta. */
type Json<R> = R extends { content: { 'application/json': infer B } } ? B : never;
/** Lo que devuelve una operación cuando sale bien (200 o 201). */
type Ok<Op> = Op extends { responses: infer R }
  ? 200 extends keyof R
    ? Json<R[200]>
    : 201 extends keyof R
      ? Json<R[201]>
      : never
  : never;
/** El cuerpo JSON que recibe una operación. */
type Body<Op> = Op extends { requestBody: infer B } ? Json<B> : never;
/** Los parámetros de consulta (?from=…&to=…) de una operación. */
type Query<Op> = Op extends { parameters: { query: infer Q } } ? Q : never;

// Bloques y revisión diaria.
export type Block = Schemas['Block'];
export type BlockPatch = Schemas['BlockPatch'];
export type ManualBlockInput = Schemas['NewManualBlock'];
export type ConfirmInput = Body<operations['confirmBlocks']>;
export type SplitInput = Body<operations['splitBlock']>;
/** Un tramo con hora de un bloque (GET /blocks/timeline), para la línea por hora. */
export type TimelineSpan = Schemas['TimelineSpan'];
/** Un evento del agente, como lo devuelve GET /blocks/{id}/events. */
export type ActivityEvent = Ok<operations['blockEvents']>[number];

// Catálogo.
export type Client = Schemas['Client'];
export type ClientInput = Schemas['ClientInput'];
export type Process = Schemas['Process'];
export type ProcessInput = Schemas['ProcessInput'];

// Administración.
export type UserRow = Schemas['UserRow'];
export type NewUserInput = Body<operations['createUser']>;
export type UserPatch = Body<operations['updateUser']>;
export type ClientRate = Schemas['ClientRate'];
/** Un usuario cuyo día se puede ver en la revisión (GET /blocks/users). */
export type UserRef = Schemas['UserRef'];
export type NewRateInput = Body<operations['createRate']>;
export type Settings = Schemas['Settings'];

// Aviso de privacidad.
export type PrivacyStatus = Schemas['PrivacyStatus'];
export type PrivacyNotice = NonNullable<PrivacyStatus['notice']>;

// Sesión.
export type LoginInput = Body<operations['login']>;
export type LoginResult = Ok<operations['login']>;

// Reportes (spec §7, B8): solo bloques confirmados; tiempos en segundos, dinero en MXN.
export type ReportRange = Pick<Query<operations['reportProfitability']>, 'from' | 'to'>;
export type HoursGroup = Query<operations['reportHours']>['group_by'];
export type ProfitabilityRow = Schemas['ProfitabilityRow'];
export type HoursRow = Schemas['HoursRow'];
export type TopActivityRow = Schemas['TopActivityRow'];
export type UnregisteredRow = Schemas['UnregisteredRow'];
export type ReworkRow = Schemas['ReworkRow'];
/** Tarjetas y alertas de arriba de los reportes (GET /reports/summary). */
export type ReportSummary = Schemas['ReportSummary'];
export type PeriodTotals = Schemas['PeriodTotals'];
export type ReportAlert = Schemas['ReportAlert'];

// IA de la web (decisión 010).
export type AiConfig = Schemas['AiConfig'];
export type AiProviderId = Schemas['AiProvider'];
export type AiSuggestion = Schemas['AiSuggestion'];
export type AiChatTurn = Schemas['AiChatTurn'];
