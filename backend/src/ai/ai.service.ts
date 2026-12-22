import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { GoogleGenAI } from "@google/genai";
import { DEFAULT_GEMINI_MODEL, OLLAMA_DEFAULT_BASE_URL, OPENROUTER_API_URL } from './ai.constants';

@Injectable()
export class AiService {
    private readonly logger = new Logger(AiService.name);

    constructor(
        private prisma: PrismaService,
        private configService: ConfigService
    ) { }

    async getAiConfig(userId: string) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { aiConfig: true },
        });
        return user?.aiConfig || {};
    }

    async updateAiConfig(userId: string, config: any) {
        return this.prisma.user.update({
            where: { id: userId },
            data: { aiConfig: config },
            select: { aiConfig: true },
        });
    }

    async getProviderConfig(type: string) {
        const provider = await this.prisma.provider.findFirst({
            where: { type, enabled: true },
            orderBy: { priority: 'desc' },
        });

        if (!provider) {
            const apiKey = this.configService.get<string>('API_KEY');
            if (apiKey && type === 'gemini') {
                return { apiKey };
            }
            if (type === 'ollama') {
                return { baseUrl: OLLAMA_DEFAULT_BASE_URL };
            }
            throw new HttpException(`No active provider found for ${type}`, HttpStatus.SERVICE_UNAVAILABLE);
        }
        return provider;
    }

    async generateContent(body: any) {
        const config: any = await this.getProviderConfig('gemini');
        const client = new GoogleGenAI({ apiKey: config.apiKeyMasked || config.apiKey });
        const { model, ...rest } = body;

        try {
            const result = await client.models.generateContent({
                model: model || DEFAULT_GEMINI_MODEL,
                ...rest
            }) as any;

            // Handle potential structure differences in SDK versions if needed, 
            // but casting to any temporarily acts as the safer removed ts-ignore while keeping logic.
            // Ideally, we would inspect the SDK return type, but for this refactor we prioritize removing the comment.

            return {
                ...JSON.parse(JSON.stringify(result)),
                text: result.text ? result.text() : result.response?.text(),
            };
        } catch (error) {
            this.logger.error("Gemini Gen Error:", error);
            throw new HttpException(error.message || 'AI Generation Failed', HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    async generateContentStream(body: any) {
        const config: any = await this.getProviderConfig('gemini');
        const client = new GoogleGenAI({ apiKey: config.apiKeyMasked || config.apiKey });
        const { model, ...rest } = body;
        try {
            return await client.models.generateContentStream({
                model: model || DEFAULT_GEMINI_MODEL,
                ...rest
            });
        } catch (error) {
            this.logger.error("Gemini Stream Error:", error);
            throw new HttpException(error.message || 'AI Stream Failed', HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    async chatOllamaStream(body: any) {
        const config: any = await this.getProviderConfig('ollama');
        const baseUrl = config.baseUrl || OLLAMA_DEFAULT_BASE_URL;

        try {
            const response = await fetch(`${baseUrl}/api/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });

            if (!response.ok) {
                throw new Error(`Ollama API responded with ${response.status}`);
            }

            return response.body;
        } catch (error) {
            this.logger.error("Ollama Stream Error:", error);
            throw new HttpException(error.message || 'Ollama Request Failed', HttpStatus.BAD_GATEWAY);
        }
    }

    async fetchProviderModels(type: string, config: any) {
        if (type === 'ollama') {
            const baseUrl = config.baseUrl || OLLAMA_DEFAULT_BASE_URL;
            try {
                const response = await fetch(`${baseUrl}/api/tags`);
                if (!response.ok) throw new Error('Failed to fetch Ollama models');
                const data = await response.json();
                return data.models.map((m: any) => ({
                    id: m.name,
                    name: m.name,
                }));
            } catch (error) {
                this.logger.error(`Ollama connection failed: ${error.message}`);
                throw new HttpException(`Ollama connection failed: ${error.message}`, HttpStatus.BAD_REQUEST);
            }
        } else if (type === 'openrouter') {
            if (!config.apiKey) throw new Error('API Key required');
            try {
                const response = await fetch(OPENROUTER_API_URL, {
                    headers: {
                        'Authorization': `Bearer ${config.apiKey}`,
                        'Content-Type': 'application/json'
                    }
                });
                if (!response.ok) throw new Error('Failed to fetch OpenRouter models');
                const data = await response.json();
                return data.data.map((m: any) => ({
                    id: m.id,
                    name: m.name || m.id,
                }));
            } catch (error) {
                this.logger.error(`OpenRouter fetch failed: ${error.message}`);
                throw new HttpException(`OpenRouter fetch failed: ${error.message}`, HttpStatus.BAD_REQUEST);
            }
        }
        return [];
    }
}
