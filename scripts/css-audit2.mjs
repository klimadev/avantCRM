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

// Extract className="..." values only (no template literals, no JSX)
const classNameRegex = /className\s*=\s*"([^"]*)"/g;
const classNameSingleRegex = /className\s*=\s*'([^']*)'/g;
const classNameBacktickRegex = /className\s*=\s*`([^`]*)`/g;

const allClasses = new Map();

function addClasses(classes, file) {
  for (const cls of classes) {
    if (!cls) continue;
    // Skip obvious non-classes
    if (cls.startsWith('{') || cls.includes('${') || cls.includes('=>') ||
        cls.includes('<') || cls.includes('>') || cls.includes('===') ||
        cls.includes('!==') || cls.includes('&&') || cls.includes('||') ||
        cls.startsWith('...') || cls.startsWith('onClick') || cls.startsWith('onChange') ||
        cls.startsWith('ref=') || cls.startsWith('id=') || cls.startsWith('value=') ||
        cls.startsWith('placeholder') || cls.startsWith('disabled') ||
        cls.startsWith('required') || cls.startsWith('type=') || cls.startsWith('name=')) {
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
  while ((match = classNameSingleRegex.exec(content)) !== null) {
    const classes = match[1].split(/\s+/).filter(c => c);
    addClasses(classes, file);
  }
  while ((match = classNameBacktickRegex.exec(content)) !== null) {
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

// Common Tailwind utilities - just check if it looks like a utility class
function isTailwindClass(cls) {
  // Known exact classes
  const exact = new Set([
    'container', 'sr-only', 'not-sr-only', 'truncate', 'whitespace-nowrap',
    'whitespace-normal', 'whitespace-pre', 'uppercase', 'lowercase', 'capitalize',
    'normal-case', 'italic', 'not-italic', 'antialiased', 'subpixel-antialiased',
    'tabular-nums', 'proportional-nums', 'slashed-zero', 'lining-nums',
    'oldstyle-nums', 'diagonal-fractions', 'stacked-fractions',
    'ordinal', 'not-ordinal', 'zero-width', 'not-zero-width',
    'border', 'border-0', 'border-2', 'border-4', 'border-8',
    'border-solid', 'border-dashed', 'border-dotted', 'border-double', 'border-none',
    'divide-x', 'divide-y', 'divide-solid', 'divide-dashed', 'divide-dotted', 'divide-none',
    'ring', 'ring-0', 'ring-inset', 'ring-offset-0',
    'outline', 'outline-0', 'outline-none', 'outline-offset-0',
    'shadow-sm', 'shadow-md', 'shadow-lg', 'shadow-xl', 'shadow-2xl',
    'shadow-inner', 'shadow-none',
    'filter', 'filter-none', 'backdrop-filter', 'backdrop-filter-none',
    'transition-none', 'transition-all', 'transition-colors', 'transition-opacity',
    'transition-shadow', 'transition-transform', 'transition',
    'animate-none', 'animate-spin', 'animate-ping', 'animate-pulse', 'animate-bounce',
    'cursor-auto', 'cursor-default', 'cursor-pointer', 'cursor-wait',
    'cursor-text', 'cursor-move', 'cursor-help', 'cursor-not-allowed',
    'pointer-events-none', 'pointer-events-auto',
    'select-none', 'select-text', 'select-all', 'select-auto',
    'resize-none', 'resize-y', 'resize-x', 'resize',
    'overflow-auto', 'overflow-hidden', 'overflow-clip', 'overflow-visible', 'overflow-scroll',
    'overscroll-auto', 'overscroll-contain', 'overscroll-none',
    'scroll-auto', 'touch-auto', 'touch-none', 'touch-pan-x', 'touch-pan-y',
    'touch-pinch-zoom', 'touch-manipulation',
    'will-change-auto', 'will-change-scroll', 'will-change-contents', 'will-change-transform',
    'transform', 'transform-none', 'transform-cpu', 'transform-gpu',
    'rotate-0', 'rotate-45', 'rotate-90', 'rotate-180', 'rotate-1/4',
    'scale-0', 'scale-50', 'scale-75', 'scale-90', 'scale-95', 'scale-100', 'scale-105', 'scale-110', 'scale-125', 'scale-150',
    'origin-center', 'origin-top', 'origin-top-right', 'origin-right', 'origin-bottom-right', 'origin-bottom', 'origin-bottom-left', 'origin-left', 'origin-top-left',
    'inset-0', 'inset-auto', 'inset-x-0', 'inset-y-0', 'top-0', 'top-auto', 'right-0', 'right-auto', 'bottom-0', 'bottom-auto', 'left-0', 'left-auto',
    'align-baseline', 'align-top', 'align-middle', 'align-bottom', 'align-text-top', 'align-text-bottom',
    'break-normal', 'break-words', 'break-all', 'break-keep',
    'box-border', 'box-content',
    'table-auto', 'table-fixed', 'caption-top', 'caption-bottom',
    'border-collapse', 'border-separate',
    'flex', 'inline-flex', 'grid', 'inline-grid', 'block', 'inline-block', 'inline', 'hidden',
    'float-right', 'float-left', 'float-none', 'float-start', 'float-end',
    'clear-left', 'clear-right', 'clear-both', 'clear-none',
    'object-contain', 'object-cover', 'object-fill', 'object-none', 'object-scale-down',
    'object-center', 'object-top', 'object-right', 'object-bottom', 'object-left',
    'aspect-auto', 'aspect-square', 'aspect-video',
  ]);
  
  if (exact.has(cls)) return true;
  
  // Prefix-based matching
  const prefixes = [
    'flex-', 'grid-', 'col-', 'row-', 'place-', 'justify-', 'items-', 'content-', 'self-',
    'gap-', 'space-x-', 'space-y-', 'space-', 'divide-x-', 'divide-y-', 'divide-',
    'w-', 'h-', 'min-w-', 'max-w-', 'min-h-', 'max-h-',
    'p-', 'm-', 'px-', 'py-', 'mx-', 'my-', 'mt-', 'mb-', 'ml-', 'mr-', 'pt-', 'pb-', 'pl-', 'pr-',
    'text-', 'font-', 'leading-', 'tracking-', 'list-', 'align-', 'whitespace-', 'break-', 'hyphens-',
    'bg-', 'border-', 'rounded', 'shadow-', 'opacity-', 'transition-', 'duration-', 'ease-', 'delay-', 'animate-',
    'cursor-', 'pointer-events-', 'select-', 'resize-', 'overflow-', 'z-', 'order-',
    'col-start-', 'col-end-', 'col-span-', 'row-start-', 'row-end-', 'row-span-',
    'float-', 'clear-', 'object-', 'aspect-',
    'inset-', 'top-', 'right-', 'bottom-', 'left-',
    'translate-x-', 'translate-y-', '-translate-x-', '-translate-y-', 'translate-',
    'rotate-', 'scale-', 'skew-x-', 'skew-y-', 'origin-',
    'blur-', 'brightness-', 'contrast-', 'drop-shadow-', 'grayscale-', 'hue-rotate-', 'invert-', 'saturate-', 'sepia-',
    'backdrop-blur-', 'backdrop-brightness-', 'backdrop-contrast-', 'backdrop-grayscale-', 'backdrop-hue-rotate-', 'backdrop-invert-', 'backdrop-opacity-', 'backdrop-saturate-', 'backdrop-sepia-',
    'ring-', 'ring-offset-', 'outline-', 'outline-offset-',
    'shadow-', 'divide-',
    'sr-only', 'not-sr-only',
    'uppercase', 'lowercase', 'capitalize', 'normal-case',
    'italic', 'not-italic',
    'antialiased', 'subpixel-antialiased',
    'tabular-nums', 'proportional-nums', 'slashed-zero', 'lining-nums',
    'oldstyle-nums', 'diagonal-fractions', 'stacked-fractions',
    'ordinal', 'not-ordinal', 'zero-width', 'not-zero-width',
    'focus:', 'hover:', 'active:', 'disabled:', 'group-', 'peer-', 'data-', 'aria-',
    'dark:', 'md:', 'lg:', 'xl:', '2xl:', 'sm:', 'xs:', 'before:', 'after:',
    'first:', 'last:', 'odd:', 'even:', 'visited:', 'target:', 'enabled:',
    'checked:', 'indeterminate:', 'default:', 'required:', 'valid:', 'invalid:',
    'in-range:', 'out-of-range:', 'placeholder:', 'autofill:', 'read-only:',
    'file:', 'marker:', 'selection:', 'backdrop:', 'motion-', 'reduce-',
    'print:', 'rtl:', 'ltr:', 'supports:',
  ];
  
  for (const prefix of prefixes) {
    if (cls.startsWith(prefix)) return true;
  }
  
  // Handle variants like md:flex, hover:bg-red-500
  const parts = cls.split(':');
  if (parts.length >= 2) {
    const base = parts[parts.length - 1];
    for (const prefix of prefixes) {
      if (base.startsWith(prefix)) return true;
    }
    if (exact.has(base)) return true;
  }
  
  return false;
}

const undefinedClasses = [];
for (const [cls, files] of allClasses) {
  if (!definedClasses.has(cls) && !isTailwindClass(cls) && cls.length > 1) {
    undefinedClasses.push({ cls, count: files.size, files: Array.from(files).map(f => f.replace('/var/www/avantCRM/apps/web/src/', '')) });
  }
}

undefinedClasses.sort((a, b) => b.count - a.count);
console.log('\nTop undefined (legacy) classes:');
for (const uc of undefinedClasses.slice(0, 60)) {
  console.log(`  ${uc.cls}: ${uc.count} occurrences in ${uc.files.length} files`);
}

const fileCounts = new Map();
for (const uc of undefinedClasses) {
  for (const f of uc.files) {
    fileCounts.set(f, (fileCounts.get(f) || 0) + uc.count);
  }
}
console.log('\nFiles with most undefined classes:');
Array.from(fileCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 40).forEach(([f, c]) => console.log(`  ${f}: ${c}`));