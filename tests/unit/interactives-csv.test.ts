import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv, parseTitledCsv, parseLines } from '@shared/interactives/csv';

describe('interactives CSV helpers', () => {
  it('parses quoted fields with commas, quotes and newlines', () => {
    const rows = parseCsv('title,description\r\n"A, b","He said ""hi""\nthen left"\n');
    expect(rows).toEqual([
      ['title', 'description'],
      ['A, b', 'He said "hi"\nthen left'],
    ]);
  });

  it('round-trips through toCsv and neutralizes formulas', () => {
    const csv = toCsv(['a', 'b'], [['=SUM(1)', 'x,"y"']]);
    expect(csv).toBe(`a,b\r\n'=SUM(1),"x,""y"""`);
    expect(parseCsv(csv)[1]).toEqual([`'=SUM(1)`, 'x,"y"']);
  });

  it('imports title/description rows with row-level issues', () => {
    const { rows, issues } = parseTitledCsv('Description,Title\nfirst desc,First\nno title,\n,Second\n');
    expect(rows).toEqual([
      { title: 'First', description: 'first desc' },
      { title: 'Second', description: '' },
    ]);
    expect(issues).toEqual([{ line: 3, message: 'Missing title; row skipped.' }]);
  });

  it('requires a title column', () => {
    const { rows, issues } = parseTitledCsv('name,notes\nA,B\n');
    expect(rows).toEqual([]);
    expect(issues[0].message).toMatch(/title/);
  });

  it('parses pasted lines, stripping bullets and blanks', () => {
    const { rows } = parseLines('- First\n\n2. Second\n• Third\n');
    expect(rows.map((r) => r.title)).toEqual(['First', 'Second', 'Third']);
  });
});
