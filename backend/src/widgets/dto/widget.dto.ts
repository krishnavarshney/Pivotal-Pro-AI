import { OmitType, PartialType } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreateWidgetDto {
  /** Chosen by the browser, so a widget keeps its id through undo and retries. */
  @IsOptional()
  @IsUUID()
  id?: string;

  @IsUUID()
  pageId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  title: string;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsObject()
  layouts?: Record<string, any>;
}

export class UpdateWidgetDto extends PartialType(
  OmitType(CreateWidgetDto, ['id', 'pageId'] as const),
) {}
