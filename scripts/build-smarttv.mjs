#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { transform as lightningTransform } from 'lightningcss';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const ASSETS_DIR = path.join(DIST_DIR, 'assets');

// Target Chromium 69 (Samsung Tizen 5.5 / LG webOS 5+)
const LEGACY_CHROME_TARGET = 69 << 16;

const TV_POLYFILLS_JS = `/* AireTV Smart TV Runtime Polyfills (Tizen 5.5 Chromium 69 / LG webOS) */
(function () {
  if (typeof globalThis === 'undefined') {
    window.globalThis = window;
  }
  if (typeof window.queueMicrotask !== 'function') {
    window.queueMicrotask = function (cb) {
      Promise.resolve()
        .then(cb)
        .catch(function (err) {
          setTimeout(function () {
            throw err;
          }, 0);
        });
    };
  }
  if (typeof Object.fromEntries !== 'function') {
    Object.fromEntries = function (entries) {
      var obj = {};
      if (!entries) return obj;
      if (Array.isArray(entries)) {
        for (var i = 0; i < entries.length; i++) {
          var pair = entries[i];
          if (pair) obj[pair[0]] = pair[1];
        }
      } else if (typeof entries[Symbol.iterator] === 'function') {
        var iter = entries[Symbol.iterator]();
        var step;
        while (!(step = iter.next()).done) {
          if (step.value) obj[step.value[0]] = step.value[1];
        }
      }
      return obj;
    };
  }
  if (typeof Object.hasOwn !== 'function') {
    Object.hasOwn = function (obj, prop) {
      return Object.prototype.hasOwnProperty.call(obj, prop);
    };
  }
  if (typeof String.prototype.replaceAll !== 'function') {
    String.prototype.replaceAll = function (search, replacement) {
      if (search instanceof RegExp) {
        if (!search.global) {
          throw new TypeError('replaceAll must be called with a global RegExp');
        }
        return this.replace(search, replacement);
      }
      return this.split(String(search)).join(
        typeof replacement === 'function' ? replacement() : String(replacement)
      );
    };
  }
  function polyfillAt(n) {
    n = Math.trunc(n) || 0;
    if (n < 0) n += this.length;
    if (n < 0 || n >= this.length) return undefined;
    return this[n];
  }
  if (typeof Array.prototype.at !== 'function') {
    Array.prototype.at = polyfillAt;
  }
  if (typeof String.prototype.at !== 'function') {
    String.prototype.at = polyfillAt;
  }
  if (typeof Array.prototype.flat !== 'function') {
    Array.prototype.flat = function (depth) {
      var d = depth === undefined ? 1 : Number(depth);
      var out = [];
      (function flatten(arr, cur) {
        for (var i = 0; i < arr.length; i++) {
          if (i in arr) {
            var item = arr[i];
            if (Array.isArray(item) && cur > 0) {
              flatten(item, cur - 1);
            } else {
              out.push(item);
            }
          }
        }
      })(this, d);
      return out;
    };
  }
  if (typeof Array.prototype.flatMap !== 'function') {
    Array.prototype.flatMap = function (fn, thisArg) {
      return this.map(fn, thisArg).flat(1);
    };
  }
  if (typeof Promise.allSettled !== 'function') {
    Promise.allSettled = function (promises) {
      return Promise.all(
        Array.prototype.map.call(promises, function (p) {
          return Promise.resolve(p).then(
            function (value) {
              return { status: 'fulfilled', value: value };
            },
            function (reason) {
              return { status: 'rejected', reason: reason };
            }
          );
        })
      );
    };
  }
  if (typeof window.structuredClone !== 'function') {
    window.structuredClone = function (value) {
      return JSON.parse(JSON.stringify(value));
    };
  }
  if (typeof window.AbortSignal !== 'undefined' && typeof window.AbortSignal.timeout !== 'function') {
    window.AbortSignal.timeout = function (ms) {
      var controller = new AbortController();
      setTimeout(function () {
        controller.abort();
      }, ms);
      return controller.signal;
    };
  }
  if (typeof window.reportError !== 'function') {
    window.reportError = function (err) {
      if (typeof console !== 'undefined' && console.error) {
        console.error(err);
      }
    };
  }
  if (typeof window.crypto !== 'undefined' && typeof window.crypto.randomUUID !== 'function') {
    window.crypto.randomUUID = function () {
      return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        var r = (Math.random() * 16) | 0;
        var v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
      });
    };
  }

  /* On-TV diagnostic safety net: only displays if React fails to mount into #root */
  var bootErrors = [];
  function showBootFailure() {
    var root = document.getElementById('root');
    if (root && root.children && root.children.length > 0) return;
    var existing = document.getElementById('airetv-boot-error');
    if (existing) return;
    var box = document.createElement('div');
    box.id = 'airetv-boot-error';
    box.style.cssText =
      'position:fixed;left:40px;right:40px;top:40px;padding:24px;background:#131A24;color:#F8FAFC;' +
      'border:2px solid #E11D48;border-radius:12px;font-family:sans-serif;z-index:99999;';
    var title = document.createElement('h2');
    title.style.cssText = 'margin:0 0 10px 0;font-size:22px;color:#F8FAFC;';
    title.textContent = 'AireTV · Diagnóstico de inicio Smart TV';
    var msg = document.createElement('pre');
    msg.style.cssText =
      'margin:0;white-space:pre-wrap;font-size:14px;color:#CBD5E1;font-family:monospace;';
    msg.textContent =
      (bootErrors.length ? bootErrors.join('\\n') : 'La interfaz no terminó de iniciar.') +
      '\\nUA: ' +
      navigator.userAgent;
    box.appendChild(title);
    box.appendChild(msg);
    document.body.appendChild(box);
  }
  window.addEventListener('error', function (e) {
    bootErrors.push(
      'Error: ' + (e && e.message ? e.message : String(e)) + (e && e.lineno ? ' (L' + e.lineno + ')' : '')
    );
    setTimeout(showBootFailure, 600);
  });
  window.addEventListener('unhandledrejection', function (e) {
    var reason = e && e.reason ? e.reason.message || String(e.reason) : 'Promise rejected';
    bootErrors.push('Async: ' + reason);
    setTimeout(showBootFailure, 600);
  });
})();
`;

const TW4_LEGACY_VAR_DEFAULTS = `*,::before,::after{--tw-border-style:solid;--tw-leading:initial;--tw-font-weight:initial;--tw-tracking:initial;--tw-shadow:0 0 #0000;--tw-shadow-alpha:100%;--tw-inset-shadow:0 0 #0000;--tw-inset-shadow-alpha:100%;--tw-ring-shadow:0 0 #0000;--tw-inset-ring-shadow:0 0 #0000;--tw-ring-inset:initial;--tw-ring-offset-width:0px;--tw-ring-offset-color:#fff;--tw-ring-offset-shadow:0 0 #0000;--tw-blur:initial;--tw-brightness:initial;--tw-contrast:initial;--tw-grayscale:initial;--tw-hue-rotate:initial;--tw-invert:initial;--tw-opacity:initial;--tw-saturate:initial;--tw-sepia:initial;--tw-drop-shadow:initial;--tw-backdrop-blur:initial;--tw-backdrop-brightness:initial;--tw-backdrop-contrast:initial;--tw-backdrop-grayscale:initial;--tw-backdrop-hue-rotate:initial;--tw-backdrop-invert:initial;--tw-backdrop-opacity:initial;--tw-backdrop-saturate:initial;--tw-backdrop-sepia:initial;--tw-gradient-position:initial;--tw-gradient-from:#0000;--tw-gradient-via:#0000;--tw-gradient-to:#0000;--tw-gradient-stops:initial;--tw-gradient-via-stops:initial;--tw-gradient-from-position:0%;--tw-gradient-via-position:50%;--tw-gradient-to-position:100%;--tw-outline-style:solid;--tw-scale-x:1;--tw-scale-y:1;--tw-scale-z:1;}`;

/**
 * Unwraps CSS `@layer name { ... }` blocks into flat rules in exact source order
 * and strips bare `@layer a, b, c;` statements so Chromium < 99 (Tizen 5.5) parses all styles.
 */
export function unwrapCascadeLayers(css) {
  let out = '';
  let i = 0;
  const len = css.length;

  while (i < len) {
    // Preserve strings
    if (css[i] === '"' || css[i] === "'") {
      const quote = css[i];
      out += css[i++];
      while (i < len) {
        if (css[i] === '\\' && i + 1 < len) {
          out += css[i] + css[i + 1];
          i += 2;
        } else if (css[i] === quote) {
          out += css[i++];
          break;
        } else {
          out += css[i++];
        }
      }
      continue;
    }

    // Preserve comments
    if (css[i] === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      if (end === -1) {
        out += css.slice(i);
        break;
      }
      out += css.slice(i, end + 2);
      i = end + 2;
      continue;
    }

    // Detect `@layer`
    if (
      css[i] === '@' &&
      css.slice(i, i + 6).toLowerCase() === '@layer' &&
      /[\s{;]/.test(css[i + 6] || '')
    ) {
      let j = i + 6;
      while (j < len && css[j] !== '{' && css[j] !== ';') {
        j++;
      }
      if (j >= len) break;

      if (css[j] === ';') {
        // Bare `@layer theme, base, components, utilities;` -> strip
        i = j + 1;
        continue;
      }

      // Block `@layer foo { ... }` -> find matching `}`
      let depth = 1;
      let k = j + 1;
      while (k < len && depth > 0) {
        if (css[k] === '"' || css[k] === "'") {
          const q = css[k++];
          while (k < len) {
            if (css[k] === '\\') k += 2;
            else if (css[k] === q) {
              k++;
              break;
            } else k++;
          }
          continue;
        }
        if (css[k] === '/' && css[k + 1] === '*') {
          const end = css.indexOf('*/', k + 2);
          k = end === -1 ? len : end + 2;
          continue;
        }
        if (css[k] === '{') depth++;
        else if (css[k] === '}') depth--;
        k++;
      }

      const inner = css.slice(j + 1, k - 1);
      out += unwrapCascadeLayers(inner);
      i = k;
      continue;
    }

    out += css[i++];
  }

  return out;
}

function parseColorToRgb(raw) {
  const color = raw.trim().toLowerCase();
  if (color === 'white' || color === '#fff' || color === '#ffffff') return [255, 255, 255];
  if (color === 'black' || color === '#000' || color === '#000000') return [0, 0, 0];

  const hex3 = /^#([0-9a-f]{3})$/i.exec(color);
  if (hex3) {
    const h = hex3[1];
    return [
      parseInt(h[0] + h[0], 16),
      parseInt(h[1] + h[1], 16),
      parseInt(h[2] + h[2], 16),
    ];
  }
  const hex6 = /^#([0-9a-f]{6})$/i.exec(color);
  if (hex6) {
    const h = hex6[1];
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
    ];
  }
  const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(color);
  if (rgb) {
    return [Math.round(Number(rgb[1])), Math.round(Number(rgb[2])), Math.round(Number(rgb[3]))];
  }
  return null;
}

/**
 * Resolves Tailwind v4 `color-mix(in oklab, <color-or-var> <pct>%, transparent)`
 * into Chrome 69 compatible `rgba(r, g, b, alpha)` values using extracted root CSS variables.
 */
export function lowerColorMixForLegacyCss(css) {
  const varColors = new Map();
  const varDefRe = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;{}]+);/g;
  let match;
  while ((match = varDefRe.exec(css)) !== null) {
    const rgb = parseColorToRgb(match[2]);
    if (rgb) {
      varColors.set(match[1], rgb);
    }
  }

  const resolveColorArg = (arg) => {
    const trimmed = arg.trim();
    const varMatch = /^var\(\s*(--[a-zA-Z0-9_-]+)(?:\s*,\s*([^)]+))?\s*\)$/.exec(trimmed);
    if (varMatch) {
      const fromMap = varColors.get(varMatch[1]);
      if (fromMap) return fromMap;
      if (varMatch[2]) return parseColorToRgb(varMatch[2]);
      return null;
    }
    return parseColorToRgb(trimmed);
  };

  return css.replace(
    /color-mix\(\s*in\s+(?:oklab|oklch|srgb)\s*,\s*((?:var\([^)]+\)|#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)|[a-zA-Z]+))\s+([\d.]+)%\s*,\s*transparent\s*\)/g,
    (full, colorExpr, pctStr) => {
      const rgb = resolveColorArg(colorExpr);
      const pct = Number(pctStr);
      if (!rgb || !Number.isFinite(pct)) return full;
      const alpha = Math.max(0, Math.min(1, Number((pct / 100).toFixed(4))));
      return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
    }
  );
}

/**
 * Unwraps `@supports (color: color-mix(...)) { ... }` blocks emitted by Tailwind v4
 * after `color-mix()` values have been lowered to `rgba(...)`, so Chromium 69 applies them.
 */
export function unwrapColorMixSupports(css) {
  let out = '';
  let i = 0;
  const len = css.length;

  while (i < len) {
    if (
      css[i] === '@' &&
      css.slice(i, i + 9).toLowerCase() === '@supports' &&
      /\s|\(/.test(css[i + 9] || '')
    ) {
      const braceIdx = css.indexOf('{', i + 9);
      if (braceIdx === -1) {
        out += css.slice(i);
        break;
      }
      const header = css.slice(i, braceIdx);
      if (/color-mix\(/i.test(header)) {
        let depth = 1;
        let k = braceIdx + 1;
        while (k < len && depth > 0) {
          if (css[k] === '"' || css[k] === "'") {
            const q = css[k++];
            while (k < len) {
              if (css[k] === '\\') k += 2;
              else if (css[k] === q) {
                k++;
                break;
              } else k++;
            }
            continue;
          }
          if (css[k] === '{') depth++;
          else if (css[k] === '}') depth--;
          k++;
        }
        out += unwrapColorMixSupports(css.slice(braceIdx + 1, k - 1));
        i = k;
        continue;
      }
    }
    out += css[i++];
  }

  return out;
}

/**
 * Lowers a Tailwind CSS v4 stylesheet so Chromium 69 (Samsung Tizen 5.5) renders it accurately.
 */
export function lowerCssForSmartTv(rawCss, filename = 'airetv-tv.css') {
  const unwrapped = unwrapCascadeLayers(rawCss);

  // Pass 1: lower oklch(), nesting, inset, media ranges, logical properties for Chrome 69
  const pass1 = lightningTransform({
    filename,
    code: Buffer.from(unwrapped),
    targets: { chrome: LEGACY_CHROME_TARGET },
    minify: false,
  }).code.toString('utf8');

  // Pass 2: convert color-mix(..., transparent) using resolved hex/rgb variables
  // and unwrap `@supports (color: color-mix(...))` blocks so Chrome 69 applies them
  const withoutColorMix = unwrapColorMixSupports(lowerColorMixForLegacyCss(pass1));

  // Pass 3: prepend explicit --tw-* initial values (Chrome 69 ignores @property) and minify
  const combined = `${TW4_LEGACY_VAR_DEFAULTS}\n${withoutColorMix}`;
  return lightningTransform({
    filename,
    code: Buffer.from(combined),
    targets: { chrome: LEGACY_CHROME_TARGET },
    minify: true,
  }).code.toString('utf8');
}

/**
 * Rewrites built index.html to load classic ES5/IIFE scripts without `type="module"`
 * or `crossorigin` (preventing file:// CORS blocks on Tizen 5.5 / LG webOS).
 */
export function transformSmartTvHtml(html, cssHref = './assets/airetv-tv.css') {
  let out = html;

  // Remove Vite module scripts and modulepreload links
  out = out.replace(/<script\b[^>]*type=["']module["'][^>]*>[\s\S]*?<\/script>\s*/gi, '');
  out = out.replace(/<link\b[^>]*rel=["']modulepreload["'][^>]*>\s*/gi, '');
  out = out.replace(/<link\b[^>]*rel=["']manifest["'][^>]*>\s*/gi, '');
  out = out.replace(/<script\b[^>]*id=["']vite-plugin-pwa:register-sw["'][^>]*><\/script>\s*/gi, '');

  // Strip crossorigin from remaining stylesheet/link tags and point CSS to lowered stylesheet
  out = out.replace(
    /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["'][^"']*assets\/[^"']+\.css["'][^>]*>/gi,
    `<link rel="stylesheet" href="${cssHref}">`
  );
  out = out.replace(/\s+crossorigin(?:=["'][^"']*["'])?/gi, '');

  // Convert root-relative icon paths to relative paths for file:// Smart TV packages
  out = out.replace(/href="\/(icon\.svg|apple-touch-icon\.png|pwa-[^"]+)"/g, 'href="./$1"');

  // Inject Samsung Tizen $WEBAPIS (resolved natively by Tizen 5.5+ WebEngine; safely ignored on webOS)
  // followed by classic ES5 polyfills + IIFE bundle right before </body>
  const scriptsBlock =
    '    <script type="text/javascript" src="$WEBAPIS/webapis/webapis.js"></script>\n' +
    '    <script src="./assets/tv-polyfills.js"></script>\n' +
    '    <script defer src="./assets/airetv-tv.js"></script>\n  </body>';

  out = out.replace(/<\/body>/i, scriptsBlock);
  return out;
}

async function runSmartTvBuild() {
  const viteBin = path.join(ROOT_DIR, 'node_modules', 'vite', 'bin', 'vite.js');
  if (!fs.existsSync(viteBin)) {
    throw new Error('Vite no encontrado en node_modules. Ejecuta primero npm install.');
  }

  console.log('[build:tv] 1/4 Compilando bundle base con Vite (BUILD_TARGET=tv)...');
  execFileSync(process.execPath, [viteBin, 'build'], {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    env: { ...process.env, BUILD_TARGET: 'tv' },
  });

  const indexPath = path.join(DIST_DIR, 'index.html');
  const rawHtml = fs.readFileSync(indexPath, 'utf8');

  const jsMatch = /<script\b[^>]*type=["']module["'][^>]*src=["']([^"']+)["'][^>]*>/i.exec(rawHtml);
  if (!jsMatch) {
    throw new Error('No se encontró el script de entrada en dist/index.html');
  }
  const entryRel = jsMatch[1].replace(/^\.\//, '');
  const entryAbs = path.join(DIST_DIR, entryRel);

  console.log('[build:tv] 2/4 Transpilando JS a IIFE clásico compatible con Chromium 56/69...');
  const tvJsOut = path.join(ASSETS_DIR, 'airetv-tv.js');
  await esbuild.build({
    entryPoints: [entryAbs],
    bundle: true,
    format: 'iife',
    target: ['chrome56', 'es2017'],
    define: {
      'import.meta.url': 'window.location.href',
    },
    minify: true,
    outfile: tvJsOut,
    logLevel: 'warning',
  });

  // Write polyfills file
  fs.writeFileSync(path.join(ASSETS_DIR, 'tv-polyfills.js'), TV_POLYFILLS_JS, 'utf8');

  // Remove superseded ESM chunks so dist/ stays clean for .wgt / .ipk
  for (const file of fs.readdirSync(ASSETS_DIR)) {
    if (file.endsWith('.js') && file !== 'airetv-tv.js' && file !== 'tv-polyfills.js') {
      fs.unlinkSync(path.join(ASSETS_DIR, file));
    }
  }

  console.log('[build:tv] 3/4 Adaptando CSS (Tailwind v4 -> Chromium 69 para Tizen 5.5 / webOS)...');
  const cssMatch = /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']*assets\/[^"']+\.css)["'][^>]*>/i.exec(
    rawHtml
  );
  if (cssMatch) {
    const cssRel = cssMatch[1].replace(/^\.\//, '');
    const cssAbs = path.join(DIST_DIR, cssRel);
    const rawCss = fs.readFileSync(cssAbs, 'utf8');
    const loweredCss = lowerCssForSmartTv(rawCss, path.basename(cssAbs));
    fs.writeFileSync(path.join(ASSETS_DIR, 'airetv-tv.css'), loweredCss, 'utf8');
    if (path.basename(cssAbs) !== 'airetv-tv.css') {
      fs.unlinkSync(cssAbs);
    }
  }

  const finalHtml = transformSmartTvHtml(rawHtml, './assets/airetv-tv.css');
  fs.writeFileSync(indexPath, finalHtml, 'utf8');

  console.log('[build:tv] 4/4 Copiando manifiestos de Samsung Tizen y LG webOS en dist/...');
  const tizenConfig = path.join(ROOT_DIR, 'public', 'tv', 'tizen', 'config.xml');
  const webosAppinfo = path.join(ROOT_DIR, 'public', 'tv', 'webos', 'appinfo.json');
  if (fs.existsSync(tizenConfig)) {
    fs.copyFileSync(tizenConfig, path.join(DIST_DIR, 'config.xml'));
  }
  if (fs.existsSync(webosAppinfo)) {
    fs.copyFileSync(webosAppinfo, path.join(DIST_DIR, 'appinfo.json'));
  }

  console.log('[build:tv] ¡Listo! dist/ preparado para Samsung Tizen 5.5+ (.wgt) y LG webOS (.ipk).');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  runSmartTvBuild().catch((err) => {
    console.error('[build:tv] Error:', err);
    process.exit(1);
  });
}
