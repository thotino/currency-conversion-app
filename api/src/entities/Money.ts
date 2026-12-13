import { Currency } from "src/constants";
import { InvalidMoneyAmountError } from "src/errors/InvalidMoneyAmountError";
import { InvalidMoneyOperationError } from "src/errors/InvalidMoneyOperationError";
import { InvalidRateError } from "src/errors/InvalidRateError";
import { NegativeAmountMoneyOperationError } from "src/errors/NegativeAmountMoneyOperationError";
import { IMoney } from "src/types";
const RATE_DECIMALS = 8;
const RATE_PATTERN = /^\d+(\.\d{1,8})?$/;
const CURRENCY_DECIMALS: Record<Currency, number> = {
    [Currency.EUR]: 2,
    [Currency.USD]: 2,
    [Currency.GBP]: 2,
};
const CURRENCY_REGEXPS: Record<Currency, RegExp> = {
    [Currency.EUR]: new RegExp(
        `^\\d+(\\.\\d{1,${CURRENCY_DECIMALS[Currency.EUR]}})?$`,
    ),
    [Currency.USD]: new RegExp(
        `^\\d+(\\.\\d{1,${CURRENCY_DECIMALS[Currency.USD]}})?$`,
    ),
    [Currency.GBP]: new RegExp(
        `^\\d+(\\.\\d{1,${CURRENCY_DECIMALS[Currency.GBP]}})?$`,
    ),
};


class Rate {
    constructor(
        public readonly sourceCurrency: Currency,
        public readonly targetCurrency: Currency,
    ) {}
    static parseRate(rate: string): bigint {
        if (!RATE_PATTERN.test(rate)) {
            throw new InvalidRateError(rate);
        }
        const [integerPart, fractionPart = ""] = rate.split(".");
        const scaled = BigInt(
            integerPart + fractionPart.padEnd(RATE_DECIMALS, "0"),
        );
        if (scaled === 0n) {
            throw new InvalidRateError(rate);
        }
        return scaled;
    }
}
function pow10(exponent: number) {
    return 10n ** BigInt(exponent);
}
function divideHalfEven(numerator: bigint, denominator: bigint) {
    const quotient = numerator / denominator;
    const twiceRemainder = (numerator % denominator) * 2n;
    if (twiceRemainder > denominator) return quotient + 1n;
    if (twiceRemainder < denominator) return quotient;
    return quotient % 2n === 0n ? quotient : quotient + 1n;
}
export default class Money implements IMoney {
    constructor(
        public readonly amount: bigint,
        public readonly currency: Currency,
    ) {
        if (amount < 0n) {
            throw new NegativeAmountMoneyOperationError();
        }
    }
    add(other: Money) {
        if (this.currency !== other.currency) {
            throw new InvalidMoneyOperationError();
        }
        return new Money(this.amount + other.amount, this.currency);
    }

    subtract(other: Money) {
        if (this.currency !== other.currency) {
            throw new InvalidMoneyOperationError();
        }
        return new Money(this.amount - other.amount, this.currency);
    }
    multiplyByRate(rate: string, targetCurrency: Currency) {
        const numerator =
            this.amount *
            Rate.parseRate(rate) *
            pow10(CURRENCY_DECIMALS[targetCurrency]);
        const denominator = pow10(
            CURRENCY_DECIMALS[this.currency] + RATE_DECIMALS,
        );
        const targetAmount = divideHalfEven(numerator, denominator);
        return new Money(targetAmount, targetCurrency);
    }
    isZero() {
        return this.amount === 0n;
    }
    isGreaterThanOrEqual(other: Money) {
        if (this.currency !== other.currency) {
            throw new InvalidMoneyOperationError();
        }
        return this.amount >= other.amount;
    }
    static fromMinor(amount: bigint, currency: Currency) {
        return new Money(amount, currency);
    }
    static fromDecimal(amount: string, currency: Currency) {
        const currencyRegex = CURRENCY_REGEXPS[currency];
        if (!currencyRegex.test(amount)) {
            throw new InvalidMoneyAmountError(amount);
        }
        const [integerPart, decimalPart = ""] = amount.split(".");
        const paddedDecimalPart = decimalPart.padEnd(
            CURRENCY_DECIMALS[currency],
            "0",
        );
        return new Money(
            BigInt(`${integerPart}${paddedDecimalPart}`),
            currency,
        );
    }
    toDecimalString() {
        const digits = this.amount
            .toString()
            .padStart(CURRENCY_DECIMALS[this.currency] + 1, "0");
        return `${digits.slice(0, -CURRENCY_DECIMALS[this.currency])}.${digits.slice(-CURRENCY_DECIMALS[this.currency])}`;
    }
    toJSON() {
        return {
            amount: this.toDecimalString(),
            currency: this.currency,
        };
    }
}
