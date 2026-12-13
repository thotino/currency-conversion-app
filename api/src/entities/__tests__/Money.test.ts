import { describe, expect, test } from "vitest";
import Money from "../Money";
import { Currency } from "src/constants";
import { InvalidMoneyOperationError } from "src/errors/InvalidMoneyOperationError";
import { NegativeAmountMoneyOperationError } from "src/errors/NegativeAmountMoneyOperationError";
import { InvalidMoneyAmountError } from "src/errors/InvalidMoneyAmountError";

// Parsing errors (invalid rate or decimal amount) have no dedicated class yet:
// replace the generic toThrow() with the error class once it exists.

describe("Money", () => {
    describe("fromMinor", () => {
        test("should create money from an amount in minor units", () => {
            const money = Money.fromMinor(10812n, Currency.USD);
            expect(money.amount).toBe(10812n);
            expect(money.currency).toBe(Currency.USD);
        });
        test("should accept a zero amount", () => {
            expect(Money.fromMinor(0n, Currency.EUR).amount).toBe(0n);
        });
        test("should throw if the amount is negative", () => {
            expect(() => Money.fromMinor(-1n, Currency.EUR)).toThrow(
                InvalidMoneyAmountError,
            );
        });
    });

    describe("fromDecimal", () => {
        test.each([
            ["108.12", 10812n],
            ["0.1", 10n],
            ["0.01", 1n],
            ["1000", 100000n],
            ["0", 0n],
        ])("should parse %s into %s minor units", (input, expected) => {
            expect(Money.fromDecimal(input, Currency.EUR).amount).toBe(
                expected,
            );
        });
        test("should keep exact precision beyond Number.MAX_SAFE_INTEGER", () => {
            expect(
                Money.fromDecimal("90071992547409.93", Currency.EUR).amount,
            ).toBe(9007199254740993n);
        });
        test("should throw if the amount has more decimals than the currency allows", () => {
            expect(() => Money.fromDecimal("1.005", Currency.EUR)).toThrow();
        });
        test.each([
            "",
            "abc",
            "1,5",
            "1e3",
            "NaN",
            "Infinity",
            " 1.00 ",
            "1.",
            ".5",
        ])("should throw on the invalid amount %j", input => {
            expect(() => Money.fromDecimal(input, Currency.EUR)).toThrow();
        });
        test("should throw if the amount is negative", () => {
            expect(() => Money.fromDecimal("-1.00", Currency.EUR)).toThrow(
                InvalidMoneyAmountError,
            );
        });
    });

    describe("add", () => {
        test("should add 0.10 and 0.20 into exactly 0.30", () => {
            const sum = Money.fromDecimal("0.10", Currency.EUR).add(
                Money.fromDecimal("0.20", Currency.EUR),
            );
            expect(sum.amount).toBe(30n);
            expect(sum.toDecimalString()).toBe("0.30");
        });
        test("should not drift when adding 0.01 one million times", () => {
            const cent = Money.fromMinor(1n, Currency.EUR);
            let total = Money.fromMinor(0n, Currency.EUR);
            for (let i = 0; i < 1_000_000; i++) {
                total = total.add(cent);
            }
            expect(total.toDecimalString()).toBe("10000.00");
        });
        test("should throw if currencies differ", () => {
            expect(() =>
                Money.fromMinor(100n, Currency.EUR).add(
                    Money.fromMinor(100n, Currency.USD),
                ),
            ).toThrow(InvalidMoneyOperationError);
        });
        test("should return a new instance without mutating the operands", () => {
            const left = Money.fromMinor(100n, Currency.EUR);
            const right = Money.fromMinor(50n, Currency.EUR);
            const sum = left.add(right);
            expect(sum).not.toBe(left);
            expect(left.amount).toBe(100n);
            expect(right.amount).toBe(50n);
        });
    });

    describe("subtract", () => {
        test("should subtract 0.10 ten times from 1000.00 into exactly 999.00", () => {
            const tenCents = Money.fromDecimal("0.10", Currency.EUR);
            let balance = Money.fromDecimal("1000.00", Currency.EUR);
            for (let i = 0; i < 10; i++) {
                balance = balance.subtract(tenCents);
            }
            expect(balance.amount).toBe(99900n);
        });
        test("should throw if currencies differ", () => {
            expect(() =>
                Money.fromMinor(100n, Currency.EUR).subtract(
                    Money.fromMinor(10n, Currency.GBP),
                ),
            ).toThrow(InvalidMoneyOperationError);
        });
        test("should throw if the result is negative", () => {
            expect(() =>
                Money.fromMinor(100n, Currency.EUR).subtract(
                    Money.fromMinor(101n, Currency.EUR),
                ),
            ).toThrow(InvalidMoneyAmountError);
        });
        test("should return a new instance without mutating the operands", () => {
            const left = Money.fromMinor(100n, Currency.EUR);
            const right = Money.fromMinor(40n, Currency.EUR);
            const difference = left.subtract(right);
            expect(difference).not.toBe(left);
            expect(difference.amount).toBe(60n);
            expect(left.amount).toBe(100n);
            expect(right.amount).toBe(40n);
        });
    });

    describe("multiplyByRate", () => {
        test("should convert 100.00 EUR at 1.081234 into 108.12 USD", () => {
            const target = Money.fromDecimal(
                "100.00",
                Currency.EUR,
            ).multiplyByRate("1.081234", Currency.USD);
            expect(target.amount).toBe(10812n);
            expect(target.currency).toBe(Currency.USD);
        });
        test("should convert 250.00 GBP at 1.271004 into 317.75 USD", () => {
            expect(
                Money.fromDecimal("250.00", Currency.GBP).multiplyByRate(
                    "1.271004",
                    Currency.USD,
                ).amount,
            ).toBe(31775n);
        });
        test.each([
            ["1.005", 100n],
            ["1.015", 102n],
            ["1.025", 102n],
        ])(
            "should round an exact half cent to even (1.00 x %s)",
            (rate, expected) => {
                expect(
                    Money.fromDecimal("1.00", Currency.EUR).multiplyByRate(
                        rate,
                        Currency.USD,
                    ).amount,
                ).toBe(expected);
            },
        );
        test.each([
            ["1.02499999", 102n],
            ["1.02500001", 103n],
        ])(
            "should round to the nearest cent when not exactly half (1.00 x %s)",
            (rate, expected) => {
                expect(
                    Money.fromDecimal("1.00", Currency.EUR).multiplyByRate(
                        rate,
                        Currency.USD,
                    ).amount,
                ).toBe(expected);
            },
        );
        test("should accept a rate with 8 decimals", () => {
            expect(
                Money.fromMinor(100000000n, Currency.EUR).multiplyByRate(
                    "0.00000001",
                    Currency.USD,
                ).amount,
            ).toBe(1n);
        });
        test.each([
            "1.123456789",
            "0",
            "0.00000000",
            "-1.08",
            "abc",
            "1e-3",
            "1,08",
            "",
        ])("should throw on the invalid rate %j", rate => {
            expect(() =>
                Money.fromMinor(100n, Currency.EUR).multiplyByRate(
                    rate,
                    Currency.USD,
                ),
            ).toThrow();
        });
        test("should not mutate the source money", () => {
            const source = Money.fromMinor(10000n, Currency.EUR);
            source.multiplyByRate("1.081234", Currency.USD);
            expect(source.amount).toBe(10000n);
            expect(source.currency).toBe(Currency.EUR);
        });
        test("should be deterministic", () => {
            const source = Money.fromMinor(123457n, Currency.EUR);
            expect(source.multiplyByRate("0.849218", Currency.GBP).amount).toBe(
                source.multiplyByRate("0.849218", Currency.GBP).amount,
            );
        });
    });

    describe("isZero", () => {
        test("should return true for a zero amount", () => {
            expect(Money.fromMinor(0n, Currency.EUR).isZero()).toBe(true);
        });
        test("should return false for one cent", () => {
            expect(Money.fromMinor(1n, Currency.EUR).isZero()).toBe(false);
        });
    });

    describe("isGreaterThanOrEqual", () => {
        test.each([
            [1000n, 1000n, true],
            [999n, 1000n, false],
            [1001n, 1000n, true],
        ])("should compare %s with %s", (left, right, expected) => {
            expect(
                Money.fromMinor(left, Currency.EUR).isGreaterThanOrEqual(
                    Money.fromMinor(right, Currency.EUR),
                ),
            ).toBe(expected);
        });
        test("should throw if currencies differ", () => {
            expect(() =>
                Money.fromMinor(100n, Currency.EUR).isGreaterThanOrEqual(
                    Money.fromMinor(100n, Currency.USD),
                ),
            ).toThrow(InvalidMoneyOperationError);
        });
    });

    describe("toDecimalString", () => {
        test.each([
            [10812n, "108.12"],
            [1n, "0.01"],
            [10n, "0.10"],
            [0n, "0.00"],
            [100000n, "1000.00"],
        ])("should format %s minor units as %s", (minor, expected) => {
            expect(Money.fromMinor(minor, Currency.EUR).toDecimalString()).toBe(
                expected,
            );
        });
        test("should round-trip with fromDecimal", () => {
            const money = Money.fromMinor(10812n, Currency.USD);
            expect(
                Money.fromDecimal(money.toDecimalString(), Currency.USD).amount,
            ).toBe(money.amount);
        });
    });

    describe("toJSON", () => {
        test("should serialize the amount as a decimal string", () => {
            expect(Money.fromMinor(10812n, Currency.USD).toJSON()).toEqual({
                amount: "108.12",
                currency: Currency.USD,
            });
        });
        test("should be serializable by JSON.stringify", () => {
            expect(JSON.stringify(Money.fromMinor(10812n, Currency.USD))).toBe(
                '{"amount":"108.12","currency":"USD"}',
            );
        });
    });

    describe("arithmetic properties", () => {
        const amounts = [0n, 1n, 10n, 99n, 10812n, 100000n, 9007199254740993n];
        test("should satisfy (a + b) - b = a", () => {
            for (const a of amounts) {
                for (const b of amounts) {
                    const left = Money.fromMinor(a, Currency.EUR);
                    const right = Money.fromMinor(b, Currency.EUR);
                    expect(left.add(right).subtract(right).amount).toBe(a);
                }
            }
        });
        test("should be associative", () => {
            for (const a of amounts) {
                for (const b of amounts) {
                    for (const c of amounts) {
                        const [x, y, z] = [a, b, c].map(v =>
                            Money.fromMinor(v, Currency.EUR),
                        );
                        expect(x.add(y).add(z).amount).toBe(
                            x.add(y.add(z)).amount,
                        );
                    }
                }
            }
        });
    });
});
