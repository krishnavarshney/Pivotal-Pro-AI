import { DataSourceStatus, DataSourceType } from '@prisma/client';
import {
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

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
  connectionDetails?: Record<string, any>;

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
