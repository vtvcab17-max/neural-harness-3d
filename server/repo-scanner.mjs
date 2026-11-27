import fs from 'node:fs';
import path from 'node:path';

const IGNORE_DIRS = new Set([
  '.git', 'node_modules', 'dist', 'build', '.next', '.cache',
  '__pycache__', '.venv', 'venv', 'coverage', '.idea', '.vscode'
]);

const CODE_EXTS = new Set([
  '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx',
  '.py', '.go', '.rs', '.java', '.json', '.md', '.html', '.css'
]);

function classifyLayer(relPath) {
  const p = relPath.toLowerCase();
  if (p.includes('spec') || p.includes('readme') || p.includes('doc')) return { layer: 'spec', zBase: 0.72 };
  if (p.includes('public') || p.includes('ui') || p.includes('view') || p.includes('bridge') || p.endsWith('.html')) return { layer: 'ui', zBase: 0.42 };
  if (p.includes('bin') || p.includes('cli') || p.includes('hook') || p.includes('index')) return { layer: 'entry', zBase: 0.15 };
  if (p.includes('server') || p.includes('src') || p.includes('core') || p.includes('lib')) return { layer: 'core', zBase: -0.18 };
  if (p.includes('test')) return { layer: 'test', zBase: -0.62 };
  return { layer: 'config', zBase: -0.40 };
}

function extractImports(filePath, content) {
  const imports = [];
  const patterns = [
    /(?:import|export)\s+[^'"]*?from\s+['"]([^'"]+)['"]/g,
    /require\(\s*['"]([^'"]+)['"]\s*\)/g,
    /^\s*from\s+(\.[a-zA-Z0-9_.]+)\s+import/gm
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(content)) !== null) {
      if (m[1] && m[1].startsWith('.')) imports.push(m[1]);
    }
  }
  return imports;
}

/**
 * Scan a local repository into 3D spatial nodes (X, Y, Z) and real dependency/hierarchy edges.
 */
export function scanRepository(repoRoot, repoIndex = 0, totalRepos = 1, maxFiles = 70) {
  const absRoot = path.resolve(repoRoot);
  const repoName = path.basename(absRoot);
  if (!fs.existsSync(absRoot)) {
    throw new Error(`Không tìm thấy thư mục: ${absRoot}`);
  }

  const files = [];
  function walk(dir, depth) {
    if (depth > 4 || files.length >= maxFiles) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const ent of entries) {
      if (files.length >= maxFiles) break;
      if (IGNORE_DIRS.has(ent.name)) continue;
      const full = path.join(dir, ent.name);
      const rel = path.relative(absRoot, full).replace(/\\/g, '/');

      if (ent.isDirectory()) {
        walk(full, depth + 1);
      } else if (ent.isFile()) {
        const ext = path.extname(ent.name).toLowerCase();
        if (!CODE_EXTS.has(ext) && ent.name !== 'Dockerfile') continue;
        let size = 0;
        try { size = fs.statSync(full).size; } catch {}
        files.push({ full, rel, name: ent.name, dir: path.dirname(rel), depth, ext, size });
      }
    }
  }

  walk(absRoot, 0);

  // Place each repo in its own sector along X so multiple repos sit side-by-side cleanly
  const sectorSpacing = totalRepos > 1 ? 1.55 : 0;
  const centerX = (repoIndex - (totalRepos - 1) / 2) * sectorSpacing;
  const spreadX = totalRepos > 1 ? 0.58 : 1.05;

  const repoId = `repo_${repoIndex}`;
  const nodes = [];
  const edges = [];

  // Root hub node for this repo
  nodes.push({
    id: `${repoId}:root`,
    repoId,
    repoName,
    relPath: '.',
    label: `Repo: ${repoName}`,
    layer: 'root',
    isRoot: true,
    x: centerX,
    y: 0.78,
    z: 0.0,
    size: 0
  });

  // Group files by top-level directory for clean X layout
  const dirGroups = new Map();
  for (const f of files) {
    const topDir = f.rel.includes('/') ? f.rel.split('/')[0] : '(root)';
    if (!dirGroups.has(topDir)) dirGroups.set(topDir, []);
    dirGroups.get(topDir).push(f);
  }

  const groupKeys = [...dirGroups.keys()];
  const relToId = new Map();

  groupKeys.forEach((dirKey, gIdx) => {
    const gRatio = groupKeys.length > 1 ? (gIdx / (groupKeys.length - 1)) * 2 - 1 : 0;
    const groupX = centerX + gRatio * spreadX;
    const dirId = `${repoId}:dir:${dirKey}`;

    if (dirKey !== '(root)') {
      nodes.push({
        id: dirId,
        repoId,
        repoName,
        relPath: dirKey,
        label: `${dirKey}/`,
        layer: classifyLayer(dirKey).layer,
        isDir: true,
        x: groupX,
        y: 0.42,
        z: classifyLayer(dirKey).zBase * 0.65,
        size: 0
      });
      edges.push({ from: `${repoId}:root`, to: dirId, kind: 'hierarchy' });
    }

    const list = dirGroups.get(dirKey);
    list.forEach((f, fIdx) => {
      const id = `${repoId}:file:${f.rel}`;
      relToId.set(f.rel, id);
      const { layer, zBase } = classifyLayer(f.rel);
      const angle = (fIdx / Math.max(1, list.length)) * Math.PI * 2;
      const jitterX = Math.cos(angle) * (0.14 + (fIdx % 3) * 0.06);
      const y = Math.max(-0.72, 0.14 - f.depth * 0.22 - (fIdx % 4) * 0.08);
      const z = Math.max(-0.95, Math.min(0.95, zBase + Math.sin(angle) * 0.14));

      nodes.push({
        id,
        repoId,
        repoName,
        relPath: f.rel,
        label: f.name,
        layer,
        isFile: true,
        ext: f.ext,
        size: f.size,
        x: groupX + jitterX,
        y,
        z
      });

      edges.push({
        from: dirKey !== '(root)' ? dirId : `${repoId}:root`,
        to: id,
        kind: 'hierarchy'
      });
    });
  });

  // Extract real import/dependency edges between files
  for (const f of files) {
    if (!['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.py'].includes(f.ext)) continue;
    let content = '';
    try { content = fs.readFileSync(f.full, 'utf8'); } catch { continue; }
    const imports = extractImports(f.full, content);
    const fromId = relToId.get(f.rel);

    for (const imp of imports) {
      const resolvedBase = path.normalize(path.join(path.dirname(f.rel), imp)).replace(/\\/g, '/');
      const candidates = [
        resolvedBase,
        `${resolvedBase}.mjs`,
        `${resolvedBase}.js`,
        `${resolvedBase}.ts`,
        `${resolvedBase}.tsx`,
        `${resolvedBase}.py`,
        `${resolvedBase}/index.mjs`,
        `${resolvedBase}/index.js`,
        `${resolvedBase}/index.ts`
      ];
      const match = candidates.find(c => relToId.has(c));
      if (match && relToId.get(match) !== fromId) {
        edges.push({ from: fromId, to: relToId.get(match), kind: 'import' });
      }
    }
  }

  return {
    id: repoId,
    name: repoName,
    rootPath: absRoot,
    fileCount: files.length,
    importCount: edges.filter(e => e.kind === 'import').length,
    nodes,
    edges
  };
}

/**
 * Manage multiple scanned local repos + watch their files for real-time activity pulses.
 */
export function createRepoManager({ initialPaths = [], onFileActivity, onGraphChange }) {
  const repoPaths = [];
  const watchers = new Map();
  let graphs = [];

  function rebuildAll() {
    graphs = [];
    repoPaths.forEach((p, idx) => {
      try {
        graphs.push(scanRepository(p, idx, repoPaths.length));
      } catch {}
    });
    if (onGraphChange) onGraphChange(graphs);
    return graphs;
  }

  function watchRepo(absPath, repoName) {
    if (watchers.has(absPath)) return;
    let lastEmit = 0;
    try {
      const w = fs.watch(absPath, { recursive: true }, (_ev, filename) => {
        if (!filename) return;
        const norm = String(filename).replace(/\\/g, '/');
        if (norm.startsWith('.git/') || norm.includes('node_modules/')) return;
        const now = Date.now();
        if (now - lastEmit < 250) return;
        lastEmit = now;

        const graph = graphs.find(g => g.rootPath === absPath);
        const node = graph?.nodes.find(n => n.relPath === norm);
        if (onFileActivity) {
          onFileActivity({
            repoName,
            relPath: norm,
            nodeId: node ? node.id : graph?.nodes[0]?.id || null
          });
        }
      });
      watchers.set(absPath, w);
    } catch {}
  }

  function addRepo(targetPath) {
    const abs = path.resolve(String(targetPath || '').trim());
    if (!fs.existsSync(abs)) {
      throw new Error(`Thư mục không tồn tại: ${abs}`);
    }
    if (!repoPaths.includes(abs)) {
      repoPaths.push(abs);
      watchRepo(abs, path.basename(abs));
    }
    return rebuildAll();
  }

  for (const p of initialPaths) {
    try { addRepo(p); } catch {}
  }

  return {
    addRepo,
    getGraphs: () => graphs,
    stop() {
      for (const w of watchers.values()) {
        try { w.close(); } catch {}
      }
      watchers.clear();
    }
  };
}
