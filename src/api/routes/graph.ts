import { Hono } from 'hono';
import { getGraph, mergeNodes, deleteNode } from '../../core/store.js';

const graphRoutes = new Hono();

// GET /api/v1/graph/search?q=&domain=&limit=
graphRoutes.get('/search', (c) => {
  const q = (c.req.query('q') || '').toLowerCase().trim();
  const domain = (c.req.query('domain') || '').toLowerCase().trim();
  const limit = Math.min(100, Math.max(1, parseInt(c.req.query('limit') || '25', 10) || 25));

  const graph = getGraph();
  const matched = graph.nodes.filter((n) => {
    if (domain && n.domain.toLowerCase() !== domain) return false;
    if (!q) return true;
    return (
      n.name.toLowerCase().includes(q) ||
      n.description.toLowerCase().includes(q) ||
      (n.tags ?? []).some((t) => t.toLowerCase().includes(q))
    );
  });

  const nodes = matched.slice(0, limit);
  const ids = new Set(nodes.map((n) => n.id));
  const links = graph.links.filter((l) => ids.has(l.source as string) && ids.has(l.target as string));

  return c.json({
    success: true,
    data: { nodes, links },
    meta: { totalMatches: matched.length, returned: nodes.length, query: q || null, domain: domain || null },
  });
});

// GET /api/v1/graph/stats — aggregate view for dashboards
graphRoutes.get('/stats', (c) => {
  const graph = getGraph();

  const domainCounts: Record<string, number> = {};
  for (const n of graph.nodes) {
    domainCounts[n.domain] = (domainCounts[n.domain] || 0) + 1;
  }

  const degree = new Map<string, number>();
  for (const l of graph.links) {
    degree.set(l.source, (degree.get(l.source) || 0) + 1);
    degree.set(l.target, (degree.get(l.target) || 0) + 1);
  }
  const topNodes = [...degree.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([id, linkCount]) => {
      const node = graph.nodes.find((n) => n.id === id);
      return node ? { id, name: node.name, domain: node.domain, linkCount } : null;
    })
    .filter(Boolean);

  const linkTypes: Record<string, number> = {};
  for (const l of graph.links) {
    linkTypes[l.type] = (linkTypes[l.type] || 0) + 1;
  }

  const recentNodes = [...graph.nodes]
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .slice(0, 5)
    .map(({ id, name, domain, createdAt }) => ({ id, name, domain, createdAt }));

  const audits = { clean: 0, warning: 0, rejected: 0, pending: 0 };
  for (const p of graph.proposals) {
    if (p.auditStatus in audits) audits[p.auditStatus as keyof typeof audits]++;
  }

  return c.json({
    success: true,
    data: {
      counts: {
        nodes: graph.nodes.length,
        links: graph.links.length,
        proposals: graph.proposals.length,
        fileSources: graph.fileSources.length,
      },
      domainCounts,
      linkTypes,
      topNodes,
      recentNodes,
      auditSummary: audits,
    },
  });
});

// GET /api/v1/graph/export — download the full Semantic Mesh as JSON
graphRoutes.get('/export', (c) => {
  const graph = getGraph();
  const payload = {
    format: 'semantic-mesh-v1',
    exportedAt: new Date().toISOString(),
    meta: {
      nodeCount: graph.nodes.length,
      linkCount: graph.links.length,
      proposalCount: graph.proposals.length,
      fileSourceCount: graph.fileSources.length,
    },
    ...graph,
  };
  c.header('Content-Disposition', 'attachment; filename="semantic-mesh-export.json"');
  return c.json(payload);
});

// GET /api/v1/graph/node/:id/expand
graphRoutes.get('/node/:id/expand', (c) => {
  const id = c.req.param('id');
  const graph = getGraph();
  const node = graph.nodes.find(n => n.id === id);
  if (!node) return c.json({ success: false, error: 'Node not found' }, 404);
  const links = graph.links.filter(l => l.source === id || l.target === id);
  const neighborIds = new Set(links.flatMap(l => [l.source as string, l.target as string]).filter(x => x !== id));
  const neighbors = graph.nodes.filter(n => neighborIds.has(n.id));
  const proposals = graph.proposals.filter(p => p.sourceNodeId === id || p.targetNodeId === id);
  return c.json({ success: true, data: { node, neighbors, links, proposals } });
});

// POST /api/v1/graph/merge
graphRoutes.post('/merge', async (c) => {
  const { sourceId, targetId } = await c.req.json();
  if (!sourceId || !targetId) return c.json({ success: false, error: 'sourceId and targetId required' }, 400);
  const merged = mergeNodes(sourceId, targetId);
  if (!merged) return c.json({ success: false, error: 'One or both nodes not found' }, 404);
  return c.json({ success: true, data: { mergedNode: merged } });
});

// DELETE /api/v1/graph/node/:id
graphRoutes.delete('/node/:id', (c) => {
  const id = c.req.param('id');
  const ok = deleteNode(id);
  if (!ok) return c.json({ success: false, error: 'Node not found' }, 404);
  return c.json({ success: true });
});

export default graphRoutes;
