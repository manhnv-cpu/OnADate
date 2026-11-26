// Collects the inputs and the statements of one `-filter_complex` graph. Labels are generated (l0, l1, ...), so no caller text
// ever becomes a label; validate-filter-script.ts re-checks the finished string anyway.
import type { ExportInput, GraphBuilder } from './export-compiler-types';

export function createGraphBuilder(): GraphBuilder {
  const inputs: ExportInput[] = [];
  const statements: string[] = [];
  return {
    input(i) {
      inputs.push(i);
      return inputs.length - 1;
    },
    chain(inLabels, filters) {
      const out = `l${statements.length}`;
      statements.push(`${inLabels.map((l) => `[${l}]`).join('')}${filters.join(',')}[${out}]`);
      return out;
    },
    toGraph: () => statements.join(';'),
    inputs: () => inputs,
  };
}
