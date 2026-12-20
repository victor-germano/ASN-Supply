import { IsString, MaxLength, MinLength } from 'class-validator';

export class AnswerQuestionDto {
  @IsString()
  @MinLength(2, { message: 'Escreva a resposta.' })
  @MaxLength(1000)
  answer!: string;
}
