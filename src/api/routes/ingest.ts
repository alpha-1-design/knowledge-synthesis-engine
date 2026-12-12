import { Hono } from 'hono';
import { ingestFile } from '../../core/file-ingestion.js';
import { addActivity } from '../../core/activity.js';

const ingestRoutes = new Hono();

// POST /api/v1/ingest/file  (multipart/form-data)
ingestRoutes.post('/file', async (c) => {
  const formData = await c.req.formData();
  const file = formData.get('file') as File | null;
  if (!file) return c.json({ success: false, error: 'No file provided' }, 400);
  const buffer = Buffer.from(await file.arrayBuffer());
  addActivity(`📄 File ingestion started: ${file.name}`, 'info');
  const result = await ingestFile(buffer, file.name, file.type, (msg) => addActivity(msg));
  addActivity(`🏁 Ingested "${file.name}" — ${result.nodesAdded} nodes, ${result.proposalsGenerated} proposals`, 'ai');
  return c.json({ success: true, filename: file.name, ...result });
});

// POST /api/v1/ingest/text  body: { content, title }
ingestRoutes.post('/text', async (c) => {
  const { content, title } = await c.req.json();
  if (!content || !title) return c.json({ success: false, error: 'content and title required' }, 400);
  const buffer = Buffer.from(content, 'utf-8');
  addActivity(`📄 Text ingestion started: ${title}`, 'info');
  const result = await ingestFile(buffer, title + '.txt', 'text/plain', (msg) => addActivity(msg));
  addActivity(`🏁 Ingested "${title}" — ${result.nodesAdded} nodes, ${result.proposalsGenerated} proposals`, 'ai');
  return c.json({ success: true, ...result });
});

export default ingestRoutes;
