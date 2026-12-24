import fs from 'fs';
import path from 'path';

function findTsxFiles(dir) {
  let files = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!entry.name.startsWith('.') && entry.name !== 'node_modules' && entry.name !== 'dist') {
        files = files.concat(findTsxFiles(fullPath));
      }
    } else if (entry.name.endsWith('.tsx')) {
      files.push(fullPath);
    }
  }
  return files;
}

const tsxFiles = findTsxFiles('/var/www/avantCRM/apps/web/src');
console.log('Total TSX files:', tsxFiles.length);

// More precise regex for className="..." values (not JSX syntax)
const classNameRegex = /className\s*=\s*["'`]([^"'`]*)["'`]/g;
// className={`...`} or className={cn(...)} template literals
const templateClassRegex = /className\s*=\s*\{[^}]*["'`]([^"'`]+)["'`]/g;
// className={cn("...", "...")}
const cnClassRegex = /className\s*=\s*\{[^}]*cn\([^)]*["'`]([^"'`]+)["'`]/g;

const allClasses = new Map();

function addClasses(classes, file) {
  for (const cls of classes) {
    // Filter out JSX artifacts, template syntax, and invalid tokens
    if (!cls ||
        cls.startsWith('{') ||
        cls.includes('${') ||
        cls.includes('=>') ||
        cls === '=>' ||
        cls.startsWith('<') ||
        cls.startsWith('>') ||
        cls.startsWith('(') ||
        cls.startsWith(')') ||
        cls.startsWith('[') ||
        cls.startsWith(']') ||
        cls.startsWith('=') ||
        cls.startsWith('&') ||
        cls.startsWith('|') ||
        cls.startsWith(';') ||
        cls.startsWith(',') ||
        cls.startsWith('.') ||
        cls.startsWith('...') ||
        cls === 'className' ||
        cls === 'const' ||
        cls === 'ref' ||
        cls === 'props' ||
        cls.startsWith('ref=') ||
        cls.startsWith('onClick') ||
        cls.startsWith('onChange') ||
        cls.startsWith('onSubmit') ||
        cls.startsWith('type=') ||
        cls.startsWith('name=') ||
        cls.startsWith('id=') ||
        cls.startsWith('value=') ||
        cls.startsWith('defaultValue') ||
        cls.startsWith('placeholder') ||
        cls.startsWith('disabled') ||
        cls.startsWith('required') ||
        cls.startsWith('aria-') && cls.length > 5 && cls.includes('=') ||
        cls.includes('===') ||
        cls.includes('!==') ||
        cls.includes('&&') ||
        cls.includes('||') ||
        cls.includes('??') ||
        cls.includes('?.')) {
      continue;
    }
    if (!allClasses.has(cls)) allClasses.set(cls, new Set());
    allClasses.get(cls).add(file);
  }
}

for (const file of tsxFiles) {
  const content = fs.readFileSync(file, 'utf-8');
  let match;
  while ((match = classNameRegex.exec(content)) !== null) {
    const classes = match[1].split(/\s+/).filter(c => c);
    addClasses(classes, file);
  }
  while ((match = templateClassRegex.exec(content)) !== null) {
    const classes = match[1].split(/\s+/).filter(c => c);
    addClasses(classes, file);
  }
  while ((match = cnClassRegex.exec(content)) !== null) {
    const classes = match[1].split(/\s+/).filter(c => c);
    addClasses(classes, file);
  }
}

console.log('Unique class tokens:', allClasses.size);

// Read globals.css for defined classes
const globalsCss = fs.readFileSync('/var/www/avantCRM/apps/web/src/styles/globals.css', 'utf-8');
const definedClasses = new Set();
const cssClassRegex = /\.([a-zA-Z][\w-]*)/g;
let m;
while ((m = cssClassRegex.exec(globalsCss)) !== null) {
  definedClasses.add(m[1]);
}
console.log('Defined in globals.css:', definedClasses.size);

// Check for tailwind-like classes
const twPrefixes = [
  'flex', 'grid', 'block', 'inline', 'hidden', 'absolute', 'relative', 'fixed', 'sticky',
  'w-', 'h-', 'min-w', 'max-w', 'min-h', 'max-h',
  'p-', 'm-', 'px-', 'py-', 'mx-', 'my-', 'mt-', 'mb-', 'ml-', 'mr-', 'pt-', 'pb-', 'pl-', 'pr-',
  'gap-', 'space-', 'text-', 'font-', 'leading-', 'tracking-', 'bg-', 'border', 'rounded', 'shadow',
  'opacity', 'transition', 'duration', 'ease', 'delay', 'animate', 'cursor', 'pointer-events',
  'select-', 'resize', 'overflow', 'z-', 'order-', 'col-', 'row-', 'place-', 'justify-', 'items-',
  'content-', 'self-', 'float-', 'clear-', 'object-', 'aspect-', 'truncate', 'whitespace-',
  'break-', 'overflow-', 'overscroll-', 'scroll-', 'touch-', 'will-change-',
  'transform', 'translate', 'rotate', 'scale', 'skew', 'origin-',
  'focus:', 'hover:', 'active:', 'disabled:', 'group-', 'peer-', 'data-', 'aria-',
  'dark:', 'md:', 'lg:', 'xl:', '2xl:', 'sm:', 'xs:', 'before:', 'after:',
  'first:', 'last:', 'odd:', 'even:', 'visited:', 'target:', 'enabled:',
  'checked:', 'indeterminate:', 'default:', 'required:', 'valid:', 'invalid:',
  'in-range:', 'out-of-range:', 'placeholder:', 'autofill:', 'read-only:',
  'file:', 'marker:', 'selection:', 'backdrop:', 'motion-', 'reduce-',
  'print:', 'rtl:', 'ltr:', 'supports:',
  'inset-', 'top-', 'right-', 'bottom-', 'left-', 'translate-', '-translate-',
  'sr-only', 'not-sr-only', 'uppercase', 'lowercase', 'capitalize', 'normal-case',
  'italic', 'not-italic', 'antialiased', 'subpixel-antialiased',
  'tabular-nums', 'proportional-nums', 'slashed-zero', 'lining-nums',
  'oldstyle-nums', 'diagonal-fractions', 'stacked-fractions',
  'ordinal', 'not-ordinal', 'zero-width', 'not-zero-width',
];

const twExact = new Set([
  'container', 'box-border', 'box-content', 'inline-flex', 'inline-grid',
  'flow-root', 'table', 'table-caption', 'table-cell', 'table-column',
  'table-column-group', 'table-footer-group', 'table-header-group',
  'table-row-group', 'table-row', 'caption-top', 'caption-bottom',
  'border-collapse', 'border-separate', 'border-solid', 'border-dashed',
  'border-dotted', 'border-double', 'border-none', 'border-0',
  'divide-x', 'divide-y', 'divide-solid', 'divide-dashed', 'divide-dotted',
  'divide-none', 'ring', 'ring-0', 'ring-inset', 'ring-offset-0',
  'outline', 'outline-0', 'outline-none', 'outline-offset-0',
  'shadow-sm', 'shadow-md', 'shadow-lg', 'shadow-xl', 'shadow-2xl',
  'shadow-inner', 'shadow-none', 'blend-normal', 'blend-multiply',
  'blend-screen', 'blend-overlay', 'blend-darken', 'blend-lighten',
  'blend-color-dodge', 'blend-color-burn', 'blend-hard-light',
  'blend-soft-light', 'blend-difference', 'blend-exclusion', 'blend-hue',
  'blend-saturation', 'blend-color', 'blend-luminosity', 'mix-blend-normal',
  'filter', 'filter-none', 'backdrop-filter', 'backdrop-filter-none',
  'backdrop-blur', 'backdrop-brightness', 'backdrop-contrast',
  'backdrop-grayscale', 'backdrop-hue-rotate', 'backdrop-invert',
  'backdrop-opacity', 'backdrop-saturate', 'backdrop-sepia',
  'transition-none', 'transition-all', 'transition-colors', 'transition-opacity',
  'transition-shadow', 'transition-transform', 'transition',
  'duration-75', 'duration-100', 'duration-150', 'duration-200',
  'duration-300', 'duration-500', 'duration-700', 'duration-1000',
  'ease-linear', 'ease-in', 'ease-out', 'ease-in-out',
  'delay-75', 'delay-100', 'delay-150', 'delay-200', 'delay-300',
  'delay-500', 'delay-700', 'delay-1000',
  'animate-none', 'animate-spin', 'animate-ping', 'animate-pulse',
  'animate-bounce',
  'cursor-auto', 'cursor-default', 'cursor-pointer', 'cursor-wait',
  'cursor-text', 'cursor-move', 'cursor-help', 'cursor-not-allowed',
  'cursor-none', 'cursor-context-menu', 'cursor-progress', 'cursor-cell',
  'cursor-crosshair', 'cursor-vertical-text', 'cursor-alias', 'cursor-copy',
  'cursor-no-drop', 'cursor-grab', 'cursor-grabbing', 'cursor-all-scroll',
  'cursor-col-resize', 'cursor-row-resize', 'cursor-n-resize',
  'cursor-e-resize', 'cursor-s-resize', 'cursor-w-resize',
  'cursor-ne-resize', 'cursor-nw-resize', 'cursor-se-resize',
  'cursor-sw-resize', 'cursor-ew-resize', 'cursor-ns-resize',
  'cursor-nesw-resize', 'cursor-nwse-resize',
  'pointer-events-none', 'pointer-events-auto',
  'select-none', 'select-text', 'select-all', 'select-auto',
  'resize-none', 'resize-y', 'resize-x', 'resize',
  'overflow-auto', 'overflow-hidden', 'overflow-clip', 'overflow-visible',
  'overflow-scroll', 'overflow-x-auto', 'overflow-y-auto',
  'overflow-x-hidden', 'overflow-y-hidden', 'overflow-x-clip',
  'overflow-y-clip', 'overflow-x-visible', 'overflow-y-visible',
  'overflow-x-scroll', 'overflow-y-scroll',
  'overscroll-auto', 'overscroll-contain', 'overscroll-none',
  'overscroll-x-auto', 'overscroll-y-auto', 'overscroll-x-contain',
  'overscroll-y-contain', 'overscroll-x-none', 'overscroll-y-none',
  'scroll-auto', 'scroll-m-0', 'scroll-p-0',
  'touch-auto', 'touch-none', 'touch-pan-x', 'touch-pan-y',
  'touch-pinch-zoom', 'touch-manipulation',
  'will-change-auto', 'will-change-scroll', 'will-change-contents',
  'will-change-transform', 'will-change-auto',
  'transform', 'transform-none', 'transform-cpu', 'transform-gpu',
  'translate-x-0', 'translate-y-0', 'translate-x-1/2', 'translate-y-1/2',
  'translate-x-full', 'translate-y-full', '-translate-x-1/2', '-translate-y-1/2',
  '-translate-x-full', '-translate-y-full',
  'rotate-0', 'rotate-45', 'rotate-90', 'rotate-180', 'rotate-1/4',
  'scale-0', 'scale-50', 'scale-75', 'scale-90', 'scale-95', 'scale-100',
  'scale-105', 'scale-110', 'scale-125', 'scale-150',
  'skew-x-0', 'skew-y-0', 'skew-x-1', 'skew-y-1', 'skew-x-2', 'skew-y-2',
  'skew-x-3', 'skew-y-3', 'skew-x-6', 'skew-y-6', 'skew-x-12', 'skew-y-12',
  'origin-center', 'origin-top', 'origin-top-right', 'origin-right',
  'origin-bottom-right', 'origin-bottom', 'origin-bottom-left',
  'origin-left', 'origin-top-left',
  'sr-only', 'not-sr-only',
  'uppercase', 'lowercase', 'capitalize', 'normal-case',
  'italic', 'not-italic',
  'antialiased', 'subpixel-antialiased',
  'tabular-nums', 'proportional-nums', 'slashed-zero', 'lining-nums',
  'oldstyle-nums', 'diagonal-fractions', 'stacked-fractions',
  'ordinal', 'not-ordinal', 'zero-width', 'not-zero-width',
  'inset-0', 'inset-auto', 'inset-x-0', 'inset-y-0',
  'top-0', 'top-auto', 'right-0', 'right-auto', 'bottom-0', 'bottom-auto',
  'left-0', 'left-auto',
]);

function isLikelyTailwind(cls) {
  if (twExact.has(cls)) return true;
  for (const prefix of twPrefixes) {
    if (cls.startsWith(prefix)) return true;
  }
  // Handle responsive/state variants: md:flex, hover:bg-red-500, dark:text-white, etc.
  const parts = cls.split(':');
  if (parts.length >= 2) {
    const base = parts[parts.length - 1];
    for (const prefix of twPrefixes) {
      if (base.startsWith(prefix)) return true;
    }
    if (twExact.has(base)) return true;
  }
  return false;
}

let undefinedCount = 0;
const undefinedClasses = [];
for (const [cls, files] of allClasses) {
  if (!definedClasses.has(cls) && !isLikelyTailwind(cls) && cls.length > 1) {
    undefinedCount += files.size;
    undefinedClasses.push({ cls, count: files.size, files: Array.from(files).map(f => f.replace('/var/www/avantCRM/apps/web/src/', '')) });
  }
}

undefinedClasses.sort((a, b) => b.count - a.count);
console.log('\nTop undefined classes:');
for (const uc of undefinedClasses.slice(0, 50)) {
  console.log(`  ${uc.cls}: ${uc.count} occurrences in ${uc.files.length} files`);
}

const fileCounts = new Map();
for (const uc of undefinedClasses) {
  for (const f of uc.files) {
    fileCounts.set(f, (fileCounts.get(f) || 0) + uc.count);
  }
}
console.log('\nFiles with most undefined classes:');
Array.from(fileCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 30).forEach(([f, c]) => console.log(`  ${f}: ${c}`));