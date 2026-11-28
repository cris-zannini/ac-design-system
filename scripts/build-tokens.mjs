// Gera os tokens de cada plataforma a partir de tokens/*.json (formato DTCG).
//
//   npm run build:tokens
//
// Saídas:
//   build/css/tokens.css  → bloco :root com --ac-* (mesmos nomes de colors_and_type.css)
//   build/app/tokens.ts   → objeto TypeScript para o app (React Native)
//
// O app copia build/app/tokens.ts para o próprio repositório. Nunca edite os
// arquivos de build/ à mão: edite tokens/*.json e rode o build de novo.
import StyleDictionary from 'style-dictionary';

const HEADER = 'Gerado por ac-design-system (scripts/build-tokens.mjs) a partir de tokens/*.json. Não edite à mão.';

// ---------- nomes ----------
// CSS: color.navy → ac-navy · text.base → ac-text-base · gloss → ac-gloss
const cssName = (path) =>
  'ac-' + (path.length === 1 ? path[0] : path[0] === 'color' ? path.slice(1).join('-') : path.join('-'));

// TS: grupo + chave em camelCase (color.blue-500 → color.blue500)
const camel = (s) => s.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
const TS_GROUP = { dur: 'duration' };
const tsPlace = (token) => {
  const { path } = token;
  if (path.length === 1) return [token.$type === 'shadow' ? 'shadow' : 'misc', camel(path[0])];
  return [TS_GROUP[path[0]] ?? path[0], camel(path.slice(1).join('-'))];
};

StyleDictionary.registerTransform({
  name: 'ac/name/css',
  type: 'name',
  transform: (token) => cssName(token.path),
});

// ---------- valores para o React Native ----------
StyleDictionary.registerTransform({
  name: 'ac/value/rn',
  type: 'value',
  transform: (token) => {
    const v = token.$value;
    switch (token.$type) {
      case 'dimension':
        // "16px" → 16 · "-0.02em" → -0.02 (em: multiplique pelo tamanho da fonte) · "0" → 0
        return typeof v === 'string' ? parseFloat(v) : v;
      case 'duration':
        return typeof v === 'string' ? parseFloat(v) : v; // "140ms" → 140
      case 'fontFamily':
        // a pilha do CSS não serve no app: fica só a primeira família, sem aspas
        return typeof v === 'string' ? v.split(',')[0].trim().replace(/^"|"$/g, '') : v;
      default:
        return v;
    }
  },
});

// ---------- formato CSS ----------
const refToVar = (value) =>
  value.replace(/\{([^}]+)\}/g, (_, p) => `var(--${cssName(p.split('.'))})`);

const cssValue = (token) => {
  const original = token.original.$value;
  if (typeof original === 'string') return refToVar(original);
  if (token.$type === 'cubicBezier') return `cubic-bezier(${original.join(', ')})`;
  return String(original);
};

StyleDictionary.registerFormat({
  name: 'ac/css-root',
  format: ({ dictionary }) => {
    const lines = dictionary.allTokens.map((t) => {
      const desc = t.$description ? ` /* ${t.$description} */` : '';
      return `  --${t.name}: ${cssValue(t)};${desc}`;
    });
    return `/* ${HEADER} */\n:root {\n${lines.join('\n')}\n}\n`;
  },
});

// ---------- formato TypeScript (app) ----------
StyleDictionary.registerFormat({
  name: 'ac/ts-app',
  format: ({ dictionary }) => {
    const groups = {};
    for (const t of dictionary.allTokens) {
      const [g, k] = tsPlace(t);
      (groups[g] ??= {})[k] = t.$value;
    }
    const body = Object.entries(groups)
      .map(([g, entries]) => {
        const rows = Object.entries(entries)
          .map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)},`)
          .join('\n');
        return `  ${g}: {\n${rows}\n  },`;
      })
      .join('\n');
    const names = Object.keys(groups);
    return [
      `// ${HEADER}`,
      '//',
      '// Unidades: tamanhos, espaços, raios e traços em pontos (px do CSS = pt no app);',
      '// tracking em "em" (multiplique pelo tamanho da fonte); leading é multiplicador;',
      '// duration em milissegundos; ease = [x1, y1, x2, y2] para Easing.bezier;',
      '// shadow = string no formato do boxShadow do React Native.',
      '',
      `export const tokens = {\n${body}\n} as const;`,
      '',
      'export type Tokens = typeof tokens;',
      ...names.map((n) => `export const ${n} = tokens.${n};`),
      '',
    ].join('\n');
  },
});

const sd = new StyleDictionary({
  source: ['tokens/**/*.json'],
  usesDtcg: true,
  log: { verbosity: 'default' },
  platforms: {
    css: {
      transforms: ['ac/name/css'],
      buildPath: 'build/css/',
      files: [{ destination: 'tokens.css', format: 'ac/css-root' }],
    },
    app: {
      transforms: ['ac/name/css', 'ac/value/rn'],
      buildPath: 'build/app/',
      files: [{ destination: 'tokens.ts', format: 'ac/ts-app' }],
    },
  },
});

await sd.buildAllPlatforms();
