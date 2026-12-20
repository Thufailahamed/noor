/** The pure encoder inside the qrcode package (its main entry pulls in Node-only renderers). */
declare module 'qrcode/lib/core/qrcode' {
  export function create(text: string, options?: { errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H' }): {
    modules: { size: number; get(row: number, col: number): number | boolean };
    version: number;
  };
}
