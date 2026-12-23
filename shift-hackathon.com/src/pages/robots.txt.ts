import type { APIRoute } from 'astro';
import { SITE_URL } from '../data/site';

// Generated so that the sitemap URL follows SITE_URL.
const body = `
User-agent: *
Allow: /

# Structured, agent-readable summary of the site (llmstxt.org format).
# See: ${SITE_URL}/llms.txt
Sitemap: ${SITE_URL}/sitemap-index.xml
`;

export const GET: APIRoute = () =>
  new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
