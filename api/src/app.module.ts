import { Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";
import { AppConfigModule } from "./config/config.module";
import { DatabaseModule } from "./database/database.module";
import { ProviderModule } from "./provider/provider.module";
import { QuotesModule } from "./quotes/quotes.module";
import { ConversionsModule } from "./conversions/conversions.module";
import { SequelizeModule } from "@nestjs/sequelize";
import { AppConfigService } from "./config/app-config.service";
import { Conversion } from "./conversions/models/conversions.model";
import { WebhooksModule } from "./webhooks/webhooks.module";
import { BalancesModule } from "./balances/balances.module";
import { Quote } from "./quotes/models/quotes.model";
import { Event } from "./webhooks/models/events.model";
import { Balance } from "./balances/models/balances.model";

const config: AppConfigService = new AppConfigService();
@Module({
    imports: [
        AppConfigModule,
        DatabaseModule,
        ProviderModule,
        QuotesModule,
        ConversionsModule,
        SequelizeModule.forRoot({
            uri: config.databaseUrl,
            models: [Conversion, Quote, Event, Balance],
            autoLoadModels: true,
            synchronize: false,
        }),
        WebhooksModule,
        BalancesModule,
        ScheduleModule.forRoot(),
    ],
    controllers: [],
})
export class AppModule {}
