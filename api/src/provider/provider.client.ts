import { Injectable } from "@nestjs/common";
import { AppConfigService } from "../config/app-config.service";
import { Currency } from "src/constants";
interface Rates {
    base: string;
    asOf: string;
    rates: Record<string, number>;
}
/**
 * HTTP client for the banking partner. Only the base URL is wired up.
 * See provider/API.md for the partner's endpoints and webhook contract.
 */
@Injectable()
export class ProviderClient {
    readonly baseUrl: string;

    constructor(config: AppConfigService) {
        this.baseUrl = config.providerBaseUrl;
    }

    async getCurrentRates() {
        const timeout = AbortSignal.timeout(500);
        const response = await fetch(`${this.baseUrl}/v1/rates`, {
            signal: timeout,
        });
        if (!response.ok) {
            throw new Error("ERR_FAILED_FETCHING_RATES");
        }
        return response.json();
    }

    async submitConversion(
        reference: string,
        amount: number,
        sourceCurrency: Currency,
        targetCurrency: Currency,
    ) {
        const timeout = AbortSignal.timeout(1000);
        const response = await fetch(`${this.baseUrl}/v1/conversions`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-Test-Scenario": "happy_path", // "happy_path" / "reject" / "out_of_order"
            },
            body: JSON.stringify({
                amount,
                sourceCurrency,
                targetCurrency,
                externalReference: reference,
            }),
            signal: timeout,
        });
        return {
            status: response.status,
            message: await response.json(),
        };
    }
}
