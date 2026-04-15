import { DataTypes, Model, Sequelize } from "sequelize";

export interface CustomerTagMapAttributes {
    customerId: number;
    tagId: number;
}

export class CustomerTagMap
    extends Model<CustomerTagMapAttributes>
    implements CustomerTagMapAttributes {
    declare customerId: number;
    declare tagId: number;
}

export function defineCustomerTagMap(sequelize: Sequelize) {
    return CustomerTagMap.init(
        {
            customerId: {
                type: DataTypes.BIGINT,
                allowNull: false,
                primaryKey: true,
                references: {
                    model: "customer",
                    key: "id",
                },
                onDelete: "CASCADE",
            },
            tagId: {
                type: DataTypes.BIGINT,
                allowNull: false,
                primaryKey: true,
                references: {
                    model: "customer_tag",
                    key: "id",
                },
                onDelete: "CASCADE",
            },
        },
        {
            sequelize,
            tableName: "customer_tag_map",
            modelName: "CustomerTagMap",
            timestamps: true,
        },
    );
}
