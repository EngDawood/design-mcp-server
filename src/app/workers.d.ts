/**
 * The few Workers runtime types the dashboard uses. The full
 * @cloudflare/workers-types redeclares globals (Request, Headers, …) that
 * bun's types already declare for the rest of this repo, and the two clash.
 */
declare module "cloudflare:workers" {
  export abstract class DurableObject<Env = unknown> {
    protected ctx: {
      storage: {
        sql: { exec(sql: string, ...args: (string | number | null)[]): { toArray(): any[] } };
        transactionSync<T>(run: () => T): T;
      };
    };
    protected env: Env;
    constructor(ctx: DurableObject["ctx"], env: Env);
  }
}
