import { DataTypes, CreationOptional } from "sequelize";
import {
    Table,
    Column,
    Model,
    CreatedAt,
    UpdatedAt,
    HasOne,
} from "sequelize-typescript";
import { Conversion } from "src/conversions/models/conversions.model";
import type { IMoney } from "src/types";

@Table({
    timestamps: true,
    modelName: "Quote",
    tableName: "quotes",
})
export class Quote extends Model {
    @Column({ primaryKey: true, type: DataTypes.UUID })
    declare id: string;

    @Column({ type: DataTypes.JSON, allowNull: false })
    declare source: IMoney;

    @Column({ type: DataTypes.JSON, allowNull: false })
    declare target: IMoney;

    @Column({ type: DataTypes.JSON, allowNull: false })
    declare fees: IMoney;

    @Column({ type: DataTypes.NUMBER, allowNull: false })
    declare rate: number;

    @Column({ type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false })
    declare consumed: boolean;

    @Column({ allowNull: false })
    declare expires_at: Date;

    @CreatedAt
    declare created_at: CreationOptional<Date>;

    @UpdatedAt
    declare updated_at: CreationOptional<Date>;

    @HasOne(() => Conversion, {
        sourceKey: "id",
        foreignKey: "quote_id",
    })
    declare conversion: Conversion | null;
}
