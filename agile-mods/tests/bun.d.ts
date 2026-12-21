// What the tests use of Bun and the runtime, for `claude plugin validate`, which type-checks every file
// here with only the engine's own declarations. Loosely typed on purpose: `bun test` runs them for real.
declare module 'bun:test' {
  export const describe: (name: string, fn: () => void) => void
  export const test: (name: string, fn: () => void | Promise<void>) => void
  export const beforeEach: (fn: () => void | Promise<void>) => void
  export const expect: (value: unknown) => any
}
declare module 'bun' {
  export class Glob {
    constructor(pattern: string)
    scan(root: string): AsyncIterable<string>
    scanSync(root: string): Iterable<string>
  }
}
declare const Bun: { file: (path: string) => { text: () => Promise<string> } }
declare const Buffer: { from: (bytes: Uint8Array) => { toString: (encoding: string) => string } }
declare function setTimeout(fn: (value?: any) => void, ms: number): unknown
interface ImportMeta { dir: string }
