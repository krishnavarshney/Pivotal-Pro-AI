import { DataSourceStatus, DataSourceType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

const REFRESH_MINUTES = [0, 15, 60, 1440];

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

  @IsOptional()
  @IsBoolean()
  firstPageOnly?: boolean;

  /** How old the rows may get before the app fetches them again. 0 is never. */
  @IsOptional()
  @IsIn(REFRESH_MINUTES)
  refreshMinutes?: number;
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

  @IsOptional()
  @IsIn(REFRESH_MINUTES)
  refreshMinutes?: number;
}
