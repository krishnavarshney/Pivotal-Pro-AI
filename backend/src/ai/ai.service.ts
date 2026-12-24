import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { GoogleGenAI } from '@google/genai';
import {
  encryptSecret,
  isMasked,
  maskSecret,
  readKey,
} from '../common/secrets';
import { storageWrite } from '../common/storage';
import { PrismaService } from '../prisma/prisma.service';
import type { CloudProvider, GenerateDto, ListModelsDto } from './dto/ai.dto';

const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-flash-latest';
const DAILY_SHARED_REQUESTS =
  Number(process.env.AI_DAILY_REQUESTS_PER_USER) || 50;
const MAX_SHARED_PROMPT_CHARS = 200_000;
const MAX_OUTPUT_TOKENS = 8192;
const TIMEOUT_MS = 120_000;
/** TokenUsage.providerId for calls paid by the user's own key and by the server's env key. */
const OWN_KEY = -1;
const ENV_KEY = 0;
const envGeminiKey = () => process.env.GEMINI_API_KEY || process.env.API_KEY;
/** Providers an admin added, whose key the site pays for. */
const SHARED_PROVIDER = { enabled: true, apiKeyMasked: { not: null } };

type AiConfig = {
  providers?: Record<string, { apiKey?: string; [key: string]: any }>;
  [key: string]: any;
};
type Usage = { tokensIn: number; tokensOut: number };
type ResolvedKey = { apiKey: string; providerId: number; models?: string[] };

/** What Gemini, OpenAI and Anthropic each call stopping at the length limit. */
const CUT_OFF = ['MAX_TOKENS', 'length', 'max_tokens'];

/** Half an answer, or none, must not pass for a whole one. */
function checkEnd(text: string, stopReason?: string) {
  // Reasoning models can spend the whole limit before they write anything
  if (!text.trim())
    throw new BadGatewayException(
      'The AI returned no text. Try again, or ask for something shorter.',
    );
  if (stopReason && CUT_OFF.includes(stopReason))
    throw new BadGatewayException(
      'The answer was cut off because it was too long. Ask for something shorter.',
    );
}

function mapKeys(
  config: AiConfig,
  change: (key: string, provider: string) => string | undefined,
): AiConfig {
  const providers = Object.fromEntries(
    Object.entries(config.providers ?? {}).map(([name, provider]) => [
      name,
      {
        ...provider,
        apiKey: provider?.apiKey ? change(provider.apiKey, name) : undefined,
      },
    ]),
  );
  return { ...config, ...(config.providers && { providers }) };
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(private prisma: PrismaService) {}

  async getConfig(userId: string) {
    const config = mapKeys(await this.loadConfig(userId), (key) =>
      maskSecret(readKey(key)),
    );
    return { ...config, sharedProviders: await this.sharedProviders() };
  }

  async updateConfig(userId: string, config: AiConfig) {
    const stored = await this.loadConfig(userId);
    // Computed on every read, so what the client sends back is not kept.
    const settings = { ...config };
    delete settings.sharedProviders;
    // The UI only ever sees a masked key, so getting the mask back means "unchanged".
    const aiConfig = mapKeys(settings, (key, provider) =>
      isMasked(key) ? stored.providers?.[provider]?.apiKey : encryptSecret(key),
    );
    await storageWrite(this.prisma, userId, (tx) =>
      tx.user.update({ where: { id: userId }, data: { aiConfig } }),
    );
    return this.getConfig(userId);
  }

  async generate(userId: string, dto: GenerateDto): Promise<{ text: string }> {
    let text = '';
    for await (const chunk of this.generateStream(userId, dto)) text += chunk;
    return { text };
  }

  async *generateStream(
    userId: string,
    dto: GenerateDto,
    signal?: AbortSignal,
  ): AsyncGenerator<string> {
    const key = await this.resolveKey(userId, dto.provider);
    const model = this.checkSharedUse(dto, key);
    const usageId = await this.reserveUsage(userId, key.providerId, model);
    const usage: Usage = { tokensIn: 0, tokensOut: 0 };
    const abortSignal = AbortSignal.any([
      AbortSignal.timeout(TIMEOUT_MS),
      ...(signal ? [signal] : []),
    ]);
    try {
      if (dto.provider === 'gemini')
        yield* this.gemini(key.apiKey, model, dto, usage, abortSignal);
      else if (dto.provider === 'openai')
        yield* this.openai(key.apiKey, model, dto, usage, abortSignal);
      else yield* this.anthropic(key.apiKey, model, dto, usage, abortSignal);
    } catch (error) {
      if (signal?.aborted) return;
      throw this.toHttpError(dto.provider, error);
    } finally {
      // A failure here must not replace the answer or the provider's error.
      await this.prisma.tokenUsage
        .update({ where: { id: usageId }, data: usage })
        .catch((error) =>
          this.logger.warn(`Token usage not saved: ${String(error)}`),
        );
    }
  }

  async listModels(userId: string, { provider, apiKey: typed }: ListModelsDto) {
    const apiKey =
      typed && !isMasked(typed)
        ? typed
        : (await this.resolveKey(userId, provider)).apiKey;
    try {
      if (provider === 'gemini') {
        const { models = [] } = await this.request(
          'https://generativelanguage.googleapis.com/v1beta/models?pageSize=200',
          { 'x-goog-api-key': apiKey },
        );
        return models
          .filter((m: any) =>
            m.supportedGenerationMethods?.includes('generateContent'),
          )
          .map((m: any) => ({
            id: m.name.replace('models/', ''),
            name: m.displayName,
          }));
      }
      if (provider === 'openai') {
        const { data } = await this.request(
          'https://api.openai.com/v1/models',
          { authorization: `Bearer ${apiKey}` },
        );
        // The list also has embedding, audio and image models, which cannot chat.
        return data
          .filter(
            (m: any) =>
              /^(gpt|o\d|chatgpt)/.test(m.id) &&
              !/audio|realtime|image|tts|transcribe|instruct|search/.test(m.id),
          )
          .map((m: any) => ({ id: m.id, name: m.id }));
      }
      const { data } = await this.request(
        'https://api.anthropic.com/v1/models?limit=100',
        this.anthropicHeaders(apiKey),
      );
      return data.map((m: any) => ({ id: m.id, name: m.display_name }));
    } catch (error) {
      throw this.toHttpError(provider, error);
    }
  }

  private async loadConfig(userId: string): Promise<AiConfig> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { aiConfig: true },
    });
    return (user.aiConfig ?? {}) as AiConfig;
  }

  private async sharedProviders(): Promise<string[]> {
    const types = (await this.sharedRows()).map((row) => row.type);
    if (envGeminiKey()) types.push('gemini');
    return [...new Set(types)];
  }

  /** The shared rows that can answer, best first. Only Gemini has a model to fall back on without a list. */
  private async sharedRows() {
    const rows = await this.prisma.provider.findMany({
      where: SHARED_PROVIDER,
      orderBy: { priority: 'desc' },
    });
    return rows.flatMap((row) => {
      const listed = (row.config as { models?: string[] } | null)?.models;
      const fallback = row.type === 'gemini' ? [DEFAULT_GEMINI_MODEL] : [];
      const models = listed?.length ? listed : fallback;
      // A key that cannot be read is skipped, so the next provider can answer.
      const apiKey = readKey(row.apiKeyMasked!);
      return models.length && apiKey ? [{ ...row, apiKey, models }] : [];
    });
  }

  /** The user's own key first, then a provider added by an admin, then the server's Gemini key. */
  private async resolveKey(
    userId: string,
    provider: CloudProvider,
  ): Promise<ResolvedKey> {
    const own = (await this.loadConfig(userId)).providers?.[provider]?.apiKey;
    if (own) {
      // No fallback to the shared key: they chose to use their own.
      const apiKey = readKey(own);
      if (!apiKey)
        throw new BadRequestException(
          'Your saved AI key can no longer be read. Enter it again in Settings, under AI Provider.',
        );
      return { apiKey, providerId: OWN_KEY };
    }

    const shared = (await this.sharedRows()).find((r) => r.type === provider);
    if (shared) {
      return {
        apiKey: shared.apiKey,
        providerId: shared.id,
        models: shared.models,
      };
    }

    const envKey = envGeminiKey();
    if (provider === 'gemini' && envKey)
      return { apiKey: envKey, providerId: ENV_KEY };
    throw new BadRequestException(
      'No AI key is set up yet. Add your own in Settings, under AI Provider.',
    );
  }

  /** Someone else pays for a shared key, so it gets a prompt limit and a fixed model list. */
  private checkSharedUse(dto: GenerateDto, key: ResolvedKey): string {
    if (key.providerId === OWN_KEY) {
      const model =
        dto.model ||
        (dto.provider === 'gemini' ? DEFAULT_GEMINI_MODEL : undefined);
      if (!model)
        throw new BadRequestException('Choose a model in Settings, under AI.');
      return model;
    }
    const chars = dto.messages.reduce(
      (sum, m) => sum + m.content.length,
      dto.system?.length ?? 0,
    );
    if (chars > MAX_SHARED_PROMPT_CHARS) {
      throw new BadRequestException(
        'This prompt is too long for the shared AI key. Add your own key in Settings.',
      );
    }
    // Only the server's Gemini key comes without a list.
    const allowed = key.models ?? [DEFAULT_GEMINI_MODEL];
    return dto.model && allowed.includes(dto.model) ? dto.model : allowed[0];
  }

  /**
   * Writes the usage row before the call, so it counts at once and even if the call fails.
   * For a shared key the user's row is locked, so parallel requests cannot pass the daily limit.
   */
  private async reserveUsage(
    userId: string,
    providerId: number,
    model: string,
  ): Promise<number> {
    const data = {
      userId,
      providerId,
      model,
      cost: 0,
      tokensIn: 0,
      tokensOut: 0,
    };
    if (providerId === OWN_KEY)
      return (await this.prisma.tokenUsage.create({ data })).id;

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "User" WHERE id = ${userId} FOR NO KEY UPDATE`;
      const startOfDay = new Date();
      startOfDay.setUTCHours(0, 0, 0, 0);
      const used = await tx.tokenUsage.count({
        where: {
          userId,
          providerId: { not: OWN_KEY },
          timestamp: { gte: startOfDay },
        },
      });
      if (used >= DAILY_SHARED_REQUESTS) {
        throw new HttpException(
          `You have used today's ${DAILY_SHARED_REQUESTS} free AI requests. Add your own key in Settings to continue.`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      return (await tx.tokenUsage.create({ data })).id;
    });
  }

  private async *gemini(
    apiKey: string,
    model: string,
    dto: GenerateDto,
    usage: Usage,
    abortSignal: AbortSignal,
  ) {
    const stream = await new GoogleGenAI({
      apiKey,
    }).models.generateContentStream({
      model,
      contents: dto.messages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      })),
      config: {
        abortSignal,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        systemInstruction: dto.system,
        temperature: dto.temperature,
        responseMimeType:
          dto.schema || dto.json ? 'application/json' : 'text/plain',
        responseSchema: dto.schema,
      },
    });
    let text = '';
    let stopReason: string | undefined;
    for await (const chunk of stream) {
      stopReason = chunk.candidates?.[0]?.finishReason ?? stopReason;
      usage.tokensIn = chunk.usageMetadata?.promptTokenCount ?? usage.tokensIn;
      usage.tokensOut =
        chunk.usageMetadata?.candidatesTokenCount ?? usage.tokensOut;
      if (chunk.text) {
        text += chunk.text;
        yield chunk.text;
      }
    }
    checkEnd(text, stopReason);
  }

  // `temperature` is not sent to OpenAI or Anthropic: their newer models reject it.
  private async *openai(
    apiKey: string,
    model: string,
    dto: GenerateDto,
    usage: Usage,
    signal: AbortSignal,
  ) {
    const system = this.systemWithSchema(dto);
    const result = await this.request(
      'https://api.openai.com/v1/chat/completions',
      { authorization: `Bearer ${apiKey}` },
      {
        model,
        max_completion_tokens: MAX_OUTPUT_TOKENS,
        messages: [
          ...(system ? [{ role: 'system', content: system }] : []),
          ...dto.messages,
        ],
        ...((dto.schema || dto.json) && {
          response_format: { type: 'json_object' },
        }),
      },
      signal,
    );
    usage.tokensIn = result.usage?.prompt_tokens ?? 0;
    usage.tokensOut = result.usage?.completion_tokens ?? 0;
    const choice = result.choices?.[0];
    const text: string = choice?.message?.content ?? '';
    if (text) yield text;
    checkEnd(text, choice?.finish_reason);
  }

  private async *anthropic(
    apiKey: string,
    model: string,
    dto: GenerateDto,
    usage: Usage,
    signal: AbortSignal,
  ) {
    const result = await this.request(
      'https://api.anthropic.com/v1/messages',
      this.anthropicHeaders(apiKey),
      {
        model,
        max_tokens: MAX_OUTPUT_TOKENS,
        system: this.systemWithSchema(dto) || undefined,
        messages: dto.messages,
      },
      signal,
    );
    usage.tokensIn = result.usage?.input_tokens ?? 0;
    usage.tokensOut = result.usage?.output_tokens ?? 0;
    const text: string =
      result.content?.find((block: any) => block.type === 'text')?.text ?? '';
    if (text) yield text;
    checkEnd(text, result.stop_reason);
  }

  private anthropicHeaders = (apiKey: string) => ({
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01',
  });

  /** Only Gemini takes the schema as a parameter; the others get it as an instruction. */
  private systemWithSchema({ system, schema, json }: GenerateDto) {
    const format = schema
      ? `Reply with JSON only, matching this schema:\n${JSON.stringify(schema)}`
      : json
        ? 'Reply with JSON only.'
        : '';
    return [system, format].filter(Boolean).join('\n\n');
  }

  private async request(
    url: string,
    headers: Record<string, string>,
    body?: object,
    signal?: AbortSignal,
  ): Promise<any> {
    const response = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', ...headers },
      body: body && JSON.stringify(body),
      signal: signal ?? AbortSignal.timeout(20_000),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok)
      throw new Error(result?.error?.message || `HTTP ${response.status}`);
    return result;
  }

  private toHttpError(provider: string, error: unknown) {
    if (error instanceof HttpException) return error;
    let message = error instanceof Error ? error.message : String(error);
    // The Gemini SDK puts the whole JSON error body in the message
    try {
      message = JSON.parse(message).error.message ?? message;
    } catch {
      /* already plain text */
    }
    this.logger.warn(`${provider} request failed: ${message}`);
    return new BadGatewayException(`${provider}: ${message}`);
  }
}
