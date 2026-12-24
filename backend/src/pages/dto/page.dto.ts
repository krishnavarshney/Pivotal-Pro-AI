import { OmitType, PartialType } from '@nestjs/swagger';
import {
  IsArray,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreatePageDto {
  @IsUUID()
  id: string;

  @IsUUID()
  workspaceId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @IsOptional()
  @IsObject()
  layouts?: Record<string, any>;

  /** Comments, bookmarks and collapsed rows live here. */
  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsArray()
  globalFilters?: any[];
}

// A page never changes its id or moves to another workspace.
export class UpdatePageDto extends PartialType(
  OmitType(CreatePageDto, ['id', 'workspaceId'] as const),
) {}
