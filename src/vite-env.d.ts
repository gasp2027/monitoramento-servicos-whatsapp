/// <reference types="vite/client" />

declare module "mammoth/mammoth.browser" {
  const m: { extractRawText(i: { arrayBuffer: ArrayBuffer }): Promise<{ value: string }> };
  export default m;
}
