declare module 'citeproc' {
  class Engine {
    constructor(
      sys: { retrieveLocale: (lang: string) => string; retrieveItem: (id: string) => object },
      style: string,
      lang?: string,
      forceLang?: boolean,
    );
    setOutputFormat(format: 'html' | 'text'): void;
    updateItems(ids: string[]): void;
    makeBibliography(): false | [Record<string, unknown>, string[]];
    makeCitationCluster(items: { id: string }[]): string;
  }
  const CSL: { Engine: typeof Engine };
  export default CSL;
}
