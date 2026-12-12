import { Body, Controller, Post, ValidationPipe } from "@nestjs/common";
import { WebhooksProviderDto } from "./dtos/webhooks.provider.dto";
import { WebhooksService } from "./webhooks.service";

@Controller("webhooks")
export class WebhooksController {
    constructor(readonly webhooksService: WebhooksService) {}
    @Post("provider")
    async receive(
        @Body(
            new ValidationPipe({
                whitelist: false,
                forbidNonWhitelisted: false,
            }),
        )
        webhookEventData: WebhooksProviderDto,
    ) {
        await this.webhooksService.handleEvent(webhookEventData);
    }
}
