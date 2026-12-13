import {
    Currency,
    ConversionStatus,
    WebhookEventDataStatus,
    WebhookEventProcessingStatus,
} from "./constants";
export interface IMoney {
    amount: bigint;
    currency: Currency;
}
export interface IQuote {
    source: IMoney;
    target: IMoney;
    fees: IMoney;
    rate: number;
    expiration: Date;
}
type SubmissionResult =
    | { kind: ConversionStatus.SUBMITTED; id: string; providerRef: string }
    | { kind: ConversionStatus.REJECTED; id: string; reason: unknown }
    | { kind: ConversionStatus.UNKNOWN; id: string; reason: unknown };

interface WebhookEventPayloadBase {
    providerRef: string;
    externalReference: string;
}

interface WebhookConversionDetails {
    sourceCurrency: Currency;
    targetCurrency: Currency;
    sourceAmount: number;
}

export type WebhookEventPayload = WebhookEventPayloadBase &
    (
        | (WebhookConversionDetails & {
              status: WebhookEventDataStatus.ACCEPTED;
          })
        | (WebhookConversionDetails & {
              status: WebhookEventDataStatus.EXECUTED;
              rate: number;
              targetAmount: number;
          })
        | {
              status: WebhookEventDataStatus.REJECTED;
              reasonCode: string;
          }
    );

export interface WebhookEvent {
    id: string;
    eventId: string;
    type: string;
    providerRef: string;
    occurredAt: Date;
    status: WebhookEventProcessingStatus;
    payload: WebhookEventPayload
}
