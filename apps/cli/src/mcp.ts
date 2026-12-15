import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { resume, review, buildContext, latestReport } from '@vibekit/workspace';
import { summarizeReport } from '@vibekit/vibeshield';

export async function startMcp(root: string) {
  const server = new McpServer({ name: 'vibekit', version: '0.5.0' });
  const annotations = { readOnlyHint: true, openWorldHint: false };
  const reply = (text: string) => ({ content: [{ type: 'text' as const, text }] });
  server.registerTool(
    'resume',
    {
      description: 'Read the project handoff, memory, recent commits and last request.',
      annotations,
    },
    async () => reply((await resume(root)).text),
  );
  server.registerTool(
    'context',
    {
      description: 'Find relevant local source excerpts for a coding task.',
      annotations,
      inputSchema: {
        task: z.string().min(1).max(4000),
        budget: z.number().int().min(250).max(20000).optional(),
      },
    },
    async ({ task, budget }) => reply((await buildContext(root, task, budget)).text),
  );
  server.registerTool(
    'review',
    {
      description: 'Compare Git paths with task terms.',
      annotations,
      inputSchema: { task: z.string().max(4000) },
    },
    async ({ task }) => reply((await review(root, task)).text),
  );
  server.registerTool(
    'validation',
    { description: 'Read the last saved validation summary without running scripts.', annotations },
    async () => {
      const report = await latestReport(root);
      return reply(report ? JSON.stringify(summarizeReport(report)) : 'No saved report.');
    },
  );
  await server.connect(new StdioServerTransport());
}
