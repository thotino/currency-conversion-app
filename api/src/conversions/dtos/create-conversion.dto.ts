import { IsNotEmpty, IsString } from "class-validator";

export class CreateConversionBodyDto {
    @IsString()
    @IsNotEmpty()
    userId!: string;

    @IsString()
    @IsNotEmpty()
    quoteId!: string;
}

export class CreateConversionHeadersDto {
    @IsString()
    @IsNotEmpty()
    idempotencyKey!: string
}
