import { DataSourceStatus, DataSourceType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class ConnectionDetailsDto {
  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsString()
  baseUrl?: string;

  @IsOptional()
  @IsIn(['none', 'api_key', 'bearer'])
  authMethod?: 'none' | 'api_key' | 'bearer';

  @IsOptional()
  @IsString()
  apiHeader?: string;

  @IsOptional()
  @IsString()
  apiKey?: string;
}

export class CreateDataSourceDto {
  @IsString()
  @IsNotEmpty()
  workspaceId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @IsEnum(DataSourceType)
  type: DataSourceType;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ConnectionDetailsDto)
  connectionDetails?: ConnectionDetailsDto;

  @IsObject()
  fields: Record<string, any>;
}

export class UpdateDataSourceDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsEnum(DataSourceStatus)
  status?: DataSourceStatus;

  @IsOptional()
  @IsObject()
  fields?: Record<string, any>;

  @IsOptional()
  @IsArray()
  transformations?: { type: string; payload?: any }[];
}
