import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';
import { CLOUD_PROVIDERS, type CloudProvider } from '../../ai/dto/ai.dto';

export class CreateProviderDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsIn(CLOUD_PROVIDERS)
  type: CloudProvider;

  @IsString()
  @IsNotEmpty()
  apiKey: string;

  /** Models people may use with this shared key. */
  @IsArray()
  @IsString({ each: true })
  models: string[];
}

export class ToggleDto {
  @IsBoolean()
  enabled: boolean;
}

export class PriorityDto {
  @IsInt()
  priority: number;
}

export class SuspendDto {
  @IsBoolean()
  suspended: boolean;
}

/** Only settings the server really enforces. */
export class SettingDto {
  @IsIn(['allowSignups'])
  key: 'allowSignups';

  @IsBoolean()
  value: boolean;
}
