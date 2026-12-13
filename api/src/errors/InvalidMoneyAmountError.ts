import { ServiceErrorInterface } from "src/errors";

export class InvalidMoneyAmountError
    extends Error
    implements ServiceErrorInterface
{
    readonly code: string = "INVALID_MONEY_AMOUNT_ERROR";
    readonly value: { amount: string };
    constructor(invalidAmount: string) {
        super("Amount is invalid");
        this.value = { amount: invalidAmount };
    }
}
