import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateVenueDto {
  @IsString()
  @MinLength(5)
  @MaxLength(255)
  name!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(500)
  address!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(255)
  city!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(255)
  country!: string;
}
