// The app's tsconfig carries no Node types; the tests read a few source files with these.
declare module 'node:fs' {
  export function readFileSync(path: string | URL, encoding: 'utf8'): string;
}
