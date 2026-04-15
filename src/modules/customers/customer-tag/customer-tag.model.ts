import { DataTypes, Model, Sequelize } from "sequelize";

export interface CustomerTagAttributes {
    id: number;
    storeId: string;
    name: string;
}

export class CustomerTag
    extends Model<CustomerTagAttributes>
    implements CustomerTagAttributes {
    declare id: number;
    declare storeId: string;
    declare name: string;
}

export function defineCustomerTag(sequelize: Sequelize) {
    return CustomerTag.init(
        {
            id: {
                type: DataTypes.BIGINT,
                primaryKey: true,
                autoIncrement: true,
            },
            name: {
                type: DataTypes.CHAR(255),
                allowNull: false,
            },
            storeId: {
                type: DataTypes.CHAR(36),
                allowNull: false,
                references: {
                    model: "studio",
                    key: "id",
                },
                onDelete: "CASCADE",
            },
        },
        {
            sequelize,
            tableName: "customer_tag",
            modelName: "CustomerTag",
            timestamps: true,
        },
    );
}
