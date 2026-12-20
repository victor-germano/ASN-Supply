import { IsBoolean, IsInt, IsISO8601, IsOptional, Matches, Max, Min } from 'class-validator';

/** Criação e edição usam o mesmo corpo completo (o formulário sempre manda tudo). */
export class SaveCouponDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  percentageOff?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  amountOffInCents?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  minOrderInCents?: number | null;

  @IsOptional()
  @IsISO8601()
  expiresAt?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxRedemptions?: number | null;

  @IsBoolean()
  isActive!: boolean;
}

export class CreateCouponDto extends SaveCouponDto {
  @Matches(/^[A-Za-z0-9_-]{3,30}$/, {
    message: 'O código deve ter de 3 a 30 letras ou números, sem espaços.',
  })
  code!: string;
}
