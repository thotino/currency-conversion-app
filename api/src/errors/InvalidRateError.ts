import { ServiceErrorInterface } from "src/errors";

export class InvalidRateError extends Error implements ServiceErrorInterface {
    readonly code: string = "INVALID_RATE_ERROR";
    readonly value: { rate: string };
    constructor(invalidRate: string) {
        super("Provided rate is invalid");
        this.value = { rate: invalidRate };
    }
}
