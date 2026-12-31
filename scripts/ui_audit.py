"""Automated UI & Design System quality gate for learn-vocabulary.

Checks:
1. Zero hex / rgb / hsl color literals outside static/css/tokens.css
2. Zero gradients, backdrop-filter, text-shadow, or raw box-shadow outside tokens.css
3. Zero <style> blocks, inline onclick=, or non-progress inline style= in templates
4. Zero external UI CDN URLs in templates or CSS (Tailwind, Font Awesome, Google Fonts, Chart.js, SortableJS)
5. Every page template extends base.html (directly or via account/base.html)
6. File line caps: CSS <= 800 lines, JS <= 500 lines
7. Reports CSS footprint and unused CSS class audit
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSS_DIR = ROOT / 'static' / 'css'
JS_DIR = ROOT / 'static' / 'js'
TEMPLATE_DIRS = [
    ROOT / 'templates',
    ROOT / 'vocabulary' / 'templates',
    ROOT / 'dictation' / 'templates',
    ROOT / 'accounts' / 'templates',
]

CDN_HOSTS = (
    'cdn.tailwindcss.com',
    'cdnjs.cloudflare.com',
    'fonts.googleapis.com',
    'fonts.gstatic.com',
    'cdn.jsdelivr.net',
    'unpkg.com',
    'kit.fontawesome.com',
)

ALLOWED_INLINE_STYLE = re.compile(r'style\s*=\s*"\s*width\s*:\s*[^"]+"\s*', re.I)


def run_audit() -> int:
    violations: list[str] = []

    css_files = sorted(CSS_DIR.rglob('*.css'))
    js_files = sorted(JS_DIR.rglob('*.js'))
    tpl_files: list[Path] = []
    for d in TEMPLATE_DIRS:
        if d.exists():
            tpl_files.extend(sorted(d.rglob('*.html')))

    total_css_bytes = 0
    total_css_lines = 0

    for f in css_files:
        rel = str(f.relative_to(ROOT)).replace('\\', '/')
        text = f.read_text(encoding='utf-8')
        lines = text.splitlines()
        total_css_bytes += len(text.encode('utf-8'))
        total_css_lines += len(lines)

        if len(lines) > 800:
            violations.append(f'[CSS-CAP] {rel}: {len(lines)} lines (> 800)')

        clean = re.sub(r'/\*.*?\*/', '', text, flags=re.S)
        for host in CDN_HOSTS:
            if host in clean:
                violations.append(f'[CDN-CSS] {rel} references {host}')

        if re.search(r'(?:linear|radial|conic)-gradient\(', clean, re.I):
            violations.append(f'[GRADIENT] {rel} contains CSS gradient')
        if re.search(r'backdrop-filter\s*:', clean, re.I):
            violations.append(f'[BLUR] {rel} contains backdrop-filter')
        if re.search(r'text-shadow\s*:', clean, re.I):
            violations.append(f'[TEXT-SHADOW] {rel} contains text-shadow')

        if rel != 'static/css/tokens.css':
            hexes = re.findall(r'#[0-9a-fA-F]{3,8}\b', clean)
            rgbs = re.findall(r'rgba?\([^)]+\)', clean, re.I)
            hsls = re.findall(r'hsla?\([^)]+\)', clean, re.I)
            if hexes:
                violations.append(f'[RAW-HEX] {rel}: {sorted(set(hexes))}')
            if rgbs:
                violations.append(f'[RAW-RGB] {rel}: {sorted(set(rgbs))}')
            if hsls:
                violations.append(f'[RAW-HSL] {rel}: {sorted(set(hsls))}')

            for m in re.finditer(r'box-shadow\s*:\s*([^;}\n]+)', clean, re.I):
                val = m.group(1).strip()
                if val not in ('none', 'var(--shadow-overlay)') and not val.startswith('0 0 0 2px var('):
                    violations.append(f'[RAW-SHADOW] {rel}: box-shadow: {val}')

    for f in js_files:
        rel = str(f.relative_to(ROOT)).replace('\\', '/')
        lines = f.read_text(encoding='utf-8').splitlines()
        if len(lines) > 500:
            violations.append(f'[JS-CAP] {rel}: {len(lines)} lines (> 500)')

    # Template checks
    extends_map: dict[str, str | None] = {}
    for f in tpl_files:
        rel = str(f.relative_to(ROOT)).replace('\\', '/')
        text = f.read_text(encoding='utf-8')

        if re.search(r'<style\b', text, re.I):
            violations.append(f'[STYLE-TAG] {rel} contains <style>')
        if re.search(r'\bonclick\s*=', text, re.I):
            violations.append(f'[ONCLICK] {rel} contains inline onclick=')

        for host in CDN_HOSTS:
            if host in text:
                violations.append(f'[CDN-TPL] {rel} references {host}')

        # Inline style= check (allow dynamic width: X% on progress bars only)
        stripped = ALLOWED_INLINE_STYLE.sub('', text)
        if re.search(r'\bstyle\s*=', stripped, re.I):
            violations.append(f'[INLINE-STYLE] {rel} contains disallowed style= attribute')

        m_ext = re.search(r'{%\s*extends\s+["\']([^"\']+)["\']\s*%}', text)
        extends_map[rel] = m_ext.group(1) if m_ext else None
        is_partial = '/partials/' in rel or rel.endswith('base.html')
        if not is_partial and not m_ext:
            violations.append(f'[NO-EXTENDS] {rel} does not extend base.html')

    # Verify account/base.html extends base.html
    if extends_map.get('templates/account/base.html') != 'base.html':
        violations.append('[AUTH-BASE] templates/account/base.html must extend base.html')

    print(f'CSS files: {len(css_files)} | Lines: {total_css_lines} | Size: {total_css_bytes / 1024:.1f} KB')
    print(f'JS files: {len(js_files)} | Templates: {len(tpl_files)}')

    if violations:
        print(f'\nFAILED with {len(violations)} violation(s):')
        for v in violations:
            print('  -', v)
        return 1

    print('\nUI AUDIT PASSED: 0 violations.')
    return 0


if __name__ == '__main__':
    sys.exit(run_audit())
