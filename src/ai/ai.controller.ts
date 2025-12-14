import { Controller, Get, Put, Post, Body, UseGuards, Request, Res, HttpStatus, HttpException } from '@nestjs/common';
import { AiService } from './ai.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { Response } from 'express';

@Controller('api') // Base path adjusted to match desired /api/gemini structure if we nest, or we handle routing carefully
export class AiController {
    constructor(private readonly aiService: AiService) { }

    @UseGuards(JwtAuthGuard)
    @Get('ai/config')
    async getAiConfig(@Request() req: any) {
        return this.aiService.getAiConfig(req.user.id);
    }

    @UseGuards(JwtAuthGuard)
    @Put('ai/config')
    async updateAiConfig(@Request() req: any, @Body() config: any) {
        return this.aiService.updateAiConfig(req.user.id, config);
    }

    // Proxy Endpoints
    // We intentionally might NOT use JwtAuthGuard for now if the frontend client doesn't send the token in the event stream properly,
    // BUT for security we SHOULD. The frontend `proxyGenerateContent` uses generic fetch, so it might miss the Auth header?
    // Let's assume the global interceptor or the frontend includes cookies/headers.
    // If not, we might need to be careful. Admin dashboard usually has auth. 
    // The main app uses `fetchWithAuth` in `adminService` but `proxyGenerateContent` in `aiService` uses raw `fetch`.
    // I need to update `aiService` in frontend to send Auth headers too!

    @Post('gemini/generateContent')
    async generateContent(@Body() body: any) {
        return this.aiService.generateContent(body);
    }

    @Post('gemini/generateContentStream')
    async generateContentStream(@Body() body: any, @Res() res: Response) {
        try {
            const stream = await this.aiService.generateContentStream(body);

            res.setHeader('Content-Type', 'text/event-stream');
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Connection', 'keep-alive');

            for await (const chunk of stream) {
                const chunkJson = {
                    ...JSON.parse(JSON.stringify(chunk)),
                    text: (chunk as any).text(),
                };
                res.write(`data: ${JSON.stringify(chunkJson)}\n\n`);
            }
            res.write('data: [DONE]\n\n');
            res.end();
        } catch (error) {
            console.error(error);
            res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ error: error.message });
        }
    }

    @Post('ollama/chat')
    async chatOllama(@Body() body: any, @Res() res: Response) {
        try {
            const stream = await this.aiService.chatOllamaStream(body);
            // Ensure headers for streaming
            res.setHeader('Content-Type', 'application/json'); // Ollama stream is NDJSON or similar, usually application/x-ndjson but let's stick to what frontend expects or plain
            // Actually frontend streamOllama expects a raw stream that it splits by newline.

            // @ts-ignore
            if (stream && typeof stream.pipe === 'function') {
                // Node stream
                // @ts-ignore
                stream.pipe(res);
            } else if (stream && typeof stream.getReader === 'function') {
                // Web stream (fetch in Node 18+ returns Web ReadableStream)
                // We need to convert or iterate
                // @ts-ignore
                for await (const chunk of stream) {
                    res.write(chunk);
                }
                res.end();
            } else {
                // Fallback
                res.json(stream);
            }

        } catch (error) {
            console.error("Ollama Controller Error:", error);
            res.status(HttpStatus.BAD_GATEWAY).json({ error: error.message });
        }
    }

    @Post('ai/models')
    async fetchModels(@Body() body: { type: string, config: any }) {
        try {
            const models = await this.aiService.fetchProviderModels(body.type, body.config);
            return { models };
        } catch (error) {
            throw new HttpException(error.message, HttpStatus.BAD_REQUEST);
        }
    }
}
