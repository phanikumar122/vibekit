const diagnoses: [RegExp, string, string][] = [
  [
    /cannot read propert|is not a function|undefined is not/i,
    'Unexpected value at runtime',
    'Trace the first application frame. Check the value and its loading state before access.',
  ],
  [
    /cannot find module|module not found|ERR_MODULE_NOT_FOUND/i,
    'Unresolved module',
    'Check the import path, capitalization, package manifest and workspace build order.',
  ],
  [
    /TS\d{4}|not assignable to type/i,
    'Type mismatch or invalid TypeScript',
    'Inspect the first compiler diagnostic and compare the expected contract with the actual value.',
  ],
  [
    /EADDRINUSE/i,
    'Port already in use',
    'Choose a different development port or stop your previous development server.',
  ],
  [
    /assertion|expected.*received/i,
    'A test expectation failed',
    'Compare actual and expected values. Reproduce with the smallest failing fixture.',
  ],
  [
    /SyntaxError|unexpected token/i,
    'Parse error',
    'Inspect the reported line and the preceding delimiter or import.',
  ],
];
export function explain(log: string, names: string[], testCommands: string[]) {
  if (!log.trim() || log.length > 20000)
    throw new Error('Paste up to 20,000 characters of error output.');
  const match = diagnoses.find(([r]) => r.test(log));

  const normalized = log.replaceAll('\\', '/');
  const files = names
    .filter((f) => normalized.includes(f) || normalized.includes(f.split('/').pop()!))
    .slice(0, 8);
  const title = match?.[1] ?? 'Unclassified failure';
  const hint =
    match?.[2] ?? 'Start at the earliest error, reproduce it and identify the failing operation.';
  const text = [
    '# Debug ' + title,
    log.trim(),
    files.length ? 'Inspect these possible matches first\n' + files.join('\n') : '',
    hint,
    'Verify the cause before changing code. Make a focused correction, add a regression test and rerun the failing check.',
    testCommands.join(', '),
  ]
    .filter(Boolean)
    .join('\n\n');
  return { title, hint, files, text, confidence: match ? 'Pattern match' : 'Needs investigation' };
}
