import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsByteLength, IsEmail, IsString, MaxLength } from 'class-validator';
import { UserDto } from '../users/users.dto';

export class LoginDto {
  @ApiProperty({ type: String, format: 'email' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ type: String, writeOnly: true })
  @IsString()
  @IsByteLength(1, 72)
  password!: string;
}

export class CsrfDto {
  @ApiProperty({ type: String }) csrfToken!: string;
}

export class LoginResponseDto extends CsrfDto {
  @ApiProperty({ type: UserDto }) user!: UserDto;
}
