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

/**
 * Map architectural layers to concentric planetary orbital rings:
 * Ring 1 (inner, r=0.40): Entry / Core server logic
 * Ring 2 (mid,   r=0.72): UI / Bridge / Spec-Kit
 * Ring 3 (outer, r=1.02): Tests / Config / Docs
 */
function classifyOrbit(relPath) {
  const p = relPath.toLowerCase();
  if (p.includes('server') || p.includes('src') || p.includes('core') || p.includes('lib')) {
    return { layer: 'core', ring: 1, orbitRadius: 0.92, tiltX: 0.16, tiltZ: 0.08, speed: 0.0032 };
  }
  if (p.includes('bin') || p.includes('cli') || p.includes('hook') || p.includes('index')) {
    return { layer: 'entry', ring: 1, orbitRadius: 0.92, tiltX: 0.16, tiltZ: 0.08, speed: 0.0032 };
  }
  if (p.includes('public') || p.includes('ui') || p.includes('bridge') || p.endsWith('.html')) {
    return { layer: 'ui', ring: 2, orbitRadius: 1.22, tiltX: -0.20, tiltZ: 0.12, speed: 0.0021 };
  }
  if (p.includes('spec') || p.includes('readme') || p.includes('doc')) {
    return { layer: 'spec', ring: 2, orbitRadius: 1.22, tiltX: -0.20, tiltZ: 0.12, speed: 0.0021 };
  }
  if (p.includes('test')) {
    return { layer: 'test', ring: 3, orbitRadius: 1.50, tiltX: 0.25, tiltZ: -0.14, speed: 0.0014 };
  }
  return { layer: 'config', ring: 3, orbitRadius: 1.50, tiltX: 0.25, tiltZ: -0.14, speed: 0.0014 };
}

function orbitPoint(centerX, centerY, centerZ, r, angle, tiltX, tiltZ) {
  const lx = Math.cos(angle) * r;
  const lz = Math.sin(angle) * r;
  // Apply subtle 3D orbital inclination
  const y1 = -lz * Math.sin(tiltX) + lx * Math.sin(tiltZ);
  const z1 = lz * Math.cos(tiltX);
  const x1 = lx * Math.cos(tiltZ);
  return { x: centerX + x1, y: centerY + y1, z: centerZ + z1 };
}

function extractImports(content) {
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
 * Scan a local repository into a 3D Cosmic Planetary System (central star + concentric rings + planets/moons).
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

  // Separate solar systems neatly along X if multiple repos are loaded
  const scaleFactor = totalRepos > 1 ? 0.62 : 1.0;
  const spacing = totalRepos > 1 ? 1.65 : 0;
  const cx = (repoIndex - (totalRepos - 1) / 2) * spacing;
  const cy = 0.0;
  const cz = 0.0;

  const repoId = `repo_${repoIndex}`;
  const nodes = [];
  const edges = [];

  const rings = [
    { ring: 1, name: 'Vành đai Lõi (Core / Entry)', radius: 0.92 * scaleFactor, tiltX: 0.16, tiltZ: 0.08, color: '#60a5fa' },
    { ring: 2, name: 'Vành đai Giao diện & Spec',    radius: 1.22 * scaleFactor, tiltX: -0.20, tiltZ: 0.12, color: '#5eead4' },
    { ring: 3, name: 'Vành đai Kiểm thử & Cấu hình', radius: 1.50 * scaleFactor, tiltX: 0.25, tiltZ: -0.14, color: '#4ade80' }
  ];

  // Central Star (Repo Root)
  nodes.push({
    id: `${repoId}:root`,
    repoId,
    repoName,
    relPath: '.',
    absPath: absRoot,
    label: repoName,
    layer: 'root',
    isRoot: true,
    bodyType: 'star',
    center: { x: cx, y: cy, z: cz },
    orbitRadius: 0,
    orbitAngle: 0,
    orbitSpeed: 0,
    tiltX: 0,
    tiltZ: 0,
    x: cx, y: cy, z: cz,
    size: 0
  });

  // Group files by ring & top-level directory
  const ringBuckets = { 1: [], 2: [], 3: [] };
  const dirSet = new Map();

  for (const f of files) {
    const info = classifyOrbit(f.rel);
    const topDir = f.rel.includes('/') ? f.rel.split('/')[0] : '(root)';
    if (topDir !== '(root)' && !dirSet.has(topDir)) {
      dirSet.set(topDir, { dirKey: topDir, ...classifyOrbit(topDir) });
    }
    ringBuckets[info.ring].push({ file: f, info, topDir });
  }

  const relToId = new Map();
  const dirNodes = new Map();

  // Place folder Planets on their respective rings
  const dirList = [...dirSet.values()];
  dirList.forEach((d, idx) => {
    const angle = (idx / Math.max(1, dirList.length)) * Math.PI * 2;
    const r = d.orbitRadius * scaleFactor;
    const pos = orbitPoint(cx, cy, cz, r, angle, d.tiltX, d.tiltZ);
    const dirId = `${repoId}:dir:${d.dirKey}`;
    dirNodes.set(d.dirKey, { id: dirId, angle, r, ...d });

    nodes.push({
      id: dirId,
      repoId,
      repoName,
      relPath: d.dirKey,
      absPath: path.join(absRoot, d.dirKey),
      label: `${d.dirKey}/`,
      layer: d.layer,
      isDir: true,
      bodyType: 'planet',
      center: { x: cx, y: cy, z: cz },
      orbitRadius: r,
      orbitAngle: angle,
      orbitSpeed: d.speed,
      tiltX: d.tiltX,
      tiltZ: d.tiltZ,
      x: pos.x, y: pos.y, z: pos.z,
      size: 0
    });
    edges.push({ from: `${repoId}:root`, to: dirId, kind: 'gravity' });
  });

  // Place File Satellites / Moons distributed cleanly along the orbital rings
  for (const ringNum of [1, 2, 3]) {
    const items = ringBuckets[ringNum];
    items.forEach((entry, i) => {
      const { file, info, topDir } = entry;
      const id = `${repoId}:file:${file.rel}`;
      relToId.set(file.rel, id);

      const angle = (i / Math.max(1, items.length)) * Math.PI * 2 + ringNum * 0.45;
      const rOffset = ((i % 3) - 1) * 0.055 * scaleFactor;
      const r = (info.orbitRadius * scaleFactor) + rOffset;
      const pos = orbitPoint(cx, cy, cz, r, angle, info.tiltX, info.tiltZ);

      nodes.push({
        id,
        repoId,
        repoName,
        relPath: file.rel,
        absPath: file.full,
        label: file.name,
        layer: info.layer,
        isFile: true,
        bodyType: 'moon',
        ext: file.ext,
        size: file.size,
        center: { x: cx, y: cy, z: cz },
        orbitRadius: r,
        orbitAngle: angle,
        orbitSpeed: info.speed * (0.85 + (i % 3) * 0.12),
        tiltX: info.tiltX,
        tiltZ: info.tiltZ,
        x: pos.x, y: pos.y, z: pos.z
      });

      const parentId = dirNodes.has(topDir) ? dirNodes.get(topDir).id : `${repoId}:root`;
      edges.push({ from: parentId, to: id, kind: 'hierarchy' });
    });
  }

  // Real import dependency arcs between planets/moons
  for (const f of files) {
    if (!['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.py'].includes(f.ext)) continue;
    let content = '';
    try { content = fs.readFileSync(f.full, 'utf8'); } catch { continue; }
    const imports = extractImports(content);
    const fromId = relToId.get(f.rel);

    for (const imp of imports) {
      const resolvedBase = path.normalize(path.join(path.dirname(f.rel), imp)).replace(/\\/g, '/');
      const candidates = [
        resolvedBase, `${resolvedBase}.mjs`, `${resolvedBase}.js`,
        `${resolvedBase}.ts`, `${resolvedBase}.tsx`, `${resolvedBase}.py`,
        `${resolvedBase}/index.mjs`, `${resolvedBase}/index.js`, `${resolvedBase}/index.ts`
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
    center: { x: cx, y: cy, z: cz },
    rings,
    fileCount: files.length,
    importCount: edges.filter(e => e.kind === 'import').length,
    nodes,
    edges
  };
}

export function createRepoManager({ initialPaths = [], onFileActivity, onGraphChange }) {
  const repoPaths = [];
  const watchers = new Map();
  let graphs = [];

  function rebuildAll() {
    graphs = [];
    repoPaths.forEach((p, idx) => {
      try { graphs.push(scanRepository(p, idx, repoPaths.length)); } catch {}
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
    if (!fs.existsSync(abs)) throw new Error(`Thư mục không tồn tại: ${abs}`);
    if (!repoPaths.includes(abs)) {
      repoPaths.push(abs);
      watchRepo(abs, path.basename(abs));
    }
    return rebuildAll();
  }

  function findNodeById(nodeId) {
    for (const g of graphs) {
      const n = g.nodes.find(x => x.id === nodeId);
      if (n) return n;
    }
    return null;
  }

  for (const p of initialPaths) {
    try { addRepo(p); } catch {}
  }

  return {
    addRepo,
    findNodeById,
    getGraphs: () => graphs,
    stop() {
      for (const w of watchers.values()) {
        try { w.close(); } catch {}
      }
      watchers.clear();
    }
  };
}
