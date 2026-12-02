import { IntersectionType } from '@nestjs/mapped-types';
import { IsString, MaxLength } from 'class-validator';

import { PaginationQueryDto } from 'src/common/dto/pagination-query.dto';

class SearchVenuesQueryDto {
  @IsString()
  @MaxLength(255)
  query!: string;
}

export class SearchVenuesDto extends IntersectionType(
  PaginationQueryDto,
  SearchVenuesQueryDto,
) {}
