import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

/** Ollama is missing on purpose: it runs on the user's machine, so the browser calls it directly. */
export const CLOUD_PROVIDERS = ['gemini', 'openai', 'anthropic'] as const;
export type CloudProvider = (typeof CLOUD_PROVIDERS)[number];

class MessageDto {
  @IsIn(['user', 'assistant'])
  role: 'user' | 'assistant';

  @IsString()
  content: string;
}

export class GenerateDto {
  @IsIn(CLOUD_PROVIDERS)
  provider: CloudProvider;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  model?: string;

  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => MessageDto)
  messages: MessageDto[];

  @IsOptional()
  @IsString()
  system?: string;

  /** Expected JSON shape, in Gemini's schema format. */
  @IsOptional()
  @IsObject()
  schema?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  json?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(2)
  temperature?: number;
}

export class ListModelsDto {
  @IsIn(CLOUD_PROVIDERS)
  provider: CloudProvider;

  /** A key typed in the form but not saved yet. Without it, the saved key is used. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  apiKey?: string;
}
