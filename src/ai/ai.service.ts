import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { GoogleGenAI } from "@google/genai";

@Injectable()
export class AiService {
    constructor(private prisma: PrismaService) { }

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
            if (process.env.API_KEY && type === 'gemini') {
                return { apiKey: process.env.API_KEY };
            }
            // For Ollama, default to localhost if not found?
            if (type === 'ollama') {
                return { baseUrl: 'http://localhost:11434' };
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
            // @ts-ignore
            const result = await client.models.generateContent({
                model: model || 'gemini-2.0-flash-exp',
                ...rest
            });
            return {
                ...JSON.parse(JSON.stringify(result)),
                text: result.text,
            };
        } catch (error) {
            console.error("Gemini Gen Error:", error);
            throw new HttpException(error.message || 'AI Generation Failed', HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    async generateContentStream(body: any) {
        const config: any = await this.getProviderConfig('gemini');
        const client = new GoogleGenAI({ apiKey: config.apiKeyMasked || config.apiKey });
        const { model, ...rest } = body;
        try {
            // @ts-ignore
            return await client.models.generateContentStream({
                model: model || 'gemini-2.0-flash-exp',
                ...rest
            });
        } catch (error) {
            console.error("Gemini Stream Error:", error);
            throw new HttpException(error.message || 'AI Stream Failed', HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    async chatOllamaStream(body: any) {
        const config = await this.getProviderConfig('ollama');
        const baseUrl = config.baseUrl || 'http://localhost:11434';

        try {
            const response = await fetch(`${baseUrl}/api/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });

            if (!response.ok) {
                throw new Error(`Ollama API responded with ${response.status}`);
            }

            return response.body; // Return the stream directly
        } catch (error) {
            console.error("Ollama Stream Error:", error);
            throw new HttpException(error.message || 'Ollama Request Failed', HttpStatus.BAD_GATEWAY);
        }
    }

    async fetchProviderModels(type: string, config: any) {
        if (type === 'ollama') {
            const baseUrl = config.baseUrl || 'http://localhost:11434';
            try {
                const response = await fetch(`${baseUrl}/api/tags`);
                if (!response.ok) throw new Error('Failed to fetch Ollama models');
                const data = await response.json();
                return data.models.map((m: any) => ({
                    id: m.name,
                    name: m.name,
                }));
            } catch (error) {
                throw new HttpException(`Ollama connection failed: ${error.message}`, HttpStatus.BAD_REQUEST);
            }
        } else if (type === 'openrouter') {
            if (!config.apiKey) throw new Error('API Key required');
            try {
                const response = await fetch('https://openrouter.ai/api/v1/models', {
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
                throw new HttpException(`OpenRouter fetch failed: ${error.message}`, HttpStatus.BAD_REQUEST);
            }
        }
        return [];
    }
}
