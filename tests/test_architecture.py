"""Architecture contract tests enforcing layering rules and zero circular imports."""
import ast
import collections
from pathlib import Path

from django.test import SimpleTestCase

BASE_DIR = Path(__file__).resolve().parent.parent
LOCAL_PACKAGES = ('core', 'vocabulary', 'dictation', 'accounts', 'learn_english_project')
EXCLUDE_DIRS = {'.git', '.venv', '__pycache__', 'migrations'}


def _iter_project_py_files():
    for pkg in LOCAL_PACKAGES:
        root = BASE_DIR / pkg
        if not root.exists():
            continue
        for path in sorted(root.rglob('*.py')):
            if any(part in EXCLUDE_DIRS for part in path.parts):
                continue
            yield path


def _module_name(path: Path) -> tuple[str, list[str]]:
    rel = path.relative_to(BASE_DIR).with_suffix('')
    parts = list(rel.parts)
    if parts[-1] == '__init__':
        mod = '.'.join(parts[:-1])
        return mod, parts[:-1]
    return '.'.join(parts), parts[:-1]


def _extract_imports(path: Path) -> set[str]:
    mod, pkg_parts = _module_name(path)
    tree = ast.parse(path.read_text(encoding='utf-8', errors='replace'), filename=str(path))
    targets: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                targets.add(alias.name)
        elif isinstance(node, ast.ImportFrom):
            if node.level > 0:
                base = pkg_parts[: len(pkg_parts) - (node.level - 1)]
                if node.module:
                    targets.add('.'.join(base + [node.module]))
                else:
                    for alias in node.names:
                        targets.add('.'.join(base + [alias.name]))
            elif node.module:
                targets.add(node.module)
    return targets


class ArchitectureContractTest(SimpleTestCase):
    def test_no_module_level_circular_imports(self):
        graph: dict[str, set[str]] = collections.defaultdict(set)
        for path in _iter_project_py_files():
            mod, _ = _module_name(path)
            for target in _extract_imports(path):
                top = target.split('.')[0]
                if top in LOCAL_PACKAGES and target != mod:
                    graph[mod].add(target)

        visited: set[str] = set()
        in_stack: set[str] = set()
        stack: list[str] = []
        cycles: list[list[str]] = []

        def dfs(node: str) -> None:
            visited.add(node)
            in_stack.add(node)
            stack.append(node)
            for nxt in sorted(graph.get(node, ())):
                if nxt in in_stack:
                    idx = stack.index(nxt)
                    cycles.append(stack[idx:] + [nxt])
                elif nxt not in visited and nxt in graph:
                    dfs(nxt)
            stack.pop()
            in_stack.remove(node)

        for node in sorted(graph):
            if node not in visited:
                dfs(node)

        self.assertEqual(cycles, [], f'Circular imports detected: {cycles}')

    def test_domain_modules_have_no_django_or_http_imports(self):
        forbidden_prefixes = (
            'django',
            'requests',
            'urllib.request',
            'httpx',
            'core.integrations',
        )
        violations: list[str] = []
        for path in _iter_project_py_files():
            if 'domain' not in path.parts:
                continue
            for target in _extract_imports(path):
                if any(target == p or target.startswith(p + '.') for p in forbidden_prefixes):
                    violations.append(f'{path.relative_to(BASE_DIR)} imports {target}')
        self.assertEqual(violations, [], f'Domain layer violations: {violations}')

    def test_views_do_not_import_http_or_integrations_directly(self):
        forbidden_prefixes = ('requests', 'urllib.request', 'httpx', 'core.integrations')
        violations: list[str] = []
        for path in _iter_project_py_files():
            if 'views' not in path.parts and path.name != 'views.py':
                continue
            for target in _extract_imports(path):
                if any(target == p or target.startswith(p + '.') for p in forbidden_prefixes):
                    violations.append(f'{path.relative_to(BASE_DIR)} imports {target}')
        self.assertEqual(violations, [], f'View layer violations: {violations}')
